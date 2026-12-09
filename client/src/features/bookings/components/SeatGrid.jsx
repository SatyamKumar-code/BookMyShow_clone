import { useMemo } from 'react';
import { formatCurrency } from '../../../shared/utils/formatters.js';
import { getSeatViewQuality } from '../utils/seatPicker.js';
import { SeatItem } from './SeatItem.jsx';

export function SeatGrid({ seats, selectedSeatIds, currentUserId, onToggleSeat }) {
  const { tierGroups, rowOrderMap, maxCol } = useMemo(() => {
    const groups = [];
    const tierMap = new Map();
    const rowOrder = [];
    let maxColNum = 1;

    for (const seat of seats || []) {
      if (!rowOrder.includes(seat.row)) rowOrder.push(seat.row);
      if (Number(seat.number) > maxColNum) maxColNum = Number(seat.number);

      const tierKey = `${seat.tier}::${seat.price}`;
      if (!tierMap.has(tierKey)) {
        const group = {
          tier: seat.tier,
          price: seat.price,
          rowsMap: new Map(),
        };
        tierMap.set(tierKey, group);
        groups.push(group);
      }

      const group = tierMap.get(tierKey);
      if (!group.rowsMap.has(seat.row)) {
        group.rowsMap.set(seat.row, []);
      }
      group.rowsMap.get(seat.row).push(seat);
    }

    const rMap = new Map(rowOrder.map((r, idx) => [r, idx]));

    return {
      tierGroups: groups.map((g) => ({
        tier: g.tier,
        price: g.price,
        rows: Array.from(g.rowsMap.entries()).map(([rowLabel, rowSeats]) => ({
          rowLabel,
          seats: rowSeats.sort((a, b) => a.number - b.number),
        })),
      })),
      rowOrderMap: rMap,
      maxCol: maxColNum,
    };
  }, [seats]);

  const totalRows = Math.max(1, rowOrderMap.size);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  return (
    <div className="overflow-x-auto pb-4">
      <div className="mx-auto flex w-fit flex-col gap-6">
        {tierGroups.map((group) => (
          <div key={`${group.tier}-${group.price}`} className="space-y-2">
            <div className="border-b border-gray-200 pb-1 text-xs font-semibold text-bms-muted">
              {group.tier} — {formatCurrency(group.price)}
            </div>

            <div className="flex flex-col gap-2">
              {group.rows.map((row) => (
                <div key={row.rowLabel} className="flex items-center gap-3">
                  <span className="w-5 text-right text-xs font-bold text-bms-muted">
                    {row.rowLabel}
                  </span>
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    {row.seats.map((seat) => (
                      <SeatItem
                        key={seat.seatId}
                        seat={seat}
                        isSelected={selectedSet.has(seat.seatId)}
                        currentUserId={currentUserId}
                        viewQuality={getSeatViewQuality({
                          seat,
                          rowIndex: rowOrderMap.get(row.rowLabel) ?? 0,
                          totalRows,
                          maxCol,
                        })}
                        onToggle={onToggleSeat}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
