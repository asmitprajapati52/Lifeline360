import React, { useEffect, useState } from 'react';
import { Heart, User, Mail, Lock, Shield, Phone, Building2, Activity, AlertCircle } from 'lucide-react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  createUserProfile,
  getUserProfile,
  getHospitals,
  getAmbulances,
} from '../services/firestoreService';

export default function LoginPage({ onAuthenticated }) {
  const [isRegister, setIsRegister] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [hospitals, setHospitals] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [loginData, setLoginData] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    role: 'public',
    hospitalId: '',
    ambulanceId: '',
  });

  // Load real hospitals and ambulances from Firestore for role linkage during registration
  useEffect(() => {
    if (!isRegister) return;
    let active = true;
    Promise.all([getHospitals(), getAmbulances()])
      .then(([hList, aList]) => {
        if (!active) return;
        setHospitals(hList);
        setAmbulances(aList);
      })
      .catch((err) => {
        console.error('Failed to load hospitals/ambulances for registration:', err);
      });
    return () => {
      active = false;
    };
  }, [isRegister]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!loginData.email.trim() || !loginData.password) {
      setError('Please enter your email and password.');
      return;
    }

    if (isRegister) {
      if (!loginData.fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (loginData.password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (loginData.role === 'hospital' && !loginData.hospitalId) {
        setError('Please select the hospital linked to this admin account.');
        return;
      }
      if (loginData.role === 'ambulance' && !loginData.ambulanceId) {
        setError('Please select the ambulance vehicle linked to this driver account.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        const cred = await createUserWithEmailAndPassword(
          auth,
          loginData.email.trim(),
          loginData.password
        );
        const profile = await createUserProfile({
          uid: cred.user.uid,
          email: loginData.email.trim(),
          fullName: loginData.fullName.trim(),
          phone: loginData.phone.trim(),
          role: loginData.role,
          hospitalId: loginData.role === 'hospital' ? loginData.hospitalId : null,
          ambulanceId: loginData.role === 'ambulance' ? loginData.ambulanceId : null,
        });
        onAuthenticated(profile);
      } else {
        const cred = await signInWithEmailAndPassword(
          auth,
          loginData.email.trim(),
          loginData.password
        );
        let profile = await getUserProfile(cred.user.uid);
        // Legacy accounts created before role profiles existed get defaulted safely to 'public'
        if (!profile) {
          profile = await createUserProfile({
            uid: cred.user.uid,
            email: cred.user.email,
            fullName: cred.user.displayName || cred.user.email.split('@')[0],
            phone: '',
            role: 'public',
          });
        }
        onAuthenticated(profile);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 via-purple-600 to-pink-600 flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0">
        <div className="absolute top-20 left-20 w-72 h-72 bg-white rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob"></div>
        <div className="absolute top-40 right-20 w-72 h-72 bg-pink-300 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-2000"></div>
        <div className="absolute bottom-20 left-40 w-72 h-72 bg-purple-300 rounded-full mix-blend-multiply filter blur-xl opacity-10 animate-blob animation-delay-4000"></div>
      </div>

      <div className="bg-white/10 backdrop-blur-2xl rounded-3xl shadow-2xl w-full max-w-md p-8 sm:p-10 relative z-10 border border-white/20 max-h-[95vh] overflow-y-auto">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 bg-gradient-to-br from-red-500 via-pink-500 to-rose-500 rounded-3xl mb-5 shadow-2xl transform hover:rotate-6 transition-transform duration-300">
            <Heart className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
          </div>
          <h1 className="text-4xl sm:text-5xl font-black text-white mb-2 drop-shadow-lg">LifeLine360</h1>
          <div className="flex items-center justify-center gap-2 text-white/90">
            <Shield className="w-5 h-5" />
            <p className="text-base sm:text-lg font-semibold">Saving Lives, One Click Away</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-sm font-bold text-white/90 mb-1.5">Full Name *</label>
                <div className="relative">
                  <User className="absolute left-4 top-4 w-5 h-5 text-white/60" />
                  <input
                    type="text"
                    value={loginData.fullName}
                    onChange={(e) => setLoginData({ ...loginData, fullName: e.target.value })}
                    className="w-full pl-12 pr-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white placeholder-white/50 focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                    placeholder="Full Name"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-white/90 mb-1.5">Contact Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-4 w-5 h-5 text-white/60" />
                  <input
                    type="tel"
                    value={loginData.phone}
                    onChange={(e) => setLoginData({ ...loginData, phone: e.target.value })}
                    className="w-full pl-12 pr-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white placeholder-white/50 focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                    placeholder="+91 9876543210"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-bold text-white/90 mb-1.5">Email Address *</label>
            <div className="relative">
              <Mail className="absolute left-4 top-4 w-5 h-5 text-white/60" />
              <input
                type="email"
                value={loginData.email}
                onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                className="w-full pl-12 pr-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white placeholder-white/50 focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                placeholder="your@email.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-white/90 mb-1.5">Password *</label>
            <div className="relative">
              <Lock className="absolute left-4 top-4 w-5 h-5 text-white/60" />
              <input
                type="password"
                value={loginData.password}
                onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                className="w-full pl-12 pr-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white placeholder-white/50 focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                placeholder="••••••••"
              />
            </div>
          </div>

          {isRegister && (
            <>
              <div>
                <label className="block text-sm font-bold text-white/90 mb-1.5">Account Role *</label>
                <select
                  value={loginData.role}
                  onChange={(e) =>
                    setLoginData({
                      ...loginData,
                      role: e.target.value,
                      hospitalId: '',
                      ambulanceId: '',
                    })
                  }
                  className="w-full px-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white font-semibold focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                >
                  <option value="public" className="bg-purple-700 text-white">👥 Public User</option>
                  <option value="hospital" className="bg-purple-700 text-white">🏥 Hospital Admin</option>
                  <option value="ambulance" className="bg-purple-700 text-white">🚑 Ambulance Driver</option>
                </select>
              </div>

              {loginData.role === 'hospital' && (
                <div>
                  <label className="block text-sm font-bold text-white/90 mb-1.5 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4" /> Select Linked Hospital *
                  </label>
                  <select
                    value={loginData.hospitalId}
                    onChange={(e) => setLoginData({ ...loginData, hospitalId: e.target.value })}
                    className="w-full px-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white font-semibold focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                  >
                    <option value="" className="bg-purple-700 text-white">Choose Hospital...</option>
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id} className="bg-purple-700 text-white">
                        {h.name} ({h.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {loginData.role === 'ambulance' && (
                <div>
                  <label className="block text-sm font-bold text-white/90 mb-1.5 flex items-center gap-1.5">
                    <Activity className="w-4 h-4" /> Select Linked Ambulance *
                  </label>
                  <select
                    value={loginData.ambulanceId}
                    onChange={(e) => setLoginData({ ...loginData, ambulanceId: e.target.value })}
                    className="w-full px-4 py-3.5 bg-white/20 backdrop-blur-xl border-2 border-white/30 rounded-2xl text-white font-semibold focus:ring-2 focus:ring-white/50 focus:border-white/50 transition"
                  >
                    <option value="" className="bg-purple-700 text-white">Choose Ambulance...</option>
                    {ambulances.map((a) => (
                      <option key={a.id} value={a.id} className="bg-purple-700 text-white">
                        {a.vehicleNo} — {a.driver} ({a.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {!isRegister && (
            <p className="text-xs text-white/80 font-semibold text-center bg-white/10 rounded-xl px-3 py-2">
              Your dashboard is loaded automatically from your verified account role.
            </p>
          )}

          {error && (
            <div className="p-3 bg-red-500/80 border border-white/40 rounded-2xl text-white text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-gradient-to-r from-pink-500 via-red-500 to-rose-500 text-white py-4 rounded-2xl font-black text-lg shadow-2xl hover:shadow-pink-500/50 hover:scale-105 transition-all transform duration-300 disabled:opacity-60 disabled:scale-100"
          >
            {submitting
              ? 'Please wait...'
              : isRegister
              ? '✨ Create Account'
              : '🚀 Access Dashboard'}
          </button>
        </form>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError('');
            }}
            className="text-white/90 hover:text-white font-bold text-sm"
          >
            {isRegister ? '← Already have an account?' : 'New here? Create account →'}
          </button>
        </div>
      </div>
    </div>
  );
}
