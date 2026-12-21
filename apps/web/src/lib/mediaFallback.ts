export interface GalleryPhoto {
  id: string;
  url: string;
  caption: string;
}

const EDITORIAL_POOL: GalleryPhoto[] = [
  {
    id: 'editorial-pool',
    url: '/assets/images/farm-pool-villa.jpg',
    caption: 'Private infinity plunge pool & teak sun deck',
  },
  {
    id: 'editorial-deck',
    url: '/assets/images/farm-living-deck.jpg',
    caption: 'Open-air timber living deck overlooking misty hills',
  },
  {
    id: 'editorial-suite',
    url: '/assets/images/farm-bedroom-suite.jpg',
    caption: 'Four-poster teak suite with jungle canopy views',
  },
  {
    id: 'editorial-bonfire',
    url: '/assets/images/farm-bonfire-evening.jpg',
    caption: 'Sunken stone bonfire courtyard & lantern dining',
  },
  {
    id: 'editorial-courtyard',
    url: '/assets/images/villa-courtyard.png',
    caption: 'Bali-inspired courtyard & lush tropical greenery',
  },
  {
    id: 'editorial-hero',
    url: '/assets/images/villa-hero.jpg',
    caption: 'Golden hour arrival at the private estate',
  },
];

function hashSlug(slug: string): number {
  let hash = 0;
  for (let i = 0; i < slug.length; i++) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Returns uploaded API photos when available, or deterministically rotates
 * curated local hospitality photography so every farmhouse profile & card is photo-led.
 */
export function getFarmhouseGallery(
  slug: string,
  apiMedia?: Array<{ id: string; url: string; mediaType: string; caption?: string | null }>
): GalleryPhoto[] {
  const uploaded = (apiMedia ?? [])
    .filter((m) => m.mediaType === 'IMAGE' && Boolean(m.url))
    .map((m) => ({
      id: m.id,
      url: m.url,
      caption: m.caption ?? 'Farmhouse gallery photo',
    }));

  if (uploaded.length >= 4) {
    return uploaded;
  }

  const offset = hashSlug(slug) % EDITORIAL_POOL.length;
  const rotated = [
    ...EDITORIAL_POOL.slice(offset),
    ...EDITORIAL_POOL.slice(0, offset),
  ];

  return [...uploaded, ...rotated.slice(0, Math.max(5 - uploaded.length, 4))];
}

export const CURATED_COLLECTIONS = [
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
] as const;

export const POPULAR_DESTINATIONS = [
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
] as const;

export const GUEST_STORIES = [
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
] as const;
