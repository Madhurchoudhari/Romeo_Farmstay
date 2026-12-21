import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FaqItem,
  FoodInfo,
  HostInfo,
  LocationInfo,
  PropertyType,
  UpdateFarmhousePolicyInput,
} from '@romeo/shared';
import { Button, Card, FormField, Input, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';

const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: 'FARMHOUSE', label: 'Farmhouse' },
  { value: 'VILLA', label: 'Villa' },
  { value: 'COTTAGE', label: 'Cottage' },
  { value: 'TENT', label: 'Tent' },
];

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

function arrayToLines(arr: string[] | null | undefined): string {
  return (arr ?? []).join('\n');
}

function parseFaqs(text: string): FaqItem[] | null {
  const items = linesToArray(text)
    .map((line) => {
      const idx = line.indexOf('||');
      if (idx === -1) return null;
      const question = line.slice(0, idx).trim();
      const answer = line.slice(idx + 2).trim();
      return question && answer ? { question, answer } : null;
    })
    .filter((f): f is FaqItem => f !== null);
  return items.length > 0 ? items : null;
}

function faqsToText(faqs: FaqItem[] | null | undefined): string {
  return (faqs ?? []).map((f) => `${f.question} || ${f.answer}`).join('\n');
}

interface MealPackageRow {
  name: string;
  pricePaise?: number;
  description?: string;
}

function parseMealPackages(text: string): MealPackageRow[] | undefined {
  const rows: MealPackageRow[] = [];
  for (const line of linesToArray(text)) {
    const parts = line.split('|').map((p) => p.trim());
    const name = parts[0] ?? '';
    if (!name) continue;
    const priceRaw = parts[1] ?? '';
    const priceNum = priceRaw ? Math.round(Number(priceRaw) * 100) : NaN;
    rows.push({
      name,
      pricePaise: Number.isFinite(priceNum) ? priceNum : undefined,
      description: parts[2] || undefined,
    });
  }
  return rows.length > 0 ? rows : undefined;
}

interface FarmhouseRecord {
  id: string;
  name: string;
  beds: number;
  bedrooms: number;
  bathrooms: number;
  propertyType: string | null;
  seasonalTag: string | null;
  highlights: string[] | null;
  foodInfo: FoodInfo | null;
  hostInfo: HostInfo | null;
  locationInfo: LocationInfo | null;
  bestFor: string[] | null;
  faqs: FaqItem[] | null;
}

