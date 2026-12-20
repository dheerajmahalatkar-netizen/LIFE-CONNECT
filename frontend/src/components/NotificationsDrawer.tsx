import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../services/api';
import { useLanguage } from '../contexts/LanguageContext';

export interface NotificationItem {
  id: string;
  title: string;
  title_kn?: string;
  message: string;
  message_kn?: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

export const NotificationsDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { lang, t } = useLanguage();
  const qc = useQueryClient();

  const { data } = useQuery<{ unread_count: number; items: NotificationItem[] }>({
    queryKey: ['notifications'],
    queryFn: () => apiFetch('/notifications'),
    refetchInterval: 15000,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAll = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (!open) return null;

  const items = data?.items || [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[1px]">
      <div className="w-full max-w-md bg-surface h-full shadow-xl border-l border-outline flex flex-col">
        <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary" />
            <h2 className="font-semibold text-base text-on-surface">{t('notifications')}</h2>
            {(data?.unread_count || 0) > 0 && (
              <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-soft-blush text-on-soft-blush tabular-nums">
                {data?.unread_count}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => markAll.mutate()}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {t('markAllRead')}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {items.length === 0 ? (
            <div className="text-center py-12 text-secondary-text text-sm">{t('noNotifications')}</div>
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                onClick={() => !n.is_read && markRead.mutate(n.id)}
                className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  n.is_read
                    ? 'bg-surface border-outline text-on-surface-variant'
                    : 'bg-soft-blush/50 border-primary/30 text-on-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    {n.category}
                  </span>
                  <span className="text-[11px] text-secondary-text">
                    {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="font-semibold text-sm">
                  {lang === 'kn' && n.title_kn ? n.title_kn : n.title}
                </p>
                <p className="text-xs mt-1 leading-relaxed">
                  {lang === 'kn' && n.message_kn ? n.message_kn : n.message}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
