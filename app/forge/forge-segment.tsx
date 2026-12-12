// A segmented choice for the Card Forge (type, zone, power, backdrop): a radiogroup with one Tab stop (roving
// tabindex). Arrow keys, Home and End move the choice and the focus together, as radio buttons do. `tour` names the
// options' spotlight hook (data-tour, with each option's value as data-tour-value) for a guided tour to light.
import { useRef, type KeyboardEvent, type ReactNode } from "react";

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function RadioSegment<T extends string | number>({ label, options, value, onChange, render = String, optionLabel, className = "forge-segment", tour }: {
  label: string; options: readonly T[]; value: T; onChange: (value: T) => void;
  render?: (option: T) => ReactNode; optionLabel?: (option: T) => string; className?: string; tour?: string;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(0, options.indexOf(value));
  const choose = (index: number) => {
    const wrapped = (index + options.length) % options.length;
    onChange(options[wrapped]);
    buttons.current[wrapped]?.focus();
  };
  const keys = (event: KeyboardEvent) => {
    const target = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 : event.key in STEP ? at + STEP[event.key] : null;
    if (target === null) return;
    event.preventDefault();
    choose(target);
  };
  return <div className={`forge-wide ${className}`} role="radiogroup" aria-label={label} onKeyDown={keys}>
    {options.map((option, index) => <button type="button" role="radio" key={String(option)} ref={(node) => { buttons.current[index] = node; }}
      aria-checked={option === value} aria-label={optionLabel?.(option)} tabIndex={index === at ? 0 : -1} onClick={() => onChange(option)}
      data-tour={tour} data-tour-value={tour ? String(option) : undefined}>{render(option)}</button>)}
  </div>;
}
