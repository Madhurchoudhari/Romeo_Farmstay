import { Link } from 'react-router-dom';
import { Button, Card } from '../components/ui/Primitives.js';

export function ForbiddenPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-4">
      <Card className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">403</p>
        <h1 className="mt-2 font-serif text-2xl font-bold text-ink">Access Restricted</h1>
        <p className="mt-2 text-sm text-ink-muted">
          You do not have permission to view this page. Contact your platform administrator if you
          believe this is an error.
        </p>
        <div className="mt-5">
          <Link to="/">
            <Button variant="primary">Go to Home</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
