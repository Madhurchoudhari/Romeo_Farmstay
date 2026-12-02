import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';
export const metadata = getStaticPageMetadata('terms');
export default function TermsPage() {
  return <StaticPageView slug="terms" />;
}
