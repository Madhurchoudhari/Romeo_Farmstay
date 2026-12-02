import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';
export const metadata = getStaticPageMetadata('privacy');
export default function PrivacyPage() {
  return <StaticPageView slug="privacy" />;
}
