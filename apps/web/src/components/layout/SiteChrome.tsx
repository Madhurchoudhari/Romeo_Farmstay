'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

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
      className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap font-serif text-lg font-bold tracking-tight transition-colors sm:text-xl ${
        light ? 'text-[#F7F6F0]' : 'text-primary'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/images/logo.png"
        alt="Romeo Farmstay logo"
        className="h-9 w-9 object-contain"
      />
      <span>Romeo Farmstay</span>
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const drawerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openDrawer = () => {
    if (drawerTimer.current) clearTimeout(drawerTimer.current);
    setDrawerVisible(true);
    requestAnimationFrame(() => requestAnimationFrame(() => setDrawerOpen(true)));
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    drawerTimer.current = setTimeout(() => setDrawerVisible(false), 320);
  };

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
      if (e.key === 'Escape') closeDrawer();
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
            : 'border-b border-black/5 bg-[#F7F6F0]/70 text-[#234735] shadow-sm backdrop-blur-[24px] backdrop-saturate-150'
        }`}
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Wordmark light={transparentMode} />

          <nav aria-label="Main navigation" className="hidden items-center gap-6 text-sm font-medium md:flex">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[44px] items-center transition-colors duration-250 ${
                  transparentMode
                    ? 'text-[#F7F6F0]/90 hover:text-sage'
                    : 'text-[#234735]/80 hover:text-primary'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/account"
              className={`inline-flex min-h-[44px] items-center text-xs font-medium transition-colors duration-250 ${
                transparentMode
                  ? 'text-[#F7F6F0]/80 hover:text-white'
                  : 'text-[#234735]/70 hover:text-primary'
              }`}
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
            onClick={openDrawer}
            aria-label="Open navigation menu"
            aria-expanded={drawerOpen}
            className={`group inline-flex h-10 w-10 items-center justify-center rounded-full transition-all duration-300 hover:scale-110 active:scale-90 md:hidden ${
              transparentMode
                ? 'text-[#F7F6F0] hover:bg-white/15'
                : 'text-[#234735] hover:bg-black/5'
            }`}
          >
            <span className="relative block h-5 w-5">
              <Menu className="absolute inset-0 h-5 w-5 transition-all duration-300 group-hover:rotate-90" />
            </span>
          </button>
        </div>
      </header>

      {/* Mobile Slide-In Drawer */}
      {drawerVisible && (
        <div
          className={`fixed inset-0 z-50 bg-black/30 backdrop-blur-xs transition-opacity duration-300 md:hidden ${
            drawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={closeDrawer}
        >
          <aside
            aria-label="Mobile navigation"
            className={`ml-auto flex h-full w-72 max-w-[85vw] flex-col justify-between border-l border-black/5 bg-[#F7F6F0]/95 p-6 text-[#234735] shadow-2xl backdrop-blur-2xl transition-transform duration-300 ease-out ${
              drawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
            style={{
              paddingTop: 'max(1.5rem, env(safe-area-inset-top))',
              paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-black/10 pb-4">
                <Wordmark />
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close navigation menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#234735] transition-all duration-300 hover:rotate-90 hover:bg-black/5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeDrawer}
                    className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-[#234735]/85 transition-colors hover:bg-black/5 hover:text-primary"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/account"
                  onClick={closeDrawer}
                  className="flex min-h-[44px] items-center rounded-lg px-3 text-base font-medium text-[#234735]/85 transition-colors hover:bg-black/5 hover:text-primary"
                >
                  My Bookings
                </Link>
              </div>
            </div>

            <Link
              href="/#booking"
              onClick={closeDrawer}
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
