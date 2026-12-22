import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, setDoc } from 'firebase/firestore';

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

const ambulances = [
  {
    id: 'AMB-001',
    vehicleNo: 'AMB-001',
    driver: 'Rahul Sharma',
    driverPhone: '9811001001',
    ambulanceType: 'ALS (Advanced Life Support)',
    equipment: ['Ventilator', 'Oxygen Cylinder', 'Defibrillator', 'ECG Monitor', 'First Aid Kit'],
    coordinates: { lat: 27.1795, lng: 78.0155 },
    activeRequestId: null,
    status: 'available',
  },
  {
    id: 'AMB-002',
    vehicleNo: 'AMB-002',
    driver: 'Amit Verma',
    driverPhone: '9811001002',
    ambulanceType: 'BLS (Basic Life Support)',
    equipment: ['Oxygen Cylinder', 'Stretcher', 'First Aid Kit'],
    coordinates: { lat: 27.1921, lng: 77.9912 },
    activeRequestId: null,
    status: 'available',
  },
  {
    id: 'AMB-003',
    vehicleNo: 'AMB-003',
    driver: 'Suresh Kumar',
    driverPhone: '9811001003',
    ambulanceType: 'ICU on Wheels',
    equipment: ['Ventilator', 'Oxygen Cylinder', 'Defibrillator', 'Infusion Pump', 'Monitor'],
    coordinates: { lat: 27.1688, lng: 78.0274 },
    activeRequestId: null,
    status: 'available',
  },
  {
    id: 'AMB-004',
    vehicleNo: 'AMB-004',
    driver: 'Vikas Singh',
    driverPhone: '9811001004',
    ambulanceType: 'ALS (Advanced Life Support)',
    equipment: ['Oxygen Cylinder', 'Defibrillator', 'Trauma Kit', 'Suction Unit'],
    coordinates: { lat: 27.2015, lng: 77.9776 },
    activeRequestId: null,
    status: 'available',
  },
  {
    id: 'AMB-005',
    vehicleNo: 'AMB-005',
    driver: 'Rohit Yadav',
    driverPhone: '9811001005',
    ambulanceType: 'BLS (Basic Life Support)',
    equipment: ['Oxygen Cylinder', 'Stretcher', 'First Aid Kit'],
    coordinates: { lat: 27.1642, lng: 77.9987 },
    activeRequestId: null,
    status: 'available',
  },
];

async function uploadAmbulances() {
  try {
    for (const amb of ambulances) {
      const ref = doc(collection(db, 'ambulances'), amb.id);
      await setDoc(ref, amb);
      console.log(`✅ Uploaded ${amb.vehicleNo}`);
    }
    console.log('🎉 All ambulances uploaded successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Upload failed:', error);
    process.exit(1);
  }
}

uploadAmbulances();
