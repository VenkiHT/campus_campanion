import React, { useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import type { CampusState } from '../types/campus';

interface NotificationsViewProps {
  state: CampusState;
  onMarkRead: (notificationId: string) => void;
  onMarkAllRead: () => void;
}

export function NotificationsView({
  state,
  onMarkRead,
  onMarkAllRead,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const userNotifications = state.notifications.filter(
    (n) => n.userId === state.profile.id
  );
  const unreadCount = userNotifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? userNotifications.filter((n) => !n.read) : userNotifications;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            In-App Notifications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            User-isolated alerts for resource approvals, contribution points, event registrations, and issued certificates.
          </p>
        </div>

        <button
          type="button"
          disabled={unreadCount === 0}
          onClick={onMarkAllRead}
          aria-label="Mark all notifications as read"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 px-3.5 h-10 text-xs font-medium text-slate-800 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <CheckCheck className="h-4 w-4 text-blue-700" />
          Mark All Read ({unreadCount})
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
            filter === 'all'
              ? 'bg-blue-700 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          All ({userNotifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`px-3 h-9 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
            filter === 'unread'
              ? 'bg-blue-700 text-white'
              : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        {visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            <Bell className="h-5 w-5 text-slate-400 mx-auto mb-2" />
            You are all caught up.
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:px-5 flex items-start justify-between gap-4 ${
                item.read ? 'bg-white' : 'bg-blue-50/40'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span className="font-mono uppercase text-blue-700 font-semibold">
                    {item.category}
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{item.createdAt.slice(0, 10)}</span>
                  {!item.read && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-blue-700">Unread</span>
                    </>
                  )}
                </div>
                <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.body}</p>
              </div>

              {!item.read && (
                <button
                  type="button"
                  onClick={() => onMarkRead(item.id)}
                  aria-label={`Mark notification read: ${item.title}`}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-2.5 h-8 text-xs font-medium text-slate-700 whitespace-nowrap shrink-0"
                >
                  <Check className="h-3.5 w-3.5" /> Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
