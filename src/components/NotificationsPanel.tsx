import React, { useState } from 'react';
import { Bell, CheckCheck, CreditCard, PackageCheck, ShoppingBag, Shield, Users } from 'lucide-react';
import { markAllNotificationsRead, markNotificationRead } from '@/src/lib/khataService';
import type { AppNotification, Language, NotificationType } from '@/src/types/khata';

interface NotificationsPanelProps {
  notifications: AppNotification[];
  lang: Language;
  onOpenOrder?: (orderId: string) => void;
}

function getNotifIcon(type: NotificationType) {
  switch (type) {
    case 'order':
      return <ShoppingBag className="w-4 h-4 text-emerald-600" />;
    case 'quotation':
      return <PackageCheck className="w-4 h-4 text-sky-600" />;
    case 'payment':
      return <CreditCard className="w-4 h-4 text-emerald-700" />;
    case 'family':
      return <Users className="w-4 h-4 text-indigo-600" />;
    case 'system':
      return <Shield className="w-4 h-4 text-slate-600" />;
    default:
      return <Bell className="w-4 h-4 text-amber-600" />;
  }
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  lang,
  onOpenOrder,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);

  const handleMarkRead = async (notif: AppNotification) => {
    if (!notif.read) {
      setBusyId(notif.id);
      try {
        await markNotificationRead(notif.id);
      } finally {
        setBusyId(null);
      }
    }
    if (notif.orderId && onOpenOrder) {
      onOpenOrder(notif.orderId);
    }
  };

  const handleMarkAll = async () => {
    if (unreadIds.length === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(unreadIds);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            {lang === 'hi' ? 'सूचनाएँ' : 'Notifications'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'hi'
              ? 'ऑर्डर, कोटेशन, भुगतान और परिवार से जुड़े रीयल-टाइम अपडेट।'
              : 'Real-time updates for orders, quotations, payments, and family activity.'}
          </p>
        </div>
        {unreadIds.length > 0 && (
          <button
            type="button"
            disabled={markingAll}
            onClick={handleMarkAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'hi' ? 'सभी पढ़ा हुआ चिह्नित करें' : 'Mark all read'}</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {notifications.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
              <Bell className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              {lang === 'hi' ? 'कोई सूचना नहीं है' : 'No notifications yet'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {lang === 'hi'
                ? 'जब कोई दुकानदार आपका ऑर्डर स्वीकार करेगा या कोटेशन भेजेगा तो यहाँ सूचना दिखेगी।'
                : 'Order acceptances, quotation updates, and payment confirmations appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((n) => {
              const title = lang === 'hi' ? n.titleHi || n.titleEn : n.titleEn;
              const body = lang === 'hi' ? n.bodyHi || n.bodyEn : n.bodyEn;
              const timeStr = n.createdAt
                ? n.createdAt.toDate().toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={busyId === n.id}
                  onClick={() => handleMarkRead(n)}
                  className={`w-full text-left px-5 py-4 flex items-start gap-3.5 transition-colors hover:bg-slate-50 cursor-pointer ${
                    !n.read ? 'bg-emerald-50/40' : 'bg-white'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 mt-0.5">
                    {getNotifIcon(n.type)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className={`text-sm truncate ${
                          !n.read ? 'font-bold text-slate-900' : 'font-semibold text-slate-700'
                        }`}
                      >
                        {title}
                      </span>
                      {timeStr && (
                        <span className="text-[11px] font-mono-num text-slate-400 whitespace-nowrap">
                          {timeStr}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{body}</p>
                    <div className="flex items-center gap-3 text-[11px] pt-0.5">
                      {!n.read && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {lang === 'hi' ? 'नया' : 'New'}
                        </span>
                      )}
                      {n.orderId && onOpenOrder && (
                        <span className="font-semibold text-slate-700 hover:text-emerald-700">
                          {lang === 'hi' ? 'ऑर्डर देखें →' : 'View Order →'}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
