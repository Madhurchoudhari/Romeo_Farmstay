import { BookingState, PaymentState } from '@prisma/client';
import { addDaysIso, getLocalTodayIso, toUtcDate } from '../lib/date.js';
import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';
import { TenantScopeService } from './tenantAccess.service.js';

export class AdminDashboardService {
  static async getDashboard(farmhouseId: string, auth: AuthContext) {
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: { id: true, name: true, timezone: true },
    });
    if (!farmhouse) throw notFound('Farmhouse not found');

    const todayIso = getLocalTodayIso(farmhouse.timezone);
    const todayDate = toUtcDate(todayIso);
    const next30Date = toUtcDate(addDaysIso(todayIso, 30));

    const [
      arrivalsToday,
      departuresToday,
      pendingRequestsCount,
      upcomingStays,
      revenueAgg,
      activeBookingsNext30,
    ] = await Promise.all([
      prisma.booking.findMany({
        where: {
          farmhouseId,
          checkIn: todayDate,
          bookingState: { in: [BookingState.CONFIRMED, BookingState.CHECKED_IN] },
        },
        select: {
          id: true,
          referenceCode: true,
          customerName: true,
          guestCount: true,
          bookingState: true,
          checkIn: true,
          checkOut: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          farmhouseId,
          checkOut: todayDate,
          bookingState: { in: [BookingState.CHECKED_IN, BookingState.CONFIRMED] },
        },
        select: {
          id: true,
          referenceCode: true,
          customerName: true,
          guestCount: true,
          bookingState: true,
          checkIn: true,
          checkOut: true,
        },
      }),
      prisma.booking.count({
        where: { farmhouseId, bookingState: BookingState.REQUESTED },
      }),
      prisma.booking.findMany({
        where: {
          farmhouseId,
          checkIn: { gte: todayDate },
          bookingState: { in: [BookingState.CONFIRMED, BookingState.REQUESTED] },
        },
        orderBy: { checkIn: 'asc' },
        take: 10,
        select: {
          id: true,
          referenceCode: true,
          customerName: true,
          guestCount: true,
          bookingState: true,
          paymentState: true,
          checkIn: true,
          checkOut: true,
          totalPaise: true,
          paidPaise: true,
        },
      }),
      prisma.booking.aggregate({
        where: {
          farmhouseId,
          paymentState: { in: [PaymentState.CAPTURED, PaymentState.PAID, PaymentState.PARTIALLY_PAID] },
        },
        _sum: { paidPaise: true, totalPaise: true },
      }),
      prisma.booking.findMany({
        where: {
          farmhouseId,
          bookingState: { in: [BookingState.CONFIRMED, BookingState.CHECKED_IN] },
          checkIn: { lt: next30Date },
          checkOut: { gt: todayDate },
        },
        select: { checkIn: true, checkOut: true },
      }),
    ]);

    // Calculate booked nights in next 30 days
    let bookedNights = 0;
    const windowStartMs = todayDate.getTime();
    const windowEndMs = next30Date.getTime();
    for (const b of activeBookingsNext30) {
      const s = Math.max(windowStartMs, b.checkIn.getTime());
      const e = Math.min(windowEndMs, b.checkOut.getTime());
      if (e > s) {
        bookedNights += Math.round((e - s) / 86_400_000);
      }
    }

    return {
      farmhouseId: farmhouse.id,
      farmhouseName: farmhouse.name,
      localDate: todayIso,
      pendingRequestsCount,
      arrivalsToday,
      departuresToday,
      upcomingStays,
      occupancyPercent30d: Math.min(100, Math.round((bookedNights / 30) * 100)),
      totalCollectedPaise: revenueAgg._sum.paidPaise ?? 0,
      totalBookedPaise: revenueAgg._sum.totalPaise ?? 0,
    };
  }

  static async listAdminNotifications(auth: AuthContext, limit = 30) {
    const scopeFilter = TenantScopeService.getScopedFarmhouseFilter(auth);
    return prisma.notificationOutbox.findMany({
      where: {
        readAt: null,
        OR: [
          { recipientUserId: auth.userId },
          { booking: scopeFilter },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
  }

  static async markAdminNotificationRead(id: string, auth: AuthContext) {
    const scopeFilter = TenantScopeService.getScopedFarmhouseFilter(auth);
    const item = await prisma.notificationOutbox.findFirst({
      where: {
        id,
        OR: [
          { recipientUserId: auth.userId },
          { booking: scopeFilter },
        ],
      },
      select: { id: true, readAt: true },
    });
    if (!item) throw notFound('Notification not found');
    if (!item.readAt) {
      await prisma.notificationOutbox.update({
        where: { id: item.id },
        data: { readAt: new Date() },
      });
    }
  }
}
