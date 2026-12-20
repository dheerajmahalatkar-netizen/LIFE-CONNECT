import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Building2,
  Droplets,
  HeartHandshake,
  ShieldCheck,
  UserPlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { BloodDropLogo } from '../components/BloodDropLogo';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { apiFetch } from '../services/api';
import onboarding1 from '../assets/onboarding_1.png';
import onboarding2 from '../assets/onboarding_2.png';

const DEMO_ACCOUNTS = [
  { label: 'Donor (Arjun Rao · O+)', email: 'arjun.rao@demo.lifeconnect.in', role: 'DONOR' },
  { label: 'Hospital (Manipal Hospital)', email: 'hospital@demo.lifeconnect.in', role: 'HOSPITAL' },
  { label: 'Blood Bank (Karnataka SBTC)', email: 'bloodbank@demo.lifeconnect.in', role: 'BLOOD_BANK' },
  { label: 'NGO (Jeeva Foundation)', email: 'ngo@demo.lifeconnect.in', role: 'NGO' },
];

export const AuthPage: React.FC = () => {
  const { login, setSessionFromTokenResponse } = useAuth();
  const { t, toggleLang } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register_donor' | 'register_institution'>('login');
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotMsg, setForgotMsg] = useState('');
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

  useEffect(() => {
    if (mode !== 'login' || !googleClientId || !googleBtnRef.current) return;
    const g = (window as any).google;
    if (!g?.accounts?.id) return;

    g.accounts.id.initialize({
      client_id: googleClientId,
      callback: async (response: { credential?: string }) => {
        if (!response?.credential) return;
        setError('');
        setLoading(true);
        try {
          const res = await apiFetch<any>('/auth/google', {
            method: 'POST',
            body: JSON.stringify({ id_token: response.credential }),
          });
          setSessionFromTokenResponse(res);
          redirectByRole(res.user.role);
        } catch (err: any) {
          setError(err.message || 'Google sign-in failed');
        } finally {
          setLoading(false);
        }
      },
    });
    googleBtnRef.current.innerHTML = '';
    g.accounts.id.renderButton(googleBtnRef.current, {
      theme: 'outline',
      size: 'large',
      width: '360',
      text: 'continue_with',
    });
  }, [mode, googleClientId]);

  // Donor registration state
  const [donorForm, setDonorForm] = useState({
    full_name: '',
    email: '',
    phone: '+91',
    password: '',
    blood_group: 'O+',
    age: 25,
    gender: 'Prefer not to say',
    height_cm: 170,
    weight_kg: 65,
    city: 'Bengaluru',
    locality: '',
    medical_conditions: '',
    medical_history: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    health_data_consent: false,
    privacy_policy_accepted: false,
    terms_accepted: false,
  });
  const [otpPreview, setOtpPreview] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);

  // Institution registration state
  const [instForm, setInstForm] = useState({
    full_name: '',
    email: '',
    phone: '+91',
    password: '',
    role: 'HOSPITAL' as 'HOSPITAL' | 'BLOOD_BANK' | 'NGO',
    organization_name: '',
    registration_number: '',
    license_number: '',
    address: '',
    city: 'Bengaluru',
    authorised_representative: '',
    focus_area: '',
  });

  const redirectByRole = (role: string) => {
    if (role === 'DONOR') navigate('/donor');
    else if (role === 'HOSPITAL') navigate('/hospital');
    else if (role === 'BLOOD_BANK') navigate('/blood-bank');
    else if (role === 'NGO') navigate('/ngo');
    else navigate('/donor');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      redirectByRole(user.role);
    } catch (err: any) {
      const msg = err.message || 'Sign in failed';
      setError(
        msg.includes('Invalid')
          ? `${msg}. New user? Switch to "Donor Signup" or "Institution" above to register your email.`
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError('');
    setLoading(true);
    try {
      const user = await login(demoEmail, 'LifeConnect@2026');
      redirectByRole(user.role);
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    try {
      const res = await apiFetch<{ dev_otp_preview: string }>(`/auth/otp/send?phone=${encodeURIComponent(donorForm.phone)}`, {
        method: 'POST',
      });
      setOtpPreview(res.dev_otp_preview);
    } catch (err: any) {
      setError(err.message || 'Could not generate OTP');
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    try {
      await apiFetch('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: donorForm.phone, otp_code: otpInput }),
      });
      setOtpVerified(true);
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    }
  };

  const handleDonorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/auth/register/donor', {
        method: 'POST',
        body: JSON.stringify({
          ...donorForm,
          age: Number(donorForm.age),
          height_cm: Number(donorForm.height_cm),
          weight_kg: Number(donorForm.weight_kg),
        }),
      });
      setSessionFromTokenResponse(res);
      navigate('/donor');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleInstitutionRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/auth/register/institution', {
        method: 'POST',
        body: JSON.stringify(instForm),
      });
      setSessionFromTokenResponse(res);
      redirectByRole(res.user.role);
    } catch (err: any) {
      setError(err.message || 'Institution registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-warm-background flex flex-col lg:flex-row">
      {/* Left Hero / Onboarding Panel */}
      <div className="lg:w-1/2 bg-surface border-b lg:border-b-0 lg:border-r border-outline p-6 md:p-10 flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BloodDropLogo size={42} animate />
            <div>
              <h1 className="text-xl font-bold text-on-surface">
                LIFE<span className="text-primary">Connect</span>
              </h1>
              <p className="text-xs text-secondary-text">{t('tagline')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleLang}
            className="px-3.5 py-1.5 rounded-full bg-surface-container border border-outline text-xs font-semibold hover:bg-surface-container-high"
          >
            {t('switchLang')}
          </button>
        </div>

        <div className="my-8 space-y-6 max-w-lg mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="grid grid-cols-2 gap-4"
          >
            <div className="rounded-2xl overflow-hidden border border-outline bg-soft-blush/40 p-2">
              <img src={onboarding1} alt="Karnataka Blood Network" className="w-full h-36 object-cover rounded-xl" />
            </div>
            <div className="rounded-2xl overflow-hidden border border-outline bg-soft-blush/40 p-2">
              <img src={onboarding2} alt="Hospital & Donor Coordination" className="w-full h-36 object-cover rounded-xl" />
            </div>
          </motion.div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-soft-blush text-on-soft-blush text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Karnataka Emergency Blood Network
            </span>
            <h2 className="text-2xl md:text-3xl font-bold text-on-surface tracking-tight">
              Coordinating donors, hospitals, blood banks, and NGOs in real time.
            </h2>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Verified institutional workflows, transparent AI donor matching, live blood stock tracking, and bilingual English/ಕನ್ನಡ support.
            </p>
          </div>
        </div>

        <p className="text-xs text-secondary-text">{t('medicalDisclaimer')}</p>
      </div>

      {/* Right Auth & Registration Panel */}
      <div className="lg:w-1/2 p-6 md:p-10 flex items-center justify-center">
        <div className="w-full max-w-md bg-surface rounded-2xl border border-outline p-6 shadow-sm space-y-5">
          <div className="flex gap-2 p-1 rounded-xl bg-surface-container">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'login' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              {t('login')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('register_donor'); setStep(1); setError(''); }}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register_donor' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              Donor Signup
            </button>
            <button
              type="button"
              onClick={() => { setMode('register_institution'); setError(''); }}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'register_institution' ? 'bg-surface text-on-surface shadow-sm' : 'text-on-surface-variant'
              }`}
            >
              Institution
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-critical-container text-on-critical-container text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@hospital.in"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline bg-surface text-sm focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-xs font-semibold text-on-surface">Password</label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-outline bg-surface text-sm focus:outline-none focus:border-primary"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:bg-deep-burgundy transition-colors disabled:opacity-60"
              >
                {loading ? t('loading') : t('login')}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-outline" />
                <span className="px-2.5 text-[11px] font-semibold text-secondary-text uppercase">or</span>
                <div className="flex-grow border-t border-outline" />
              </div>

              {googleClientId ? (
                <div ref={googleBtnRef} className="flex justify-center min-h-[42px]" />
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setError(
                      'Google Sign-In requires VITE_GOOGLE_CLIENT_ID on Vercel and GOOGLE_CLIENT_ID on Render. Use Donor Signup or Demo Accounts below in the meantime.'
                    )
                  }
                  className="w-full py-2.5 rounded-xl border border-outline bg-surface hover:bg-surface-container text-xs font-semibold text-on-surface flex items-center justify-center gap-2 transition-colors"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              )}

              <div className="pt-3 border-t border-outline space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-secondary-text">
                  Quick Demo Accounts (Password: LifeConnect@2026)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={loading}
                      onClick={() => handleDemoLogin(acc.email)}
                      className="text-left px-3 py-2 rounded-xl border border-outline bg-warm-background hover:bg-soft-blush/50 hover:border-primary/40 text-xs font-medium text-on-surface transition-colors"
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            </form>
          )}

          {mode === 'register_donor' && (
            <form onSubmit={handleDonorRegister} className="space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold text-secondary-text">
                <span>Step {step} of 3</span>
                <span>{step === 1 ? 'Identity & OTP' : step === 2 ? 'Health & Location' : 'Consent & Finish'}</span>
              </div>

              {step === 1 && (
                <div className="space-y-3">
                  <input
                    required
                    placeholder="Full Name"
                    value={donorForm.full_name}
                    onChange={(e) => setDonorForm({ ...donorForm, full_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email address"
                    value={donorForm.email}
                    onChange={(e) => setDonorForm({ ...donorForm, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      required
                      placeholder="+919845000000"
                      value={donorForm.phone}
                      onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-outline text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      className="px-3 py-2 rounded-xl bg-soft-blush text-on-soft-blush text-xs font-semibold shrink-0"
                    >
                      Send OTP
                    </button>
                  </div>
                  {otpPreview && (
                    <div className="p-3 rounded-xl bg-info-container text-on-info-container text-xs space-y-2 border border-info/20">
                      <p>
                        SMS gateway not connected. Use this on-screen OTP:{' '}
                        <strong className="font-mono text-sm">{otpPreview}</strong>
                      </p>
                      <div className="flex gap-2">
                        <input
                          placeholder="Enter 6-digit OTP"
                          value={otpInput}
                          onChange={(e) => setOtpInput(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg border border-outline bg-surface text-xs"
                        />
                        <button
                          type="button"
                          onClick={handleVerifyOtp}
                          className="px-3 py-1.5 rounded-lg bg-info text-on-info text-xs font-semibold"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  )}
                  {otpVerified && (
                    <p className="text-xs text-success font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Mobile number verified
                    </p>
                  )}
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder="Password (min 8 chars)"
                    value={donorForm.password}
                    onChange={(e) => setDonorForm({ ...donorForm, password: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!donorForm.full_name.trim() || !donorForm.email.includes('@') || donorForm.phone.trim().length < 10 || donorForm.password.length < 8) {
                        setError('Please enter your full name, valid email, 10+ digit mobile number, and a password (min 8 chars).');
                        return;
                      }
                      setError('');
                      setStep(2);
                    }}
                    className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold"
                  >
                    Continue
                  </button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={donorForm.blood_group}
                      onChange={(e) => setDonorForm({ ...donorForm, blood_group: e.target.value })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm bg-surface"
                    >
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={18}
                      max={65}
                      placeholder="Age"
                      value={donorForm.age}
                      onChange={(e) => setDonorForm({ ...donorForm, age: Number(e.target.value) })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      placeholder="Weight (kg)"
                      value={donorForm.weight_kg}
                      onChange={(e) => setDonorForm({ ...donorForm, weight_kg: Number(e.target.value) })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm"
                    />
                    <input
                      type="number"
                      placeholder="Height (cm)"
                      value={donorForm.height_cm}
                      onChange={(e) => setDonorForm({ ...donorForm, height_cm: Number(e.target.value) })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={donorForm.city}
                      onChange={(e) => setDonorForm({ ...donorForm, city: e.target.value })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm bg-surface"
                    >
                      {['Bengaluru', 'Mysuru', 'Mangaluru', 'Hubballi', 'Belagavi'].map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      placeholder="Locality (e.g. Indiranagar)"
                      value={donorForm.locality}
                      onChange={(e) => setDonorForm({ ...donorForm, locality: e.target.value })}
                      className="px-3 py-2.5 rounded-xl border border-outline text-sm"
                    />
                  </div>
                  <textarea
                    placeholder="Relevant medical conditions or history (optional; never auto-clears eligibility)"
                    value={donorForm.medical_conditions}
                    onChange={(e) => setDonorForm({ ...donorForm, medical_conditions: e.target.value })}
                    rows={2}
                    className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="flex-1 py-2.5 rounded-xl border border-outline text-sm font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <label className="flex items-start gap-2.5 text-xs text-on-surface">
                    <input
                      type="checkbox"
                      checked={donorForm.health_data_consent}
                      onChange={(e) => setDonorForm({ ...donorForm, health_data_consent: e.target.checked })}
                      className="mt-0.5 rounded text-primary"
                    />
                    <span>I consent to collection and use of my personal &amp; health data under DPDP guidelines for blood donation coordination.</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-on-surface">
                    <input
                      type="checkbox"
                      checked={donorForm.privacy_policy_accepted}
                      onChange={(e) => setDonorForm({ ...donorForm, privacy_policy_accepted: e.target.checked })}
                      className="mt-0.5 rounded text-primary"
                    />
                    <span>I accept the LIFEConnect Privacy Policy.</span>
                  </label>
                  <label className="flex items-start gap-2.5 text-xs text-on-surface">
                    <input
                      type="checkbox"
                      checked={donorForm.terms_accepted}
                      onChange={(e) => setDonorForm({ ...donorForm, terms_accepted: e.target.checked })}
                      className="mt-0.5 rounded text-primary"
                    />
                    <span>I accept the Terms of Service and understand clinical screening is performed by medical staff.</span>
                  </label>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="flex-1 py-2.5 rounded-xl border border-outline text-sm font-semibold"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold"
                    >
                      {loading ? t('loading') : 'Complete Registration'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {mode === 'register_institution' && (
            <form onSubmit={handleInstitutionRegister} className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'HOSPITAL', label: 'Hospital', icon: <Building2 className="w-4 h-4" /> },
                  { id: 'BLOOD_BANK', label: 'Blood Bank', icon: <Droplets className="w-4 h-4" /> },
                  { id: 'NGO', label: 'NGO', icon: <HeartHandshake className="w-4 h-4" /> },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setInstForm({ ...instForm, role: item.id as any })}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1 ${
                      instForm.role === item.id
                        ? 'bg-soft-blush border-primary text-on-soft-blush'
                        : 'border-outline text-on-surface-variant'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
              <input
                required
                placeholder="Institution Name"
                value={instForm.organization_name}
                onChange={(e) => setInstForm({ ...instForm, organization_name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Registration / Licence No."
                  value={instForm.registration_number}
                  onChange={(e) => setInstForm({ ...instForm, registration_number: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-outline text-sm"
                />
                <input
                  required
                  placeholder="City (e.g. Bengaluru)"
                  value={instForm.city}
                  onChange={(e) => setInstForm({ ...instForm, city: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-outline text-sm"
                />
              </div>
              <input
                required
                placeholder="Address"
                value={instForm.address}
                onChange={(e) => setInstForm({ ...instForm, address: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm"
              />
              <input
                required
                placeholder="Authorised Representative Name"
                value={instForm.authorised_representative}
                onChange={(e) =>
                  setInstForm({
                    ...instForm,
                    authorised_representative: e.target.value,
                    full_name: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="email"
                  required
                  placeholder="Official Email"
                  value={instForm.email}
                  onChange={(e) => setInstForm({ ...instForm, email: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-outline text-sm"
                />
                <input
                  required
                  placeholder="Phone"
                  value={instForm.phone}
                  onChange={(e) => setInstForm({ ...instForm, phone: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-outline text-sm"
                />
              </div>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password (min 8 chars)"
                value={instForm.password}
                onChange={(e) => setInstForm({ ...instForm, password: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm"
              />
              <p className="text-[11px] text-secondary-text">
                Institutions remain PENDING verification until reviewed by an authorised administrator.
              </p>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold flex items-center justify-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{loading ? t('loading') : 'Register Institution'}</span>
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl border border-outline p-6 w-full max-w-sm space-y-4">
            <h3 className="font-semibold text-base">Reset Password</h3>
            <input
              type="email"
              placeholder="Enter registered email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm"
            />
            {forgotMsg && <p className="text-xs text-info">{forgotMsg}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setForgotOpen(false); setForgotMsg(''); }}
                className="px-4 py-2 rounded-xl border border-outline text-xs font-semibold"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch<any>(`/auth/forgot-password?email=${encodeURIComponent(forgotEmail)}`, {
                    method: 'POST',
                  });
                  setForgotMsg(res.message);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold"
              >
                Send Reset Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
