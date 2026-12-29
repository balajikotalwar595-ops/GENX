"use client";

import { useState } from "react";
import { AlertCircle, LoaderCircle, LocateFixed, MapPin, X } from "lucide-react";
import Button from "./Button";
import { FormField, TextInput } from "./FormField";
import { useI18n } from "@/i18n/provider";

export interface GeoCoordinates {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

interface CurrentLocationInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  coordinates: GeoCoordinates | null;
  onCoordinatesChange: (coords: GeoCoordinates | null) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}

function isLocalOrSecureContext(): boolean {
  if (typeof window === "undefined") return true;
  if (window.isSecureContext) return true;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

/**
 * Reusable address + explicit opt-in browser Geolocation component.
 * Never requests location automatically on mount and never tracks in the background.
 * Intended for both the Complaint form and the future Registration form.
 */
export default function CurrentLocationInput({
  id,
  label,
  value,
  onChange,
  coordinates,
  onCoordinatesChange,
  placeholder,
  error,
  required,
  disabled = false,
}: CurrentLocationInputProps) {
  const { t } = useI18n();
  const [locating, setLocating] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleUseCurrentLocation = (): void => {
    setGeoError(null);

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoError(t("location.errUnsupported"));
      return;
    }

    if (!isLocalOrSecureContext()) {
      setGeoError(t("location.errInsecureContext"));
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setGeoError(null);
        onCoordinatesChange({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyMeters: Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : undefined,
        });
      },
      (err) => {
        setLocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setGeoError(t("location.errPermissionDenied"));
            break;
          case err.POSITION_UNAVAILABLE:
            setGeoError(t("location.errPositionUnavailable"));
            break;
          case err.TIMEOUT:
            setGeoError(t("location.errTimeout"));
            break;
          default:
            setGeoError(t("location.errGeneric"));
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  };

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

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-xl text-xs leading-relaxed text-fg-muted">
          {t("location.explanation")}
        </p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || locating}
          onClick={handleUseCurrentLocation}
          className="w-full sm:w-auto"
        >
          {locating ? (
            <LoaderCircle className="h-4 w-4 animate-spin text-info-text" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4 text-info-text" aria-hidden="true" />
          )}
          {locating ? t("location.locatingBtn") : t("location.useCurrentBtn")}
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
            <div className="flex items-center gap-1.5 font-semibold text-info-text">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t("location.capturedTitle")}
            </div>
            <button
              type="button"
              onClick={() => onCoordinatesChange(null)}
              disabled={disabled}
              className="inline-flex items-center gap-1 font-medium text-fg-secondary hover:text-fg disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t("location.clearCoordsBtn")}
            </button>
          </div>
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-fg">
            <div>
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
          <p className="mt-2 text-[11px] leading-relaxed text-fg-secondary">
            {t("location.noReverseGeocodeNote")}
          </p>
        </div>
      )}
    </div>
  );
}
