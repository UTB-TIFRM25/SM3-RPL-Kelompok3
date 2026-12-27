import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router";
import AccountPage, { PasswordForm } from "./AccountPage";
import AdminHistory from "./AdminHistory";
import AdminUsers from "./AdminUsers";
import AreaInput from "./AreaInput";
import initials from "./initials";
import LocationMap, { type Point } from "./LocationMap";
import Select from "./Select";
import { installFieldErrors } from "./fieldErrors";
import "./Discovery.css";

type PricePeriod = "day" | "week" | "month";
type SortOrder = "newest" | "price_asc" | "price_desc" | "distance";
const SEARCH_RADII = ["1", "3", "5", "10"] as const;

interface Facility {
  id: number;
  name: string;
}

interface PropertySummary {
  id: number;
  name: string;
  description: string;
  area: string;
  address_text: string | null;
  price_amount: number;
  price_max_amount: number;
  currency: string;
  price_period: PricePeriod;
  available_rooms: number;
  facilities: Facility[];
  photo_url: string | null;
  photo_alt: string | null;
  updated_at: string;
  last_availability_update_at: string | null;
  is_demo: boolean;
  distance_km: number | null;
}

interface PropertyDetail extends PropertySummary {
  location: (Point & { is_exact: boolean }) | null;
  has_contact: boolean;
  contact_phone: string | null;
  photos: { url: string; alt: string }[];
  rooms: { name: string; price_amount: number; quantity_total: number; quantity_available: number }[];
}

