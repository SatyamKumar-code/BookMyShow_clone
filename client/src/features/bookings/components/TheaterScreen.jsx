export function TheaterScreen() {
  return (
    <div className="mb-8 flex flex-col items-center">
      <svg
        viewBox="0 0 420 34"
        className="h-8 w-72 text-sky-300 drop-shadow-[0_6px_12px_rgba(125,211,252,0.45)] sm:w-96"
        aria-hidden="true"
      >
        <path
          d="M 12 28 Q 210 2 408 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>
      <p className="mt-1 text-xs font-medium tracking-wide text-bms-muted">
        All eyes this way please!
      </p>
    </div>
  );
}
