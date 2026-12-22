import { db } from './firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  REQUEST_STATUS,
  AMBULANCE_STATUS,
  ALLOWED_TRANSITIONS,
  ACTIVE_STATUSES,
  CANCELLABLE_STATUSES,
  normalizeLegacyStatus,
  isAmbulanceAvailable,
} from '../constants/workflow';
import { isValidCoords, normalizeCoords } from '../utils/geo';

/* =========================================================
   Normalizers (keeps legacy Firestore docs compatible)
========================================================= */
export function normalizeRequest(rawDoc) {
  const data = rawDoc || {};
  const status = normalizeLegacyStatus(data.status);
  return {
    ...data,
    status,
    hospitalId: data.hospitalId || null,
    hospitalName: data.hospitalName || data.hospital || 'Unknown Hospital',
    ambulanceId: data.ambulanceId || null,
    ambulanceVehicleNo: data.ambulanceVehicleNo || (data.ambulance !== 'No ambulance available' ? data.ambulance : null) || null,
    emergencyType: data.emergencyType || data.emergency || 'Emergency',
    requiredEquipment: Array.isArray(data.requiredEquipment) ? data.requiredEquipment : [],
    address: data.address || data.location || '',
    patientLocation: isValidCoords(data.patientLocation) ? normalizeCoords(data.patientLocation) : null,
    ambulanceLocation: isValidCoords(data.ambulanceLocation) ? normalizeCoords(data.ambulanceLocation) : null,
    statusHistory: Array.isArray(data.statusHistory) ? data.statusHistory : [],
    rejectedAmbulanceIds: Array.isArray(data.rejectedAmbulanceIds) ? data.rejectedAmbulanceIds : [],
    ratingSubmitted: Boolean(data.ratingSubmitted),
  };
}

function getSortableTime(item) {
  const val = item?.createdAt || item?.updatedAt || item?.timestamp;
  if (!val) return 0;
  if (typeof val === 'object' && typeof val.toMillis === 'function') return val.toMillis();
  const parsed = Date.parse(val);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/* =========================================================
   User Profile & Role-Based Auth Storage
========================================================= */
export async function getUserProfile(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...snap.data() };
}

export async function createUserProfile({ uid, email, fullName, phone, role, hospitalId = null, ambulanceId = null }) {
  if (!uid || !email || !role) {
    throw new Error('Missing required user profile fields.');
  }
  const allowedRoles = ['public', 'hospital', 'ambulance'];
  if (!allowedRoles.includes(role)) {
    throw new Error('Invalid role selected.');
  }
  if (role === 'hospital' && !hospitalId) {
    throw new Error('Please select a hospital to link with this Hospital Admin account.');
  }
  if (role === 'ambulance' && !ambulanceId) {
    throw new Error('Please select an ambulance to link with this Ambulance Driver account.');
  }

  // Ensure the linked hospital/ambulance actually exists in DB
  if (role === 'hospital') {
    const hSnap = await getDoc(doc(db, 'hospitals', hospitalId));
    if (!hSnap.exists()) throw new Error('Selected hospital does not exist in database.');
  }
  if (role === 'ambulance') {
    const aSnap = await getDoc(doc(db, 'ambulances', ambulanceId));
    if (!aSnap.exists()) throw new Error('Selected ambulance does not exist in database.');
  }

  const profile = {
    uid,
    email: email.trim().toLowerCase(),
    fullName: (fullName || '').trim() || email.split('@')[0],
    phone: (phone || '').trim(),
    role,
    hospitalId: role === 'hospital' ? hospitalId : null,
    ambulanceId: role === 'ambulance' ? ambulanceId : null,
    createdAt: serverTimestamp(),
    createdAtIso: new Date().toISOString(),
  };

  await setDoc(doc(db, 'users', uid), profile);
  return profile;
}

export async function linkUserToRecord(uid, updates) {
  if (!uid) throw new Error('User not authenticated.');
  await updateDoc(doc(db, 'users', uid), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

/* =========================================================
   Notifications
========================================================= */
export async function createNotification({
  recipientUserId = null,
  recipientRole = null,
  hospitalId = null,
  ambulanceId = null,
  requestId = null,
  title,
  message,
  type = 'info',
}) {
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientUserId,
      recipientRole,
      hospitalId,
      ambulanceId,
      requestId,
      title,
      message,
      type,
      read: false,
      createdAt: serverTimestamp(),
      createdAtIso: new Date().toISOString(),
    });
  } catch (err) {
    // Non-fatal: never block core emergency workflow if notification write fails
    console.warn('Notification write warning:', err);
  }
}