interface PropertyPage {
  data: PropertySummary[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: "seeker" | "owner" | "admin";
  status: "active" | "pending_owner" | "rejected" | "disabled" | "locked";
  rejection_reason?: string | null;
  must_change_password?: boolean;
}

interface OwnerProperty {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  area: string;
  address_text: string | null;
  contact_phone: string | null;
  latitude: number | null;
  longitude: number | null;
  price_amount: number;
  price_period: PricePeriod;
  status: "draft" | "pending_review" | "approved" | "rejected" | "needs_revision" | "archived";
  facilities: Facility[];
  room_types: {
    id: number;
    name: string;
    price_amount: number;
    rooms: { id: number; room_type_id: number; label: string; availability_status: string }[];
  }[];
  photos: { id: number; alt_text: string; available_in_storage: boolean }[];
  moderation_history: ModerationEvent[];
}

interface ModerationEvent {
  id: number;
  action: "approve" | "reject" | "request_revision";
  from_status: OwnerProperty["status"];
  to_status: OwnerProperty["status"];
  reason: string | null;
  created_at: string;
  actor_name?: string;
}

interface ModerationListing extends Omit<OwnerProperty, "photos"> {
  version: number;
  owner: { name: string; email: string } | null;
  photos: { id: number; alt_text: string; url: string }[];
}

interface ModerationPage {
  data: (PropertySummary & { owner_name: string | null })[];
  pagination: PropertyPage["pagination"];
}

interface PendingOwner {
  id: number;
  name: string;
  email: string;
  status: "pending_owner";
}

const PERIOD_LABELS: Record<PricePeriod, string> = {
  day: "hari",
  week: "minggu",
  month: "bulan",
};

function formatPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatPriceRange({ price_amount, price_max_amount, currency }: PropertySummary) {
  const lowest = formatPrice(price_amount, currency);
  return price_max_amount > price_amount ? `${lowest} - ${formatPrice(price_max_amount, currency)}` : lowest;
}

function formatDistance(km: number) {
  // Distances start from an approximate location, so a smaller number would promise too much.
  return km < 0.5 ? "kurang dari 0,5 km" : `sekitar ${km.toLocaleString("id-ID")} km`;
}

function pointOf({ latitude, longitude }: Pick<OwnerProperty, "latitude" | "longitude">): Point | null {
  return latitude === null || longitude === null ? null : { lat: latitude, lng: longitude };
}

function searchPoint(params: URLSearchParams): Point | null {
  if (!params.get("lat") || !params.get("lng")) return null;
  const [lat, lng] = [Number(params.get("lat")), Number(params.get("lng"))];
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

// Numbers are stored as 628...; people in Indonesia write them as 08...
function localPhone(phone: string | null) {
  return phone ? `0${phone.slice(2)}` : "";
}

function whatsappLink(property: PropertyDetail) {
  const message = `Halo, saya melihat ${property.name} di Kostara. Apakah masih ada kamar kosong?`;
  return `https://wa.me/${property.contact_phone}?text=${encodeURIComponent(message)}`;
}

function formatUpdatedAt(value: string) {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(value));
}

const ROLE_LABELS: Record<AuthUser["role"], string> = { seeker: "Pencari", owner: "Pemilik", admin: "Admin" };

function roleHome(user: AuthUser) {
  if (user.role === "owner") return "/owner";
  if (user.role === "admin") return "/admin";
  return "/";
}

function Icon({ name, size = 18 }: { name: "search" | "pin" | "close" | "spark" | "key" | "refresh" | "check" | "home" | "back" | "user" | "users" | "logout" | "book" | "menu"; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  if (name === "search") return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;
  if (name === "pin") return <svg {...common}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  if (name === "spark") return <svg {...common}><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></svg>;
  if (name === "menu") return <svg {...common}><path d="M4 7h16M4 12h16M4 17h16" /></svg>;
  if (name === "close") return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
  if (name === "key") return <svg {...common}><circle cx="8" cy="15" r="4.5" /><path d="m11.2 11.8 8.3-8.3M16 7l3 3" /></svg>;
  if (name === "refresh") return <svg {...common}><path d="M20 11a8 8 0 1 0-2.3 6.7M20 4v7h-7" /></svg>;
  if (name === "home") return <svg {...common}><path d="M4 21V9l8-6 8 6v12M2 21h20M10 21v-6h4v6" /></svg>;
  if (name === "user") return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21c.6-4.200 3.800-6.500 8-6.500s7.400 2.300 8 6.500" /></svg>;
  if (name === "users") return <svg {...common}><circle cx="9" cy="8" r="3.5" /><path d="M2.500 20c.5-3.700 3-5.500 6.500-5.500s6 1.800 6.500 5.500M15.500 4.800a3.500 3.500 0 0 1 0 6.400M18 15c2 .7 3.200 2.400 3.500 5" /></svg>;
  if (name === "logout") return <svg {...common}><path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4" /></svg>;
  if (name === "book") return <svg {...common}><path d="M5 4h14v17H7a2 2 0 0 1-2-2V4ZM9 4v17M12.500 9h3.500M12.500 13h3.500" /></svg>;
  if (name === "back") return <svg {...common}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
  return <svg {...common}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
}

const STATUS_LABELS: Record<OwnerProperty["status"], string> = {
  draft: "Draft",
  pending_review: "Sedang ditinjau",
  approved: "Tayang",
  rejected: "Ditolak",
  needs_revision: "Perlu revisi",
  archived: "Diarsipkan",
};

const STATUS_HELP: Partial<Record<OwnerProperty["status"], string>> = {
  pending_review: "Admin sedang memeriksa listing ini. Kamu tetap bisa memperbarui status kamar.",
  approved: "Listing tampil di pencarian. Mengubah info, harga, tipe kamar, atau foto membuatnya ditinjau ulang. Mengubah status kamar tidak.",
  archived: "Listing ini tidak tampil di pencarian.",
};

const ROOM_LABELS: Record<string, string> = {
  available: "Tersedia",
  occupied: "Terisi",
  maintenance: "Perawatan",
  needs_reconciliation: "Perlu diperiksa",
  retired: "Tidak dipakai",
};

const AREA_HELP = {
  ready: "",
  loading: "",
  required: "Pasang pin di peta dulu. Nama area diambil dari sana.",
  missing: "Titik itu tidak punya nama area. Pindahkan pin ke lokasi kos di Indonesia.",
  error: "Nama area belum dapat diambil. Coba lagi sebentar lagi.",
};

type OwnerTab = "info" | "rooms" | "photos";
const OWNER_TABS: [OwnerTab, string][] = [["info", "Info kos"], ["rooms", "Kamar"], ["photos", "Foto"]];

function roomStatuses(property: Pick<OwnerProperty, "room_types">) {
  return property.room_types
    .flatMap((roomType) => roomType.rooms.map((room) => room.availability_status))
    .filter((status) => status !== "retired");
}

function canSubmit(property: OwnerProperty) {
  return ["draft", "rejected", "needs_revision"].includes(property.status);
}

// Mirrors the server checks in submit-review; the server stays the authority.
function reviewSteps(property: OwnerProperty | ModerationListing): { tab: OwnerTab; label: string; short: string; done: boolean; required: boolean }[] {
  return [
    { tab: "rooms", label: "Tipe kamar dan harga", short: "tipe kamar", done: property.room_types.length > 0, required: true },
    { tab: "rooms", label: "Minimal satu kamar", short: "kamar", done: roomStatuses(property).some((status) => status !== "needs_reconciliation"), required: true },
    { tab: "info", label: "Nomor WhatsApp", short: "nomor WhatsApp", done: Boolean(property.contact_phone), required: true },
    { tab: "info", label: "Titik di peta", short: "titik di peta", done: pointOf(property) !== null, required: true },
    { tab: "info", label: "Minimal satu fasilitas", short: "fasilitas", done: property.facilities.length > 0, required: true },
    { tab: "photos", label: "Foto kos", short: "foto", done: property.photos.some((photo) => !("available_in_storage" in photo) || photo.available_in_storage), required: false },
  ];
}

function RoomLegend({ rooms }: { rooms: string[] }) {
  if (!rooms.length) return <p className="room-legend">Belum ada kamar</p>;
  return (
    <ul className="room-legend">
      {Object.entries(ROOM_LABELS).map(([status, label]) => {
        const count = rooms.filter((room) => room === status).length;
        return count > 0 && <li key={status}><span className={`room-swatch is-${status}`} aria-hidden="true" />{count} {label.toLowerCase()}</li>;
      })}
    </ul>
  );
}

// Scattered so the lit rooms look lived in rather than filling row by row.
const ROOM_ORDER = [6, 13, 3, 10, 0, 9, 12, 4, 7, 11, 1, 14, 5, 8, 2];

// One window per room, ground floor first.
// shortcut: draws the first 20 rooms, the legend carries the full count; add floors if larger kos need them.
function KosFacade({ rooms, tight = false }: { rooms: string[]; tight?: boolean }) {
  if (!rooms.length) {
    return (
      <svg className="kos-facade" viewBox="0 0 540 180" aria-hidden="true">
        <path fill="none" stroke="#6f9482" strokeWidth="2.5" strokeDasharray="9 8" d="M128 180V62h284v118M118 58h304M128 120h284" />
        <path fill="#e57d62" d="M250 138h40v42h-40z" />
        <circle cx="282" cy="160" r="2" fill="#fffefa" />
      </svg>
    );
  }
  const shown = rooms.slice(0, 20);
  const columns = Math.min(5, Math.max(2, shown.length));
  const floors = Math.ceil(shown.length / columns);
  const width = 20 + 88 * columns;
  const left = (540 - width) / 2;
  const height = 68 + 56 * floors;
  return (
    <svg className="kos-facade" viewBox={tight ? `${left - 10} 0 ${width + 20} ${height}` : `0 0 540 ${height}`} aria-hidden="true">
      <path fill="#e57d62" transform={`translate(${left + width - 76})`} d="M0 14h46v5h-3v29H3V19H0z" />
      <path stroke="#6f9482" strokeWidth="3" d={`M${left + width - 69} 48v14M${left + width - 37} 48v14`} />
      {columns > 2 && (
        <g transform={`translate(${left + 44})`}>
          <path stroke="#6f9482" strokeWidth="3" d="M0 62V32M112 62V32M0 36h112" />
          <path fill="#d9e98b" d="M14 36h22v20H14z" />
          <path fill="#c8d8ce" d="M46 36h16v15H46z" />
          <path fill="#e57d62" d="M72 36h26v12H72z" />
        </g>
      )}
      <path fill="#2f6652" d={`M${left} 62h${width}v${height - 62}H${left}z`} />
      <path fill="#3d7862" d={`M${left - 10} 58h${width + 20}v9H${left - 10}z`} />
      {shown.map((status, room) => {
        const x = left + 14 + (room % columns) * 88;
        const y = 75 + (floors - 1 - Math.floor(room / columns)) * 56;
        return (
          <g key={room}>
            <path fill="#173c31" d={`M${x} ${y}h24v45H${x}z`} />
            <circle cx={x + 19} cy={y + 24} r="1.6" fill="#d9e98b" />
            <rect className={`kos-window is-${status}`} x={x + 32} y={y + 4} width="40" height="24" rx="1.5" style={{ "--room": room } as React.CSSProperties} />
            <path stroke="#2f6652" strokeWidth="2.5" d={`M${x + 52} ${y + 4}v24`} />
          </g>
        );
      })}
      {Array.from({ length: floors - 1 }, (_, floor) => 120 + floor * 56).map((y) => (
        <g key={y}>
          <path fill="#3d7862" d={`M${left - 10} ${y}h${width + 20}v6H${left - 10}z`} />
          <path stroke="#6f9482" strokeWidth="2" d={`M${left} ${y - 14}h${width}`} />
          <path stroke="#6f9482" strokeWidth="14" strokeDasharray="1.5 9.5" d={`M${left} ${y - 7}h${width}`} />
        </g>
      ))}
    </svg>
  );
}

// Decorative rooms for the public pages: "1" is lit.
const decorativeRooms = (pattern: string) => [...pattern].map((lit) => lit === "1" ? "occupied" : "available");
const STREET = [decorativeRooms("011010"), decorativeRooms("01101100101011001010")];
const OWNER_BAND_ROOMS = decorativeRooms("1101011011");

function PhotoFallback({ availableRooms }: { availableRooms: number }) {
  const rooms = availableRooms ? Array<string>(availableRooms).fill("available") : ["occupied", "occupied", "occupied"];
  return <span className="photo-fallback"><span>Belum ada foto</span><KosFacade rooms={rooms} /></span>;
}

function KosStreet() {
  return (
    <div className="kos-street" aria-hidden="true">
      {STREET.map((rooms) => <KosFacade key={rooms.length} rooms={rooms} tight />)}
    </div>
  );
}

function DecisionReason({ property }: { property: OwnerProperty }) {
  const reason = property.moderation_history[0]?.reason;
  if (!reason || !["rejected", "needs_revision"].includes(property.status)) return null;
  return <div className="decision-reason"><strong>{property.status === "rejected" ? "Alasan ditolak" : "Yang perlu diperbaiki"}</strong><p>{reason}</p></div>;
}

function DecisionHistory({ events }: { events: ModerationEvent[] }) {
  if (!events.length) return null;
  return (
    <section className="decision-history" aria-label="Riwayat keputusan">
      <h3>Riwayat keputusan</h3>
      <ol>
        {events.map((event) => (
          <li key={event.id}>
            <strong>{event.action === "approve" ? "Disetujui" : event.action === "reject" ? "Ditolak" : event.from_status === "approved" ? "Diturunkan untuk direvisi" : "Diminta revisi"}</strong>
            <small><time dateTime={event.created_at}>{new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.created_at))}</time>{event.actor_name && ` oleh ${event.actor_name}`}</small>
            {event.reason && <p>{event.reason}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

const MODERATION_FILTERS = [
  ["pending_review", "Menunggu"],
  ["approved", "Tayang"],
  ["needs_revision", "Perlu revisi"],
  ["rejected", "Ditolak"],
] as const;

const MODERATION_EMPTY: Record<string, string> = {
  pending_review: "Tidak ada listing yang menunggu ditinjau.",
  approved: "Belum ada listing yang tayang.",
  needs_revision: "Tidak ada listing yang sedang direvisi pemiliknya.",
  rejected: "Tidak ada listing yang ditolak.",
};

const MODERATION_HELP: Partial<Record<OwnerProperty["status"], string>> = {
  approved: "Listing ini tampil di pencarian. Turunkan kalau ada yang harus diperbaiki pemilik.",
  needs_revision: "Menunggu pemilik memperbaiki dan mengirim ulang.",
  rejected: "Ditolak. Pemilik masih bisa memperbaiki dan mengirim ulang.",
  archived: "Pemilik sudah mengarsipkan listing ini.",
};

const LISTING_CHANGED = "Property changed since it was opened";

function AdminListings({ request, onDecided }: {
  request: <T>(url: string, method?: string, body?: unknown) => Promise<T>;
  onDecided: () => void;
}) {
  const [params] = useSearchParams();
  const status = MODERATION_FILTERS.find(([value]) => value === params.get("status"))?.[0] ?? "pending_review";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const openId = params.get("id");
  const [list, setList] = useState<ModerationPage | null>(null);
  const [listing, setListing] = useState<ModerationListing | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [objection, setObjection] = useState<"reject" | "request-revision">("request-revision");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reasonDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    setList(null);
    setListing(null);
    fetch(openId ? `/api/admin/properties/${encodeURIComponent(openId)}` : `/api/admin/properties?status=${status}&page=${page}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Moderation request failed");
        if (openId) setListing(await response.json() as ModerationListing);
        else setList(await response.json() as ModerationPage);
      })
      .catch((failure: unknown) => {
        if (!(failure instanceof DOMException && failure.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [openId, page, reloadKey, status]);

  useEffect(() => {
    setError("");
    setNotice("");
  }, [openId, status]);

  async function decide(action: "approve" | "reject" | "request-revision") {
    if (!listing) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await request<ModerationListing>(
        `/api/admin/properties/${listing.id}/${action}`,
        "POST",
        action === "approve" ? { version: listing.version } : { version: listing.version, reason: reason.trim() },
      );
      reasonDialogRef.current?.close();
      setListing(updated);
      setNotice(action === "approve" ? `${updated.name} disetujui dan sudah tayang.`
        : action === "reject" ? `${updated.name} ditolak. Pemilik dapat melihat alasanmu.`
          : `${updated.name} dikembalikan ke pemilik untuk direvisi.`);
      onDecided();
    } catch (failure) {
      const detail = failure instanceof Error ? failure.message : "";
      if (detail === LISTING_CHANGED) {
        reasonDialogRef.current?.close();
        setError("Listing ini berubah sejak kamu membukanya. Data terbaru sudah dimuat, periksa lagi sebelum memutuskan.");
        setReloadKey((key) => key + 1);
        onDecided();
      } else {
        setError(action === "approve" && !checks.every((check) => check.done)
          ? "Listing belum lengkap, jadi belum bisa disetujui. Minta pemilik merevisinya."
          : "Keputusan belum tersimpan. Periksa koneksi, lalu coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  }

  function openReason(action: "reject" | "request-revision") {
    setObjection(action);
    setReason("");
    setError("");
    setNotice("");
    reasonDialogRef.current?.showModal();
  }

  const checks = listing ? reviewSteps(listing).filter((step) => step.required) : [];
  const failurePanel = (
    <div className="dash-panel dash-empty" role="alert">
      <strong>{openId ? "Listing belum dapat dibuka" : "Daftar listing belum dapat dimuat"}</strong> Periksa koneksi, lalu coba lagi.
      <button type="button" className="dash-button dash-button-primary" onClick={() => setReloadKey((key) => key + 1)}>Coba lagi</button>
    </div>
  );

  if (!openId) {
    return (
      <section className="dash-panel" aria-label="Daftar listing">
        <nav className="owner-tabs moderation-tabs" aria-label="Status listing">
          {MODERATION_FILTERS.map(([value, label]) => (
            <Link key={value} to={`/admin/listing?status=${value}`} aria-current={value === status ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        {failed ? failurePanel : !list ? <p className="dash-empty" role="status">Memuat listing...</p>
          : list.data.length === 0 ? (
            <p className="dash-empty" role="status"><strong>{MODERATION_EMPTY[status]}</strong>{status === "pending_review" && " Listing yang dikirim pemilik akan muncul di sini."}</p>
          ) : (
            <ul className="moderation-list">
              {list.data.map((item) => (
                <li key={item.id}>
                  <span className="moderation-thumb">{item.photo_url ? <img src={item.photo_url} alt="" loading="lazy" /> : <PhotoFallback availableRooms={item.available_rooms} />}</span>
                  <span className="owner-identity">
                    <strong>{item.name}</strong>
                    <span>{item.area}, mulai {formatPrice(item.price_amount, item.currency)} per {PERIOD_LABELS[item.price_period]}</span>
                    <small>{item.owner_name ?? "Tanpa pemilik"}, diperbarui {formatUpdatedAt(item.updated_at)}{item.is_demo && ", contoh data"}</small>
                  </span>
                  <Link className={`dash-button ${status === "pending_review" ? "dash-button-primary" : "dash-button-outline"}`} aria-label={`${status === "pending_review" ? "Tinjau" : "Lihat"} ${item.name}`} to={`/admin/listing?status=${status}&id=${item.id}`}>{status === "pending_review" ? "Tinjau" : "Lihat"}</Link>
                </li>
              ))}
            </ul>
          )}
        {list && list.pagination.pages > 1 && (
          <nav className="pagination moderation-pages" aria-label="Halaman listing">
            {page > 1 && <Link className="dash-button dash-button-outline" to={`/admin/listing?status=${status}&page=${page - 1}`}>Sebelumnya</Link>}
            <span>Halaman <strong>{page}</strong> dari {list.pagination.pages}</span>
            {page < list.pagination.pages && <Link className="dash-button dash-button-outline" to={`/admin/listing?status=${status}&page=${page + 1}`}>Berikutnya</Link>}
          </nav>
        )}
      </section>
    );
  }

  return (
    <>
      <Link className="dash-button owner-back" to={`/admin/listing?status=${status}`}><Icon name="back" size={16} /> Semua listing</Link>
      {error && !reasonDialogRef.current?.open && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      {failed ? failurePanel : !listing ? <p className="dash-panel dash-empty" role="status">Memuat listing...</p> : (
        <>
          <section className="dash-hero" aria-labelledby="moderation-title">
            <div className="dash-hero-copy">
              <span className={`owner-status owner-status-${listing.status}`}>{STATUS_LABELS[listing.status]}</span>
              <h2 id="moderation-title">{listing.name}</h2>
              <RoomLegend rooms={roomStatuses(listing)} />
            </div>
            <KosFacade rooms={roomStatuses(listing)} />
          </section>
          <div className="dash-columns">
            <section className="dash-panel moderation-detail" aria-label="Isi listing">
              {listing.photos.length ? (
                <ul className="moderation-photos">
                  {listing.photos.map((photo) => <li key={photo.id}><a href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt={photo.alt_text || `Foto ${listing.name}`} loading="lazy" /></a></li>)}
                </ul>
              ) : <p className="dash-hint">Pemilik belum mengunggah foto. Foto disarankan, tetapi tidak wajib.</p>}
              <h3>Deskripsi</h3>
              <p className="moderation-description">{listing.description}</p>
              <dl>
                <div><dt>Area</dt><dd>{listing.area}</dd></div>
                <div><dt>Alamat lengkap</dt><dd>{listing.address_text ?? "Tidak diisi"}</dd></div>
                <div><dt>Nomor WhatsApp</dt><dd>{localPhone(listing.contact_phone) || "Belum diisi"}</dd></div>
                <div><dt>Pemilik</dt><dd>{listing.owner ? <>{listing.owner.name}<br />{listing.owner.email}</> : "Tanpa pemilik"}</dd></div>
                <div><dt>Fasilitas</dt><dd>{listing.facilities.map((facility) => facility.name).join(", ") || "Belum ada"}</dd></div>
              </dl>
              <h3>Lokasi di peta</h3>
              {pointOf(listing)
                ? <LocationMap key={listing.id} label={`Peta lokasi ${listing.name}`} point={pointOf(listing)} />
                : <p className="dash-hint">Pemilik belum memasang titik lokasi.</p>}
              <h3>Tipe kamar</h3>
              <ul className="moderation-types">
                {listing.room_types.map((roomType) => (
                  <li key={roomType.id}><span>{roomType.name}<small>{roomType.rooms.filter((room) => room.availability_status !== "retired").length} kamar</small></span><strong>{formatPrice(roomType.price_amount, "IDR")} per {PERIOD_LABELS[listing.price_period]}</strong></li>
                ))}
              </ul>
            </section>
            <aside className="dash-guide moderation-decision" aria-labelledby="decision-title">
              <h2 id="decision-title">{listing.status === "pending_review" ? "Keputusanmu" : "Status listing"}</h2>
              {listing.status === "pending_review" ? (
                <>
                  <ul className="moderation-checks">
                    {checks.map((check) => (
                      <li key={check.label} className={check.done ? "is-done" : ""}>
                        <span className="owner-step-mark" aria-hidden="true">{check.done && <Icon name="check" size={14} />}</span>
                        <span>{check.label}<small>{check.done ? "Ada" : "Belum ada"}</small></span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="dash-button dash-button-primary" disabled={saving || !checks.every((check) => check.done)} onClick={() => void decide("approve")}>{saving ? "Menyimpan..." : "Setujui dan tayangkan"}</button>
                  <button type="button" className="dash-button dash-button-outline" disabled={saving} onClick={() => openReason("request-revision")}>Minta revisi</button>
                  <button type="button" className="dash-button dash-button-reject" disabled={saving} onClick={() => openReason("reject")}>Tolak listing</button>
                </>
              ) : (
                <>
                  <p>{MODERATION_HELP[listing.status]}</p>
                  {listing.status === "approved" && <button type="button" className="dash-button dash-button-reject" disabled={saving} onClick={() => openReason("request-revision")}>Turunkan listing</button>}
                </>
              )}
              <DecisionHistory events={listing.moderation_history} />
            </aside>
          </div>
          <dialog className="auth-dialog" ref={reasonDialogRef} aria-labelledby="reason-title">
            <form className="auth-content" onSubmit={(event) => { event.preventDefault(); void decide(objection); }}>
              <h2 id="reason-title">{objection === "reject" ? "Tolak listing ini?" : listing.status === "approved" ? "Turunkan listing ini?" : "Minta revisi?"}</h2>
              <p className="dash-hint">{listing.status === "approved" ? "Listing langsung hilang dari pencarian sampai diperbaiki dan disetujui lagi." : "Pemilik dapat memperbaiki listing dan mengirimnya lagi."}</p>
              <label className="pending-owner-reason">Apa yang harus diperbaiki pemilik?
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={4} required />
              </label>
              <p className="dash-hint">Wajib diisi, maksimal 500 karakter. Pemilik akan membaca tulisan ini.</p>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <div className="pending-owner-actions">
                <button type="button" className="dash-button" onClick={() => { setError(""); reasonDialogRef.current?.close(); }}>Batal</button>
                <button type="submit" className={`dash-button ${objection === "reject" || listing.status === "approved" ? "dash-button-danger" : "dash-button-primary"}`} disabled={saving || !reason.trim()}>{saving ? "Menyimpan..." : objection === "reject" ? "Tolak listing" : listing.status === "approved" ? "Turunkan listing" : "Kirim permintaan revisi"}</button>
              </div>
            </form>
          </dialog>
        </>
      )}
    </>
  );
}

/** One icon in the public header that opens every place this account can go. */
function AccountMenu({ user, leaving, error, onLogout }: {
  user: AuthUser;
  leaving: boolean;
  error: string;
  onLogout: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <div
      className="account-menu"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        setIsOpen(false);
        buttonRef.current?.focus();
      }}
    >
      <button
        type="button"
        ref={buttonRef}
        aria-label={`Menu akun ${user.name}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "account-menu" : undefined}
        onClick={() => {
          buttonRef.current?.focus(); // Safari does not focus a clicked button, and blur closes the menu.
          setIsOpen(!isOpen);
        }}
      ><Icon name="user" size={22} /></button>
      {isOpen && (
        <div id="account-menu" tabIndex={-1}>
          <p><strong>{user.name}</strong><span>{user.email}</span></p>
          <nav aria-label="Menu akun">
            {user.role === "admin" && <Link to="/admin"><Icon name="home" /> Dashboard admin</Link>}
            {user.role === "owner" && <Link to="/owner"><Icon name="home" /> {user.status === "active" ? "Dashboard pemilik" : "Status persetujuan"}</Link>}
            <Link to="/akun"><Icon name="user" /> Akun saya</Link>
          </nav>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="button" onClick={onLogout} disabled={leaving}><Icon name="logout" /> {leaving ? "Keluar..." : "Keluar"}</button>
        </div>
      )}
    </div>
  );
}

const AUTH_ERRORS: Record<string, string> = {
  "Email or password is incorrect": "Email atau password salah.",
  "Email already registered": "Email ini sudah terdaftar. Masuk atau gunakan email lain.",
  "Too many attempts. Try again later.": "Terlalu banyak percobaan. Coba lagi nanti.",
};

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryString = searchParams.toString();
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [results, setResults] = useState<PropertyPage | null>(null);
  const [apiState, setApiState] = useState<"loading" | "ready" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);
  const [formQuery, setFormQuery] = useState("");
  const [formArea, setFormArea] = useState("");
  const [formMinPrice, setFormMinPrice] = useState("");
  const [formMaxPrice, setFormMaxPrice] = useState("");
  const [formPeriod, setFormPeriod] = useState<PricePeriod>("month");
  const [selectedProperty, setSelectedProperty] = useState<PropertyDetail | null>(null);
  const [detailState, setDetailState] = useState<"idle" | "loading" | "error">("idle");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authRestoreState, setAuthRestoreState] = useState<"loading" | "ready" | "error">("loading");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authRole, setAuthRole] = useState<"seeker" | "owner">("seeker");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [csrfToken, setCsrfToken] = useState("");
  const [ownerProperties, setOwnerProperties] = useState<OwnerProperty[]>([]);
  const [ownerListState, setOwnerListState] = useState<"loading" | "ready" | "error">("loading");
  const [pendingOwners, setPendingOwners] = useState<PendingOwner[]>([]);
  const [rejectingOwner, setRejectingOwner] = useState<PendingOwner | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [adminListState, setAdminListState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [adminReloadKey, setAdminReloadKey] = useState(0);
  const [pendingListings, setPendingListings] = useState(0);
  const [adminActionId, setAdminActionId] = useState<number | null>(null);
  const [adminError, setAdminError] = useState("");
  const [adminNotice, setAdminNotice] = useState("");
  const [nearOpen, setNearOpen] = useState(false);
  const areaCleared = useRef(false);
  const [ownerMode, setOwnerMode] = useState<"dashboard" | "edit" | "create">("dashboard");
  const [ownerTab, setOwnerTab] = useState<OwnerTab>("info");
  const [editingPropertyId, setEditingPropertyId] = useState<number | null>(null);
  const [ownerForm, setOwnerForm] = useState({
    name: "",
    description: "",
    area: "",
    address_text: "",
    contact_phone: "",
    location: null as Point | null,
    price_period: "month" as PricePeriod,
    room_type_name: "Standard",
    room_type_price: "",
    facility_ids: [] as number[],
  });
  const [areaState, setAreaState] = useState<keyof typeof AREA_HELP>("ready");
  const areaRequest = useRef<AbortController>(null);
  const [facilityCatalog, setFacilityCatalog] = useState<Facility[]>([]);
  const [facilityCatalogState, setFacilityCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [facilityCatalogReloadKey, setFacilityCatalogReloadKey] = useState(0);
  const [newRoomTypeName, setNewRoomTypeName] = useState("");
  const [newRoomTypePrice, setNewRoomTypePrice] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoAlt, setPhotoAlt] = useState("");
  const [ownerError, setOwnerError] = useState("");
  const [ownerNotice, setOwnerNotice] = useState("");
  const [ownerLoading, setOwnerLoading] = useState(false);
  const [rejectedOwnerForm, setRejectedOwnerForm] = useState({ name: "", email: "", currentPassword: "" });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const authDialogRef = useRef<HTMLDialogElement>(null);
  const menuDialogRef = useRef<HTMLDialogElement>(null);
  const rejectDialogRef = useRef<HTMLDialogElement>(null);
  const archiveDialogRef = useRef<HTMLDialogElement>(null);
  const selectedFacilityIds = searchParams.getAll("facility_ids").map(Number).filter(Number.isFinite);
  const selectedSort = (searchParams.get("sort") as SortOrder | null) ?? "newest";
  const currentPage = Number(searchParams.get("page") || "1");
  const editingOwnerProperty = ownerProperties.find(
    (property) => property.id === editingPropertyId,
  ) ?? null;
  const hasRejectedOwnerProfileChanges = authUser?.role === "owner"
    && authUser.status === "rejected"
    && rejectedOwnerForm.name.trim().length > 0
    && rejectedOwnerForm.email.trim().length > 0
    && (
      rejectedOwnerForm.name.trim() !== authUser.name
      || rejectedOwnerForm.email.trim().toLowerCase() !== authUser.email
    );
  const near = searchPoint(searchParams);
  const searchRadius = SEARCH_RADII.find((radius) => radius === searchParams.get("radius_km")) ?? "3";
  useEffect(() => { areaCleared.current = false; }, [near === null]);
  const nearPlace = searchParams.get("place");
  useEffect(() => {
    // On phones the map opens below the fold.
    if (nearOpen) document.getElementById("area-map")?.scrollIntoView?.({ block: "nearest" });
  }, [nearOpen, nearPlace]);
  const isDiscoveryRoute = location.pathname === "/";
  const isOwnerRoute = location.pathname === "/owner";
  const isAdminListingRoute = location.pathname === "/admin/listing";
  const isAdminUsersRoute = location.pathname === "/admin/users";
  const isAdminHistoryRoute = location.pathname === "/admin/riwayat";
  const isAdminSubRoute = isAdminListingRoute || isAdminUsersRoute || isAdminHistoryRoute;
  const isAdminRoute = location.pathname === "/admin" || isAdminSubRoute;
  const isAccountRoute = location.pathname === "/akun";
  // Set by the dashboard "Jelajahi kos" links so "/" does not redirect back to the dashboard.
  const isBrowsing = location.state?.browse === true;
  // With a temporary password the API refuses everything but changing it, so no page opens before that.
  const workspaceUser = authUser?.must_change_password ? null : authUser;

  async function loadOwnerProperties(signal?: AbortSignal) {
    setOwnerListState("loading");
    try {
      const response = await fetch("/api/owner/properties", signal ? { signal } : undefined);
      if (!response.ok) throw new Error("Owner listings request failed");
      setOwnerProperties(await response.json() as OwnerProperty[]);
      setOwnerListState("ready");
    } catch (error: unknown) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setOwnerListState("error");
    }
  }

  useEffect(installFieldErrors, []);

  useEffect(() => {
    if (!isDiscoveryRoute) return;
    const controller = new AbortController();
    fetch("/api/facilities", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Facilities request failed");
        return response.json() as Promise<{ data: Facility[] }>;
      })
      .then((body) => setFacilities(body.data))
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFacilities([]);
      });
    return () => controller.abort();
  }, [isDiscoveryRoute]);

  useEffect(() => {
    if (!isDiscoveryRoute) return;
    const params = new URLSearchParams(queryString);
    setFormQuery(params.get("q") ?? "");
    setFormArea(params.get("area") ?? "");
    setFormMinPrice(params.get("min_price") ?? "");
    setFormMaxPrice(params.get("max_price") ?? "");
    const period = params.get("price_period");
    if (period === "day" || period === "week" || period === "month") setFormPeriod(period);
  }, [isDiscoveryRoute, queryString, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    async function restoreSession() {
      try {
        const response = await fetch("/api/users/me", { signal: controller.signal });
        if (response.status === 401) {
          setAuthUser(null);
          setOwnerListState("ready");
          setAuthRestoreState("ready");
          return;
        }
        if (!response.ok) throw new Error("Session request failed");
        const user = await response.json() as AuthUser;
        setAuthUser(user);
        setAuthRestoreState("ready");
        if (user.role === "owner" && user.status === "active" && !user.must_change_password) {
          await loadOwnerProperties(controller.signal);
        } else {
          setOwnerListState("ready");
        }
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAuthRestoreState("error");
        setOwnerListState("error");
      }
    }
    void restoreSession();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isOwnerRoute || authUser?.role !== "owner" || authUser.status !== "active") return;
    const controller = new AbortController();
    setFacilityCatalogState("loading");
    fetch("/api/owner/facilities", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Facility catalog request failed");
        return response.json() as Promise<{ data: Facility[] }>;
      })
      .then((body) => {
        setFacilityCatalog(body.data);
        setFacilityCatalogState("ready");
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setFacilityCatalogState("error");
      });
    return () => controller.abort();
  }, [authUser?.id, authUser?.role, authUser?.status, facilityCatalogReloadKey, isOwnerRoute]);

  useEffect(() => {
    if (authUser?.role === "owner" && authUser.status === "rejected") {
      setRejectedOwnerForm({
        name: authUser.name,
        email: authUser.email,
        currentPassword: "",
      });
    }
  }, [authUser?.email, authUser?.id, authUser?.name, authUser?.role, authUser?.status]);

  useEffect(() => {
    if (!isDiscoveryRoute) return;
    const controller = new AbortController();
    setApiState("loading");
    fetch(`/api/properties${queryString ? `?${queryString}` : ""}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Properties request failed");
        return response.json() as Promise<PropertyPage>;
      })
      .then((body) => {
        setResults(body);
        setApiState("ready");
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setApiState("error");
      });
    return () => controller.abort();
  }, [isDiscoveryRoute, queryString, reloadKey]);

  function updateParams(update: (params: URLSearchParams) => void, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    update(next);
    if (resetPage) next.delete("page");
    setSearchParams(next, { state: location.state });
  }

  function applySearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateParams((params) => {
      const values: Record<string, string> = {
        q: formQuery.trim(),
        area: near ? "" : formArea.trim(),
        min_price: formMinPrice,
        max_price: formMaxPrice,
      };
      for (const [key, value] of Object.entries(values)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (formMinPrice || formMaxPrice) params.set("price_period", formPeriod);
      else if (!params.has("price_period")) params.delete("price_period");
    });
  }

  function toggleFacility(facilityId: number) {
    updateParams((params) => {
      const ids = new Set(params.getAll("facility_ids").map(Number));
      if (ids.has(facilityId)) ids.delete(facilityId);
      else ids.add(facilityId);
      params.delete("facility_ids");
      [...ids].sort((a, b) => a - b).forEach((id) => params.append("facility_ids", String(id)));
    });
  }

  function searchNear(point: Point, place = "") {
    updateParams((params) => {
      // Three decimals, about 100 m, is enough to search and keeps the exact position private.
      params.set("lat", point.lat.toFixed(3));
      params.set("lng", point.lng.toFixed(3));
      if (place) params.set("place", place);
      else params.delete("place");
      if (!near) {
        // The area is either typed or picked on the map, never both.
        params.delete("area");
        params.set("radius_km", searchRadius);
        params.set("sort", "distance");
      }
    });
  }

  function clearNear() {
    areaCleared.current = true; // The text field returns in place of the button that had the focus.
    updateParams((params) => {
      for (const key of ["lat", "lng", "radius_km", "place"]) params.delete(key);
      if (selectedSort === "distance") params.delete("sort");
    });
  }

  function resetSearch() {
    setFormQuery("");
    setFormArea("");
    setFormMinPrice("");
    setFormMaxPrice("");
    setFormPeriod("month");
    setSearchParams(new URLSearchParams(), { state: location.state });
  }

  async function openDetails(property: PropertySummary) {
    setSelectedProperty(null);
    setDetailState("loading");
    dialogRef.current?.showModal();
    await loadDetails(property.id);
  }

  async function loadDetails(propertyId: number) {
    try {
      const response = await fetch(`/api/properties/${propertyId}`);
      if (!response.ok) throw new Error("Detail request failed");
      setSelectedProperty((await response.json()) as PropertyDetail);
      setDetailState("idle");
    } catch {
      setSelectedProperty(null);
      setDetailState("error");
    }
  }

  function signInToContact() {
    // Keep owners and admins on this listing instead of sending them to their dashboard.
    navigate({ search: location.search }, { replace: true, state: { browse: true } });
    openAuth("login");
  }

  function retrySearch() {
    setReloadKey((key) => key + 1);
  }

  function openAuth(mode: "login" | "register" = "login", role: "seeker" | "owner" = "seeker") {
    setAuthMode(mode);
    setAuthRole(role);
    setAuthError("");
    setAuthSuccess("");
    setShowPassword(false);
    authDialogRef.current?.showModal();
  }

  useEffect(() => {
    if (authRestoreState !== "ready") return;
    if (isDiscoveryRoute) {
      if (authUser && !isBrowsing) {
        const destination = roleHome(authUser);
        if (destination !== "/") navigate(destination, { replace: true });
      }
      return;
    }
    if (isAccountRoute) return;
    if (isOwnerRoute || isAdminRoute) {
      if (!authUser) return;
      const destination = roleHome(authUser);
      if (isAdminSubRoute && authUser.role === "admin") return;
      if (destination !== location.pathname) navigate(destination, { replace: true });
      return;
    }
    navigate("/", { replace: true });
  }, [
    authRestoreState,
    authUser,
    isAccountRoute,
    isAdminRoute,
    isAdminSubRoute,
    isBrowsing,
    isDiscoveryRoute,
    isOwnerRoute,
    location.pathname,
    navigate,
  ]);

  useEffect(() => {
    if (!(isAdminRoute || isAccountRoute) || authRestoreState !== "ready" || workspaceUser?.role !== "admin") {
      setAdminListState("idle");
      return;
    }
    const controller = new AbortController();
    setAdminListState("loading");
    setAdminError("");
    fetch("/api/admin/users?role=owner&status=pending_owner", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Pending owner request failed");
        return await response.json() as PendingOwner[];
      })
      .then((users) => {
        setPendingOwners(users);
        setAdminListState("ready");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAdminListState("error");
        setAdminError("Antrean owner belum dapat dimuat. Coba lagi.");
      });
    // Only feeds the menu badge; the listing page reports its own load errors.
    fetch("/api/admin/properties?status=pending_review&limit=1", { signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setPendingListings((await response.json() as ModerationPage).pagination.total);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [adminReloadKey, authRestoreState, workspaceUser?.role, isAccountRoute, isAdminRoute]);

  async function approvePendingOwner(owner: PendingOwner) {
    setAdminActionId(owner.id);
    setAdminError("");
    setAdminNotice("");
    try {
      let csrf = csrfToken;
      if (!csrf) {
        const csrfResponse = await fetch("/api/auth/csrf");
        if (!csrfResponse.ok) throw new Error("CSRF token request failed");
        csrf = (await csrfResponse.json() as { csrf_token: string }).csrf_token;
        setCsrfToken(csrf);
      }
      const response = await fetch(`/api/admin/users/${owner.id}/approve-owner`, {
        method: "POST",
        headers: { "X-CSRF-Token": csrf },
      });
      if (!response.ok) throw new Error("Owner approval failed");
      const approved = await response.json() as AuthUser;
      if (approved.status !== "active") throw new Error("Owner approval did not activate account");
      setPendingOwners((users) => users.filter((user) => user.id !== owner.id));
      setAdminNotice(`${approved.name} disetujui dan kini aktif.`);
    } catch {
      setAdminError("Akun owner belum dapat disetujui. Periksa antrean lalu coba lagi.");
    } finally {
      setAdminActionId(null);
    }
  }

  function openRejectDialog(owner: PendingOwner) {
    setRejectingOwner(owner);
    setRejectionReason("");
    setAdminError("");
    setAdminNotice("");
    rejectDialogRef.current?.showModal();
  }

  async function rejectPendingOwner(owner: PendingOwner) {
    setAdminActionId(owner.id);
    setAdminError("");
    setAdminNotice("");
    try {
      let csrf = csrfToken;
      if (!csrf) {
        const csrfResponse = await fetch("/api/auth/csrf");
        if (!csrfResponse.ok) throw new Error("CSRF token request failed");
        csrf = (await csrfResponse.json() as { csrf_token: string }).csrf_token;
        setCsrfToken(csrf);
      }
      const response = await fetch(`/api/admin/users/${owner.id}/reject-owner`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRF-Token": csrf,
        },
        body: JSON.stringify({
          reason: rejectionReason.trim() || null,
        }),
      });
      if (!response.ok) throw new Error("Owner rejection failed");
      const rejected = await response.json() as AuthUser;
      if (rejected.status !== "rejected") throw new Error("Owner rejection did not reject account");
      setPendingOwners((users) => users.filter((user) => user.id !== owner.id));
      rejectDialogRef.current?.close();
      setAdminNotice(`${rejected.name} ditolak. Owner dapat memperbaiki akun dan mengirim ulang.`);
    } catch {
      setAdminError("Akun owner belum dapat ditolak. Periksa antrean lalu coba lagi.");
    } finally {
      setAdminActionId(null);
    }
  }

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");
    setAuthSuccess("");
    try {
      const body = authMode === "register"
        ? { name: authName.trim(), email: authEmail.trim(), password: authPassword, role: authRole }
        : { email: authEmail.trim(), password: authPassword };
      const response = await fetch(`/api/auth/${authMode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null) as
        | { user?: AuthUser; csrf_token?: string; detail?: string }
        | null;
      if (!response.ok) {
        setAuthError(AUTH_ERRORS[String(payload?.detail)] ?? "Akun belum dapat diproses. Periksa datamu lalu coba lagi.");
        return;
      }
      if (authMode === "register") {
        setAuthMode("login");
        setAuthPassword("");
        setAuthError("");
        setAuthName("");
        setAuthSuccess("Akun berhasil dibuat. Masuk untuk melanjutkan.");
        return;
      }
      const user = payload?.user;
      if (!user) throw new Error("Login response did not contain a user");
      setAuthRestoreState("ready");
      setAuthUser(user);
      setCsrfToken(payload?.csrf_token ?? "");
      setAuthPassword("");
      setShowPassword(false);
      authDialogRef.current?.close();
      // Signing in reveals the address and contact of the listing that is still open.
      if (user.must_change_password) dialogRef.current?.close();
      else if (selectedProperty && dialogRef.current?.open) void loadDetails(selectedProperty.id);
      if (user.role === "owner" && user.status === "active" && !user.must_change_password) {
        await loadOwnerProperties();
      } else {
        setOwnerListState("ready");
      }
    } catch {
      setAuthError("Koneksi belum tersambung. Coba lagi.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function logout() {
    setAuthLoading(true);
    setAuthError("");
    try {
      const csrf = csrfToken
        ? csrfToken
        : (await (await fetch("/api/auth/csrf")).json() as { csrf_token: string }).csrf_token;
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "X-CSRF-Token": csrf },
      });
      if (!response.ok) throw new Error("Logout failed");
      setAuthRestoreState("loading");
      setAuthUser(null);
      setCsrfToken("");
      setOwnerProperties([]);
      setOwnerListState("ready");
      authDialogRef.current?.close();
      navigate("/");
      setAuthRestoreState("ready");
    } catch {
      setAuthError("Sesi belum dapat ditutup. Coba lagi.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function ownerRequest<T>(
    url: string,
    method = "GET",
    body?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<T> {
    let csrf = csrfToken;
    if (method !== "GET" && !csrf) {
      const csrfResponse = await fetch("/api/auth/csrf");
      if (!csrfResponse.ok) throw new Error("Sesi tidak dapat diverifikasi. Muat ulang halaman.");
      csrf = ((await csrfResponse.json()) as { csrf_token: string }).csrf_token;
      setCsrfToken(csrf);
    }
    const headers: Record<string, string> = { ...extraHeaders };
    if (method !== "GET") headers["X-CSRF-Token"] = csrf;
    if (body && typeof body === "object" && !(body instanceof ArrayBuffer) && !(body instanceof Uint8Array)) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === "string" || body instanceof Uint8Array
        ? body
        : JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null) as { detail?: unknown } | T | null;
    if (!response.ok) {
      const detail = payload && typeof payload === "object" && "detail" in payload
        ? payload.detail
        : null;
      throw new Error(typeof detail === "string" ? detail : "Periksa kembali data lalu coba lagi.");
    }
    return payload as T;
  }

  function updateOwnerProperty(property: OwnerProperty) {
    setOwnerProperties((current) => {
      const exists = current.some((item) => item.id === property.id);
      return exists
        ? current.map((item) => item.id === property.id ? property : item)
        : [...current, property].sort((a, b) => a.id - b.id);
    });
  }

  async function refreshOwnerProperty(propertyId = editingPropertyId) {
    if (!propertyId) return;
    const property = await ownerRequest<OwnerProperty>(`/api/owner/properties/${propertyId}`);
    updateOwnerProperty(property);
  }

  async function placeOwnerPin(location: Point) {
    areaRequest.current?.abort();
    const request = new AbortController();
    areaRequest.current = request;
    setOwnerForm((form) => ({ ...form, location, area: "" }));
    setAreaState("loading");
    try {
      const response = await fetch(`/api/owner/area?lat=${location.lat}&lng=${location.lng}`, { signal: request.signal });
      if (response.status === 422) return setAreaState("missing");
      if (!response.ok) throw new Error("Area request failed");
      const { area } = await response.json() as { area: string };
      if (request.signal.aborted) return;
      setOwnerForm((form) => ({ ...form, area }));
      setAreaState("ready");
    } catch {
      if (!request.signal.aborted) setAreaState("error");
    }
  }

  function resetOwnerPin() {
    areaRequest.current?.abort();
    setAreaState("ready");
  }

  function beginOwnerCreate() {
    resetOwnerPin();
    setEditingPropertyId(null);
    setOwnerForm({
      name: "",
      description: "",
      area: "",
      address_text: "",
      contact_phone: "",
      location: null,
      price_period: "month",
      room_type_name: "Standard",
      room_type_price: "",
      facility_ids: [],
    });
    setOwnerError("");
    setOwnerNotice("");
    setOwnerMode("create");
  }

  function beginOwnerEdit(property: OwnerProperty) {
    resetOwnerPin();
    setEditingPropertyId(property.id);
    setOwnerForm({
      name: property.name,
      description: property.description,
      area: property.area,
      address_text: property.address_text ?? "",
      contact_phone: localPhone(property.contact_phone),
      location: pointOf(property),
      price_period: property.price_period,
      room_type_name: "Standard",
      room_type_price: "",
      facility_ids: property.facilities.map((facility) => facility.id),
    });
    setOwnerError("");
    setOwnerNotice("");
    setOwnerTab("info");
    setOwnerMode("edit");
  }

  async function saveOwnerProperty(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ownerForm.area || areaState !== "ready") {
      if (!ownerForm.location) setAreaState("required");
      document.getElementById("owner-area")?.focus();
      return;
    }
    setOwnerLoading(true);
    setOwnerError("");
    setOwnerNotice("");
    try {
      const body = {
        name: ownerForm.name,
        description: ownerForm.description,
        address_text: ownerForm.address_text || null,
        contact_phone: ownerForm.contact_phone.trim() || null,
        latitude: ownerForm.location?.lat ?? null,
        longitude: ownerForm.location?.lng ?? null,
        price_period: ownerForm.price_period,
        facility_ids: ownerForm.facility_ids,
      };
      if (editingPropertyId === null) {
        const created = await ownerRequest<OwnerProperty>(
          "/api/owner/properties",
          "POST",
          {
            ...body,
            room_types: [{
              name: ownerForm.room_type_name,
              price_amount: Number(ownerForm.room_type_price),
            }],
          },
        );
        setEditingPropertyId(created.id);
        updateOwnerProperty(created);
        setOwnerForm((form) => ({ ...form, area: created.area, contact_phone: localPhone(created.contact_phone) }));
        setOwnerMode("edit");
        setOwnerTab("rooms");
        setOwnerNotice("Draft listing tersimpan. Sekarang tambahkan kamarnya.");
      } else {
        const updated = await ownerRequest<OwnerProperty>(
          `/api/owner/properties/${editingPropertyId}`,
          "PATCH",
          body,
        );
        updateOwnerProperty(updated);
        setOwnerForm((form) => ({ ...form, area: updated.area, contact_phone: localPhone(updated.contact_phone) }));
        setOwnerNotice("Perubahan listing tersimpan.");
      }
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Listing belum dapat disimpan.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function createRoomType(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPropertyId) return;
    setOwnerLoading(true);
    setOwnerError("");
    setOwnerNotice("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/room-types`,
        "POST",
        { name: newRoomTypeName, price_amount: Number(newRoomTypePrice) },
      );
      await refreshOwnerProperty();
      setNewRoomTypeName("");
      setNewRoomTypePrice("");
      setOwnerNotice("Tipe kamar ditambahkan.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Tipe kamar belum dapat disimpan.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function saveRoomType(event: React.FormEvent<HTMLFormElement>, roomTypeId: number) {
    event.preventDefault();
    if (!editingPropertyId) return;
    const values = new FormData(event.currentTarget);
    setOwnerLoading(true);
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/room-types/${roomTypeId}`,
        "PATCH",
        {
          name: String(values.get("name") ?? ""),
          price_amount: Number(values.get("price_amount")),
        },
      );
      await refreshOwnerProperty();
      setOwnerNotice("Tipe kamar diperbarui.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Tipe kamar belum dapat disimpan.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function createRoom(event: React.FormEvent<HTMLFormElement>, roomTypeId: number) {
    event.preventDefault();
    if (!editingPropertyId) return;
    const form = event.currentTarget;
    setOwnerLoading(true);
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/rooms`,
        "POST",
        { room_type_id: roomTypeId, label: String(new FormData(form).get("label") ?? "") },
      );
      await refreshOwnerProperty();
      form.reset();
      setOwnerNotice("Kamar ditambahkan.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Kamar belum dapat disimpan.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function changeRoomStatus(roomId: number, availabilityStatus: string) {
    if (!editingPropertyId) return;
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/rooms/${roomId}`,
        "PATCH",
        { availability_status: availabilityStatus },
      );
      await refreshOwnerProperty();
      setOwnerNotice("Status kamar diperbarui.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Status kamar belum dapat diubah.");
    }
  }

  async function uploadOwnerPhoto(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPropertyId || !photoFile) return;
    setOwnerLoading(true);
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/photos`,
        "POST",
        new Uint8Array(await photoFile.arrayBuffer()),
        {
          "Content-Type": photoFile.type,
          "X-Photo-Filename": photoFile.name,
          "X-Photo-Alt": photoAlt,
        },
      );
      await refreshOwnerProperty();
      setPhotoFile(null);
      setPhotoAlt("");
      setOwnerNotice("Foto tersimpan secara privat.");
      const input = document.getElementById("owner-photo-file") as HTMLInputElement | null;
      if (input) input.value = "";
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Foto belum dapat diunggah.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function submitOwnerReview() {
    if (!editingPropertyId) return;
    setOwnerLoading(true);
    setOwnerError("");
    setOwnerNotice("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/submit-review`,
        "POST",
      );
      await refreshOwnerProperty();
      setOwnerNotice("Listing dikirim untuk ditinjau.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Listing belum siap dikirim.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function deleteOwnerPhoto(photoId: number) {
    if (!editingPropertyId) return;
    setOwnerLoading(true);
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/photos/${photoId}`,
        "DELETE",
      );
      await refreshOwnerProperty();
      setOwnerNotice("Foto dihapus.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Foto belum dapat dihapus.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function archiveOwnerProperty() {
    if (!editingPropertyId) return;
    setOwnerLoading(true);
    setOwnerError("");
    try {
      await ownerRequest(
        `/api/owner/properties/${editingPropertyId}/archive`,
        "POST",
      );
      await refreshOwnerProperty();
      setOwnerNotice("Listing diarsipkan.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Listing belum dapat diarsipkan.");
    } finally {
      setOwnerLoading(false);
    }
  }

  async function resubmitOwnerAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOwnerLoading(true);
    setOwnerError("");
    setOwnerNotice("");
    try {
      const updated = await ownerRequest<AuthUser>(
        "/api/owner/account/resubmit",
        "POST",
        {
          name: rejectedOwnerForm.name.trim(),
          email: rejectedOwnerForm.email.trim(),
          ...(rejectedOwnerForm.email.trim().toLowerCase() !== authUser?.email
            ? { current_password: rejectedOwnerForm.currentPassword }
            : {}),
        },
      );
      if (updated.status !== "pending_owner") throw new Error("Owner account was not resubmitted");
      setAuthUser(updated);
      setOwnerNotice("Pengajuan ulang berhasil dikirim. Admin akan meninjau akun kembali.");
    } catch (error) {
      setOwnerError(error instanceof Error ? error.message : "Pengajuan ulang belum dapat dikirim.");
    } finally {
      setOwnerLoading(false);
    }
  }

  function renderAuthForm(heading: "h1" | "h2") {
    const Heading = heading;
    const isLogin = authMode === "login";
    return (
      <div className="auth-content">
        <Heading id="auth-title">{!isLogin ? "Buat akun Kostara" : heading === "h1" ? "Masuk untuk melanjutkan" : "Masuk ke Kostara"}</Heading>
        <div className="owner-tabs auth-tabs" role="tablist" aria-label="Mode akun">
          <button type="button" role="tab" aria-selected={isLogin} onClick={() => { setAuthMode("login"); setAuthError(""); setAuthSuccess(""); }}>Masuk</button>
          <button type="button" role="tab" aria-selected={!isLogin} onClick={() => { setAuthMode("register"); setAuthError(""); setAuthSuccess(""); }}>Daftar</button>
        </div>
        <form className="auth-form" onSubmit={submitAuth}>
          {!isLogin && (
            <>
              <fieldset className="auth-roles">
                <legend>Saya ingin</legend>
                <label><input type="radio" name="auth-role" value="seeker" checked={authRole === "seeker"} onChange={() => setAuthRole("seeker")} /><span>Mencari kos<small>Akun langsung aktif</small></span></label>
                <label><input type="radio" name="auth-role" value="owner" checked={authRole === "owner"} onChange={() => setAuthRole("owner")} /><span>Memasang kos<small>Perlu disetujui admin</small></span></label>
              </fieldset>
              <label>Nama
                <input value={authName} onChange={(event) => setAuthName(event.target.value)} minLength={1} maxLength={120} required autoComplete="name" />
              </label>
            </>
          )}
          <label>Email
            <input type="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} maxLength={254} required autoComplete="email" />
          </label>
          <div className="auth-password">
            <label htmlFor="auth-password">Password</label>
            <input id="auth-password" type={showPassword ? "text" : "password"} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} minLength={isLogin ? 1 : 12} maxLength={128} required autoComplete={isLogin ? "current-password" : "new-password"} aria-describedby={isLogin ? undefined : "auth-password-hint"} />
            <button type="button" aria-pressed={showPassword} aria-label="Lihat kata sandi" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Tutup" : "Lihat"}</button>
            {!isLogin && <p id="auth-password-hint">Minimal 12 karakter{authPassword.length > 0 && authPassword.length < 12 ? `, kurang ${12 - authPassword.length} lagi` : ""}.</p>}
          </div>
          {authSuccess && <p className="auth-notice" role="status">{authSuccess}</p>}
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          <button type="submit" className="auth-submit" disabled={authLoading}>{authLoading ? "Memproses…" : isLogin ? "Masuk" : "Buat akun"}</button>
        </form>
      </div>
    );
  }

  function renderNav(user: AuthUser) {
    const waiting = pendingOwners.length;
    return (
      <nav aria-label={user.role === "admin" ? "Menu admin" : user.role === "owner" ? "Menu pemilik" : "Menu akun"}>
        {user.role === "owner" && (
          <NavLink to="/owner" onClick={showOwnerDashboard}>
            <Icon name="home" /> {user.status === "active" ? "Listing saya" : "Status akun"}
            {user.status === "active" && ownerProperties.length > 0 && <span className="dash-menu-count" aria-label={`${ownerProperties.length} listing`}>{ownerProperties.length}</span>}
          </NavLink>
        )}
        {user.role === "admin" && (
          <>
            <NavLink to="/admin" end>
              <Icon name="key" /> Persetujuan owner
              {waiting > 0 && <span className="dash-menu-count" aria-label={`${waiting} menunggu`}>{waiting}</span>}
            </NavLink>
            <NavLink to="/admin/listing">
              <Icon name="home" /> Tinjau listing
              {pendingListings > 0 && <span className="dash-menu-count" aria-label={`${pendingListings} menunggu`}>{pendingListings}</span>}
            </NavLink>
            <NavLink to="/admin/users"><Icon name="users" /> Kelola user</NavLink>
            <NavLink to="/admin/riwayat"><Icon name="book" /> Riwayat akun</NavLink>
          </>
        )}
        <NavLink to="/akun"><Icon name="user" /> Akun saya</NavLink>
      </nav>
    );
  }

  function renderShell({ user, title, className = "", children }: {
    user: AuthUser;
    title: string;
    className?: string;
    children: React.ReactNode;
  }) {
    const brand = (
      <Link className="brand" to={roleHome(user)}>
        <span className="brand-mark" aria-hidden="true">K</span>
        <span>Kostara<span className="brand-period">.</span></span>
        <span className="dash-role">{ROLE_LABELS[user.role]}</span>
      </Link>
    );
    const account = (
      <div className="dash-account">
        <Link to="/" state={{ browse: true }}>Jelajahi kos</Link>
        <Link to="/akun"><span className="dash-avatar" aria-hidden="true">{initials(user.name)}</span><span className="dash-user-name">{user.name}</span></Link>
        <button type="button" onClick={() => void logout()} disabled={authLoading}>{authLoading ? "Keluar..." : "Keluar"}</button>
      </div>
    );
    const waiting = user.role === "admin" ? pendingOwners.length + pendingListings : 0;
    return (
      <div className="dash-shell">
        <a className="skip-link" href="#portal-content">Lewati ke dashboard</a>
        <aside className="dash-sidebar">
          {brand}
          {renderNav(user)}
        </aside>
        <dialog
          className="dash-sidebar dash-drawer"
          ref={menuDialogRef}
          aria-label="Menu"
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (target === event.currentTarget || target.closest("a")) menuDialogRef.current?.close();
          }}
        >
          <div>
            {brand}
            <button type="button" className="dash-menu-button" aria-label="Tutup menu" onClick={() => menuDialogRef.current?.close()}><Icon name="close" size={22} /></button>
            {renderNav(user)}
            {account}
          </div>
        </dialog>
        <header className="dash-headbar">
          <button
            type="button"
            className="dash-menu-button"
            aria-haspopup="dialog"
            aria-label={waiting > 0 ? `Buka menu, ${waiting} menunggu` : "Buka menu"}
            onClick={() => menuDialogRef.current?.showModal()}
          >
            <Icon name="menu" size={22} />
            {waiting > 0 && <span className="dash-menu-count">{waiting}</span>}
          </button>
          <h1 id="dash-title">{title}</h1>
          {account}
        </header>
        <main className={`dash-content ${className}`} id="portal-content" aria-labelledby="dash-title">
          {children}
        </main>
      </div>
    );
  }

  function showOwnerDashboard() {
    setOwnerMode("dashboard");
    setOwnerError("");
    setOwnerNotice("");
  }

  function renderOwnerWorkspace(owner: AuthUser) {
    const isActive = owner.status === "active";
    return renderShell({
      user: owner,
      className: "owner-portal",
      title: !isActive ? "Akun pemilik" : ownerMode === "create" ? "Buat listing" : ownerMode === "edit" ? "Kelola listing" : "Listing saya",
      children: !isActive ? renderOwnerAccountStatus(owner)
        : ownerListState === "loading" ? <p className="dash-panel dash-empty" role="status">Memuat listing...</p>
          : ownerListState === "error" ? (
            <div className="dash-panel dash-empty" role="alert">
              <strong>Listing belum dapat dimuat</strong> Periksa koneksi, lalu coba lagi.
              <button type="button" className="dash-button dash-button-primary" onClick={() => void loadOwnerProperties()}>Coba lagi</button>
            </div>
          ) : ownerMode === "dashboard" ? renderOwnerListings(owner) : renderOwnerEditor(),
    });
  }

  function renderOwnerAccountStatus(owner: AuthUser) {
    return (
      <>
        <section className="dash-hero" aria-labelledby="owner-status-title">
          <div className="dash-hero-copy">
            <h2 id="owner-status-title">Halo, {owner.name}.</h2>
            <p>{owner.status === "pending_owner" ? "Setelah akunmu disetujui, kamu bisa mendaftarkan kos dan kamarnya di sini." : owner.status === "rejected" ? "Perbaiki data akunmu, lalu ajukan lagi." : "Hubungi admin Kostara untuk mengaktifkan akunmu."}</p>
          </div>
          <KosFacade rooms={[]} />
        </section>
        {ownerNotice && <p className="auth-notice" role="status">{ownerNotice}</p>}
        {owner.status === "pending_owner" ? (
          <div className="auth-notice" role="status">Akun pemilik menunggu persetujuan admin. Fitur pengelolaan listing akan tersedia setelah akun disetujui.</div>
        ) : owner.status !== "rejected" ? (
          <div className="auth-error" role="alert">Akun pemilik belum dapat mengelola listing.</div>
        ) : (
          <>
            <div className="auth-error" role="alert">
              Pengajuan akun pemilik ditolak.
              {owner.rejection_reason && <><br />Alasan admin: {owner.rejection_reason}</>}
            </div>
            <form className="dash-panel owner-section owner-form" onSubmit={(event) => void resubmitOwnerAccount(event)}>
              <h2>Perbaiki data akun</h2>
              <label>Nama
                <input
                  value={rejectedOwnerForm.name}
                  onChange={(event) => setRejectedOwnerForm({ ...rejectedOwnerForm, name: event.target.value })}
                  maxLength={120}
                  required
                />
              </label>
              <label>Email
                <input
                  type="email"
                  value={rejectedOwnerForm.email}
                  onChange={(event) => setRejectedOwnerForm({ ...rejectedOwnerForm, email: event.target.value })}
                  maxLength={254}
                  required
                />
              </label>
              {rejectedOwnerForm.email.trim().toLowerCase() !== owner.email && (
                <label><span>Password saat ini <span className="owner-optional">(wajib untuk mengganti email)</span></span>
                  <input
                    type="password"
                    value={rejectedOwnerForm.currentPassword}
                    onChange={(event) => setRejectedOwnerForm({ ...rejectedOwnerForm, currentPassword: event.target.value })}
                    autoComplete="current-password"
                    required
                  />
                </label>
              )}
              {ownerError && <p className="auth-error" role="alert">{ownerError}</p>}
              <button className="dash-button dash-button-primary" type="submit" disabled={ownerLoading || !hasRejectedOwnerProfileChanges}>
                {ownerLoading ? "Mengirim ulang…" : "Kirim ulang pengajuan"}
              </button>
            </form>
          </>
        )}
      </>
    );
  }

  function renderOwnerListings(owner: AuthUser) {
    return (
      <>
        <div className="owner-greeting">
          <div>
            <h2>Halo, {owner.name}.</h2>
            <p>{ownerProperties.length ? "Setiap jendela mewakili satu kamar. Lampunya menyala kalau kamar terisi." : "Daftarkan kosmu, isi kamarnya, lalu kirim untuk ditinjau admin."}</p>
          </div>
          <button type="button" className="dash-button dash-button-primary" onClick={beginOwnerCreate}>Buat listing</button>
        </div>
        {ownerProperties.length ? (
          <ul className="owner-listings">
            {ownerProperties.map((property) => {
              const missing = reviewSteps(property).filter((step) => step.required && !step.done);
              return (
                <li className="owner-listing" key={property.id}>
                  <div className="owner-listing-scene"><KosFacade rooms={roomStatuses(property)} /></div>
                  <div className="owner-listing-info">
                    <span className={`owner-status owner-status-${property.status}`}>{STATUS_LABELS[property.status]}</span>
                    <h3>{property.name}</h3>
                    <p>{property.area}, mulai {formatPrice(property.price_amount, "IDR")} per {PERIOD_LABELS[property.price_period]}</p>
                    <RoomLegend rooms={roomStatuses(property)} />
                    <DecisionReason property={property} />
                    {canSubmit(property) && (
                      <p className="owner-next">{missing.length ? `Belum lengkap: ${missing.map((step) => step.short).join(", ")}.` : property.status === "draft" ? "Sudah lengkap dan siap dikirim untuk ditinjau." : "Setelah diperbaiki, kirim lagi untuk ditinjau."}</p>
                    )}
                  </div>
                  <button type="button" className="dash-button dash-button-outline" aria-label={`Kelola ${property.name}`} onClick={() => beginOwnerEdit(property)}>Kelola</button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="owner-listing owner-listing-empty">
            <div className="owner-listing-scene"><KosFacade rooms={[]} /></div>
            <div className="owner-listing-info"><h3>Belum ada listing</h3><p>Siapkan nama kos, area, dan harga kamar. Sisanya bisa dilengkapi belakangan.</p></div>
          </div>
        )}
      </>
    );
  }

  function renderOwnerEditor() {
    const property = ownerMode === "edit" ? editingOwnerProperty : null;
    const steps = property ? reviewSteps(property) : [];
    const missing = steps.some((step) => step.required && !step.done);
    const unsaved = property !== null && (
      ownerForm.name !== property.name
      || ownerForm.description !== property.description
      || ownerForm.address_text !== (property.address_text ?? "")
      || ownerForm.contact_phone !== localPhone(property.contact_phone)
      || (ownerForm.location?.lat ?? null) !== property.latitude
      || (ownerForm.location?.lng ?? null) !== property.longitude
      || ownerForm.price_period !== property.price_period
      || [...ownerForm.facility_ids].sort().join() !== property.facilities.map((facility) => facility.id).sort().join()
    );
    return (
      <>
        <button type="button" className="dash-button owner-back" onClick={showOwnerDashboard}><Icon name="back" size={16} /> Semua listing</button>
        <section className="dash-hero" aria-labelledby="owner-editor-title">
          <div className="dash-hero-copy">
            {property && <span className={`owner-status owner-status-${property.status}`}>{STATUS_LABELS[property.status]}</span>}
            <h2 id="owner-editor-title">{property ? property.name : "Mulai dari info kos"}</h2>
            {property ? <RoomLegend rooms={roomStatuses(property)} /> : <p>Setelah draft tersimpan, kamu bisa menambahkan kamar dan foto.</p>}
          </div>
          <KosFacade rooms={property ? roomStatuses(property) : []} />
        </section>
        {ownerError && <p className="auth-error" role="alert">{ownerError}</p>}
        {ownerNotice && <p className="auth-notice" role="status">{ownerNotice}</p>}
        {property && <DecisionReason property={property} />}
        <div className={property ? "dash-columns" : ""}>
          <div className="dash-panel">
            {property && (
              <div className="owner-tabs" role="group" aria-label="Bagian listing">
                {OWNER_TABS.map(([tab, label]) => (
                  <button type="button" key={tab} aria-pressed={ownerTab === tab} onClick={() => setOwnerTab(tab)}>{label}</button>
                ))}
              </div>
            )}
            <form className="owner-section owner-form" hidden={property !== null && ownerTab !== "info"} onSubmit={(event) => void saveOwnerProperty(event)}>
              <label className="is-wide">Nama listing
                <input value={ownerForm.name} onChange={(event) => setOwnerForm({ ...ownerForm, name: event.target.value })} maxLength={160} required />
              </label>
              <label className="is-wide">Deskripsi
                <textarea value={ownerForm.description} onChange={(event) => setOwnerForm({ ...ownerForm, description: event.target.value })} maxLength={10000} required rows={4} />
              </label>
              <div className="owner-location is-wide" role="group" aria-labelledby="owner-location-title">
                <span id="owner-location-title">Lokasi kos</span>
                <p>{ownerForm.location ? "Pin sudah terpasang. Ketuk tempat lain atau geser pin kalau kurang tepat." : "Ketuk peta tepat di lokasi kosmu."} Pengunjung yang belum masuk hanya melihat lokasi perkiraan.</p>
                <LocationMap key={property?.id ?? "new"} label="Peta untuk menandai lokasi kos" point={ownerForm.location} onChange={(point) => void placeOwnerPin(point)} />
                <label htmlFor="owner-area">Area</label>
                <input id="owner-area" value={ownerForm.area} readOnly aria-invalid={Boolean(AREA_HELP[areaState])} aria-describedby="owner-area-help" placeholder={areaState === "loading" ? "Mencari nama area..." : "Terisi otomatis dari pin"} />
                <div id="owner-area-help" className="owner-area-help" aria-live="polite">
                  {AREA_HELP[areaState] && <p>{AREA_HELP[areaState]}</p>}
                  {areaState === "error" && ownerForm.location && <button type="button" className="dash-button dash-button-outline" onClick={() => { if (ownerForm.location) void placeOwnerPin(ownerForm.location); }}>Coba lagi</button>}
                </div>
              </div>
              <label className="is-wide"><span>Alamat lengkap <span className="owner-optional">(opsional)</span></span>
                <input value={ownerForm.address_text} onChange={(event) => setOwnerForm({ ...ownerForm, address_text: event.target.value })} maxLength={240} />
              </label>
              <div className="owner-contact is-wide">
                <label htmlFor="contact-phone">Nomor WhatsApp <span className="owner-optional">(wajib sebelum dikirim untuk ditinjau)</span></label>
                <input id="contact-phone" type="tel" inputMode="tel" autoComplete="tel" value={ownerForm.contact_phone} onChange={(event) => setOwnerForm({ ...ownerForm, contact_phone: event.target.value })} placeholder="0812 3456 7890" maxLength={30} pattern="\s*(\+?62|0)[\s\-]*8[\d\s\-]{8,18}" data-error="Tulis nomor seluler Indonesia, misalnya 0812 3456 7890." aria-describedby="contact-hint" />
                <p id="contact-hint">Pencari yang sudah masuk bisa melihat nomor ini dan menghubungimu lewat WhatsApp.</p>
              </div>
              {!property && (
                <>
                  <label>Tipe kamar awal
                    <input value={ownerForm.room_type_name} onChange={(event) => setOwnerForm({ ...ownerForm, room_type_name: event.target.value })} maxLength={100} required />
                  </label>
                  <label>Harga tipe kamar (IDR)
                    <input type="number" inputMode="numeric" min="0" value={ownerForm.room_type_price} onChange={(event) => setOwnerForm({ ...ownerForm, room_type_price: event.target.value })} required />
                  </label>
                </>
              )}
              <div className="owner-field"><span aria-hidden="true">Periode harga</span>
                <Select label="Periode harga" value={ownerForm.price_period} options={[["day", "Per hari"], ["week", "Per minggu"], ["month", "Per bulan"]]} onChange={(price_period) => setOwnerForm({ ...ownerForm, price_period })} />
              </div>
              <fieldset className="owner-facilities is-wide">
                <legend>Fasilitas <span className="owner-optional">(minimal satu sebelum dikirim untuk ditinjau)</span></legend>
                {facilityCatalogState === "loading" ? <p role="status">Memuat fasilitas...</p>
                  : facilityCatalogState === "error" ? (
                    <p role="alert">Daftar fasilitas belum dapat dimuat. <button type="button" className="dash-button" onClick={() => setFacilityCatalogReloadKey((key) => key + 1)}>Coba lagi</button></p>
                  ) : (
                    <div className="facility-options">
                      {facilityCatalog.map((facility) => (
                        <label key={facility.id} className="facility-option">
                          <input
                            type="checkbox"
                            checked={ownerForm.facility_ids.includes(facility.id)}
                            onChange={(event) => setOwnerForm({
                              ...ownerForm,
                              facility_ids: event.target.checked
                                ? [...ownerForm.facility_ids, facility.id]
                                : ownerForm.facility_ids.filter((id) => id !== facility.id),
                            })}
                          />
                          <span className="custom-check" aria-hidden="true" />{facility.name}
                        </label>
                      ))}
                    </div>
                  )}
              </fieldset>
              <button className="dash-button dash-button-primary" type="submit" disabled={ownerLoading}>{ownerLoading ? "Menyimpan…" : property ? "Simpan listing" : "Simpan draft"}</button>
            </form>

            {property && (
              <>
                <div className="owner-section" hidden={ownerTab !== "rooms"}>
                  {property.room_types.map((roomType) => (
                    <section className="owner-type" key={roomType.id} aria-label={`Tipe ${roomType.name}`}>
                      <form className="owner-inline-form" onSubmit={(event) => void saveRoomType(event, roomType.id)}>
                        <label>Tipe kamar<input name="name" defaultValue={roomType.name} maxLength={100} required /></label>
                        <label>Harga per {PERIOD_LABELS[property.price_period]} (IDR)<input name="price_amount" type="number" inputMode="numeric" min="0" defaultValue={roomType.price_amount} required /></label>
                        <button type="submit" className="dash-button dash-button-outline" disabled={ownerLoading}>Simpan tipe</button>
                      </form>
                      {roomType.rooms.length > 0 && (
                        <ul className="owner-rooms">
                          {roomType.rooms.map((room) => (
                            <li key={room.id}>
                              <span className={`room-swatch is-${room.availability_status}`} aria-hidden="true" />
                              <strong>{room.label}</strong>
                              <Select label={`Status ${room.label}`} className="is-end" value={room.availability_status} options={Object.entries(ROOM_LABELS)} onChange={(status) => void changeRoomStatus(room.id, status)} />
                            </li>
                          ))}
                        </ul>
                      )}
                      <form className="owner-inline-form" onSubmit={(event) => void createRoom(event, roomType.id)}>
                        <label>Nomor atau nama kamar baru<input name="label" maxLength={100} placeholder="Contoh: A-01" required /></label>
                        <button type="submit" className="dash-button dash-button-primary" disabled={ownerLoading}>Tambah kamar</button>
                      </form>
                    </section>
                  ))}
                  <section className="owner-type" aria-labelledby="owner-new-type">
                    <h3 id="owner-new-type">Punya tipe kamar lain?</h3>
                    <form className="owner-inline-form" onSubmit={(event) => void createRoomType(event)}>
                      <label>Tipe kamar baru<input value={newRoomTypeName} onChange={(event) => setNewRoomTypeName(event.target.value)} maxLength={100} required /></label>
                      <label>Harga (IDR)<input type="number" inputMode="numeric" min="0" value={newRoomTypePrice} onChange={(event) => setNewRoomTypePrice(event.target.value)} required /></label>
                      <button type="submit" className="dash-button dash-button-outline" disabled={ownerLoading}>Tambah tipe</button>
                    </form>
                  </section>
                </div>

                <div className="owner-section" hidden={ownerTab !== "photos"}>
                  <p className="owner-privacy-note">{property.photos.length} dari 10 foto. Foto disimpan privat dan baru tampil setelah listing disetujui.</p>
                  {property.photos.length > 0 && (
                    <ul className="owner-photos">
                      {property.photos.map((photo) => (
                        <li key={photo.id}>
                          <span>{photo.alt_text || "Foto listing"}{!photo.available_in_storage && <small>Foto lama, perlu diunggah ulang</small>}</span>
                          <button type="button" className="dash-button dash-button-reject" onClick={() => void deleteOwnerPhoto(photo.id)} disabled={ownerLoading}>Hapus</button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {property.photos.length < 10 && (
                    <form className="owner-form" onSubmit={(event) => void uploadOwnerPhoto(event)}>
                      <div className="owner-field is-wide">
                        <label htmlFor="owner-photo-file">Unggah foto (JPEG, PNG, atau WebP, maks. 10 MB)</label>
                        {/* The invisible input covers the box, so clicking and dropping a file both keep working. */}
                        <div className="file-picker">
                          <span className="dash-button dash-button-outline" aria-hidden="true">Pilih foto</span>
                          <span id="owner-photo-name">{photoFile?.name ?? "Belum ada foto dipilih"}</span>
                          <input id="owner-photo-file" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="owner-photo-name" onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)} />
                        </div>
                      </div>
                      <label className="is-wide"><span>Teks alternatif <span className="owner-optional">(opsional, menjelaskan isi foto)</span></span>
                        <input value={photoAlt} onChange={(event) => setPhotoAlt(event.target.value)} maxLength={240} />
                      </label>
                      <button type="submit" className="dash-button dash-button-primary" disabled={ownerLoading || !photoFile}>Simpan foto</button>
                    </form>
                  )}
                </div>
              </>
            )}
          </div>

          {property && (
            <aside className="dash-guide" aria-labelledby="owner-guide-title">
              <h2 id="owner-guide-title">{canSubmit(property) ? "Sebelum dikirim" : STATUS_LABELS[property.status]}</h2>
              {canSubmit(property) ? (
                <>
                  <ul className="owner-steps">
                    {steps.map((step) => (
                      <li key={step.label}>
                        <button type="button" className={step.done ? "is-done" : ""} onClick={() => setOwnerTab(step.tab)}>
                          <span className="owner-step-mark" aria-hidden="true">{step.done && <Icon name="check" size={14} />}</span>
                          <span>{step.label}<small>{step.done ? "Sudah ada" : step.required ? "Belum ada" : "Disarankan"}</small></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {unsaved && <p className="owner-next">Ada perubahan info kos yang belum disimpan.</p>}
                  <button type="button" className="dash-button dash-button-primary" onClick={() => void submitOwnerReview()} disabled={ownerLoading || missing || unsaved}>Kirim untuk ditinjau</button>
                </>
              ) : <p>{STATUS_HELP[property.status]}</p>}
              {property.status !== "archived" && (
                <button type="button" className="dash-button dash-button-reject" onClick={() => { setOwnerError(""); archiveDialogRef.current?.showModal(); }} disabled={ownerLoading}>Arsipkan listing</button>
              )}
              <DecisionHistory events={property.moderation_history} />
            </aside>
          )}
        </div>
        {property && (
          <dialog className="auth-dialog" ref={archiveDialogRef} aria-labelledby="archive-title">
            <div className="auth-content">
              <h2 id="archive-title">Arsipkan {property.name}?</h2>
              <p className="dash-hint">Listing tidak lagi tampil di pencarian dan tidak bisa dikirim untuk ditinjau lagi.</p>
              <div className="pending-owner-actions">
                <button type="button" className="dash-button" onClick={() => archiveDialogRef.current?.close()}>Batal</button>
                <button type="button" className="dash-button dash-button-danger" onClick={() => { archiveDialogRef.current?.close(); void archiveOwnerProperty(); }}>Ya, arsipkan</button>
              </div>
            </div>
          </dialog>
        )}
      </>
    );
  }

  function renderAdminDashboard(admin: AuthUser) {
    const waiting = pendingOwners.length;
    return renderShell({
      user: admin,
      title: isAdminHistoryRoute ? "Riwayat akun" : isAdminUsersRoute ? "Kelola user" : isAdminListingRoute ? "Tinjau listing" : "Persetujuan owner",
      children: isAdminHistoryRoute ? <AdminHistory /> : isAdminUsersRoute ? (
        <AdminUsers adminId={admin.id} request={ownerRequest} onChanged={() => setAdminReloadKey((key) => key + 1)} />
      ) : isAdminListingRoute ? (
        <AdminListings request={ownerRequest} onDecided={() => setAdminReloadKey((key) => key + 1)} />
      ) : (
        <>
          <section className="dash-hero" aria-labelledby="dash-hero-title">
            <div className="dash-hero-copy">
              <h2 id="dash-hero-title">
                {adminListState === "error" ? "Antrean belum terbaca"
                  : adminListState !== "ready" ? "Memeriksa antrean"
                    : waiting === 0 ? "Semua pengajuan sudah ditinjau"
                      : `${waiting} pemilik menunggu keputusanmu`}
              </h2>
              {adminListState === "ready" && (
                <p>
                  {waiting === 0 ? "Jendela akan menyala lagi saat ada pemilik baru yang mendaftar."
                    : waiting <= ROOM_ORDER.length ? "Satu jendela menyala untuk setiap pemilik yang menunggu akses mengelola listing."
                      : "Mereka baru bisa mengelola listing setelah akunnya disetujui."}
                </p>
              )}
            </div>
            <KosFacade rooms={ROOM_ORDER.map((_, room) => ROOM_ORDER.indexOf(room) < (adminListState === "ready" ? waiting : 0) ? "occupied" : "available")} />
          </section>
          {adminNotice && <p className="auth-notice" role="status">{adminNotice}</p>}
          {adminError && !rejectingOwner && <p className="auth-error" role="alert">{adminError}</p>}
          <div className="dash-columns">
            <section className="dash-panel" aria-labelledby="dash-queue-title">
              <div className="dash-queue-heading">
                <h2 id="dash-queue-title">Antrean pengajuan</h2>
                <button type="button" className="dash-button" disabled={adminListState === "loading" || adminActionId !== null} onClick={() => { setAdminNotice(""); setAdminReloadKey((key) => key + 1); }}>
                  <Icon name="refresh" size={16} /> Muat ulang
                </button>
              </div>
              {adminListState === "loading" || adminListState === "idle" ? (
                <p className="dash-empty" role="status">Memuat antrean owner...</p>
              ) : adminListState === "error" ? (
                <p className="dash-empty">Periksa koneksi, lalu tekan Muat ulang.</p>
              ) : waiting === 0 ? (
                <p className="dash-empty" role="status"><strong>Tidak ada owner yang menunggu persetujuan.</strong> Pengajuan baru dan pengajuan ulang akan muncul di sini.</p>
              ) : (
                <ul className="pending-owner-list">
                  {pendingOwners.map((owner) => (
                    <li key={owner.id}>
                      <span className="owner-door" aria-hidden="true">{initials(owner.name)}</span>
                      <span className="owner-identity"><strong>{owner.name}</strong><small>{owner.email}</small></span>
                      <div className="pending-owner-actions">
                        <button type="button" className="dash-button dash-button-reject" disabled={adminActionId !== null} onClick={() => openRejectDialog(owner)}>
                          Tolak
                        </button>
                        <button type="button" className="dash-button dash-button-primary" disabled={adminActionId !== null} onClick={() => void approvePendingOwner(owner)}>
                          {adminActionId === owner.id ? "Menyetujui..." : "Setujui"}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <aside className="dash-guide" aria-labelledby="dash-guide-title">
              <h2 id="dash-guide-title">Setelah kamu memutuskan</h2>
              <dl>
                <div>
                  <dt><Icon name="check" /> Disetujui</dt>
                  <dd>Akun langsung aktif. Pemilik dapat membuat listing dan mengirimnya untuk ditinjau.</dd>
                </div>
                <div>
                  <dt className="is-reject"><Icon name="close" /> Ditolak</dt>
                  <dd>Pemilik melihat alasanmu, memperbaiki nama atau email, lalu dapat mengajukan lagi.</dd>
                </div>
              </dl>
            </aside>
          </div>
        <dialog className="auth-dialog" ref={rejectDialogRef} aria-labelledby="reject-title" onClose={() => setRejectingOwner(null)}>
          {rejectingOwner && (
            <form className="auth-content" onSubmit={(event) => { event.preventDefault(); void rejectPendingOwner(rejectingOwner); }}>
              <h2 id="reject-title">Tolak pengajuan ini?</h2>
              <div className="reject-owner">
                <span className="owner-door" aria-hidden="true">{initials(rejectingOwner.name)}</span>
                <span className="owner-identity"><strong>{rejectingOwner.name}</strong><small>{rejectingOwner.email}</small></span>
              </div>
              <label className="pending-owner-reason">Alasan penolakan (opsional)
                <textarea autoFocus value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} maxLength={500} rows={4} />
              </label>
              <p className="dash-hint">Alasan akan terlihat oleh pemilik akun.</p>
              {adminError && <p className="auth-error" role="alert">{adminError}</p>}
              <div className="pending-owner-actions">
                <button type="button" className="dash-button" onClick={() => rejectDialogRef.current?.close()}>Batal</button>
                <button type="submit" className="dash-button dash-button-danger" disabled={adminActionId !== null}>{adminActionId !== null ? "Menolak..." : "Tolak akun"}</button>
              </div>
            </form>
          )}
        </dialog>
        </>
      ),
    });
  }

  return (
    <div className="discovery-app">
      {isDiscoveryRoute && !authUser?.must_change_password ? (
      <>
      {/* Focus directly: a hash navigation would drop the browse state and redirect owners to their dashboard. */}
      <a className="skip-link" href="#listing-results" onClick={(event) => {
        event.preventDefault();
        document.getElementById("listing-results")?.focus();
      }}>Langsung ke hasil pencarian</a>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" state={location.state}>
            <span className="brand-mark" aria-hidden="true">K</span>
            <span>Kostara<span className="brand-period">.</span></span>
          </Link>
          <div className="header-actions">
            {authUser ? <AccountMenu user={authUser} leaving={authLoading} error={authError} onLogout={() => void logout()} /> : (
              <button type="button" className="dash-button dash-button-primary auth-link" onClick={() => openAuth("login")}>Masuk</button>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-backdrop" role="img" aria-label="Interior hunian terang dengan tanaman dan furnitur hangat" />
          <div className="hero-shade" />
          <div className="hero-content">
            <p className="hero-kicker"><Icon name="spark" size={15} /> Tempat baru, cerita baru</p>
            <h1 id="hero-title">Cari ruang<br /><em>untuk tumbuh.</em></h1>
            <p className="hero-description">Temukan kos yang cocok dengan ritmemu. Bandingkan area, harga, dan fasilitas dalam satu pencarian.</p>
            <div className="hero-note"><span className="note-mark">K</span><span>Informasi lebih jelas.<br /><strong>Pilihan terasa lebih dekat.</strong></span></div>
          </div>
        </section>

        <section className="search-section" aria-label="Cari dan filter kos">
          <form className="search-panel" onSubmit={applySearch}>
            <div className="search-panel-heading">
              <span className="search-step">01 / 03</span>
              <strong>Mulai dari yang kamu cari</strong>
            </div>
            <div className="search-fields">
              <label className="search-field search-field-keyword">
                <span><Icon name="search" size={16} /> Kata kunci</span>
                <input value={formQuery} onChange={(event) => setFormQuery(event.target.value)} placeholder="Nama kos atau fasilitas" maxLength={100} />
              </label>
              <div className="search-field search-field-area" role="group" aria-label="Area pencarian">
                <label htmlFor={near ? undefined : "search-area"}><span><Icon name="pin" size={16} /> Area</span></label>
                <div className="area-inputs">
                  {near ? (
                    <>
                      <span className="area-near">{searchRadius} km dari {nearPlace || "pin"}</span>
                      <button type="button" className="area-clear" aria-label="Hapus titik" onClick={clearNear}><Icon name="close" size={16} /></button>
                    </>
                  ) : (
                    <AreaInput
                      id="search-area"
                      value={formArea}
                      autoFocus={areaCleared.current}
                      onChange={setFormArea}
                      onPick={(place) => { searchNear(place, place.name); setNearOpen(true); }}
                    />
                  )}
                  <button type="button" className="area-map" aria-expanded={nearOpen} aria-controls="area-map" onClick={() => setNearOpen(!nearOpen)}>{nearOpen ? "Tutup peta" : "Buka peta"}</button>
                </div>
              </div>
              <div className="search-field search-field-price">
                <label htmlFor="min-price"><span>Harga mulai</span></label>
                <div className="price-inputs">
                  <input id="min-price" inputMode="numeric" type="number" min="0" value={formMinPrice} onChange={(event) => setFormMinPrice(event.target.value)} placeholder="Min" />
                  <span aria-hidden="true">—</span>
                  <input aria-label="Harga maksimal" inputMode="numeric" type="number" min="0" value={formMaxPrice} onChange={(event) => setFormMaxPrice(event.target.value)} placeholder="Maks" />
                  <Select label="Periode harga" className="is-end" value={formPeriod} options={[["day", "/ hari"], ["week", "/ minggu"], ["month", "/ bulan"]]} onChange={setFormPeriod} />
                </div>
              </div>
              <button className="search-submit" type="submit"><Icon name="search" size={18} /><span>Cari kos</span></button>
            </div>
            {nearOpen && (
              <div className="near-search" id="area-map">
                <LocationMap label="Peta untuk memilih titik pencarian" point={near} radiusKm={Number(searchRadius)} onChange={(point) => searchNear(point)} />
                <div className="near-options">
                  {near ? (
                    <>
                      <span aria-hidden="true">Jarak dari pin</span>
                      <Select label="Jarak dari pin" value={searchRadius} options={SEARCH_RADII.map((radius) => [radius, `${radius} km`] as const)} onChange={(radius) => updateParams((params) => params.set("radius_km", radius))} />
                      <p>Jarak dihitung garis lurus dari lokasi perkiraan kos. Kos yang belum punya titik di peta tidak ikut muncul.</p>
                    </>
                  ) : <p>Ketuk kampus, kantor, atau tempat lain yang sering kamu datangi. Kos terdekat akan muncul lebih dulu.</p>}
                </div>
              </div>
            )}
            <details className="facility-filter">
              <summary><span>Fasilitas pilihan</span><span className="facility-count">{selectedFacilityIds.length ? `${selectedFacilityIds.length} dipilih` : "Tambah filter"}</span></summary>
              <div className="facility-options">
                {facilities.length ? facilities.map((facility) => (
                  <label key={facility.id} className="facility-option">
                    <input type="checkbox" checked={selectedFacilityIds.includes(facility.id)} onChange={() => toggleFacility(facility.id)} />
                    <span className="custom-check" aria-hidden="true" />{facility.name}
                  </label>
                )) : <span className="facility-empty">Fasilitas akan tersedia saat listing dipublikasikan.</span>}
              </div>
            </details>
          </form>
        </section>

        <section className="results-section" id="listing-results" tabIndex={-1} aria-labelledby="results-title">
          <div className="results-topline">
            <h2 id="results-title">Pilihan kos{results && <span>{results.pagination.total} tempat</span>}</h2>
            <div className="sort-select"><span aria-hidden="true">Urutkan</span>
              <Select label="Urutkan hasil" className="is-end" value={selectedSort} options={[...(near ? [["distance", "Terdekat"] as const] : []), ["newest", "Terbaru"], ["price_asc", "Harga terendah"], ["price_desc", "Harga tertinggi"]]} onChange={(sort) => updateParams((params) => {
                params.set("sort", sort);
                if (sort.startsWith("price") && !params.has("price_period")) params.set("price_period", formPeriod);
              })} />
            </div>
          </div>

          {apiState === "error" && (
            <div className="state-panel" role="alert">
              <div><h3>Pencarian belum tersambung</h3><p>Daftar kos tidak dapat dimuat sekarang. Coba lagi sebentar lagi.</p></div>
              <button type="button" className="dash-button dash-button-primary" onClick={retrySearch}>Coba lagi</button>
            </div>
          )}

          {apiState === "loading" && <div className="property-grid" aria-label="Memuat hasil pencarian">{[1, 2, 3].map((item) => <div className="property-skeleton" key={item}><span /><div><i /><i /><i /></div></div>)}</div>}

          {apiState === "ready" && results?.data.length === 0 && (
            <div className="state-panel">
              <div><h3>Belum ketemu kos yang cocok</h3><p>{near ? "Coba perbesar jarak dari pin, atau longgarkan filter lain. Kos yang belum punya titik di peta tidak ikut muncul." : "Coba longgarkan area, harga, atau fasilitas pilihanmu."}</p></div>
              <button type="button" className="dash-button dash-button-primary" onClick={resetSearch}>Reset pencarian</button>
            </div>
          )}

          {apiState === "ready" && results && results.data.length > 0 && (
            <>
              <div className="property-grid">
                {results.data.map((property) => (
                  <article className="property-card" key={property.id}>
                    <span className="property-image-wrap">
                      {property.photo_url
                        ? <img src={property.photo_url} alt={property.photo_alt ?? `Foto ${property.name}`} loading="lazy" />
                        : <PhotoFallback availableRooms={property.available_rooms} />}
                      {property.is_demo && <span className="demo-badge">Contoh data</span>}
                    </span>
                    <span className="property-copy">
                      <span className="property-area"><Icon name="pin" size={16} />{property.area}{property.distance_km != null && <span className="property-distance">{formatDistance(property.distance_km)}</span>}</span>
                      <h3 className="property-name"><button className="property-open" type="button" onClick={() => void openDetails(property)}>{property.name}</button></h3>
                      <span className="property-price">{formatPriceRange(property)}<small> per&nbsp;{PERIOD_LABELS[property.price_period]}</small></span>
                      <span className="property-description">{property.description}</span>
                      <span className="property-facilities">{property.facilities.slice(0, 3).map((facility) => <span className="facility-tag" key={facility.id}>{facility.name}</span>)}</span>
                      <span className="property-bottom">
                        <strong className={property.available_rooms ? "" : "is-full"}>{property.available_rooms ? `${property.available_rooms} kamar kosong` : "Tidak ada kamar kosong"}</strong>
                        <span>Diperbarui {formatUpdatedAt(property.updated_at)}</span>
                      </span>
                    </span>
                  </article>
                ))}
              </div>
              {results.pagination.pages > 1 && <nav className="pagination" aria-label="Halaman hasil">
                <button type="button" className="dash-button dash-button-outline" disabled={currentPage <= 1} onClick={() => updateParams((params) => params.set("page", String(currentPage - 1)), false)}>Sebelumnya</button>
                <span>Halaman <strong>{results.pagination.page}</strong> dari {results.pagination.pages}</span>
                <button type="button" className="dash-button dash-button-outline" disabled={currentPage >= results.pagination.pages} onClick={() => updateParams((params) => params.set("page", String(currentPage + 1)), false)}>Berikutnya</button>
              </nav>}
            </>
          )}
        </section>

        <section className="how-section" id="cara-kerja" aria-labelledby="how-title">
          <h2 id="how-title">Dari mencari sampai memilih</h2>
          <ol>
            <li><h3>Saring</h3><p>Isi area, rentang harga, dan fasilitas yang kamu butuhkan.</p></li>
            <li><h3>Bandingkan</h3><p>Buka listing untuk melihat foto, tipe kamar, dan jumlah kamar yang masih kosong.</p></li>
            <li><h3>Pastikan</h3><p>Listing tampil setelah disetujui admin, tetapi ketersediaan bisa berubah. Konfirmasikan ke pemilik sebelum memutuskan.</p></li>
          </ol>
        </section>

        <section className="owner-band" id="untuk-pemilik" aria-labelledby="owner-band-title">
          <div>
            <h2 id="owner-band-title">Punya kos? Pantau kamarnya dari satu tempat</h2>
            <p>Catat kamar yang terisi dan kosong, unggah foto, lalu kirim listing untuk ditinjau admin.</p>
            {authUser?.role !== "seeker" && <button type="button" className="dash-button owner-cta" onClick={() => {
              if (authUser?.role === "owner") navigate("/owner");
              else if (authUser?.role === "admin") navigate("/admin");
              else openAuth("register", "owner");
            }}>Saya pemilik kos</button>}
          </div>
          <KosFacade rooms={OWNER_BAND_ROOMS} />
        </section>
      </main>

      <footer className="site-footer"><Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">K</span><span>Kostara<span className="brand-period">.</span></span></Link><span>Cari kos dan kelola kamarnya.</span><span>© Kostara</span></footer>
      </>
      ) : isAccountRoute && workspaceUser ? renderShell({
        user: workspaceUser,
        title: "Akun saya",
        children: <AccountPage key={workspaceUser.id} user={workspaceUser} request={ownerRequest} onUserChange={setAuthUser} />,
      }) : isAdminRoute && workspaceUser?.role === "admin" ? renderAdminDashboard(workspaceUser)
        : isOwnerRoute && workspaceUser?.role === "owner" ? renderOwnerWorkspace(workspaceUser) : (
        <>
          <a className="skip-link" href="#portal-content">Lewati ke dashboard</a>
          <header className="portal-header">
            <Link className="brand" to="/">
              <span className="brand-mark" aria-hidden="true">K</span>
              <span>Kostara<span className="brand-period">.</span></span>
            </Link>
            <nav aria-label="Navigasi dashboard">
              {!authUser?.must_change_password && <Link to="/" state={{ browse: true }}>Jelajahi kos</Link>}
              {authUser && <button type="button" onClick={() => void logout()} disabled={authLoading}>{authLoading ? "Keluar..." : "Keluar"}</button>}
            </nav>
          </header>
          <main className="portal-page" id="portal-content">
            {authRestoreState === "loading" ? (
              <p className="portal-state" role="status">Memeriksa sesi...</p>
            ) : !authUser ? (
              <section className="auth-gate" aria-labelledby="auth-title">
                <div>
                  {authRestoreState === "error" && <p className="auth-error" role="alert">Sesi belum dapat diperiksa. Coba masuk kembali.</p>}
                  {renderAuthForm("h1")}
                </div>
                <div className="auth-scene"><KosStreet /></div>
              </section>
            ) : authUser.must_change_password ? (
              <section className="auth-gate" aria-labelledby="new-password-title">
                <div className="auth-content">
                  <h1 id="new-password-title">Buat password baru</h1>
                  <p className="dash-hint">Halo, {authUser.name}. Kamu masuk dengan password sementara dari admin. Ganti sekarang supaya hanya kamu yang tahu password akun ini.</p>
                  <PasswordForm request={ownerRequest} currentLabel="Password sementara" onChanged={() => {
                    setAuthUser({ ...authUser, must_change_password: false });
                    if (authUser.role === "owner" && authUser.status === "active") void loadOwnerProperties();
                  }} />
                </div>
                <div className="auth-scene"><KosStreet /></div>
              </section>
            ) : <p className="portal-state" role="status">Mengarahkan ke ruang kerja akun...</p>}
          </main>
          <footer className="site-footer"><Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">K</span><span>Kostara<span className="brand-period">.</span></span></Link><span>Cari kos dan kelola kamarnya.</span><span>© Kostara</span></footer>
        </>
      )}

      <dialog
        className="auth-dialog auth-dialog-wide"
        ref={authDialogRef}
        onCancel={() => authDialogRef.current?.close()}
        aria-labelledby="auth-title"
      >
        <button type="button" className="dialog-close auth-close" aria-label="Tutup akun" onClick={() => authDialogRef.current?.close()}><Icon name="close" /></button>
        {isDiscoveryRoute && !authUser && (
          <div className="auth-gate">
            {renderAuthForm("h2")}
            <div className="auth-scene"><KosStreet /></div>
          </div>
        )}
      </dialog>

      <dialog
        className="property-dialog"
        ref={dialogRef}
        onCancel={() => dialogRef.current?.close()}
        onKeyDown={(event) => {
          if (event.key === "Escape") dialogRef.current?.close();
        }}
        onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}
        aria-labelledby="detail-title"
      >
        {detailState === "loading" && <div className="dialog-state" role="status">Memuat detail kos…</div>}
        {detailState === "error" && <div className="dialog-state" role="alert"><h2>Detail belum tersedia</h2><p>Coba buka kembali listing ini.</p><button className="dash-button dash-button-outline" type="button" onClick={() => dialogRef.current?.close()}>Tutup</button></div>}
        {selectedProperty && <>
          <div className="dialog-photo">
            {selectedProperty.photos[0]
              ? <img src={selectedProperty.photos[0].url} alt={selectedProperty.photos[0].alt} />
              : <PhotoFallback availableRooms={selectedProperty.available_rooms} />}
            {selectedProperty.is_demo && <span className="demo-badge">Contoh data</span>}
            <button type="button" className="dialog-close" aria-label="Tutup detail" onClick={() => dialogRef.current?.close()}><Icon name="close" /></button>
          </div>
          <div className="dialog-content">
            <p className="property-area"><Icon name="pin" size={16} /> {selectedProperty.area}</p>
            <h2 id="detail-title">{selectedProperty.name}</h2>
            {selectedProperty.address_text && <p className="dialog-address"><strong>Alamat lengkap</strong>{selectedProperty.address_text}</p>}
            <p className="dialog-description">{selectedProperty.description}</p>
            <p className="dialog-price">{formatPriceRange(selectedProperty)} <small>per&nbsp;{PERIOD_LABELS[selectedProperty.price_period]}</small></p>
            <div className="dialog-facilities">{selectedProperty.facilities.map((facility) => <span className="facility-tag" key={facility.id}>{facility.name}</span>)}</div>
            <div className="dialog-location">
              <h3>Lokasi</h3>
              {selectedProperty.location ? <>
              <LocationMap
                key={`${selectedProperty.id}-${selectedProperty.location.is_exact}`}
                label={`Peta lokasi ${selectedProperty.name}`}
                point={selectedProperty.location}
                showPin={selectedProperty.location.is_exact}
                radiusKm={selectedProperty.location.is_exact ? undefined : 0.4}
              />
              {!selectedProperty.location.is_exact && <p>Kos ini ada di sekitar lingkaran. {authUser ? "Titik persisnya terlihat setelah akunmu aktif." : "Masuk untuk melihat titik persisnya."}</p>}
              </> : <p>Pemilik belum memasang titik kos ini di peta.</p>}
            </div>
            <div className="room-list"><h3>Tipe dan ketersediaan kamar</h3>{selectedProperty.rooms.length ? selectedProperty.rooms.map((room) => <p key={room.name}><span>{room.name}<small>{formatPrice(room.price_amount, selectedProperty.currency)} per {PERIOD_LABELS[selectedProperty.price_period]}</small></span><strong>{room.quantity_available} dari {room.quantity_total} tersedia</strong></p>) : <p>Informasi kamar belum tersedia.</p>}</div>
            <p className="availability-note">
              {selectedProperty.last_availability_update_at && <>Ketersediaan diperbarui {formatUpdatedAt(selectedProperty.last_availability_update_at)}. </>}
              Ketersediaan dapat berubah. Konfirmasikan langsung dengan pemilik.
            </p>
          </div>
          <div className="dialog-contact">
            {selectedProperty.contact_phone ? (
              <>
                <a className="dash-button dash-button-primary" href={whatsappLink(selectedProperty)} target="_blank" rel="noopener noreferrer">Tanya lewat WhatsApp</a>
                <p><strong>{localPhone(selectedProperty.contact_phone)}</strong> Percakapan berlangsung di WhatsApp, di luar Kostara.</p>
              </>
            ) : !selectedProperty.has_contact ? <p>Belum ada nomor kontak untuk kos ini.</p>
              : authUser ? <p>Nomor WhatsApp terlihat setelah akunmu aktif.</p> : (
                <>
                  <button type="button" className="dash-button dash-button-primary" onClick={signInToContact}>Masuk untuk menghubungi</button>
                  <p>Nomor WhatsApp hanya terlihat oleh pengguna yang sudah masuk.</p>
                </>
              )}
          </div>
        </>}
      </dialog>
    </div>
  );
}