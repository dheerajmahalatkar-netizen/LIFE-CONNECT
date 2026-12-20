import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Calendar,
  Droplets,
  HeartPulse,
  Home,
  LocateFixed,
  MapPin,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { PortalLayout, NavItem } from '../layouts/PortalLayout';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../services/api';
import { useLiveLocation } from '../hooks/useLiveLocation';
import { ExploreMapPage } from './ExploreMapPage';

export const DonorDashboardPage: React.FC<{ tab?: 'home' | 'explore' | 'requests' | 'history' | 'profile' }> = ({
  tab = 'home',
}) => {
  const { t } = useLanguage();
  const { lastWsEvent } = useAuth();
  const qc = useQueryClient();

  const liveLoc = useLiveLocation({ syncDonorProfile: true, autoStart: true });

  const [bgFilter, setBgFilter] = useState('');
  const [distFilter, setDistFilter] = useState(50);
  const [profileMsg, setProfileMsg] = useState('');
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const { data: donor, isLoading } = useQuery({
    queryKey: ['donor-me'],
    queryFn: () => apiFetch<any>('/donors/me'),
  });

  const { data: emergenciesData } = useQuery({
    queryKey: ['donor-emergencies', bgFilter, distFilter, liveLoc.coords[0].toFixed(2)],
    queryFn: () =>
      apiFetch<{ items: any[] }>(
        `/donors/emergencies?max_distance_km=${distFilter}${bgFilter ? `&blood_group=${encodeURIComponent(bgFilter)}` : ''}`
      ),
  });

  const { data: campsData } = useQuery({
    queryKey: ['camps-directory'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/camps'),
  });

  useEffect(() => {
    if (lastWsEvent) {
      qc.invalidateQueries({ queryKey: ['donor-emergencies'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    }
  }, [lastWsEvent, qc]);

  const toggleAvailability = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/donors/me/availability', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['donor-me'] }),
  });

  const respondEmergency = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACCEPTED' | 'DECLINED' }) =>
      apiFetch(`/donors/emergencies/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['donor-emergencies'] }),
  });

  const registerCamp = useMutation({
    mutationFn: (campId: string) => apiFetch(`/ngos/camps/${campId}/register`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['camps-directory'] }),
  });

  const [profileForm, setProfileForm] = useState<any>({});
  useEffect(() => {
    if (donor) {
      setProfileForm({
        full_name: donor.full_name,
        city: donor.city,
        locality: donor.locality || '',
        weight_kg: donor.weight_kg || 65,
        height_cm: donor.height_cm || 170,
        medical_conditions: donor.medical_conditions || '',
        share_location: donor.share_location,
        notify_sms: donor.notify_sms,
        notify_push: donor.notify_push,
      });
    }
  }, [donor]);

  const updateProfile = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/donors/me/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['donor-me'] });
      setProfileMsg('Profile saved.');
    },
  });

  const navItems: NavItem[] = [
    { to: '/donor', label: t('overview'), icon: <Home className="w-5 h-5" /> },
    { to: '/donor/explore', label: t('explore'), icon: <MapPin className="w-5 h-5" /> },
    { to: '/donor/requests', label: t('requests'), icon: <HeartPulse className="w-5 h-5" /> },
    { to: '/donor/history', label: t('history'), icon: <Calendar className="w-5 h-5" /> },
    { to: '/donor/profile', label: t('profile'), icon: <UserIcon className="w-5 h-5" /> },
  ];

  const emergencies = emergenciesData?.items || [];
  const camps = campsData?.items || [];

  return (
    <PortalLayout portalTitle="Donor" navItems={navItems} mobileBottomNav>
      {isLoading ? (
        <div className="space-y-3">
          <div className="h-36 rounded-2xl bg-surface-container animate-pulse" />
          <div className="h-28 rounded-2xl bg-surface-container animate-pulse" />
        </div>
      ) : tab === 'explore' ? (
        <ExploreMapPage />
      ) : tab === 'requests' ? (
        <div className="space-y-4">
          <div className="lc-card p-4 space-y-3">
            <h2 className="text-base font-bold text-on-surface">{t('nearbyEmergencies')}</h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={bgFilter}
                onChange={(e) => setBgFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-outline text-xs font-semibold bg-surface"
              >
                <option value="">All Blood Groups</option>
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
              <select
                value={distFilter}
                onChange={(e) => setDistFilter(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-outline text-xs font-semibold bg-surface"
              >
                <option value={15}>Within 15 km</option>
                <option value={50}>Within 50 km</option>
                <option value={250}>All Karnataka</option>
              </select>
            </div>
          </div>

          {emergencies.length === 0 ? (
            <div className="lc-card p-6 text-center text-sm text-secondary-text">
              No matching emergency requests right now.
            </div>
          ) : (
            emergencies.map((em) => (
              <div key={em.id} className="lc-card lc-card-interactive p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-soft-blush text-on-soft-blush font-bold text-xs">
                        {em.blood_group}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          em.urgency_level === 'CRITICAL'
                            ? 'bg-critical-container text-on-critical-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {em.urgency_level}
                      </span>
                      <span className="font-mono text-[11px] text-secondary-text">{em.request_code}</span>
                    </div>
                    <h3 className="font-semibold text-sm mt-1.5">{em.hospital_name}</h3>
                    <p className="text-xs text-secondary-text">
                      {em.city} · ~{em.distance_km} km away · {em.units_required} unit(s) {em.blood_component}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-surface-container text-on-surface-variant">
                    {em.status}
                  </span>
                </div>

                {em.status !== 'FULFILLED' && em.status !== 'CANCELLED' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={respondEmergency.isPending}
                      onClick={() => respondEmergency.mutate({ id: em.id, status: 'ACCEPTED' })}
                      className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        em.my_response_status === 'ACCEPTED'
                          ? 'bg-success text-on-success'
                          : 'bg-primary text-on-primary hover:bg-deep-burgundy'
                      }`}
                    >
                      {em.my_response_status === 'ACCEPTED' ? t('accepted') : t('acceptRequest')}
                    </button>
                    <button
                      type="button"
                      disabled={respondEmergency.isPending}
                      onClick={() => respondEmergency.mutate({ id: em.id, status: 'DECLINED' })}
                      className="px-4 py-2 rounded-xl border border-outline text-xs font-semibold hover:bg-surface-container"
                    >
                      {em.my_response_status === 'DECLINED' ? t('declined') : t('declineRequest')}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : tab === 'history' ? (
        <div className="space-y-4">
          <div className="lc-card p-4 space-y-2">
            <h2 className="text-base font-bold">Donation History</h2>
            <p className="text-xs text-secondary-text">
              Clinician-verified eligibility:{' '}
              <strong className={donor?.medically_verified_eligible ? 'text-success' : 'text-warning'}>
                {donor?.medically_verified_eligible ? 'Verified by Medical Officer' : 'Pending Clinical Check'}
              </strong>
            </p>
            {donor?.next_eligible_date && (
              <p className="text-xs text-on-surface-variant">
                Next eligible window: {new Date(donor.next_eligible_date).toLocaleDateString()}
              </p>
            )}
          </div>
          {(donor?.donations || []).map((d: any) => (
            <div key={d.id} className="lc-card p-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm">{d.location_name}</h3>
                <p className="text-xs text-secondary-text">
                  {d.city} · {d.blood_component} · {d.units} unit(s)
                </p>
                <p className="text-xs text-secondary-text mt-0.5">
                  {new Date(d.donation_date).toLocaleDateString()}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold">
                {d.status}
              </span>
            </div>
          ))}
        </div>
      ) : tab === 'profile' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateProfile.mutate(profileForm);
          }}
          className="lc-card p-4 space-y-3"
        >
          <h2 className="text-base font-bold">Donor Profile &amp; Preferences</h2>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              value={profileForm.full_name || ''}
              onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">City</label>
              <input
                value={profileForm.city || ''}
                onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Locality</label>
              <input
                value={profileForm.locality || ''}
                onChange={(e) => setProfileForm({ ...profileForm, locality: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold mb-1">Weight (kg)</label>
              <input
                type="number"
                value={profileForm.weight_kg || ''}
                onChange={(e) => setProfileForm({ ...profileForm, weight_kg: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Height (cm)</label>
              <input
                type="number"
                value={profileForm.height_cm || ''}
                onChange={(e) => setProfileForm({ ...profileForm, height_cm: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={!!profileForm.share_location}
              onChange={(e) => setProfileForm({ ...profileForm, share_location: e.target.checked })}
            />
            <span>Share approximate distance for nearby emergency matching</span>
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={!!profileForm.notify_push}
              onChange={(e) => setProfileForm({ ...profileForm, notify_push: e.target.checked })}
            />
            <span>Receive real-time emergency notifications</span>
          </label>
          {profileMsg && <p className="text-xs text-success font-semibold">{profileMsg}</p>}
          <button
            type="submit"
            disabled={updateProfile.isPending}
            className="w-full py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-deep-burgundy transition-colors"
          >
            {t('saveChanges')}
          </button>

          <div className="pt-4 border-t border-outline space-y-2.5">
            <h3 className="text-sm font-bold text-on-surface">Password &amp; Security</h3>
            <input
              type="password"
              placeholder="Current Password"
              value={pwForm.current_password}
              onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
            />
            <input
              type="password"
              placeholder="New Password (min 8 chars)"
              value={pwForm.new_password}
              onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-outline text-sm"
            />
            {pwError && <p className="text-xs text-critical font-semibold">{pwError}</p>}
            {pwMsg && <p className="text-xs text-success font-semibold">{pwMsg}</p>}
            <button
              type="button"
              onClick={async () => {
                setPwError('');
                setPwMsg('');
                try {
                  const res = await apiFetch<{ message: string }>('/auth/change-password', {
                    method: 'POST',
                    body: JSON.stringify(pwForm),
                  });
                  setPwMsg(res.message);
                  setPwForm({ current_password: '', new_password: '' });
                } catch (err: any) {
                  setPwError(err.message || 'Could not update password');
                }
              }}
              className="w-full py-2 rounded-xl border border-outline text-xs font-semibold hover:bg-surface-container"
            >
              Update Password
            </button>
          </div>
        </form>
      ) : (
        /* HOME TAB */
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="space-y-4"
        >
          {/* Live GPS Status Bar */}
          <div className="lc-card px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  liveLoc.status === 'live'
                    ? 'bg-success animate-pulse'
                    : liveLoc.status === 'locating'
                    ? 'bg-warning animate-pulse'
                    : 'bg-secondary-text'
                }`}
              />
              <p className="text-xs text-on-surface truncate">
                <span className="text-secondary-text">Location: </span>
                <strong>{liveLoc.addressLabel}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => liveLoc.requestOnce()}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Refresh GPS
            </button>
          </div>

          {/* Hero Blood Group & Availability Card */}
          <section className="lc-card p-5 space-y-4 bg-gradient-to-br from-surface via-surface to-soft-blush/40">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-on-surface-variant">{t('yourBloodGroup')}</span>
                <div className="flex items-center gap-2.5 mt-1.5">
                  <span className="px-4 py-1.5 rounded-2xl bg-soft-blush text-on-soft-blush border border-primary/20 font-bold text-2xl shadow-sm">
                    {donor?.blood_group}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-on-surface">{donor?.city}</p>
                    <p className="text-xs text-secondary-text">{donor?.total_donations} verified donations</p>
                  </div>
                </div>
              </div>
              <div className="text-right bg-surface px-3 py-2 rounded-xl border border-outline">
                <span className="text-[11px] font-semibold text-secondary-text block">Profile</span>
                <span className="text-base font-bold text-primary tabular-nums">
                  {donor?.profile_completion_pct || 0}%
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface border border-outline flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-on-surface flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      donor?.is_available ? 'bg-success animate-pulse' : 'bg-secondary-text'
                    }`}
                  />
                  {donor?.is_available ? t('availableToDonate') : t('pausedDonation')}
                </p>
                <p className="text-[11px] text-secondary-text mt-0.5">
                  Updated: {donor?.availability_updated_at ? new Date(donor.availability_updated_at).toLocaleString() : 'Just now'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleAvailability.mutate({ is_available: !donor?.is_available })}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                  donor?.is_available
                    ? 'bg-success text-on-success shadow-sm'
                    : 'bg-surface-container border border-outline text-on-surface'
                }`}
              >
                {donor?.is_available ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>

          {/* Nearby Emergencies Preview */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-primary" />
                {t('nearbyEmergencies')}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-soft-blush text-on-soft-blush text-xs font-semibold">
                {emergencies.length} active
              </span>
            </div>
            {emergencies.slice(0, 2).map((em) => (
              <div key={em.id} className="lc-card lc-card-interactive p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-soft-blush text-on-soft-blush font-bold text-xs">
                    {em.blood_group} · {em.units_required}u
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container text-[11px] font-semibold">
                    {em.urgency_level}
                  </span>
                </div>
                <p className="text-sm font-semibold text-on-surface">{em.hospital_name}</p>
                <p className="text-xs text-secondary-text">~{em.distance_km} km away · {em.blood_component}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => respondEmergency.mutate({ id: em.id, status: 'ACCEPTED' })}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      em.my_response_status === 'ACCEPTED'
                        ? 'bg-success text-on-success'
                        : 'bg-primary text-on-primary hover:bg-deep-burgundy'
                    }`}
                  >
                    {em.my_response_status === 'ACCEPTED' ? t('accepted') : t('acceptRequest')}
                  </button>
                  <button
                    type="button"
                    onClick={() => respondEmergency.mutate({ id: em.id, status: 'DECLINED' })}
                    className="px-3.5 py-2 rounded-xl border border-outline text-xs font-semibold hover:bg-surface-container"
                  >
                    {t('declineRequest')}
                  </button>
                </div>
              </div>
            ))}
          </section>

          {/* Upcoming Donation Camps */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-on-surface flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-primary" />
              Upcoming Donation Camps
            </h2>
            {camps.slice(0, 2).map((c) => (
              <div key={c.id} className="lc-card lc-card-interactive p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold truncate">{c.title}</h3>
                  <p className="text-xs text-secondary-text truncate">{c.venue}</p>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    {new Date(c.start_time).toLocaleDateString()} · {c.registered_donors}/{c.target_units} registered
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => registerCamp.mutate(c.id)}
                  className="px-3.5 py-1.5 rounded-xl bg-soft-blush hover:bg-primary hover:text-on-primary text-on-soft-blush text-xs font-semibold shrink-0 transition-colors"
                >
                  Join
                </button>
              </div>
            ))}
          </section>

          <div className="p-3 rounded-xl bg-info-container text-on-info-container text-[11px] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t('medicalDisclaimer')}</span>
          </div>
        </motion.div>
      )}
    </PortalLayout>
  );
};
