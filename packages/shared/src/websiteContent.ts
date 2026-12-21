/**
 * Editable website content managed by Super Admin (Settings → Website Content).
 * Stored as a single JSON blob in the `settings` table under WEBSITE_CONTENT.
 * The public site merges saved values over DEFAULT_WEBSITE_CONTENT.
 */

export interface WebsiteHeroSlide {
  image: string;
  badge?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface WebsiteHeroContent {
  eyebrow: string;
  headline: string;
  headlineAccent?: string;
  subtext: string;
  primaryCtaLabel: string;
  primaryCtaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  trustStrip: string;
  videoSrc: string;
  portraitVideoSrc: string;
  posterSrc?: string;
  lastFrameSrc?: string;
  /** Promo/deal slides shown after the intro video ends. Empty = classic end card. */
  slides: WebsiteHeroSlide[];
}

export interface WebsiteSectionHeader {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export interface WebsiteCollectionItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  href: string;
}

export interface WebsiteDestinationItem {
  city: string;
  tagline: string;
  image: string;
}

export interface WebsiteAtmosphereCard {
  badge?: string;
  title: string;
  text: string;
  image: string;
}

export interface WebsiteStoryItem {
  quote: string;
  author: string;
  stay: string;
}

export interface WebsiteTrustItem {
  title: string;
  text: string;
}

export interface WebsiteContent {
  hero: WebsiteHeroContent;
  signature: WebsiteSectionHeader;
  collective: WebsiteSectionHeader & { items: WebsiteCollectionItem[] };
  destinations: { eyebrow: string; title: string; items: WebsiteDestinationItem[] };
  atmosphere: WebsiteSectionHeader & { cards: WebsiteAtmosphereCard[] };
  weekend: { title: string; subtitle: string; buttonLabel: string };
  guestStories: WebsiteSectionHeader & { items: WebsiteStoryItem[] };
  trust: { items: WebsiteTrustItem[] };
  footer: { tagline: string; location: string };
}

export const DEFAULT_WEBSITE_CONTENT: WebsiteContent = {
  hero: {
    eyebrow: 'BALI-STYLE FARM RETREAT',
    headline: 'Book Your Farm for a Relaxing Stay',
    headlineAccent: 'Farm for a',
    subtext:
      'Wake up to mist, jungle views and warm tranquil evenings. Private farmhouses, peaceful pool-side mornings, and stays made for slow living.',
    primaryCtaLabel: 'Book Now',
    primaryCtaHref: '#booking',
    secondaryCtaLabel: 'Explore Farmhouses',
    secondaryCtaHref: '#farmhouses',
    trustStrip: 'Free cancellation • Private pool • Pet friendly',
    videoSrc: '/assets/video/hero_video.mp4',
    portraitVideoSrc: '/assets/video/hero_video_mobile.mp4',
    slides: [
      {
        title: 'Weekend Escape Awaits',
        badge: 'This Weekend',
        subtitle:
          'Private pools, bonfire evenings and slow mornings — book your farmhouse before the dates fill up.',
        image: '/assets/images/farm-pool-villa.jpg',
        ctaLabel: 'Book Now',
        ctaHref: '#booking',
      },
    ],
  },
  signature: {
    eyebrow: 'Private Retreats Near You',
    title: 'Signature Farmhouses',
    subtitle:
      'Handpicked nature sanctuaries with unshared plunge pools, verified caretakers, and live date locking.',
  },
  collective: {
    eyebrow: 'The Roamio Collective',
    title: 'Curated by Mood & Gathering',
    subtitle:
      'Whether you are escaping for two quiet nights or hosting an intimate family reunion under the canopy. Scroll to explore the collection.',
    items: [
      {
        id: 'signature',
        title: 'Signature Estates',
        subtitle: 'Architectural teak & stone villas with private plunge pools',
        badge: 'Most Loved',
        image: '/assets/images/farm-pool-villa.jpg',
        href: '/search?guests=4',
      },
      {
        id: 'escapes',
        title: 'Mist & Jungle Escapes',
        subtitle: 'Secluded valley-view decks built for quiet mornings',
        badge: 'Nature First',
        image: '/assets/images/farm-living-deck.jpg',
        href: '/search?guests=2',
      },
      {
        id: 'celebrations',
        title: 'Intimate Gatherings',
        subtitle: 'Expansive lawns, bonfire courts & outdoor dining for 8+ guests',
        badge: 'Group Stays',
        image: '/assets/images/farm-bonfire-evening.jpg',
        href: '/search?guests=8',
      },
      {
        id: 'slow-living',
        title: 'Slow-Living Suites',
        subtitle: 'Four-poster bedrooms, linen drapes & zero city noise',
        badge: 'Weekend Calm',
        image: '/assets/images/farm-bedroom-suite.jpg',
        href: '/search?guests=2',
      },
    ],
  },
  destinations: {
    eyebrow: 'Destinations',
    title: 'Explore Countryside Getaways',
    items: [
      {
        city: 'Chhatrapati Sambhajinagar',
        tagline: 'Historic city · Farm escapes minutes away',
        image: '/assets/images/farm-living-deck.jpg',
      },
      {
        city: 'Lonavala',
        tagline: '2 hrs from Mumbai · Misty Sahyadri ridges',
        image: '/assets/images/farm-living-deck.jpg',
      },
      {
        city: 'Alibaug',
        tagline: 'Coastal palms · Sunset pool villas',
        image: '/assets/images/farm-pool-villa.jpg',
      },
      {
        city: 'Karjat',
        tagline: 'Riverfront estates & lush mango orchards',
        image: '/assets/images/villa-courtyard.png',
      },
      {
        city: 'Igatpuri',
        tagline: 'Cool hill air · Vineyard & valley views',
        image: '/assets/images/farm-bedroom-suite.jpg',
      },
      {
        city: 'Panchgani',
        tagline: 'Table-land plateaus · Starlit bonfire nights',
        image: '/assets/images/farm-bonfire-evening.jpg',
      },
    ],
  },
  atmosphere: {
    eyebrow: 'Atmosphere',
    title: 'Designed for Slow Living',
    subtitle:
      'Natural stone, seasoned teakwood, and unhurried mornings surrounded by greenery.',
    cards: [
      {
        badge: 'Open-Air Architecture',
        title: 'Mist & Jungle Canopy',
        text: 'Private timber decks opening directly onto lush valley greenery.',
        image: '/assets/images/farm-living-deck.jpg',
      },
      {
        title: 'Sunlit Pool Mornings',
        text: 'Unshared courtyard plunge pools for unhurried days.',
        image: '/assets/images/farm-pool-villa.jpg',
      },
      {
        title: 'Tranquil Dusk Courtyards',
        text: 'Lantern-lit gardens, stone fire-pits, and starlit dinners.',
        image: '/assets/images/farm-bonfire-evening.jpg',
      },
    ],
  },
  weekend: {
    title: 'Available This Weekend',
    subtitle:
      'Farmhouses with live availability for the upcoming weekend — swipe to explore.',
    buttonLabel: 'See all weekend stays',
  },
  guestStories: {
    eyebrow: 'Guest Stories',
    title: 'Loved by Slow-Living Travellers',
    subtitle: 'Hover or tap the stories to pause the scroll.',
    items: [
      {
        quote:
          'Waking up to mist rolling over the teak deck with our coffee—and knowing our dates were locked the second we paid—made the whole weekend effortless.',
        author: 'Ananya & Kabir M.',
        stay: 'Stayed in Lonavala · 6 guests',
      },
      {
        quote:
          'Every rupee of GST and extra-guest charge was shown upfront before checkout. The private pool and evening bonfire felt like a boutique Bali resort.',
        author: 'Rohan Deshmukh',
        stay: 'Stayed in Karjat · 8 guests',
      },
      {
        quote:
          'Our golden retriever had an entire walled lawn to himself, and the host caretaker served fresh farm breakfast poolside. Zero hidden surprises.',
        author: 'Meera & Siddharth K.',
        stay: 'Stayed in Alibaug · 4 guests',
      },
      {
        quote:
          'Kasturi in Sambhajinagar was exactly as pictured—lush lawns, a sparkling pool, and staff who remembered our names by the second day.',
        author: 'Priya Nair',
        stay: 'Stayed in Chhatrapati Sambhajinagar · 6 guests',
      },
      {
        quote:
          'We booked Sukh for my sister’s wedding haldi. Ten people, one farmhouse, zero chaos—the bonfire courtyard was pure magic at night.',
        author: 'Imran Sheikh',
        stay: 'Stayed in Chhatrapati Sambhajinagar · 10 guests',
      },
      {
        quote:
          'Shanti is the calmest place we’ve ever stayed. Orchard views, quiet mornings, and a checkout process that took less than a minute.',
        author: 'Farah Khan',
        stay: 'Stayed in Chhatrapati Sambhajinagar · 4 guests',
      },
      {
        quote:
          'The real-time availability check saved us—our dates showed booked on two other sites, but Roamio had it locked instantly. Booked in four minutes.',
        author: 'Arjun & Diya Patel',
        stay: 'Stayed in Lonavala · 5 guests',
      },
      {
        quote:
          'Rainy weekend, indoor games, warm chai by the fire pit. The farmhouse felt like it was built for exactly this kind of escape.',
        author: 'Vikram Joshi',
        stay: 'Stayed in Karjat · 7 guests',
      },
      {
        quote:
          'As a first-time booker I was nervous about hidden charges. The price breakup showed everything—taxes, extras, cancellation terms—before I paid a rupee.',
        author: 'Sneha Kulkarni',
        stay: 'Stayed in Chhatrapati Sambhajinagar · 3 guests',
      },
    ],
  },
  trust: {
    items: [
      {
        title: 'No Double Bookings',
        text: 'Every hold is atomically locked on the server during checkout.',
      },
      {
        title: 'All-In Pricing',
        text: 'See nightly rates, extra guest fees, discounts, and GST before paying.',
      },
      {
        title: 'Guest Checkout',
        text: 'Verify your mobile via 6-digit OTP—no account required upfront.',
      },
    ],
  },
  footer: {
    tagline:
      'Curated private farmhouses surrounded by greenery, verified availability, and transparent INR pricing.',
    location: 'Chhatrapati Sambhajinagar, Maharashtra',
  },
};

/** Deep-merge saved content over defaults so partial saves never break the site. */
export function mergeWebsiteContent(saved: unknown): WebsiteContent {
  if (!saved || typeof saved !== 'object') return DEFAULT_WEBSITE_CONTENT;
  const s = saved as Record<string, unknown>;
  const d = DEFAULT_WEBSITE_CONTENT;
  const section = <K extends keyof WebsiteContent>(key: K): WebsiteContent[K] => {
    const sv = s[key];
    if (!sv || typeof sv !== 'object') return d[key];
    const merged: Record<string, unknown> = { ...(d[key] as object), ...(sv as object) };
    // Arrays are replaced wholesale (admin edits the full list).
    for (const [k, v] of Object.entries(sv as Record<string, unknown>)) {
      if (Array.isArray(v)) merged[k] = v;
    }
    return merged as WebsiteContent[K];
  };
  return {
    hero: section('hero'),
    signature: section('signature'),
    collective: section('collective'),
    destinations: section('destinations'),
    atmosphere: section('atmosphere'),
    weekend: section('weekend'),
    guestStories: section('guestStories'),
    trust: section('trust'),
    footer: section('footer'),
  };
}
