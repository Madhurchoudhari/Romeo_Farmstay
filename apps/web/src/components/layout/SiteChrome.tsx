'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/#farmhouses', label: 'Farmhouses' },
  { href: '/#gallery', label: 'Gallery' },
  { href: '/#guest-stories', label: 'Stories' },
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
        alt="Roamio Farmstay logo"
        className="h-9 w-9 object-contain"
      />
      <span>Roamio Farmstay</span>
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

export function Footer({
  tagline = 'Curated private farmhouses surrounded by greenery, verified availability, and transparent INR pricing.',
  location = 'Chhatrapati Sambhajinagar, Maharashtra',
}: {
  tagline?: string;
  location?: string;
}) {
  const year = new Date().getFullYear();
  const linkClass =
    'inline-flex min-h-[36px] items-center text-xs text-[#EDF2E9]/70 transition-colors hover:text-white';

  return (
    <footer className="bg-primary text-[#EDF2E9]">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <Wordmark light />
          <p className="mt-4 max-w-xs text-xs leading-relaxed text-[#EDF2E9]/65">
            {tagline}
          </p>
          <p className="mt-4 text-xs text-[#EDF2E9]/50">{location}</p>
          <div className="mt-3 flex flex-col gap-1 text-xs text-[#EDF2E9]/60">
            <a href="mailto:help@raomiofarmstay.com" className="transition-colors hover:text-white">
              help@raomiofarmstay.com
            </a>
            <a href="tel:+919130363914" className="transition-colors hover:text-white">
              +91 91303 63914
            </a>
          </div>
        </div>

        <nav aria-label="Explore">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
            Explore
          </p>
          <div className="mt-3 flex flex-col">
            <Link href="/#farmhouses" className={linkClass}>Farmhouses</Link>
            <Link href="/#gallery" className={linkClass}>Gallery</Link>
            <Link href="/#guest-stories" className={linkClass}>Guest Stories</Link>
            <Link href="/search" className={linkClass}>Search Stays</Link>
          </div>
        </nav>

        <nav aria-label="Company">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
            Company
          </p>
          <div className="mt-3 flex flex-col">
            <Link href="/about" className={linkClass}>About Us</Link>
            <Link href="/contact" className={linkClass}>Contact</Link>
            <Link href="/faq" className={linkClass}>FAQs</Link>
            <Link href="/account" className={linkClass}>My Bookings</Link>
          </div>
        </nav>

        <nav aria-label="Policies">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sage">
            Policies
          </p>
          <div className="mt-3 flex flex-col">
            <Link href="/terms" className={linkClass}>Terms of Service</Link>
            <Link href="/privacy" className={linkClass}>Privacy Policy</Link>
            <Link href="/cancellation-policy" className={linkClass}>Cancellation Policy</Link>
          </div>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-[11px] text-[#EDF2E9]/50 sm:flex-row sm:px-6">
          <p>© {year} Roamio Farmstay. All rights reserved.</p>
          <p>Handpicked farm stays · Verified stays · Honest pricing</p>
        </div>
      </div>
    </footer>
  );
}
