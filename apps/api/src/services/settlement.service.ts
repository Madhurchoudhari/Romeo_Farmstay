import {
  BookingState,
  SETTING_KEYS,
  type SettlementQuery,
  type SettleBookingInput,
} from '@romeo/shared';
import { Prisma, SettingScope, type BookingState as PrismaBookingState } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { TenantScopeService } from './tenantAccess.service.js';
import { recordAuditLog } from './audit.service.js';
import type { AuthContext } from '../types/express.js';

const SETTLEABLE_STATES = [
  BookingState.CONFIRMED,
  BookingState.CHECKED_IN,
  BookingState.COMPLETED,
  BookingState.REVIEW_ELIGIBLE,
] as const;

const SETTLEABLE_PRISMA_STATES = SETTLEABLE_STATES as unknown as PrismaBookingState[];

const DEFAULT_COMMISSION_PERCENT = 10;

function parsePercent(value: unknown): number | null {
  const raw = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : null;
}

/** Global fallback commission (Settings → settlement.commission_percent). */
async function getGlobalCommissionPercent(): Promise<number> {
  const setting = await prisma.setting.findFirst({
    where: {
      scope: SettingScope.GLOBAL,
      farmhouseId: null,
      key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
    },
    select: { value: true },
  });
  return parsePercent(setting?.value) ?? DEFAULT_COMMISSION_PERCENT;
}

/**
 * Effective commission for a farmhouse: farmhouse-scoped override →
 * global setting → 10% default.
 */
export async function getCommissionPercentFor(farmhouseId: string): Promise<number> {
  const [override, globalPct] = await Promise.all([
    prisma.setting.findFirst({
      where: {
        scope: SettingScope.FARMHOUSE,
        farmhouseId,
        key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
      },
      select: { value: true },
    }),
    getGlobalCommissionPercent(),
  ]);
  return parsePercent(override?.value) ?? globalPct;
}

/** Batch-load commission rates for a set of farmhouses. */
async function getCommissionPercentMap(farmhouseIds: string[]) {
  const globalPct = await getGlobalCommissionPercent();
  const ids = [...new Set(farmhouseIds)];
  const overrides = ids.length
    ? await prisma.setting.findMany({
        where: {
          scope: SettingScope.FARMHOUSE,
          farmhouseId: { in: ids },
          key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
        },
        select: { farmhouseId: true, value: true },
      })
    : [];
  const map = new Map<string, number>();
  for (const o of overrides) {
    const pct = parsePercent(o.value);
    if (pct !== null && o.farmhouseId) map.set(o.farmhouseId, pct);
  }
  return { globalPct, forFarmhouse: (id: string) => map.get(id) ?? globalPct };
}

