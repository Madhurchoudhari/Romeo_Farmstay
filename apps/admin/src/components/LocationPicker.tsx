import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PickedAddress {
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

interface LocationPickerProps {
  value: LatLng | null;
  onChange: (value: LatLng | null) => void;
  onAddressFound?: (address: PickedAddress) => void;
}

const DEFAULT_CENTER: LatLng = { lat: 20.5937, lng: 78.9629 }; // India

const pinIcon = L.divIcon({
  className: 'romeo-pin',
  html: `<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#b45309;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center">
    <div style="width:10px;height:10px;border-radius:50%;background:#fff;transform:rotate(45deg)"></div>
  </div>`,
  iconSize: [34, 34],
  iconAnchor: [17, 34],
});

function ClickHandler({ onPick }: { onPick: (latlng: LatLng) => void }) {
  useMapEvents({
    click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }),
  });
  return null;
}

function Recenter({ center }: { center: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView([center.lat, center.lng], Math.max(map.getZoom(), 15));
  }, [center, map]);
  return null;
}

export function LocationPicker({ value, onChange, onAddressFound }: LocationPickerProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const center = value ?? DEFAULT_CENTER;

  const reverseGeocode = async (lat: number, lng: number) => {
    if (!onAddressFound) return;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
        { headers: { Accept: 'application/json' } }
      );
      const data = (await res.json()) as {
        address?: Record<string, string>;
        display_name?: string;
      };
      const a = data.address ?? {};
      onAddressFound({
        addressLine1: a.road
          ? `${a.road}${a.house_number ? `, ${a.house_number}` : ''}`
          : data.display_name?.split(',').slice(0, 2).join(','),
        city: a.city ?? a.town ?? a.village ?? a.municipality ?? a.county,
        state: a.state,
        pincode: a.postcode,
      });
    } catch {
      // reverse geocode is best-effort
    }
  };

  const handlePick = (latlng: LatLng) => {
    const next = { lat: Number(latlng.lat.toFixed(6)), lng: Number(latlng.lng.toFixed(6)) };
    onChange(next);
    void reverseGeocode(next.lat, next.lng);
  };

  const search = async () => {
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { Accept: 'application/json' } }
      );
      const data = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (data[0]) {
        handlePick({ lat: Number(data[0].lat), lng: Number(data[0].lon) });
      }
    } finally {
      setSearching(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) =>
      handlePick({ lat: pos.coords.latitude, lng: pos.coords.longitude })
    );
  };

  const markerPos = useMemo(
    () => (value ? ([value.lat, value.lng] as [number, number]) : null),
    [value]
  );

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), void search())}
          placeholder="Search area, e.g. Daulatabad Fort…"
          className="flex-1 rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-gold focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void search()}
          disabled={searching}
          className="rounded-md bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-60"
        >
          {searching ? '…' : 'Search'}
        </button>
        <button
          type="button"
          onClick={useMyLocation}
          className="rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-ink hover:bg-stone-100"
          title="Use my current location"
        >
          ◎
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <MapContainer
          center={[center.lat, center.lng]}
          zoom={value ? 15 : 5}
          style={{ height: 320, width: '100%', zIndex: 0 }}
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={handlePick} />
          <Recenter center={value} />
          {markerPos && (
            <Marker
              position={markerPos}
              icon={pinIcon}
              draggable
              eventHandlers={{
                dragend: (e) => {
                  const pos = (e.target as L.Marker).getLatLng();
                  handlePick({ lat: pos.lat, lng: pos.lng });
                },
              }}
            />
          )}
        </MapContainer>
      </div>

      <p className="text-xs text-ink-muted">
        {value
          ? `📍 ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)} — pin drag karke exact spot set kar sakte ho`
          : 'Map pe click karke farmhouse ki location set karo, ya upar search karo.'}
      </p>
    </div>
  );
}
