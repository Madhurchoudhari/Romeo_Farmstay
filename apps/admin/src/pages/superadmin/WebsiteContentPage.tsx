import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  DEFAULT_WEBSITE_CONTENT,
  SETTING_KEYS,
  type WebsiteAtmosphereCard,
  type WebsiteCollectionItem,
  type WebsiteContent,
  type WebsiteDestinationItem,
  type WebsiteHeroSlide,
  type WebsiteStoryItem,
  type WebsiteTrustItem,
} from '@romeo/shared';
import { Button, Card, Input, Skeleton, Textarea } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-muted/70">{hint}</span>}
    </label>
  );
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-serif text-lg font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-ink-muted">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

function ItemShell({
  title,
  onRemove,
  children,
}: {
  title: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-cream/40 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-semibold text-ink">{title}</p>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${title}`}
          className="text-ink-muted transition hover:text-rose-600"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

export function WebsiteContentPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [content, setContent] = useState<WebsiteContent | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['superadmin-settings'],
    queryFn: () => api.listGlobalSettings().then((r) => r.data),
  });

  useEffect(() => {
    if (content || !settingsQuery.data) return;
    const saved = settingsQuery.data.find((s) => s.key === SETTING_KEYS.WEBSITE_CONTENT);
    const v = saved?.value;
    setContent(v && typeof v === 'object' ? ({ ...DEFAULT_WEBSITE_CONTENT, ...(v as object) } as WebsiteContent) : DEFAULT_WEBSITE_CONTENT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  const saveMut = useMutation({
    mutationFn: (value: WebsiteContent) =>
      api.updateGlobalSetting(SETTING_KEYS.WEBSITE_CONTENT, value),
    onSuccess: async () => {
      showSuccess('Website content saved. The live site updates within ~2 minutes.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-settings'] });
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Save failed'),
  });

  if (settingsQuery.isLoading || !content) {
    return <Skeleton className="h-96" />;
  }

  const set = <K extends keyof WebsiteContent>(key: K, value: WebsiteContent[K]) =>
    setContent((c) => (c ? { ...c, [key]: value } : c));

  const updateHero = (patch: Partial<WebsiteContent['hero']>) =>
    set('hero', { ...content.hero, ...patch });
  const updateSignature = (patch: Partial<WebsiteContent['signature']>) =>
    set('signature', { ...content.signature, ...patch });
  const updateCollective = (patch: Partial<WebsiteContent['collective']>) =>
    set('collective', { ...content.collective, ...patch });
  const updateDestinations = (patch: Partial<WebsiteContent['destinations']>) =>
    set('destinations', { ...content.destinations, ...patch });
  const updateAtmosphere = (patch: Partial<WebsiteContent['atmosphere']>) =>
    set('atmosphere', { ...content.atmosphere, ...patch });
  const updateWeekend = (patch: Partial<WebsiteContent['weekend']>) =>
    set('weekend', { ...content.weekend, ...patch });
  const updateStories = (patch: Partial<WebsiteContent['guestStories']>) =>
    set('guestStories', { ...content.guestStories, ...patch });

  const inp = 'w-full';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Website Content</h1>
          <p className="text-sm text-ink-muted">
            Manage homepage sections, hero banner, stories and footer text. Changes go live after
            saving (site cache ~2 min).
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setContent(DEFAULT_WEBSITE_CONTENT)}
          >
            <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset to defaults
          </Button>
          <Button size="sm" disabled={saveMut.isPending} onClick={() => saveMut.mutate(content)}>
            {saveMut.isPending ? 'Saving…' : 'Save All Changes'}
          </Button>
        </div>
      </div>

      {/* HERO */}
      <SectionCard title="Hero Banner" description="Top of homepage — video, headline, CTAs.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Eyebrow (small text above headline)">
            <Input className={inp} value={content.hero.eyebrow} onChange={(e) => updateHero({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Trust strip (bottom line)">
            <Input className={inp} value={content.hero.trustStrip} onChange={(e) => updateHero({ trustStrip: e.target.value })} />
          </Field>
          <Field label="Headline" hint="Use headlineAccent below to highlight a phrase in green.">
            <Input className={inp} value={content.hero.headline} onChange={(e) => updateHero({ headline: e.target.value })} />
          </Field>
          <Field label="Accent phrase (green highlight)">
            <Input className={inp} value={content.hero.headlineAccent ?? ''} onChange={(e) => updateHero({ headlineAccent: e.target.value || undefined })} />
          </Field>
          <Field label="Subtext">
            <Textarea rows={2} value={content.hero.subtext} onChange={(e) => updateHero({ subtext: e.target.value })} />
          </Field>
          <div />
          <Field label="Primary button label">
            <Input className={inp} value={content.hero.primaryCtaLabel} onChange={(e) => updateHero({ primaryCtaLabel: e.target.value })} />
          </Field>
          <Field label="Primary button link">
            <Input className={inp} value={content.hero.primaryCtaHref} onChange={(e) => updateHero({ primaryCtaHref: e.target.value })} />
          </Field>
          <Field label="Secondary button label">
            <Input className={inp} value={content.hero.secondaryCtaLabel} onChange={(e) => updateHero({ secondaryCtaLabel: e.target.value })} />
          </Field>
          <Field label="Secondary button link">
            <Input className={inp} value={content.hero.secondaryCtaHref} onChange={(e) => updateHero({ secondaryCtaHref: e.target.value })} />
          </Field>
          <Field label="Desktop video path">
            <Input className={inp} value={content.hero.videoSrc} onChange={(e) => updateHero({ videoSrc: e.target.value })} />
          </Field>
          <Field label="Mobile video path">
            <Input className={inp} value={content.hero.portraitVideoSrc} onChange={(e) => updateHero({ portraitVideoSrc: e.target.value })} />
          </Field>
        </div>

        {/* Promo / deal slides shown after the intro video ends */}
        <div className="border-t border-border pt-4">
          <p className="text-xs font-semibold text-ink">
            Promo Slides <span className="font-normal text-ink-muted">— deals/offers shown as a slider after the video ends. Add at least one to enable.</span>
          </p>
          <div className="mt-3 space-y-3">
            {content.hero.slides.map((slide: WebsiteHeroSlide, i) => (
              <ItemShell
                key={i}
                title={slide.title || `Slide ${i + 1}`}
                onRemove={() =>
                  updateHero({ slides: content.hero.slides.filter((_, j) => j !== i) })
                }
              >
                <Field label="Title">
                  <Input className={inp} value={slide.title} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, title: e.target.value };
                    updateHero({ slides });
                  }} />
                </Field>
                <Field label="Badge (optional, e.g. Diwali Offer)">
                  <Input className={inp} value={slide.badge ?? ''} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, badge: e.target.value || undefined };
                    updateHero({ slides });
                  }} />
                </Field>
                <Field label="Subtitle (optional)">
                  <Input className={inp} value={slide.subtitle ?? ''} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, subtitle: e.target.value || undefined };
                    updateHero({ slides });
                  }} />
                </Field>
                <Field label="Image path">
                  <Input className={inp} value={slide.image} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, image: e.target.value };
                    updateHero({ slides });
                  }} />
                </Field>
                <Field label="CTA label (optional)">
                  <Input className={inp} value={slide.ctaLabel ?? ''} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, ctaLabel: e.target.value || undefined };
                    updateHero({ slides });
                  }} />
                </Field>
                <Field label="CTA link (optional)">
                  <Input className={inp} value={slide.ctaHref ?? ''} onChange={(e) => {
                    const slides = [...content.hero.slides];
                    slides[i] = { ...slide, ctaHref: e.target.value || undefined };
                    updateHero({ slides });
                  }} />
                </Field>
              </ItemShell>
            ))}
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                updateHero({
                  slides: [
                    ...content.hero.slides,
                    {
                      title: 'New Offer',
                      image: '/assets/images/farm-pool-villa.jpg',
                      ctaLabel: 'Book Now',
                      ctaHref: '#booking',
                    },
                  ],
                })
              }
            >
              <Plus className="mr-1 h-3.5 w-3.5" /> Add Promo Slide
            </Button>
          </div>
        </div>
      </SectionCard>

      {/* SIGNATURE FARMHOUSES */}
      <SectionCard title="Signature Farmhouses Section">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Eyebrow">
            <Input className={inp} value={content.signature.eyebrow} onChange={(e) => updateSignature({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Title">
            <Input className={inp} value={content.signature.title} onChange={(e) => updateSignature({ title: e.target.value })} />
          </Field>
          <Field label="Subtitle">
            <Input className={inp} value={content.signature.subtitle} onChange={(e) => updateSignature({ subtitle: e.target.value })} />
          </Field>
        </div>
      </SectionCard>

      {/* ROAMIO COLLECTIVE */}
      <SectionCard title="Roamio Collective (mood collections)">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Eyebrow">
            <Input className={inp} value={content.collective.eyebrow} onChange={(e) => updateCollective({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Title">
            <Input className={inp} value={content.collective.title} onChange={(e) => updateCollective({ title: e.target.value })} />
          </Field>
          <Field label="Subtitle">
            <Input className={inp} value={content.collective.subtitle} onChange={(e) => updateCollective({ subtitle: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-3">
          {content.collective.items.map((item, i) => (
            <ItemShell
              key={item.id}
              title={item.title || `Collection ${i + 1}`}
              onRemove={() =>
                updateCollective({ items: content.collective.items.filter((_, j) => j !== i) })
              }
            >
              <Field label="Title">
                <Input className={inp} value={item.title} onChange={(e) => {
                  const items = [...content.collective.items];
                  items[i] = { ...item, title: e.target.value };
                  updateCollective({ items });
                }} />
              </Field>
              <Field label="Badge">
                <Input className={inp} value={item.badge} onChange={(e) => {
                  const items = [...content.collective.items];
                  items[i] = { ...item, badge: e.target.value };
                  updateCollective({ items });
                }} />
              </Field>
              <Field label="Subtitle">
                <Input className={inp} value={item.subtitle} onChange={(e) => {
                  const items = [...content.collective.items];
                  items[i] = { ...item, subtitle: e.target.value };
                  updateCollective({ items });
                }} />
              </Field>
              <Field label="Image path">
                <Input className={inp} value={item.image} onChange={(e) => {
                  const items = [...content.collective.items];
                  items[i] = { ...item, image: e.target.value };
                  updateCollective({ items });
                }} />
              </Field>
              <Field label="Link (href)">
                <Input className={inp} value={item.href} onChange={(e) => {
                  const items = [...content.collective.items];
                  items[i] = { ...item, href: e.target.value };
                  updateCollective({ items });
                }} />
              </Field>
              <div />
            </ItemShell>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              updateCollective({
                items: [
                  ...content.collective.items,
                  {
                    id: `c-${Date.now()}`,
                    title: 'New Collection',
                    subtitle: '',
                    badge: '',
                    image: '/assets/images/farm-living-deck.jpg',
                    href: '/search',
                  } satisfies WebsiteCollectionItem,
                ],
              })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add Collection
          </Button>
        </div>
      </SectionCard>

      {/* DESTINATIONS */}
      <SectionCard title="Popular Destinations">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Eyebrow">
            <Input className={inp} value={content.destinations.eyebrow} onChange={(e) => updateDestinations({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Title">
            <Input className={inp} value={content.destinations.title} onChange={(e) => updateDestinations({ title: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-3">
          {content.destinations.items.map((item: WebsiteDestinationItem, i) => (
            <ItemShell
              key={item.city}
              title={item.city || `Destination ${i + 1}`}
              onRemove={() =>
                updateDestinations({ items: content.destinations.items.filter((_, j) => j !== i) })
              }
            >
              <Field label="City">
                <Input className={inp} value={item.city} onChange={(e) => {
                  const items = [...content.destinations.items];
                  items[i] = { ...item, city: e.target.value };
                  updateDestinations({ items });
                }} />
              </Field>
              <Field label="Tagline">
                <Input className={inp} value={item.tagline} onChange={(e) => {
                  const items = [...content.destinations.items];
                  items[i] = { ...item, tagline: e.target.value };
                  updateDestinations({ items });
                }} />
              </Field>
              <Field label="Image path">
                <Input className={inp} value={item.image} onChange={(e) => {
                  const items = [...content.destinations.items];
                  items[i] = { ...item, image: e.target.value };
                  updateDestinations({ items });
                }} />
              </Field>
              <div />
            </ItemShell>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              updateDestinations({
                items: [
                  ...content.destinations.items,
                  { city: 'New City', tagline: '', image: '/assets/images/farm-living-deck.jpg' },
                ],
              })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add Destination
          </Button>
        </div>
      </SectionCard>

      {/* ATMOSPHERE */}
      <SectionCard title="Atmosphere Gallery">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Eyebrow">
            <Input className={inp} value={content.atmosphere.eyebrow} onChange={(e) => updateAtmosphere({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Title">
            <Input className={inp} value={content.atmosphere.title} onChange={(e) => updateAtmosphere({ title: e.target.value })} />
          </Field>
          <Field label="Subtitle">
            <Input className={inp} value={content.atmosphere.subtitle} onChange={(e) => updateAtmosphere({ subtitle: e.target.value })} />
          </Field>
        </div>
        <p className="text-xs text-ink-muted">
          First card is the large feature card; next two are smaller cards.
        </p>
        <div className="space-y-3">
          {content.atmosphere.cards.map((card: WebsiteAtmosphereCard, i) => (
            <ItemShell
              key={i}
              title={card.title || `Card ${i + 1}`}
              onRemove={() =>
                updateAtmosphere({ cards: content.atmosphere.cards.filter((_, j) => j !== i) })
              }
            >
              <Field label="Badge (optional)">
                <Input className={inp} value={card.badge ?? ''} onChange={(e) => {
                  const cards = [...content.atmosphere.cards];
                  cards[i] = { ...card, badge: e.target.value || undefined };
                  updateAtmosphere({ cards });
                }} />
              </Field>
              <Field label="Title">
                <Input className={inp} value={card.title} onChange={(e) => {
                  const cards = [...content.atmosphere.cards];
                  cards[i] = { ...card, title: e.target.value };
                  updateAtmosphere({ cards });
                }} />
              </Field>
              <Field label="Text">
                <Input className={inp} value={card.text} onChange={(e) => {
                  const cards = [...content.atmosphere.cards];
                  cards[i] = { ...card, text: e.target.value };
                  updateAtmosphere({ cards });
                }} />
              </Field>
              <Field label="Image path">
                <Input className={inp} value={card.image} onChange={(e) => {
                  const cards = [...content.atmosphere.cards];
                  cards[i] = { ...card, image: e.target.value };
                  updateAtmosphere({ cards });
                }} />
              </Field>
            </ItemShell>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              updateAtmosphere({
                cards: [
                  ...content.atmosphere.cards,
                  { title: 'New Card', text: '', image: '/assets/images/farm-living-deck.jpg' },
                ],
              })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add Card
          </Button>
        </div>
      </SectionCard>

      {/* WEEKEND */}
      <SectionCard title="Available This Weekend Section" description="Dates are auto-calculated; only text is editable.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Title">
            <Input className={inp} value={content.weekend.title} onChange={(e) => updateWeekend({ title: e.target.value })} />
          </Field>
          <Field label="Subtitle">
            <Input className={inp} value={content.weekend.subtitle} onChange={(e) => updateWeekend({ subtitle: e.target.value })} />
          </Field>
          <Field label="Button label">
            <Input className={inp} value={content.weekend.buttonLabel} onChange={(e) => updateWeekend({ buttonLabel: e.target.value })} />
          </Field>
        </div>
      </SectionCard>

      {/* GUEST STORIES */}
      <SectionCard title="Guest Stories">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Eyebrow">
            <Input className={inp} value={content.guestStories.eyebrow} onChange={(e) => updateStories({ eyebrow: e.target.value })} />
          </Field>
          <Field label="Title">
            <Input className={inp} value={content.guestStories.title} onChange={(e) => updateStories({ title: e.target.value })} />
          </Field>
          <Field label="Subtitle">
            <Input className={inp} value={content.guestStories.subtitle} onChange={(e) => updateStories({ subtitle: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-3">
          {content.guestStories.items.map((story: WebsiteStoryItem, i) => (
            <ItemShell
              key={i}
              title={story.author || `Story ${i + 1}`}
              onRemove={() =>
                updateStories({ items: content.guestStories.items.filter((_, j) => j !== i) })
              }
            >
              <div className="sm:col-span-2">
                <Field label="Quote">
                  <Textarea rows={2} value={story.quote} onChange={(e) => {
                    const items = [...content.guestStories.items];
                    items[i] = { ...story, quote: e.target.value };
                    updateStories({ items });
                  }} />
                </Field>
              </div>
              <Field label="Author">
                <Input className={inp} value={story.author} onChange={(e) => {
                  const items = [...content.guestStories.items];
                  items[i] = { ...story, author: e.target.value };
                  updateStories({ items });
                }} />
              </Field>
              <Field label="Stay detail">
                <Input className={inp} value={story.stay} onChange={(e) => {
                  const items = [...content.guestStories.items];
                  items[i] = { ...story, stay: e.target.value };
                  updateStories({ items });
                }} />
              </Field>
            </ItemShell>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              updateStories({
                items: [...content.guestStories.items, { quote: '', author: '', stay: '' }],
              })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add Story
          </Button>
        </div>
      </SectionCard>

      {/* TRUST STRIP */}
      <SectionCard title="Trust Strip (bottom of homepage)">
        <div className="space-y-3">
          {content.trust.items.map((item: WebsiteTrustItem, i) => (
            <ItemShell
              key={i}
              title={item.title || `Promise ${i + 1}`}
              onRemove={() =>
                set('trust', { items: content.trust.items.filter((_, j) => j !== i) })
              }
            >
              <Field label="Title">
                <Input className={inp} value={item.title} onChange={(e) => {
                  const items = [...content.trust.items];
                  items[i] = { ...item, title: e.target.value };
                  set('trust', { items });
                }} />
              </Field>
              <Field label="Text">
                <Input className={inp} value={item.text} onChange={(e) => {
                  const items = [...content.trust.items];
                  items[i] = { ...item, text: e.target.value };
                  set('trust', { items });
                }} />
              </Field>
            </ItemShell>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              set('trust', { items: [...content.trust.items, { title: '', text: '' }] })
            }
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Add Promise
          </Button>
        </div>
      </SectionCard>

      {/* FOOTER */}
      <SectionCard title="Footer">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Tagline">
            <Textarea rows={2} value={content.footer.tagline} onChange={(e) =>
              set('footer', { ...content.footer, tagline: e.target.value })
            } />
          </Field>
          <Field label="Location line">
            <Input className={inp} value={content.footer.location} onChange={(e) =>
              set('footer', { ...content.footer, location: e.target.value })
            } />
          </Field>
        </div>
      </SectionCard>
    </div>
  );
}
