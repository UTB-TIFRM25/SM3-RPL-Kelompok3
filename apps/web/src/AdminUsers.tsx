import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import Select from "./Select";
import initials from "./initials";

export type Role = "seeker" | "owner" | "admin";
type Status = "active" | "pending_owner" | "rejected" | "disabled" | "locked";

interface ManagedAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  status: Status;
  must_change_password: boolean;
  live_listings: number;
}

interface AccountPageData {
  data: ManagedAccount[];
  role_counts: Record<Role, number>;
  pagination: { page: number; pages: number; total: number };
}

interface NewPassword {
  user: ManagedAccount;
  temporary_password: string;
}

type Confirm = { kind: "reset" | "status" | "delete"; account: ManagedAccount };

type View =
  | { kind: "create" }
  | { kind: "edit"; account: ManagedAccount }
  | Confirm
  | { kind: "password"; account: ManagedAccount; password: string };

const ROLES: readonly (readonly [Role, string])[] = [["seeker", "Pencari"], ["owner", "Pemilik"], ["admin", "Admin"]];
export const ROLE_NAMES = Object.fromEntries(ROLES) as Record<Role, string>;

const ROLE_ACCESS: Record<Role, string> = {
  seeker: "Bisa mencari kos dan melihat kontak pemilik.",
  owner: "Bisa memasang listing dan mengelola kamar, tanpa menunggu persetujuan.",
  admin: "Bisa menyetujui pemilik, meninjau listing, dan mengelola semua akun.",
};

const STATUS_OPTIONS = [
  ["", "Semua status"],
  ["active", "Aktif"],
  ["pending_owner", "Menunggu persetujuan"],
  ["rejected", "Ditolak"],
  ["disabled", "Nonaktif"],
] as const;

const STATUS_BADGES: Partial<Record<Status, readonly [string, string]>> = {
  pending_owner: ["Menunggu persetujuan", "pending_review"],
  rejected: ["Ditolak", "rejected"],
  disabled: ["Nonaktif", "disabled"],
  locked: ["Terkunci", "disabled"],
};

const ERRORS: Record<string, string> = {
  "Email already registered": "Email ini sudah dipakai akun lain.",
  "Account not found": "Akun ini sudah tidak ada. Tutup, lalu muat ulang halaman.",
  "Account status cannot be changed this way": "Status akun ini sudah berubah. Tutup, lalu muat ulang halaman.",
  "Insufficient permissions": "Aksesmu sebagai admin sudah dicabut. Muat ulang halaman.",
};

function isConfirm(view: View): view is Confirm {
  return view.kind === "reset" || view.kind === "status" || view.kind === "delete";
}

function KeyOnHook() {
  return (
    <svg viewBox="0 0 44 84" aria-hidden="true">
      <path className="key-hook" d="M22 2v9a6 6 0 0 0 6 6" />
      <circle className="key-metal" cx="22" cy="29" r="11" />
      <path className="key-metal" d="M22 40v36M22 62h10M22 72h7" />
    </svg>
  );
}

