import type { Metadata } from 'next';
import { DM_Sans, Playfair_Display } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer, Header } from '@/components/layout/SiteChrome';
import { Providers } from '@/components/Providers';
import './globals.css';

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-dm-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'Romeo Farmstay — Private Nature Retreats & Luxury Farmhouses',
    template: '%s | Romeo Farmstay',
  },
  description:
    'Discover curated private farmhouses surrounded by greenery. Live availability, transparent INR pricing, and peaceful weekend getaways.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${playfair.variable} ${dmSans.variable} scroll-smooth`}>
      <body className="flex min-h-screen flex-col overflow-x-hidden bg-cream text-ink antialiased">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
