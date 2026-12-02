import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';
export const metadata = getStaticPageMetadata('faq');
export default function FaqPage() {
  return <StaticPageView slug="faq" />;
}
