import React, { useEffect, useState } from 'react';
import {
  Building2,
  Activity,
  AlertCircle,
  CheckCircle,
  XCircle,
  Truck,
  MapPin,
  Phone,
  Star,
  X,
  MessageSquare,
  Clock,
  IndianRupee,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  FACILITY_OPTIONS,
  REQUEST_STATUS,
  TERMINAL_STATUSES,
  formatTimestamp,
  getStatusBadgeClass,
  isAmbulanceAvailable,
} from '../constants/workflow';
import {
  updateHospital,
  hospitalAcceptRequest,
  hospitalRejectRequest,
  assignAmbulanceToRequest,
  advanceEmergencyStatus,
} from '../services/firestoreService';
import { calculateHaversineKm, formatDistance, isValidCoords } from '../utils/geo';
import { getHospitalRating, getHospitalReviewCount } from '../utils/hospitalRanking';
import NotificationBell from './NotificationBell';
import RouteMap from './RouteMap';
import { HospitalReviewsModal } from './RatingModal';

export default function HospitalDashboard({
  userProfile,
  hospitals = [],
  ambulances = [],
  requests = [],
  notifications = [],
  onLogout,
}) {
  const myHospital = hospitals.find((h) => h.id === userProfile?.hospitalId) || null;
  const [editingHospital, setEditingHospital] = useState(null);
  const [savingResources, setSavingResources] = useState(false);
  const [resourceMessage, setResourceMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [assigningRequest, setAssigningRequest] = useState(null);
  const [trackingRequestId, setTrackingRequestId] = useState(null);
  const [showReviews, setShowReviews] = useState(false);
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'resources' | 'history'

  const initializedHospitalRef = React.useRef(null);

  useEffect(() => {
    if (myHospital && initializedHospitalRef.current !== myHospital.id) {
      initializedHospitalRef.current = myHospital.id;
      setEditingHospital({
        ...myHospital,
        icuBeds: myHospital.icuBeds ?? 0,
        ventilators: myHospital.ventilators ?? 0,
        oxygenCylinders: myHospital.oxygenCylinders ?? 0,
        generalBeds: myHospital.generalBeds ?? 0,
        oxygen: myHospital.oxygen ?? 0,
        avgCost: myHospital.avgCost ?? 0,
        phone: myHospital.phone || '',
        address: myHospital.address || myHospital.location || '',
        bloodGroups: Array.isArray(myHospital.bloodGroups) ? myHospital.bloodGroups : [],
        facilities: Array.isArray(myHospital.facilities) ? myHospital.facilities : [],
        lat: myHospital.coordinates?.lat ?? '',
        lng: myHospital.coordinates?.lng ?? '',
      });
    }
  }, [myHospital]);

  if (!userProfile?.hospitalId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-blue-50 p-6">
        <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-md text-center border-2 border-red-200">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h2 className="text-2xl font-black text-gray-900 mb-2">Hospital Not Linked</h2>
          <p className="text-sm font-semibold text-gray-600 mb-6">
            This account does not have a linked hospital ID. Please register a hospital account and select your hospital.
          </p>
          <button
            onClick={onLogout}
            className="px-6 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-black"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  if (!myHospital || !editingHospital) {
    return (
      <div className="min-h-screen flex items-center justify-center text-xl font-bold text-purple-700">
        Loading hospital dashboard...
      </div>
    );
  }

  const hospitalRequests = requests.filter(
    (r) => r.hospitalId === myHospital.id || (!r.hospitalId && r.hospitalName === myHospital.name)
  );
  const pendingRequests = hospitalRequests.filter(
    (r) => r.status === REQUEST_STATUS.PENDING_HOSPITAL
  );
  const activeRequests = hospitalRequests.filter(
    (r) =>
      r.status !== REQUEST_STATUS.PENDING_HOSPITAL &&
      !TERMINAL_STATUSES.includes(r.status)
  );
  const historyRequests = hospitalRequests.filter((r) =>
    TERMINAL_STATUSES.includes(r.status)
  );

  const availableAmbulancesCount = ambulances.filter((a) => isAmbulanceAvailable(a)).length;

  const handleUpdateResources = async (e) => {
    e.preventDefault();
    setSavingResources(true);
    setResourceMessage('');
    setActionError('');
    try {
      const coords =
        editingHospital.lat !== '' && editingHospital.lng !== ''
          ? { lat: Number(editingHospital.lat), lng: Number(editingHospital.lng) }
          : null;
      await updateHospital(myHospital.id, {
        ...editingHospital,
        coordinates: isValidCoords(coords) ? coords : undefined,
      });
      setResourceMessage('✅ Resources updated and synced live!');
    } catch (err) {
      setActionError(err.message || 'Failed to update hospital resources.');
    } finally {
      setSavingResources(false);
    }
  };

  const toggleBloodGroup = (bg) => {
    setEditingHospital((prev) => ({
      ...prev,
      bloodGroups: prev.bloodGroups.includes(bg)
        ? prev.bloodGroups.filter((b) => b !== bg)
        : [...prev.bloodGroups, bg],
    }));
  };

  const toggleFacility = (fac) => {
    setEditingHospital((prev) => ({
      ...prev,
      facilities: prev.facilities.includes(fac)
        ? prev.facilities.filter((f) => f !== fac)
        : [...prev.facilities, fac],
    }));
  };

  const handleAccept = async (req) => {
    setBusyId(req.id);
    setActionError('');
    try {
      await hospitalAcceptRequest(req.id, myHospital.id);
    } catch (err) {
      setActionError(err.message || 'Failed to accept request.');
    } finally {
      setBusyId('');
    }
  };

  const handleReject = async (req) => {
    const reason = window.prompt(
      `Reason for rejecting ${req.patientName}'s request:`,
      'Required bed/equipment temporarily unavailable'
    );
    if (reason === null) return;
    setBusyId(req.id);
    setActionError('');
    try {
      await hospitalRejectRequest(req.id, myHospital.id, reason || 'Unable to accommodate');
    } catch (err) {
      setActionError(err.message || 'Failed to reject request.');
    } finally {
      setBusyId('');
    }
  };

  const handleAssignAmbulance = async (requestId, ambulanceId) => {
    setBusyId(ambulanceId);
    setActionError('');
    try {
      await assignAmbulanceToRequest(requestId, myHospital.id, ambulanceId);
      setAssigningRequest(null);
    } catch (err) {
      setActionError(err.message || 'Failed to assign ambulance.');
    } finally {
      setBusyId('');
    }
  };

  const handleMarkCompleted = async (req) => {
    if (!window.confirm(`Mark emergency request for ${req.patientName} as Completed?`)) return;
    setBusyId(req.id);
    setActionError('');
    try {
      await advanceEmergencyStatus(req.id, REQUEST_STATUS.COMPLETED, {
        role: 'hospital',
        actorId: myHospital.id,
        note: 'Marked completed by hospital admin.',
      });
    } catch (err) {
      setActionError(err.message || 'Failed to complete request.');
    } finally {
      setBusyId('');
    }
  };

  const rating = getHospitalRating(myHospital);
  const reviewCount = getHospitalReviewCount(myHospital);

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50">
      {/* NAVBAR */}
      <nav className="bg-white/80 backdrop-blur-xl shadow-2xl sticky top-0 z-40 border-b-4 border-purple-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-purple-600 to-blue-600 rounded-2xl flex items-center justify-center shadow-xl">
                <Building2 className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                  {myHospital.name}
                </h1>
                <p className="text-xs text-gray-500 font-bold flex items-center gap-2">
                  <span>Hospital Dashboard</span>
                  <span className="inline-flex items-center gap-1 text-yellow-600">
                    <Star className="w-3.5 h-3.5 fill-yellow-400 text-yellow-400" />
                    {reviewCount > 0 ? `${rating} (${reviewCount} reviews)` : 'No reviews yet'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowReviews(true)}
                className="px-4 py-2.5 bg-yellow-50 hover:bg-yellow-100 border-2 border-yellow-300 text-yellow-800 rounded-xl font-black text-xs flex items-center gap-1.5 transition"
              >
                <MessageSquare className="w-4 h-4" />
                Reviews ({reviewCount})
              </button>
              <NotificationBell notifications={notifications} />
              <button
                onClick={onLogout}
                className="px-6 sm:px-8 py-3 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl font-black hover:shadow-2xl hover:scale-105 transition-all text-sm"
              >
                Logout
              </button>
            </div>
          </div>

          {/* Sub Tabs */}
          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm transition ${
                activeTab === 'requests'
                  ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white shadow-lg'
                  : 'bg-orange-50 text-orange-700 hover:bg-orange-100'
              }`}
            >
              Emergency Requests ({pendingRequests.length} pending / {activeRequests.length} active)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resources')}
              className={`px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm transition ${
                activeTab === 'resources'
                  ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
              }`}
            >
              Manage Resources
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-5 py-2.5 rounded-xl font-black text-xs sm:text-sm transition ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-gray-700 to-gray-900 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              History ({historyRequests.length})
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Quick Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 border-2 border-orange-200 shadow-lg">
            <p className="text-xs font-black text-orange-600">Pending Approval</p>
            <p className="text-3xl font-black text-gray-900 mt-1">{pendingRequests.length}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border-2 border-blue-200 shadow-lg">
            <p className="text-xs font-black text-blue-600">Active Cases</p>
            <p className="text-3xl font-black text-gray-900 mt-1">{activeRequests.length}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border-2 border-green-200 shadow-lg">
            <p className="text-xs font-black text-green-600">Available Ambulances</p>
            <p className="text-3xl font-black text-gray-900 mt-1">{availableAmbulancesCount}</p>
          </div>
          <div className="bg-white rounded-2xl p-5 border-2 border-yellow-200 shadow-lg">
            <p className="text-xs font-black text-yellow-600">Verified Rating</p>
            <p className="text-3xl font-black text-gray-900 mt-1 flex items-center gap-1">
              {reviewCount > 0 ? rating : '—'}
              <Star className="w-6 h-6 text-yellow-400 fill-yellow-400" />
            </p>
          </div>
        </div>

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

        {activeTab === 'requests' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Incoming Pending Approval */}
            <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-6 sm:p-8 border-2 border-orange-300">
              <h2 className="text-2xl font-black text-gray-900 mb-6 flex items-center gap-3">
                <div className="w-11 h-11 bg-gradient-to-br from-orange-500 to-red-500 rounded-xl flex items-center justify-center">
                  <AlertCircle className="w-6 h-6 text-white" />
                </div>
                Pending Requests ({pendingRequests.length})
              </h2>

              <div className="space-y-5 max-h-[600px] overflow-y-auto pr-1">
                {pendingRequests.length === 0 ? (
                  <div className="text-center py-14">
                    <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-3" />
                    <p className="text-gray-500 text-lg font-black">No pending requests</p>
                    <p className="text-gray-400 text-xs font-semibold mt-1">
                      New emergency requests appear here instantly in real time.
                    </p>
                  </div>
                ) : (
                  pendingRequests.map((req) => {
                    const dist =
                      isValidCoords(myHospital.coordinates) && isValidCoords(req.patientLocation)
                        ? calculateHaversineKm(myHospital.coordinates, req.patientLocation)
                        : null;
                    return (
                      <div
                        key={req.id}
                        className="border-2 border-orange-300 rounded-2xl p-5 bg-gradient-to-br from-orange-50 to-yellow-50 shadow-lg space-y-3"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <h3 className="font-black text-xl text-gray-900">{req.patientName}</h3>
                            <p className="text-xs text-gray-600 font-bold mt-0.5">
                              {req.age ? `Age: ${req.age} • ` : ''}
                              {req.bloodGroup ? `Blood: ${req.bloodGroup} • ` : ''}
                              {req.patientPhone && (
                                <a href={`tel:${req.patientPhone}`} className="text-blue-700 underline">
                                  {req.patientPhone}
                                </a>
                              )}
                            </p>
                          </div>
                          <span className="px-3 py-1 bg-orange-500 text-white rounded-full text-[11px] font-black">
                            {formatTimestamp(req.createdAt || req.timestamp)}
                          </span>
                        </div>

                        <div className="text-sm space-y-1.5 font-semibold text-gray-700">
                          <p><span className="font-black text-red-600">Emergency:</span> {req.emergencyType}</p>
                          <p className="flex items-start gap-1">
                            <MapPin className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                            <span>
                              {req.address || '—'}
                              {dist !== null && (
                                <span className="ml-2 text-xs font-black text-blue-700">
                                  (~{formatDistance(dist)} away)
                                </span>
                              )}
                            </span>
                          </p>
                          {req.requiredEquipment?.length > 0 && (
                            <p>
                              <span className="font-black text-purple-700">Required Equipment:</span>{' '}
                              {req.requiredEquipment.join(', ')}
                            </p>
                          )}
                          {req.description && (
                            <p className="text-xs bg-white/80 rounded-xl p-2 border border-orange-200">
                              {req.description}
                            </p>
                          )}
                        </div>

                        <div className="flex gap-3 pt-2">
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleAccept(req)}
                            className="flex-1 bg-gradient-to-r from-green-500 to-emerald-600 text-white py-3 rounded-xl font-black hover:shadow-xl transition flex items-center justify-center gap-2 disabled:opacity-60"
                          >
                            <CheckCircle className="w-4 h-4" />
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleReject(req)}
                            className="flex-1 bg-gradient-to-r from-red-500 to-pink-600 text-white py-3 rounded-xl font-black hover:shadow-xl transition flex items-center justify-center gap-2 disabled:opacity-60"
                          >
                            <XCircle className="w-4 h-4" />
                            Reject
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Active / Ambulance Assignment Queue */}
            <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-6 sm:p-8 border-2 border-blue-300">
              <h2 className="text-2xl font-black text-gray-900 mb-6 flex items-center gap-3">
                <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
                  <Truck className="w-6 h-6 text-white" />
                </div>
                Accepted & Dispatch ({activeRequests.length})
              </h2>

              <div className="space-y-5 max-h-[600px] overflow-y-auto pr-1">
                {activeRequests.length === 0 ? (
                  <div className="text-center py-14 text-gray-400">
                    <Clock className="w-16 h-16 mx-auto mb-3 opacity-50" />
                    <p className="font-black text-lg">No active cases</p>
                    <p className="text-xs font-semibold mt-1">
                      Accepted requests move here for ambulance assignment and tracking.
                    </p>
                  </div>
                ) : (
                  activeRequests.map((req) => {
                    const needsAmbulance =
                      req.status === REQUEST_STATUS.HOSPITAL_ACCEPTED ||
                      req.status === REQUEST_STATUS.WAITING_AMBULANCE;
                    const isTracking = trackingRequestId === req.id;

                    return (
                      <div
                        key={req.id}
                        className="border-2 border-blue-200 rounded-2xl p-5 bg-gradient-to-br from-blue-50 to-purple-50 shadow-lg space-y-3"
                      >
                        <div className="flex flex-wrap justify-between items-start gap-2">
                          <div>
                            <h3 className="font-black text-lg text-gray-900">{req.patientName}</h3>
                            <p className="text-xs font-bold text-gray-600">{req.emergencyType}</p>
                          </div>
                          <span
                            className={`px-3 py-1 rounded-full text-[11px] font-black shadow ${getStatusBadgeClass(
                              req.status
                            )}`}
                          >
                            {req.status}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-gray-700 space-y-1">
                          <p>Pickup: {req.address || '—'}</p>
                          {req.ambulanceVehicleNo ? (
                            <p className="text-green-700">
                              🚑 {req.ambulanceVehicleNo} — {req.driverName}{' '}
                              {req.driverPhone && `(${req.driverPhone})`}
                            </p>
                          ) : (
                            <p className="text-orange-600">No ambulance assigned yet</p>
                          )}
                          {req.rejectedAmbulanceIds?.length > 0 && (
                            <p className="text-red-600">
                              Rejected by: {req.rejectedAmbulanceIds.join(', ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          {needsAmbulance && (
                            <button
                              type="button"
                              onClick={() => setAssigningRequest(req)}
                              className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 text-white py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow hover:scale-[1.02] transition"
                            >
                              <Truck className="w-4 h-4" />
                              Assign Ambulance ({availableAmbulancesCount} free)
                            </button>
                          )}

                          {req.ambulanceLocation && (
                            <button
                              type="button"
                              onClick={() => setTrackingRequestId(isTracking ? null : req.id)}
                              className="px-4 py-2.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-800 rounded-xl text-xs font-black transition"
                            >
                              {isTracking ? 'Hide Map' : 'Track Live'}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleMarkCompleted(req)}
                            className="px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-black transition disabled:opacity-60"
                          >
                            Mark Completed
                          </button>
                        </div>

                        {isTracking && (
                          <div className="pt-2">
                            <RouteMap
                              ambulanceCoords={req.ambulanceLocation}
                              patientCoords={req.patientLocation}
                              hospitalCoords={myHospital.coordinates}
                              routeTarget={req.status === REQUEST_STATUS.PICKED_UP ? 'hospital' : 'patient'}
                              height="240px"
                              showDirections={false}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'resources' && (
          <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-6 sm:p-8 border-2 border-purple-300 max-w-4xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black text-gray-900 mb-6 flex items-center gap-3">
              <div className="w-11 h-11 bg-gradient-to-br from-purple-500 to-blue-500 rounded-xl flex items-center justify-center">
                <Activity className="w-6 h-6 text-white" />
              </div>
              Update Hospital Resources
            </h2>

            <form onSubmit={handleUpdateResources} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">Hospital Name</label>
                  <input
                    type="text"
                    value={editingHospital.name}
                    readOnly
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl bg-gray-100 font-bold text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">Phone Number</label>
                  <input
                    type="text"
                    value={editingHospital.phone}
                    onChange={(e) => setEditingHospital({ ...editingHospital, phone: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">ICU Beds</label>
                  <input
                    type="number"
                    min="0"
                    value={editingHospital.icuBeds}
                    onChange={(e) => setEditingHospital({ ...editingHospital, icuBeds: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">Ventilators</label>
                  <input
                    type="number"
                    min="0"
                    value={editingHospital.ventilators}
                    onChange={(e) => setEditingHospital({ ...editingHospital, ventilators: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">Oxygen Cylinders</label>
                  <input
                    type="number"
                    min="0"
                    value={editingHospital.oxygenCylinders}
                    onChange={(e) => setEditingHospital({ ...editingHospital, oxygenCylinders: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">General Beds</label>
                  <input
                    type="number"
                    min="0"
                    value={editingHospital.generalBeds}
                    onChange={(e) => setEditingHospital({ ...editingHospital, generalBeds: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">
                    Oxygen Supply Level (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={editingHospital.oxygen}
                    onChange={(e) => setEditingHospital({ ...editingHospital, oxygen: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold"
                  />
                  <div className="mt-2 w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full ${
                        editingHospital.oxygen < 30
                          ? 'bg-red-500'
                          : editingHospital.oxygen < 60
                          ? 'bg-orange-500'
                          : 'bg-green-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, editingHospital.oxygen))}%` }}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5 flex items-center gap-1">
                    <IndianRupee className="w-4 h-4 text-green-600" /> Estimated Treatment Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editingHospital.avgCost}
                    onChange={(e) => setEditingHospital({ ...editingHospital, avgCost: Number(e.target.value) })}
                    className="w-full px-4 py-3 border-2 border-green-200 rounded-2xl font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">Address / Area</label>
                  <input
                    type="text"
                    value={editingHospital.address}
                    onChange={(e) => setEditingHospital({ ...editingHospital, address: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">Hospital Latitude</label>
                  <input
                    type="number"
                    step="any"
                    value={editingHospital.lat}
                    onChange={(e) => setEditingHospital({ ...editingHospital, lat: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-700 mb-1.5">Hospital Longitude</label>
                  <input
                    type="number"
                    step="any"
                    value={editingHospital.lng}
                    onChange={(e) => setEditingHospital({ ...editingHospital, lng: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-purple-200 rounded-2xl font-bold text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-black text-gray-700 mb-2">Available Blood Groups</label>
                <div className="flex flex-wrap gap-2">
                  {BLOOD_GROUPS.map((bg) => {
                    const active = editingHospital.bloodGroups.includes(bg);
                    return (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => toggleBloodGroup(bg)}
                        className={`px-4 py-2 rounded-full text-xs font-black border-2 transition ${
                          active
                            ? 'bg-gradient-to-r from-red-500 to-pink-500 text-white border-red-500'
                            : 'bg-white text-gray-600 border-gray-200'
                        }`}
                      >
                        {bg}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-black text-gray-700 mb-2">Medical Facilities</label>
                <div className="flex flex-wrap gap-2">
                  {FACILITY_OPTIONS.map((fac) => {
                    const active = editingHospital.facilities.includes(fac);
                    return (
                      <button
                        key={fac}
                        type="button"
                        onClick={() => toggleFacility(fac)}
                        className={`px-3.5 py-2 rounded-full text-xs font-black border-2 transition ${
                          active
                            ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white border-purple-600'
                            : 'bg-white text-gray-600 border-gray-200'
                        }`}
                      >
                        {fac}
                      </button>
                    );
                  })}
                </div>
              </div>

              {resourceMessage && (
                <div className="p-3 bg-green-50 border border-green-300 rounded-xl text-green-700 text-sm font-black">
                  {resourceMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={savingResources}
                className="w-full bg-gradient-to-r from-purple-600 to-blue-600 text-white py-4 rounded-2xl font-black text-lg shadow-2xl hover:scale-[1.02] transition disabled:opacity-60"
              >
                {savingResources ? 'Saving...' : '✅ Save & Sync Resources Live'}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="bg-white/90 rounded-3xl shadow-2xl p-6 sm:p-8 border-2 border-gray-200">
            <h2 className="text-2xl font-black text-gray-900 mb-6">Completed / Rejected / Cancelled</h2>
            {historyRequests.length === 0 ? (
              <p className="text-gray-400 font-bold text-center py-10">No historical requests yet.</p>
            ) : (
              <div className="space-y-3">
                {historyRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl border border-gray-200 bg-gray-50 flex flex-wrap justify-between items-center gap-3"
                  >
                    <div>
                      <p className="font-black text-gray-900">
                        {req.patientName} — {req.emergencyType}
                      </p>
                      <p className="text-xs font-semibold text-gray-500">
                        {formatTimestamp(req.completedAt || req.rejectedAt || req.cancelledAt || req.timestamp)}
                        {req.ambulanceVehicleNo ? ` • Ambulance: ${req.ambulanceVehicleNo}` : ''}
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-black ${getStatusBadgeClass(req.status)}`}>
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Ambulance Assignment Modal */}
      {assigningRequest && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col border-4 border-blue-400">
            <div className="px-6 py-5 bg-gradient-to-r from-blue-600 to-purple-600 text-white flex justify-between items-center">
              <div>
                <h2 className="text-xl font-black">Assign Ambulance</h2>
                <p className="text-xs font-bold text-white/90">
                  For {assigningRequest.patientName} ({assigningRequest.emergencyType})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningRequest(null)}
                className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              {availableAmbulancesCount === 0 && (
                <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-800 text-sm font-black flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  No ambulances are currently available. Please wait for an active ambulance to complete its trip.
                </div>
              )}

              {ambulances.map((amb) => {
                const available = isAmbulanceAvailable(amb);
                const rejectedThisReq = (assigningRequest.rejectedAmbulanceIds || []).includes(amb.id);
                const distToPatient =
                  isValidCoords(amb.coordinates) && isValidCoords(assigningRequest.patientLocation)
                    ? calculateHaversineKm(amb.coordinates, assigningRequest.patientLocation)
                    : null;

                return (
                  <div
                    key={amb.id}
                    className={`p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      available && !rejectedThisReq
                        ? 'border-green-300 bg-green-50/50'
                        : 'border-gray-200 bg-gray-50 opacity-75'
                    }`}
                  >
                    <div className="space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-gray-900">{amb.vehicleNo || amb.id}</span>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                          {amb.ambulanceType || 'Standard'}
                        </span>
                        <span
                          className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                            available && !rejectedThisReq
                              ? 'bg-green-500 text-white'
                              : 'bg-gray-400 text-white'
                          }`}
                        >
                          {rejectedThisReq ? 'Rejected This Request' : amb.status}
                        </span>
                      </div>
                      <p className="font-bold text-gray-700">
                        Driver: {amb.driver || 'Unassigned'}
                        {amb.driverPhone && (
                          <span className="ml-2 inline-flex items-center gap-1 text-blue-700">
                            <Phone className="w-3.5 h-3.5" /> {amb.driverPhone}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500 font-semibold">
                        GPS:{' '}
                        {isValidCoords(amb.coordinates)
                          ? `${amb.coordinates.lat}, ${amb.coordinates.lng}`
                          : 'Not reported'}
                        {distToPatient !== null && ` • ~${formatDistance(distToPatient)} from patient`}
                      </p>
                      {Array.isArray(amb.equipment) && amb.equipment.length > 0 && (
                        <p className="text-xs text-emerald-700 font-bold">
                          Equipment: {amb.equipment.join(', ')}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!available || rejectedThisReq || busyId === amb.id}
                      onClick={() => handleAssignAmbulance(assigningRequest.id, amb.id)}
                      className="px-5 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-xl font-black text-xs shadow hover:scale-105 transition disabled:opacity-40 disabled:scale-100 whitespace-nowrap"
                    >
                      {busyId === amb.id ? 'Assigning...' : 'Assign Ambulance'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showReviews && (
        <HospitalReviewsModal hospital={myHospital} onClose={() => setShowReviews(false)} />
      )}
    </div>
  );
}
