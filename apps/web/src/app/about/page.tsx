import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';
export const metadata = getStaticPageMetadata('about');
export default function AboutPage() {
  return <StaticPageView slug="about" />;
}
