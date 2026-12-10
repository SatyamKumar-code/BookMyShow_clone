const MANIFEST_STORAGE_KEY = 'bms_offline_manifests_v1';
const QUEUE_STORAGE_KEY = 'bms_offline_scan_queue_v1';

export function getCachedManifestsMap() {
  try {
    const raw = localStorage.getItem(MANIFEST_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveShowManifest(manifest) {
  if (!manifest?.show?._id) return getCachedManifestsMap();
  const map = getCachedManifestsMap();
  map[manifest.show._id] = manifest;
  localStorage.setItem(MANIFEST_STORAGE_KEY, JSON.stringify(map));
  return map;
}

export function getOfflineScanQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function clearOfflineScanQueue() {
  localStorage.removeItem(QUEUE_STORAGE_KEY);
  return [];
}

function saveOfflineScanQueue(queue) {
  localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(queue));
  return queue;
}

function parseOfflineInput(rawPayload) {
  const trimmed = String(rawPayload || '').trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      return {
        isJson: true,
        bookingCode: String(parsed.bookingCode || '').trim().toUpperCase(),
        providedSig: String(parsed.sig || '').trim(),
      };
    } catch {
      return { isJson: true, bookingCode: '', providedSig: '', invalidJson: true };
    }
  }
  return {
    isJson: false,
    bookingCode: trimmed.toUpperCase(),
    providedSig: '',
  };
}

/**
 * Validate a scanned QR ticket against cached show manifests when the gate network is offline.
 */
export function validateAndQueueOfflineScan(rawPayload, now = new Date()) {
  const parsed = parseOfflineInput(rawPayload);
  if (parsed.invalidJson || !parsed.bookingCode) {
    return {
      valid: false,
      code: 'FORGED_QR',
      message: 'Malformed QR payload during offline verification.',
      ticket: null,
    };
  }

  const manifests = Object.values(getCachedManifestsMap());
  if (manifests.length === 0) {
    return {
      valid: false,
      code: 'NO_OFFLINE_MANIFEST',
      message:
        'Network offline and no Gate Manifest cached. Cache manifests from Next 7 Days schedule while online.',
      ticket: null,
    };
  }

  let matchedManifest = null;
  let matchedTicket = null;
  for (const m of manifests) {
    const found = (m.tickets || []).find((t) => t.bookingCode === parsed.bookingCode);
    if (found) {
      matchedManifest = m;
      matchedTicket = found;
      break;
    }
  }

  if (!matchedTicket || !matchedManifest) {
    return {
      valid: false,
      code: 'NOT_FOUND',
      message: `Booking "${parsed.bookingCode}" not found in any cached show manifest.`,
      ticket: null,
    };
  }

  const snapshot = {
    bookingCode: matchedTicket.bookingCode,
    customerName: matchedTicket.holderName || 'Customer',
    eventTitle: matchedManifest.show.eventTitle,
    venueName: matchedManifest.show.venueName,
    screenName: matchedManifest.show.screenName,
    showStartTime: matchedManifest.show.startTime,
    seats: matchedTicket.seats || [],
    checkedInSeats: matchedTicket.checkedInSeats || [],
    remainingSeats: [],
  };

  if (
    parsed.isJson &&
    matchedTicket.qrSignature &&
    parsed.providedSig !== matchedTicket.qrSignature
  ) {
    return {
      valid: false,
      code: 'FORGED_QR',
      message: 'Offline Security Alert: QR signature mismatch against cached manifest.',
      ticket: snapshot,
    };
  }

  const startMs = new Date(matchedManifest.show.startTime).getTime();
  const durationMin = Number(matchedManifest.show.durationMinutes) || 120;
  const openMs = startMs - 30 * 60 * 1000;
  const halfTimeMs = startMs + Math.floor(durationMin / 2) * 60 * 1000;
  const nowMs = now.getTime();

  if (nowMs < openMs) {
    return {
      valid: false,
      code: 'TOO_EARLY',
      message: 'Offline check: Gate scanning opens 30 minutes before showtime.',
      ticket: snapshot,
    };
  }
  if (nowMs > halfTimeMs) {
    return {
      valid: false,
      code: 'MISSED_SHOW',
      message: 'Offline check: Show half-time has already passed.',
      ticket: snapshot,
    };
  }

  const queue = getOfflineScanQueue();
  const alreadyQueuedOffline = queue.some((q) => q.bookingCode === matchedTicket.bookingCode);
  if (matchedTicket.entryStatus === 'checked_in' || alreadyQueuedOffline) {
    return {
      valid: false,
      code: 'ALREADY_SCANNED',
      message: `Duplicate scan rejected offline: ${matchedTicket.bookingCode} is already checked in.`,
      ticket: snapshot,
    };
  }

  const nextQueue = [
    ...queue,
    {
      offlineId: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      bookingCode: matchedTicket.bookingCode,
      qrPayload: String(rawPayload),
      scannedAt: now.toISOString(),
    },
  ];
  saveOfflineScanQueue(nextQueue);

  return {
    valid: true,
    code: 'OFFLINE_QUEUED',
    offlineQueued: true,
    message: `Verified Offline! Saved to sync queue (${nextQueue.length} pending).`,
    ticket: snapshot,
  };
}