export function subscribeNotifications(userProfile, callback, onError) {
  if (!userProfile) {
    callback([]);
    return () => {};
  }

  const notifRef = collection(db, 'notifications');
  let q;
  if (userProfile.role === 'public') {
    q = query(notifRef, where('recipientUserId', '==', userProfile.uid));
  } else if (userProfile.role === 'hospital' && userProfile.hospitalId) {
    q = query(notifRef, where('hospitalId', '==', userProfile.hospitalId));
  } else if (userProfile.role === 'ambulance' && userProfile.ambulanceId) {
    q = query(notifRef, where('recipientRole', '==', 'ambulance'));
  } else {
    callback([]);
    return () => {};
  }

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((n) => {
          if (userProfile.role === 'public') {
            return n.recipientUserId === userProfile.uid;
          }
          if (userProfile.role === 'hospital') {
            return n.recipientRole === 'hospital' && n.hospitalId === userProfile.hospitalId;
          }
          if (userProfile.role === 'ambulance') {
            return (
              n.recipientRole === 'ambulance' &&
              (!n.ambulanceId || n.ambulanceId === userProfile.ambulanceId)
            );
          }
          return false;
        })
        .sort((a, b) => getSortableTime(b) - getSortableTime(a))
        .slice(0, 50);
      callback(items);
    },
    (error) => {
      console.error('Notifications subscription error:', error);
      if (onError) onError(error);
    }
  );
}

export async function markNotificationRead(notificationId) {
  if (!notificationId) return;
  await updateDoc(doc(db, 'notifications', notificationId), { read: true });
}

export async function markAllNotificationsRead(notifications = []) {
  const unread = notifications.filter((n) => !n.read && n.id);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.forEach((n) => {
    batch.update(doc(db, 'notifications', n.id), { read: true });
  });
  await batch.commit();
}

/* =========================================================
   Real-Time Subscriptions (Hospitals, Ambulances, Requests)
========================================================= */
export function subscribeHospitals(callback, onError) {
  return onSnapshot(
    collection(db, 'hospitals'),
    (snapshot) => {
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(data);
    },
    (error) => {
      console.error('Hospitals subscription error:', error);
      if (onError) onError(error);
    }
  );
}

export function subscribeAmbulances(callback, onError) {
  return onSnapshot(
    collection(db, 'ambulances'),
    (snapshot) => {
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(data);
    },
    (error) => {
      console.error('Ambulances subscription error:', error);
      if (onError) onError(error);
    }
  );
}

export function subscribeRequests(userProfile, callback, onError) {
  const reqRef = collection(db, 'emergencies');
  let q = reqRef;

  if (userProfile?.role === 'public' && userProfile.uid) {
    q = query(reqRef, where('userId', '==', userProfile.uid));
  } else if (userProfile?.role === 'hospital' && userProfile.hospitalId) {
    q = query(reqRef, where('hospitalId', '==', userProfile.hospitalId));
  }

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => normalizeRequest({ id: d.id, ...d.data() }))
        .sort((a, b) => getSortableTime(b) - getSortableTime(a));
      callback(list);
    },
    (error) => {
      console.error('Requests subscription error:', error);
      if (onError) onError(error);
    }
  );
}

