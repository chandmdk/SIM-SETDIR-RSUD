import React from 'react';
import { Bell, CheckCheck, ExternalLink, X } from 'lucide-react';
import { SystemNotification, UnitRequest } from '../types';

interface NotificationDrawerProps {
  open: boolean;
  notifications: SystemNotification[];
  requests: UnitRequest[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notif: SystemNotification, linkedRequest?: UnitRequest) => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  open,
  notifications,
  requests,
  onClose,
  onMarkAllRead,
  onSelectNotification,
}) => {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1E2F2D]/35 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="Pusat Notifikasi Otomatis"
      >
        <div className="px-5 py-4 bg-[#3D5552] text-white flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#F4C74E]" />
              <h2 className="text-sm font-bold">Notifikasi Otomatis Sistem</h2>
            </div>
            <p className="text-xs text-[#DCE7E6] mt-0.5 tabular-nums">
              {unreadCount} belum dibaca · {notifications.length} total log peristiwa
            </p>
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#F4C74E] hover:bg-white/10 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tandai Dibaca</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup notifikasi"
              className="p-1.5 text-[#DCE7E6] hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#EDF2F1]">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#7B8E8B]">
              Belum ada notifikasi tercatat.
            </div>
          ) : (
            notifications.map((n) => {
              const linkedReq = n.requestId
                ? requests.find((r) => r.id === n.requestId)
                : undefined;
              const sevColor =
                n.severity === 'urgent'
                  ? 'text-[#C83E3B]'
                  : n.severity === 'warning'
                  ? 'text-[#B5871B]'
                  : n.severity === 'success'
                  ? 'text-[#16A34A]'
                  : 'text-[#3D5552]';

              return (
                <div
                  key={n.id}
                  onClick={() => onSelectNotification(n, linkedReq)}
                  className={`p-4 transition-colors cursor-pointer hover:bg-[#F7FAF9] ${
                    !n.read ? 'bg-[#FBF5E6]/55' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-bold ${sevColor}`}>
                      {n.severity === 'urgent'
                        ? 'Eskalasi Penting'
                        : n.severity === 'warning'
                        ? 'Pengingat SLA'
                        : n.severity === 'success'
                        ? 'Tervalidasi / Selesai'
                        : 'Pembaruan Sistem'}
                      {!n.read ? ' · Baru' : ''}
                    </span>
                    <span className="font-mono tabular-nums text-[#7B8E8B]">{n.timestamp}</span>
                  </div>
                  <div className="text-xs font-bold text-[#1E2F2D] mt-1">{n.title}</div>
                  <p className="text-xs text-[#516663] mt-1 leading-relaxed">{n.message}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#7B8E8B]">
                    <span>Tujuan: {n.targetRoles.join(', ')}</span>
                    {linkedReq && (
                      <span className="inline-flex items-center gap-1 font-mono text-[#3D5552] font-bold">
                        {linkedReq.id}
                        <ExternalLink className="w-3 h-3 text-[#CA9A24]" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
