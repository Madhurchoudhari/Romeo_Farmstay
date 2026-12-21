import crypto from 'node:crypto';
import type {
  CreateSupportTicketInput,
  SupportTicketsQuery,
  UpdateSupportTicketInput,
} from '@romeo/shared';
import { SupportTicketStatus, SettingScope } from '@prisma/client';
import { SETTING_KEYS } from '@romeo/shared';
import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { formatPaginatedResult } from '../utils/pagination.js';
import { recordAuditLog } from './audit.service.js';
import type { AuthContext } from '../types/express.js';

function generateReferenceCode(): string {
  return `TKT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export class SupportService {
  /** Public, non-sensitive platform contact info (e.g. support phone for the "Call Support" button). */
  static async getPublicConfig() {
    const setting = await prisma.setting.findFirst({
      where: { scope: SettingScope.GLOBAL, farmhouseId: null, key: SETTING_KEYS.SUPPORT_PHONE },
      select: { value: true },
    });
    const raw = setting?.value;
    const supportPhone = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
    return { supportPhone };
  }

  static async createTicket(input: CreateSupportTicketInput, userId?: string) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await prisma.supportTicket.create({
          data: {
            referenceCode: generateReferenceCode(),
            userId: userId ?? null,
            reporterName: input.reporterName ?? null,
            reporterPhone: input.reporterPhone ?? null,
            reporterEmail: input.reporterEmail ?? null,
            farmhouseId: input.farmhouseId ?? null,
            category: input.category,
            subject: input.subject,
            message: input.message,
          },
          include: {
            farmhouse: { select: { id: true, name: true } },
            reporter: { select: { id: true, fullName: true } },
          },
        });
      } catch (err) {
        // Retry on unique reference collision
        if (attempt === 2) throw err;
      }
    }
    throw new Error('unreachable');
  }

  static async listTickets(query: SupportTicketsQuery) {
    const { page, limit, status, category } = query;
    const skip = (page - 1) * limit;

    const where = {
      ...(status ? { status } : {}),
      ...(category ? { category } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          farmhouse: { select: { id: true, name: true } },
          reporter: { select: { id: true, fullName: true, email: true, phone: true } },
        },
      }),
      prisma.supportTicket.count({ where }),
    ]);

    return formatPaginatedResult(items, total, page, limit);
  }

  static async updateTicket(
    id: string,
    input: UpdateSupportTicketInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const existing = await prisma.supportTicket.findUnique({ where: { id } });
    if (!existing) throw notFound('Support ticket not found');

    const resolved =
      input.status === SupportTicketStatus.RESOLVED ||
      input.status === SupportTicketStatus.CLOSED;

    const updated = await prisma.supportTicket.update({
      where: { id },
      data: {
        ...(input.status ? { status: input.status } : {}),
        ...(input.resolutionNote !== undefined
          ? { resolutionNote: input.resolutionNote }
          : {}),
        ...(resolved && !existing.resolvedAt ? { resolvedAt: new Date() } : {}),
        ...(!resolved && existing.resolvedAt ? { resolvedAt: null } : {}),
      },
      include: {
        farmhouse: { select: { id: true, name: true } },
        reporter: { select: { id: true, fullName: true } },
      },
    });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'SUPPORT_TICKET_UPDATED',
      entityType: 'support_ticket',
      entityId: id,
      beforeState: { status: existing.status, resolutionNote: existing.resolutionNote },
      afterState: { status: updated.status, resolutionNote: updated.resolutionNote },
      ipAddress: auth.ipAddress,
      correlationId,
    });

    return updated;
  }

  static async listErrorLogs(limit = 50) {
    const items = await prisma.errorLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return { data: items };
  }

  static async logError(entry: {
    correlationId?: string;
    method?: string;
    path?: string;
    statusCode?: number;
    message: string;
    stack?: string;
    userId?: string;
  }) {
    try {
      await prisma.errorLog.create({
        data: {
          correlationId: entry.correlationId ?? null,
          method: entry.method ?? null,
          path: entry.path ?? null,
          statusCode: entry.statusCode ?? null,
          message: entry.message.slice(0, 4000),
          stack: entry.stack?.slice(0, 8000) ?? null,
          userId: entry.userId ?? null,
        },
      });
    } catch {
      // Never let error logging break request handling
    }
  }
}
