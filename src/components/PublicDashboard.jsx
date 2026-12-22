import React, { useMemo, useState } from 'react';
import {
  Heart,
  Sparkles,
  Zap,
  Bed,
  Wind,
  Activity,
  MapPin,
  Phone,
  Building2,
  IndianRupee,
  Star,
  Droplet,
  AlertCircle,
  Search,
  RotateCcw,
  CheckCircle,
  XCircle,
  Navigation,
  MessageSquare,
  SlidersHorizontal,
  Crosshair,
  PackageCheck,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  CANCELLABLE_STATUSES,
  FACILITY_OPTIONS,
  REQUEST_STATUS,
  WORKFLOW_STEPS,
  formatTimestamp,
  getStatusBadgeClass,
  getStepIndex,
} from '../constants/workflow';
import { filterAndRankHospitals } from '../utils/hospitalRanking';
import { getCurrentBrowserPosition, formatDistance } from '../utils/geo';
import { cancelEmergencyRequest } from '../services/firestoreService';
import NotificationBell from './NotificationBell';
import RouteMap from './RouteMap';
import { HospitalReviewsModal, SubmitRatingModal } from './RatingModal';

export default function PublicDashboard({
  userProfile,
  hospitals = [],
  requests = [],
  notifications = [],
  filters = {},
  setFilters,
  onLogout,
  onOpenEmergency,
}) {
  const [activeTab, setActiveTab] = useState('hospitals'); // 'hospitals' | 'requests'
  const [showFacilities, setShowFacilities] = useState(false);
  const [userCoords, setUserCoords] = useState(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [reviewHospital, setReviewHospital] = useState(null);
  const [ratingRequest, setRatingRequest] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');

  const activeRequestsCount = requests.filter(
    (r) =>
      r.status !== REQUEST_STATUS.COMPLETED &&
      r.status !== REQUEST_STATUS.REJECTED &&
      r.status !== REQUEST_STATUS.CANCELLED
  ).length;

  const filteredHospitals = useMemo(
    () => filterAndRankHospitals(hospitals, filters, userCoords),
    [hospitals, filters, userCoords]
  );

  const activeEquipmentCount = [
    filters.icuBeds,
    filters.ventilators,
    filters.oxygenCylinders,
    filters.generalBeds,
    filters.oxygen,
  ].filter(Boolean).length;

  const toggleFacility = (fac) => {
    const current = Array.isArray(filters.facilities) ? filters.facilities : [];
    const next = current.includes(fac)
      ? current.filter((item) => item !== fac)
      : [...current, fac];
    setFilters({ ...filters, facilities: next });
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      icuBeds: false,
      ventilators: false,
      oxygenCylinders: false,
      generalBeds: false,
      oxygen: false,
      bloodGroup: '',
      facilities: [],
      budget: 'all',
      minBudget: '',
      maxBudget: '',
      sortBy: 'smart',
    });
  };

  const handleLocateMe = async () => {
    setLocatingUser(true);
    try {
      const pos = await getCurrentBrowserPosition();
      setUserCoords({ lat: pos.lat, lng: pos.lng });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setLocatingUser(false);
    }
  };

  const handleCancelRequest = async (req) => {
    const confirmCancel = window.confirm(
      `Cancel emergency request for ${req.patientName}?`
    );
    if (!confirmCancel) return;
    setBusyId(req.id);
    setActionError('');
    try {
      await cancelEmergencyRequest(req.id, userProfile.uid, 'Cancelled by user');
    } catch (err) {
      setActionError(err.message || 'Failed to cancel request.');
    } finally {
      setBusyId('');
    }
  };

  const handleSelectAnotherHospital = (req) => {
    onOpenEmergency({
      initialHospitalId: '',
      excludeHospitalIds: req.hospitalId ? [req.hospitalId] : [],
      initialFormValues: {
        patientName: req.patientName,
        patientPhone: req.patientPhone,
        age: req.age || '',
        bloodGroup: req.bloodGroup || '',
        emergencyType: req.emergencyType || '',
        requiredEquipment: req.requiredEquipment || [],
        address: req.address || '',
        description: req.description || '',
        patientLocation: req.patientLocation || null,
      },
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50">
      {/* NAVBAR */}
      <nav className="bg-white/80 backdrop-blur-xl shadow-2xl sticky top-0 z-40 border-b-2 border-purple-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5">
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <div className="flex items-center gap-3 sm:gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-red-500 via-pink-500 to-rose-500 rounded-2xl flex items-center justify-center shadow-xl transform hover:rotate-6 transition-transform">
                <Heart className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-black bg-gradient-to-r from-red-600 via-pink-600 to-purple-600 bg-clip-text text-transparent">
                  LifeLine360
                </h1>
                <p className="text-xs text-gray-500 font-bold flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Welcome, {userProfile?.fullName || 'User'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <NotificationBell notifications={notifications} />
              <button
                onClick={onLogout}
                className="px-6 sm:px-8 py-3 bg-gradient-to-r from-red-500 to-pink-600 text-white rounded-xl font-black hover:shadow-2xl hover:shadow-pink-500/50 hover:scale-105 transition-all text-sm sm:text-base"
              >
                Logout
              </button>
            </div>
          </div>

          {/* Dashboard Sub-Tabs */}
          <div className="flex gap-3 mt-4">
            <button
              type="button"
              onClick={() => setActiveTab('hospitals')}
              className={`px-5 py-2.5 rounded-xl font-black text-sm transition flex items-center gap-2 ${
                activeTab === 'hospitals'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg'
                  : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Find Hospitals ({filteredHospitals.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`px-5 py-2.5 rounded-xl font-black text-sm transition flex items-center gap-2 ${
                activeTab === 'requests'
                  ? 'bg-gradient-to-r from-red-500 to-pink-600 text-white shadow-lg'
                  : 'bg-red-50 text-red-700 hover:bg-red-100'
              }`}
            >
              <Navigation className="w-4 h-4" />
              My Emergency Requests ({requests.length})
              {activeRequestsCount > 0 && (
                <span className="px-2 py-0.5 bg-white text-red-600 rounded-full text-xs font-black">
                  {activeRequestsCount} live
                </span>
              )}
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {actionError && (
          <div className="mb-6 p-4 bg-red-50 border-2 border-red-300 rounded-2xl text-red-700 text-sm font-black flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              {actionError}
            </span>
            <button type="button" onClick={() => setActionError('')} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'hospitals' ? (
          <>
            <div className="mb-10 text-center">
              <h2 className="text-4xl sm:text-5xl font-black text-gray-900 mb-3 leading-tight">
                Find Your Perfect Hospital 🏥
              </h2>
              <p className="text-gray-600 text-base sm:text-xl font-semibold">
                Real-time availability • Smart AND filtering • Verified ratings
              </p>
            </div>

            {/* SMART FILTERS PANEL */}
            <div className="bg-white/85 backdrop-blur-xl rounded-3xl shadow-2xl p-6 sm:p-8 mb-10 border-2 border-purple-200 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h3 className="text-2xl font-black text-gray-900 flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-xl flex items-center justify-center">
                    <Zap className="w-6 h-6 text-white" />
                  </div>
                  Smart Filters
                  {activeEquipmentCount > 0 && (
                    <span className="text-xs bg-purple-100 text-purple-700 px-3 py-1 rounded-full font-black">
                      AND Mode • {activeEquipmentCount} active
                    </span>
                  )}
                </h3>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleLocateMe}
                    disabled={locatingUser}
                    className="px-4 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 rounded-xl text-xs font-black flex items-center gap-1.5 transition"
                  >
                    <Crosshair className="w-4 h-4" />
                    {locatingUser ? 'Locating...' : userCoords ? 'GPS Active' : 'Use My Location'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFacilities((p) => !p)}
                    className="px-4 py-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-700 rounded-xl text-xs font-black flex items-center gap-1.5 transition"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    Facilities ({(filters.facilities || []).length})
                  </button>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-black flex items-center gap-1.5 transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset
                  </button>
                </div>
              </div>

              {/* Equipment Toggles (Strict AND logic) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, ventilators: !filters.ventilators })}
                  className={`p-4 rounded-2xl border-2 transition-all transform hover:scale-105 ${
                    filters.ventilators
                      ? 'border-blue-500 bg-gradient-to-br from-blue-100 to-cyan-100 shadow-lg shadow-blue-500/20'
                      : 'border-gray-200 bg-white hover:border-blue-300'
                  }`}
                >
                  <Wind className={`w-7 h-7 mx-auto mb-1.5 ${filters.ventilators ? 'text-blue-600' : 'text-gray-400'}`} />
                  <p className="font-black text-xs">Ventilators</p>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, oxygenCylinders: !filters.oxygenCylinders })}
                  className={`p-4 rounded-2xl border-2 transition-all transform hover:scale-105 ${
                    filters.oxygenCylinders
                      ? 'border-emerald-500 bg-gradient-to-br from-emerald-100 to-teal-100 shadow-lg shadow-emerald-500/20'
                      : 'border-gray-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <PackageCheck className={`w-7 h-7 mx-auto mb-1.5 ${filters.oxygenCylinders ? 'text-emerald-600' : 'text-gray-400'}`} />
                  <p className="font-black text-xs">Oxygen Cylinders</p>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, icuBeds: !filters.icuBeds })}
                  className={`p-4 rounded-2xl border-2 transition-all transform hover:scale-105 ${
                    filters.icuBeds
                      ? 'border-red-500 bg-gradient-to-br from-red-100 to-pink-100 shadow-lg shadow-red-500/20'
                      : 'border-gray-200 bg-white hover:border-red-300'
                  }`}
                >
                  <Bed className={`w-7 h-7 mx-auto mb-1.5 ${filters.icuBeds ? 'text-red-600' : 'text-gray-400'}`} />
                  <p className="font-black text-xs">ICU Beds</p>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, generalBeds: !filters.generalBeds })}
                  className={`p-4 rounded-2xl border-2 transition-all transform hover:scale-105 ${
                    filters.generalBeds
                      ? 'border-purple-500 bg-gradient-to-br from-purple-100 to-pink-100 shadow-lg shadow-purple-500/20'
                      : 'border-gray-200 bg-white hover:border-purple-300'
                  }`}
                >
                  <Bed className={`w-7 h-7 mx-auto mb-1.5 ${filters.generalBeds ? 'text-purple-600' : 'text-gray-400'}`} />
                  <p className="font-black text-xs">General Beds</p>
                </button>

                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, oxygen: !filters.oxygen })}
                  className={`p-4 rounded-2xl border-2 transition-all transform hover:scale-105 ${
                    filters.oxygen
                      ? 'border-green-500 bg-gradient-to-br from-green-100 to-emerald-100 shadow-lg shadow-green-500/20'
                      : 'border-gray-200 bg-white hover:border-green-300'
                  }`}
                >
                  <Activity className={`w-7 h-7 mx-auto mb-1.5 ${filters.oxygen ? 'text-green-600' : 'text-gray-400'}`} />
                  <p className="font-black text-xs">Oxygen 50%+</p>
                </button>
              </div>

              {/* Search, Blood Group, Min/Max Budget, Sort */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="relative lg:col-span-2">
                  <Search className="w-4 h-4 text-gray-400 absolute left-4 top-3.5" />
                  <input
                    type="text"
                    value={filters.search || ''}
                    onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                    placeholder="Search hospital name or area..."
                    className="w-full pl-10 pr-4 py-3 border-2 border-gray-200 bg-white rounded-2xl focus:ring-2 focus:ring-purple-500 font-bold text-sm"
                  />
                </div>

                <select
                  value={filters.bloodGroup || ''}
                  onChange={(e) => setFilters({ ...filters, bloodGroup: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 bg-white rounded-2xl focus:ring-2 focus:ring-purple-500 font-black text-sm"
                >
                  <option value="">🩸 All Blood Groups</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>

                <input
                  type="number"
                  min="0"
                  value={filters.minBudget ?? ''}
                  onChange={(e) => setFilters({ ...filters, minBudget: e.target.value })}
                  placeholder="Min Budget (₹)"
                  className="w-full px-4 py-3 border-2 border-green-200 bg-green-50/60 rounded-2xl focus:ring-2 focus:ring-green-500 font-black text-sm"
                />

                <input
                  type="number"
                  min="0"
                  value={filters.maxBudget ?? ''}
                  onChange={(e) => setFilters({ ...filters, maxBudget: e.target.value })}
                  placeholder="Max Budget (₹)"
                  className="w-full px-4 py-3 border-2 border-green-200 bg-green-50/60 rounded-2xl focus:ring-2 focus:ring-green-500 font-black text-sm"
                />

                <select
                  value={filters.sortBy || 'smart'}
                  onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-purple-200 bg-purple-50/60 rounded-2xl focus:ring-2 focus:ring-purple-500 font-black text-sm"
                >
                  <option value="smart">⭐ Smart Rank</option>
                  <option value="rating">🏆 Highest Rated</option>
                  <option value="resources">📊 Most Resources</option>
                  <option value="cost">💰 Lowest Cost</option>
                  <option value="distance">📍 Nearest</option>
                </select>
              </div>

              {/* Additional Facilities Filter */}
              {showFacilities && (
                <div className="pt-3 border-t border-purple-100">
                  <p className="text-xs font-black text-gray-600 mb-2">
                    Additional Medical Facilities (AND logic)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {FACILITY_OPTIONS.map((fac) => {
                      const active = (filters.facilities || []).includes(fac);
                      return (
                        <button
                          key={fac}
                          type="button"
                          onClick={() => toggleFacility(fac)}
                          className={`px-3.5 py-2 rounded-full text-xs font-black border-2 transition ${
                            active
                              ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white border-purple-600'
                              : 'bg-white text-gray-700 border-gray-200 hover:border-purple-300'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {fac}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="text-xs font-bold text-gray-500">
                Showing <span className="text-purple-700 font-black">{filteredHospitals.length}</span> of{' '}
                {hospitals.length} hospitals matching all selected requirements.
              </p>
            </div>

            {/* HOSPITAL CARDS */}
            {filteredHospitals.length === 0 ? (
              <div className="bg-white rounded-3xl shadow-xl p-14 text-center border-2 border-purple-100 mb-24">
                <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-2xl font-black text-gray-800">No Matching Hospitals Found</h3>
                <p className="text-sm font-semibold text-gray-500 mt-2 mb-6">
                  Try relaxing one of your equipment filters or increasing your maximum budget.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-6 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-2xl font-black hover:scale-105 transition"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mb-24">
                {filteredHospitals.map((hospital, index) => (
                  <div
                    key={hospital.id}
                    className="group bg-white rounded-3xl shadow-xl hover:shadow-2xl transition-all p-7 border-2 border-transparent hover:border-purple-400 transform hover:scale-[1.02] duration-300 flex flex-col"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          <span className="px-3 py-1 rounded-full text-xs font-black bg-purple-100 text-purple-700">
                            #{index + 1}
                          </span>
                          <span
                            className={`px-3.5 py-1 rounded-full text-xs font-black shadow ${
                              hospital.category === 'Government'
                                ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white'
                                : hospital.category === 'Private'
                                ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white'
                                : 'bg-gradient-to-r from-pink-500 to-rose-500 text-white'
                            }`}
                          >
                            {hospital.category || 'General'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setReviewHospital(hospital)}
                            className="flex items-center gap-1 bg-gradient-to-r from-yellow-400 to-orange-400 px-3 py-1 rounded-full shadow hover:scale-105 transition"
                            title="View patient reviews"
                          >
                            <Star className="w-3.5 h-3.5 text-white fill-white" />
                            <span className="text-xs font-black text-white">
                              {hospital._reviewCount > 0
                                ? `${hospital._avgRating.toFixed(1)} (${hospital._reviewCount})`
                                : 'New'}
                            </span>
                          </button>
                        </div>

                        <h3 className="text-2xl font-black text-gray-900 mb-1">{hospital.name}</h3>
                        <p className="text-gray-600 flex items-center gap-2 text-sm font-semibold">
                          <MapPin className="w-4 h-4 text-red-500 flex-shrink-0" />
                          {hospital.location}
                          {hospital._distanceKm !== null && ` • ${formatDistance(hospital._distanceKm)}`}
                        </p>
                      </div>
                      <Building2 className="w-10 h-10 text-purple-500 group-hover:text-pink-500 transition-colors flex-shrink-0" />
                    </div>

                    {/* Cost Card */}
                    <div className="bg-gradient-to-br from-green-100 via-emerald-100 to-teal-100 rounded-2xl p-4 mb-4 border-2 border-green-300 shadow">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-black text-gray-700">Estimated Treatment Cost</span>
                        <IndianRupee className="w-5 h-5 text-green-600" />
                      </div>
                      <div className="flex items-center justify-between">
                        <p className="text-3xl font-black text-green-600">
                          ₹{Number(hospital.avgCost).toLocaleString('en-IN')}
                        </p>
                        <span className="text-[11px] font-black text-purple-700 bg-white/80 px-2.5 py-1 rounded-full">
                          Score: {hospital._combinedScore}
                        </span>
                      </div>
                    </div>

                    {/* Resources Grid */}
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <div
                        className={`p-3 rounded-2xl border-2 ${
                          hospital.icuBeds === 0
                            ? 'bg-red-50 border-red-200'
                            : hospital.icuBeds < 5
                            ? 'bg-orange-50 border-orange-200'
                            : 'bg-green-50 border-green-200'
                        }`}
                      >
                        <p className="text-[11px] font-black text-gray-600 flex items-center gap-1">
                          <Bed className="w-3.5 h-3.5" /> ICU Beds
                        </p>
                        <p className="text-2xl font-black text-gray-900">{hospital.icuBeds}</p>
                      </div>

                      <div
                        className={`p-3 rounded-2xl border-2 ${
                          hospital.ventilators === 0
                            ? 'bg-red-50 border-red-200'
                            : hospital.ventilators < 3
                            ? 'bg-orange-50 border-orange-200'
                            : 'bg-blue-50 border-blue-200'
                        }`}
                      >
                        <p className="text-[11px] font-black text-gray-600 flex items-center gap-1">
                          <Wind className="w-3.5 h-3.5" /> Ventilators
                        </p>
                        <p className="text-2xl font-black text-gray-900">{hospital.ventilators}</p>
                      </div>

                      <div
                        className={`p-3 rounded-2xl border-2 ${
                          hospital.oxygenCylinders === 0
                            ? 'bg-red-50 border-red-200'
                            : 'bg-emerald-50 border-emerald-200'
                        }`}
                      >
                        <p className="text-[11px] font-black text-gray-600 flex items-center gap-1">
                          <PackageCheck className="w-3.5 h-3.5" /> O₂ Cylinders
                        </p>
                        <p className="text-2xl font-black text-gray-900">{hospital.oxygenCylinders}</p>
                      </div>

                      <div
                        className={`p-3 rounded-2xl border-2 ${
                          hospital.generalBeds === 0
                            ? 'bg-red-50 border-red-200'
                            : 'bg-purple-50 border-purple-200'
                        }`}
                      >
                        <p className="text-[11px] font-black text-gray-600 flex items-center gap-1">
                          <Bed className="w-3.5 h-3.5" /> General Beds
                        </p>
                        <p className="text-2xl font-black text-gray-900">{hospital.generalBeds}</p>
                      </div>
                    </div>

                    {/* Oxygen Bar */}
                    <div className="mb-4">
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-black text-gray-700 flex items-center gap-1.5">
                          <Activity className="w-4 h-4 text-blue-600" />
                          Oxygen Level
                        </span>
                        <span
                          className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                            hospital.oxygen < 30
                              ? 'bg-red-100 text-red-700'
                              : hospital.oxygen < 60
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-green-100 text-green-700'
                          }`}
                        >
                          {hospital.oxygen}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-3">
                        <div
                          className={`h-3 rounded-full transition-all ${
                            hospital.oxygen < 30
                              ? 'bg-gradient-to-r from-red-500 to-pink-500'
                              : hospital.oxygen < 60
                              ? 'bg-gradient-to-r from-orange-500 to-yellow-500'
                              : 'bg-gradient-to-r from-green-500 to-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, hospital.oxygen))}%` }}
                        />
                      </div>
                    </div>

                    {/* Blood Groups */}
                    <div className="mb-4">
                      <p className="text-xs font-black text-gray-700 mb-2 flex items-center gap-1.5">
                        <Droplet className="w-4 h-4 text-red-600" />
                        Available Blood
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {hospital.bloodGroups.length > 0 ? (
                          hospital.bloodGroups.map((bg) => (
                            <span
                              key={bg}
                              className="px-3 py-1 bg-gradient-to-r from-red-500 to-pink-500 text-white rounded-full text-[11px] font-black shadow"
                            >
                              {bg}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs font-bold text-gray-400">Not listed</span>
                        )}
                      </div>
                    </div>

                    {/* Facilities tags */}
                    {hospital.facilities?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {hospital.facilities.slice(0, 4).map((fac) => (
                          <span
                            key={fac}
                            className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[10px] font-black"
                          >
                            {fac}
                          </span>
                        ))}
                        {hospital.facilities.length > 4 && (
                          <span className="px-2.5 py-0.5 bg-gray-100 text-gray-600 rounded-full text-[10px] font-black">
                            +{hospital.facilities.length - 4} more
                          </span>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="mt-auto space-y-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEmergency({
                            initialHospitalId: hospital.id,
                            initialFormValues: {
                              requiredEquipment: [
                                ...(filters.ventilators ? ['ventilators'] : []),
                                ...(filters.oxygenCylinders ? ['oxygenCylinders'] : []),
                                ...(filters.icuBeds ? ['icuBeds'] : []),
                                ...(filters.generalBeds ? ['generalBeds'] : []),
                              ],
                              bloodGroup: filters.bloodGroup || '',
                              patientLocation: userCoords || null,
                            },
                          })
                        }
                        className="w-full bg-gradient-to-r from-red-500 via-pink-600 to-purple-600 text-white py-3.5 rounded-2xl font-black hover:shadow-xl transition flex items-center justify-center gap-2 text-sm"
                      >
                        <AlertCircle className="w-4 h-4" />
                        Select & Request Emergency
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={`tel:${hospital.phone}`}
                          className="py-2.5 px-3 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          {hospital.phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => setReviewHospital(hospital)}
                          className="py-2.5 px-3 bg-yellow-50 hover:bg-yellow-100 text-yellow-800 border border-yellow-200 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Reviews ({hospital._reviewCount})
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          /* MY EMERGENCY REQUESTS LIVE TRACKING TAB */
          <div className="space-y-6 mb-24">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-black text-gray-900">My Emergency Requests</h2>
                <p className="text-sm font-semibold text-gray-600">
                  Live synchronized updates — no page refresh required
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenEmergency({})}
                className="px-6 py-3 bg-gradient-to-r from-red-500 to-pink-600 text-white rounded-2xl font-black shadow-lg hover:scale-105 transition flex items-center gap-2"
              >
                <AlertCircle className="w-5 h-5" />
                New Emergency Request
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="bg-white rounded-3xl shadow-xl p-14 text-center border-2 border-purple-100">
                <CheckCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-xl font-black text-gray-600">No emergency requests yet</p>
                <p className="text-sm font-semibold text-gray-400 mt-1">
                  Select a hospital from the Hospitals tab or click SOS Emergency to send a request.
                </p>
              </div>
            ) : (
              requests.map((req) => {
                const stepIdx = getStepIndex(req.status);
                const isRejectedOrCancelled =
                  req.status === REQUEST_STATUS.REJECTED ||
                  req.status === REQUEST_STATUS.CANCELLED;
                const canCancel = CANCELLABLE_STATUSES.includes(req.status);
                const showLiveMap =
                  req.ambulanceLocation ||
                  req.status === REQUEST_STATUS.AMBULANCE_ACCEPTED ||
                  req.status === REQUEST_STATUS.ON_THE_WAY ||
                  req.status === REQUEST_STATUS.ARRIVED ||
                  req.status === REQUEST_STATUS.PICKED_UP;

                return (
                  <div
                    key={req.id}
                    className="bg-white rounded-3xl shadow-xl p-6 sm:p-8 border-2 border-purple-200 space-y-6"
                  >
                    {/* Header */}
                    <div className="flex flex-wrap justify-between items-start gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span
                            className={`px-4 py-1.5 rounded-full text-xs font-black shadow ${getStatusBadgeClass(
                              req.status
                            )}`}
                          >
                            {req.status}
                          </span>
                          <span className="text-xs font-mono text-gray-400 font-bold">
                            #{req.id.slice(0, 10)}
                          </span>
                        </div>
                        <h3 className="text-2xl font-black text-gray-900">
                          {req.patientName} — {req.emergencyType}
                        </h3>
                        <p className="text-sm font-semibold text-gray-600 mt-1">
                          Hospital: <span className="font-black text-purple-700">{req.hospitalName}</span>
                          {' • '}Submitted {formatTimestamp(req.createdAt || req.timestamp)}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {canCancel && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleCancelRequest(req)}
                            className="px-4 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 rounded-xl text-xs font-black flex items-center gap-1.5 transition"
                          >
                            <XCircle className="w-4 h-4" />
                            Cancel Request
                          </button>
                        )}
                        {req.status === REQUEST_STATUS.REJECTED && (
                          <button
                            type="button"
                            onClick={() => handleSelectAnotherHospital(req)}
                            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow hover:scale-105 transition"
                          >
                            <Building2 className="w-4 h-4" />
                            Select Another Hospital
                          </button>
                        )}
                        {req.status === REQUEST_STATUS.COMPLETED && !req.ratingSubmitted && req.hospitalId && (
                          <button
                            type="button"
                            onClick={() => setRatingRequest(req)}
                            className="px-4 py-2 bg-gradient-to-r from-yellow-500 to-orange-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow hover:scale-105 transition"
                          >
                            <Star className="w-4 h-4 fill-white" />
                            Rate & Review Hospital
                          </button>
                        )}
                        {req.ratingSubmitted && (
                          <span className="px-4 py-2 bg-yellow-50 text-yellow-700 border border-yellow-300 rounded-xl text-xs font-black flex items-center gap-1">
                            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                            Rated {req.userRating ? `${req.userRating}/5` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Progress Stepper */}
                    {!isRejectedOrCancelled ? (
                      <div className="overflow-x-auto pb-2">
                        <div className="flex items-center min-w-[760px] gap-1">
                          {WORKFLOW_STEPS.map((step, idx) => {
                            const done = stepIdx >= idx;
                            const current = stepIdx === idx;
                            return (
                              <div key={step} className="flex-1 flex flex-col items-center text-center">
                                <div className="w-full flex items-center">
                                  <div
                                    className={`h-1.5 flex-1 ${
                                      idx === 0
                                        ? 'bg-transparent'
                                        : done
                                        ? 'bg-green-500'
                                        : 'bg-gray-200'
                                    }`}
                                  />
                                  <div
                                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black border-2 transition ${
                                      current
                                        ? 'bg-purple-600 border-purple-600 text-white scale-110 shadow-lg'
                                        : done
                                        ? 'bg-green-500 border-green-500 text-white'
                                        : 'bg-white border-gray-300 text-gray-400'
                                    }`}
                                  >
                                    {done && !current ? '✓' : idx + 1}
                                  </div>
                                  <div
                                    className={`h-1.5 flex-1 ${
                                      idx === WORKFLOW_STEPS.length - 1
                                        ? 'bg-transparent'
                                        : stepIdx > idx
                                        ? 'bg-green-500'
                                        : 'bg-gray-200'
                                    }`}
                                  />
                                </div>
                                <span
                                  className={`text-[10px] font-bold mt-1.5 leading-tight px-0.5 ${
                                    current ? 'text-purple-700 font-black' : done ? 'text-green-700' : 'text-gray-400'
                                  }`}
                                >
                                  {step}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-sm font-bold text-red-700">
                        {req.status === REQUEST_STATUS.REJECTED
                          ? `Rejected by hospital${req.rejectionReason ? `: ${req.rejectionReason}` : ''}. Click "Select Another Hospital" above to re-send your request.`
                          : `Request cancelled${req.cancellationReason ? `: ${req.cancellationReason}` : ''}.`}
                      </div>
                    )}

                    {/* Request Summary Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                      <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                        <p className="text-xs font-black text-gray-500 mb-1">Pickup Address</p>
                        <p className="font-bold text-gray-900">{req.address || '—'}</p>
                        {req.requiredEquipment?.length > 0 && (
                          <p className="text-xs font-bold text-purple-700 mt-1">
                            Needs: {req.requiredEquipment.join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
                        <p className="text-xs font-black text-blue-600 mb-1">Hospital Contact</p>
                        <p className="font-black text-gray-900">{req.hospitalName}</p>
                        {req.hospitalPhone && (
                          <a href={`tel:${req.hospitalPhone}`} className="text-xs font-bold text-blue-700 underline">
                            {req.hospitalPhone}
                          </a>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-green-50 border border-green-200">
                        <p className="text-xs font-black text-green-600 mb-1">Assigned Ambulance</p>
                        {req.ambulanceVehicleNo ? (
                          <>
                            <p className="font-black text-gray-900">
                              {req.ambulanceVehicleNo} ({req.driverName || 'Driver'})
                            </p>
                            {req.driverPhone && (
                              <a href={`tel:${req.driverPhone}`} className="text-xs font-bold text-green-700 underline">
                                Call Driver: {req.driverPhone}
                              </a>
                            )}
                          </>
                        ) : (
                          <p className="font-bold text-gray-500">Not assigned yet</p>
                        )}
                      </div>
                    </div>

                    {/* Live Ambulance Tracking Map */}
                    {showLiveMap && (
                      <RouteMap
                        ambulanceCoords={req.ambulanceLocation}
                        patientCoords={req.patientLocation}
                        hospitalCoords={req.hospitalLocation}
                        routeTarget={req.status === REQUEST_STATUS.PICKED_UP ? 'hospital' : 'patient'}
                        height="290px"
                        showDirections={false}
                      />
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Floating SOS Button */}
        <button
          onClick={() => onOpenEmergency({})}
          className="fixed bottom-8 right-8 bg-gradient-to-r from-red-600 via-pink-600 to-rose-600 text-white px-7 sm:px-9 py-4 sm:py-5 rounded-full shadow-2xl hover:shadow-red-500/50 transition-all transform hover:scale-110 flex items-center gap-3 font-black text-base sm:text-xl z-30 animate-bounce border-4 border-white"
        >
          <AlertCircle className="w-7 h-7" />
          🚨 SOS Emergency
        </button>
      </div>

      {/* Reviews Modal */}
      {reviewHospital && (
        <HospitalReviewsModal
          hospital={reviewHospital}
          onClose={() => setReviewHospital(null)}
        />
      )}

      {/* Submit Rating Modal */}
      {ratingRequest && (
        <SubmitRatingModal
          request={ratingRequest}
          userProfile={userProfile}
          onClose={() => setRatingRequest(null)}
        />
      )}
    </div>
  );
}
