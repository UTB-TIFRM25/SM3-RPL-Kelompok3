import { useId, useState } from "react";

/** Dropdown in the Kostara style: the browser draws the list of a native select, so it cannot be themed everywhere. */
export default function Select<T extends string>({ label, value, options, onChange, className = "" }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const id = useId();
  const [active, setActive] = useState(-1);
  const [above, setAbove] = useState(false);
  const isOpen = active >= 0;
  const selected = options.findIndex(([option]) => option === value);

  function open(button: HTMLElement) {
    const { top, bottom } = button.getBoundingClientRect();
    const listHeight = options.length * 44 + 20;
    setAbove(window.innerHeight - bottom < listHeight && top > listHeight);
    setActive(Math.max(0, selected));
  }

  function choose(index: number) {
    setActive(-1);
    if (index !== selected) onChange(options[index][0]);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    const { key } = event;
    const last = options.length - 1;
    if (!isOpen) {
      if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) return;
      open(event.currentTarget);
    } else if (key === "Enter" || key === " ") choose(active);
    else if (key === "Escape") setActive(-1);
    else if (key === "ArrowDown") setActive(Math.min(last, active + 1));
    else if (key === "ArrowUp") setActive(Math.max(0, active - 1));
    else if (key === "Home") setActive(0);
    else if (key === "End") setActive(last);
    else return;
    event.preventDefault();
  }

  return (
    <div className={`select ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        aria-activedescendant={isOpen ? `${id}-${active}` : undefined}
        onClick={(event) => {
          event.currentTarget.focus(); // Safari does not focus a clicked button, and blur closes the list.
          if (isOpen) setActive(-1);
          else open(event.currentTarget);
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => { if (event.key === " ") event.preventDefault(); }}
        onBlur={() => setActive(-1)}
      >
        <span>{options[selected]?.[1]}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {isOpen && (
        <ul id={id} role="listbox" aria-label={label} className={above ? "is-above" : undefined}>
          {options.map(([option, text], index) => (
            <li
              key={option}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === selected}
              className={index === active ? "is-active" : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => { if (index !== active) setActive(index); }}
              onClick={() => choose(index)}
            >{text}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
