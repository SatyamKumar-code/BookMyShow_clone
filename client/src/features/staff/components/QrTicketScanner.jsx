import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  QrCode,
  Search,
  XCircle,
} from 'lucide-react';
import { formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { staffApi } from '../api/staffApi.js';

export function QrTicketScanner({ onScanComplete }) {
  const scannerElementId = useId().replace(/:/g, '_');
  const html5QrRef = useRef(null);
  const lastScannedRef = useRef({ text: '', time: 0 });
  const fileInputRef = useRef(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [isValidating, setIsValidating] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  async function stopCamera() {
    const instance = html5QrRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch {
        // Ignore cleanup errors on already-stopped instances
      }
      html5QrRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  async function submitPayload(rawPayload) {
    const trimmed = String(rawPayload || '').trim();
    if (!trimmed) return;

    setIsValidating(true);
    try {
      const result = await staffApi.scanTicket(trimmed);
      setScanResult(result);
      if (onScanComplete) {
        onScanComplete(result);
      }
    } catch (err) {
      setScanResult({
        valid: false,
        code: 'ERROR',
        message: err.message || 'Failed to validate ticket',
        ticket: null,
      });
    } finally {
      setIsValidating(false);
    }
  }

  async function startCamera() {
    setCameraError('');
    try {
      await stopCamera();
      const qr = new Html5Qrcode(scannerElementId);
      html5QrRef.current = qr;

      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastScannedRef.current.text &&
            now - lastScannedRef.current.time < 3000
          ) {
            return;
          }
          lastScannedRef.current = { text: decodedText, time: now };
          submitPayload(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      setCameraActive(true);
    } catch (err) {
      setCameraError(
        err?.message || 'Camera unavailable or permission denied. Use QR image upload or manual code.'
      );
      await stopCamera();
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');

    try {
      const wasActive = cameraActive;
      if (wasActive) {
        await stopCamera();
      }
      const qr = new Html5Qrcode(scannerElementId);
      const decodedText = await qr.scanFile(file, false);
      await qr.clear();
      await submitPayload(decodedText);
    } catch {
      setScanResult({
        valid: false,
        code: 'UNREADABLE_IMAGE',
        message: 'Could not detect a valid QR code in the uploaded image.',
        ticket: null,
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    submitPayload(manualInput);
  }

  const isTooEarly = scanResult?.code === 'TOO_EARLY';
  const resultTheme = scanResult?.valid
    ? 'border-bms-green bg-emerald-50 text-emerald-950'
    : isTooEarly
      ? 'border-amber-400 bg-amber-50 text-amber-950'
      : 'border-bms-crimson bg-red-50 text-red-950';

  const ResultIcon = scanResult?.valid
    ? CheckCircle2
    : isTooEarly
      ? AlertTriangle
      : XCircle;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Scanner Controls */}
      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-bms-crimson" />
            <h3 className="text-base font-bold text-bms-text">QR Gate Scanner</h3>
          </div>

          <div className="flex flex-wrap gap-2">
            {cameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 rounded-md bg-bms-slate px-3 py-1.5 text-xs font-semibold text-white hover:bg-bms-slate-dark"
              >
                <CameraOff className="h-3.5 w-3.5" /> Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 rounded-md bg-bms-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-bms-crimson-hover"
              >
                <Camera className="h-3.5 w-3.5" /> Start Camera
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-bms-text hover:bg-gray-50"
            >
              <ImageUp className="h-3.5 w-3.5" /> Scan QR Image
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </div>
        </div>

        {/* Camera Viewport */}
        <div className="overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-950/5">
          <div id={scannerElementId} className="min-h-[220px] w-full" />
          {!cameraActive && (
            <p className="py-3 text-center text-xs text-bms-muted">
              Click <strong>Start Camera</strong> for live QR scanning, upload a QR screenshot, or
              enter a booking code below.
            </p>
          )}
        </div>

        {cameraError && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {cameraError}
          </div>
        )}

        {/* Manual Booking Code / QR JSON Fallback */}
        <form onSubmit={handleManualSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Enter Booking Code (e.g. BMS-2026-8F4A2C) or QR JSON"
              className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-xs font-medium text-bms-text focus:border-bms-crimson focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isValidating || !manualInput.trim()}
            className="rounded-md bg-bms-slate px-4 py-2 text-xs font-semibold text-white hover:bg-bms-slate-dark disabled:opacity-50"
          >
            {isValidating ? 'Checking...' : 'Validate'}
          </button>
        </form>
      </div>

      {/* Live Validation Result Panel */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-6">
        <h3 className="text-base font-bold text-bms-text">Validation Result</h3>
        <p className="text-xs text-bms-muted">
          Entry allowed from <strong>30 minutes before showtime</strong> until{' '}
          <strong>show half-time</strong>. Second scans are rejected automatically.
        </p>

        {!scanResult && (
          <div className="mt-8 rounded-lg border border-dashed border-gray-200 bg-gray-50 p-10 text-center text-xs text-bms-muted">
            Scan a customer QR pass or enter a Booking ID to verify entry eligibility.
          </div>
        )}

        {scanResult && (
          <div className={`mt-5 rounded-xl border-2 p-5 ${resultTheme}`}>
            <div className="flex items-start gap-3">
              <ResultIcon
                className={`mt-0.5 h-6 w-6 shrink-0 ${
                  scanResult.valid
                    ? 'text-bms-green'
                    : isTooEarly
                      ? 'text-amber-600'
                      : 'text-bms-crimson'
                }`}
              />
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold uppercase tracking-wide">
                    {scanResult.valid
                      ? 'Valid Ticket — Entry Granted'
                      : scanResult.code === 'WRONG_VENUE'
                        ? 'Wrong Venue — Access Denied'
                        : scanResult.code.replace(/_/g, ' ')}
                  </span>
                  {scanResult.ticket?.bookingCode && (
                    <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-xs font-bold">
                      {scanResult.ticket.bookingCode}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-medium">{scanResult.message}</p>
              </div>
            </div>

            {scanResult.ticket && (
              <div className="mt-4 space-y-2 rounded-lg bg-white/90 p-3.5 text-xs text-bms-text">
                <div className="flex justify-between gap-2">
                  <span className="text-bms-muted">Customer</span>
                  <span className="font-bold">{scanResult.ticket.customerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-bms-muted">Event</span>
                  <span className="font-semibold">{scanResult.ticket.eventTitle}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-bms-muted">Venue &amp; Show</span>
                  <span className="text-right">
                    {scanResult.ticket.venueName} ({scanResult.ticket.screenName}) ·{' '}
                    {scanResult.ticket.showStartTime
                      ? `${formatShortDate(scanResult.ticket.showStartTime)} ${formatShowTime(
                          scanResult.ticket.showStartTime
                        )}`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2">
                  <span className="text-bms-muted">Seats ({scanResult.ticket.seats?.length})</span>
                  <span className="rounded bg-bms-slate px-2 py-0.5 font-bold text-white">
                    {scanResult.ticket.seats?.join(', ')}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