/* =========================================================
   Legacy One-Shot Getters (preserved for compatibility)
========================================================= */
export const getHospitals = async () => {
  const snapshot = await getDocs(collection(db, 'hospitals'));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const getAmbulances = async () => {
  const snapshot = await getDocs(collection(db, 'ambulances'));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const getRequests = async () => {
  const snapshot = await getDocs(collection(db, 'emergencies'));
  return snapshot.docs.map((d) => normalizeRequest({ id: d.id, ...d.data() }));
};

/* =========================================================
   Hospital Resource Management
========================================================= */
export const updateHospital = async (hospitalId, data) => {
  if (!hospitalId) throw new Error('Invalid hospital ID.');
  const ref = doc(db, 'hospitals', hospitalId);

  const allowedPayload = {
    icuBeds: Math.max(0, Number(data.icuBeds ?? 0)),
    ventilators: Math.max(0, Number(data.ventilators ?? 0)),
    oxygenCylinders: Math.max(0, Number(data.oxygenCylinders ?? 0)),
    generalBeds: Math.max(0, Number(data.generalBeds ?? 0)),
    oxygen: Math.min(100, Math.max(0, Number(data.oxygen ?? 0))),
    avgCost: Math.max(0, Number(data.avgCost ?? 0)),
    updatedAt: serverTimestamp(),
  };

  if (typeof data.phone === 'string') allowedPayload.phone = data.phone.trim();
  if (typeof data.address === 'string') allowedPayload.address = data.address.trim();
  if (typeof data.location === 'string') allowedPayload.location = data.location.trim();
  if (Array.isArray(data.bloodGroups)) allowedPayload.bloodGroups = data.bloodGroups;
  if (Array.isArray(data.facilities)) allowedPayload.facilities = data.facilities;
  if (isValidCoords(data.coordinates)) {
    allowedPayload.coordinates = normalizeCoords(data.coordinates);
  }

  // Update priceRange tier based on cost so legacy filters stay accurate
  if (allowedPayload.avgCost <= 1000) allowedPayload.priceRange = 'low';
  else if (allowedPayload.avgCost <= 3000) allowedPayload.priceRange = 'medium';
  else allowedPayload.priceRange = 'high';

  await updateDoc(ref, allowedPayload);
};

/* =========================================================
   Ambulance Status & Live GPS Location Updates
========================================================= */
export async function updateAmbulanceStatus(ambulanceId, nextStatus) {
  if (!ambulanceId) throw new Error('Invalid ambulance ID.');
  const ref = doc(db, 'ambulances', ambulanceId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Ambulance not found.');
    const amb = snap.data();
    if (amb.activeRequestId && (nextStatus === AMBULANCE_STATUS.AVAILABLE || nextStatus === AMBULANCE_STATUS.OFFLINE)) {
      throw new Error('Cannot change availability while assigned to an active emergency.');
    }
    tx.update(ref, { status: nextStatus, updatedAt: serverTimestamp() });
  });
}

export async function updateAmbulanceLocation(ambulanceId, coords, activeRequestId = null) {
  if (!ambulanceId) throw new Error('Invalid ambulance ID.');
  if (!isValidCoords(coords)) throw new Error('Invalid GPS coordinates.');
  const cleanCoords = normalizeCoords(coords);
  const nowIso = new Date().toISOString();

  await updateDoc(doc(db, 'ambulances', ambulanceId), {
    coordinates: cleanCoords,
    lastLocationUpdate: nowIso,
    updatedAt: serverTimestamp(),
  });

  if (activeRequestId) {
    await updateDoc(doc(db, 'emergencies', activeRequestId), {
      ambulanceLocation: cleanCoords,
      ambulanceLastUpdated: nowIso,
      updatedAt: serverTimestamp(),
    });
  }
}

/* =========================================================
   STEP 1: Create Emergency Request (User -> Hospital)
========================================================= */
export const createEmergencyRequest = async (payload) => {
  const {
    userId,
    userEmail,
    patientName,
    patientPhone,
    age,
    bloodGroup,
    emergencyType,
    requiredEquipment = [],
    hospitalId,
    patientLocation,
    address,
    description = '',
  } = payload;

  if (!userId) throw new Error('You must be signed in to submit an emergency request.');
  if (!patientName?.trim()) throw new Error('Patient name is required.');
  if (!patientPhone?.trim()) throw new Error('Patient contact number is required.');
  if (!emergencyType?.trim()) throw new Error('Emergency type is required.');
  if (!hospitalId) throw new Error('Please select a hospital.');
  if (!address?.trim()) throw new Error('Patient address or landmark is required.');
  if (!isValidCoords(patientLocation)) {
    throw new Error('Valid patient GPS coordinates (latitude/longitude) are required.');
  }

  // Duplicate active request guard for the same user + hospital + emergency type
  const dupQuery = query(
    collection(db, 'emergencies'),
    where('userId', '==', userId),
    where('hospitalId', '==', hospitalId)
  );
  const dupSnap = await getDocs(dupQuery);
  const duplicateActive = dupSnap.docs.find((d) => {
    const data = d.data();
    const st = normalizeLegacyStatus(data.status);
    return (
      ACTIVE_STATUSES.includes(st) &&
      String(data.patientName || '').trim().toLowerCase() === patientName.trim().toLowerCase() &&
      String(data.emergencyType || data.emergency || '').trim().toLowerCase() ===
        emergencyType.trim().toLowerCase()
    );
  });
  if (duplicateActive) {
    throw new Error(
      'An identical active emergency request already exists for this patient and hospital. Please track it in "My Emergency Requests".'
    );
  }

  // Validate selected hospital exists in Firestore
  const hospitalSnap = await getDoc(doc(db, 'hospitals', hospitalId));
  if (!hospitalSnap.exists()) {
    throw new Error('Selected hospital was not found in the database.');
  }
  const hospital = hospitalSnap.data();

  const nowIso = new Date().toISOString();
  const newRequestData = {
    userId,
    userEmail: userEmail || '',
    patientName: patientName.trim(),
    patientPhone: patientPhone.trim(),
    age: age ? Number(age) : null,
    bloodGroup: bloodGroup || '',
    emergencyType: emergencyType.trim(),
    emergency: emergencyType.trim(), // legacy compatibility
    requiredEquipment: Array.isArray(requiredEquipment) ? requiredEquipment : [],
    hospitalId,
    hospitalName: hospital.name,
    hospital: hospital.name, // legacy compatibility
    hospitalPhone: hospital.phone || '',
    hospitalAddress: hospital.address || hospital.location || '',
    hospitalLocation: isValidCoords(hospital.coordinates) ? normalizeCoords(hospital.coordinates) : null,
    patientLocation: normalizeCoords(patientLocation),
    address: address.trim(),
    location: address.trim(), // legacy compatibility
    description: description.trim(),
    ambulanceId: null,
    ambulanceVehicleNo: null,
    ambulance: null,
    driverName: null,
    driverPhone: null,
    ambulanceLocation: null,
    rejectedAmbulanceIds: [],
    status: REQUEST_STATUS.PENDING_HOSPITAL,
    statusHistory: [
      {
        status: REQUEST_STATUS.PENDING_HOSPITAL,
        at: nowIso,
        byRole: 'public',
        byId: userId,
        note: `Request submitted to ${hospital.name}`,
      },
    ],
    ratingSubmitted: false,
    timestamp: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, 'emergencies'), newRequestData);

  // Notifications: user confirmation + hospital alert
  await Promise.all([
    createNotification({
      recipientUserId: userId,
      recipientRole: 'public',
      requestId: docRef.id,
      title: 'Emergency Request Submitted',
      message: `Your request for ${newRequestData.patientName} was sent to ${hospital.name}. Waiting for hospital approval.`,
      type: 'info',
    }),
    createNotification({
      recipientRole: 'hospital',
      hospitalId,
      requestId: docRef.id,
      title: 'New Emergency Request',
      message: `${newRequestData.patientName} (${newRequestData.emergencyType}) requires immediate review.`,
      type: 'emergency',
    }),
  ]);

  return { id: docRef.id, ...newRequestData };
};

