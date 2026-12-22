import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, AlertCircle, Info, AlertTriangle, CheckCircle, X } from 'lucide-react';
import { formatTimestamp } from '../constants/workflow';
import { markNotificationRead, markAllNotificationsRead } from '../services/firestoreService';

const TYPE_STYLES = {
  emergency: {
    icon: AlertCircle,
    bg: 'bg-red-50 border-red-300',
    iconColor: 'text-red-600',
  },
  success: {
    icon: CheckCircle,
    bg: 'bg-green-50 border-green-300',
    iconColor: 'text-green-600',
  },
  warning: {
    icon: AlertTriangle,
    bg: 'bg-orange-50 border-orange-300',
    iconColor: 'text-orange-600',
  },
  error: {
    icon: AlertCircle,
    bg: 'bg-red-50 border-red-300',
    iconColor: 'text-red-600',
  },
  info: {
    icon: Info,
    bg: 'bg-blue-50 border-blue-200',
    iconColor: 'text-blue-600',
  },
};

export default function NotificationBell({ notifications = [] }) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const seenIdsRef = useRef(new Set());
  const initializedRef = useRef(false);
  const panelRef = useRef(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Show a non-intrusive toast only for newly arriving notifications after initial load
  useEffect(() => {
    if (!initializedRef.current) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      initializedRef.current = true;
      return;
    }

    const newest = notifications.find((n) => !n.read && !seenIdsRef.current.has(n.id));
    if (newest) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      setToast(newest);
      const timer = setTimeout(() => setToast(null), 5500);
      return () => clearTimeout(timer);
    }
  }, [notifications]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (notif) => {
    if (notif.read) return;
    try {
      await markNotificationRead(notif.id);
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead(notifications);
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  };

  return (
    <>
      <div className="relative" ref={panelRef}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="relative p-3 rounded-xl bg-white border-2 border-purple-200 hover:border-purple-400 shadow-lg hover:scale-105 transition"
          aria-label="Notifications"
        >
          <Bell className="w-5 h-5 text-gray-700" />
          {unreadCount > 0 && (
            <span className="absolute -top-2 -right-2 min-w-[22px] h-[22px] px-1 bg-gradient-to-r from-red-500 to-pink-600 text-white text-xs font-black rounded-full flex items-center justify-center shadow-lg">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 mt-3 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border-2 border-purple-200 z-50 overflow-hidden">
            <div className="px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 text-white flex items-center justify-between">
              <span className="font-black text-sm flex items-center gap-2">
                <Bell className="w-4 h-4" />
                Notifications ({unreadCount} unread)
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAll}
                  className="text-xs font-bold bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg flex items-center gap-1 transition"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Read all
                </button>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-gray-400 font-semibold text-sm">
                  No notifications yet.
                </div>
              ) : (
                notifications.map((notif) => {
                  const style = TYPE_STYLES[notif.type] || TYPE_STYLES.info;
                  const Icon = style.icon;
                  return (
                    <div
                      key={notif.id}
                      onClick={() => handleMarkRead(notif)}
                      className={`p-4 cursor-pointer transition hover:bg-purple-50/50 ${
                        notif.read ? 'opacity-70 bg-white' : 'bg-purple-50/30'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${style.iconColor}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-black text-gray-900 truncate">
                              {notif.title}
                            </p>
                            {!notif.read && (
                              <span className="w-2.5 h-2.5 rounded-full bg-pink-500 flex-shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-gray-600 font-semibold mt-1 leading-relaxed">
                            {notif.message}
                          </p>
                          <div className="flex items-center justify-between mt-2">
                            <span className="text-[11px] text-gray-400 font-semibold">
                              {formatTimestamp(notif.createdAt || notif.createdAtIso)}
                            </span>
                            {!notif.read && (
                              <span className="text-[11px] text-purple-600 font-bold flex items-center gap-1">
                                <Check className="w-3 h-3" /> Mark read
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Toast Popup */}
      {toast && (
        <div className="fixed top-24 right-6 z-50 max-w-sm w-full">
          <div
            className={`rounded-2xl shadow-2xl border-2 p-4 flex items-start gap-3 backdrop-blur-xl ${
              (TYPE_STYLES[toast.type] || TYPE_STYLES.info).bg
            }`}
          >
            {(() => {
              const Icon = (TYPE_STYLES[toast.type] || TYPE_STYLES.info).icon;
              const color = (TYPE_STYLES[toast.type] || TYPE_STYLES.info).iconColor;
              return <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${color}`} />;
            })()}
            <div className="flex-1 min-w-0">
              <p className="font-black text-sm text-gray-900">{toast.title}</p>
              <p className="text-xs font-semibold text-gray-700 mt-0.5">{toast.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-gray-400 hover:text-gray-700 p-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
