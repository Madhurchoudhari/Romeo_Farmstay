import { Router } from 'express';
import {
  adminLoginSchema,
  changePasswordSchema,
  logoutSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshTokenSchema,
  uuidSchema,
  type AdminLoginInput,
  type ChangePasswordInput,
  type LogoutInput,
  type OtpRequestInput,
  type OtpVerifyInput,
  type RefreshTokenInput,
} from '@romeo/shared';
import { z } from 'zod';
import { authenticate, getAuth, getClientIp } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { AuthService } from '../../services/auth.service.js';

export const authRouter = Router();

const adminLoginRateLimit = createRateLimiter({
  keyPrefix: 'auth_admin_login_ip',
  windowSeconds: 900,
  maxRequests: 100,
  message: 'Too many login attempts from this IP. Please try again later.',
});

const otpRequestRateLimit = createRateLimiter({
  keyPrefix: 'auth_otp_req_ip',
  windowSeconds: 900,
  maxRequests: 15,
  message: 'Too many OTP requests from this IP. Please try again later.',
});

const otpVerifyRateLimit = createRateLimiter({
  keyPrefix: 'auth_otp_verify_ip',
  windowSeconds: 900,
  maxRequests: 25,
  message: 'Too many OTP verification attempts from this IP. Please try again later.',
});

authRouter.post(
  '/admin/login',
  adminLoginRateLimit,
  validate(adminLoginSchema),
  async (req, res, next) => {
    try {
      const tokens = await AuthService.loginAdmin(req.validatedBody as AdminLoginInput, {
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
        correlationId: req.correlationId,
      });
      res.status(200).json({ data: tokens });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/refresh', validate(refreshTokenSchema), async (req, res, next) => {
  try {
    const tokens = await AuthService.refreshTokens(req.validatedBody as RefreshTokenInput, {
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'],
      correlationId: req.correlationId,
    });
    res.status(200).json({ data: tokens });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      await AuthService.changePassword(
        auth.userId,
        auth.sessionId,
        req.validatedBody as ChangePasswordInput,
        { ipAddress: auth.ipAddress, correlationId: req.correlationId }
      );
      res.status(200).json({ data: { updated: true } });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get('/sessions', authenticate, async (req, res, next) => {
  try {
    const auth = getAuth(req);
    const sessions = await AuthService.listSessions(auth.userId);
    res.status(200).json({ data: sessions });
  } catch (err) {
    next(err);
  }
});

authRouter.delete(
  '/sessions/:id',
  authenticate,
  validate(z.object({ id: uuidSchema }), 'params'),
  async (req, res, next) => {
    try {
      const auth = getAuth(req);
      const { id } = req.validatedParams as { id: string };
      await AuthService.revokeSessionById(auth.userId, id, {
        ipAddress: auth.ipAddress,
        correlationId: req.correlationId,
      });
      res.status(200).json({ data: { revoked: true } });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/logout', authenticate, validate(logoutSchema), async (req, res, next) => {
  try {
    const auth = getAuth(req);
    await AuthService.logout(auth.userId, auth.sessionId, req.validatedBody as LogoutInput, {
      ipAddress: auth.ipAddress,
      correlationId: req.correlationId,
    });
    res.status(200).json({ data: { revoked: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/otp/request',
  otpRequestRateLimit,
  validate(otpRequestSchema),
  async (req, res, next) => {
    try {
      const result = await AuthService.requestCustomerOtp(req.validatedBody as OtpRequestInput, {
        ipAddress: getClientIp(req),
        correlationId: req.correlationId,
      });
      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/otp/verify',
  otpVerifyRateLimit,
  validate(otpVerifySchema),
  async (req, res, next) => {
    try {
      const tokens = await AuthService.verifyCustomerOtp(req.validatedBody as OtpVerifyInput, {
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'],
        correlationId: req.correlationId,
      });
      res.status(200).json({ data: tokens });
    } catch (err) {
      next(err);
    }
  }
);