export function FarmhouseListingEditor({ farmhouseId }: { farmhouseId: string }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  const detailQuery = useQuery({
    queryKey: ['admin-farmhouse-detail', farmhouseId],
    queryFn: () => api.getMyFarmhouse(farmhouseId).then((r) => r.data as FarmhouseRecord),
  });
  const amenitiesQuery = useQuery({
    queryKey: ['admin-amenities'],
    queryFn: () => api.listAmenities().then((r) => r.data),
  });
  const amenityIdsQuery = useQuery({
    queryKey: ['admin-farmhouse-amenity-ids', farmhouseId],
    queryFn: () => api.getFarmhouseAmenityIds(farmhouseId).then((r) => r.data.amenityIds),
  });
  const policyQuery = useQuery({
    queryKey: ['admin-farmhouse-policy', farmhouseId],
    queryFn: () => api.getFarmhousePolicy(farmhouseId).then((r) => r.data),
  });

  const fh = detailQuery.data;

  // Local editable state, hydrated once data loads
  const [beds, setBeds] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [seasonalTag, setSeasonalTag] = useState('');
  const [highlightsText, setHighlightsText] = useState('');
  const [bestForText, setBestForText] = useState('');
  const [faqsText, setFaqsText] = useState('');

  const [cookAvailable, setCookAvailable] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [outsideFood, setOutsideFood] = useState(true);
  const [mealPackagesText, setMealPackagesText] = useState('');
  const [foodNotes, setFoodNotes] = useState('');

  const [hostName, setHostName] = useState('');
  const [hostRole, setHostRole] = useState('');
  const [hostResponseTime, setHostResponseTime] = useState('');
  const [hostLanguages, setHostLanguages] = useState('');
  const [hostPhotoUrl, setHostPhotoUrl] = useState('');

  const [nearbyText, setNearbyText] = useState('');
  const [directionsNote, setDirectionsNote] = useState('');
  const [lastMilesNote, setLastMilesNote] = useState('');

  const [houseRulesText, setHouseRulesText] = useState('');
  const [cancelHours, setCancelHours] = useState('');
  const [lateFee, setLateFee] = useState('');
  const [noShowFee, setNoShowFee] = useState('');

  const [selectedAmenities, setSelectedAmenities] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!fh || hydrated) return;
    setBeds(String(fh.beds ?? 0));
    setPropertyType(fh.propertyType ?? '');
    setSeasonalTag(fh.seasonalTag ?? '');
    setHighlightsText(arrayToLines(fh.highlights));
    setBestForText((fh.bestFor ?? []).join(', '));
    setFaqsText(faqsToText(fh.faqs));

    const food = fh.foodInfo;
    setCookAvailable(Boolean(food?.cookAvailable));
    setVegOnly(Boolean(food?.vegOnly));
    setOutsideFood(food?.outsideFoodAllowed !== false);
    setMealPackagesText(
      (food?.mealPackages ?? [])
        .map((m) => [m.name, m.pricePaise != null ? String(m.pricePaise / 100) : '', m.description ?? ''].join(' | '))
        .join('\n')
    );
    setFoodNotes(food?.notes ?? '');

    const host = fh.hostInfo;
    setHostName(host?.name ?? '');
    setHostRole(host?.role ?? 'Caretaker');
    setHostResponseTime(host?.responseTime ?? '');
    setHostLanguages((host?.languages ?? []).join(', '));
    setHostPhotoUrl(host?.photoUrl ?? '');

    const loc = fh.locationInfo;
    setNearbyText(arrayToLines(loc?.nearbyPlaces));
    setDirectionsNote(loc?.directionsNote ?? '');
    setLastMilesNote(loc?.lastMilesNote ?? '');

    const policy = policyQuery.data;
    const rules = policy?.houseRules;
    setHouseRulesText(Array.isArray(rules) ? rules.join('\n') : '');
    const cancel = (policy?.cancellationRules ?? {}) as Record<string, unknown>;
    setCancelHours(cancel.freeCancellationHoursBeforeCheckIn != null ? String(cancel.freeCancellationHoursBeforeCheckIn) : '');
    setLateFee(cancel.lateFeePercent != null ? String(cancel.lateFeePercent) : '');
    setNoShowFee(cancel.noShowFeePercent != null ? String(cancel.noShowFeePercent) : '');

    setHydrated(true);
  }, [fh, hydrated, policyQuery.data]);

  useEffect(() => {
    if (amenityIdsQuery.data) {
      setSelectedAmenities(new Set(amenityIdsQuery.data));
    }
  }, [amenityIdsQuery.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-farmhouse-detail', farmhouseId] });
    void queryClient.invalidateQueries({ queryKey: ['admin-farmhouse-amenity-ids', farmhouseId] });
    void queryClient.invalidateQueries({ queryKey: ['admin-farmhouse-policy', farmhouseId] });
  };

  const onError = (err: unknown, fallback: string) =>
    showError(err instanceof ApiClientError ? err.message : fallback);

  const basicsMut = useMutation({
    mutationFn: () =>
      api.updateMyFarmhouse(farmhouseId, {
        beds: Number(beds) || 0,
        propertyType: (propertyType || null) as PropertyType | null,
        seasonalTag: seasonalTag.trim() || null,
        highlights: linesToArray(highlightsText),
        bestFor: bestForText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        faqs: parseFaqs(faqsText),
      }),
    onSuccess: async () => {
      showSuccess('Listing details saved.');
      invalidate();
    },
    onError: (e) => onError(e, 'Save failed'),
  });

  const amenitiesMut = useMutation({
    mutationFn: () => api.setFarmhouseAmenities(farmhouseId, [...selectedAmenities]),
    onSuccess: async () => {
      showSuccess('Amenities updated.');
      invalidate();
    },
    onError: (e) => onError(e, 'Update failed'),
  });

  const foodMut = useMutation({
    mutationFn: () =>
      api.updateMyFarmhouse(farmhouseId, {
        foodInfo: {
          cookAvailable,
          vegOnly,
          outsideFoodAllowed: outsideFood,
          mealPackages: parseMealPackages(mealPackagesText),
          notes: foodNotes.trim() || undefined,
        },
      }),
    onSuccess: async () => {
      showSuccess('Food details saved.');
      invalidate();
    },
    onError: (e) => onError(e, 'Save failed'),
  });

  const hostMut = useMutation({
    mutationFn: () =>
      api.updateMyFarmhouse(farmhouseId, {
        hostInfo: {
          name: hostName.trim() || undefined,
          role: hostRole.trim() || undefined,
          responseTime: hostResponseTime.trim() || undefined,
          languages: hostLanguages
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          photoUrl: hostPhotoUrl.trim() || undefined,
        },
      }),
    onSuccess: async () => {
      showSuccess('Host info saved.');
      invalidate();
    },
    onError: (e) => onError(e, 'Save failed'),
  });

  const locationMut = useMutation({
    mutationFn: () =>
      api.updateMyFarmhouse(farmhouseId, {
        locationInfo: {
          nearbyPlaces: linesToArray(nearbyText),
          directionsNote: directionsNote.trim() || undefined,
          lastMilesNote: lastMilesNote.trim() || undefined,
        },
      }),
    onSuccess: async () => {
      showSuccess('Location details saved.');
      invalidate();
    },
    onError: (e) => onError(e, 'Save failed'),
  });

  const policyMut = useMutation({
    mutationFn: () => {
      const input: UpdateFarmhousePolicyInput = {
        houseRules: linesToArray(houseRulesText),
        cancellationRules: {
          ...(cancelHours.trim() ? { freeCancellationHoursBeforeCheckIn: Number(cancelHours) } : {}),
          ...(lateFee.trim() ? { lateFeePercent: Number(lateFee) } : {}),
          ...(noShowFee.trim() ? { noShowFeePercent: Number(noShowFee) } : {}),
        },
      };
      return api.updateFarmhousePolicy(farmhouseId, input);
    },
    onSuccess: async () => {
      showSuccess('Policies saved.');
      invalidate();
    },
    onError: (e) => onError(e, 'Save failed'),
  });

  if (detailQuery.isLoading) return <Skeleton className="h-64" />;
  if (!fh) return null;

  const amenities = amenitiesQuery.data ?? [];

  return (
    <div className="mt-6 space-y-6">
      <h2 className="font-serif text-xl font-bold text-ink">Listing Profile</h2>
      <p className="-mt-4 text-sm text-ink-muted">
        These details power the public farmhouse profile page — amenities, food, host, location,
        rules and FAQs.
      </p>

      {/* Basics + highlights + tags + FAQs */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">Stay Basics &amp; Highlights</h3>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Beds" htmlFor="lp-beds">
            <Input
              id="lp-beds"
              type="number"
              min={0}
              value={beds}
              onChange={(e) => setBeds(e.target.value)}
            />
          </FormField>
          <FormField label="Property type" htmlFor="lp-ptype">
            <select
              id="lp-ptype"
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
            >
              <option value="">— Select —</option>
              {PROPERTY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Seasonal tag (e.g. Monsoon favourite)" htmlFor="lp-season">
            <Input
              id="lp-season"
              value={seasonalTag}
              onChange={(e) => setSeasonalTag(e.target.value)}
              placeholder="Optional"
            />
          </FormField>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField
            label="Highlights — one per line (shown as 'Why guests love this place')"
            htmlFor="lp-highlights"
          >
            <textarea
              id="lp-highlights"
              rows={4}
              value={highlightsText}
              onChange={(e) => setHighlightsText(e.target.value)}
              placeholder={'Private pool with sunset views\nOrganic farm breakfast\nBonfire courtyard'}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
            />
          </FormField>
          <FormField label="Best for — comma separated (Family, Couples, Friends…)" htmlFor="lp-bestfor">
            <Input
              id="lp-bestfor"
              value={bestForText}
              onChange={(e) => setBestForText(e.target.value)}
              placeholder="Family, Couples, Friends, Corporate"
            />
          </FormField>
        </div>
        <div className="mt-3">
        <FormField
          label="FAQs — one per line as: Question || Answer"
          htmlFor="lp-faqs"
        >
          <textarea
            id="lp-faqs"
            rows={4}
            value={faqsText}
            onChange={(e) => setFaqsText(e.target.value)}
            placeholder={'Is the pool open to all guests? || Yes, 7 AM to 7 PM daily.'}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
        </FormField>
        </div>
        <Button className="mt-3" disabled={basicsMut.isPending} onClick={() => basicsMut.mutate()}>
          {basicsMut.isPending ? 'Saving...' : 'Save Basics'}
        </Button>
      </Card>

      {/* Amenities */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">Amenities</h3>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {amenities.map((a) => (
            <label
              key={a.id}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                selectedAmenities.has(a.id)
                  ? 'border-primary bg-primary/5 font-medium text-ink'
                  : 'border-border text-ink-muted'
              }`}
            >
              <input
                type="checkbox"
                checked={selectedAmenities.has(a.id)}
                onChange={(e) => {
                  setSelectedAmenities((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(a.id);
                    else next.delete(a.id);
                    return next;
                  });
                }}
                className="h-4 w-4"
              />
              <span>
                {a.icon ? `${a.icon} ` : ''}
                {a.name}
              </span>
            </label>
          ))}
        </div>
        <Button
          className="mt-3"
          disabled={amenitiesMut.isPending}
          onClick={() => amenitiesMut.mutate()}
        >
          {amenitiesMut.isPending ? 'Saving...' : 'Save Amenities'}
        </Button>
      </Card>

      {/* Food */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">Food</h3>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={cookAvailable}
              onChange={(e) => setCookAvailable(e.target.checked)}
              className="h-4 w-4"
            />
            Cook available
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) => setVegOnly(e.target.checked)}
              className="h-4 w-4"
            />
            Veg only
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={outsideFood}
              onChange={(e) => setOutsideFood(e.target.checked)}
              className="h-4 w-4"
            />
            Outside food allowed
          </label>
        </div>
        <div className="mt-3">
        <FormField
          label="Meal packages — one per line: Name | Price ₹ | Description (optional)"
          htmlFor="lp-meals"
        >
          <textarea
            id="lp-meals"
            rows={3}
            value={mealPackagesText}
            onChange={(e) => setMealPackagesText(e.target.value)}
            placeholder={'Full Board | 2500 | Breakfast, lunch & dinner\nBBQ Night | 3000 | Veg & non-veg grill'}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
        </FormField>
        </div>
        <div className="mt-3">
        <FormField label="Food notes" htmlFor="lp-foodnotes">
          <Input
            id="lp-foodnotes"
            value={foodNotes}
            onChange={(e) => setFoodNotes(e.target.value)}
            placeholder="e.g. Cook stays on-site, custom menus on request"
          />
        </FormField>
        </div>
        <Button className="mt-3" disabled={foodMut.isPending} onClick={() => foodMut.mutate()}>
          {foodMut.isPending ? 'Saving...' : 'Save Food Details'}
        </Button>
      </Card>

      {/* Host */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">Host / Caretaker</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Name" htmlFor="lp-hname">
            <Input id="lp-hname" value={hostName} onChange={(e) => setHostName(e.target.value)} />
          </FormField>
          <FormField label="Role" htmlFor="lp-hrole">
            <Input id="lp-hrole" value={hostRole} onChange={(e) => setHostRole(e.target.value)} />
          </FormField>
          <FormField label="Response time (e.g. Within 30 mins)" htmlFor="lp-hresp">
            <Input
              id="lp-hresp"
              value={hostResponseTime}
              onChange={(e) => setHostResponseTime(e.target.value)}
            />
          </FormField>
          <FormField label="Languages (comma separated)" htmlFor="lp-hlang">
            <Input
              id="lp-hlang"
              value={hostLanguages}
              onChange={(e) => setHostLanguages(e.target.value)}
              placeholder="Marathi, Hindi, English"
            />
          </FormField>
          <div className="sm:col-span-2">
          <FormField label="Photo URL (optional)" htmlFor="lp-hphoto">
            <Input
              id="lp-hphoto"
              value={hostPhotoUrl}
              onChange={(e) => setHostPhotoUrl(e.target.value)}
              placeholder="https://…"
            />
          </FormField>
          </div>
        </div>
        <Button className="mt-3" disabled={hostMut.isPending} onClick={() => hostMut.mutate()}>
          {hostMut.isPending ? 'Saving...' : 'Save Host Info'}
        </Button>
      </Card>

      {/* Location */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">Location &amp; Getting There</h3>
        <FormField
          label="Nearby places — one per line (e.g. Lonavala Lake · 12 km)"
          htmlFor="lp-nearby"
        >
          <textarea
            id="lp-nearby"
            rows={4}
            value={nearbyText}
            onChange={(e) => setNearbyText(e.target.value)}
            placeholder={'Bhushi Dam · 15 km\nLonavala Lake · 12 km\nLocal market · 5 km'}
            className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
        </FormField>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Directions note" htmlFor="lp-dirs">
            <Input
              id="lp-dirs"
              value={directionsNote}
              onChange={(e) => setDirectionsNote(e.target.value)}
              placeholder="e.g. 45 min from Mumbai via Expressway"
            />
          </FormField>
          <FormField label="Last-mile road note" htmlFor="lp-lastmiles">
            <Input
              id="lp-lastmiles"
              value={lastMilesNote}
              onChange={(e) => setLastMilesNote(e.target.value)}
              placeholder="e.g. Last 2 km is a smooth concrete road"
            />
          </FormField>
        </div>
        <Button className="mt-3" disabled={locationMut.isPending} onClick={() => locationMut.mutate()}>
          {locationMut.isPending ? 'Saving...' : 'Save Location Info'}
        </Button>
      </Card>

      {/* Policies */}
      <Card>
        <h3 className="font-serif text-lg font-semibold text-ink">House Rules &amp; Cancellation</h3>
        <FormField
          label="House rules — one per line (pets, smoking, alcohol, guests…)"
          htmlFor="lp-rules"
        >
          <textarea
            id="lp-rules"
            rows={4}
            value={houseRulesText}
            onChange={(e) => setHouseRulesText(e.target.value)}
            placeholder={'No smoking inside the farmhouse\nOutside guests not allowed\nID proof required at check-in'}
            className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
          />
        </FormField>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Free cancellation (hours before check-in)" htmlFor="lp-ch">
            <Input
              id="lp-ch"
              type="number"
              min={0}
              value={cancelHours}
              onChange={(e) => setCancelHours(e.target.value)}
              placeholder="48"
            />
          </FormField>
          <FormField label="Late cancellation fee (%)" htmlFor="lp-late">
            <Input
              id="lp-late"
              type="number"
              min={0}
              max={100}
              value={lateFee}
              onChange={(e) => setLateFee(e.target.value)}
              placeholder="50"
            />
          </FormField>
          <FormField label="No-show fee (%)" htmlFor="lp-noshow">
            <Input
              id="lp-noshow"
              type="number"
              min={0}
              max={100}
              value={noShowFee}
              onChange={(e) => setNoShowFee(e.target.value)}
              placeholder="100"
            />
          </FormField>
        </div>
        <Button className="mt-3" disabled={policyMut.isPending} onClick={() => policyMut.mutate()}>
          {policyMut.isPending ? 'Saving...' : 'Save Policies'}
        </Button>
      </Card>
    </div>
  );
}
