import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';

type ValidationTarget = 'body' | 'query' | 'params';

export function validate(schema: ZodTypeAny, target: ValidationTarget = 'body') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed: unknown = schema.parse(req[target]);
    if (target === 'body') {
      req.validatedBody = parsed;
    } else if (target === 'query') {
      req.validatedQuery = parsed;
    } else {
      req.validatedParams = parsed;
    }
    next();
  };
}
