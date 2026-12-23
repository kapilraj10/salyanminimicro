"use client";

import { useTranslation } from "@/store/language-store";
import { counts, layoutFor, states, statusOf, type SeatProps, type Status } from "@/lib/seats";

export function SeatMap(props: SeatProps) {
  const { t: { booking: labels } } = useTranslation();
  const { front, rows } = layoutFor(props.capacity);
  const totals = counts(props);
  const preview = !props.onToggle;

  function seat(id: number | null, index: number) {
    if (id === null) return <span key={index} />;
    const status = statusOf(id, props);
    const { color, mark } = states[status];
    const selected = status === "selected";
    return (
      <button key={index} type="button" className="smm-seat"
        style={{ color, backgroundColor: selected ? color : color + "10" }}
        aria-label={`${labels.seats} ${id}, ${labels[status]}`} aria-pressed={selected}
        disabled={preview || (!selected && status !== "available")}
        onClick={() => props.onToggle?.(id)}>
        <strong>{id}</strong><small aria-hidden>{mark}</small>
      </button>
    );
  }

  return (
    <div className="smm-map" data-preview={preview}>
      {!preview && <div className="smm-legend" aria-live="polite">
        <b>{props.capacity} {labels.seats}</b>
        {(Object.keys(states) as Status[]).map(key => (
          <span key={key}><i aria-hidden style={{ borderColor: states[key].color }}>{states[key].mark}</i>
            {labels[key]} {totals[key]}</span>
        ))}
      </div>}
      <div className="smm-bus">
        <div className="smm-cab">
          <span>↑ {labels.front}</span>
          {front?.map(seat)}
          <button type="button" disabled className="smm-seat smm-driver"
            aria-label={labels.occupiedDriver}>
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/>
              <path d="M2 10L10 12M22 10L14 12M12 14V22"/>
            </svg>
            {labels.driver}
          </button>
        </div>
        {rows.map(([left,right], i) => (
          <div className="smm-row" key={i}>
            {left.map(seat)}{right.length > 0 && <i aria-hidden />}{right.map(seat)}
          </div>
        ))}
        <div className="smm-rear">↓ {labels.rear}</div>
      </div>
    </div>
  );
}
