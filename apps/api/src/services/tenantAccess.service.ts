import { RoleName } from '@romeo/shared';
import { forbidden } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';

export class TenantScopeService {
  /**
   * Verifies that the authenticated user has access to the target farmhouse.
   * For FARMHOUSE_ADMIN, allowed farmhouse IDs come strictly from DB assignments in AuthContext.
   */
  static assertFarmhouseAccess(auth: AuthContext, farmhouseId: string): void {
    if (auth.roles.includes(RoleName.SUPER_ADMIN)) {
      return;
    }

    if (
      auth.roles.includes(RoleName.FARMHOUSE_ADMIN) &&
      auth.assignedFarmhouseIds.includes(farmhouseId)
    ) {
      return;
    }

    throw forbidden('You do not have access to this farmhouse');
  }

  /**
   * Computes a Prisma-compatible farmhouseId filter scoped to the caller's DB assignments.
   * Never trusts a client-supplied farmhouseId without membership verification.
   */
  static getScopedFarmhouseFilter(
    auth: AuthContext,
    requestedFarmhouseId?: string
  ): { farmhouseId?: string | { in: string[] } } {
    if (auth.roles.includes(RoleName.SUPER_ADMIN)) {
      return requestedFarmhouseId ? { farmhouseId: requestedFarmhouseId } : {};
    }

    if (auth.roles.includes(RoleName.FARMHOUSE_ADMIN)) {
      if (requestedFarmhouseId) {
        if (!auth.assignedFarmhouseIds.includes(requestedFarmhouseId)) {
          throw forbidden('You do not have access to the requested farmhouse');
        }
        return { farmhouseId: requestedFarmhouseId };
      }
      return { farmhouseId: { in: auth.assignedFarmhouseIds } };
    }

    throw forbidden('Access denied');
  }

  /**
   * Ensures a customer can only access their own bookings.
   */
  static assertCustomerBookingAccess(
    auth: AuthContext,
    booking: { customerId: string; farmhouseId: string }
  ): void {
    if (auth.roles.includes(RoleName.SUPER_ADMIN)) {
      return;
    }

    if (
      auth.roles.includes(RoleName.FARMHOUSE_ADMIN) &&
      auth.assignedFarmhouseIds.includes(booking.farmhouseId)
    ) {
      return;
    }

    if (auth.roles.includes(RoleName.CUSTOMER) && booking.customerId === auth.userId) {
      return;
    }

    throw forbidden('You do not have access to this booking');
  }
}
