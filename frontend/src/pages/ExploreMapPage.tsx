import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { useQuery } from '@tanstack/react-query';
import {
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { useLiveLocation } from '../hooks/useLiveLocation';

const KARNATAKA_CITIES: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946],
  Mysuru: [12.2958, 76.6394],
  Mangaluru: [12.9141, 74.856],
  Hubballi: [15.3647, 75.124],
};

function calcDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1);
}

export const ExploreMapPage: React.FC = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const liveLoc = useLiveLocation({
    syncDonorProfile: user?.role === 'DONOR',
    autoStart: true,
  });

  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMap = useRef<L.Map | null>(null);
  const layerGroup = useRef<L.LayerGroup | null>(null);
  const routeLayer = useRef<L.Polyline | null>(null);

  const [filter, setFilter] = useState<'ALL' | 'HOSPITAL' | 'BLOOD_BANK' | 'CAMP'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [routeInfo, setRouteInfo] = useState<{
    name: string;
    distanceKm: string;
    durationMin?: number;
  } | null>(null);

  const { data: hospitals } = useQuery({
    queryKey: ['hospitals-directory'],
    queryFn: () => apiFetch<{ items: any[] }>('/hospitals/directory'),
  });
  const { data: banks } = useQuery({
    queryKey: ['blood-banks-directory'],
    queryFn: () => apiFetch<{ items: any[] }>('/inventory/blood-banks'),
  });
  const { data: camps } = useQuery({
    queryKey: ['camps-directory'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/camps'),
  });

  useEffect(() => {
    if (!mapRef.current || leafletMap.current) return;
    const map = L.map(mapRef.current).setView(liveLoc.coords, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    leafletMap.current = map;
    layerGroup.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      leafletMap.current = null;
    };
  }, []);

  useEffect(() => {
    if (leafletMap.current) {
      leafletMap.current.setView(liveLoc.coords, liveLoc.status === 'live' ? 14 : 12, {
        animate: true,
      });
    }
  }, [liveLoc.coords[0], liveLoc.coords[1], liveLoc.status]);

  const allPlaces = [
    ...(hospitals?.items || []).map((h) => ({ ...h, kind: 'HOSPITAL' as const })),
    ...(banks?.items || []).map((b) => ({ ...b, kind: 'BLOOD_BANK' as const })),
    ...(camps?.items || []).map((c) => ({ ...c, name: c.title, kind: 'CAMP' as const })),
  ]
    .filter((p) => filter === 'ALL' || p.kind === filter)
    .map((p) => ({
      ...p,
      distanceNum: Number(
        calcDistanceKm(liveLoc.coords[0], liveLoc.coords[1], p.latitude, p.longitude)
      ),
    }))
    .sort((a, b) => a.distanceNum - b.distanceNum);

  useEffect(() => {
    if (!layerGroup.current) return;
    layerGroup.current.clearLayers();

    // Accuracy ring when live GPS is active
    if (liveLoc.accuracy && liveLoc.status === 'live') {
      L.circle(liveLoc.coords, {
        radius: Math.min(liveLoc.accuracy, 500),
        color: '#C6283D',
        fillColor: '#C6283D',
        fillOpacity: 0.08,
        weight: 1,
      }).addTo(layerGroup.current);
    }

    // Pulsing live GPS beacon
    const gpsIcon = L.divIcon({
      className: '',
      html: `<div class="lc-gps-beacon"><div class="lc-gps-pulse"></div><div class="lc-gps-dot"></div></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });

    L.marker(liveLoc.coords, { icon: gpsIcon })
      .bindPopup(
        `<strong>${liveLoc.status === 'live' ? 'Your Live GPS Location' : 'Selected Location'}</strong><br/>${liveLoc.addressLabel}`
      )
      .addTo(layerGroup.current);

    allPlaces.forEach((place) => {
      const color =
        place.kind === 'HOSPITAL'
          ? '#C6283D'
          : place.kind === 'BLOOD_BANK'
          ? '#006A66'
          : '#21865B';
      L.circleMarker([place.latitude, place.longitude], {
        radius: 9,
        color: '#FFFFFF',
        fillColor: color,
        fillOpacity: 0.92,
        weight: 2.5,
      })
        .bindPopup(
          `<strong>${place.name}</strong><br/>${place.kind.replace('_', ' ')} · ${place.distanceNum} km away`
        )
        .addTo(layerGroup.current!);
    });
  }, [allPlaces.length, filter, liveLoc.coords[0], liveLoc.coords[1], liveLoc.status]);

  const handleNominatimSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchQuery
        )}&countrycodes=in&limit=1`
      );
      const results = await res.json();
      if (results && results[0]) {
        liveLoc.setManualCoords(
          parseFloat(results[0].lat),
          parseFloat(results[0].lon),
          results[0].display_name.split(',').slice(0, 2).join(', ')
        );
      }
    } catch {
      // ignore network error
    } finally {
      setSearching(false);
    }
  };

  const showRoute = async (place: any) => {
    const fallbackDist = calcDistanceKm(
      liveLoc.coords[0],
      liveLoc.coords[1],
      place.latitude,
      place.longitude
    );
    if (routeLayer.current && leafletMap.current) {
      leafletMap.current.removeLayer(routeLayer.current);
    }
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${liveLoc.coords[1]},${liveLoc.coords[0]};${place.longitude},${place.latitude}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.routes && data.routes[0]) {
        const coords = data.routes[0].geometry.coordinates.map(
          (c: [number, number]) => [c[1], c[0]] as [number, number]
        );
        if (leafletMap.current) {
          routeLayer.current = L.polyline(coords, { color: '#C6283D', weight: 4 }).addTo(
            leafletMap.current
          );
          leafletMap.current.fitBounds(routeLayer.current.getBounds(), { padding: [32, 32] });
        }
        setRouteInfo({
          name: place.name,
          distanceKm: (data.routes[0].distance / 1000).toFixed(1),
          durationMin: Math.round(data.routes[0].duration / 60),
        });
        return;
      }
    } catch {
      // fallback straight-line polyline
    }
    if (leafletMap.current) {
      routeLayer.current = L.polyline([liveLoc.coords, [place.latitude, place.longitude]], {
        color: '#C6283D',
        dashArray: '6 6',
        weight: 3,
      }).addTo(leafletMap.current);
    }
    setRouteInfo({ name: place.name, distanceKm: fallbackDist });
  };

  return (
    <div className="space-y-4">
      <div className="lc-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary" />
              {t('explore')}
            </h2>
            <p className="text-xs text-secondary-text">
              Detected: <strong className="text-on-surface">{liveLoc.addressLabel}</strong>
              {liveLoc.accuracy ? ` (±${liveLoc.accuracy}m)` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                liveLoc.status === 'live'
                  ? 'bg-success-container text-on-success-container'
                  : liveLoc.status === 'locating'
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveLoc.status === 'live'
                    ? 'bg-success animate-pulse'
                    : liveLoc.status === 'locating'
                    ? 'bg-warning animate-pulse'
                    : 'bg-secondary-text'
                }`}
              />
              {liveLoc.status === 'live'
                ? 'Live GPS'
                : liveLoc.status === 'locating'
                ? 'Locating...'
                : liveLoc.status === 'manual'
                ? 'Manual Pin'
                : 'Fallback'}
            </span>

            <button
              type="button"
              onClick={() => liveLoc.startWatching()}
              className="px-3 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold flex items-center gap-1.5 hover:bg-deep-burgundy transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Use Live GPS
            </button>
          </div>
        </div>

        {liveLoc.errorMsg && (
          <div className="text-xs bg-warning-container text-on-warning-container px-3 py-2 rounded-xl flex items-center justify-between gap-2">
            <span>{liveLoc.errorMsg}</span>
            <button
              type="button"
              onClick={() => liveLoc.requestOnce()}
              className="px-2.5 py-1 rounded-lg bg-surface text-on-surface font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Nominatim Place Search + Quick Cities */}
        <form onSubmit={handleNominatimSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search area or city in Karnataka (e.g. Koramangala, Mysuru)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-outline text-xs focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline text-xs font-semibold"
          >
            {searching ? '...' : 'Search'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'HOSPITAL', 'BLOOD_BANK', 'CAMP'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  filter === f
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface text-on-surface-variant border-outline hover:bg-surface-container'
                }`}
              >
                {f === 'ALL'
                  ? 'All'
                  : f === 'HOSPITAL'
                  ? 'Hospitals'
                  : f === 'BLOOD_BANK'
                  ? 'Blood Banks'
                  : 'Camps'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            {Object.entries(KARNATAKA_CITIES).map(([city, coords]) => (
              <button
                key={city}
                type="button"
                onClick={() => liveLoc.setManualCoords(coords[0], coords[1], city)}
                className="px-2.5 py-1 rounded-lg bg-warm-background hover:bg-soft-blush text-[11px] font-medium text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1"
              >
                <Compass className="w-3 h-3" />
                {city}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lc-card overflow-hidden">
        <div ref={mapRef} className="w-full h-[360px]" />
      </div>

      {routeInfo && (
        <div className="bg-soft-blush border border-primary/25 rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
          <div>
            <p className="font-semibold text-on-soft-blush">Route to {routeInfo.name}</p>
            <p className="text-on-surface-variant">
              Distance: <strong>{routeInfo.distanceKm} km</strong>
              {routeInfo.durationMin ? ` · ~${routeInfo.durationMin} min drive` : ''}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {allPlaces.map((p) => (
          <div
            key={`${p.kind}-${p.id}`}
            className="lc-card lc-card-interactive p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                  p.kind === 'HOSPITAL'
                    ? 'bg-soft-blush text-on-soft-blush'
                    : p.kind === 'BLOOD_BANK'
                    ? 'bg-info-container text-on-info-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {p.kind.replace('_', ' ')}
              </span>
              <h3 className="font-semibold text-sm text-on-surface truncate mt-1">{p.name}</h3>
              <p className="text-xs text-secondary-text truncate">
                {p.city} · <strong className="text-on-surface">{p.distanceNum} km</strong> away
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => showRoute(p)}
                className="px-3 py-1.5 rounded-xl bg-soft-blush hover:bg-primary hover:text-on-primary text-on-soft-blush text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                Route
              </button>
              <a
                href={`https://www.openstreetmap.org/directions?from=${liveLoc.coords[0]},${liveLoc.coords[1]}&to=${p.latitude},${p.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="p-1.5 rounded-xl border border-outline hover:bg-surface-container"
                aria-label="Open external navigation"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
