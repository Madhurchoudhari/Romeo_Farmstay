import { prisma } from '../src/lib/prisma.js';
const counts = await prisma.notificationOutbox.groupBy({ by: ['status','channel'], _count: { _all: true } });
console.log(JSON.stringify(counts, null, 1));
const pending = await prisma.notificationOutbox.findMany({ where: { status: { in: ['PENDING','FAILED'] } }, select: { id: true, status: true, channel: true, template: true, bookingId: true, attempts: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take: 40 });
console.log(JSON.stringify(pending, null, 1));
await prisma.$disconnect();
