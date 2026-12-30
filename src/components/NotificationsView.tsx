import React, {useEffect, useRef} from 'react';
import {Bell} from 'lucide-react';
import type {NotificationItem} from '../types';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  onNotificationClick: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onNotificationClick,
  onMarkAllRead,
}) => {
  const onMarkAllReadRef = useRef(onMarkAllRead);
  onMarkAllReadRef.current = onMarkAllRead;

  useEffect(() => {
    if (notifications.some((n) => n.unread)) {
      onMarkAllReadRef.current();
    }
  }, [notifications]);

  return (
    <div className="mx-auto max-w-[780px]">
      {notifications.length === 0 ? (
        <div
          className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-16 text-center"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          <Bell size={30} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-3 text-[14px] font-medium text-[#64748B]">
            No notifications yet
          </p>
        </div>
      ) : (
        <div
          className="max-h-[calc(100vh-120px)] overflow-y-auto divide-y divide-[#F1F5F9] rounded-2xl border border-[#E2E8F0] bg-white"
          style={{boxShadow: 'var(--shadow-card)'}}
        >
          {notifications.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNotificationClick(item)}
              className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F8FAFC] sm:px-5 cursor-pointer"
            >
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#CBD5E1]" />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-snug text-[#0F172A]">
                  {item.title}
                </p>
                <span className="mt-1 block text-[11.5px] text-[#64748B]">
                  {item.timeAgo}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
