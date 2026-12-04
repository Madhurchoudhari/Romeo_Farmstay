import type { UpdateCustomerProfileInput } from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import type { AuthContext } from '../types/express.js';

export class CustomerService {
  static async getProfile(auth: AuthContext) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: auth.userId },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        createdAt: true,
        customerProfile: {
          select: { city: true, phoneVerifiedAt: true, isBlocked: true },
        },
      },
    });

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      city: user.customerProfile?.city ?? null,
      phoneVerifiedAt: user.customerProfile?.phoneVerifiedAt ?? null,
      createdAt: user.createdAt,
    };
  }

  static async updateProfile(input: UpdateCustomerProfileInput, auth: AuthContext) {
    const data: { fullName?: string } = {};
    if (input.fullName !== undefined) data.fullName = input.fullName;

    if (data.fullName !== undefined) {
      await prisma.user.update({
        where: { id: auth.userId },
        data,
      });
    }

    if (input.city !== undefined) {
      await prisma.customerProfile.upsert({
        where: { userId: auth.userId },
        create: { userId: auth.userId, city: input.city ?? undefined },
        update: { city: input.city ?? null },
      });
    }

    return CustomerService.getProfile(auth);
  }
}
