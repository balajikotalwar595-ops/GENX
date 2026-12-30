"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Globe2,
  LogOut,
  MapPin,
  Mic,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTheme, type ThemePreference } from "@/components/theme/ThemeProvider";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import { WARD_OPTIONS } from "@/data/dashboard";
import { LOCALE_OPTIONS, type Locale } from "@/i18n/config";
import { useI18n } from "@/i18n/provider";
import { SETTINGS_CONTENT, type SettingsPageCopy } from "@/i18n/settingsContent";
import { COMPLAINTS_UPDATED_EVENT, fetchComplaintsFromApi } from "@/lib/complaintStore";
import { cn } from "@/lib/format";
import {
  clearAllNotifications,
  loadNotifications,
  NOTIFICATIONS_UPDATED_EVENT,
} from "@/lib/notificationStore";

type SettingsSection = "permissions" | "appearance" | "preferences" | "account";
type PermissionStatusState = "granted" | "denied" | "prompt" | "unsupported" | "checking";

interface PermissionStates {
  camera: PermissionStatusState;
  location: PermissionStatusState;
  notifications: PermissionStatusState;
  microphone: PermissionStatusState;
  clipboard: PermissionStatusState;
}

interface CitizenPreferences {
  statusAlerts: boolean;
  incidentAlerts: boolean;
  verificationReminders: boolean;
  autoAttachWard: boolean;
  defaultWard: string;
  hideNameOnPublicMap: boolean;
}

const PREFS_STORAGE_KEY = "nextciv-citizen-prefs-v1";
const PERM_DISABLED_STORAGE_KEY = "nextciv-perm-disabled-v1";

type DisabledPermissionsMap = Partial<Record<keyof PermissionStates, boolean>>;

function loadDisabledPerms(): DisabledPermissionsMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PERM_DISABLED_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as DisabledPermissionsMap;
  } catch {
    return {};
  }
}

const DEFAULT_PREFS: CitizenPreferences = {
  statusAlerts: true,
  incidentAlerts: true,
  verificationReminders: true,
  autoAttachWard: true,
  defaultWard: WARD_OPTIONS[4],
  hideNameOnPublicMap: false,
};

function loadPrefs(): CitizenPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<CitizenPreferences>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function queryBrowserPermission(name: string): Promise<PermissionStatusState> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return "prompt";
  }
  try {
    const result = await navigator.permissions.query({ name: name as PermissionName });
    return result.state;
  } catch {
    return "prompt";
  }
}

function StatusPill({
  state,
  labels,
}: {
  state: PermissionStatusState;
  labels: SettingsPageCopy["statusPills"];
}) {
  if (state === "granted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text ring-1 ring-accent-ring">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {labels.granted}
      </span>
    );
  }
  if (state === "denied") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-danger-soft px-2.5 py-0.5 text-[11px] font-semibold text-danger-text ring-1 ring-danger-ring">
        <XCircle className="h-3 w-3" aria-hidden="true" />
        {labels.denied}
      </span>
    );
  }
  if (state === "unsupported") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-0.5 text-[11px] font-semibold text-fg-muted ring-1 ring-border-subtle">
        {labels.unsupported}
      </span>
    );
  }
  if (state === "checking") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-surface-elevated px-2.5 py-0.5 text-[11px] font-medium text-fg-muted ring-1 ring-border-subtle">
        {labels.checking}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning-text ring-1 ring-warning-ring">
      {labels.prompt}
    </span>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
          checked ? "bg-brand-600" : "bg-border-strong",
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
            checked ? "translate-x-6" : "translate-x-1",
          )}
        />
      </button>
    </div>
  );
}

