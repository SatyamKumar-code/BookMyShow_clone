function formatIcsDateUtc(dateInput) {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return '';
    return d
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(val) {
    return String(val || '')
        .replace(/\\/g, '\\\\')
        .replace(/\n/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
}

/**
 * Generate a standard iCalendar (.ics) pass for Google/Apple/Outlook Calendars.
 */
export function buildTicketIcsContent(booking) {
    if (!booking?.showId?.startTime) return '';
    const start = new Date(booking.showId.startTime);
    const durationMin = Number(booking.eventId?.durationMinutes) || 120;
    const end = new Date(start.getTime() + durationMin * 60 * 1000);

    const seatList = (booking.seats || []).map((s) => s.seatId).join(', ');
    const summary = `${booking.eventId?.title || 'Show'} (${booking.bookingCode})`;
    const location = `${booking.venueId?.name || 'Venue'} - ${booking.venueId?.screenName || ''}, ${booking.venueId?.city || ''
        }`;
    const description = `Seats: ${seatList}\\nBooking ID: ${booking.bookingCode}\\nGate entry opens 30 minutes prior to showtime.`;

    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//BookMyShow Clone//M-Ticket//EN',
        'BEGIN:VEVENT',
        `UID:${booking.bookingCode}@bookmyshow.local`,
        `DTSTAMP:${formatIcsDateUtc(new Date())}`,
        `DTSTART:${formatIcsDateUtc(start)}`,
        `DTEND:${formatIcsDateUtc(end)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `LOCATION:${escapeIcsText(location)}`,
        `DESCRIPTION:${description}`,
        'END:VEVENT',
        'END:VCALENDAR',
    ].join('\r\n');
}

