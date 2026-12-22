import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import LoginPage from './components/LoginPage';
import EmergencyModal from './components/EmergencyModal';
import PublicDashboard from './components/PublicDashboard';
import HospitalDashboard from './components/HospitalDashboard';
import AmbulanceDashboard from './components/AmbulanceDashboard';
import { auth } from './services/firebase';
import {
  getUserProfile,
  subscribeHospitals,
  subscribeAmbulances,
  subscribeRequests,
  subscribeNotifications,
} from './services/firestoreService';

const DEFAULT_FILTERS = {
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
};

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [userProfile, setUserProfile] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [requests, setRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [emergencyModalConfig, setEmergencyModalConfig] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Monitor network connectivity for graceful disconnect/reconnect UX
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Restore verified role-based session on load/refresh
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUserProfile(null);
        setAuthChecking(false);
        return;
      }
      try {
        const profile = await getUserProfile(fbUser.uid);
        if (profile) {
          setUserProfile(profile);
        } else {
          // Wait briefly in case registration just created Auth user and is writing profile
          setTimeout(async () => {
            try {
              const retryProfile = await getUserProfile(fbUser.uid);
              setUserProfile((prev) => prev || retryProfile);
            } catch (e) {
              console.error('Retry profile load failed:', e);
            } finally {
              setAuthChecking(false);
            }
          }, 800);
          return;
        }
      } catch (err) {
        console.error('Failed to load user profile:', err);
      }
      setAuthChecking(false);
    });
    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions (always active when signed in)
  useEffect(() => {
    if (!userProfile) {
      setHospitals([]);
      setAmbulances([]);
      setRequests([]);
      setNotifications([]);
      return;
    }

    const unsubHospitals = subscribeHospitals(setHospitals);
    const unsubAmbulances = subscribeAmbulances(setAmbulances);
    const unsubRequests = subscribeRequests(userProfile, setRequests);
    const unsubNotifications = subscribeNotifications(userProfile, setNotifications);

    return () => {
      unsubHospitals();
      unsubAmbulances();
      unsubRequests();
      unsubNotifications();
    };
  }, [userProfile]);

  const handleAuthenticated = (profile) => {
    setUserProfile(profile);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
    setUserProfile(null);
    setEmergencyModalConfig(null);
  };

  const handleOpenEmergency = (config = {}) => {
    setEmergencyModalConfig({
      initialHospitalId: config.initialHospitalId || '',
      initialFormValues: config.initialFormValues || null,
      excludeHospitalIds: config.excludeHospitalIds || [],
    });
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 flex items-center justify-center text-white font-black text-2xl">
        Loading LifeLine360...
      </div>
    );
  }

  return (
    <div>
      {!isOnline && (
        <div className="fixed top-0 inset-x-0 z-[100] bg-red-600 text-white py-2 px-4 text-center text-xs font-black flex items-center justify-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4" />
          You are offline. Changes will sync automatically when your connection returns.
        </div>
      )}

      {emergencyModalConfig && userProfile && (
        <EmergencyModal
          hospitals={hospitals}
          userProfile={userProfile}
          initialHospitalId={emergencyModalConfig.initialHospitalId}
          initialFormValues={emergencyModalConfig.initialFormValues}
          excludeHospitalIds={emergencyModalConfig.excludeHospitalIds}
          onClose={() => setEmergencyModalConfig(null)}
        />
      )}

      {!userProfile && <LoginPage onAuthenticated={handleAuthenticated} />}

      {userProfile?.role === 'public' && (
        <PublicDashboard
          userProfile={userProfile}
          hospitals={hospitals}
          requests={requests}
          notifications={notifications}
          filters={filters}
          setFilters={setFilters}
          onLogout={handleLogout}
          onOpenEmergency={handleOpenEmergency}
        />
      )}

      {userProfile?.role === 'hospital' && (
        <HospitalDashboard
          userProfile={userProfile}
          hospitals={hospitals}
          ambulances={ambulances}
          requests={requests}
          notifications={notifications}
          onLogout={handleLogout}
        />
      )}

      {userProfile?.role === 'ambulance' && (
        <AmbulanceDashboard
          userProfile={userProfile}
          ambulances={ambulances}
          requests={requests}
          notifications={notifications}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
