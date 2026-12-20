import React, { useEffect, useState } from 'react';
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
  Brain,
  CheckCircle2,
  Clock,
  Droplets,
  History,
  Lock,
  PackagePlus,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { PortalLayout, NavItem } from '../layouts/PortalLayout';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch } from '../services/api';
import { ConfirmModal } from '../components/ConfirmModal';

export const BloodBankDashboardPage: React.FC<{
  tab?: 'inventory' | 'requests' | 'forecast' | 'history';
}> = ({ tab = 'inventory' }) => {
  const { t } = useLanguage();
  const { lastWsEvent } = useAuth();
  const qc = useQueryClient();

  const [bgFilter, setBgFilter] = useState('');
  const [searchBatch, setSearchBatch] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    id: string;
    action: string;
    units: number;
    batchCode: string;
  }>({ open: false, id: '', action: '', units: 1, batchCode: '' });

  const { data: invData, isLoading: invLoading } = useQuery({
    queryKey: ['bb-inventory'],
    queryFn: () =>
      apiFetch<{ items: any[]; group_summary: Record<string, number>; low_stock_alerts: string[] }>('/inventory'),
  });

  const { data: forecastData, isLoading: forecastLoading } = useQuery({
    queryKey: ['ai-forecast'],
    queryFn: () => apiFetch<any>('/ai/forecast'),
    enabled: tab === 'forecast',
  });

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ['bb-transactions'],
    queryFn: () => apiFetch<{ items: any[] }>('/inventory/transactions'),
    enabled: tab === 'history',
  });

  const { data: emergenciesData, isLoading: emLoading } = useQuery({
    queryKey: ['bb-emergencies'],
    queryFn: () => apiFetch<{ items: any[] }>('/emergencies'),
    enabled: tab === 'requests',
  });

  useEffect(() => {
    if (lastWsEvent) {
      qc.invalidateQueries({ queryKey: ['bb-inventory'] });
      qc.invalidateQueries({ queryKey: ['bb-emergencies'] });
    }
  }, [lastWsEvent, qc]);

  const [batchForm, setBatchForm] = useState({
    batch_code: '',
    blood_group: 'O+',
    blood_component: 'Whole Blood',
    available_units: 5,
    collection_date: new Date().toISOString().slice(0, 10),
    expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const addBatch = useMutation({
    mutationFn: (payload: any) =>
      apiFetch('/inventory', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          collection_date: new Date(payload.collection_date).toISOString(),
          expiry_date: new Date(payload.expiry_date).toISOString(),
        }),
      }),
    onSuccess: (res: any) => {
      setActionError('');
      setActionSuccess(`Batch ${res.batch_code} (${res.blood_group}) added.`);
      qc.invalidateQueries({ queryKey: ['bb-inventory'] });
      setBatchForm((prev) => ({ ...prev, batch_code: '' }));
    },
    onError: (err: any) => {
      setActionSuccess('');
      setActionError(err.message || 'Could not add stock batch.');
    },
  });

  const stockAction = useMutation({
    mutationFn: ({ id, action, units }: { id: string; action: string; units: number }) =>
      apiFetch(`/inventory/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, units }),
      }),
    onSuccess: (_, vars) => {
      setActionError('');
      setActionSuccess(`Stock ${vars.action.toLowerCase()} completed.`);
      setConfirmState((prev) => ({ ...prev, open: false }));
      qc.invalidateQueries({ queryKey: ['bb-inventory'] });
      qc.invalidateQueries({ queryKey: ['bb-transactions'] });
    },
    onError: (err: any) => {
      setConfirmState((prev) => ({ ...prev, open: false }));
      setActionSuccess('');
      setActionError(err.message || 'Stock operation failed.');
    },
  });

  const navItems: NavItem[] = [
    { to: '/blood-bank', label: t('bloodInventory'), icon: <Droplets className="w-4 h-4" /> },
    { to: '/blood-bank/requests', label: t('requests'), icon: <Siren className="w-4 h-4" /> },
    { to: '/blood-bank/forecast', label: t('aiForecast'), icon: <Brain className="w-4 h-4" /> },
    { to: '/blood-bank/history', label: t('history'), icon: <History className="w-4 h-4" /> },
  ];

  const allItems = invData?.items || [];
  const filteredItems = allItems.filter(
    (item) =>
      (!bgFilter || item.blood_group === bgFilter) &&
      (!searchBatch || item.batch_code.toLowerCase().includes(searchBatch.toLowerCase()))
  );

  const totalAvailable = allItems.reduce((acc, i) => acc + (i.available_units || 0), 0);
  const totalReserved = allItems.reduce((acc, i) => acc + (i.reserved_units || 0), 0);
  const totalQuarantined = allItems.reduce((acc, i) => acc + (i.quarantined_units || 0), 0);
  const expiringSoonCount = allItems.filter((i) => i.is_expiring_soon).length;

  const summaryChart = Object.entries(invData?.group_summary || {}).map(([group, units]) => ({
    group,
    units,
  }));

  return (
    <PortalLayout portalTitle="Blood Bank Portal" navItems={navItems}>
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

      {tab === 'forecast' ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          <div className="p-4 rounded-2xl bg-warning-container text-on-warning-container text-xs flex items-start gap-2.5 border border-warning/30">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong className="block">{t('syntheticForecastNotice')}</strong>
              {forecastData?.model_metadata && (
                <p className="mt-1 opacity-90">
                  Algorithm: {forecastData.model_metadata.algorithm} · Last updated:{' '}
                  {new Date(forecastData.generated_at).toLocaleString()}
                </p>
              )}
            </div>
          </div>

          {forecastLoading ? (
            <div className="h-60 rounded-2xl bg-surface-container animate-pulse" />
          ) : (
            <>
              {forecastData?.seven_day_trend && (
                <div className="lc-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-on-surface">
                    7-Day Aggregate Network Demand Forecast (Units)
                  </h3>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecastData.seven_day_trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#DEE2EF" />
                        <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="predicted_units" fill="#C6283D" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              <div className="lc-card overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-container text-on-surface-variant">
                    <tr>
                      <th className="p-3.5">Blood Group</th>
                      <th className="p-3.5">Current Live Stock</th>
                      <th className="p-3.5">7-Day Demand</th>
                      <th className="p-3.5">30-Day Demand</th>
                      <th className="p-3.5">Confidence</th>
                      <th className="p-3.5">Shortage Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline">
                    {(forecastData?.forecasts || []).map((f: any) => (
                      <tr key={f.blood_group} className="hover:bg-warm-background">
                        <td className="p-3.5 font-bold text-primary">{f.blood_group}</td>
                        <td className="p-3.5 tabular-nums font-semibold">{f.current_inventory_units}</td>
                        <td className="p-3.5 tabular-nums">{f.predicted_7d_demand}</td>
                        <td className="p-3.5 tabular-nums">{f.predicted_30d_demand}</td>
                        <td className="p-3.5 text-secondary-text">{f.confidence_interval_7d}</td>
                        <td className="p-3.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              f.risk_level === 'HIGH'
                                ? 'bg-critical-container text-on-critical-container'
                                : f.risk_level === 'MODERATE'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-success-container text-on-success-container'
                            }`}
                          >
                            {f.risk_level}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </motion.div>
      ) : tab === 'requests' ? (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-on-surface">Hospital Emergency Requests</h2>
          {emLoading ? (
            <div className="h-32 rounded-2xl bg-surface-container animate-pulse" />
          ) : (emergenciesData?.items || []).length === 0 ? (
            <div className="lc-card p-8 text-center text-sm text-secondary-text">
              No hospital emergency requests in queue.
            </div>
          ) : (
            (emergenciesData?.items || []).map((em) => (
              <div
                key={em.id}
                className="lc-card lc-card-interactive p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-soft-blush text-on-soft-blush font-bold text-xs">
                      {em.blood_group}
                    </span>
                    <span className="font-mono text-xs font-semibold">{em.request_code}</span>
                    <span className="px-2 py-0.5 rounded-full bg-critical-container text-on-critical-container text-[11px] font-semibold">
                      {em.urgency_level}
                    </span>
                  </div>
                  <p className="text-sm font-semibold mt-1.5">{em.hospital_name}</p>
                  <p className="text-xs text-secondary-text">
                    {em.units_confirmed}/{em.units_required} units confirmed · {em.blood_component}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-lg bg-surface-container text-xs font-semibold">
                  {em.status}
                </span>
              </div>
            ))
          )}
        </div>
      ) : tab === 'history' ? (
        <div className="lc-card overflow-x-auto">
          {txLoading ? (
            <div className="p-6 text-center text-xs text-secondary-text">{t('loading')}</div>
          ) : (txData?.items || []).length === 0 ? (
            <div className="p-8 text-center text-sm text-secondary-text">No inventory transactions yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-container text-on-surface-variant">
                <tr>
                  <th className="p-3.5">Action</th>
                  <th className="p-3.5">Units</th>
                  <th className="p-3.5">Notes</th>
                  <th className="p-3.5">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {(txData?.items || []).map((tx) => (
                  <tr key={tx.id} className="hover:bg-warm-background">
                    <td className="p-3.5 font-semibold">{tx.action}</td>
                    <td className="p-3.5 tabular-nums">{tx.units_delta}</td>
                    <td className="p-3.5">{tx.notes || '—'}</td>
                    <td className="p-3.5 text-secondary-text">{new Date(tx.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        /* INVENTORY TAB */
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Available Units', value: totalAvailable, icon: <Droplets className="w-4 h-4 text-primary" />, bg: 'bg-soft-blush' },
              { label: 'Reserved Units', value: totalReserved, icon: <Lock className="w-4 h-4 text-info" />, bg: 'bg-info-container' },
              { label: 'Expiring Soon', value: expiringSoonCount, icon: <Clock className="w-4 h-4 text-warning" />, bg: 'bg-warning-container' },
              { label: 'Quarantined Units', value: totalQuarantined, icon: <ShieldAlert className="w-4 h-4 text-critical" />, bg: 'bg-critical-container' },
            ].map((k) => (
              <div key={k.label} className="lc-card lc-card-interactive p-4 flex items-center justify-between">
                <div>
                  <span className="text-xs text-secondary-text font-medium">{k.label}</span>
                  <p className="text-2xl font-bold text-on-surface mt-1 tabular-nums">{k.value}</p>
                </div>
                <div className={`w-10 h-10 rounded-xl ${k.bg} flex items-center justify-center shrink-0`}>
                  {k.icon}
                </div>
              </div>
            ))}
          </div>

          {invData?.low_stock_alerts && invData.low_stock_alerts.length > 0 && (
            <div className="p-3.5 rounded-xl bg-critical-container text-on-critical-container text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Low Stock Alert (&lt;5 units): {invData.low_stock_alerts.join(', ')}</span>
            </div>
          )}

          {/* Chart */}
          <div className="lc-card p-5 space-y-2">
            <h2 className="text-sm font-bold text-on-surface">Available Units by Blood Group</h2>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summaryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#DEE2EF" />
                  <XAxis dataKey="group" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="units" fill="#C6283D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Add Batch */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addBatch.mutate(batchForm);
            }}
            className="lc-card p-4 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <PackagePlus className="w-4 h-4 text-primary" />
              Add New Stock Batch
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
              <input
                required
                placeholder="Batch Code"
                value={batchForm.batch_code}
                onChange={(e) => setBatchForm({ ...batchForm, batch_code: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
              <select
                value={batchForm.blood_group}
                onChange={(e) => setBatchForm({ ...batchForm, blood_group: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs bg-surface"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
              <select
                value={batchForm.blood_component}
                onChange={(e) => setBatchForm({ ...batchForm, blood_component: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs bg-surface"
              >
                {['Whole Blood', 'Packed RBC', 'Platelets', 'Plasma'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={batchForm.available_units}
                onChange={(e) => setBatchForm({ ...batchForm, available_units: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
              <input
                type="date"
                value={batchForm.expiry_date}
                onChange={(e) => setBatchForm({ ...batchForm, expiry_date: e.target.value })}
                className="px-3 py-2 rounded-xl border border-outline text-xs"
              />
              <button
                type="submit"
                disabled={addBatch.isPending}
                className="py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-deep-burgundy transition-colors"
              >
                {addBatch.isPending ? 'Adding...' : 'Add Stock'}
              </button>
            </div>
          </form>

          {/* Filters */}
          <div className="flex flex-wrap gap-2">
            <input
              value={searchBatch}
              onChange={(e) => setSearchBatch(e.target.value)}
              placeholder="Search batch code..."
              className="px-3.5 py-2 rounded-xl border border-outline bg-surface text-xs"
            />
            <select
              value={bgFilter}
              onChange={(e) => setBgFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-outline bg-surface text-xs font-semibold"
            >
              <option value="">All Blood Groups</option>
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>

          {/* Inventory Table */}
          <div className="lc-card overflow-x-auto">
            {invLoading ? (
              <div className="p-6 text-center text-xs text-secondary-text">{t('loading')}</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-container text-on-surface-variant">
                  <tr>
                    <th className="p-3.5">Batch</th>
                    <th className="p-3.5">Group</th>
                    <th className="p-3.5">Component</th>
                    <th className="p-3.5">Available</th>
                    <th className="p-3.5">Reserved</th>
                    <th className="p-3.5">Quarantined</th>
                    <th className="p-3.5">Expiry</th>
                    <th className="p-3.5">Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-warm-background">
                      <td className="p-3.5 font-mono font-semibold">{item.batch_code}</td>
                      <td className="p-3.5 font-bold text-primary">{item.blood_group}</td>
                      <td className="p-3.5">{item.blood_component}</td>
                      <td className="p-3.5 tabular-nums font-semibold">{item.available_units}</td>
                      <td className="p-3.5 tabular-nums">{item.reserved_units}</td>
                      <td className="p-3.5 tabular-nums">{item.quarantined_units}</td>
                      <td className="p-3.5">
                        <span className={item.is_expiring_soon ? 'text-warning font-semibold' : ''}>
                          {new Date(item.expiry_date).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="p-3.5 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={item.available_units < 1 || stockAction.isPending}
                          onClick={() => stockAction.mutate({ id: item.id, action: 'RESERVE', units: 1 })}
                          className="px-2.5 py-1 rounded-lg bg-soft-blush text-on-soft-blush font-semibold disabled:opacity-40"
                        >
                          Reserve 1
                        </button>
                        <button
                          type="button"
                          disabled={(item.reserved_units < 1 && item.available_units < 1) || stockAction.isPending}
                          onClick={() => stockAction.mutate({ id: item.id, action: 'ISSUE', units: 1 })}
                          className="px-2.5 py-1 rounded-lg bg-success-container text-on-success-container font-semibold disabled:opacity-40"
                        >
                          Issue 1
                        </button>
                        <button
                          type="button"
                          disabled={item.reserved_units < 1 || stockAction.isPending}
                          onClick={() => stockAction.mutate({ id: item.id, action: 'RELEASE', units: 1 })}
                          className="px-2.5 py-1 rounded-lg border border-outline font-semibold disabled:opacity-40"
                        >
                          Release 1
                        </button>
                        <button
                          type="button"
                          disabled={item.available_units < 1 || stockAction.isPending}
                          onClick={() =>
                            setConfirmState({
                              open: true,
                              id: item.id,
                              action: 'QUARANTINE',
                              units: 1,
                              batchCode: item.batch_code,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-warning-container text-on-warning-container font-semibold disabled:opacity-40"
                        >
                          Quarantine
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </motion.div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={`Quarantine 1 unit from ${confirmState.batchCode}?`}
        description="Quarantined units are immediately excluded from available inventory and cannot be issued."
        confirmLabel="Quarantine Unit"
        tone="danger"
        loading={stockAction.isPending}
        onConfirm={() =>
          stockAction.mutate({
            id: confirmState.id,
            action: confirmState.action,
            units: confirmState.units,
          })
        }
        onClose={() => setConfirmState((prev) => ({ ...prev, open: false }))}
      />
    </PortalLayout>
  );
};
