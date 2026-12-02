import Link from 'next/link';
import { Trees } from 'lucide-react';

export function Wordmark() {
  return (
    <Link href="/" className="inline-flex items-center gap-2 font-serif text-xl font-bold text-primary">
      <Trees className="h-5 w-5 text-terracotta" />
      <span>Romeo Farmstay</span>
    </Link>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Wordmark />
        <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm font-medium text-ink">
          <Link href="/search" className="hidden hover:text-primary sm:inline">
            Explore
          </Link>
          <Link href="/faq" className="hidden hover:text-primary sm:inline">
            Help &amp; FAQ
          </Link>
          <Link
            href="/account"
            className="rounded-md border border-border bg-cream px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground"
          >
            My Bookings
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-surface py-10 text-sm text-ink-muted">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-3">
        <div>
          <Wordmark />
          <p className="mt-2 text-xs">
            Curated private farmhouses across India with verified availability and transparent pricing.
          </p>
        </div>
        <div className="space-y-2 text-xs">
          <p className="font-semibold uppercase tracking-wide text-ink">Company</p>
          <div className="flex flex-col gap-1">
            <Link href="/about" className="hover:text-primary">About Us</Link>
            <Link href="/contact" className="hover:text-primary">Contact</Link>
            <Link href="/faq" className="hover:text-primary">FAQs</Link>
          </div>
        </div>
        <div className="space-y-2 text-xs">
          <p className="font-semibold uppercase tracking-wide text-ink">Policies</p>
          <div className="flex flex-col gap-1">
            <Link href="/terms" className="hover:text-primary">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-primary">Privacy Policy</Link>
            <Link href="/cancellation-policy" className="hover:text-primary">Cancellation Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
