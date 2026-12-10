import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CITIES, VENUE_AMENITIES } from '../../../shared/utils/constants.js';
import { formatCurrency } from '../../../shared/utils/formatters.js';

const DEFAULT_TIERS = [
  { name: 'Recliner', rows: 'A, B', price: 600 },
  { name: 'Executive', rows: 'C, D, E', price: 350 },
  { name: 'Normal', rows: 'F, G, H', price: 220 },
];

const DEFAULT_GA_ZONES = [
  { name: 'Fan Pit', capacity: 500, price: 1999 },
  { name: 'VIP Lounge', capacity: 150, price: 3499 },
  { name: 'Silver Stand', capacity: 1200, price: 799 },
];

export function SeatLayoutBuilder({ onCreateVenue, isSubmitting }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState(CITIES[0]);
  const [address, setAddress] = useState('');
  const [screenName, setScreenName] = useState('Audi 1');
  const [seatingMode, setSeatingMode] = useState('seated');
  const [rows, setRows] = useState(8);
  const [cols, setCols] = useState(12);
  const [aisles, setAisles] = useState([6]);
  const [amenities, setAmenities] = useState(['M-Ticket', 'Food Court']);
  const [tiers, setTiers] = useState(DEFAULT_TIERS);
  const [zones, setZones] = useState(DEFAULT_GA_ZONES);
  const [errorMsg, setErrorMsg] = useState('');

  const rowLabels = useMemo(
    () => Array.from({ length: Number(rows) || 1 }, (_, i) => String.fromCharCode(65 + i)),
    [rows]
  );

  const parsedRowTierMap = useMemo(() => {
    const map = new Map();
    for (const tier of tiers) {
      const list = String(tier.rows || '')
        .split(',')
        .map((r) => r.trim().toUpperCase())
        .filter(Boolean);
      for (const label of list) {
        map.set(label, { name: tier.name, price: Number(tier.price) || 0 });
      }
    }
    return map;
  }, [tiers]);

  function toggleAisle(colNumber) {
    setAisles((prev) =>
      prev.includes(colNumber)
        ? prev.filter((c) => c !== colNumber)
        : [...prev, colNumber].sort((a, b) => a - b)
    );
  }

  function toggleAmenity(amenity) {
    setAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  }

  function updateTier(index, key, value) {
    setTiers((prev) => prev.map((t, i) => (i === index ? { ...t, [key]: value } : t)));
  }

  function addTier() {
    setTiers((prev) => [...prev, { name: 'Balcony', rows: '', price: 300 }]);
  }

  function removeTier(index) {
    if (tiers.length <= 1) return;
    setTiers((prev) => prev.filter((_, i) => i !== index));
  }

  function updateZone(index, key, value) {
    setZones((prev) => prev.map((z, i) => (i === index ? { ...z, [key]: value } : z)));
  }

  function addZone() {
    setZones((prev) => [...prev, { name: 'Gold Enclosure', capacity: 300, price: 1499 }]);
  }

  function removeZone(index) {
    if (zones.length <= 1) return;
    setZones((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg('');

    try {
      if (seatingMode === 'general_admission') {
        const formattedZones = zones
          .map((z) => ({
            name: String(z.name || '').trim(),
            capacity: Number(z.capacity),
            price: Number(z.price),
          }))
          .filter((z) => z.name && z.capacity >= 10 && z.price >= 50);

        if (!formattedZones.length) {
          setErrorMsg('Add at least one GA Zone with capacity >= 10 and price >= ₹50.');
          return;
        }

        await onCreateVenue({
          name: name.trim(),
          city,
          address: address.trim(),
          screenName: screenName.trim() || 'Main Arena',
          amenities,
          seatingMode: 'general_admission',
          zones: formattedZones,
        });
      } else {
        const formattedTiers = tiers
          .map((t) => ({
            name: t.name.trim(),
            rows: String(t.rows)
              .split(',')
              .map((r) => r.trim().toUpperCase())
              .filter(Boolean),
            price: Number(t.price),
          }))
          .filter((t) => t.name && t.rows.length > 0 && t.price >= 50);

        if (!formattedTiers.length) {
          setErrorMsg('Provide at least one tier with valid row letters (e.g., A, B) and price >= ₹50.');
          return;
        }

        await onCreateVenue({
          name: name.trim(),
          city,
          address: address.trim(),
          screenName: screenName.trim() || 'Audi 1',
          amenities,
          seatingMode: 'seated',
          layoutConfig: {
            rows: Number(rows),
            cols: Number(cols),
            aisles,
            tiers: formattedTiers,
          },
        });
      }
      setName('');
      setAddress('');
    } catch (err) {
      setErrorMsg(err.message);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Configuration Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-5"
      >
        <div>
          <h3 className="text-base font-bold text-bms-text">Create Venue &amp; Seat Grid</h3>
          <p className="text-xs text-bms-muted">
            Configure auditorium dimensions, aisle gaps, and row-wise ticket pricing.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-md border border-bms-crimson/30 bg-bms-crimson/10 px-3 py-2 text-xs font-medium text-bms-crimson">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-bms-muted">Venue Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="PVR ICON: Phoenix Palladium"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-bms-muted">Screen / Hall</label>
            <input
              type="text"
              value={screenName}
              onChange={(e) => setScreenName(e.target.value)}
              placeholder="IMAX Audi 1"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-bms-muted">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Lower Parel, Mumbai"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-bms-muted">Venue Layout Mode</label>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSeatingMode('seated');
                  if (screenName === 'Main Arena') setScreenName('Audi 1');
                }}
                className={`rounded-md border px-3 py-2 text-xs font-semibold transition ${
                  seatingMode === 'seated'
                    ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                    : 'border-gray-200 text-bms-muted hover:bg-gray-50'
                }`}
              >
                Seated Auditorium
              </button>
              <button
                type="button"
                onClick={() => {
                  setSeatingMode('general_admission');
                  if (screenName === 'Audi 1') setScreenName('Main Arena');
                }}
                className={`rounded-md border px-3 py-2 text-xs font-semibold transition ${
                  seatingMode === 'general_admission'
                    ? 'border-bms-crimson bg-bms-crimson/10 text-bms-crimson'
                    : 'border-gray-200 text-bms-muted hover:bg-gray-50'
                }`}
              >
                Standing / Arena Zones (GA)
              </button>
            </div>
          </div>

          {seatingMode === 'seated' && (
            <>
              <div>
                <label className="block text-xs font-medium text-bms-muted">Rows (1–16)</label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={rows}
                  onChange={(e) => setRows(Math.min(16, Math.max(1, Number(e.target.value) || 1)))}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-bms-muted">Seats / Row (4–20)</label>
                <input
                  type="number"
                  min={4}
                  max={20}
                  value={cols}
                  onChange={(e) => setCols(Math.min(20, Math.max(4, Number(e.target.value) || 4)))}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-bms-crimson focus:outline-none"
                />
              </div>
            </>
          )}
        </div>

        {/* Aisle Selector (Seated Mode Only) */}
        {seatingMode === 'seated' && (
          <div>
            <label className="block text-xs font-medium text-bms-muted">
              Aisle Gaps (click column number to add gap after seat)
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {Array.from({ length: Math.max(0, cols - 1) }, (_, idx) => idx + 1).map((col) => {
                const active = aisles.includes(col);
                return (
                  <button
                    key={col}
                    type="button"
                    onClick={() => toggleAisle(col)}
                    className={`rounded border px-2 py-0.5 text-xs font-medium transition ${
                      active
                        ? 'border-bms-crimson bg-bms-crimson text-white'
                        : 'border-gray-300 text-bms-muted hover:border-gray-400'
                    }`}
                  >
                    {col}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Venue Amenities */}
        <div>
          <label className="block text-xs font-medium text-bms-muted">
            Venue Amenities &amp; Accessibility
          </label>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {VENUE_AMENITIES.map((amenity) => {
              const active = amenities.includes(amenity);
              return (
                <button
                  key={amenity}
                  type="button"
                  onClick={() => toggleAmenity(amenity)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    active
                      ? 'border-bms-slate bg-bms-slate text-white'
                      : 'border-gray-300 text-bms-muted hover:border-gray-400'
                  }`}
                >
                  {amenity}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pricing Tiers OR Standing Zones */}
        {seatingMode === 'general_admission' ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-bms-muted">
                Standing / Arena Capacity Zones
              </label>
              <button
                type="button"
                onClick={addZone}
                className="inline-flex items-center gap-1 text-xs font-semibold text-bms-crimson hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Zone
              </button>
            </div>
            {zones.map((zone, index) => (
              <div key={index} className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  value={zone.name}
                  onChange={(e) => updateZone(index, 'name', e.target.value)}
                  placeholder="Zone (e.g. Fan Pit)"
                  className="col-span-5 rounded border border-gray-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={10}
                  value={zone.capacity}
                  onChange={(e) => updateZone(index, 'capacity', e.target.value)}
                  placeholder="Cap"
                  className="col-span-3 rounded border border-gray-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={50}
                  value={zone.price}
                  onChange={(e) => updateZone(index, 'price', e.target.value)}
                  placeholder="₹"
                  className="col-span-3 rounded border border-gray-300 px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeZone(index)}
                  className="col-span-1 flex justify-center text-bms-muted hover:text-bms-crimson"
                  aria-label="Remove zone"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-bms-muted">Pricing Tiers</label>
              <button
                type="button"
                onClick={addTier}
                className="inline-flex items-center gap-1 text-xs font-semibold text-bms-crimson hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add Tier
              </button>
            </div>

            {tiers.map((tier, index) => (
              <div key={index} className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  value={tier.name}
                  onChange={(e) => updateTier(index, 'name', e.target.value)}
                  placeholder="Tier"
                  className="col-span-4 rounded border border-gray-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={tier.rows}
                  onChange={(e) => updateTier(index, 'rows', e.target.value)}
                  placeholder="A, B"
                  className="col-span-4 rounded border border-gray-300 px-2 py-1.5 text-xs uppercase"
                />
                <input
                  type="number"
                  min={50}
                  value={tier.price}
                  onChange={(e) => updateTier(index, 'price', e.target.value)}
                  placeholder="₹"
                  className="col-span-3 rounded border border-gray-300 px-2 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeTier(index)}
                  className="col-span-1 flex justify-center text-bms-muted hover:text-bms-crimson"
                  aria-label="Remove tier"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-md bg-bms-crimson py-2.5 text-sm font-semibold text-white transition hover:bg-bms-crimson-hover disabled:opacity-60"
        >
          {isSubmitting ? 'Saving Venue...' : 'Save Venue Layout'}
        </button>
      </form>

      {/* Live Visual Preview (Auditorium Grid vs GA Zones) */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-7">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-bms-text">
              {seatingMode === 'general_admission'
                ? 'Live Arena / Standing Zones Preview'
                : 'Live Seat Grid Preview'}
            </h3>
            <p className="text-xs text-bms-muted">
              {seatingMode === 'general_admission'
                ? `${zones.reduce((s, z) => s + (Number(z.capacity) || 0), 0)} total capacity across ${zones.length} zone(s)`
                : `${rows * cols} total seats`}{' '}
              · {screenName || (seatingMode === 'general_admission' ? 'Main Arena' : 'Audi 1')}
            </p>
          </div>
          <span className="rounded bg-bms-green/10 px-2 py-0.5 text-xs font-semibold text-bms-green">
            {city}
          </span>
        </div>

        {seatingMode === 'general_admission' ? (
          <div className="mt-5 space-y-3">
            <div className="rounded-lg bg-bms-slate py-2.5 text-center text-xs font-bold uppercase tracking-widest text-white">
              Main Stage / Pitch Facing Front
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {zones.map((z, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border-2 border-dashed border-bms-green/50 bg-bms-green/5 p-4 text-xs"
                >
                  <div className="flex items-center justify-between font-bold text-bms-text">
                    <span>{z.name || `Zone ${idx + 1}`}</span>
                    <span className="text-bms-crimson">{formatCurrency(z.price || 0)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-bms-muted">
                    Capacity: <strong>{Number(z.capacity) || 0} passes</strong> (Standing / General Admission)
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Curved Screen Preview */}
            <div className="my-5 flex flex-col items-center">
              <svg viewBox="0 0 320 26" className="h-6 w-72 text-sky-300">
                <path
                  d="M 10 22 Q 160 2 310 22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <span className="text-[11px] font-medium text-bms-muted">
                All eyes this way please
              </span>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="mx-auto flex w-fit flex-col gap-1.5">
                {rowLabels.map((rowLabel) => {
                  const tierInfo = parsedRowTierMap.get(rowLabel);
                  return (
                    <div key={rowLabel} className="flex items-center gap-2">
                      <span className="w-5 text-right text-[11px] font-bold text-bms-muted">
                        {rowLabel}
                      </span>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: cols }, (_, idx) => {
                          const colNum = idx + 1;
                          const hasAisle = aisles.includes(colNum);
                          return (
                            <div key={colNum} className="flex items-center">
                              <span
                                title={`${rowLabel}${colNum} · ${
                                  tierInfo
                                    ? `${tierInfo.name} (${formatCurrency(tierInfo.price)})`
                                    : 'Default'
                                }`}
                                className="flex h-6 w-6 items-center justify-center rounded border border-bms-green text-[10px] font-medium text-bms-green"
                              >
                                {colNum}
                              </span>
                              {hasAisle && <div className="w-4" />}
                            </div>
                          );
                        })}
                      </div>
                      <span className="ml-2 w-24 truncate text-[10px] text-bms-muted">
                        {tierInfo ? `${tierInfo.name} · ${formatCurrency(tierInfo.price)}` : 'Default'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