export default function SettingsClient() {
  const { user, logout } = useAuth();
  const { preference, resolvedTheme, setPreference } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const copy = SETTINGS_CONTENT[locale] ?? SETTINGS_CONTENT.en;

  const [activeTab, setActiveTab] = useState<SettingsSection>("permissions");
  const [permissions, setPermissions] = useState<PermissionStates>({
    camera: "checking",
    location: "checking",
    notifications: "checking",
    microphone: "checking",
    clipboard: "checking",
  });
  const [disabledPerms, setDisabledPerms] = useState<DisabledPermissionsMap>({});
  const [requestingKey, setRequestingKey] = useState<keyof PermissionStates | null>(null);
  const [permFeedback, setPermFeedback] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<CitizenPreferences>(DEFAULT_PREFS);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [storedStats, setStoredStats] = useState<{ complaints: number; notifications: number }>({
    complaints: 0,
    notifications: 0,
  });
  const [resetDialogOpen, setResetDialogOpen] = useState<boolean>(false);

  const showToast = (message: string): void => {
    setSavedToast(message);
    setTimeout(() => setSavedToast(null), 2600);
  };

  const refreshPermissions = useCallback(async () => {
    const hasMedia = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasGeo = typeof navigator !== "undefined" && "geolocation" in navigator;
    const hasNotif = typeof window !== "undefined" && "Notification" in window;
    const hasClipboard = typeof navigator !== "undefined" && Boolean(navigator.clipboard);

    const [camera, location, microphone, clipboard] = await Promise.all([
      hasMedia ? queryBrowserPermission("camera") : Promise.resolve<PermissionStatusState>("unsupported"),
      hasGeo ? queryBrowserPermission("geolocation") : Promise.resolve<PermissionStatusState>("unsupported"),
      hasMedia ? queryBrowserPermission("microphone") : Promise.resolve<PermissionStatusState>("unsupported"),
      hasClipboard
        ? queryBrowserPermission("clipboard-write")
        : Promise.resolve<PermissionStatusState>("unsupported"),
    ]);

    let notifications: PermissionStatusState = "unsupported";
    if (hasNotif) {
      notifications =
        Notification.permission === "default" ? "prompt" : (Notification.permission as PermissionStatusState);
    }

    setPermissions({ camera, location, notifications, microphone, clipboard });
  }, []);

  const refreshStorageCounts = useCallback(() => {
    void fetchComplaintsFromApi(user?.email ?? undefined).then((dbComplaints) => {
      setStoredStats({
        complaints: dbComplaints.length,
        notifications: loadNotifications().length,
      });
    });
  }, [user?.email]);

  useEffect(() => {
    setPrefs(loadPrefs());
    setDisabledPerms(loadDisabledPerms());
    void refreshPermissions();
    refreshStorageCounts();
    window.addEventListener(COMPLAINTS_UPDATED_EVENT, refreshStorageCounts);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshStorageCounts);
    window.addEventListener("storage", refreshStorageCounts);
    return () => {
      window.removeEventListener(COMPLAINTS_UPDATED_EVENT, refreshStorageCounts);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshStorageCounts);
      window.removeEventListener("storage", refreshStorageCounts);
    };
  }, [refreshPermissions, refreshStorageCounts]);

  useEffect(() => {
    setPermFeedback(null);
  }, [locale]);

  const updatePref = <K extends keyof CitizenPreferences>(key: K, value: CitizenPreferences[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
    showToast(copy.toasts.prefSaved);
  };

  const saveDisabledPerms = (next: DisabledPermissionsMap): void => {
    setDisabledPerms(next);
    try {
      window.localStorage.setItem(PERM_DISABLED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handlePermissionToggle = async (
    key: keyof PermissionStates,
    title: string,
    currentlyEnabled: boolean,
  ): Promise<void> => {
    if (currentlyEnabled) {
      const next = { ...disabledPerms, [key]: true };
      saveDisabledPerms(next);
      setPermFeedback(copy.permissionsSection.feedbackDisabled(title));
      showToast(copy.toasts.permTurnedOff(title));
      return;
    }

    if (disabledPerms[key]) {
      const next = { ...disabledPerms };
      delete next[key];
      saveDisabledPerms(next);
    }

    if (permissions[key] === "granted") {
      setPermFeedback(copy.permissionsSection.feedbackEnabled(title));
      showToast(copy.toasts.permEnabled(title));
      return;
    }

    await requestPermission(key);
  };

  const requestPermission = async (key: keyof PermissionStates): Promise<void> => {
    setPermFeedback(null);
    setRequestingKey(key);

    try {
      if (key === "camera") {
        if (!navigator.mediaDevices?.getUserMedia) {
          setPermissions((p) => ({ ...p, camera: "unsupported" }));
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((track) => track.stop());
        setPermissions((p) => ({ ...p, camera: "granted" }));
        setPermFeedback(copy.permissionsSection.feedbackCameraGranted);
      } else if (key === "microphone") {
        if (!navigator.mediaDevices?.getUserMedia) {
          setPermissions((p) => ({ ...p, microphone: "unsupported" }));
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
        setPermissions((p) => ({ ...p, microphone: "granted" }));
        setPermFeedback(copy.permissionsSection.feedbackMicGranted);
      } else if (key === "location") {
        if (!("geolocation" in navigator)) {
          setPermissions((p) => ({ ...p, location: "unsupported" }));
          return;
        }
        await new Promise<void>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            () => resolve(),
            (err) => reject(err),
            { enableHighAccuracy: true, timeout: 8000 },
          );
        });
        setPermissions((p) => ({ ...p, location: "granted" }));
        setPermFeedback(copy.permissionsSection.feedbackLocGranted);
      } else if (key === "notifications") {
        if (typeof window === "undefined" || !("Notification" in window)) {
          setPermissions((p) => ({ ...p, notifications: "unsupported" }));
          return;
        }
        const result = await Notification.requestPermission();
        const mapped: PermissionStatusState = result === "default" ? "prompt" : result;
        setPermissions((p) => ({ ...p, notifications: mapped }));
        setPermFeedback(
          mapped === "granted"
            ? copy.permissionsSection.feedbackNotifGranted
            : copy.permissionsSection.feedbackNotifDenied,
        );
      } else if (key === "clipboard") {
        if (!navigator.clipboard?.writeText) {
          setPermissions((p) => ({ ...p, clipboard: "unsupported" }));
          return;
        }
        await navigator.clipboard.writeText("NEXTCIV");
        setPermissions((p) => ({ ...p, clipboard: "granted" }));
        setPermFeedback(copy.permissionsSection.feedbackClipboardGranted);
      }
    } catch {
      setPermissions((p) => ({ ...p, [key]: "denied" }));
      setPermFeedback(copy.permissionsSection.feedbackBlocked);
    } finally {
      setRequestingKey(null);
    }
  };

  const handleClearNotifications = (): void => {
    clearAllNotifications();
    refreshStorageCounts();
    showToast(copy.toasts.notifsCleared);
  };

  const handleResetLocalData = (): void => {
    try {
      window.localStorage.removeItem("nextciv-submitted-complaints-v1");
      window.localStorage.removeItem("nextciv-deleted-sample-ids-v1");
      window.localStorage.removeItem("nextciv-notifications-v1");
      window.localStorage.removeItem("nextciv-notifications-v2");
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
      window.localStorage.removeItem(PERM_DISABLED_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setPrefs(DEFAULT_PREFS);
    setDisabledPerms({});
    refreshStorageCounts();
    setResetDialogOpen(false);
    showToast(copy.toasts.dataReset);
    window.dispatchEvent(new Event("nextciv-complaints-updated"));
    window.dispatchEvent(new Event("nextciv-notifications-updated"));
  };

  const grantedCount = (Object.keys(permissions) as Array<keyof PermissionStates>).filter(
    (k) => permissions[k] === "granted" && !disabledPerms[k],
  ).length;

  const navTabs: Array<{
    key: SettingsSection;
    label: string;
    subtitle: string;
    Icon: typeof Shield;
  }> = [
    {
      key: "permissions",
      label: copy.tabs.permissionsLabel,
      subtitle: copy.tabs.permissionsSub(grantedCount, 5),
      Icon: Shield,
    },
    {
      key: "appearance",
      label: copy.tabs.appearanceLabel,
      subtitle: `${resolvedTheme === "dark" ? t("common.themeDark") : t("common.themeLight")} · ${locale.toUpperCase()}`,
      Icon: Palette,
    },
    {
      key: "preferences",
      label: copy.tabs.preferencesLabel,
      subtitle: copy.tabs.preferencesSub,
      Icon: SlidersHorizontal,
    },
    {
      key: "account",
      label: copy.tabs.accountLabel,
      subtitle: user ? copy.tabs.accountSignedIn : copy.tabs.accountGuest,
      Icon: Database,
    },
  ];

  const permissionItems: Array<{
    key: keyof PermissionStates;
    title: string;
    description: string;
    usedIn: string;
    Icon: typeof Camera;
  }> = [
    {
      key: "camera",
      ...copy.permissionsSection.items.camera,
      Icon: Camera,
    },
    {
      key: "location",
      ...copy.permissionsSection.items.location,
      Icon: MapPin,
    },
    {
      key: "notifications",
      ...copy.permissionsSection.items.notifications,
      Icon: BellRing,
    },
    {
      key: "microphone",
      ...copy.permissionsSection.items.microphone,
      Icon: Mic,
    },
    {
      key: "clipboard",
      ...copy.permissionsSection.items.clipboard,
      Icon: ClipboardCheck,
    },
  ];

  const themeOptions: Array<{
    value: ThemePreference;
    label: string;
    description: string;
    Icon: typeof Sun;
  }> = [
    {
      value: "system",
      label: t("settings.themeSystemTitle"),
      description: t("settings.themeSystemDesc"),
      Icon: Monitor,
    },
    {
      value: "light",
      label: t("settings.themeLightTitle"),
      description: t("settings.themeLightDesc"),
      Icon: Sun,
    },
    {
      value: "dark",
      label: t("settings.themeDarkTitle"),
      description: t("settings.themeDarkDesc"),
      Icon: Moon,
    },
  ];

  const localeDesc = (code: Locale): string => {
    if (code === "hi") return t("settings.hindiDesc");
    if (code === "mr") return t("settings.marathiDesc");
    return t("settings.englishDesc");
  };

  return (
    <div className="space-y-5">
      {/* Live feedback toast */}
      {savedToast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-accent-ring bg-accent-soft px-4 py-2.5 text-xs font-medium text-accent-text"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {savedToast}
        </div>
      )}

      {/* Responsive layout: horizontal tabs on mobile/tablet, sticky rail on desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="lg:col-span-4 xl:col-span-3">
          <nav
            aria-label="Settings sections"
            className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-24 lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-border-subtle lg:bg-surface lg:p-2.5 lg:shadow-card"
          >
            {navTabs.map(({ key, label, subtitle, Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors lg:w-full lg:border-transparent",
                    active
                      ? "border-brand-600 bg-accent-soft text-accent-text lg:border-transparent"
                      : "border-border-subtle bg-surface text-fg-secondary hover:bg-surface-elevated hover:text-fg lg:bg-transparent",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      active
                        ? "bg-brand-600 text-white"
                        : "bg-surface-elevated text-fg-muted",
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{label}</span>
                    <span className="hidden truncate text-[11px] text-fg-muted lg:block">
                      {subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          {/* SECTION 1: DEVICE PERMISSIONS */}
          {activeTab === "permissions" && (
            <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle pb-4">
                <div>
                  <h3 className="text-base font-semibold text-fg">
                    {copy.permissionsSection.heading}
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {copy.permissionsSection.subheading}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void refreshPermissions();
                    showToast(copy.toasts.permsRefreshed);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  {copy.permissionsSection.refreshBtn}
                </button>
              </div>

              {permFeedback && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-info-ring bg-info-soft px-3.5 py-2.5 text-xs leading-relaxed text-info-text"
                >
                  {permFeedback}
                </div>
              )}

              <ul className="mt-4 divide-y divide-border-subtle">
                {permissionItems.map(({ key, title, description, usedIn, Icon }) => {
                  const state = permissions[key];
                  const isBusy = requestingKey === key;
                  const isEnabled = state === "granted" && !disabledPerms[key];
                  const effectivePillState: PermissionStatusState =
                    state === "granted" && disabledPerms[key] ? "prompt" : state;
                  return (
                    <li
                      key={key}
                      className="flex items-start justify-between gap-4 py-4 first:pt-1 last:pb-0 sm:items-center"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-elevated text-info-text ring-1 ring-border-subtle">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-fg">{title}</p>
                            <StatusPill state={effectivePillState} labels={copy.statusPills} />
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-fg-secondary">
                            {description}
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-fg-muted">
                            {copy.permissionsSection.usedInLabel} {usedIn}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 pt-1 sm:pl-2 sm:pt-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          aria-label={title}
                          disabled={isBusy || state === "unsupported" || state === "checking"}
                          onClick={() => void handlePermissionToggle(key, title, isEnabled)}
                          className={cn(
                            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-50",
                            isEnabled ? "bg-brand-600" : "bg-border-strong",
                          )}
                        >
                          <span
                            className={cn(
                              "inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                              isEnabled ? "translate-x-6" : "translate-x-1",
                            )}
                          />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* SECTION 2: APPEARANCE & LANGUAGE */}
          {activeTab === "appearance" && (
            <>
              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="border-b border-border-subtle pb-4">
                  <h3 className="text-base font-semibold text-fg">
                    {t("settings.appearanceTitle")}
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {t("settings.appearanceDesc", {
                      theme:
                        resolvedTheme === "dark" ? t("common.themeDark") : t("common.themeLight"),
                    })}
                    {preference === "system" ? ` ${t("settings.appearanceSystemNote")}` : ""}
                  </p>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {themeOptions.map(({ value, label, description, Icon }) => {
                    const active = preference === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => {
                          setPreference(value);
                          showToast(copy.toasts.themeSwitched(label));
                        }}
                        aria-pressed={active}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                          active
                            ? "border-brand-600 bg-accent-soft ring-1 ring-brand-500/30"
                            : "border-border-subtle bg-surface-elevated/50 hover:border-border-strong hover:bg-surface-elevated",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-lg",
                            active
                              ? "bg-brand-600 text-white"
                              : "bg-surface text-fg-secondary ring-1 ring-border-subtle",
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="mt-3 text-sm font-semibold text-fg">{label}</span>
                        <span className="mt-1 text-xs leading-relaxed text-fg-muted">
                          {description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="border-b border-border-subtle pb-4">
                  <div className="flex items-center gap-2">
                    <Globe2 className="h-4 w-4 text-info-text" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-fg">
                      {t("settings.languageTitle")}
                    </h3>
                  </div>
                  <p className="mt-0.5 text-xs text-fg-muted">{t("settings.languageDesc")}</p>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {LOCALE_OPTIONS.map(({ code, nativeLabel }) => {
                    const active = locale === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setLocale(code);
                          const nextCopy = SETTINGS_CONTENT[code] ?? SETTINGS_CONTENT.en;
                          showToast(nextCopy.toasts.langUpdated(nativeLabel));
                        }}
                        aria-pressed={active}
                        lang={code}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-4 text-left transition-colors",
                          active
                            ? "border-brand-600 bg-accent-soft ring-1 ring-brand-500/30"
                            : "border-border-subtle bg-surface-elevated/50 hover:border-border-strong hover:bg-surface-elevated",
                        )}
                      >
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase",
                            active
                              ? "bg-brand-600 text-white"
                              : "bg-surface text-fg-secondary ring-1 ring-border-subtle",
                          )}
                        >
                          {code}
                        </span>
                        <span className="mt-3 text-base font-semibold text-fg">{nativeLabel}</span>
                        <span className="mt-1 text-xs leading-relaxed text-fg-muted">
                          {localeDesc(code)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {/* SECTION 3: ALERTS & GRIEVANCE DEFAULTS */}
          {activeTab === "preferences" && (
            <>
              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="flex items-center gap-2 border-b border-border-subtle pb-4">
                  <Bell className="h-4 w-4 text-info-text" aria-hidden="true" />
                  <div>
                    <h3 className="text-base font-semibold text-fg">
                      {copy.preferencesSection.notifHeading}
                    </h3>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      {copy.preferencesSection.notifSubheading}
                    </p>
                  </div>
                </div>

                <div className="mt-4 divide-y divide-border-subtle">
                  <ToggleSwitch
                    checked={prefs.statusAlerts}
                    onChange={(v) => updatePref("statusAlerts", v)}
                    label={copy.preferencesSection.statusAlertsLabel}
                    description={copy.preferencesSection.statusAlertsDesc}
                  />
                  <ToggleSwitch
                    checked={prefs.incidentAlerts}
                    onChange={(v) => updatePref("incidentAlerts", v)}
                    label={copy.preferencesSection.incidentAlertsLabel}
                    description={copy.preferencesSection.incidentAlertsDesc}
                  />
                  <ToggleSwitch
                    checked={prefs.verificationReminders}
                    onChange={(v) => updatePref("verificationReminders", v)}
                    label={copy.preferencesSection.verificationRemindersLabel}
                    description={copy.preferencesSection.verificationRemindersDesc}
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="border-b border-border-subtle pb-4">
                  <h3 className="text-base font-semibold text-fg">
                    {copy.preferencesSection.defaultsHeading}
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {copy.preferencesSection.defaultsSubheading}
                  </p>
                </div>

                <div className="mt-4 divide-y divide-border-subtle">
                  <ToggleSwitch
                    checked={prefs.autoAttachWard}
                    onChange={(v) => updatePref("autoAttachWard", v)}
                    label={copy.preferencesSection.rememberWardLabel}
                    description={copy.preferencesSection.rememberWardDesc}
                  />

                  <div className="py-3.5">
                    <label htmlFor="default-ward-select" className="block text-sm font-medium text-fg">
                      {copy.preferencesSection.defaultWardLabel}
                    </label>
                    <p className="mt-0.5 text-xs text-fg-muted">
                      {copy.preferencesSection.defaultWardDesc}
                    </p>
                    <select
                      id="default-ward-select"
                      value={prefs.defaultWard}
                      onChange={(e) => updatePref("defaultWard", e.target.value)}
                      className="mt-2.5 h-10 w-full max-w-sm rounded-xl border border-border-subtle bg-surface-elevated px-3 text-sm text-fg focus:border-brand-500 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      {WARD_OPTIONS.map((ward) => (
                        <option key={ward} value={ward}>
                          {ward}
                        </option>
                      ))}
                    </select>
                  </div>

                  <ToggleSwitch
                    checked={prefs.hideNameOnPublicMap}
                    onChange={(v) => updatePref("hideNameOnPublicMap", v)}
                    label={copy.preferencesSection.hideNameLabel}
                    description={copy.preferencesSection.hideNameDesc}
                  />
                </div>
              </section>
            </>
          )}

          {/* SECTION 4: ACCOUNT & LOCAL DATA */}
          {activeTab === "account" && (
            <>
              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="border-b border-border-subtle pb-4">
                  <h3 className="text-base font-semibold text-fg">
                    {copy.accountSection.heading}
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {copy.accountSection.subheading}
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-subtle bg-surface-elevated text-fg-secondary">
                      {user?.photoURL ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={user.photoURL}
                          alt={user.displayName ?? "User"}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : user ? (
                        <span className="flex h-full w-full items-center justify-center bg-brand-600 text-sm font-bold text-white">
                          {(user.displayName || user.email || "U").charAt(0).toUpperCase()}
                        </span>
                      ) : (
                        <UserRound className="h-5 w-5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg">
                        {user
                          ? user.displayName || copy.accountSection.signedInFallback
                          : copy.accountSection.notSignedIn}
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        {user?.email ?? copy.accountSection.signInHint}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link
                      href="/login?from=citizen"
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-elevated px-3.5 text-xs font-semibold text-fg transition-colors hover:border-border-strong"
                    >
                      {user ? copy.accountSection.manageAccountBtn : copy.accountSection.signInBtn}
                    </Link>
                    {user && (
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-danger-ring bg-danger-soft px-3.5 text-xs font-semibold text-danger-text transition-colors hover:opacity-90"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        {copy.accountSection.logoutBtn}
                      </button>
                    )}
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-border-subtle bg-surface p-5 shadow-card sm:p-6">
                <div className="border-b border-border-subtle pb-4">
                  <h3 className="text-base font-semibold text-fg">
                    {copy.accountSection.localDataHeading}
                  </h3>
                  <p className="mt-0.5 text-xs text-fg-muted">
                    {copy.accountSection.localDataSubheading}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border-subtle bg-surface-elevated/60 p-3.5">
                    <p className="text-xs text-fg-muted">
                      {copy.accountSection.submittedComplaintsLabel}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-fg">{storedStats.complaints}</p>
                  </div>
                  <div className="rounded-xl border border-border-subtle bg-surface-elevated/60 p-3.5">
                    <p className="text-xs text-fg-muted">
                      {copy.accountSection.savedNotificationsLabel}
                    </p>
                    <p className="mt-1 text-2xl font-bold text-fg">{storedStats.notifications}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleClearNotifications}
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    {copy.accountSection.clearNotificationsBtn}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setResetDialogOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-danger-ring bg-danger-soft px-3 text-xs font-semibold text-danger-text transition-colors hover:opacity-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {copy.accountSection.resetLocalDataBtn}
                  </button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>

      <Dialog
        open={resetDialogOpen}
        onClose={() => setResetDialogOpen(false)}
        title={copy.accountSection.resetDialogTitle}
        description={copy.accountSection.resetDialogDesc}
      >
        <div className="flex flex-wrap justify-end gap-2.5">
          <Button type="button" variant="secondary" onClick={() => setResetDialogOpen(false)}>
            {copy.accountSection.cancelBtn}
          </Button>
          <button
            type="button"
            onClick={handleResetLocalData}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-danger-solid px-4 text-sm font-semibold text-white transition-colors hover:opacity-90"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {copy.accountSection.resetConfirmBtn}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
