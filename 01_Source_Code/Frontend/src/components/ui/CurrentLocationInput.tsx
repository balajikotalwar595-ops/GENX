"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, LoaderCircle, LocateFixed, MapPin, RefreshCw, X } from "lucide-react";
import Button from "./Button";
import { FormField, TextInput } from "./FormField";
import { useI18n } from "@/i18n/provider";
import {
  detectCurrentLocationAdvanced,
  queryGeolocationPermission,
  type AutoLocationErrorReason,
} from "@/lib/locationAuto";

export interface GeoCoordinates {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export interface ResolvedLocationPayload {
  coordinates: GeoCoordinates;
  address: string;
  landmark: string | null;
  nearestWard: string | null;
  addressResolved: boolean;
  isAuto: boolean;
}

interface CurrentLocationInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  coordinates: GeoCoordinates | null;
  onCoordinatesChange: (coords: GeoCoordinates | null) => void;
  onResolvedLocation?: (details: ResolvedLocationPayload) => void;
  /** When true, automatically triggers smart GPS + reverse-geocoding once on mount if no coordinates exist yet. */
  autoTrigger?: boolean;
  placeholder?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

export default function CurrentLocationInput({
  id,
  label,
  value,
  onChange,
  coordinates,
  onCoordinatesChange,
  onResolvedLocation,
  autoTrigger = false,
  placeholder,
  error,
  required,
  disabled = false,
}: CurrentLocationInputProps) {
  const { t } = useI18n();
  const [locating, setLocating] = useState<boolean>(false);
  const [autoModeActive, setAutoModeActive] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [resolvedAddressNote, setResolvedAddressNote] = useState<boolean>(false);
  const autoTriggeredRef = useRef<boolean>(false);
  const clearedByUserRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const mapReasonToMessage = useCallback(
    (reason: AutoLocationErrorReason): string => {
      switch (reason) {
        case "unsupported":
          return t("location.errUnsupported");
        case "insecure":
          return t("location.errInsecureContext");
        case "denied":
          return t("location.errPermissionDenied");
        case "unavailable":
          return t("location.errPositionUnavailable");
        case "timeout":
          return t("location.errTimeout");
        default:
          return t("location.errGeneric");
      }
    },
    [t],
  );

  const runLocationDetection = useCallback(
    async (isAuto: boolean): Promise<void> => {
      if (disabled) return;
      if (!isAuto) setGeoError(null);
      setLocating(true);
      setAutoModeActive(isAuto);

      const result = await detectCurrentLocationAdvanced();
      if (!mountedRef.current) return;

      setLocating(false);
      setAutoModeActive(false);

      if (!result.ok) {
        // Stay completely silent on background auto-trigger failures so we never nag the user.
        if (!isAuto) {
          setGeoError(mapReasonToMessage(result.reason));
        }
        return;
      }

      setGeoError(null);
      setResolvedAddressNote(result.addressResolved);
      onCoordinatesChange(result.coordinates);

      if (onResolvedLocation) {
        onResolvedLocation({
          coordinates: result.coordinates,
          address: result.address,
          landmark: result.landmark,
          nearestWard: result.nearestWard,
          addressResolved: result.addressResolved,
          isAuto,
        });
      } else if (!value.trim() || !isAuto) {
        onChange(result.address);
      }
    },
    [disabled, mapReasonToMessage, onChange, onCoordinatesChange, onResolvedLocation, value],
  );

  // Smart one-time auto-trigger when manual form opens (if not already pinned & not denied).
  useEffect(() => {
    if (!autoTrigger || disabled || autoTriggeredRef.current || clearedByUserRef.current) return;
    if (coordinates) {
      autoTriggeredRef.current = true;
      return;
    }
    autoTriggeredRef.current = true;

    void (async () => {
      const perm = await queryGeolocationPermission();
      if (!mountedRef.current || perm === "denied" || clearedByUserRef.current) return;
      await runLocationDetection(true);
    })();
  }, [autoTrigger, coordinates, disabled, runLocationDetection]);

  const handleClearCoords = (): void => {
    clearedByUserRef.current = true;
    setResolvedAddressNote(false);
    setGeoError(null);
    onCoordinatesChange(null);
  };

  const accuracyBadge =
    coordinates?.accuracyMeters !== undefined
      ? coordinates.accuracyMeters <= 35
        ? "High GPS precision"
        : coordinates.accuracyMeters <= 150
          ? "Good GPS accuracy"
          : "Approximate area"
      : null;

  return (
    <div className="space-y-3">
      <FormField id={id} label={label} required={required} error={error}>
        <TextInput
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
        />
      </FormField>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-xs leading-relaxed text-fg-muted">
          {locating && autoModeActive
            ? "Auto-detecting your live GPS coordinates & street address..."
            : t("location.explanation")}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || locating}
          onClick={() => {
            clearedByUserRef.current = false;
            void runLocationDetection(false);
          }}
          className="w-full sm:w-auto"
        >
          {locating ? (
            <LoaderCircle className="h-4 w-4 animate-spin text-info-text" aria-hidden="true" />
          ) : coordinates ? (
            <RefreshCw className="h-3.5 w-3.5 text-info-text" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4 text-info-text" aria-hidden="true" />
          )}
          {locating
            ? t("location.locatingBtn")
            : coordinates
              ? "Refresh GPS"
              : t("location.useCurrentBtn")}
        </Button>
      </div>

      {geoError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-danger-ring bg-danger-soft px-3.5 py-2.5 text-xs text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="leading-relaxed">{geoError}</p>
        </div>
      )}

      {coordinates && (
        <div className="rounded-xl border border-info-ring bg-info-soft p-3.5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 font-semibold text-info-text">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {resolvedAddressNote
                  ? "Live GPS & Street Address Auto-Detected"
                  : t("location.capturedTitle")}
              </span>
              {accuracyBadge && (
                <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium text-fg-secondary ring-1 ring-border-subtle">
                  {accuracyBadge}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleClearCoords}
              disabled={disabled}
              className="inline-flex items-center gap-1 font-medium text-fg-secondary hover:text-fg disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t("location.clearCoordsBtn")}
            </button>
          </div>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-fg">
            <div className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3 text-info-text" aria-hidden="true" />
              <dt className="inline font-sans text-fg-muted">{t("location.latLabel")}: </dt>
              <dd className="inline font-semibold">{coordinates.lat.toFixed(5)}</dd>
            </div>
            <div>
              <dt className="inline font-sans text-fg-muted">{t("location.lngLabel")}: </dt>
              <dd className="inline font-semibold">{coordinates.lng.toFixed(5)}</dd>
            </div>
            {coordinates.accuracyMeters !== undefined && (
              <div className="font-sans text-fg-muted">
                {t("location.accuracyLabel", { meters: coordinates.accuracyMeters })}
              </div>
            )}
          </dl>
        </div>
      )}
    </div>
  );
}
