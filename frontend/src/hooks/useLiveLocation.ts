import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../services/api';

export interface LiveLocationState {
  coords: [number, number];
  accuracy: number | null;
  status: 'locating' | 'live' | 'denied' | 'unavailable' | 'manual';
  errorMsg: string;
  addressLabel: string;
  cityLabel: string;
  isWatching: boolean;
}

const DEFAULT_COORDS: [number, number] = [12.9716, 77.5946]; // Bengaluru

export function useLiveLocation(options?: { syncDonorProfile?: boolean; autoStart?: boolean }) {
  const syncDonorProfile = options?.syncDonorProfile ?? false;
  const autoStart = options?.autoStart ?? true;

  const [state, setState] = useState<LiveLocationState>({
    coords: DEFAULT_COORDS,
    accuracy: null,
    status: 'locating',
    errorMsg: '',
    addressLabel: 'Bengaluru, Karnataka',
    cityLabel: 'Bengaluru',
    isWatching: false,
  });

  const watchIdRef = useRef<number | null>(null);
  const lastSyncRef = useRef<number>(0);
  const lastGeocodeRef = useRef<string>('');

  const reverseGeocode = useCallback(async (lat: number, lon: number) => {
    const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
    if (lastGeocodeRef.current === key) return;
    lastGeocodeRef.current = key;

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`
      );
      if (!res.ok) return;
      const data = await res.json();
      const addr = data.address || {};
      const locality =
        addr.suburb || addr.neighbourhood || addr.road || addr.town || addr.village || '';
      const city = addr.city || addr.state_district || addr.county || addr.state || 'Karnataka';
      const label = locality ? `${locality}, ${city}` : city;

      setState((prev) => ({
        ...prev,
        addressLabel: label,
        cityLabel: city,
      }));

      if (syncDonorProfile && Date.now() - lastSyncRef.current > 15000) {
        lastSyncRef.current = Date.now();
        apiFetch('/donors/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({
            latitude: lat,
            longitude: lon,
            city,
            locality: locality || city,
          }),
        }).catch(() => {});
      }
    } catch {
      // ignore reverse-geocode network failure
    }
  }, [syncDonorProfile]);

  const handleSuccess = useCallback(
    (pos: GeolocationPosition) => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy);
      setState((prev) => ({
        ...prev,
        coords: [lat, lon],
        accuracy: acc,
        status: 'live',
        errorMsg: '',
      }));
      reverseGeocode(lat, lon);
    },
    [reverseGeocode]
  );

  const handleError = useCallback((err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      setState((prev) => ({
        ...prev,
        status: 'denied',
        isWatching: false,
        errorMsg:
          'Location permission blocked in browser. Click the lock/site-settings icon in your address bar to allow location, or search your city below.',
      }));
    } else if (err.code === err.TIMEOUT) {
      setState((prev) => ({
        ...prev,
        status: 'unavailable',
        errorMsg: 'GPS timed out. Retrying or use manual city search below.',
      }));
    } else {
      setState((prev) => ({
        ...prev,
        status: 'unavailable',
        errorMsg: 'Device location unavailable. Showing fallback — you can search your city below.',
      }));
    }
  }, []);

  const requestOnce = useCallback(() => {
    if (!navigator.geolocation) {
      setState((prev) => ({
        ...prev,
        status: 'unavailable',
        errorMsg: 'Geolocation is not supported by this browser.',
      }));
      return;
    }
    setState((prev) => ({ ...prev, status: 'locating', errorMsg: '' }));
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 10000,
    });
  }, [handleError, handleSuccess]);

  const startWatching = useCallback(() => {
    if (!navigator.geolocation) return;
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    setState((prev) => ({ ...prev, isWatching: true, status: 'locating', errorMsg: '' }));
    watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000,
    });
  }, [handleError, handleSuccess]);

  const stopWatching = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setState((prev) => ({ ...prev, isWatching: false }));
  }, []);

  const setManualCoords = useCallback(
    (lat: number, lon: number, label?: string) => {
      stopWatching();
      setState((prev) => ({
        ...prev,
        coords: [lat, lon],
        accuracy: null,
        status: 'manual',
        errorMsg: '',
        addressLabel: label || `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
        cityLabel: label || prev.cityLabel,
      }));
      if (syncDonorProfile) {
        apiFetch('/donors/me/profile', {
          method: 'PATCH',
          body: JSON.stringify({ latitude: lat, longitude: lon, city: label || undefined }),
        }).catch(() => {});
      }
    },
    [stopWatching, syncDonorProfile]
  );

  useEffect(() => {
    if (autoStart) {
      startWatching();
    }
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [autoStart, startWatching]);

  return {
    ...state,
    requestOnce,
    startWatching,
    stopWatching,
    setManualCoords,
  };
}
