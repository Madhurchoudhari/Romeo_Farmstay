import { Router } from 'express';
import {
  adminLoginSchema,
  logoutSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshTokenSchema,
  type AdminLoginInput,
  type LogoutInput,
  type OtpRequestInput,
  type OtpVerifyInput,
  type RefreshTokenInput,
} from '@romeo/shared';
import { authenticate, getAuth, getClientIp } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { AuthService } from '../../services/auth.service.js';

export const authRouter = Router();

authRouter.post('/admin/login', validate(adminLoginSchema), async (req, res, next) => {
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
});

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

authRouter.post('/otp/request', validate(otpRequestSchema), async (req, res, next) => {
  try {
    const result = await AuthService.requestCustomerOtp(req.validatedBody as OtpRequestInput, {
      ipAddress: getClientIp(req),
      correlationId: req.correlationId,
    });
    res.status(200).json({ data: result });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/otp/verify', validate(otpVerifySchema), async (req, res, next) => {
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
});
