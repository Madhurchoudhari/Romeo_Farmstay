import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { adminLoginSchema, RoleName, type AdminLoginInput } from '@romeo/shared';
import { useAuth } from '../auth/AuthContext.js';
import { Button, Card, FormField, Input } from '../components/ui/Primitives.js';
import { ApiClientError } from '../lib/apiClient.js';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginInput>({
    resolver: zodResolver(adminLoginSchema),
  });

  const onSubmit = async (data: AdminLoginInput) => {
    setServerError('');
    try {
      const user = await login(data);
      if (user.roles.includes(RoleName.SUPER_ADMIN)) {
        void navigate('/superadmin/farmhouses', { replace: true });
      } else {
        void navigate('/admin/bookings', { replace: true });
      }
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.'
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-4">
      <Card className="w-full max-w-md p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-serif text-2xl font-bold text-primary">Romeo Farmstay</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Sign in to the Admin &amp; Operations Portal
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mt-5 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="mt-6 space-y-4">
          <FormField label="Email Address" htmlFor="login-email" error={errors.email?.message}>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="admin@romeofarmstay.local"
              {...register('email')}
            />
          </FormField>

          <FormField label="Password" htmlFor="login-password" error={errors.password?.message}>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...register('password')}
            />
          </FormField>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
