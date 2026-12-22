// Geo utilities: coordinate validation, haversine distance, OSRM road routing, and Nominatim geocoding.

export function isValidCoords(coords) {
  if (!coords || typeof coords !== 'object') return false;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90) return false;
  if (lng < -180 || lng > 180) return false;
  return true;
}

export function normalizeCoords(coords) {
  if (!isValidCoords(coords)) return null;
  return {
    lat: Number(Number(coords.lat).toFixed(6)),
    lng: Number(Number(coords.lng).toFixed(6)),
  };
}

export function calculateHaversineKm(from, to) {
  if (!isValidCoords(from) || !isValidCoords(to)) return null;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(to.lat) - Number(from.lat));
  const dLng = toRad(Number(to.lng) - Number(from.lng));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(from.lat))) *
      Math.cos(toRad(Number(to.lat))) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function formatDistance(km) {
  if (km == null || !Number.isFinite(Number(km))) return 'N/A';
  const num = Number(km);
  if (num < 1) return `${Math.round(num * 1000)} m`;
  return `${num.toFixed(1)} km`;
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(Number(seconds))) return 'N/A';
  const mins = Math.max(1, Math.round(Number(seconds) / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs} hr ${rem} min`;
}

export function formatStepInstruction(step) {
  if (!step) return '';
  if (step.maneuver?.instruction) return step.maneuver.instruction;
  const type = step.maneuver?.type || 'continue';
  const modifier = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  switch (type) {
    case 'depart':
      return `Head${modifier}${road}`;
    case 'arrive':
      return 'Arrive at destination';
    case 'turn':
      return `Turn${modifier}${road}`;
    case 'new name':
      return `Continue${road}`;
    case 'merge':
      return `Merge${modifier}${road}`;
    case 'roundabout':
    case 'rotary':
      return `Enter roundabout${road}`;
    case 'fork':
      return `Keep${modifier} at fork${road}`;
    case 'end of road':
      return `Turn${modifier} at end of road${road}`;
    default:
      return `Continue${modifier}${road}`;
  }
}

/**
 * Fetches actual road-network shortest/fastest driving route from OSRM.
 * Coordinates are [lat, lng] in the returned polyline for direct use with Leaflet.
 */
export async function fetchDrivingRoute(origin, destination, signal) {
  if (!isValidCoords(origin) || !isValidCoords(destination)) {
    throw new Error('Invalid origin or destination GPS coordinates.');
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${Number(origin.lng)},${Number(origin.lat)};${Number(destination.lng)},${Number(destination.lat)}?overview=full&geometries=geojson&steps=true&alternatives=false`;

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Routing service error (HTTP ${response.status}).`);
  }

  const data = await response.json();
  if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
    throw new Error('No drivable road route found between these coordinates.');
  }

  const route = data.routes[0];
  const polyline = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
  const legs = route.legs || [];
  const steps = legs.flatMap((leg) =>
    (leg.steps || []).map((step) => ({
      instruction: formatStepInstruction(step),
      distanceM: Math.round(step.distance || 0),
      durationS: Math.round(step.duration || 0),
      name: step.name || '',
    }))
  );

  return {
    polyline,
    distanceKm: Number(((route.distance || 0) / 1000).toFixed(2)),
    durationSeconds: Math.round(route.duration || 0),
    steps,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Forward geocode an address using OpenStreetMap Nominatim.
 */
export async function geocodeAddress(query) {
  const trimmed = (query || '').trim();
  if (!trimmed) throw new Error('Please enter an address or landmark.');

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Address lookup service is currently unavailable.');
  }
  const results = await response.json();
  if (!Array.isArray(results) || results.length === 0) {
    throw new Error('Address not found. Try a more specific address or use GPS.');
  }
  const top = results[0];
  return {
    lat: Number(Number(top.lat).toFixed(6)),
    lng: Number(Number(top.lon).toFixed(6)),
    displayName: top.display_name,
  };
}

export function getCurrentBrowserPosition(options = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        const messages = {
          1: 'Location permission denied. Please allow GPS access or enter coordinates.',
          2: 'Unable to determine GPS position. Please enter coordinates or pick on map.',
          3: 'GPS request timed out. Please try again.',
        };
        reject(new Error(messages[err.code] || err.message || 'Failed to get GPS location.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 10000,
        ...options,
      }
    );
  });
}