function splitRange(from?: string, to?: string) {
  const gte = from ? new Date(`${from}T00:00:00.000Z`) : undefined;
  const lt = to ? new Date(new Date(`${to}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000) : undefined;
  return { gte, lt };
}

export class SettlementService {
  /**
   * Pending = confirmed+ bookings with money collected (paidPaise > 0) that
   * have not been settled yet. Settled = settlement records.
   */
  static async list(
    auth: AuthContext,
    query: SettlementQuery,
    opts: { isSuperAdmin: boolean }
  ) {
    const farmhouseFilter = opts.isSuperAdmin
      ? query.farmhouseId
        ? { farmhouseId: query.farmhouseId }
        : {}
      : TenantScopeService.getScopedFarmhouseFilter(auth, query.farmhouseId);

    const range = splitRange(query.from, query.to);
    const wantPending = query.status !== 'SETTLED';
    const wantSettled = query.status !== 'PENDING';

    const [pendingBookings, settlements] = await Promise.all([
      wantPending
        ? prisma.booking.findMany({
            where: {
              ...farmhouseFilter,
              bookingState: { in: SETTLEABLE_PRISMA_STATES },
              paidPaise: { gt: 0 },
              isManual: false,
              settlement: null,
              ...(range.gte || range.lt
                ? { checkIn: { ...(range.gte ? { gte: range.gte } : {}), ...(range.lt ? { lt: range.lt } : {}) } }
                : {}),
            },
            include: { farmhouse: { select: { id: true, name: true } } },
            orderBy: { checkIn: 'desc' },
            take: 500,
          })
        : Promise.resolve([]),
      wantSettled
        ? prisma.settlement.findMany({
            where: {
              ...farmhouseFilter,
              ...(range.gte || range.lt
                ? {
                    settledAt: {
                      ...(range.gte ? { gte: range.gte } : {}),
                      ...(range.lt ? { lt: range.lt } : {}),
                    },
                  }
                : {}),
            },
            include: {
              booking: {
                select: {
                  id: true,
                  referenceCode: true,
                  checkIn: true,
                  checkOut: true,
                  guestCount: true,
                  customerName: true,
                  bookingState: true,
                },
              },
              farmhouse: { select: { id: true, name: true } },
            },
            orderBy: { settledAt: 'desc' },
            take: 500,
          })
        : Promise.resolve([]),
    ]);

    const commissionRates = await getCommissionPercentMap(
      pendingBookings.map((b) => b.farmhouseId)
    );

    const pending = pendingBookings.map((b) => {
      const percent = commissionRates.forFarmhouse(b.farmhouseId);
      const commissionPaise = Math.round((b.paidPaise * percent) / 100);
      return {
        bookingId: b.id,
        referenceCode: b.referenceCode,
        customerName: b.customerName,
        farmhouseId: b.farmhouseId,
        farmhouseName: b.farmhouse.name,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        guestCount: b.guestCount,
        bookingState: b.bookingState,
        grossPaise: b.paidPaise,
        commissionPaise,
        netPaise: b.paidPaise - commissionPaise,
        commissionPercent: percent,
        status: 'PENDING' as const,
      };
    });

    const settled = settlements.map((s) => ({
      settlementId: s.id,
      bookingId: s.bookingId,
      referenceCode: s.booking.referenceCode,
      customerName: s.booking.customerName,
      farmhouseId: s.farmhouseId,
      farmhouseName: s.farmhouse.name,
      checkIn: s.booking.checkIn,
      checkOut: s.booking.checkOut,
      guestCount: s.booking.guestCount,
      bookingState: s.booking.bookingState,
      grossPaise: s.grossPaise,
      commissionPaise: s.commissionPaise,
      netPaise: s.netPaise,
      commissionPercent: s.commissionPercent ? Number(s.commissionPercent) : null,
      method: s.method,
      reference: s.reference,
      notes: s.notes,
      settledAt: s.settledAt,
      status: 'SETTLED' as const,
    }));

    const sum = (items: Array<{ grossPaise: number; commissionPaise: number; netPaise: number }>) => ({
      gross: items.reduce((a, i) => a + i.grossPaise, 0),
      commission: items.reduce((a, i) => a + i.commissionPaise, 0),
      net: items.reduce((a, i) => a + i.netPaise, 0),
    });

    const pendingSum = sum(pending);
    const settledSum = sum(settled);

    return {
      commissionPercent: commissionRates.globalPct,
      pending,
      settled,
      summary: {
        pendingCount: pending.length,
        settledCount: settled.length,
        pendingGrossPaise: pendingSum.gross,
        pendingCommissionPaise: pendingSum.commission,
        pendingNetPaise: pendingSum.net,
        settledGrossPaise: settledSum.gross,
        settledCommissionPaise: settledSum.commission,
        settledNetPaise: settledSum.net,
        totalGrossPaise: pendingSum.gross + settledSum.gross,
        totalCommissionPaise: pendingSum.commission + settledSum.commission,
        totalNetPaise: pendingSum.net + settledSum.net,
      },
    };
  }

  static async settle(auth: AuthContext, bookingId: string, input: SettleBookingInput) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { settlement: true },
    });
    if (!booking) throw notFound('Booking not found');
    if (booking.settlement) throw conflict('This booking has already been settled');
    if (!(SETTLEABLE_STATES as readonly string[]).includes(booking.bookingState)) {
      throw badRequest('Booking is not in a settleable state');
    }
    if (booking.paidPaise <= 0) {
      throw badRequest('No payment has been collected for this booking yet');
    }

    const percent =
      input.commissionPercent !== undefined
        ? input.commissionPercent
        : await getCommissionPercentFor(booking.farmhouseId);
    const commissionPaise = Math.round((booking.paidPaise * percent) / 100);
    const netPaise = booking.paidPaise - commissionPaise;

    const settlement = await prisma.settlement.create({
      data: {
        bookingId: booking.id,
        farmhouseId: booking.farmhouseId,
        grossPaise: booking.paidPaise,
        commissionPaise,
        netPaise,
        commissionPercent: new Prisma.Decimal(percent),
        method: input.method ?? null,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        settledById: auth.userId,
      },
    });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'SETTLEMENT_CREATED',
      entityType: 'settlement',
      entityId: settlement.id,
      afterState: {
        bookingId,
        grossPaise: booking.paidPaise,
        commissionPaise,
        netPaise,
        commissionPercent: percent,
      },
      ipAddress: auth.ipAddress,
    });

    return settlement;
  }

  /** Set (or clear with null) the per-farmhouse commission override. */
  static async setFarmhouseCommission(
    auth: AuthContext,
    farmhouseId: string,
    percent: number | null
  ) {
    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: { id: true, name: true },
    });
    if (!farmhouse) throw notFound('Farmhouse not found');

    const where = {
      scope_farmhouseId_key: {
        scope: SettingScope.FARMHOUSE,
        farmhouseId,
        key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
      },
    } as const;

    let result: { override: number | null; effective: number };
    if (percent === null) {
      await prisma.setting.deleteMany({ where: { ...where.scope_farmhouseId_key } });
      result = { override: null, effective: await getGlobalCommissionPercent() };
    } else {
      await prisma.setting.upsert({
        where,
        create: {
          scope: SettingScope.FARMHOUSE,
          farmhouseId,
          key: SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT,
          value: percent,
          description: 'Per-farmhouse settlement commission percent',
          updatedById: auth.userId,
        },
        update: { value: percent, updatedById: auth.userId },
      });
      result = { override: percent, effective: percent };
    }

    await recordAuditLog({
      actorId: auth.userId,
      action: 'FARMHOUSE_COMMISSION_UPDATED',
      entityType: 'farmhouse',
      entityId: farmhouseId,
      afterState: { commissionPercent: percent, effectivePercent: result.effective },
      ipAddress: auth.ipAddress,
    });

    return { farmhouseId, name: farmhouse.name, ...result };
  }

  static async unsettle(auth: AuthContext, bookingId: string) {
    const settlement = await prisma.settlement.findUnique({ where: { bookingId } });
    if (!settlement) throw notFound('Settlement not found for this booking');

    await prisma.settlement.delete({ where: { id: settlement.id } });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'SETTLEMENT_REMOVED',
      entityType: 'settlement',
      entityId: settlement.id,
      beforeState: {
        bookingId,
        grossPaise: settlement.grossPaise,
        netPaise: settlement.netPaise,
      },
      ipAddress: auth.ipAddress,
    });

    return { removed: true };
  }
}
