"use client";

import type { CSSProperties } from "react";
import { useTranslation } from "@/store/language-store";
import {
  banks, capacityOf, counts, crewColor, rowShapes, seatLabel, states, statusOf,
  type SeatCell, type SeatProps, type Status,
} from "@/lib/seats";

/** Row -1 is the row beside the driver. */
export type CellPosition = { row: number; index: number };

type Props = SeatProps & {
  /** Allow choosing seats that are held or unavailable (never booked ones). */
  manage?: boolean;
  /** Layout editing: every position, including empty ones, can be picked. */
  onPick?: (at: CellPosition) => void;
  picked?: CellPosition | null;
  hideLegend?: boolean;
};

export function SeatMap(props: Props) {
  const { t: { booking: labels } } = useTranslation();
  const { layout, manage, onPick, picked } = props;
  const totals = counts(props);
  const preview = !props.onToggle && !onPick;
  const shapes = rowShapes(layout);
  // The widest row decides the seat size; CSS resolves it against the container width.
  const style = {
    "--fit": `min(${shapes.map((s) => `(100cqw - var(--shell) - ${s.fixed}px) / ${s.seats}`).join(", ")})`,
    "--cabin": `max(${shapes.map((s) => `var(--seat) * ${s.seats} + ${s.fixed}px`).join(", ")})`,
    "--crew": crewColor,
  } as CSSProperties;

  function cell(item: SeatCell, at: CellPosition) {
    const key = `${at.row}:${at.index}`;
    const active = picked?.row === at.row && picked.index === at.index;
    const pick = onPick && { onClick: () => onPick(at), "aria-pressed": active };
    if (!item) {
      return onPick
        ? <button key={key} type="button" className="smm-gap" data-picked={active} aria-label={labels.emptySpace} {...pick} />
        : <span key={key} className="smm-gap" aria-hidden />;
    }
    if (item.type === "conductor") return <Crew key={key} name={labels.conductor} picked={active} onClick={pick?.onClick} />;
    const status = statusOf(item, props);
    const label = seatLabel(item);
    const allowed = status === "available" || status === "selected" || (manage && status !== "booked" && !item.blocked);
    return (
      <button key={key} type="button" className="smm-seat" data-status={status} data-picked={active} data-long={label.length > 3}
        style={{ "--tone": states[status].color } as CSSProperties}
        aria-label={`${labels.seat} ${label}, ${labels[status]}`}
        aria-pressed={status === "selected"}
        disabled={!onPick && (!props.onToggle || !allowed)}
        onClick={() => props.onToggle?.(item.number)}
        {...pick}>
        <strong>{label}</strong><small aria-hidden>{states[status].mark}</small>
      </button>
    );
  }

  const driver = <Crew name={labels.driver} wheel />;
  const front = <div className="smm-bank">{layout.front.map((item, index) => cell(item, { row: -1, index }))}</div>;

  return (
    <div className="smm-map" data-preview={preview}>
      {!preview && !props.hideLegend && <div className="smm-legend" aria-live="polite">
        <b>{capacityOf(layout)} {labels.seats}</b>
        {(Object.keys(states) as Status[]).map((key) => (
          <span key={key}><i aria-hidden style={{ background: states[key].color }}>{states[key].mark}</i>
            {labels[key]} {totals[key]}</span>
        ))}
      </div>}
      <div className="smm-bus" style={style}>
        <div className="smm-end">{labels.front}</div>
        <div className="smm-row smm-cab">
          {layout.driverSide === "left" ? <>{driver}{front}</> : <>{front}{driver}</>}
        </div>
        {layout.rows.map((row, i) => {
          const [left, right] = banks(row);
          return (
            <div className="smm-row" data-bench={!right.length} key={i}>
              <div className="smm-bank">{left.map((item, index) => cell(item, { row: i, index }))}</div>
              {right.length > 0 && <>
                <i className="smm-aisle" aria-hidden />
                <div className="smm-bank">{right.map((item, index) => cell(item, { row: i, index: left.length + index }))}</div>
              </>}
            </div>
          );
        })}
        <div className="smm-end">{labels.rear}</div>
      </div>
    </div>
  );
}

/** Driver or conductor: shown, never bookable. */
function Crew({ name, wheel, picked, onClick }: { name: string; wheel?: boolean; picked?: boolean; onClick?: () => void }) {
  const content = (
    <>
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
        {wheel
          ? <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="2" /><path d="M2 10L10 12M22 10L14 12M12 14V22" /></>
          : <><circle cx="12" cy="7" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>}
      </svg>
      <em>{name}</em>
    </>
  );
  const shared = { className: "smm-seat smm-crew", "data-picked": picked, "aria-label": name };
  return onClick
    ? <button type="button" {...shared} onClick={onClick}>{content}</button>
    : <span role="img" {...shared}>{content}</span>;
}