export const createEmergency = createEmergencyRequest;

/* =========================================================
   STEP 2: Hospital Accept / Reject / Queue
========================================================= */
export async function hospitalAcceptRequest(requestId, hospitalId) {
  if (!requestId || !hospitalId) throw new Error('Missing request or hospital ID.');
  const reqRef = doc(db, 'emergencies', requestId);
  const nowIso = new Date().toISOString();
  let updatedReq = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Emergency request not found.');
    const req = snap.data();

    if (req.hospitalId && req.hospitalId !== hospitalId) {
      throw new Error('Unauthorized: this request belongs to a different hospital.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (currentStatus !== REQUEST_STATUS.PENDING_HOSPITAL) {
      throw new Error(`Cannot accept request in status "${currentStatus}".`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.HOSPITAL_ACCEPTED,
      at: nowIso,
      byRole: 'hospital',
      byId: hospitalId,
      note: 'Hospital accepted the emergency request.',
    });

    tx.update(reqRef, {
      status: REQUEST_STATUS.HOSPITAL_ACCEPTED,
      statusHistory: history,
      acceptedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
    updatedReq = { id: requestId, ...req, status: REQUEST_STATUS.HOSPITAL_ACCEPTED };
  });

  if (updatedReq) {
    await Promise.all([
      updatedReq.userId
        ? createNotification({
            recipientUserId: updatedReq.userId,
            recipientRole: 'public',
            requestId,
            title: 'Hospital Accepted Your Request',
            message: `${updatedReq.hospitalName || updatedReq.hospital} accepted the emergency request. Ambulance assignment is next.`,
            type: 'success',
          })
        : Promise.resolve(),
      createNotification({
        recipientRole: 'ambulance',
        requestId,
        title: 'New Hospital-Accepted Emergency',
        message: `${updatedReq.hospitalName || updatedReq.hospital} accepted ${updatedReq.patientName} (${updatedReq.emergencyType || updatedReq.emergency}). Ready for ambulance assignment.`,
        type: 'info',
      }),
    ]);
  }
  return updatedReq;
}

export async function hospitalRejectRequest(requestId, hospitalId, reason = 'Hospital unable to accommodate right now.') {
  if (!requestId || !hospitalId) throw new Error('Missing request or hospital ID.');
  const reqRef = doc(db, 'emergencies', requestId);
  const nowIso = new Date().toISOString();
  let updatedReq = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Emergency request not found.');
    const req = snap.data();

    if (req.hospitalId && req.hospitalId !== hospitalId) {
      throw new Error('Unauthorized: this request belongs to a different hospital.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (currentStatus !== REQUEST_STATUS.PENDING_HOSPITAL) {
      throw new Error(`Cannot reject request in status "${currentStatus}".`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.REJECTED,
      at: nowIso,
      byRole: 'hospital',
      byId: hospitalId,
      note: reason,
    });

    tx.update(reqRef, {
      status: REQUEST_STATUS.REJECTED,
      rejectionReason: reason,
      rejectedAt: nowIso,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });
    updatedReq = { id: requestId, ...req, status: REQUEST_STATUS.REJECTED };
  });

  if (updatedReq?.userId) {
    await createNotification({
      recipientUserId: updatedReq.userId,
      recipientRole: 'public',
      requestId,
      title: 'Hospital Rejected Request',
      message: `${updatedReq.hospitalName || updatedReq.hospital} could not accept the request (${reason}). Please select another matching hospital.`,
      type: 'error',
    });
  }
  return updatedReq;
}

export async function hospitalMarkWaitingAmbulance(requestId, hospitalId) {
  const reqRef = doc(db, 'emergencies', requestId);
  const nowIso = new Date().toISOString();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Emergency request not found.');
    const req = snap.data();

    if (req.hospitalId && req.hospitalId !== hospitalId) {
      throw new Error('Unauthorized: this request belongs to a different hospital.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (currentStatus !== REQUEST_STATUS.HOSPITAL_ACCEPTED) {
      throw new Error(`Cannot move request to ambulance queue from "${currentStatus}".`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.WAITING_AMBULANCE,
      at: nowIso,
      byRole: 'hospital',
      byId: hospitalId,
      note: 'Queued for ambulance assignment.',
    });

    tx.update(reqRef, {
      status: REQUEST_STATUS.WAITING_AMBULANCE,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });
  });
}

