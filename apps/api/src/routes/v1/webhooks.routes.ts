import express, { Router } from 'express';
import {
  WebhookService,
  type RazorpayWebhookPayload,
} from '../../services/webhook.service.js';

export const webhooksRouter = Router();

webhooksRouter.post(
  '/razorpay',
  express.raw({ type: 'application/json', limit: '1mb' }),
  async (req, res, next) => {
    try {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body ?? {}));

      const signature = req.header('x-razorpay-signature');
      const eventIdHeader = req.header('x-razorpay-event-id');
      const parsed = JSON.parse(rawBody.toString('utf8')) as RazorpayWebhookPayload;

      const result = await WebhookService.receiveRazorpayWebhook(
        rawBody,
        signature,
        eventIdHeader,
        parsed
      );

      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);
