import { useId, type ReactNode } from "react";
import { Field } from "../../../components/ui";

type Column = { key: string; label: string; type: string };

export function ReportField({ column, value, disabled, onChange, choices, note, select = false }: {
  column: Column;
  value: string | number;
  choices?: string[];
  note?: ReactNode;
  select?: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const list = useId();
  return <Field label={column.label}>
    {select ? <select aria-label={column.label} value={String(value)} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      <option value="">Seleccionar {column.label.toLocaleLowerCase()}</option>
      {choices?.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
    </select> : <input aria-label={column.label} list={choices?.length ? list : undefined} type={column.type === "date" ? "date" : column.type === "money" ? "number" : "text"}
      required={column.type === "date"}
      step={column.type === "money" ? "0.01" : undefined}
      min={column.type === "money" ? "0" : undefined}
      maxLength={column.type === "text" ? 500 : undefined}
      value={value} readOnly={column.type === "derived"} disabled={disabled}
      onChange={(event) => onChange(event.target.value)} />}
    {choices?.length ? <datalist id={list}>{Array.from(new Set(choices)).map(choice => <option key={choice} value={choice} />)}</datalist> : null}
    {note}
  </Field>;
}
