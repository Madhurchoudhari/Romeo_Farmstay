import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { PermissionKey, uuidSchema } from '@romeo/shared';
import { authenticate, getAuth, requirePermission } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { badRequest } from '../../lib/errors.js';
import { ChatService } from '../../services/chat.service.js';

const router = Router();
router.use(authenticate, requirePermission(PermissionKey.CHAT_USE));

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'chat');
mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = /^(image\/|video\/|application\/(pdf|msword|vnd\.|zip|x-zip|octet-stream)|text\/)/;

const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
  webp: 'image/webp', heic: 'image/heic', bmp: 'image/bmp',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip', txt: 'text/plain', csv: 'text/csv',
};

function resolveMime(file: Express.Multer.File): string {
  if (file.mimetype && file.mimetype !== 'application/octet-stream') return file.mimetype;
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  return EXT_MIME[ext] ?? file.mimetype;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      let ext = path.extname(file.originalname).slice(0, 10);
      if (!ext) {
        const mime = file.mimetype !== 'application/octet-stream' ? file.mimetype : '';
        const guessed = Object.entries(EXT_MIME).find(([, m]) => m === mime)?.[0];
        if (guessed) ext = `.${guessed}`;
      }
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.test(file.mimetype)) cb(null, true);
    else cb(badRequest('File type not allowed'));
  },
});

function attachmentKind(mimetype: string): 'image' | 'video' | 'file' {
  if (mimetype.startsWith('image/')) return 'image';
  if (mimetype.startsWith('video/')) return 'video';
  return 'file';
}

const openConversationSchema = z.object({ userId: uuidSchema });
const sendMessageSchema = z.object({
  body: z.string().max(4000).optional(),
  attachmentUrl: z.string().max(600).optional(),
  attachmentType: z.enum(['image', 'video', 'file']).optional(),
  attachmentName: z.string().max(255).optional(),
});
const messagesQuerySchema = z.object({
  after: z.string().datetime({ offset: true }).optional(),
});

router.get('/contacts', async (req, res, next) => {
  try {
    const data = await ChatService.listContacts(getAuth(req));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

router.get('/conversations', async (req, res, next) => {
  try {
    const data = await ChatService.listConversations(getAuth(req));
    res.json({ data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/conversations',
  validate(openConversationSchema),
  async (req, res, next) => {
  try {
    const { userId } = req.validatedBody as z.infer<typeof openConversationSchema>;
    const data = await ChatService.openConversation(getAuth(req), userId);
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
  }
);

router.get(
  '/conversations/:id',
  validate(z.object({ id: uuidSchema }), 'params'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const data = await ChatService.getConversationDetail(id, getAuth(req));
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/conversations/:id/messages',
  validate(z.object({ id: uuidSchema }), 'params'),
  validate(messagesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const { after } = req.validatedQuery as z.infer<typeof messagesQuerySchema>;
      const data = await ChatService.listMessages(
        id,
        getAuth(req),
        after ? new Date(after) : undefined
      );
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/conversations/:id/messages',
  validate(z.object({ id: uuidSchema }), 'params'),
  validate(sendMessageSchema),
  async (req, res, next) => {
    try {
      const { id } = req.validatedParams as { id: string };
      const body = req.validatedBody as z.infer<typeof sendMessageSchema>;
      const data = await ChatService.sendMessage(id, getAuth(req), {
        body: body.body,
        attachment:
          body.attachmentUrl && body.attachmentType
            ? {
                url: body.attachmentUrl,
                type: body.attachmentType,
                name: body.attachmentName,
              }
            : undefined,
      });
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) throw badRequest('No file uploaded');
    const mime = resolveMime(req.file);
    const kind = attachmentKind(mime);
    res.status(201).json({
      data: {
        url: `/uploads/chat/${req.file.filename}`,
        type: kind,
        name: req.file.originalname,
        size: req.file.size,
      },
    });
  } catch (err) {
    next(err);
  }
});

export { router as chatRouter };
