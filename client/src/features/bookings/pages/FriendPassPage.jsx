import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MapPin, Printer, Ticket } from 'lucide-react';
import { formatShortDate, formatShowTime } from '../../../shared/utils/formatters.js';
import { bookingsApi } from '../api/bookingsApi.js';

export function FriendPassPage() {
  const { bookingCode, seatId } = useParams();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const passQuery = useQuery({
    queryKey: ['friend-pass', bookingCode, seatId, token],
    queryFn: () => bookingsApi.getFriendPass({ bookingCode, seatId, token }),
    enabled: Boolean(bookingCode && seatId),
  });

  if (passQuery.isLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-bms-muted">
        Loading Seat M-Ticket Pass...
      </div>
    );
  }

  const pass = passQuery.data;
  if (passQuery.isError || !pass) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-semibold text-bms-crimson">
          {passQuery.error?.message || 'Friend Seat Pass invalid or unavailable'}
        </p>
        <Link to="/" className="mt-4 inline-block text-xs font-bold text-bms-slate underline">
          Browse Events
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lg">
        <div className="flex gap-4 bg-bms-slate p-5 text-white">
          <img
            src={pass.event?.posterUrl}
            alt={pass.event?.title}
            className="h-24 w-16 shrink-0 rounded-md object-cover shadow"
          />
          <div className="flex-1">
            <span className="rounded bg-bms-crimson px-2 py-0.5 text-[10px] font-bold uppercase">
              Friend Seat Pass · {pass.seatId}
            </span>
            <h1 className="mt-1.5 text-lg font-bold leading-snug">{pass.event?.title}</h1>
            <p className="mt-1 text-xs text-gray-300">
              {pass.show?.language} · {pass.show?.format}
            </p>
            <p className="mt-1 text-xs font-medium text-white">
              {formatShortDate(pass.show?.startTime)} · {formatShowTime(pass.show?.startTime)}
            </p>
          </div>
        </div>

        <div className="space-y-3 border-b border-dashed border-gray-300 p-5 text-xs">
          <div className="flex items-start gap-2 text-bms-muted">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-bms-crimson" />
            <div>
              <p className="font-semibold text-bms-text">{pass.venue?.name}</p>
              <p>
                {pass.venue?.screenName} · {pass.venue?.city}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-gray-50 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] uppercase text-bms-muted">Assigned Seat</p>
              <p className="text-base font-extrabold text-bms-text">
                {pass.seatId}{' '}
                <span className="text-xs font-normal text-bms-muted">({pass.tier})</span>
              </p>
            </div>
            {pass.checkedIn ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" /> Checked In
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-bms-green/10 px-2.5 py-1 text-[11px] font-bold text-bms-green">
                <Ticket className="h-3.5 w-3.5" /> Ready for Gate
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center p-6 text-center">
          {pass.qrCodeDataUrl && (
            <img
              src={pass.qrCodeDataUrl}
              alt={`Gate QR for ${pass.bookingCode}`}
              className="h-44 w-44 rounded-lg border border-gray-200 p-1"
            />
          )}
          <p className="mt-3 text-[11px] uppercase tracking-wider text-bms-muted">Booking ID</p>
          <p className="font-mono text-base font-bold text-bms-text">{pass.bookingCode}</p>
          <p className="mt-1 text-xs text-bms-muted">
            Present this QR at the gate — staff can check in Seat {pass.seatId} individually.
          </p>

          <button
            type="button"
            onClick={() => window.print()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-gray-300 px-4 py-2 text-xs font-semibold text-bms-text hover:bg-gray-50"
          >
            <Printer className="h-3.5 w-3.5" /> Print Seat Pass
          </button>
        </div>
      </div>
    </div>
  );
}
