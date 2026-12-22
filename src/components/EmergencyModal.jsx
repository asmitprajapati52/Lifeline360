import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  X,
  CheckCircle,
  User,
  Building2,
  MapPin,
  Crosshair,
  Search,
  IndianRupee,
  Star,
} from 'lucide-react';
import { saveEmergencyRequest } from '../services/emergencyService';
import {
  BLOOD_GROUPS,
  EMERGENCY_TYPES,
  EQUIPMENT_OPTIONS,
} from '../constants/workflow';
import { geocodeAddress, getCurrentBrowserPosition, isValidCoords } from '../utils/geo';
import { getHospitalRating, getHospitalReviewCount } from '../utils/hospitalRanking';
import RouteMap from './RouteMap';

export default function EmergencyModal({
  hospitals = [],
  userProfile,
  initialHospitalId = '',
  initialFormValues = null,
  excludeHospitalIds = [],
  onClose,
}) {
  const [formData, setFormData] = useState({
    patientName: initialFormValues?.patientName || userProfile?.fullName || '',
    patientPhone: initialFormValues?.patientPhone || userProfile?.phone || '',
    age: initialFormValues?.age || '',
    bloodGroup: initialFormValues?.bloodGroup || '',
    emergencyType: initialFormValues?.emergencyType || '',
    requiredEquipment: initialFormValues?.requiredEquipment || [],
    hospitalId: initialHospitalId || '',
    address: initialFormValues?.address || '',
    description: initialFormValues?.description || '',
    lat: initialFormValues?.patientLocation?.lat ?? '',
    lng: initialFormValues?.patientLocation?.lng ?? '',
  });

  const [showMapPicker, setShowMapPicker] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState(null);

  const selectableHospitals = hospitals.filter(
    (h) => !excludeHospitalIds.includes(h.id)
  );

  // Keep selected hospital synced if opened from a specific hospital card
  useEffect(() => {
    if (initialHospitalId && !excludeHospitalIds.includes(initialHospitalId)) {
      setFormData((prev) => ({ ...prev, hospitalId: initialHospitalId }));
    }
  }, [initialHospitalId, excludeHospitalIds]);

  const toggleEquipment = (key) => {
    setFormData((prev) => {
      const exists = prev.requiredEquipment.includes(key);
      return {
        ...prev,
        requiredEquipment: exists
          ? prev.requiredEquipment.filter((item) => item !== key)
          : [...prev.requiredEquipment, key],
      };
    });
  };

  const handleUseGPS = async () => {
    setLocating(true);
    setLocationMessage('');
    setError('');
    try {
      const pos = await getCurrentBrowserPosition();
      setFormData((prev) => ({
        ...prev,
        lat: pos.lat,
        lng: pos.lng,
      }));
      setLocationMessage(`GPS captured (±${pos.accuracy} m).`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLocating(false);
    }
  };

  const handleGeocode = async () => {
    if (!formData.address.trim()) {
      setError('Enter an address or landmark first to look up GPS coordinates.');
      return;
    }
    setGeocoding(true);
    setLocationMessage('');
    setError('');
    try {
      const result = await geocodeAddress(formData.address);
      setFormData((prev) => ({
        ...prev,
        lat: result.lat,
        lng: result.lng,
      }));
      setLocationMessage(`Located: ${result.displayName.slice(0, 70)}...`);
    } catch (err) {
      setError(err.message);
    } finally {
      setGeocoding(false);
    }
  };

  const handleMapPick = (coords) => {
    setFormData((prev) => ({
      ...prev,
      lat: coords.lat,
      lng: coords.lng,
    }));
    setLocationMessage(`Pinned location: ${coords.lat}, ${coords.lng}`);
  };

  const selectedHospital = selectableHospitals.find((h) => h.id === formData.hospitalId);
  const currentCoords =
    formData.lat !== '' && formData.lng !== ''
      ? { lat: Number(formData.lat), lng: Number(formData.lng) }
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.patientName.trim()) return setError('Patient name is required.');
    if (!formData.patientPhone.trim()) return setError('Patient contact number is required.');
    if (!formData.emergencyType.trim()) return setError('Please select or describe the emergency type.');
    if (!formData.hospitalId) return setError('Please select a hospital to receive this request.');
    if (!formData.address.trim()) return setError('Please enter the patient address or landmark.');
    if (!isValidCoords(currentCoords)) {
      return setError('Please provide valid GPS coordinates (use GPS button, address lookup, or map pin).');
    }

    setSubmitting(true);
    try {
      const created = await saveEmergencyRequest({
        userId: userProfile.uid,
        userEmail: userProfile.email,
        patientName: formData.patientName,
        patientPhone: formData.patientPhone,
        age: formData.age,
        bloodGroup: formData.bloodGroup,
        emergencyType: formData.emergencyType,
        requiredEquipment: formData.requiredEquipment,
        hospitalId: formData.hospitalId,
        patientLocation: currentCoords,
        address: formData.address,
        description: formData.description,
      });
      setSubmittedRequest(created);
    } catch (err) {
      console.error('Emergency submit error:', err);
      setError(err.message || 'Failed to submit emergency request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-gradient-to-br from-white to-red-50 rounded-3xl shadow-2xl w-full max-w-2xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto border-4 border-red-500/20">
        {submittedRequest ? (
          <div className="text-center py-8">
            <div className="w-20 h-20 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center mx-auto mb-5 shadow-2xl animate-bounce">
              <CheckCircle className="w-12 h-12 text-white" />
            </div>
            <h2 className="text-3xl font-black text-green-600 mb-2">Request Submitted!</h2>
            <p className="text-base font-bold text-gray-700 mb-6">
              Status: <span className="text-orange-600">{submittedRequest.status}</span>
            </p>

            <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-2xl p-5 mb-6 border-2 border-green-300 text-left space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <User className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-600">Patient</p>
                  <p className="text-base font-black text-gray-900">
                    {submittedRequest.patientName} • {submittedRequest.patientPhone}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 bg-blue-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-600">Selected Hospital</p>
                  <p className="text-base font-black text-gray-900">{submittedRequest.hospitalName}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-600">Pickup Location</p>
                  <p className="text-sm font-bold text-gray-900">{submittedRequest.address}</p>
                  <p className="text-xs font-semibold text-gray-500">
                    GPS: {submittedRequest.patientLocation?.lat}, {submittedRequest.patientLocation?.lng}
                  </p>
                </div>
              </div>
              <p className="text-xs font-bold text-gray-600 bg-white/80 rounded-xl p-3 border border-green-200">
                Request ID: <span className="font-mono text-gray-900">{submittedRequest.id}</span>
                <br />
                Your request has been sent directly to the hospital dashboard in real time. Track live status updates under &quot;My Emergency Requests&quot;.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white py-4 rounded-2xl font-black text-lg shadow-xl hover:scale-[1.02] transition"
            >
              ✓ Track Request Live
            </button>
          </div>
        ) : (
          <>
            <div className="flex justify-between items-center mb-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-pink-600 rounded-2xl flex items-center justify-center shadow-lg">
                  <AlertCircle className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h2 className="text-2xl sm:text-3xl font-black text-gray-900">SOS Emergency Request</h2>
                  <p className="text-xs text-red-600 font-bold">
                    Sent in real time to your selected hospital
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full p-2 transition"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Hospital Selector */}
              <div>
                <label className="block text-sm font-black text-gray-700 mb-1.5">
                  Select Hospital *
                </label>
                <select
                  value={formData.hospitalId}
                  onChange={(e) => setFormData({ ...formData, hospitalId: e.target.value })}
                  className="w-full px-4 py-3.5 border-2 border-purple-200 bg-white rounded-2xl focus:ring-2 focus:ring-purple-500 font-bold text-gray-900"
                >
                  <option value="">Choose a matching hospital...</option>
                  {selectableHospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.location}) — ₹{Number(h.avgCost || 0).toLocaleString('en-IN')} | ICU:{' '}
                      {h.icuBeds ?? 0} Vent: {h.ventilators ?? 0} O₂ Cyl: {h.oxygenCylinders ?? 0}
                    </option>
                  ))}
                </select>
                {selectedHospital && (
                  <div className="mt-2 px-3 py-2 rounded-xl bg-purple-50 border border-purple-200 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-700">
                    <span className="flex items-center gap-1">
                      <IndianRupee className="w-3.5 h-3.5 text-green-600" />
                      Est. Cost: ₹{Number(selectedHospital.avgCost || 0).toLocaleString('en-IN')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" />
                      {getHospitalReviewCount(selectedHospital) > 0
                        ? `${getHospitalRating(selectedHospital)} (${getHospitalReviewCount(selectedHospital)})`
                        : 'No ratings yet'}
                    </span>
                    <span>
                      ICU: {selectedHospital.icuBeds ?? 0} • Vent: {selectedHospital.ventilators ?? 0} • Gen:{' '}
                      {selectedHospital.generalBeds ?? 0}
                    </span>
                  </div>
                )}
              </div>

              {/* Patient Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">
                    Patient Name *
                  </label>
                  <input
                    type="text"
                    value={formData.patientName}
                    onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold"
                    placeholder="Full name"
                  />
                </div>
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">
                    Contact Number *
                  </label>
                  <input
                    type="tel"
                    value={formData.patientPhone}
                    onChange={(e) => setFormData({ ...formData, patientPhone: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold"
                    placeholder="+91 9876543210"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">Age</label>
                  <input
                    type="number"
                    min="0"
                    max="130"
                    value={formData.age}
                    onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold"
                    placeholder="Age"
                  />
                </div>
                <div>
                  <label className="block text-sm font-black text-gray-700 mb-1.5">
                    Blood Group
                  </label>
                  <select
                    value={formData.bloodGroup}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold bg-white"
                  >
                    <option value="">Select</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-black text-gray-700 mb-1.5">
                    Emergency Type *
                  </label>
                  <select
                    value={formData.emergencyType}
                    onChange={(e) => setFormData({ ...formData, emergencyType: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold bg-white"
                  >
                    <option value="">Select</option>
                    {EMERGENCY_TYPES.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Required Medical Equipment */}
              <div>
                <label className="block text-sm font-black text-gray-700 mb-2">
                  Required Medical Equipment
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EQUIPMENT_OPTIONS.map((eq) => {
                    const checked = formData.requiredEquipment.includes(eq.key);
                    return (
                      <button
                        key={eq.key}
                        type="button"
                        onClick={() => toggleEquipment(eq.key)}
                        className={`px-3 py-2.5 rounded-xl border-2 text-xs font-black transition ${
                          checked
                            ? 'bg-red-100 border-red-500 text-red-700 shadow-md'
                            : 'bg-white border-gray-200 text-gray-600 hover:border-red-300'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {eq.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Address + Geocoding */}
              <div>
                <label className="block text-sm font-black text-gray-700 mb-1.5">
                  Patient Address / Landmark *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold"
                    placeholder="Street, area, landmark, city"
                  />
                  <button
                    type="button"
                    onClick={handleGeocode}
                    disabled={geocoding}
                    className="px-4 py-3 bg-blue-600 text-white rounded-2xl font-black text-xs hover:bg-blue-700 transition flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Search className="w-4 h-4" />
                    {geocoding ? '...' : 'Locate'}
                  </button>
                </div>
              </div>

              {/* GPS Coordinates */}
              <div className="p-4 rounded-2xl bg-blue-50/80 border-2 border-blue-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-blue-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-red-500" />
                    Patient GPS Location *
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleUseGPS}
                      disabled={locating}
                      className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-xs font-black flex items-center gap-1.5 hover:shadow-lg transition disabled:opacity-60"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                      {locating ? 'Getting GPS...' : 'Use My GPS'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMapPicker((p) => !p)}
                      className="px-3 py-1.5 bg-white border border-blue-300 text-blue-700 rounded-xl text-xs font-black hover:bg-blue-100 transition"
                    >
                      {showMapPicker ? 'Hide Map' : 'Pin on Map'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="any"
                    value={formData.lat}
                    onChange={(e) => setFormData({ ...formData, lat: e.target.value })}
                    placeholder="Latitude (e.g. 27.1767)"
                    className="px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs font-bold"
                  />
                  <input
                    type="number"
                    step="any"
                    value={formData.lng}
                    onChange={(e) => setFormData({ ...formData, lng: e.target.value })}
                    placeholder="Longitude (e.g. 78.0081)"
                    className="px-3 py-2 bg-white border border-blue-200 rounded-xl text-xs font-bold"
                  />
                </div>

                {locationMessage && (
                  <p className="text-xs font-bold text-green-700">{locationMessage}</p>
                )}

                {showMapPicker && (
                  <RouteMap
                    pickerMode
                    pickerCoords={currentCoords}
                    onPickCoords={handleMapPick}
                    height="240px"
                  />
                )}
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-black text-gray-700 mb-1.5">
                  Emergency Description
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 font-semibold resize-none text-sm"
                  placeholder="Symptoms, patient condition, floor/apartment details..."
                />
              </div>

              {error && (
                <div className="p-3 bg-red-100 border-2 border-red-300 rounded-2xl text-red-700 text-xs font-black flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-gradient-to-r from-red-500 via-pink-500 to-rose-500 text-white py-4 rounded-2xl font-black text-lg shadow-2xl hover:shadow-red-500/50 hover:scale-[1.02] transition-all disabled:opacity-60"
              >
                {submitting ? 'Sending Emergency Request...' : '🚨 Submit Emergency Request'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
