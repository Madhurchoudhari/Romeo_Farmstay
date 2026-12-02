import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { STATIC_PAGES } from '@/content/staticPages';

export function StaticPageView({ slug }: { slug: string }) {
  const page = STATIC_PAGES[slug];
  if (!page) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-serif text-3xl font-bold text-primary">{page.title}</h1>
      <p className="mt-2 text-sm text-ink-muted">{page.description}</p>
      <div className="mt-8 space-y-6 rounded-lg border border-border bg-surface p-6">
        {page.sections.map((sec) => (
          <section key={sec.heading}>
            <h2 className="font-serif text-xl font-semibold text-ink">{sec.heading}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{sec.body}</p>
          </section>
        ))}
      </div>
    </article>
  );
}

export function getStaticPageMetadata(slug: string): Metadata {
  const page = STATIC_PAGES[slug];
  return page ? { title: page.title, description: page.description } : {};
}
