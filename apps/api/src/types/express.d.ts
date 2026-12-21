export interface AuthContext {
  userId: string;
  sessionId: string;
  roles: string[];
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