export default function AdminUsers({ adminId, request, onChanged }: {
  adminId: number;
  request: <T>(url: string, method?: string, body?: unknown) => Promise<T>;
  onChanged: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const role = ROLES.find(([value]) => value === params.get("role"))?.[0];
  const status = STATUS_OPTIONS.find(([value]) => value === params.get("status"))?.[0] ?? "";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [search, setSearch] = useState(q);
  const [list, setList] = useState<AccountPageData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [view, setView] = useState<View | null>(null);
  const [form, setForm] = useState({ name: "", email: "", role: "seeker" as Role });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const query = new URLSearchParams({
    ...(q && { q }), ...(role && { role }), ...(status && { status }), page: String(page),
  }).toString();

  useEffect(() => setSearch(q), [q]);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/admin/accounts?${query}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account request failed");
        setList(await response.json() as AccountPageData);
      })
      .catch((failure: unknown) => {
        if (!(failure instanceof DOMException && failure.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [query, reloadKey]);

  function linkTo(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return `?${next}`;
  }

  function open(next: View) {
    setError("");
    if (next.kind === "create") setForm({ name: "", email: "", role: "seeker" });
    if (next.kind === "edit") setForm({ name: next.account.name, email: next.account.email, role: next.account.role });
    setView(next);
    if (!dialogRef.current?.open) {
      setNotice("");
      dialogRef.current?.showModal();
    }
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setError("");
    try {
      await action();
      setReloadKey((key) => key + 1);
      onChanged();
    } catch (failure) {
      setError(ERRORS[failure instanceof Error ? failure.message : ""] ?? "Perubahan belum tersimpan. Periksa koneksi, lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!view) return;
    void run(async () => {
      if (view.kind === "create" || view.kind === "reset") {
        const made = view.kind === "create"
          ? await request<NewPassword>("/api/admin/accounts", "POST", form)
          : await request<NewPassword>(`/api/admin/accounts/${view.account.id}/reset-password`, "POST");
        setCopied(false);
        open({ kind: "password", account: made.user, password: made.temporary_password });
      } else if (view.kind === "delete") {
        await request(`/api/admin/accounts/${view.account.id}`, "DELETE");
        dialogRef.current?.close();
        setNotice(`Akun ${view.account.name} dihapus.`);
      } else if (view.kind === "edit" || view.kind === "status") {
        const { account } = view;
        const isOn = account.status === "active";
        const saved = await request<ManagedAccount>(`/api/admin/accounts/${account.id}`, "PATCH",
          view.kind === "edit" ? form : { status: isOn ? "disabled" : "active" });
        dialogRef.current?.close();
        setNotice(view.kind === "edit" ? `Perubahan akun ${saved.name} tersimpan.`
          : `Akun ${saved.name} ${isOn ? "dinonaktifkan" : "aktif lagi"}.`);
      }
    });
  }

  function hiddenListings(count: number) {
    return `${count} listing yang tayang akan hilang dari pencarian.`;
  }

  function renderPerson(account: ManagedAccount) {
    return (
      <div className="reject-owner">
        <span className="owner-door" aria-hidden="true">{initials(account.name)}</span>
        <span className="owner-identity"><strong>{account.name}</strong><small>{account.email}</small></span>
      </div>
    );
  }

  function renderActions(label: string, savingLabel: string, danger = false, disabled = false) {
    return (
      <>
        {error && <p className="auth-error is-wide" role="alert">{error}</p>}
        <div className="pending-owner-actions is-wide">
          <button type="button" className="dash-button" onClick={() => view && isConfirm(view) ? open({ kind: "edit", account: view.account }) : dialogRef.current?.close()}>
            {view && isConfirm(view) ? "Kembali" : "Batal"}
          </button>
          <button type="submit" className={`dash-button ${danger ? "dash-button-danger" : "dash-button-primary"}`} disabled={saving || disabled}>{saving ? savingLabel : label}</button>
        </div>
      </>
    );
  }

  function renderFields(account?: ManagedAccount) {
    return (
      <>
        <label className="is-wide">Nama
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} required autoComplete="off" />
        </label>
        <label className="is-wide">Email
          <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength={254} required autoComplete="off" />
        </label>
        <fieldset className="auth-roles account-roles is-wide">
          <legend>Peran</legend>
          {ROLES.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="account-role" value={value} checked={form.role === value} onChange={() => setForm({ ...form, role: value })} />
              <span>{label}</span>
            </label>
          ))}
          <p className="account-hint" aria-live="polite">{ROLE_ACCESS[form.role]}</p>
        </fieldset>
        {account && account.role !== form.role && (account.live_listings > 0 || ["pending_owner", "rejected"].includes(account.status)) && (
          <p className="account-effect is-wide" role="status">
            {account.live_listings > 0 ? hiddenListings(account.live_listings) : "Akun ini langsung aktif setelah perannya diganti."}
          </p>
        )}
      </>
    );
  }

  function renderDialog() {
    if (!view) return null;
    if (view.kind === "password") {
      return (
        <div className="auth-content">
          <h2 id="account-dialog-title">Password sementara</h2>
          <p className="dash-hint">Untuk {view.account.name}, {view.account.email}.</p>
          <div className="key-tag"><code>{view.password}</code></div>
          <p className="dash-hint">Password ini hanya tampil sekali. Sampaikan langsung ke orangnya. Saat masuk, Kostara memintanya membuat password baru.</p>
          <div className="pending-owner-actions">
            {/* Browsers only offer the clipboard on HTTPS; elsewhere one click selects the whole password. */}
            {navigator.clipboard && (
              <button type="button" className="dash-button dash-button-outline" onClick={() => void navigator.clipboard.writeText(view.password).then(() => setCopied(true), () => undefined)}>{copied ? "Tersalin" : "Salin password"}</button>
            )}
            <button type="button" className="dash-button dash-button-primary" onClick={() => dialogRef.current?.close()}>Sudah saya catat</button>
          </div>
        </div>
      );
    }
    if (view.kind === "create") {
      return (
        <form className="auth-content owner-form" onSubmit={submit}>
          <h2 id="account-dialog-title">Buat akun</h2>
          {renderFields()}
          {renderActions("Buat akun", "Membuat...", false, !form.name.trim())}
        </form>
      );
    }
    const { account } = view;
    if (view.kind === "reset") {
      return (
        <form className="auth-content" onSubmit={submit}>
          <h2 id="account-dialog-title">Reset password akun ini?</h2>
          {renderPerson(account)}
          <p className="dash-hint">Password lama langsung tidak berlaku dan semua perangkatnya keluar. Kamu akan mendapat password sementara untuk disampaikan.</p>
          {renderActions("Reset password", "Mereset...", true)}
        </form>
      );
    }
    if (view.kind === "delete") {
      return (
        <form className="auth-content" onSubmit={submit}>
          <h2 id="account-dialog-title">Hapus akun ini selamanya?</h2>
          {renderPerson(account)}
          <ul className="account-losses">
            <li>Nama, email, dan passwordnya dihapus. Akun ini langsung keluar dari semua perangkat.</li>
            {account.role === "owner" && <li>Semua listingnya diarsipkan dan nomor WhatsApp-nya dihapus{account.live_listings > 0 && `, termasuk ${account.live_listings} yang sedang tayang`}.</li>}
            <li>Penghapusan tidak bisa dibatalkan. Kalau hanya ingin menutup akses sementara, pilih Nonaktifkan akun.</li>
          </ul>
          {renderActions("Hapus akun", "Menghapus...", true)}
        </form>
      );
    }
    if (view.kind === "status") {
      const isOn = account.status === "active";
      return (
        <form className="auth-content" onSubmit={submit}>
          <h2 id="account-dialog-title">{isOn ? "Nonaktifkan akun ini?" : "Aktifkan lagi akun ini?"}</h2>
          {renderPerson(account)}
          <p className="dash-hint">
            {isOn ? "Akun ini langsung keluar dan tidak bisa masuk sampai kamu mengaktifkannya lagi." : "Akun ini bisa masuk lagi dengan password yang sama."}
            {account.role === "owner" && account.live_listings > 0 && ` ${isOn ? hiddenListings(account.live_listings) : `${account.live_listings} listing miliknya tayang kembali.`}`}
          </p>
          {isOn ? renderActions("Nonaktifkan", "Menonaktifkan...", true) : renderActions("Aktifkan", "Mengaktifkan...")}
        </form>
      );
    }
    const unchanged = form.name.trim() === account.name && form.email.trim().toLowerCase() === account.email && form.role === account.role;
    return (
      <>
        <form className="auth-content owner-form" onSubmit={submit}>
          <h2 id="account-dialog-title">Kelola akun</h2>
          {renderFields(account)}
          {renderActions("Simpan", "Menyimpan...", false, !form.name.trim() || unchanged)}
        </form>
        <div className="account-more">
          <button type="button" className="dash-button dash-button-outline" onClick={() => open({ kind: "reset", account })}>Reset password</button>
          {account.status === "active" && <button type="button" className="dash-button dash-button-reject" onClick={() => open({ kind: "status", account })}>Nonaktifkan akun</button>}
          {account.status === "disabled" && <button type="button" className="dash-button dash-button-outline" onClick={() => open({ kind: "status", account })}>Aktifkan akun</button>}
          <button type="button" className="dash-button dash-button-reject" onClick={() => open({ kind: "delete", account })}>Hapus akun</button>
        </div>
      </>
    );
  }

  const counts = list?.role_counts;
  const everyone = counts ? counts.seeker + counts.owner + counts.admin : undefined;

  return (
    <>
      <section className="dash-hero key-board" aria-labelledby="key-board-title">
        <div className="dash-hero-copy">
          <h2 id="key-board-title">Setiap akun memegang satu kunci</h2>
          <p>Pilih kunci untuk melihat siapa pemegangnya.</p>
          <button type="button" className="dash-button account-search" onClick={() => open({ kind: "create" })}>Buat akun</button>
        </div>
        <nav aria-label="Peran akun">
          {([["", "Semua", everyone], ...ROLES.map(([value, label]) => [value, label, counts?.[value]] as const)] as const).map(([value, label, count]) => (
            <Link key={value} to={linkTo({ role: value })} aria-current={value === (role ?? "") ? "page" : undefined}>
              <KeyOnHook />
              <span>{label}</span>
              <strong>{count ?? "–"}</strong>
            </Link>
          ))}
        </nav>
      </section>
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      <section className="dash-panel" aria-label="Daftar akun">
        <form className="account-filter" role="search" onSubmit={(event) => { event.preventDefault(); setParams(linkTo({ q: search.trim() })); }}>
          <input type="search" aria-label="Cari nama atau email" placeholder="Cari nama atau email" value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} />
          <button type="submit" className="dash-button dash-button-outline">Cari</button>
          <Select label="Status akun" className="is-end" value={status} options={STATUS_OPTIONS} onChange={(value) => setParams(linkTo({ status: value }))} />
        </form>
        {failed ? (
          <div className="dash-empty" role="alert">
            <strong>Daftar akun belum dapat dimuat</strong> Periksa koneksi, lalu coba lagi.
            <button type="button" className="dash-button dash-button-primary" onClick={() => setReloadKey((key) => key + 1)}>Coba lagi</button>
          </div>
        ) : !list ? <p className="dash-empty" role="status">Memuat akun...</p> : list.data.length === 0 ? (
          <div className="dash-empty" role="status">
            <strong>Tidak ada akun yang cocok.</strong> Ubah kata pencarian, peran, atau statusnya.
            <Link className="dash-button dash-button-outline" to="/admin/users">Tampilkan semua akun</Link>
          </div>
        ) : (
          <ul className="pending-owner-list account-list">
            {list.data.map((account) => {
              const badge = STATUS_BADGES[account.status];
              return (
                <li key={account.id}>
                  <span className={`owner-door${badge?.[1] === "disabled" ? " is-shut" : ""}`} aria-hidden="true">{initials(account.name)}</span>
                  <span className="owner-identity">
                    <strong>{account.name}</strong>
                    <small>{account.email}</small>
                  </span>
                  <span className="account-facts">
                    <span>{ROLE_NAMES[account.role]}{account.role === "owner" && account.live_listings > 0 && account.status === "active" && `, ${account.live_listings} listing tayang`}</span>
                    {badge && <span className={`owner-status owner-status-${badge[1]}`}>{badge[0]}</span>}
                    {!badge && account.must_change_password && <span className="owner-status">Belum ganti password</span>}
                  </span>
                  {account.id === adminId
                    ? <Link className="dash-button dash-button-outline" to="/akun">Akunmu</Link>
                    : <button type="button" className="dash-button dash-button-outline" aria-label={`Kelola ${account.name}`} onClick={() => open({ kind: "edit", account })}>Kelola</button>}
                </li>
              );
            })}
          </ul>
        )}
        {list && list.pagination.pages > 1 && !failed && (
          <nav className="pagination moderation-pages" aria-label="Halaman akun">
            {page > 1 && <Link className="dash-button dash-button-outline" to={linkTo({ page: String(page - 1) })}>Sebelumnya</Link>}
            <span>Halaman <strong>{page}</strong> dari {list.pagination.pages}</span>
            {page < list.pagination.pages && <Link className="dash-button dash-button-outline" to={linkTo({ page: String(page + 1) })}>Berikutnya</Link>}
          </nav>
        )}
      </section>
      <dialog
        className="auth-dialog"
        ref={dialogRef}
        aria-labelledby="account-dialog-title"
        onCancel={(event) => { if (view?.kind === "password") event.preventDefault(); }}
        onClose={() => setView(null)}
      >{renderDialog()}</dialog>
    </>
  );
}
