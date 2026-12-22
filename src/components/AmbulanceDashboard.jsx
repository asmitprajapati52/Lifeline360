import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Phone,
  MapPin,
  CheckCircle,
  XCircle,
  Crosshair,
  Navigation,
  Clock,
  Truck,
} from 'lucide-react';
import {
  AMBULANCE_STATUS,
  REQUEST_STATUS,
  TERMINAL_STATUSES,
  formatTimestamp,
  getStatusBadgeClass,
} from '../constants/workflow';
import {
  ambulanceAcceptRequest,
  ambulanceRejectRequest,
  advanceEmergencyStatus,
  updateAmbulanceLocation,
  updateAmbulanceStatus,
} from '../services/firestoreService';
import { getCurrentBrowserPosition, isValidCoords } from '../utils/geo';
import NotificationBell from './NotificationBell';
import RouteMap from './RouteMap';

export default function AmbulanceDashboard({
  userProfile,
  ambulances = [],
  requests = [],
  notifications = [],
  onLogout,
}) {
  const myAmbulance = ambulances.find((a) => a.id === userProfile?.ambulanceId) || null;
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [gpsActive, setGpsActive] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const watchIdRef = useRef(null);

  // Determine active assigned request for THIS ambulance
  const assignedRequests = requests.filter(
    (r) =>
      (r.ambulanceId === myAmbulance?.id ||
        (!r.ambulanceId && r.ambulanceVehicleNo === myAmbulance?.vehicleNo)) &&
      !TERMINAL_STATUSES.includes(r.status)
  );
  const activeRequest = assignedRequests[0] || null;

  // Hospital-accepted requests visible in the ambulance dispatch queue
  const dispatchQueue = requests.filter(
    (r) =>
      r.status === REQUEST_STATUS.HOSPITAL_ACCEPTED ||
      r.status === REQUEST_STATUS.WAITING_AMBULANCE
  );

  const completedHistory = requests.filter(
    (r) =>
      (r.ambulanceId === myAmbulance?.id ||
        (!r.ambulanceId && r.ambulanceVehicleNo === myAmbulance?.vehicleNo)) &&
      r.status === REQUEST_STATUS.COMPLETED
  );

  // Clean up geolocation watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Pre-fill manual coordinate boxes with current ambulance coords
  useEffect(() => {
    if (myAmbulance?.coordinates && isValidCoords(myAmbulance.coordinates)) {
      setManualLat((prev) => (prev === '' ? String(myAmbulance.coordinates.lat) : prev));
      setManualLng((prev) => (prev === '' ? String(myAmbulance.coordinates.lng) : prev));
    }
  }, [myAmbulance?.coordinates]);

  const pushCoords = async (coords) => {
    if (!myAmbulance) return;
    try {
      await updateAmbulanceLocation(myAmbulance.id, coords, activeRequest?.id || null);
      setGpsStatus(`Live GPS synced: ${coords.lat}, ${coords.lng} (${new Date().toLocaleTimeString()})`);
      setActionError('');
    } catch (err) {
      setActionError(err.message || 'Failed to push GPS update.');
    }
  };

  const toggleLiveGPS = async () => {
    if (gpsActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsActive(false);
      setGpsStatus('Live GPS sharing stopped.');
      return;
    }

    if (!navigator.geolocation) {
      setActionError('Geolocation is not supported by your browser. Use manual GPS update below.');
      return;
    }

    try {
      const initial = await getCurrentBrowserPosition();
      await pushCoords({ lat: initial.lat, lng: initial.lng });
      const id = navigator.geolocation.watchPosition(
        (pos) => {
          pushCoords({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          });
        },
        (err) => {
          setActionError(`GPS watch error: ${err.message}`);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
      watchIdRef.current = id;
      setGpsActive(true);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleManualGPS = async (e) => {
    e.preventDefault();
    const coords = { lat: Number(manualLat), lng: Number(manualLng) };
    if (!isValidCoords(coords)) {
      setActionError('Please enter valid latitude (-90 to 90) and longitude (-180 to 180).');
      return;
    }
    await pushCoords(coords);
  };

  const handleToggleAvailability = async () => {
    if (!myAmbulance) return;
    setBusyId('status');
    setActionError('');
    try {
      const next =
        myAmbulance.status === AMBULANCE_STATUS.AVAILABLE
          ? AMBULANCE_STATUS.OFFLINE
          : AMBULANCE_STATUS.AVAILABLE;
      await updateAmbulanceStatus(myAmbulance.id, next);
    } catch (err) {
      setActionError(err.message || 'Could not update availability.');
    } finally {
      setBusyId('');
    }
  };

  const handleAcceptAssignment = async (req) => {
    setBusyId(req.id);
    setActionError('');
    try {
      await ambulanceAcceptRequest(req.id, myAmbulance.id);
    } catch (err) {
      setActionError(err.message || 'Failed to accept assignment.');
    } finally {
      setBusyId('');
    }
  };

  const handleRejectAssignment = async (req) => {
    const reason = window.prompt(
      'Reason for rejecting this assignment:',
      'Vehicle maintenance / distance constraint'
    );
    if (reason === null) return;
    setBusyId(req.id);
    setActionError('');
    try {
      await ambulanceRejectRequest(req.id, myAmbulance.id, reason || 'Driver unavailable');
    } catch (err) {
      setActionError(err.message || 'Failed to reject assignment.');
    } finally {
      setBusyId('');
    }
  };

  const handleAdvanceStatus = async (req, nextStatus, note) => {
    setBusyId(req.id);
    setActionError('');
    try {
      await advanceEmergencyStatus(req.id, nextStatus, {
        role: 'ambulance',
        actorId: myAmbulance.id,
        note,
      });
    } catch (err) {
      setActionError(err.message || `Failed to update status to ${nextStatus}.`);
    } finally {
      setBusyId('');
    }
  };

  if (!userProfile?.ambulanceId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-teal-50 p-6">
        <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-md text-center border-2 border-red-200">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-2xl font-black text-gray-900 mb-2">Ambulance Not Linked</h2>
          <p className="text-sm font-semibold text-gray-600 mb-6">
            This driver account is not linked to an ambulance vehicle. Please register with an ambulance selected.
          </p>
          <button
            onClick={onLogout}
            className="px-6 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-black"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  if (!myAmbulance) {
    return (
      <div className="p-10 text-center text-xl font-bold text-green-700">
        Loading ambulance dashboard...
      </div>
    );
  }

  const canToggleIdle = !activeRequest && !myAmbulance.activeRequestId;

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50">
      {/* NAVBAR */}
      <nav className="bg-white/80 backdrop-blur-xl shadow-2xl sticky top-0 z-40 border-b-4 border-green-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-green-600 to-emerald-600 rounded-2xl flex items-center justify-center shadow-xl">
                <Activity className="w-6 h-6 sm:w-8 sm:h-8 text-white" />
              </div>
              <div>
                <h1 className="text-xl sm:text-3xl font-black bg-gradient-to-r from-green-600 to-emerald-600 bg-clip-text text-transparent">
                  Ambulance Dashboard — {myAmbulance.vehicleNo}
                </h1>
                <p className="text-xs text-gray-500 font-bold">
                  Driver: {myAmbulance.driver} • Live Emergency Response
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <NotificationBell notifications={notifications} />
              <button
                onClick={onLogout}
                className="px-6 sm:px-8 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-black hover:shadow-2xl transition text-sm"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {actionError && (
          <div className="p-4 bg-red-50 border-2 border-red-300 rounded-2xl text-red-700 text-sm font-black flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              {actionError}
            </span>
            <button type="button" onClick={() => setActionError('')} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* VEHICLE INFO + LIVE GPS */}
        <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-5 sm:p-8 border-2 border-green-300 space-y-6">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <h2 className="text-xl sm:text-2xl font-black text-gray-900">🚑 Vehicle Information</h2>
            {canToggleIdle && (
              <button
                type="button"
                disabled={busyId === 'status'}
                onClick={handleToggleAvailability}
                className={`px-4 py-2 rounded-xl text-xs font-black transition ${
                  myAmbulance.status === AMBULANCE_STATUS.AVAILABLE
                    ? 'bg-gray-200 hover:bg-gray-300 text-gray-800'
                    : 'bg-green-600 hover:bg-green-700 text-white'
                }`}
              >
                {myAmbulance.status === AMBULANCE_STATUS.AVAILABLE ? 'Set Offline' : 'Go Available'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-gradient-to-br from-green-100 to-emerald-100 rounded-2xl border-2 border-green-300">
              <p className="text-xs text-gray-600 font-black">Vehicle / Type</p>
              <p className="text-xl font-black text-gray-900 mt-1">{myAmbulance.vehicleNo}</p>
              <p className="text-xs font-bold text-green-800">{myAmbulance.ambulanceType || 'Standard'}</p>
            </div>

            <div className="p-4 bg-gradient-to-br from-blue-100 to-cyan-100 rounded-2xl border-2 border-blue-300">
              <p className="text-xs text-gray-600 font-black">Driver & Contact</p>
              <p className="text-xl font-black text-gray-900 mt-1">{myAmbulance.driver}</p>
              <p className="text-xs font-bold text-blue-800">{myAmbulance.driverPhone || '—'}</p>
            </div>

            <div className="p-4 bg-gradient-to-br from-purple-100 to-pink-100 rounded-2xl border-2 border-purple-300">
              <p className="text-xs text-gray-600 font-black">Availability Status</p>
              <p
                className={`text-xl font-black mt-1 ${
                  myAmbulance.status === AMBULANCE_STATUS.AVAILABLE
                    ? 'text-green-600'
                    : myAmbulance.status === AMBULANCE_STATUS.OFFLINE
                    ? 'text-gray-500'
                    : 'text-orange-600'
                }`}
              >
                {myAmbulance.status}
              </p>
            </div>

            <div className="p-4 bg-gradient-to-br from-orange-100 to-yellow-100 rounded-2xl border-2 border-orange-300">
              <p className="text-xs text-gray-600 font-black">Active / Completed</p>
              <p className="text-xl font-black text-gray-900 mt-1">
                {assignedRequests.length} active / {completedHistory.length} done
              </p>
            </div>
          </div>

          {Array.isArray(myAmbulance.equipment) && myAmbulance.equipment.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-gray-600">Onboard Equipment:</span>
              {myAmbulance.equipment.map((eq) => (
                <span
                  key={eq}
                  className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-black"
                >
                  {eq}
                </span>
              ))}
            </div>
          )}

          {/* Live GPS Controls */}
          <div className="p-4 rounded-2xl bg-blue-50 border-2 border-blue-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-black text-blue-900 flex items-center gap-1.5">
                  <Crosshair className="w-4 h-4" />
                  Live GPS Location Sharing
                </p>
                <p className="text-xs font-semibold text-blue-700">
                  {gpsStatus ||
                    (isValidCoords(myAmbulance.coordinates)
                      ? `Last known: ${myAmbulance.coordinates.lat}, ${myAmbulance.coordinates.lng}`
                      : 'No GPS coordinates shared yet.')}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleLiveGPS}
                className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow transition ${
                  gpsActive
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:scale-105'
                }`}
              >
                <Navigation className="w-4 h-4" />
                {gpsActive ? 'Stop Live GPS' : 'Start Live GPS'}
              </button>
            </div>

            <form onSubmit={handleManualGPS} className="flex flex-wrap gap-2 items-center">
              <input
                type="number"
                step="any"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                placeholder="Latitude"
                className="flex-1 min-w-[130px] px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs font-bold"
              />
              <input
                type="number"
                step="any"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                placeholder="Longitude"
                className="flex-1 min-w-[130px] px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs font-bold"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-white border-2 border-blue-400 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-black transition"
              >
                Update GPS Manually
              </button>
            </form>
          </div>
        </div>

        {/* ASSIGNED EMERGENCIES */}
        <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-5 sm:p-8 border-2 border-red-300">
          <h2 className="text-xl sm:text-3xl font-black text-gray-900 mb-6 flex items-center gap-3">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-red-500 to-pink-500 rounded-xl flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-white" />
            </div>
            Assigned Emergencies ({assignedRequests.length})
          </h2>

          {assignedRequests.length === 0 ? (
            <div className="text-center py-12">
              <Activity className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 text-lg font-black">No emergency currently assigned</p>
              <p className="text-gray-400 text-xs font-semibold mt-1">
                When a hospital assigns your ambulance, it will appear here immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {assignedRequests.map((req) => {
                const routeTarget =
                  req.status === REQUEST_STATUS.PICKED_UP ? 'hospital' : 'patient';

                return (
                  <div
                    key={req.id}
                    className="border-2 border-green-400 rounded-3xl p-5 sm:p-7 bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50 space-y-6"
                  >
                    <div className="flex flex-wrap justify-between items-start gap-4">
                      <div>
                        <h3 className="text-2xl font-black text-gray-900">{req.patientName}</h3>
                        <p className="text-gray-600 mt-1 font-bold text-sm">
                          {req.age ? `Age: ${req.age} • ` : ''}
                          {req.bloodGroup ? `Blood: ${req.bloodGroup} • ` : ''}
                          Requested {formatTimestamp(req.createdAt || req.timestamp)}
                        </p>
                      </div>
                      <span
                        className={`px-4 py-2 rounded-full text-xs sm:text-sm font-black shadow ${getStatusBadgeClass(
                          req.status
                        )}`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="bg-white rounded-2xl p-4 border-2 border-red-200 shadow space-y-1.5">
                        <p className="text-xs font-black text-red-600">Emergency & Patient Location</p>
                        <p className="text-lg font-black text-gray-900">🚨 {req.emergencyType}</p>
                        <p className="text-sm font-bold text-gray-700 flex items-start gap-1">
                          <MapPin className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                          {req.address || '—'}
                        </p>
                        {req.description && (
                          <p className="text-xs text-gray-600 font-semibold">{req.description}</p>
                        )}
                        {req.requiredEquipment?.length > 0 && (
                          <p className="text-xs font-black text-purple-700">
                            Required: {req.requiredEquipment.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="bg-white rounded-2xl p-4 border-2 border-green-200 shadow space-y-1.5">
                        <p className="text-xs font-black text-green-600">Destination Hospital</p>
                        <p className="text-lg font-black text-gray-900">🏥 {req.hospitalName}</p>
                        <p className="text-sm font-bold text-gray-700">{req.hospitalAddress || '—'}</p>
                        <div className="flex flex-wrap gap-2 pt-2">
                          {req.patientPhone && (
                            <a
                              href={`tel:${req.patientPhone}`}
                              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5" /> Call Patient
                            </a>
                          )}
                          {req.hospitalPhone && (
                            <a
                              href={`tel:${req.hospitalPhone}`}
                              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                            >
                              <Phone className="w-3.5 h-3.5" /> Call Hospital
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Workflow Action Buttons */}
                    {req.status === REQUEST_STATUS.AMBULANCE_ASSIGNED && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleAcceptAssignment(req)}
                          className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                        >
                          <CheckCircle className="w-5 h-5" />
                          Accept Assignment
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleRejectAssignment(req)}
                          className="w-full bg-gradient-to-r from-red-500 to-pink-600 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                        >
                          <XCircle className="w-5 h-5" />
                          Reject Assignment
                        </button>
                      </div>
                    )}

                    {req.status === REQUEST_STATUS.AMBULANCE_ACCEPTED && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() =>
                          handleAdvanceStatus(
                            req,
                            REQUEST_STATUS.ON_THE_WAY,
                            'Ambulance departed toward patient.'
                          )
                        }
                        className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                      >
                        <Navigation className="w-5 h-5" />
                        Start Trip (Ambulance On The Way)
                      </button>
                    )}

                    {req.status === REQUEST_STATUS.ON_THE_WAY && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() =>
                          handleAdvanceStatus(
                            req,
                            REQUEST_STATUS.ARRIVED,
                            'Ambulance reached patient location.'
                          )
                        }
                        className="w-full bg-gradient-to-r from-teal-600 to-emerald-600 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                      >
                        <MapPin className="w-5 h-5" />
                        Mark Arrived at Patient
                      </button>
                    )}

                    {req.status === REQUEST_STATUS.ARRIVED && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() =>
                          handleAdvanceStatus(
                            req,
                            REQUEST_STATUS.PICKED_UP,
                            'Patient onboard; heading to hospital.'
                          )
                        }
                        className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                      >
                        <Truck className="w-5 h-5" />
                        Mark Patient Picked Up (Route to Hospital)
                      </button>
                    )}

                    {req.status === REQUEST_STATUS.PICKED_UP && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() =>
                          handleAdvanceStatus(
                            req,
                            REQUEST_STATUS.COMPLETED,
                            'Patient delivered safely to hospital. Emergency completed.'
                          )
                        }
                        className="w-full bg-gradient-to-r from-green-600 to-emerald-700 text-white py-4 rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02] transition disabled:opacity-60"
                      >
                        <CheckCircle className="w-5 h-5" />
                        Complete Emergency Trip
                      </button>
                    )}

                    {/* LIVE SHORTEST ROUTE MAP */}
                    <RouteMap
                      ambulanceCoords={myAmbulance.coordinates || req.ambulanceLocation}
                      patientCoords={req.patientLocation}
                      hospitalCoords={req.hospitalLocation}
                      routeTarget={routeTarget}
                      height="360px"
                      showDirections
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* HOSPITAL-ACCEPTED DISPATCH QUEUE */}
        <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-5 sm:p-8 border-2 border-blue-200">
          <h2 className="text-xl sm:text-2xl font-black text-gray-900 mb-5 flex items-center gap-2">
            <Clock className="w-6 h-6 text-blue-600" />
            Hospital-Accepted Requests Awaiting Ambulance ({dispatchQueue.length})
          </h2>

          {dispatchQueue.length === 0 ? (
            <p className="text-sm font-bold text-gray-400 text-center py-6">
              No requests currently waiting for ambulance assignment.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {dispatchQueue.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl border-2 border-blue-200 bg-blue-50/50 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-black text-gray-900">{req.patientName}</p>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${getStatusBadgeClass(req.status)}`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-red-600">{req.emergencyType}</p>
                  <p className="text-xs font-semibold text-gray-700">Hospital: {req.hospitalName}</p>
                  <p className="text-xs font-semibold text-gray-600">Pickup: {req.address || '—'}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
