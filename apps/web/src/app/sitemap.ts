import type { MetadataRoute } from 'next';
import { webApi } from '@/lib/apiClient';
import { addDaysIso, getTodayIsoInTimezone } from '@/lib/format';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const staticRoutes = [
    '',
    '/search',
    '/about',
    '/contact',
    '/faq',
    '/terms',
    '/privacy',
    '/cancellation-policy',
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
  }));

  try {
    const today = getTodayIsoInTimezone('Asia/Kolkata');
    const res = await webApi.searchFarmhouses({
      check_in: addDaysIso(today, 7),
      check_out: addDaysIso(today, 9),
      guests: 2,
      page: 1,
      limit: 100,
    });
    const farmhouseRoutes = res.data.map((fh) => ({
      url: `${baseUrl}/farmhouses/${fh.slug}`,
      lastModified: new Date(),
    }));
    return [...staticRoutes, ...farmhouseRoutes];
  } catch {
    return staticRoutes;
  }
}
