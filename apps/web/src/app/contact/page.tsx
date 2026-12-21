import { ReportIssueForm } from '@/components/ReportIssueForm';
import { StaticPageView, getStaticPageMetadata } from '@/components/StaticPageView';

export const metadata = getStaticPageMetadata('contact');

export default function ContactPage() {
  return (
    <>
      <StaticPageView slug="contact" />
      <ReportIssueForm />
    </>
  );
}
