import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { RoleName } from '@romeo/shared';
import { useAuth } from './AuthContext.js';

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: RoleName[];
  children: ReactNode;
}) {
  const { isAuthenticated, isInitializing, user } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-ink-muted">
        Loading session...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.some((r) => user.roles.includes(r))) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
