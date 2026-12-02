import { Link } from 'react-router-dom';
import { Button, Card } from '../components/ui/Primitives.js';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream p-4">
      <Card className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">404</p>
        <h1 className="mt-2 font-serif text-2xl font-bold text-ink">Page Not Found</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="mt-5">
          <Link to="/">
            <Button variant="primary">Return Home</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
