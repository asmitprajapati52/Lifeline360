import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyC854m-ARCmsj-gUKhywzmyuro2uTgJqDk',
  authDomain: 'lifeline360-17d8a.firebaseapp.com',
  projectId: 'lifeline360-17d8a',
  storageBucket: 'lifeline360-17d8a.firebasestorage.app',
  messagingSenderId: '894639205623',
  appId: '1:894639205623:web:e32e508e6b23a70e1777f2',
  measurementId: 'G-NNHEYF473M',
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Non-destructive enrichment metadata for existing hospital_001..hospital_010 docs
const hospitalEnrichments = {
  hospital_001: {
    generalBeds: 42,
    oxygenCylinders: 36,
    address: 'MG Road, Downtown, Agra',
    coordinates: { lat: 27.1767, lng: 78.0081 },
    facilities: ['Emergency Trauma Care', 'Blood Bank', 'CT Scan', '24/7 Pharmacy'],
  },
  hospital_002: {
    generalBeds: 20,
    oxygenCylinders: 12,
    address: 'Sanjay Place, Uptown, Agra',
    coordinates: { lat: 27.1993, lng: 78.0056 },
    facilities: ['Emergency Trauma Care', 'Cardiac Care', '24/7 Pharmacy'],
  },
  hospital_003: {
    generalBeds: 55,
    oxygenCylinders: 48,
    address: 'Sikandra Road, Midtown, Agra',
    coordinates: { lat: 27.2046, lng: 77.9689 },
    facilities: ['Emergency Trauma Care', 'Cardiac Care', 'Blood Bank', 'MRI', '24/7 Pharmacy'],
  },
  hospital_004: {
    generalBeds: 18,
    oxygenCylinders: 14,
    address: 'Civil Lines, Uptown, Agra',
    coordinates: { lat: 27.1951, lng: 78.0218 },
    facilities: ['Emergency Trauma Care', 'CT Scan', '24/7 Pharmacy'],
  },
  hospital_005: {
    generalBeds: 64,
    oxygenCylinders: 52,
    address: 'NH-19, Westside, Agra',
    coordinates: { lat: 27.1852, lng: 77.9585 },
    facilities: ['Emergency Trauma Care', 'Cardiac Care', 'Blood Bank', 'CT Scan', 'MRI', 'NICU'],
  },
  hospital_006: {
    generalBeds: 14,
    oxygenCylinders: 5,
    address: 'Tajganj, Eastside, Agra',
    coordinates: { lat: 27.1631, lng: 78.0421 },
    facilities: ['24/7 Pharmacy'],
  },
  hospital_007: {
    generalBeds: 48,
    oxygenCylinders: 40,
    address: 'Kamla Nagar, Midtown, Agra',
    coordinates: { lat: 27.2134, lng: 78.0295 },
    facilities: ['Emergency Trauma Care', 'Blood Bank', 'Dialysis', '24/7 Pharmacy'],
  },
  hospital_008: {
    generalBeds: 72,
    oxygenCylinders: 65,
    address: 'Fatehabad Road, Southside, Agra',
    coordinates: { lat: 27.1578, lng: 78.0342 },
    facilities: ['Emergency Trauma Care', 'Cardiac Care', 'Blood Bank', 'CT Scan', 'MRI', 'NICU', 'Dialysis'],
  },
  hospital_009: {
    generalBeds: 26,
    oxygenCylinders: 18,
    address: 'Bodla, Northwest, Agra',
    coordinates: { lat: 27.1924, lng: 77.9478 },
    facilities: ['Emergency Trauma Care', '24/7 Pharmacy'],
  },
  hospital_010: {
    generalBeds: 58,
    oxygenCylinders: 45,
    address: 'Sadar Bazar, Central, Agra',
    coordinates: { lat: 27.1612, lng: 78.0099 },
    facilities: ['Emergency Trauma Care', 'Cardiac Care', 'Blood Bank', 'CT Scan', 'MRI', '24/7 Pharmacy'],
  },
};

const ambulanceEnrichments = {
  'AMB-001': {
    driverPhone: '9811001001',
    ambulanceType: 'ALS (Advanced Life Support)',
    equipment: ['Ventilator', 'Oxygen Cylinder', 'Defibrillator', 'ECG Monitor', 'First Aid Kit'],
    coordinates: { lat: 27.1795, lng: 78.0155 },
    activeRequestId: null,
  },
  'AMB-002': {
    driverPhone: '9811001002',
    ambulanceType: 'BLS (Basic Life Support)',
    equipment: ['Oxygen Cylinder', 'Stretcher', 'First Aid Kit'],
    coordinates: { lat: 27.1921, lng: 77.9912 },
    activeRequestId: null,
  },
  'AMB-003': {
    driverPhone: '9811001003',
    ambulanceType: 'ICU on Wheels',
    equipment: ['Ventilator', 'Oxygen Cylinder', 'Defibrillator', 'Infusion Pump', 'Monitor'],
    coordinates: { lat: 27.1688, lng: 78.0274 },
    activeRequestId: null,
  },
  'AMB-004': {
    driverPhone: '9811001004',
    ambulanceType: 'ALS (Advanced Life Support)',
    equipment: ['Oxygen Cylinder', 'Defibrillator', 'Trauma Kit', 'Suction Unit'],
    coordinates: { lat: 27.2015, lng: 77.9776 },
    activeRequestId: null,
  },
  'AMB-005': {
    driverPhone: '9811001005',
    ambulanceType: 'BLS (Basic Life Support)',
    equipment: ['Oxygen Cylinder', 'Stretcher', 'First Aid Kit'],
    coordinates: { lat: 27.1642, lng: 77.9987 },
    activeRequestId: null,
  },
};

async function run() {
  let hUpdated = 0;
  for (const [id, extra] of Object.entries(hospitalEnrichments)) {
    const ref = doc(db, 'hospitals', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      console.log(`Skipped missing ${id}`);
      continue;
    }
    const existing = snap.data();
    const patch = {};
    for (const [k, v] of Object.entries(extra)) {
      if (existing[k] === undefined) patch[k] = v;
    }
    if (existing.reviewCount === undefined) patch.reviewCount = 0;
    if (existing.ratingSum === undefined) patch.ratingSum = 0;
    if (existing.averageRating === undefined) patch.averageRating = 0;

    if (Object.keys(patch).length > 0) {
      await updateDoc(ref, patch);
      hUpdated++;
      console.log(`✅ Enriched ${id} (${existing.name}):`, Object.keys(patch).join(', '));
    } else {
      console.log(`ℹ️ ${id} already enriched`);
    }
  }

  let aUpdated = 0;
  for (const [id, extra] of Object.entries(ambulanceEnrichments)) {
    const ref = doc(db, 'ambulances', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      console.log(`Skipped missing ${id}`);
      continue;
    }
    const existing = snap.data();
    const patch = {};
    for (const [k, v] of Object.entries(extra)) {
      if (existing[k] === undefined) patch[k] = v;
    }
    if (Object.keys(patch).length > 0) {
      await updateDoc(ref, patch);
      aUpdated++;
      console.log(`✅ Enriched ${id}:`, Object.keys(patch).join(', '));
    } else {
      console.log(`ℹ️ ${id} already enriched`);
    }
  }

  console.log(`\n🎉 Done! Enriched ${hUpdated} hospitals and ${aUpdated} ambulances.`);
  process.exit(0);
}

run().catch((err) => {
  console.error('❌ Enrichment failed:', err);
  process.exit(1);
});
