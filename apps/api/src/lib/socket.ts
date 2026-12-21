import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { RoleName } from '@romeo/shared';
import { env } from '../config/env.js';
import { logger } from './logger.js';
import { prisma } from './prisma.js';
import { verifyAccessToken } from './jwt.js';

let io: Server | null = null;

export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()),
      credentials: true,
    },
    path: '/socket.io',
  });

  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.headers.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : undefined);
      if (!token) return next(new Error('unauthorized'));

      const payload = verifyAccessToken(token);
      const session = await prisma.session.findUnique({
        where: { id: payload.sessionId },
        select: { id: true, userId: true, revokedAt: true, expiresAt: true },
      });
      if (!session || session.userId !== payload.sub || session.revokedAt !== null) {
        return next(new Error('unauthorized'));
      }
      if (session.expiresAt <= new Date()) return next(new Error('unauthorized'));

      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, isActive: true, userRoles: { select: { role: { select: { name: true } } } } },
      });
      if (!user || !user.isActive) return next(new Error('unauthorized'));

      socket.data.userId = user.id;
      socket.data.roles = user.userRoles.map((ur) => ur.role.name);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(`user:${userId}`);

    socket.on('chat:join', async (payload: { conversationId?: string }) => {
      const conversationId = payload?.conversationId;
      if (!conversationId) return;
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        select: { userAId: true, userBId: true },
      });
      if (conv && (conv.userAId === userId || conv.userBId === userId)) {
        await socket.join(`conv:${conversationId}`);
      }
    });

    socket.on('chat:leave', (payload: { conversationId?: string }) => {
      if (payload?.conversationId) void socket.leave(`conv:${payload.conversationId}`);
    });
  });

  logger.info('Socket.IO initialized');
  return io;
}

export function getIo(): Server | null {
  return io;
}

/** Emit a new chat message to conversation room + conversation-list refresh to both users. */
export function emitChatMessage(
  conversationId: string,
  userAId: string,
  userBId: string,
  message: unknown
): void {
  if (!io) return;
  io.to(`conv:${conversationId}`).emit('chat:message', message);
  io.to(`user:${userAId}`).emit('chat:updated', { conversationId });
  io.to(`user:${userBId}`).emit('chat:updated', { conversationId });
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function isSuperAdminRoles(roles: string[]): boolean {
  return roles.includes(RoleName.SUPER_ADMIN);
}
