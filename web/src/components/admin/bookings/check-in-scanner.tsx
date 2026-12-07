"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CameraOff, CircleCheck, SwitchCamera, X } from "lucide-react";
import { Alert } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { checkInByCode } from "@/lib/actions/bookings";

type Scan = { code: string } | { error: string };
type Outcome = { ok: boolean; message: string };

/** Minimal typing for the browser's built-in QR reader, which TypeScript's DOM types don't include yet. */
type Detector = { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> };
type DetectorConstructor = { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

/** How long a result stays on screen before scanning resumes, and how long the same code is ignored. */
const RESULT_MS = 2500;
const REPEAT_MS = 6000;

/**
 * Reads a scanned QR code. Booking passes hold the admin bookings link with `?checkin=CODE`;
 * a bare code (typed into another QR generator, say) works too.
 */
export function codeFromScan(text: string): Scan {
  const value = text.trim();
  try {
    const url = new URL(value);
    const code = url.searchParams.get("checkin");
    if (code) return { code: code.toUpperCase().slice(0, 12) };
    if (url.pathname.startsWith("/check-in/")) return { error: "That's the reception poster for customers. Scan the QR code on the customer's booking pass instead." };
    return { error: "That QR code isn't a booking pass." };
  } catch {
    return /^[A-Z0-9-]{4,12}$/i.test(value) ? { code: value.toUpperCase() } : { error: "That QR code isn't a booking pass." };
  }
}

/** Builds a frame reader: the built-in BarcodeDetector where the browser has one, otherwise jsQR. */
async function createReader(canvas: HTMLCanvasElement): Promise<(video: HTMLVideoElement) => Promise<string | null>> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
  if (Native && (await Native.getSupportedFormats().catch((): string[] => [])).includes("qr_code")) {
    const detector = new Native({ formats: ["qr_code"] });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  }

  const { default: jsQR } = await import("jsqr");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    if (!context || !video.videoWidth) return null;
    // A smaller frame decodes much faster and is still plenty for a pass held up to the camera.
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

function cameraError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Camera access is blocked. Allow the camera for this site in your browser settings, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No camera found on this device. Type the code instead.";
  if (name === "NotReadableError") return "The camera is being used by another app. Close it and try again.";
  if (!window.isSecureContext || !navigator.mediaDevices) return "The camera only works over a secure (https) connection.";
  return "Couldn't start the camera. Type the code instead.";
}

/**
 * Front desk scanner. Point the device's camera at a customer's booking pass and they're checked in
 * straight away, then it's ready for the next person, so a queue moves quickly.
 */
export function CheckInScanner({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const busy = useRef(false);
  const lastCode = useRef<{ code: string; at: number } | null>(null);

  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState<number | null>(null);
  const [starting, setStarting] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const handle = useCallback(async (text: string) => {
    const scan = codeFromScan(text);
    const now = Date.now();
    if ("code" in scan && lastCode.current?.code === scan.code && now - lastCode.current.at < REPEAT_MS) return;

    busy.current = true;
    if ("error" in scan) {
      setOutcome({ ok: false, message: scan.error });
    } else {
      lastCode.current = { code: scan.code, at: now };
      setChecking(true);
      const response = await checkInByCode(scan.code);
      setChecking(false);
      const ok = response.ok === true;
      setOutcome({ ok, message: response.message ?? (ok ? "Checked in." : `Couldn't check in ${scan.code}.`) });
      if (ok) navigator.vibrate?.(120);
    }
    window.setTimeout(() => {
      setOutcome(null);
      busy.current = false;
    }, RESULT_MS);
  }, []);

  // Start (or restart, after switching) the camera and read frames until the dialog closes.
  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;

    async function start() {
      setStarting(true);
      setProblem(null);
      try {
        const deviceId = cameraIndex !== null ? cameras[cameraIndex]?.deviceId : undefined;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: "environment" } },
        });
        if (stopped) return;
        const element = video.current!;
        element.srcObject = stream;
        await element.play();

        // Device labels are only available once the camera has been allowed.
        if (cameras.length === 0) {
          const found = (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === "videoinput");
          if (!stopped && found.length > 1) setCameras(found);
        }

        const read = await createReader(canvas.current!);
        setStarting(false);
        const tick = async () => {
          if (stopped) return;
          if (!busy.current && element.readyState >= element.HAVE_ENOUGH_DATA) {
            const text = await read(element).catch(() => null);
            if (text && !stopped) await handle(text);
          }
          timer = window.setTimeout(tick, 150);
        };
        tick();
      } catch (error) {
        if (!stopped) {
          setStarting(false);
          setProblem(cameraError(error));
        }
      }
    }

    start();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // `cameras` only fills in once; switching is driven by `cameraIndex`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraIndex, handle]);

  function switchCamera() {
    setCameraIndex((current) => ((current ?? 0) + 1) % cameras.length);
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && dialog.current?.close()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-foreground shadow-pop backdrop:bg-navy-950/60"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-base font-bold">Scan a booking pass</h2>
          <p className="mt-0.5 text-sm text-muted">Hold the QR code on the customer&apos;s pass up to the camera.</p>
        </div>
        <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg p-1.5 text-muted hover:bg-surface-muted" aria-label="Close scanner">
          <X className="size-4" />
        </button>
      </div>

      <div className="p-5">
        <div className="relative aspect-square overflow-hidden rounded-xl bg-navy-950">
          <video ref={video} muted playsInline className="size-full object-cover" aria-label="Camera preview" />
          <canvas ref={canvas} className="hidden" />

          {!problem && !starting && !outcome && (
            <div className="pointer-events-none absolute inset-[18%] rounded-2xl border-[3px] border-white/85 shadow-[0_0_0_9999px_rgba(10,14,32,0.35)]" aria-hidden />
          )}
          {(starting || checking) && !problem && (
            <div className="absolute inset-0 flex items-center justify-center bg-navy-950/50">
              <DotLoader className="text-white" label={checking ? "Checking in" : "Starting camera"} />
            </div>
          )}
          {problem && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <CameraOff className="size-8" />
              <p className="text-sm">{problem}</p>
            </div>
          )}
          {outcome && (
            <div className={`absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white ${outcome.ok ? "bg-success/90" : "bg-danger/90"}`} role="status">
              {outcome.ok ? <CircleCheck className="size-12" /> : <AlertCircle className="size-12" />}
              <p className="text-base font-semibold" data-private>{outcome.message}</p>
            </div>
          )}
        </div>

        {problem && (
          <Alert tone="danger" icon={CameraOff} className="mt-4">
            You can still check people in by typing the code from their confirmation.
          </Alert>
        )}

        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">Each scan checks the customer in straight away.</p>
          {cameras.length > 1 && (
            <Button type="button" variant="outline" size="sm" onClick={switchCamera}>
              <SwitchCamera className="size-4" /> Switch camera
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
