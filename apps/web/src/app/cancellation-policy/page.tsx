import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';
export const metadata = getStaticPageMetadata('cancellation-policy');
export default function CancellationPolicyPage() {
  return <StaticPageView slug="cancellation-policy" />;
}