/* =========================================================
   STEP 3: Hospital Assigns Available Ambulance
========================================================= */
export async function assignAmbulanceToRequest(requestId, hospitalId, ambulanceId) {
  if (!requestId || !hospitalId || !ambulanceId) {
    throw new Error('Request ID, hospital ID, and ambulance ID are all required.');
  }

  const reqRef = doc(db, 'emergencies', requestId);
  const ambRef = doc(db, 'ambulances', ambulanceId);
  const nowIso = new Date().toISOString();
  let result = null;

  await runTransaction(db, async (tx) => {
    const [reqSnap, ambSnap] = await Promise.all([tx.get(reqRef), tx.get(ambRef)]);
    if (!reqSnap.exists()) throw new Error('Emergency request not found.');
    if (!ambSnap.exists()) throw new Error('Selected ambulance not found.');

    const req = reqSnap.data();
    const amb = { id: ambSnap.id, ...ambSnap.data() };

    if (req.hospitalId && req.hospitalId !== hospitalId) {
      throw new Error('Unauthorized: this request belongs to a different hospital.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (
      currentStatus !== REQUEST_STATUS.HOSPITAL_ACCEPTED &&
      currentStatus !== REQUEST_STATUS.WAITING_AMBULANCE
    ) {
      throw new Error(`Cannot assign an ambulance when status is "${currentStatus}".`);
    }

    if (req.ambulanceId) {
      throw new Error('An ambulance is already assigned to this request.');
    }

    if (!isAmbulanceAvailable(amb)) {
      throw new Error(`Ambulance ${amb.vehicleNo || amb.id} is currently occupied (${amb.status}).`);
    }

    const rejectedIds = Array.isArray(req.rejectedAmbulanceIds) ? req.rejectedAmbulanceIds : [];
    if (rejectedIds.includes(amb.id)) {
      throw new Error(`Ambulance ${amb.vehicleNo || amb.id} already rejected this request. Please choose another ambulance.`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    if (currentStatus === REQUEST_STATUS.HOSPITAL_ACCEPTED) {
      history.push({
        status: REQUEST_STATUS.WAITING_AMBULANCE,
        at: nowIso,
        byRole: 'hospital',
        byId: hospitalId,
        note: 'Preparing ambulance dispatch.',
      });
    }
    history.push({
      status: REQUEST_STATUS.AMBULANCE_ASSIGNED,
      at: nowIso,
      byRole: 'hospital',
      byId: hospitalId,
      note: `Assigned ambulance ${amb.vehicleNo || amb.id} (${amb.driver || 'Driver'}).`,
    });

    tx.update(ambRef, {
      status: AMBULANCE_STATUS.ASSIGNED,
      activeRequestId: requestId,
      assignedHospitalId: hospitalId,
      updatedAt: serverTimestamp(),
    });

    tx.update(reqRef, {
      ambulanceId: amb.id,
      ambulanceVehicleNo: amb.vehicleNo || amb.id,
      ambulance: amb.vehicleNo || amb.id, // legacy compatibility
      driverName: amb.driver || 'Driver',
      driverPhone: amb.driverPhone || '',
      ambulanceType: amb.ambulanceType || 'Standard',
      ambulanceLocation: isValidCoords(amb.coordinates) ? normalizeCoords(amb.coordinates) : null,
      status: REQUEST_STATUS.AMBULANCE_ASSIGNED,
      statusHistory: history,
      assignedAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    result = {
      request: { id: requestId, ...req },
      ambulance: amb,
    };
  });

  if (result) {
    await Promise.all([
      result.request.userId
        ? createNotification({
            recipientUserId: result.request.userId,
            recipientRole: 'public',
            requestId,
            title: 'Ambulance Assigned',
            message: `Ambulance ${result.ambulance.vehicleNo || result.ambulance.id} (Driver: ${result.ambulance.driver || 'Assigned'}) has been assigned to your request.`,
            type: 'info',
          })
        : Promise.resolve(),
      createNotification({
        recipientRole: 'ambulance',
        ambulanceId: result.ambulance.id,
        requestId,
        title: 'New Ambulance Assignment',
        message: `Assigned to ${result.request.patientName} (${result.request.emergencyType || result.request.emergency}) at ${result.request.address || result.request.location}. Please accept or reject.`,
        type: 'emergency',
      }),
    ]);
  }
  return result;
}

/* =========================================================
   STEP 4: Ambulance Accept / Reject Assignment
========================================================= */
export async function ambulanceAcceptRequest(requestId, ambulanceId) {
  if (!requestId || !ambulanceId) throw new Error('Missing request or ambulance ID.');
  const reqRef = doc(db, 'emergencies', requestId);
  const ambRef = doc(db, 'ambulances', ambulanceId);
  const nowIso = new Date().toISOString();
  let updatedReq = null;

  await runTransaction(db, async (tx) => {
    const [reqSnap, ambSnap] = await Promise.all([tx.get(reqRef), tx.get(ambRef)]);
    if (!reqSnap.exists()) throw new Error('Emergency request not found.');
    if (!ambSnap.exists()) throw new Error('Ambulance not found.');

    const req = reqSnap.data();
    const amb = ambSnap.data();

    if (req.ambulanceId !== ambulanceId) {
      throw new Error('Unauthorized: this request is not assigned to your ambulance.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (currentStatus !== REQUEST_STATUS.AMBULANCE_ASSIGNED) {
      throw new Error(`Cannot accept assignment when status is "${currentStatus}".`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.AMBULANCE_ACCEPTED,
      at: nowIso,
      byRole: 'ambulance',
      byId: ambulanceId,
      note: `Ambulance ${amb.vehicleNo || ambulanceId} accepted assignment.`,
    });

    tx.update(ambRef, {
      status: AMBULANCE_STATUS.ON_DUTY,
      updatedAt: serverTimestamp(),
    });

    tx.update(reqRef, {
      status: REQUEST_STATUS.AMBULANCE_ACCEPTED,
      ambulanceLocation: isValidCoords(amb.coordinates) ? normalizeCoords(amb.coordinates) : req.ambulanceLocation || null,
      statusHistory: history,
      ambulanceAcceptedAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    updatedReq = { id: requestId, ...req, ambulanceVehicleNo: amb.vehicleNo || ambulanceId };
  });

  if (updatedReq) {
    await Promise.all([
      updatedReq.userId
        ? createNotification({
            recipientUserId: updatedReq.userId,
            recipientRole: 'public',
            requestId,
            title: 'Ambulance Accepted',
            message: `Ambulance ${updatedReq.ambulanceVehicleNo} accepted your emergency request and is preparing to depart.`,
            type: 'success',
          })
        : Promise.resolve(),
      updatedReq.hospitalId
        ? createNotification({
            recipientRole: 'hospital',
            hospitalId: updatedReq.hospitalId,
            requestId,
            title: 'Ambulance Accepted Assignment',
            message: `Ambulance ${updatedReq.ambulanceVehicleNo} accepted the assignment for ${updatedReq.patientName}.`,
            type: 'success',
          })
        : Promise.resolve(),
    ]);
  }
}

export async function ambulanceRejectRequest(requestId, ambulanceId, reason = 'Driver unavailable') {
  if (!requestId || !ambulanceId) throw new Error('Missing request or ambulance ID.');
  const reqRef = doc(db, 'emergencies', requestId);
  const ambRef = doc(db, 'ambulances', ambulanceId);
  const nowIso = new Date().toISOString();
  let updatedReq = null;

  await runTransaction(db, async (tx) => {
    const [reqSnap, ambSnap] = await Promise.all([tx.get(reqRef), tx.get(ambRef)]);
    if (!reqSnap.exists()) throw new Error('Emergency request not found.');
    if (!ambSnap.exists()) throw new Error('Ambulance not found.');

    const req = reqSnap.data();
    const amb = ambSnap.data();

    if (req.ambulanceId !== ambulanceId) {
      throw new Error('Unauthorized: this request is not assigned to your ambulance.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (currentStatus !== REQUEST_STATUS.AMBULANCE_ASSIGNED) {
      throw new Error(`Cannot reject assignment when status is "${currentStatus}".`);
    }

    const rejectedIds = Array.isArray(req.rejectedAmbulanceIds) ? [...req.rejectedAmbulanceIds] : [];
    if (!rejectedIds.includes(ambulanceId)) rejectedIds.push(ambulanceId);

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.WAITING_AMBULANCE,
      at: nowIso,
      byRole: 'ambulance',
      byId: ambulanceId,
      note: `Ambulance ${amb.vehicleNo || ambulanceId} rejected (${reason}). Waiting for reassignment.`,
    });

    tx.update(ambRef, {
      status: AMBULANCE_STATUS.AVAILABLE,
      activeRequestId: null,
      assignedHospitalId: null,
      updatedAt: serverTimestamp(),
    });

    tx.update(reqRef, {
      ambulanceId: null,
      ambulanceVehicleNo: null,
      ambulance: null,
      driverName: null,
      driverPhone: null,
      rejectedAmbulanceIds: rejectedIds,
      status: REQUEST_STATUS.WAITING_AMBULANCE,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });

    updatedReq = { id: requestId, ...req, rejectedVehicleNo: amb.vehicleNo || ambulanceId };
  });

  if (updatedReq) {
    await Promise.all([
      updatedReq.hospitalId
        ? createNotification({
            recipientRole: 'hospital',
            hospitalId: updatedReq.hospitalId,
            requestId,
            title: 'Ambulance Rejected Assignment',
            message: `Ambulance ${updatedReq.rejectedVehicleNo} rejected the assignment for ${updatedReq.patientName} (${reason}). Please assign another available ambulance.`,
            type: 'warning',
          })
        : Promise.resolve(),
      updatedReq.userId
        ? createNotification({
            recipientUserId: updatedReq.userId,
            recipientRole: 'public',
            requestId,
            title: 'Reassigning Ambulance',
            message: `The hospital is assigning another available ambulance for your request.`,
            type: 'warning',
          })
        : Promise.resolve(),
    ]);
  }
}

/* =========================================================
   STEP 5 & 6: Advance Status (On The Way -> Arrived -> Picked Up -> Completed)
========================================================= */
export async function advanceEmergencyStatus(requestId, nextStatus, { role, actorId, note = '' }) {
  if (!requestId || !nextStatus) throw new Error('Request ID and next status are required.');
  const reqRef = doc(db, 'emergencies', requestId);
  const nowIso = new Date().toISOString();
  let updatedReq = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Emergency request not found.');
    const req = snap.data();

    if (role === 'ambulance' && req.ambulanceId !== actorId) {
      throw new Error('Unauthorized: request is not assigned to your ambulance.');
    }
    if (role === 'hospital' && req.hospitalId && req.hospitalId !== actorId) {
      throw new Error('Unauthorized: request does not belong to your hospital.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      throw new Error(`Invalid status transition from "${currentStatus}" to "${nextStatus}".`);
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: nextStatus,
      at: nowIso,
      byRole: role,
      byId: actorId,
      note: note || `Status updated to ${nextStatus}.`,
    });

    const updates = {
      status: nextStatus,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    };

    if (nextStatus === REQUEST_STATUS.COMPLETED) {
      updates.completedAt = nowIso;
      if (req.ambulanceId) {
        const ambRef = doc(db, 'ambulances', req.ambulanceId);
        const ambSnap = await tx.get(ambRef);
        if (ambSnap.exists()) {
          tx.update(ambRef, {
            status: AMBULANCE_STATUS.AVAILABLE,
            activeRequestId: null,
            assignedHospitalId: null,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    tx.update(reqRef, updates);
    updatedReq = { id: requestId, ...req, status: nextStatus };
  });

  if (updatedReq) {
    const notifMap = {
      [REQUEST_STATUS.ON_THE_WAY]: {
        title: 'Ambulance On The Way',
        message: `Ambulance ${updatedReq.ambulanceVehicleNo || ''} is on the way to ${updatedReq.address || updatedReq.location}.`,
        type: 'info',
      },
      [REQUEST_STATUS.ARRIVED]: {
        title: 'Ambulance Arrived',
        message: `Ambulance ${updatedReq.ambulanceVehicleNo || ''} has reached the patient location.`,
        type: 'success',
      },
      [REQUEST_STATUS.PICKED_UP]: {
        title: 'Patient Picked Up',
        message: `Patient ${updatedReq.patientName} has been picked up and is heading to ${updatedReq.hospitalName || updatedReq.hospital}.`,
        type: 'info',
      },
      [REQUEST_STATUS.COMPLETED]: {
        title: 'Emergency Request Completed',
        message: `Your emergency request for ${updatedReq.patientName} is completed. You can now rate and review ${updatedReq.hospitalName || updatedReq.hospital}.`,
        type: 'success',
      },
    };
    const info = notifMap[nextStatus];
    if (info) {
      const promises = [];
      if (updatedReq.userId) {
        promises.push(
          createNotification({
            recipientUserId: updatedReq.userId,
            recipientRole: 'public',
            requestId,
            ...info,
          })
        );
      }
      if (updatedReq.hospitalId && role !== 'hospital') {
        promises.push(
          createNotification({
            recipientRole: 'hospital',
            hospitalId: updatedReq.hospitalId,
            requestId,
            title: info.title,
            message: `${updatedReq.patientName}: ${info.message}`,
            type: info.type,
          })
        );
      }
      await Promise.all(promises);
    }
  }
  return updatedReq;
}

/* =========================================================
   Cancel Emergency Request (User)
========================================================= */
export async function cancelEmergencyRequest(requestId, userId, reason = 'Cancelled by user') {
  if (!requestId || !userId) throw new Error('Missing request or user ID.');
  const reqRef = doc(db, 'emergencies', requestId);
  const nowIso = new Date().toISOString();
  let cancelledReq = null;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(reqRef);
    if (!snap.exists()) throw new Error('Emergency request not found.');
    const req = snap.data();

    if (req.userId !== userId) {
      throw new Error('Unauthorized: you can only cancel your own emergency requests.');
    }

    const currentStatus = normalizeLegacyStatus(req.status);
    if (!CANCELLABLE_STATUSES.includes(currentStatus)) {
      throw new Error(`Cannot cancel request in status "${currentStatus}".`);
    }

    if (req.ambulanceId) {
      const ambRef = doc(db, 'ambulances', req.ambulanceId);
      const ambSnap = await tx.get(ambRef);
      if (ambSnap.exists()) {
        tx.update(ambRef, {
          status: AMBULANCE_STATUS.AVAILABLE,
          activeRequestId: null,
          assignedHospitalId: null,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const history = Array.isArray(req.statusHistory) ? [...req.statusHistory] : [];
    history.push({
      status: REQUEST_STATUS.CANCELLED,
      at: nowIso,
      byRole: 'public',
      byId: userId,
      note: reason,
    });

    tx.update(reqRef, {
      status: REQUEST_STATUS.CANCELLED,
      cancellationReason: reason,
      cancelledAt: nowIso,
      statusHistory: history,
      updatedAt: serverTimestamp(),
    });

    cancelledReq = { id: requestId, ...req };
  });

  if (cancelledReq) {
    const tasks = [];
    if (cancelledReq.hospitalId) {
      tasks.push(
        createNotification({
          recipientRole: 'hospital',
          hospitalId: cancelledReq.hospitalId,
          requestId,
          title: 'Emergency Request Cancelled',
          message: `${cancelledReq.patientName}'s emergency request was cancelled by the user (${reason}).`,
          type: 'warning',
        })
      );
    }
    if (cancelledReq.ambulanceId) {
      tasks.push(
        createNotification({
          recipientRole: 'ambulance',
          ambulanceId: cancelledReq.ambulanceId,
          requestId,
          title: 'Assignment Cancelled',
          message: `Assignment for ${cancelledReq.patientName} was cancelled by the user. Your ambulance is available again.`,
          type: 'warning',
        })
      );
    }
    await Promise.all(tasks);
  }
}

/* =========================================================
   Legacy Status Updater (kept safe for backwards compat)
========================================================= */
export const updateRequestStatus = async (requestId, status) => {
  if (!requestId || typeof requestId !== 'string') {
    throw new Error('Invalid Firestore requestId.');
  }
  const ref = doc(db, 'emergencies', requestId);
  await updateDoc(ref, { status, updatedAt: serverTimestamp() });
};

/* =========================================================
   Hospital Ratings & Reviews (one per completed request)
========================================================= */
export async function submitHospitalReview({
  requestId,
  hospitalId,
  userId,
  userName,
  rating,
  comment = '',
}) {
  const numericRating = Number(rating);
  if (!requestId || !hospitalId || !userId) {
    throw new Error('Missing required review details.');
  }
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new Error('Rating must be a whole number between 1 and 5 stars.');
  }

  const reqRef = doc(db, 'emergencies', requestId);
  const hospRef = doc(db, 'hospitals', hospitalId);
  // Deterministic doc ID enforces 1 review per completed emergency request at the DB level
  const reviewRef = doc(db, 'reviews', `review_${requestId}`);
  const nowIso = new Date().toISOString();

  let newAvg = 0;
  let newCount = 0;

  await runTransaction(db, async (tx) => {
    const [reqSnap, hospSnap, existingReviewSnap] = await Promise.all([
      tx.get(reqRef),
      tx.get(hospRef),
      tx.get(reviewRef),
    ]);

    if (!reqSnap.exists()) throw new Error('Emergency request not found.');
    if (!hospSnap.exists()) throw new Error('Hospital not found.');
    if (existingReviewSnap.exists()) {
      throw new Error('You have already submitted a rating and review for this completed request.');
    }

    const req = reqSnap.data();
    if (req.userId !== userId) {
      throw new Error('Unauthorized: you can only review your own completed requests.');
    }
    if (normalizeLegacyStatus(req.status) !== REQUEST_STATUS.COMPLETED) {
      throw new Error('You can only rate a hospital after the emergency request is Completed.');
    }
    if (req.ratingSubmitted) {
      throw new Error('Rating has already been submitted for this request.');
    }

    const hosp = hospSnap.data();
    const currentSum = Number(hosp.ratingSum || 0);
    const currentCount = Number(hosp.reviewCount || 0);

    const nextSum = currentSum + numericRating;
    const nextCount = currentCount + 1;
    const nextAverage = Number((nextSum / nextCount).toFixed(2));

    newAvg = nextAverage;
    newCount = nextCount;

    tx.set(reviewRef, {
      requestId,
      hospitalId,
      hospitalName: hosp.name || req.hospitalName || '',
      userId,
      userName: (userName || '').trim() || 'Patient',
      rating: numericRating,
      comment: comment.trim(),
      createdAt: serverTimestamp(),
      createdAtIso: nowIso,
    });

    tx.update(hospRef, {
      ratingSum: nextSum,
      reviewCount: nextCount,
      averageRating: nextAverage,
      rating: Number(nextAverage.toFixed(1)),
      updatedAt: serverTimestamp(),
    });

    tx.update(reqRef, {
      ratingSubmitted: true,
      userRating: numericRating,
      reviewedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
  });

  await createNotification({
    recipientRole: 'hospital',
    hospitalId,
    requestId,
    title: 'New Hospital Rating Received',
    message: `${userName || 'A patient'} rated your hospital ${numericRating}/5 stars. Updated average: ${newAvg.toFixed(1)} (${newCount} reviews).`,
    type: 'info',
  });

  return { averageRating: newAvg, reviewCount: newCount };
}

export function subscribeHospitalReviews(hospitalId, callback, onError) {
  if (!hospitalId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'reviews'), where('hospitalId', '==', hospitalId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => getSortableTime(b) - getSortableTime(a));
      callback(items);
    },
    (error) => {
      console.error('Reviews subscription error:', error);
      if (onError) onError(error);
    }
  );
}
