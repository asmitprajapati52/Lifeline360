import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Navigation,
  RefreshCw,
  Clock,
  Route,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import {
  calculateHaversineKm,
  fetchDrivingRoute,
  formatDistance,
  formatDuration,
  isValidCoords,
} from '../utils/geo';

// Fix custom DivIcons (avoids broken default Leaflet marker PNGs in Vite builds)
function makeIcon(emoji, bgClass, pulse = false) {
  return L.divIcon({
    className: 'lifeline-marker-icon',
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:36px;height:36px;">
      ${
        pulse
          ? `<span style="position:absolute;inset:-4px;border-radius:9999px;background:rgba(239,68,68,0.35);animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>`
          : ''
      }
      <div style="width:34px;height:34px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:17px;border:3px solid white;box-shadow:0 6px 14px rgba(0,0,0,0.28);background:${bgClass};">${emoji}</div>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

const ICONS = {
  ambulance: makeIcon('🚑', 'linear-gradient(135deg,#10b981,#059669)', true),
  patient: makeIcon('🆘', 'linear-gradient(135deg,#ef4444,#db2777)', true),
  hospital: makeIcon('🏥', 'linear-gradient(135deg,#7c3aed,#2563eb)', false),
  picker: makeIcon('📍', 'linear-gradient(135deg,#f97316,#ef4444)', false),
};

const DEFAULT_CENTER = { lat: 27.1767, lng: 78.0081 }; // Agra fallback view center only when no marker coords exist

export default function RouteMap({
  ambulanceCoords = null,
  patientCoords = null,
  hospitalCoords = null,
  routeTarget = 'patient', // 'patient' | 'hospital'
  height = '320px',
  showDirections = true,
  pickerMode = false,
  pickerCoords = null,
  onPickCoords = null,
  onRouteCalculated = null,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});
  const routeLineRef = useRef(null);
  const lastRoutedOriginRef = useRef(null);
  const abortRef = useRef(null);
  const fittedRef = useRef(false);

  const [routeInfo, setRouteInfo] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [stepsExpanded, setStepsExpanded] = useState(false);

  const validAmb = isValidCoords(ambulanceCoords) ? ambulanceCoords : null;
  const validPat = isValidCoords(patientCoords) ? patientCoords : null;
  const validHosp = isValidCoords(hospitalCoords) ? hospitalCoords : null;
  const validPick = isValidCoords(pickerCoords) ? pickerCoords : null;

  const destination =
    routeTarget === 'hospital' ? validHosp || validPat : validPat || validHosp;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = validPick || validPat || validAmb || validHosp || DEFAULT_CENTER;
    const map = L.map(containerRef.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      if (abortRef.current) abortRef.current.abort();
      map.remove();
      mapRef.current = null;
      markersRef.current = {};
      routeLineRef.current = null;
      fittedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Click handler for pickerMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !onPickCoords) return;

    const handleClick = (e) => {
      onPickCoords({
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
      });
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickerMode, onPickCoords]);

  // Keep markers synchronized
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const upsertMarker = (key, coords, icon, label) => {
      if (coords) {
        if (markersRef.current[key]) {
          markersRef.current[key].setLatLng([coords.lat, coords.lng]);
        } else {
          markersRef.current[key] = L.marker([coords.lat, coords.lng], { icon })
            .addTo(map)
            .bindPopup(`<b>${label}</b><br/>${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
        }
      } else if (markersRef.current[key]) {
        map.removeLayer(markersRef.current[key]);
        delete markersRef.current[key];
      }
    };

    if (pickerMode) {
      upsertMarker('picker', validPick, ICONS.picker, 'Selected Patient Location');
      if (validPick) {
        map.setView([validPick.lat, validPick.lng], Math.max(map.getZoom(), 14));
      }
      return;
    }

    upsertMarker('ambulance', validAmb, ICONS.ambulance, 'Ambulance (Live GPS)');
    upsertMarker('patient', validPat, ICONS.patient, 'Patient Location');
    upsertMarker('hospital', validHosp, ICONS.hospital, 'Destination Hospital');

    const points = [validAmb, validPat, validHosp]
      .filter(Boolean)
      .map((c) => [c.lat, c.lng]);

    if (points.length > 0 && !fittedRef.current) {
      if (points.length === 1) {
        map.setView(points[0], 14);
      } else {
        map.fitBounds(points, { padding: [45, 45], maxZoom: 15 });
      }
      fittedRef.current = true;
    }
  }, [pickerMode, validPick, validAmb, validPat, validHosp]);

  // Fetch road-network driving route from OSRM
  const loadRoute = useCallback(
    async (force = false) => {
      const map = mapRef.current;
      if (pickerMode || !map || !validAmb || !destination) return;

      // Avoid spamming OSRM when ambulance barely moved (< 100 m)
      if (!force && lastRoutedOriginRef.current) {
        const movedKm = calculateHaversineKm(lastRoutedOriginRef.current, validAmb);
        if (movedKm !== null && movedKm < 0.1) return;
      }

      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoadingRoute(true);
      setRouteError('');

      try {
        const result = await fetchDrivingRoute(validAmb, destination, controller.signal);
        lastRoutedOriginRef.current = { ...validAmb };
        setRouteInfo(result);
        if (onRouteCalculated) onRouteCalculated(result);

        if (routeLineRef.current) {
          map.removeLayer(routeLineRef.current);
        }
        routeLineRef.current = L.polyline(result.polyline, {
          color: routeTarget === 'hospital' ? '#7c3aed' : '#2563eb',
          weight: 6,
          opacity: 0.85,
          lineJoin: 'round',
        }).addTo(map);

        if (!fittedRef.current || force) {
          map.fitBounds(routeLineRef.current.getBounds(), { padding: [45, 45], maxZoom: 15 });
          fittedRef.current = true;
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        console.warn('OSRM routing error:', err);
        setRouteError(err.message || 'Unable to compute driving route right now.');
        setRouteInfo(null);
      } finally {
        setLoadingRoute(false);
      }
    },
    [pickerMode, validAmb, destination, routeTarget, onRouteCalculated]
  );

  // Trigger route calculation when origin/destination/target change
  useEffect(() => {
    if (!pickerMode && validAmb && destination) {
      loadRoute(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    pickerMode,
    validAmb?.lat,
    validAmb?.lng,
    destination?.lat,
    destination?.lng,
    routeTarget,
  ]);

  const hasAnyRouteCoords = Boolean(validAmb && destination);

  return (
    <div className="rounded-2xl overflow-hidden border-2 border-purple-200 bg-white shadow-lg">
      {/* Top Route Telemetry Bar */}
      {!pickerMode && (
        <div className="px-4 py-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-black">
            <span className="flex items-center gap-1.5">
              <Navigation className="w-4 h-4" />
              Route to {routeTarget === 'hospital' ? 'Hospital' : 'Patient'}
            </span>
            {routeInfo ? (
              <>
                <span className="flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded-full">
                  <Route className="w-3.5 h-3.5" />
                  {formatDistance(routeInfo.distanceKm)}
                </span>
                <span className="flex items-center gap-1 bg-white/20 px-2.5 py-1 rounded-full">
                  <Clock className="w-3.5 h-3.5" />
                  ETA: {formatDuration(routeInfo.durationSeconds)}
                </span>
              </>
            ) : loadingRoute ? (
              <span className="bg-white/20 px-2.5 py-1 rounded-full">Calculating road route...</span>
            ) : !hasAnyRouteCoords ? (
              <span className="bg-white/20 px-2.5 py-1 rounded-full">Waiting for live GPS coordinates</span>
            ) : null}
          </div>

          {hasAnyRouteCoords && (
            <button
              type="button"
              onClick={() => loadRoute(true)}
              disabled={loadingRoute}
              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 rounded-xl text-xs font-black flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRoute ? 'animate-spin' : ''}`} />
              Refresh Route
            </button>
          )}
        </div>
      )}

      {pickerMode && (
        <div className="px-4 py-2.5 bg-gradient-to-r from-orange-500 to-red-500 text-white text-xs font-black flex items-center gap-2">
          <MapPin className="w-4 h-4" />
          Click anywhere on the map to pin the patient&apos;s exact GPS location
        </div>
      )}

      {/* Map Error Banner */}
      {!pickerMode && routeError && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{routeError}</span>
        </div>
      )}

      {/* Map Canvas */}
      <div ref={containerRef} style={{ height, width: '100%', zIndex: 1 }} />

      {/* Legend */}
      {!pickerMode && (
        <div className="px-4 py-2 bg-gray-50 border-t border-gray-200 flex flex-wrap items-center gap-4 text-[11px] font-bold text-gray-600">
          {validAmb && <span>🚑 Ambulance (Live GPS)</span>}
          {validPat && <span>🆘 Patient</span>}
          {validHosp && <span>🏥 Hospital</span>}
          {!validAmb && !validPat && !validHosp && (
            <span className="text-amber-600">No GPS coordinates recorded yet.</span>
          )}
        </div>
      )}

      {/* Collapsible Turn-by-Turn Directions */}
      {!pickerMode && showDirections && routeInfo?.steps?.length > 0 && (
        <div className="border-t border-gray-200">
          <button
            type="button"
            onClick={() => setStepsExpanded((prev) => !prev)}
            className="w-full px-4 py-2.5 bg-white hover:bg-purple-50 text-xs font-black text-purple-700 flex items-center justify-between transition"
          >
            <span>Turn-by-Turn Navigation ({routeInfo.steps.length} steps)</span>
            {stepsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {stepsExpanded && (
            <ol className="max-h-48 overflow-y-auto divide-y divide-gray-100 bg-white px-4 py-2 text-xs">
              {routeInfo.steps.map((step, idx) => (
                <li key={idx} className="py-2 flex items-start justify-between gap-3">
                  <span className="font-semibold text-gray-800">
                    <span className="text-purple-600 font-black mr-2">{idx + 1}.</span>
                    {step.instruction}
                  </span>
                  <span className="text-gray-500 font-bold whitespace-nowrap">
                    {step.distanceM >= 1000
                      ? `${(step.distanceM / 1000).toFixed(1)} km`
                      : `${step.distanceM} m`}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
