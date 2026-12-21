import { NotificationChannel, NotificationTemplate, RoleName } from '@romeo/shared';
import { prisma } from '../lib/prisma.js';
import { forbidden, notFound } from '../lib/errors.js';
import { emitChatMessage } from '../lib/socket.js';
import { NotificationService } from './notification.service.js';
import type { AuthContext } from '../types/express.js';

interface ChatAttachment {
  url: string;
  type: 'image' | 'video' | 'file';
  name?: string;
}

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

async function getOrCreateConversation(userAId: string, userBId: string) {
  const [a, b] = orderedPair(userAId, userBId);
  return prisma.conversation.upsert({
    where: { userAId_userBId: { userAId: a, userBId: b } },
    update: {},
    create: { userAId: a, userBId: b },
  });
}

async function assertParticipant(conversationId: string, userId: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, userAId: true, userBId: true },
  });
  if (!conv) throw notFound('Conversation not found');
  if (conv.userAId !== userId && conv.userBId !== userId) {
    throw forbidden('Not a participant of this conversation');
  }
  return conv;
}

async function partnerInclude() {
  return {
    userA: {
      select: {
        id: true,
        fullName: true,
        farmhouseAssignments: {
          where: { isActive: true },
          select: { farmhouse: { select: { name: true } } },
        },
      },
    },
    userB: {
      select: {
        id: true,
        fullName: true,
        farmhouseAssignments: {
          where: { isActive: true },
          select: { farmhouse: { select: { name: true } } },
        },
      },
    },
  } as const;
}

export class ChatService {
  /** Users the current admin can chat with (superadmin -> farm admins; farm admin -> superadmins). */
  static async listContacts(auth: AuthContext) {
    const isSuper = auth.roles.includes(RoleName.SUPER_ADMIN);
    const targetRole = isSuper ? RoleName.FARMHOUSE_ADMIN : RoleName.SUPER_ADMIN;

    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        id: { not: auth.userId },
        userRoles: { some: { role: { name: targetRole, farmhouseId: null } } },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        farmhouseAssignments: {
          where: { isActive: true },
          select: { farmhouse: { select: { name: true } } },
        },
      },
      orderBy: { fullName: 'asc' },
      take: 200,
    });

    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      farmhouses: u.farmhouseAssignments.map((a) => a.farmhouse.name),
    }));
  }

  /** Find or create the 1:1 conversation between current user and target user. */
  static async openConversation(auth: AuthContext, targetUserId: string) {
    const isSuper = auth.roles.includes(RoleName.SUPER_ADMIN);
    const targetRole = isSuper ? RoleName.FARMHOUSE_ADMIN : RoleName.SUPER_ADMIN;

    const target = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        isActive: true,
        userRoles: { select: { role: { select: { name: true, farmhouseId: true } } } },
      },
    });
    if (!target || !target.isActive) throw notFound('User not found');
    const allowed = target.userRoles.some(
      (ur) => ur.role.name === targetRole && ur.role.farmhouseId === null
    );
    if (!allowed) throw forbidden('Cannot chat with this user');

    const conv = await getOrCreateConversation(auth.userId, targetUserId);
    return ChatService.getConversationDetail(conv.id, auth);
  }

  static async listConversations(auth: AuthContext) {
    const convs = await prisma.conversation.findMany({
      where: { OR: [{ userAId: auth.userId }, { userBId: auth.userId }] },
      include: {
        ...await partnerInclude(),
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            body: true,
            attachmentType: true,
            attachmentName: true,
            senderId: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
    });

    return convs.map((c) => {
      const partner = c.userAId === auth.userId ? c.userB : c.userA;
      const last = c.messages[0];
      return {
        id: c.id,
        partner: {
          id: partner.id,
          fullName: partner.fullName,
          farmhouses: partner.farmhouseAssignments.map((a) => a.farmhouse.name),
        },
        lastMessage: last
          ? {
              id: last.id,
              preview: last.body
                ? last.body.slice(0, 120)
                : last.attachmentType === 'image'
                  ? '📷 Photo'
                  : last.attachmentType === 'video'
                    ? '🎥 Video'
                    : `📎 ${last.attachmentName ?? 'File'}`,
              attachmentType: last.attachmentType,
              senderId: last.senderId,
              createdAt: last.createdAt,
            }
          : null,
        lastMessageAt: c.lastMessageAt,
        createdAt: c.createdAt,
      };
    });
  }

  static async getConversationDetail(conversationId: string, auth: AuthContext) {
    await assertParticipant(conversationId, auth.userId);
    const conv = await prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: await partnerInclude(),
    });
    const partnerRow = conv.userAId === auth.userId ? conv.userB : conv.userA;
    return {
      id: conv.id,
      partner: {
        id: partnerRow.id,
        fullName: partnerRow.fullName,
        farmhouses: partnerRow.farmhouseAssignments.map((a) => a.farmhouse.name),
      },
    };
  }

  static async listMessages(conversationId: string, auth: AuthContext, after?: Date) {
    await assertParticipant(conversationId, auth.userId);
    const messages = await prisma.chatMessage.findMany({
      where: {
        conversationId,
        ...(after ? { createdAt: { gt: after } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { sender: { select: { id: true, fullName: true } } },
    });
    return messages.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      senderName: m.sender.fullName,
      body: m.body,
      attachmentUrl: m.attachmentUrl,
      attachmentType: m.attachmentType,
      attachmentName: m.attachmentName,
      createdAt: m.createdAt,
    }));
  }

  static async sendMessage(
    conversationId: string,
    auth: AuthContext,
    input: { body?: string; attachment?: ChatAttachment }
  ) {
    const conv = await assertParticipant(conversationId, auth.userId);
    const body = input.body?.trim() || null;
    const att = input.attachment;
    if (!body && !att) {
      const { badRequest } = await import('../lib/errors.js');
      throw badRequest('Message body or attachment is required');
    }

    const message = await prisma.chatMessage.create({
      data: {
        conversationId,
        senderId: auth.userId,
        body,
        attachmentUrl: att?.url ?? null,
        attachmentType: att?.type ?? null,
        attachmentName: att?.name ?? null,
      },
      include: { sender: { select: { id: true, fullName: true } } },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: message.createdAt },
    });

    const payload = {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      senderName: message.sender.fullName,
      body: message.body,
      attachmentUrl: message.attachmentUrl,
      attachmentType: message.attachmentType,
      attachmentName: message.attachmentName,
      createdAt: message.createdAt,
    };
    emitChatMessage(conversationId, conv.userAId, conv.userBId, payload);

    const partnerId = conv.userAId === auth.userId ? conv.userBId : conv.userAId;
    const preview =
      message.body?.slice(0, 140) ??
      (message.attachmentType === 'image'
        ? '📷 Photo'
        : message.attachmentType === 'video'
          ? '🎥 Video'
          : `📎 ${message.attachmentName ?? 'File'}`);
    void NotificationService.enqueue({
      recipientUserId: partnerId,
      channel: NotificationChannel.PUSH,
      template: NotificationTemplate.CHAT_MESSAGE,
      recipientAddress: '',
      payload: {
        conversationId,
        senderId: auth.userId,
        senderName: message.sender.fullName,
        title: message.sender.fullName,
        body: preview,
        type: 'chat_message',
      },
    });

    return payload;
  }
}
