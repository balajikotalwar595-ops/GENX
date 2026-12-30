const READ_STORAGE_KEY = "nextciv-officer-notif-read-v1";
const DISMISSED_STORAGE_KEY = "nextciv-officer-notif-dismissed-v1";
export const OFFICER_NOTIFICATIONS_UPDATED_EVENT = "nextciv-officer-notifications-updated";

function notifyUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OFFICER_NOTIFICATIONS_UPDATED_EVENT));
  }
}

function loadStringArray(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function saveStringArray(key: string, values: string[], cap = 500): string[] {
  const unique = Array.from(new Set(values)).slice(-cap);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(key, JSON.stringify(unique));
      notifyUpdated();
    } catch {
      // ignore storage errors
    }
  }
  return unique;
}

export function loadOfficerReadIds(): string[] {
  return loadStringArray(READ_STORAGE_KEY);
}

export function loadOfficerDismissedIds(): string[] {
  return loadStringArray(DISMISSED_STORAGE_KEY);
}

/**
 * Marks the given notification IDs as read.
 * Only writes & dispatches an update event if at least one new ID was added (prevents render loops).
 */
export function markOfficerNotificationsRead(ids: string[]): string[] {
  const existing = loadOfficerReadIds();
  if (ids.length === 0) return existing;
  const existingSet = new Set(existing);
  const toAdd = ids.filter((id) => !existingSet.has(id));
  if (toAdd.length === 0) return existing;
  return saveStringArray(READ_STORAGE_KEY, [...existing, ...toAdd]);
}

export function dismissOfficerNotification(id: string): string[] {
  const existing = loadOfficerDismissedIds();
  if (existing.includes(id)) return existing;
  return saveStringArray(DISMISSED_STORAGE_KEY, [...existing, id]);
}

export function dismissAllOfficerNotifications(ids: string[]): string[] {
  const existing = loadOfficerDismissedIds();
  const existingSet = new Set(existing);
  const toAdd = ids.filter((id) => !existingSet.has(id));
  if (toAdd.length === 0) return existing;
  return saveStringArray(DISMISSED_STORAGE_KEY, [...existing, ...toAdd]);
}

export function restoreDismissedOfficerNotifications(): string[] {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(DISMISSED_STORAGE_KEY);
      notifyUpdated();
    } catch {
      // ignore storage errors
    }
  }
  return [];
}
