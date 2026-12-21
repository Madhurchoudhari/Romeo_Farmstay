import type { Metadata } from 'next';
import { DM_Sans, Playfair_Display } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer, Header } from '@/components/layout/SiteChrome';
import { Providers } from '@/components/Providers';
import { webApi } from '@/lib/apiClient';
import { DEFAULT_WEBSITE_CONTENT } from '@romeo/shared';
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
    default: 'Roamio Farmstay — Private Nature Retreats & Luxury Farmhouses',
    template: '%s | Roamio Farmstay',
  },
  description:
    'Discover curated private farmhouses surrounded by greenery. Live availability, transparent INR pricing, and peaceful weekend getaways.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  let footer = DEFAULT_WEBSITE_CONTENT.footer;
  try {
    const res = await webApi.getPublicContent();
    footer = res.data.footer;
  } catch {
    // keep defaults
  }

  return (
    <html lang="en" className={`${playfair.variable} ${dmSans.variable} scroll-smooth`}>
      <body className="flex min-h-screen flex-col overflow-x-hidden bg-cream text-ink antialiased">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer tagline={footer.tagline} location={footer.location} />
        </Providers>
      </body>
    </html>
  );
}
