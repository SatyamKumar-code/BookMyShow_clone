export function Footer() {
  return (
    <footer className="mt-16 bg-[#2A303E] py-8 text-gray-400">
      <div className="mx-auto max-w-7xl px-4 text-center">
        <div className="inline-flex items-center text-lg font-bold tracking-tight text-white">
          book<span className="mx-0.5 rounded bg-bms-crimson px-1.5 py-0.5 text-white">my</span>show
        </div>
        <p className="mt-2 text-xs text-gray-400">
          Real-Time Seat &amp; Event Booking Engine · Powered by MongoDB Atomic Locks, Redis Pub/Sub &amp; Socket.io
        </p>
      </div>
    </footer>
  );
}
