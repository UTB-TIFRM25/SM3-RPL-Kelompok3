import { useEffect, useId, useState } from "react";
import type { Point } from "./LocationMap";

export interface Place extends Point {
  name: string;
  detail: string;
}

/** Text field that suggests areas while typing. The text itself stays usable when there are no suggestions. */
export default function AreaInput({ id, value, autoFocus, onChange, onPick }: {
  id: string;
  value: string;
  autoFocus: boolean;
  onChange: (value: string) => void;
  onPick: (place: Place) => void;
}) {
  const listId = useId();
  const [typed, setTyped] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [active, setActive] = useState(-1);
  const isOpen = places.length > 0;

  useEffect(() => {
    const text = typed.trim();
    if (text.length < 3) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/areas?q=${encodeURIComponent(text)}`, { signal: request.signal })
        .then((response) => response.ok ? response.json() as Promise<{ data: Place[] }> : { data: [] })
        .then(({ data }) => { if (!request.signal.aborted) setPlaces(data); })
        .catch(() => { /* Suggestions are optional; the typed text still searches. */ });
    }, 300);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [typed]);

  function close() {
    setTyped(""); // Also cancels a request that is still running.
    setPlaces([]);
    setActive(-1);
  }

  function pick(place: Place) {
    close();
    onPick(place);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!isOpen) return;
    if (event.key === "ArrowDown") setActive((active + 1) % places.length);
    else if (event.key === "ArrowUp") setActive(active <= 0 ? places.length - 1 : active - 1);
    else if (event.key === "Escape") close();
    else if (event.key === "Enter" && active >= 0) pick(places[active]);
    else return;
    event.preventDefault();
  }

  return (
    <div className="area-input">
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder="Ketik nama area"
        maxLength={120}
        onChange={(event) => {
          onChange(event.target.value);
          setTyped(event.target.value);
          setPlaces([]);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      {isOpen && (
        <ul id={listId} role="listbox" aria-label="Saran area">
          {places.map((place, index) => (
            <li
              key={`${place.lat},${place.lng}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => { if (index !== active) setActive(index); }}
              onClick={() => pick(place)}
            >{place.name}<small>{place.detail}</small></li>
          ))}
        </ul>
      )}
    </div>
  );
}
