import { ErrorCode } from '@romeo/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details?: unknown;

  constructor(statusCode: number, code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): AppError {
  return new AppError(400, ErrorCode.VALIDATION_ERROR, message, details);
}

export function unauthorized(message = 'Authentication required', code = ErrorCode.UNAUTHORIZED): AppError {
  return new AppError(401, code, message);
}

export function forbidden(message = 'You do not have permission to perform this action'): AppError {
  return new AppError(403, ErrorCode.FORBIDDEN, message);
}

export function notFound(message = 'Resource not found'): AppError {
  return new AppError(404, ErrorCode.NOT_FOUND, message);
}

export function conflict(message: string, code = ErrorCode.CONFLICT): AppError {
  return new AppError(409, code, message);
}

export function tooManyRequests(message = 'Too many requests. Please try again later.'): AppError {
  return new AppError(429, ErrorCode.RATE_LIMITED, message);
}
