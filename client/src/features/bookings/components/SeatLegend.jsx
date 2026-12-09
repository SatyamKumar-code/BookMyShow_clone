export function SeatLegend() {
  const items = [
    {
      label: 'Available',
      boxClass: 'border border-bms-green bg-white',
    },
    {
      label: 'Selected',
      boxClass: 'border border-bms-green bg-bms-green',
    },
    {
      label: 'Locked by others',
      boxClass: 'border border-amber-500 bg-amber-100 animate-pulse',
    },
    {
      label: 'Booked',
      boxClass: 'border border-gray-300 bg-bms-booked',
    },
    {
      label: 'Blocked / Hold',
      boxClass: 'border border-slate-400 bg-slate-200',
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-5 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-xs text-bms-muted shadow-sm">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2">
          <span className={`inline-block h-4 w-4 rounded ${item.boxClass}`} />
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}
