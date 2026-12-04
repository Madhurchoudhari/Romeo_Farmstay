'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Trees, X } from 'lucide-react';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/#farmhouses', label: 'Farmhouses' },
  { href: '/#gallery', label: 'Gallery' },
  { href: '/#experiences', label: 'Experiences' },
  { href: '/contact', label: 'Contact' },
] as const;

export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-[44px] items-center gap-2 font-serif text-xl font-bold tracking-tight transition-colors ${
        light ? 'text-[#F7F6F0]' : 'text-primary'
      }`}
    >
      <Trees className={`h-5 w-5 ${light ? 'text-sage' : 'text-primary'}`} />
      <span>Romeo Farmstay</span>
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const transparentMode = isHome && !scrolled;

  return (
    <>
      <header
        className={`${isHome ? 'fixed inset-x-0 top-0' : 'sticky top-0'} z-40 transition-all duration-300 ${
          transparentMode
            ? 'bg-gradient-to-b from-[#1B3829]/80 to-transparent text-[#F7F6F0]'
            : 'border-b border-white/10 bg-[#234735]/95 text-[#F7F6F0] shadow-sm backdrop-blur-md'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Wordmark light />

          <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] items-center text-[#F7F6F0]/90 transition-colors duration-250 hover:text-sage"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/account"
              className="inline-flex min-h-[44px] items-center text-xs font-medium text-[#F7F6F0]/80 transition-colors duration-250 hover:text-white"
            >
              My Bookings
            </Link>
            <Link href="/#booking" className="btn-book-now">
              <span className="btn-book-now-inner min-h-[40px] px-5 py-1.5 text-xs">
                Book Now
              </span>
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-[#234735]/60 text-[#F7F6F0] transition-colors duration-250 hover:bg-[#234735] md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile Slide-In Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs md:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            aria-label="Mobile navigation"
            className="ml-auto flex h-full w-72 max-w-[85vw] flex-col justify-between bg-[#234735] p-6 text-[#F7F6F0] shadow-2xl"
            style={{
              paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-white/15 pb-4">
                <Wordmark light />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-[#F7F6F0] hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-[#F7F6F0]/90 transition-colors hover:bg-white/10 hover:text-sage"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/account"
                  onClick={() => setDrawerOpen(false)}
                  className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-[#F7F6F0]/90 transition-colors hover:bg-white/10 hover:text-sage"
                >
                  My Bookings
                </Link>
              </div>
            </div>

            <Link
              href="/#booking"
              onClick={() => setDrawerOpen(false)}
              className="btn-book-now w-full"
            >
              <span className="btn-book-now-inner min-h-[46px] w-full px-5 py-2.5 text-sm">
                Book Now
              </span>
            </Link>
          </aside>
        </div>
      )}
    </>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface py-12 text-sm text-ink-muted">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:grid-cols-3 sm:px-6">
        <div>
          <Wordmark />
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            Curated private farmhouses surrounded by greenery, verified availability, and
            transparent INR pricing.
          </p>
        </div>
        <div className="space-y-2 text-xs">
          <p className="font-semibold uppercase tracking-wider text-ink">Company</p>
          <div className="flex flex-col gap-1.5">
            <Link href="/about" className="hover:text-primary">About Us</Link>
            <Link href="/contact" className="hover:text-primary">Contact</Link>
            <Link href="/faq" className="hover:text-primary">FAQs</Link>
          </div>
        </div>
        <div className="space-y-2 text-xs">
          <p className="font-semibold uppercase tracking-wider text-ink">Policies</p>
          <div className="flex flex-col gap-1.5">
            <Link href="/terms" className="hover:text-primary">Terms of Service</Link>
            <Link href="/privacy" className="hover:text-primary">Privacy Policy</Link>
            <Link href="/cancellation-policy" className="hover:text-primary">Cancellation Policy</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
