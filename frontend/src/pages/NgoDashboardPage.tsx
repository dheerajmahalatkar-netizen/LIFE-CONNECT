import React, { useState } from 'react';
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
  AlertCircle,
  Calendar,
  CheckCircle2,
  Handshake,
  HeartHandshake,
  LayoutDashboard,
  Megaphone,
  Trash2,
  Users,
} from 'lucide-react';
import { PortalLayout, NavItem } from '../layouts/PortalLayout';
import { useLanguage } from '../contexts/LanguageContext';
import { apiFetch } from '../services/api';
import { ConfirmModal } from '../components/ConfirmModal';

export const NgoDashboardPage: React.FC<{
  tab?: 'overview' | 'camps' | 'volunteers' | 'campaigns' | 'partnerships';
}> = ({ tab = 'overview' }) => {
  const { t } = useLanguage();
  const qc = useQueryClient();

  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [volFilter, setVolFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const { data: overview, isLoading: overviewLoading } = useQuery({
    queryKey: ['ngo-overview'],
    queryFn: () => apiFetch<any>('/ngos/overview'),
  });
  const { data: camps } = useQuery({
    queryKey: ['ngo-camps'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/camps'),
  });
  const { data: volunteers } = useQuery({
    queryKey: ['ngo-volunteers'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/volunteers'),
  });
  const { data: campaigns } = useQuery({
    queryKey: ['ngo-campaigns'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/campaigns'),
  });
  const { data: partnerships } = useQuery({
    queryKey: ['ngo-partnerships'],
    queryFn: () => apiFetch<{ items: any[] }>('/ngos/partnerships'),
  });
  const { data: hospitals } = useQuery({
    queryKey: ['hospitals-directory'],
    queryFn: () => apiFetch<{ items: any[] }>('/hospitals/directory'),
    enabled: tab === 'partnerships',
  });

  const [campForm, setCampForm] = useState({
    title: '',
    venue: '',
    city: 'Bengaluru',
    target_units: 60,
    start_time: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
    end_time: new Date(Date.now() + 3 * 86400000 + 6 * 3600000).toISOString().slice(0, 16),
  });

  const createCamp = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/ngos/camps', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          start_time: new Date(payload.start_time).toISOString(),
          end_time: new Date(payload.end_time).toISOString(),
        }),
      }),
    onSuccess: (res: any) => {
      setActionError('');
      setActionSuccess(`Camp "${res.title}" scheduled.`);
      qc.invalidateQueries({ queryKey: ['ngo-camps'] });
      qc.invalidateQueries({ queryKey: ['ngo-overview'] });
      setCampForm((prev) => ({ ...prev, title: '', venue: '' }));
    },
    onError: (err: any) => setActionError(err.message || 'Could not create camp.'),
  });

  const deleteCamp = useMutation({
    mutationFn: (id: string) => apiFetch(`/ngos/camps/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteTarget(null);
      setActionSuccess('Camp removed.');
      qc.invalidateQueries({ queryKey: ['ngo-camps'] });
      qc.invalidateQueries({ queryKey: ['ngo-overview'] });
    },
    onError: (err: any) => {
      setDeleteTarget(null);
      setActionError(err.message || 'Could not delete camp.');
    },
  });

  const [volForm, setVolForm] = useState({ full_name: '', phone: '+91', city: 'Bengaluru', role_title: 'Field Coordinator' });
  const addVolunteer = useMutation({
    mutationFn: (payload: any) => apiFetch('/ngos/volunteers', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setActionError('');
      setActionSuccess('Volunteer added.');
      qc.invalidateQueries({ queryKey: ['ngo-volunteers'] });
      setVolForm({ full_name: '', phone: '+91', city: 'Bengaluru', role_title: 'Field Coordinator' });
    },
    onError: (err: any) => setActionError(err.message || 'Could not add volunteer.'),
  });

  const updateVolunteer = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/ngos/volunteers/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => {
      setActionSuccess('Volunteer status updated.');
      qc.invalidateQueries({ queryKey: ['ngo-volunteers'] });
    },
  });

  const [campaignForm, setCampaignForm] = useState({ title: '', announcement: '', city: 'Bengaluru', target_participants: 200 });
  const createCampaign = useMutation({
    mutationFn: (payload: any) => apiFetch('/ngos/campaigns', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      setActionError('');
      setActionSuccess('Campaign published.');
      qc.invalidateQueries({ queryKey: ['ngo-campaigns'] });
      setCampaignForm({ title: '', announcement: '', city: 'Bengaluru', target_participants: 200 });
    },
    onError: (err: any) => setActionError(err.message || 'Could not create campaign.'),
  });

  const requestPartnership = useMutation({
    mutationFn: (partnerId: string) =>
      apiFetch('/ngos/partnerships', {
        method: 'POST',
        body: JSON.stringify({ partner_type: 'HOSPITAL', partner_id: partnerId, notes: 'Camp coordination request' }),
      }),
    onSuccess: () => {
      setActionSuccess('Partnership request sent.');
      qc.invalidateQueries({ queryKey: ['ngo-partnerships'] });
    },
    onError: (err: any) => setActionError(err.message || 'Could not send request.'),
  });

  const updatePartnership = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/ngos/partnerships/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ngo-partnerships'] }),
  });

  const navItems: NavItem[] = [
    { to: '/ngo', label: t('overview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/ngo/camps', label: t('camps'), icon: <Calendar className="w-4 h-4" /> },
    { to: '/ngo/volunteers', label: t('volunteers'), icon: <Users className="w-4 h-4" /> },
    { to: '/ngo/campaigns', label: t('campaigns'), icon: <Megaphone className="w-4 h-4" /> },
    { to: '/ngo/partnerships', label: t('partnerships'), icon: <Handshake className="w-4 h-4" /> },
  ];

  const metrics = overview?.metrics || {};
  const campChartData = (camps?.items || []).map((c) => ({
    name: c.city,
    registered: c.registered_donors,
    target: c.target_units,
  }));
  const filteredVols = (volunteers?.items || []).filter(
    (v) => volFilter === 'ALL' || v.status === volFilter
  );

  return (
    <PortalLayout portalTitle="NGO Portal" navItems={navItems}>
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

      {tab === 'camps' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCamp.mutate(campForm);
            }}
            className="lc-card p-4 space-y-3"
          >
            <h2 className="text-base font-bold">Schedule Donation Camp</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                placeholder="Camp Title"
                value={campForm.title}
                onChange={(e) => setCampForm({ ...campForm, title: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
              <input
                required
                placeholder="Venue"
                value={campForm.venue}
                onChange={(e) => setCampForm({ ...campForm, venue: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
              <input
                required
                placeholder="City"
                value={campForm.city}
                onChange={(e) => setCampForm({ ...campForm, city: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={createCamp.isPending}
              className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy"
            >
              {createCamp.isPending ? 'Scheduling...' : 'Create Camp'}
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(camps?.items || []).map((c) => (
              <div key={c.id} className="lc-card lc-card-interactive p-4 flex justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-sm">{c.title}</h3>
                  <p className="text-xs text-secondary-text">{c.venue} · {c.city}</p>
                  <p className="text-xs mt-1.5 font-medium">
                    {c.registered_donors} / {c.target_units} units target
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({ id: c.id, title: c.title })}
                  className="p-2 rounded-lg text-critical hover:bg-critical-container self-start"
                  aria-label="Delete camp"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'volunteers' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addVolunteer.mutate(volForm);
            }}
            className="lc-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
          >
            <input
              required
              placeholder="Volunteer Name"
              value={volForm.full_name}
              onChange={(e) => setVolForm({ ...volForm, full_name: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <input
              required
              placeholder="Phone"
              value={volForm.phone}
              onChange={(e) => setVolForm({ ...volForm, phone: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <input
              required
              placeholder="City"
              value={volForm.city}
              onChange={(e) => setVolForm({ ...volForm, city: e.target.value })}
              className="px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <button type="submit" className="py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold">
              Add Volunteer
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setVolFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                  volFilter === st
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface border-outline text-on-surface-variant'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredVols.map((v) => (
              <div key={v.id} className="lc-card p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">{v.full_name}</p>
                  <p className="text-xs text-secondary-text">{v.phone} · {v.city} · {v.role_title}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface-container">{v.status}</span>
                  {v.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateVolunteer.mutate({ id: v.id, status: 'APPROVED' })}
                        className="px-2.5 py-1 rounded-lg bg-success text-on-success text-xs font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => updateVolunteer.mutate({ id: v.id, status: 'REJECTED' })}
                        className="px-2.5 py-1 rounded-lg bg-critical-container text-on-critical-container text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'campaigns' ? (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCampaign.mutate(campaignForm);
            }}
            className="lc-card p-4 space-y-3"
          >
            <h2 className="text-base font-bold">Launch Awareness Campaign</h2>
            <input
              required
              placeholder="Campaign Title"
              value={campaignForm.title}
              onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <textarea
              required
              rows={2}
              placeholder="Announcement message"
              value={campaignForm.announcement}
              onChange={(e) => setCampaignForm({ ...campaignForm, announcement: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-outline text-xs"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold">
              Publish Campaign
            </button>
          </form>

          {(campaigns?.items || []).map((c) => {
            const pct = Math.min(100, Math.round((c.participants_count / Math.max(1, c.target_participants)) * 100));
            return (
              <div key={c.id} className="lc-card p-4 space-y-2">
                <div className="flex justify-between items-center">
                  <h3 className="font-semibold text-sm">{c.title}</h3>
                  <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-semibold">
                    {c.status}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant">{c.announcement}</p>
                <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
                  <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[11px] text-secondary-text">
                  {c.participants_count} / {c.target_participants} participants ({pct}%)
                </p>
              </div>
            );
          })}
        </div>
      ) : tab === 'partnerships' ? (
        <div className="space-y-4">
          <div className="lc-card p-4 space-y-2">
            <h2 className="text-base font-bold">Hospital &amp; Blood Bank Directory</h2>
            {(hospitals?.items || []).map((h) => (
              <div key={h.id} className="flex items-center justify-between py-2.5 border-b border-outline last:border-0 text-xs">
                <div>
                  <p className="font-semibold">{h.name}</p>
                  <p className="text-secondary-text">{h.city}</p>
                </div>
                <button
                  type="button"
                  onClick={() => requestPartnership.mutate(h.id)}
                  className="px-3 py-1.5 rounded-xl bg-soft-blush text-on-soft-blush font-semibold hover:bg-primary hover:text-on-primary transition-colors"
                >
                  Request Partnership
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {(partnerships?.items || []).map((p) => (
              <div key={p.id} className="lc-card p-3.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                <div>
                  <p className="font-semibold">{p.partner_name}</p>
                  <p className="text-secondary-text">{p.partner_type}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-surface-container font-semibold">{p.status}</span>
                  {p.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => updatePartnership.mutate({ id: p.id, status: 'APPROVED' })}
                      className="px-2.5 py-1 rounded-lg bg-success text-on-success font-semibold"
                    >
                      Approve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="lc-card p-5 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-soft-blush text-on-soft-blush flex items-center justify-center">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{overview?.ngo?.name || 'NGO Portal'}</h1>
              <p className="text-xs text-secondary-text">
                {overview?.ngo?.city}, Karnataka · Verification:{' '}
                <strong>{overview?.ngo?.verification_status || 'PENDING'}</strong>
              </p>
            </div>
          </div>

          {overviewLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-24 rounded-2xl bg-surface-container animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Donation Camps', value: metrics.camps_count ?? 0, icon: <Calendar className="w-4 h-4 text-primary" />, bg: 'bg-soft-blush' },
                { label: 'Volunteers', value: metrics.volunteers_count ?? 0, icon: <Users className="w-4 h-4 text-success" />, bg: 'bg-success-container' },
                { label: 'Campaigns', value: metrics.campaigns_count ?? 0, icon: <Megaphone className="w-4 h-4 text-warning" />, bg: 'bg-warning-container' },
                { label: 'Partnerships', value: metrics.partnerships_count ?? 0, icon: <Handshake className="w-4 h-4 text-info" />, bg: 'bg-info-container' },
              ].map((s) => (
                <div key={s.label} className="lc-card lc-card-interactive p-4 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-secondary-text font-medium">{s.label}</span>
                    <p className="text-2xl font-bold mt-1 tabular-nums">{s.value}</p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl ${s.bg} flex items-center justify-center shrink-0`}>
                    {s.icon}
                  </div>
                </div>
              ))}
            </div>
          )}

          {campChartData.length > 0 && (
            <div className="lc-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-on-surface">Camp Registrations vs Target Units</h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={campChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DEE2EF" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="registered" name="Registered" fill="#C6283D" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="target" name="Target" fill="#DEE2EF" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </motion.div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        title={`Delete "${deleteTarget?.title}"?`}
        description="This scheduled donation camp will be permanently removed."
        confirmLabel="Delete Camp"
        tone="danger"
        loading={deleteCamp.isPending}
        onConfirm={() => deleteTarget && deleteCamp.mutate(deleteTarget.id)}
        onClose={() => setDeleteTarget(null)}
      />
    </PortalLayout>
  );
};
