"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";

interface LiveCameraCaptureDialogProps {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}

export default function LiveCameraCaptureDialog({
  open,
  onClose,
  onCapture,
}: LiveCameraCaptureDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [starting, setStarting] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearCaptured = useCallback(() => {
    setCapturedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCapturedBlob(null);
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setCameraError(null);

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Live camera preview is not supported in this browser or requires HTTPS. Use device camera capture below.",
        );
        return;
      }

      setStarting(true);
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available webcam if ideal facingMode fails on desktop
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setCameraError(
            "Camera permission was denied. Please allow camera access in your browser address bar and try again.",
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setCameraError("No camera device was found on this system.");
        } else {
          setCameraError("Could not start camera. Make sure no other app is using it.");
        }
      } finally {
        setStarting(false);
      }
    },
    [stopStream],
  );

  useEffect(() => {
    if (!open) {
      stopStream();
      clearCaptured();
      setCameraError(null);
      return;
    }

    if (!capturedUrl) {
      void startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [open, facingMode, capturedUrl, startCamera, stopStream, clearCaptured]);

  const handleCaptureFrame = (): void => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopStream();
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedUrl(url);
      },
      "image/jpeg",
      0.88,
    );
  };

  const handleConfirmPhoto = (): void => {
    if (!capturedBlob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const file = new File([capturedBlob], `camera-photo-${stamp}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
    onCapture(file);
    clearCaptured();
    stopStream();
    onClose();
  };

  const handleRetake = (): void => {
    clearCaptured();
  };

  const handleSwitchCamera = (): void => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        stopStream();
        clearCaptured();
        onClose();
      }}
      title="Take Civic Evidence Photo"
      description="Capture a live photo directly from your camera to attach and analyze with NEXTCIV AI."
    >
      <div className="space-y-4">
        <input
          ref={nativeInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            onCapture(picked);
            stopStream();
            clearCaptured();
            onClose();
          }}
        />

        {cameraError ? (
          <div className="space-y-3">
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger-ring bg-danger-soft p-3.5 text-xs leading-relaxed text-danger-text"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{cameraError}</span>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void startCamera(facingMode)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Camera
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => nativeInputRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Open Device Camera
              </Button>
            </div>
          </div>
        ) : capturedUrl ? (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={capturedUrl}
                alt="Captured camera preview"
                className="max-h-[360px] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button type="button" variant="secondary" size="sm" onClick={handleRetake}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retake
              </Button>
              <Button type="button" variant="primary" size="sm" onClick={handleConfirmPhoto}>
                <Check className="h-4 w-4" aria-hidden="true" />
                Use Photo
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-64 w-full object-cover sm:h-80"
              />
              {starting && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-xs font-medium text-white">
                  <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
                  <span>Starting camera...</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={starting}
                onClick={handleSwitchCamera}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-elevated px-3 text-xs font-medium text-fg-secondary transition-colors hover:border-border-strong hover:text-fg disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Switch Camera
              </button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    stopStream();
                    onClose();
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={starting}
                  onClick={handleCaptureFrame}
                >
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  Capture Photo
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
