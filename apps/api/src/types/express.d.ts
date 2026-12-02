import type { RoleName } from '@romeo/shared';

export interface AuthContext {
  userId: string;
  sessionId: string;
  roles: RoleName[];
  permissions: string[];
  assignedFarmhouseIds: string[];
  ipAddress: string;
}

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
      auth?: AuthContext;
      validatedBody?: unknown;
      validatedQuery?: unknown;
      validatedParams?: unknown;
    }
  }
}
