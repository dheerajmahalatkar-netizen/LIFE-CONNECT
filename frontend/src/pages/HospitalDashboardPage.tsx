import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Brain,
  Building2,
  CheckCircle2,
  ClipboardList,
  Clock,
  LayoutDashboard,
  MapPin,
  PlusCircle,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { PortalLayout, NavItem } from '../layouts/PortalLayout';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../services/api';
import { ConfirmModal } from '../components/ConfirmModal';
import { ExploreMapPage } from './ExploreMapPage';

export const HospitalDashboardPage: React.FC<{
  tab?: 'overview' | 'create' | 'monitoring' | 'ai-matching' | 'patients' | 'explore';
}> = ({ tab = 'overview' }) => {
  const { t } = useLanguage();
  const { lastWsEvent } = useAuth();
  const qc = useQueryClient();

  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    id: string;
    status: string;
    title: string;
    description: string;
    tone: 'danger' | 'primary';
  }>({ open: false, id: '', status: '', title: '', description: '', tone: 'primary' });

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['hospital-overview'],
    queryFn: () => apiFetch<any>('/hospitals/overview'),
  });

  const { data: emergenciesData, isLoading: emergenciesLoading } = useQuery({
    queryKey: ['hospital-emergencies'],
    queryFn: () => apiFetch<{ items: any[] }>('/emergencies'),
  });

  const { data: analyticsData } = useQuery({
    queryKey: ['analytics-summary'],
    queryFn: () => apiFetch<any>('/analytics/summary'),
    enabled: tab === 'overview',
  });

  const { data: patientsData, isLoading: patientsLoading } = useQuery({
    queryKey: ['hospital-patients'],
    queryFn: () => apiFetch<{ items: any[] }>('/hospitals/patients'),
    enabled: tab === 'patients',
  });

  useEffect(() => {
    if (lastWsEvent) {
      qc.invalidateQueries({ queryKey: ['hospital-overview'] });
      qc.invalidateQueries({ queryKey: ['hospital-emergencies'] });
      qc.invalidateQueries({ queryKey: ['analytics-summary'] });
    }
  }, [lastWsEvent, qc]);

  const [emForm, setEmForm] = useState({
    blood_group: 'O-',
    blood_component: 'Packed RBC',
    units_required: 2,
    urgency_level: 'CRITICAL',
    required_by: new Date(Date.now() + 6 * 3600 * 1000).toISOString().slice(0, 16),
    patient_reference_id: '',
    clinical_notes: '',
    publish_immediately: true,
  });

  const createEmergency = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/emergencies', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          required_by: new Date(payload.required_by).toISOString(),
        }),
      }),
    onSuccess: (res: any) => {
      setActionError('');
      setActionSuccess(`Emergency ${res.request_code} created (${res.status}).`);
      qc.invalidateQueries({ queryKey: ['hospital-emergencies'] });
      qc.invalidateQueries({ queryKey: ['hospital-overview'] });
      setEmForm((prev) => ({ ...prev, patient_reference_id: '', clinical_notes: '' }));
    },
    onError: (err: any) => {
      setActionSuccess('');
      setActionError(err.message || 'Failed to create emergency request.');
    },
  });

  const updateStatus = useMutation({
    mutationFn: ({ id, status, is_escalated }: { id: string; status: string; is_escalated?: boolean }) =>
      apiFetch(`/emergencies/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, is_escalated }),
      }),
    onSuccess: () => {
      setActionError('');
      setActionSuccess('Emergency status updated.');
      setConfirmState((prev) => ({ ...prev, open: false }));
      qc.invalidateQueries({ queryKey: ['hospital-emergencies'] });
      qc.invalidateQueries({ queryKey: ['hospital-overview'] });
    },
    onError: (err: any) => {
      setConfirmState((prev) => ({ ...prev, open: false }));
      setActionError(err.message || 'Could not update emergency status.');
    },
  });

  const emergencies = emergenciesData?.items || [];
  const [selectedEmId, setSelectedEmId] = useState('');
  const activeEmId = selectedEmId || emergencies[0]?.id || '';

  const { data: matchResult, isFetching: matchFetching, refetch: runMatching } = useQuery({
    queryKey: ['ai-matching', activeEmId],
    queryFn: () =>
      apiFetch<any>('/ai/matching', {
        method: 'POST',
        body: JSON.stringify({ emergency_id: activeEmId, max_distance_km: 50 }),
      }),
    enabled: tab === 'ai-matching' && !!activeEmId,
  });

  const [patForm, setPatForm] = useState({
    patient_reference_id: '',
    blood_group: 'O+',
    blood_component: 'Whole Blood',
    clinical_notes: '',
  });
  const createPatient = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/hospitals/patients', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setActionError('');
      setActionSuccess('Patient record added.');
      qc.invalidateQueries({ queryKey: ['hospital-patients'] });
      setPatForm({ patient_reference_id: '', blood_group: 'O+', blood_component: 'Whole Blood', clinical_notes: '' });
    },
    onError: (err: any) => {
      setActionSuccess('');
      setActionError(err.message || 'Failed to add patient record.');
    },
  });

  const navItems: NavItem[] = [
    { to: '/hospital', label: t('overview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/hospital/create', label: t('createEmergency'), icon: <PlusCircle className="w-4 h-4" /> },
    {
      to: '/hospital/monitoring',
      label: t('emergencyMonitoring'),
      icon: <Activity className="w-4 h-4" />,
      badge: overview?.metrics?.active_emergency_requests || 0,
    },
    { to: '/hospital/ai-matching', label: t('aiMatching'), icon: <Brain className="w-4 h-4" /> },
    { to: '/hospital/patients', label: t('patientRecords'), icon: <ClipboardList className="w-4 h-4" /> },
    { to: '/hospital/explore', label: t('explore'), icon: <MapPin className="w-4 h-4" /> },
  ];

  const metrics = overview?.metrics || {};
  const isVerified = overview?.hospital?.verification_status === 'VERIFIED';

  return (
    <PortalLayout portalTitle="Hospital Portal" navItems={navItems}>
      {actionError && (
        <div className="p-3.5 rounded-xl bg-critical-container text-on-critical-container text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-success-container text-on-success-container text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {tab === 'explore' ? (
        <ExploreMapPage />
      ) : tab === 'create' ? (
        <motion.form
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            createEmergency.mutate(emForm);
          }}
          className="lc-card p-6 max-w-2xl space-y-5"
        >
          <div className="border-b border-outline pb-3">
            <h2 className="text-lg font-bold text-on-surface">{t('createEmergency')}</h2>
            <p className="text-xs text-secondary-text mt-0.5">
              Publish a verified hospital blood request to nearby compatible donors and blood banks.
            </p>
          </div>

          {!isVerified && overview && (
            <div className="p-3 rounded-xl bg-warning-container text-on-warning-container text-xs font-medium">
              Institution verification is <strong>{overview.hospital?.verification_status}</strong>. Only verified hospitals can publish live emergency requests.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Blood Group</label>
              <select
                value={emForm.blood_group}
                onChange={(e) => setEmForm({ ...emForm, blood_group: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm bg-surface focus:outline-none focus:border-primary"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Blood Component</label>
              <select
                value={emForm.blood_component}
                onChange={(e) => setEmForm({ ...emForm, blood_component: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm bg-surface focus:outline-none focus:border-primary"
              >
                {['Whole Blood', 'Packed RBC', 'Platelets', 'Plasma'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Units Required</label>
              <input
                type="number"
                min={1}
                max={20}
                value={emForm.units_required}
                onChange={(e) => setEmForm({ ...emForm, units_required: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Urgency Level</label>
              <select
                value={emForm.urgency_level}
                onChange={(e) => setEmForm({ ...emForm, urgency_level: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm bg-surface focus:outline-none focus:border-primary"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MODERATE">MODERATE</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Required By</label>
              <input
                type="datetime-local"
                value={emForm.required_by}
                onChange={(e) => setEmForm({ ...emForm, required_by: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-on-surface mb-1">Patient Reference ID</label>
              <input
                required
                placeholder="PAT-BLR-5001"
                value={emForm.patient_reference_id}
                onChange={(e) => setEmForm({ ...emForm, patient_reference_id: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline text-sm focus:outline-none focus:border-primary"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface mb-1">
              Restricted Clinical Notes (Hospital/Blood Bank only)
            </label>
            <textarea
              rows={2}
              value={emForm.clinical_notes}
              onChange={(e) => setEmForm({ ...emForm, clinical_notes: e.target.value })}
              placeholder="Surgical prep, crossmatch instructions..."
              className="w-full px-3.5 py-2 rounded-xl border border-outline text-sm focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit"
            disabled={createEmergency.isPending}
            className="px-6 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:bg-deep-burgundy transition-colors disabled:opacity-60"
          >
            {createEmergency.isPending ? t('loading') : 'Publish Emergency Request'}
          </button>
        </motion.form>
      ) : tab === 'monitoring' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-on-surface">{t('emergencyMonitoring')}</h2>
              <p className="text-xs text-secondary-text">Real-time emergency lifecycle: CREATED → PUBLISHED → CONFIRMED → FULFILLED</p>
            </div>
            <Link
              to="/hospital/create"
              className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy transition-colors"
            >
              + New Request
            </Link>
          </div>

          {emergenciesLoading ? (
            <div className="space-y-3">
              <div className="h-28 rounded-2xl bg-surface-container animate-pulse" />
              <div className="h-28 rounded-2xl bg-surface-container animate-pulse" />
            </div>
          ) : emergencies.length === 0 ? (
            <div className="lc-card p-8 text-center text-sm text-secondary-text">
              No emergency requests found. Create one to coordinate donors and blood banks.
            </div>
          ) : (
            <div className="space-y-3">
              {emergencies.map((em) => (
                <div key={em.id} className="lc-card lc-card-interactive p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-on-surface">{em.request_code}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-soft-blush text-on-soft-blush font-bold text-xs">
                        {em.blood_group}
                      </span>
                      <span className="text-xs text-secondary-text">
                        {em.units_confirmed}/{em.units_required} units confirmed · {em.blood_component}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {em.is_escalated && (
                        <span className="px-2.5 py-0.5 rounded-full bg-critical text-on-critical text-[11px] font-semibold">
                          ESCALATED
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-surface-container text-xs font-semibold text-on-surface">
                        {em.status}
                      </span>
                    </div>
                  </div>

                  {em.donor_responses?.length > 0 && (
                    <div className="text-xs text-on-surface-variant bg-warm-background border border-outline p-2.5 rounded-xl">
                      <strong>Donor Responses:</strong>{' '}
                      {em.donor_responses.map((r: any) => `${r.donor_name} (${r.blood_group}: ${r.status})`).join(', ')}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {em.status === 'CREATED' && (
                      <button
                        type="button"
                        onClick={() => updateStatus.mutate({ id: em.id, status: 'PUBLISHED' })}
                        className="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold"
                      >
                        Publish
                      </button>
                    )}
                    {(em.status === 'PUBLISHED' || em.status === 'RESPONSES_RECEIVED') && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateStatus.mutate({ id: em.id, status: 'CONFIRMED' })}
                          className="px-3.5 py-1.5 rounded-xl bg-info text-on-info text-xs font-semibold"
                        >
                          Confirm Units
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus.mutate({ id: em.id, status: em.status, is_escalated: true })}
                          className="px-3.5 py-1.5 rounded-xl bg-warning-container text-on-warning-container text-xs font-semibold flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Escalate
                        </button>
                      </>
                    )}
                    {em.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            id: em.id,
                            status: 'FULFILLED',
                            title: `Mark ${em.request_code} Fulfilled?`,
                            description: 'Confirm that all required blood units have been received and crossmatched.',
                            tone: 'primary',
                          })
                        }
                        className="px-3.5 py-1.5 rounded-xl bg-success text-on-success text-xs font-semibold"
                      >
                        Mark Fulfilled
                      </button>
                    )}
                    {!['FULFILLED', 'CANCELLED', 'EXPIRED'].includes(em.status) && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            id: em.id,
                            status: 'CANCELLED',
                            title: `Cancel ${em.request_code}?`,
                            description: 'This will close the emergency request and stop donor notifications.',
                            tone: 'danger',
                          })
                        }
                        className="px-3.5 py-1.5 rounded-xl border border-outline text-xs font-semibold text-critical hover:bg-critical-container"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'ai-matching' ? (
        <div className="space-y-4">
          <div className="lc-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Brain className="w-5 h-5 text-primary" />
                {t('aiMatching')}
              </h2>
              <p className="text-xs text-secondary-text">
                Transparent ABO/Rh compatibility + distance + readiness ranking
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeEmId}
                onChange={(e) => setSelectedEmId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-outline text-xs font-semibold bg-surface"
              >
                {emergencies.map((em) => (
                  <option key={em.id} value={em.id}>
                    {em.request_code} ({em.blood_group} · {em.blood_component})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!activeEmId || matchFetching}
                onClick={() => runMatching()}
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy disabled:opacity-50"
              >
                {matchFetching ? 'Ranking...' : 'Run Match'}
              </button>
            </div>
          </div>

          {matchResult && (
            <>
              <div className="p-3.5 rounded-xl bg-info-container text-on-info-container text-xs font-medium">
                {matchResult.clinical_disclaimer}
              </div>
              {matchResult.candidates.length === 0 ? (
                <div className="lc-card p-8 text-center text-sm text-secondary-text">
                  No available compatible donors found within 50 km for this request.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {matchResult.candidates.map((c: any) => (
                    <div key={c.donor_id} className="lc-card lc-card-interactive p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-soft-blush text-on-soft-blush font-bold text-xs">
                            {c.blood_group}
                          </span>
                          <h3 className="font-semibold text-sm text-on-surface">{c.donor_name}</h3>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-lg bg-surface-container font-mono text-xs font-bold text-primary">
                          Score {c.match_score}
                        </span>
                      </div>
                      <p className="text-xs text-secondary-text">
                        {c.locality}, {c.city} {c.approx_distance_km !== null ? `· ~${c.approx_distance_km} km` : ''}
                      </p>
                      <ul className="text-xs text-on-surface-variant list-disc list-inside space-y-0.5">
                        {c.match_reasons.map((r: string, i: number) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                      <div className="flex items-center justify-between pt-1.5 border-t border-outline text-[11px] font-semibold">
                        <span className="text-success">Available</span>
                        <span className="text-on-surface-variant">Response: {c.response_status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      ) : tab === 'patients' ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-warning-container text-on-warning-container text-xs font-medium flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>Restricted Module: Patient records are strictly isolated to authorised hospital staff.</span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPatient.mutate(patForm);
            }}
            className="lc-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <input
              required
              placeholder="Patient Ref ID"
              value={patForm.patient_reference_id}
              onChange={(e) => setPatForm({ ...patForm, patient_reference_id: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <select
              value={patForm.blood_group}
              onChange={(e) => setPatForm({ ...patForm, blood_group: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs bg-surface"
            >
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
            <input
              placeholder="Clinical notes"
              value={patForm.clinical_notes}
              onChange={(e) => setPatForm({ ...patForm, clinical_notes: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <button
              type="submit"
              disabled={createPatient.isPending}
              className="py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy"
            >
              {createPatient.isPending ? 'Saving...' : 'Add Record'}
            </button>
          </form>

          <div className="lc-card overflow-x-auto">
            {patientsLoading ? (
              <div className="p-6 text-center text-xs text-secondary-text">{t('loading')}</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container text-on-surface-variant">
                  <tr>
                    <th className="p-3.5">Reference ID</th>
                    <th className="p-3.5">Blood Group</th>
                    <th className="p-3.5">Component</th>
                    <th className="p-3.5">Clinical Notes</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {(patientsData?.items || []).map((p) => (
                    <tr key={p.id} className="hover:bg-warm-background">
                      <td className="p-3.5 font-mono font-semibold">{p.patient_reference_id}</td>
                      <td className="p-3.5 font-bold text-primary">{p.blood_group}</td>
                      <td className="p-3.5">{p.blood_component}</td>
                      <td className="p-3.5">{p.clinical_notes || '—'}</td>
                      <td className="p-3.5">
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-semibold">
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* OVERVIEW */
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          <div className="lc-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-soft-blush text-on-soft-blush flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold text-on-surface">
                    {overview?.hospital?.name || 'Hospital Portal'}
                  </h1>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      isVerified
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {overview?.hospital?.verification_status || 'PENDING'}
                  </span>
                </div>
                <p className="text-xs text-secondary-text mt-0.5">{overview?.hospital?.city}, Karnataka</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                to="/hospital/create"
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy transition-colors"
              >
                + {t('createEmergency')}
              </Link>
              <Link
                to="/hospital/ai-matching"
                className="px-4 py-2 rounded-xl bg-soft-blush text-on-soft-blush text-xs font-semibold hover:bg-primary hover:text-on-primary transition-colors"
              >
                {t('aiMatching')}
              </Link>
            </div>
          </div>

          {overviewLoading ? (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-24 rounded-2xl bg-surface-container animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { label: 'Active Emergencies', value: metrics.active_emergency_requests ?? 0, icon: <Activity className="w-4 h-4 text-critical" />, bg: 'bg-critical-container' },
                { label: 'Available Donors', value: metrics.available_donors ?? 0, icon: <Users className="w-4 h-4 text-success" />, bg: 'bg-success-container' },
                { label: 'Registered Donors', value: metrics.total_registered_donors ?? 0, icon: <Users className="w-4 h-4 text-primary" />, bg: 'bg-soft-blush' },
                { label: 'Completed Requests', value: metrics.completed_requests ?? 0, icon: <CheckCircle2 className="w-4 h-4 text-success" />, bg: 'bg-success-container' },
                { label: 'Pending Responses', value: metrics.pending_responses ?? 0, icon: <Clock className="w-4 h-4 text-warning" />, bg: 'bg-warning-container' },
                { label: 'Blood Bank Partners', value: metrics.blood_bank_partners ?? 0, icon: <Building2 className="w-4 h-4 text-info" />, bg: 'bg-info-container' },
              ].map((stat) => (
                <div key={stat.label} className="lc-card lc-card-interactive p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-secondary-text font-medium">{stat.label}</span>
                    <p className="text-2xl font-bold text-on-surface mt-1 tabular-nums">{stat.value}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center shrink-0`}>
                    {stat.icon}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Charts */}
          {analyticsData && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="lc-card p-4 space-y-3">
                <h3 className="text-sm font-bold text-on-surface">Registered Donors by Blood Group</h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsData.donors_by_blood_group || []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DEE2EF" />
                      <XAxis dataKey="blood_group" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#C6283D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lc-card p-4 space-y-3">
                <h3 className="text-sm font-bold text-on-surface">Recent Emergency Requests</h3>
                <div className="space-y-2.5">
                  {emergencies.slice(0, 4).map((em) => (
                    <div key={em.id} className="p-3 rounded-xl bg-warm-background border border-outline flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-bold text-on-surface">{em.request_code}</span>
                        <span className="mx-2 font-bold text-primary">{em.blood_group}</span>
                        <span className="text-secondary-text">{em.units_confirmed}/{em.units_required}u</span>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-surface border border-outline font-semibold">
                        {em.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        tone={confirmState.tone}
        loading={updateStatus.isPending}
        onConfirm={() => updateStatus.mutate({ id: confirmState.id, status: confirmState.status })}
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </PortalLayout>
  );
};
