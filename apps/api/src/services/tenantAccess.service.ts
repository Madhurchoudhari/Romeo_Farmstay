import { RoleName } from '@romeo/shared';
import { forbidden } from '../lib/errors.js';
import type { AuthContext } from '../types/express.js';

const SYSTEM_STAFF_ROLES = new Set<string>([RoleName.SUPER_ADMIN, RoleName.CUSTOMER]);

export class TenantScopeService {
  /**
   * Farmhouse staff = any role that is not a system CUSTOMER/SUPER_ADMIN role.
   * Covers FARMHOUSE_ADMIN plus farmhouse-scoped custom staff roles (e.g. MANAGER).
   */
  static isFarmhouseStaff(auth: AuthContext): boolean {
    return auth.roles.some((r) => !SYSTEM_STAFF_ROLES.has(r));
  }

  /**
   * Verifies that the authenticated user has access to the target farmhouse.
   * For farmhouse staff, allowed farmhouse IDs come strictly from DB assignments in AuthContext.
   */
  static assertFarmhouseAccess(auth: AuthContext, farmhouseId: string): void {
    if (auth.roles.includes(RoleName.SUPER_ADMIN)) {
      return;
    }

    if (this.isFarmhouseStaff(auth) && auth.assignedFarmhouseIds.includes(farmhouseId)) {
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

    if (this.isFarmhouseStaff(auth)) {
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
      this.isFarmhouseStaff(auth) &&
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
