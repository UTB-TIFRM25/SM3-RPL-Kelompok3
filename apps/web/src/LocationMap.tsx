import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapInstance, Marker } from "maplibre-gl";

export interface Point {
  lat: number;
  lng: number;
}

const MAP_STYLE = "https://tiles.openfreemap.org/styles/bright";
const DEFAULT_CENTER: Point = { lat: -6.905, lng: 107.613 }; // Bandung
const KM_PER_DEGREE = 111.195;

const MAP_TEXT = {
  "AttributionControl.ToggleAttribution": "Tampilkan sumber peta",
  "NavigationControl.ZoomIn": "Perbesar peta",
  "NavigationControl.ZoomOut": "Perkecil peta",
  "CooperativeGesturesHandler.WindowsHelpText": "Tahan Ctrl sambil menggulir untuk memperbesar peta",
  "CooperativeGesturesHandler.MacHelpText": "Tahan ⌘ sambil menggulir untuk memperbesar peta",
  "CooperativeGesturesHandler.MobileHelpText": "Geser peta dengan dua jari",
};

// A kos with one lit window, so the pin belongs to the same street as the facades elsewhere.
const PIN = `<svg width="40" height="50" viewBox="0 0 40 50" aria-hidden="true">
  <path d="M20 48 13 38H7a3 3 0 0 1-3-3V17L20 4l16 13v18a3 3 0 0 1-3 3h-6Z" fill="#173c31" stroke="#fffefa" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M14 18h12v13H14Z" fill="#d9e98b"/><path d="M20 18v13M14 24.500h12" stroke="#173c31" stroke-width="1.800"/>
</svg>`;

function circle({ lat, lng }: Point, radiusKm: number): [number, number][] {
  const north = radiusKm / KM_PER_DEGREE;
  const east = north / Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: 65 }, (_, index) => {
    const angle = (index / 64) * 2 * Math.PI;
    return [lng + east * Math.cos(angle), lat + north * Math.sin(angle)];
  });
}

/** Map with one point. Pass `onChange` to let people place it, and `radiusKm` to shade the area around it. */
export default function LocationMap({ label, point, radiusKm, showPin = true, onChange }: {
  label: string;
  point: Point | null;
  radiusKm?: number;
  showPin?: boolean;
  onChange?: (point: Point) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance>(null);
  const marker = useRef<Marker>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [locating, setLocating] = useState(false);
  const [message, setMessage] = useState("");
  const editable = Boolean(onChange);
  const lat = point?.lat;
  const lng = point?.lng;

  function pick(next: Point) {
    setMessage("");
    change.current?.({ lat: Number(next.lat.toFixed(6)), lng: Number(next.lng.toFixed(6)) });
  }

  useEffect(() => {
    let cancelled = false;
    let created: MapInstance | undefined;
    setState("loading");
    setMessage("");
    async function start() {
      const [library, worker] = await Promise.all([
        import("maplibre-gl"),
        import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
        import("maplibre-gl/dist/maplibre-gl.css"),
      ]);
      if (cancelled || !container.current) return;
      library.setWorkerUrl(worker.default);
      const instance = new library.Map({
        container: container.current,
        style: MAP_STYLE,
        center: point ?? DEFAULT_CENTER,
        zoom: point ? 15 : 11,
        maxPitch: 0,
        dragRotate: false,
        cooperativeGestures: true,
        attributionControl: { compact: false },
        locale: { ...MAP_TEXT, "Map.Title": label },
      });
      created = instance;
      instance.touchZoomRotate.disableRotation();
      instance.keyboard.disableRotation();
      instance.addControl(new library.NavigationControl({ showCompass: false }), "top-right");

      const pin = document.createElement("div");
      pin.className = "location-pin";
      pin.innerHTML = PIN;
      const pinMarker = new library.Marker({ element: pin, anchor: "bottom", draggable: editable });
      pinMarker.on("dragend", () => pick(pinMarker.getLngLat()));
      if (editable) instance.on("click", (event) => pick(event.lngLat));

      let styled = false;
      instance.on("style.load", () => {
        styled = true;
        instance.addSource("area", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        instance.addLayer({ id: "area-fill", type: "fill", source: "area", paint: { "fill-color": "#245c49", "fill-opacity": 0.14 } });
        instance.addLayer({ id: "area-line", type: "line", source: "area", paint: { "line-color": "#245c49", "line-width": 2 } });
        map.current = instance;
        marker.current = pinMarker;
        setState("ready");
      });
      instance.on("error", () => {
        if (styled) setMessage("Sebagian peta belum termuat. Periksa koneksi internetmu.");
        else if (!cancelled) setState("error");
      });
    }
    start().catch(() => { if (!cancelled) setState("error"); });
    return () => {
      cancelled = true;
      map.current = null;
      marker.current = null;
      created?.remove();
    };
    // The map is created once; the effect below follows later changes of the point.
  }, [attempt]);

  useEffect(() => {
    const instance = map.current;
    if (state !== "ready" || !instance) return;
    const target = lat === undefined || lng === undefined ? null : { lat, lng };
    if (target && showPin) marker.current?.setLngLat(target).addTo(instance);
    else marker.current?.remove();
    const ring = target && radiusKm ? circle(target, radiusKm) : null;
    instance.getSource<GeoJSONSource>("area")?.setData({
      type: "FeatureCollection",
      features: ring ? [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }] : [],
    });
    if (ring) {
      // Points 32 and 48 are the west and south ends of the circle, 0 and 16 the east and north ends.
      instance.fitBounds([[ring[32][0], ring[48][1]], [ring[0][0], ring[16][1]]], { padding: 24 });
    } else if (target && !instance.getBounds().contains(target)) {
      instance.easeTo({ center: target, zoom: Math.max(instance.getZoom(), 15) });
    }
  }, [state, lat, lng, radiusKm, showPin]);

  function locate() {
    setLocating(true);
    setMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        pick({ lat: coords.latitude, lng: coords.longitude });
      },
      (error) => {
        setLocating(false);
        setMessage(error.code === error.PERMISSION_DENIED
          ? "Browser tidak diizinkan membaca lokasimu. Izinkan akses lokasi untuk situs ini, atau pilih titik di peta."
          : "Lokasimu belum terbaca. Coba lagi, atau pilih titik di peta.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <div className="location-map">
      <div className="location-map-frame">
        <div ref={container} className="location-map-canvas" hidden={state === "error"} />
        {state === "loading" && <p className="location-map-state">Memuat peta...</p>}
        {state === "error" && (
          <div className="location-map-state">
            <p>Peta belum dapat dimuat. Periksa koneksi internetmu. Bagian lain tetap bisa dipakai.</p>
            <button type="button" className="dash-button dash-button-outline" onClick={() => setAttempt((value) => value + 1)}>Muat ulang peta</button>
          </div>
        )}
      </div>
      {editable && (
        <div className="location-map-actions">
          {/* Browsers only offer the current location on HTTPS and localhost. */}
          {window.isSecureContext && "geolocation" in navigator && (
            <button type="button" className="dash-button dash-button-outline" disabled={locating} onClick={locate}>{locating ? "Mencari lokasimu..." : "Pakai lokasi saat ini"}</button>
          )}
          {state === "ready" && (
            <button type="button" className="dash-button dash-button-outline" onClick={() => { if (map.current) pick(map.current.getCenter()); }}>Taruh pin di tengah peta</button>
          )}
        </div>
      )}
      <p className="location-map-message" aria-live="polite">{message}</p>
    </div>
  );
}
