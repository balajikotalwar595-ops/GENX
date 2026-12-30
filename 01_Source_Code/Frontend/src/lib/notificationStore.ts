import type { NotificationItem } from "@/types/dashboard";

const NOTIFICATIONS_STORAGE_KEY = "nextciv-notifications-v2";
const PREFS_STORAGE_KEY = "nextciv-citizen-prefs-v1";
export const NOTIFICATIONS_UPDATED_EVENT = "nextciv-notifications-updated";

function getTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function notifyUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  }
}

function persistNotifications(items: NotificationItem[]): NotificationItem[] {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items));
      notifyUpdated();
    } catch {
      // ignore storage errors
    }
  }
  return items;
}

function isCategoryEnabledInPrefs(category: NotificationItem["category"]): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return true;
    const prefs = JSON.parse(raw) as {
      statusAlerts?: boolean;
      incidentAlerts?: boolean;
      verificationReminders?: boolean;
    };
    if (category === "Status" && prefs.statusAlerts === false) return false;
    if (category === "Incident" && prefs.incidentAlerts === false) return false;
    if (category === "Verification" && prefs.verificationReminders === false) return false;
    return true;
  } catch {
    return true;
  }
}

export function loadNotifications(): NotificationItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotificationItem[]) : [];
  } catch {
    return [];
  }
}

export function getUnreadNotificationsCount(): number {
  return loadNotifications().filter((item) => !item.read).length;
}

export interface AddNotificationInput {
  title: string;
  message: string;
  category: NotificationItem["category"];
  href?: string;
  complaintId?: string;
}

export function addNotification(input: AddNotificationInput): NotificationItem[] {
  const existing = loadNotifications();
  if (!isCategoryEnabledInPrefs(input.category)) {
    return existing;
  }

  const item: NotificationItem = {
    id: `NTF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title,
    message: input.message,
    category: input.category,
    date: getTodayIso(),
    read: false,
    href: input.href,
    complaintId: input.complaintId,
  };

  // Also show a real OS/browser notification if the user granted permission in Settings.
  if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
    try {
      new Notification(item.title, { body: item.message });
    } catch {
      // ignore notification constructor errors in restricted contexts
    }
  }

  return persistNotifications([item, ...existing].slice(0, 50));
}

export function markNotificationRead(id: string): NotificationItem[] {
  const next = loadNotifications().map((item) =>
    item.id === id ? { ...item, read: true } : item,
  );
  return persistNotifications(next);
}

export function markAllNotificationsRead(): NotificationItem[] {
  const next = loadNotifications().map((item) => ({ ...item, read: true }));
  return persistNotifications(next);
}

export function deleteNotification(id: string): NotificationItem[] {
  const next = loadNotifications().filter((item) => item.id !== id);
  return persistNotifications(next);
}

export function clearAllNotifications(): NotificationItem[] {
  return persistNotifications([]);
}

export function removeNotificationsForComplaint(complaintId: string): NotificationItem[] {
  const next = loadNotifications().filter((item) => item.complaintId !== complaintId);
  return persistNotifications(next);
}
