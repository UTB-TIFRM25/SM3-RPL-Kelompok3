import { useState } from "react";
import { Link } from "react-router";

interface Account {
  name: string;
  email: string;
  role: string;
  status: string;
}

const ERRORS: Record<string, string> = {
  "Current password is incorrect": "Password saat ini salah.",
  "Email already registered": "Email ini sudah dipakai akun lain.",
  "Choose a different password": "Password baru harus berbeda dari password saat ini.",
  "Too many attempts. Try again later.": "Terlalu banyak percobaan. Tunggu satu menit, lalu coba lagi.",
};

function errorText(error: unknown) {
  return ERRORS[error instanceof Error ? error.message : ""] ?? "Perubahan belum tersimpan. Periksa koneksi, lalu coba lagi.";
}

/** Keeps the saving, error, and success state of one form. */
function useSave() {
  const [state, setState] = useState({ saving: false, error: "", notice: "" });
  async function save(notice: string, action: () => Promise<void>) {
    setState({ saving: true, error: "", notice: "" });
    try {
      await action();
      setState({ saving: false, error: "", notice });
    } catch (error) {
      setState({ saving: false, error: errorText(error), notice: "" });
    }
  }
  return { ...state, save };
}

const ACCOUNT_KIND: Record<string, string> = {
  seeker: "Akun pencari kos",
  owner: "Akun pemilik kos",
  admin: "Akun admin Kostara",
};

const ACCOUNT_STATUS: Record<string, string> = {
  pending_owner: ", menunggu persetujuan admin",
  rejected: ", pengajuannya ditolak",
};

const NAME_EFFECT: Record<string, string> = {
  seeker: "Pemilik kos tidak melihat nama dan email ini di Kostara.",
  owner: "Admin melihat nama dan email ini saat meninjau listingmu.",
  admin: "Namamu tercatat di riwayat setiap keputusan listing yang kamu buat.",
};

/** Three doors on a kos corridor. The middle one is yours: its plate follows the name, its key turns on a new password. */
function KosDoors({ name, keyTurned }: { name: string; keyTurned: boolean }) {
  const first = [...(name.trim().split(/\s+/)[0] ?? "")];
  const plate = first.length > 9 ? `${first.slice(0, 8).join("")}…` : first.join("");
  return (
    <div className="kos-doors" aria-hidden="true"><svg viewBox="0 0 640 240">
      {/* Wall, roof, and floor run past the frame, so the corridor continues to the edge of the panel. */}
      <path fill="#2f6652" d="M12 34h1200v190H12z" />
      <path fill="#3d7862" d="M0 22h1200v14H0zM0 224h1200v16H0z" />
      {[44, 452].map((x) => (
        <g key={x} transform={`translate(${x})`}>
          <path fill="#173c31" d="M0 78h72v146H0z" />
          <circle cx="61" cy="154" r="3" fill="#6f9482" />
          <path fill="#1c4438" d="M90 88h46v54H90z" />
          <path stroke="#2f6652" strokeWidth="3" d="M113 88v54" />
        </g>
      ))}
      <path fill="#173c31" d="M222 52h122v172H222z" />
      <path fill="#e57d62" d="M229 59h108v165H229z" />
      <path fill="none" stroke="#c9634a" strokeWidth="2.5" d="M243 120h80v38h-80zM243 170h80v42h-80z" />
      <rect x="235" y="72" width="96" height="34" rx="4" fill="#fffefa" />
      <text x="283" y="95" textAnchor="middle" fill="#173c31" fontSize="17" fontWeight="700">{plate}</text>
      <g className={`kos-key${keyTurned ? " is-turned" : ""}`}>
        <circle cx="322" cy="164" r="7.500" fill="#d9e98b" />
        <path fill="none" stroke="#d9e98b" strokeWidth="4" strokeLinecap="round" d="M322 170v14" />
        <circle cx="322" cy="190" r="6" fill="none" stroke="#d9e98b" strokeWidth="4" />
      </g>
      <path fill="#f4d27a" d="M364 74h62v72h-62z" />
      <path stroke="#2f6652" strokeWidth="3" d="M395 74v72M364 110h62" />
      <path fill="#3d7862" d="M359 146h72v6h-72z" />
      {/* Sandals left outside mean someone is home. */}
      <path fill="#d9e98b" d="M358 221c0-5 5-6 10-6h13c6 0 8 3 8 6v3h-31zM395 223c0-5 5-6 10-6h13c6 0 8 3 8 6v3h-31z" />
    </svg></div>
  );
}

export function PasswordForm({ request, onChanged, currentLabel = "Password saat ini" }: {
  request: <R>(url: string, method?: string, body?: unknown) => Promise<R>;
  onChanged: () => void;
  currentLabel?: string;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const password = useSave();
  const passwordType = showPasswords ? "text" : "password";

  function savePassword(event: React.FormEvent) {
    event.preventDefault();
    void password.save("Password diganti. Perangkat lain yang memakai akun ini sudah dikeluarkan.", async () => {
      await request("/api/users/me/password", "POST", { current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setShowPasswords(false);
      onChanged();
    });
  }

  return (
    <form className="owner-form" aria-label="Ganti password" onSubmit={savePassword}>
      <label>{currentLabel}
        <input type={passwordType} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} maxLength={128} required autoComplete="current-password" />
      </label>
      <div className="owner-field">
        <label htmlFor="new-password">Password baru</label>
        <input id="new-password" type={passwordType} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={12} maxLength={128} required autoComplete="new-password" aria-describedby="new-password-hint" />
        <p id="new-password-hint" className="account-hint">Minimal 12 karakter{newPassword.length > 0 && newPassword.length < 12 ? `, kurang ${12 - newPassword.length} lagi` : ""}.</p>
      </div>
      <label className="facility-option account-show">
        <input type="checkbox" checked={showPasswords} onChange={(event) => setShowPasswords(event.target.checked)} />
        <span className="custom-check" aria-hidden="true" />Tampilkan password
      </label>
      {password.error && <p className="auth-error is-wide" role="alert">{password.error.replace("Password saat ini", currentLabel)}</p>}
      {password.notice && <p className="auth-notice is-wide" role="status">{password.notice}</p>}
      <button type="submit" className="dash-button dash-button-primary" disabled={password.saving}>{password.saving ? "Mengganti…" : "Ganti password"}</button>
    </form>
  );
}

export default function AccountPage<T extends Account>({ user, request, onUserChange }: {
  user: T;
  request: <R>(url: string, method?: string, body?: unknown) => Promise<R>;
  onUserChange: (user: T) => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [emailPassword, setEmailPassword] = useState("");
  const [keyTurned, setKeyTurned] = useState(false);
  const profile = useSave();
  const emailChanged = email.trim().toLowerCase() !== user.email;

  function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    void profile.save("Data akun tersimpan.", async () => {
      const updated = await request<T>("/api/users/me", "PATCH", {
        name: name.trim(),
        ...(emailChanged ? { email: email.trim(), current_password: emailPassword } : {}),
      });
      onUserChange(updated);
      setName(updated.name);
      setEmail(updated.email);
      setEmailPassword("");
    });
  }

  return (
    <>
      <section className="dash-hero account-hero" aria-labelledby="account-name">
        <div className="dash-hero-copy">
          <h2 id="account-name">{user.name}</h2>
          <p>{ACCOUNT_KIND[user.role]}{ACCOUNT_STATUS[user.status]}.<br />{user.email}</p>
          {user.role === "seeker" && <Link className="dash-button account-search" to="/">Cari kos</Link>}
        </div>
        <KosDoors name={name} keyTurned={keyTurned} />
      </section>

      <div className="dash-panel account-panel">
        <section className="account-row" aria-labelledby="account-profile-title">
          <div>
            <h2 id="account-profile-title">Data akun</h2>
            <p>{NAME_EFFECT[user.role]}</p>
            <p>Email dipakai untuk masuk. Kalau diganti, email lama langsung tidak berlaku.</p>
          </div>
          {user.status === "rejected" ? (
            <div className="account-resubmit">
              <p>Selama pengajuanmu ditolak, nama dan email diubah lewat form pengajuan ulang.</p>
              <Link className="dash-button dash-button-outline" to="/owner">Buka pengajuan ulang</Link>
            </div>
          ) : (
            <form className="owner-form" aria-labelledby="account-profile-title" onSubmit={saveProfile}>
              <label>Nama
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required autoComplete="name" />
              </label>
              <label>Email
                <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required autoComplete="email" />
              </label>
              {emailChanged && (
                <label className="is-wide"><span>Password saat ini <span className="owner-optional">(wajib untuk mengganti email)</span></span>
                  <input type="password" value={emailPassword} onChange={(event) => setEmailPassword(event.target.value)} maxLength={128} required autoComplete="current-password" />
                </label>
              )}
              {profile.error && <p className="auth-error is-wide" role="alert">{profile.error}</p>}
              {profile.notice && <p className="auth-notice is-wide" role="status">{profile.notice}</p>}
              <button type="submit" className="dash-button dash-button-primary" disabled={profile.saving || !name.trim() || (name.trim() === user.name && !emailChanged)}>{profile.saving ? "Menyimpan…" : "Simpan data"}</button>
            </form>
          )}
        </section>

        <section className="account-row" aria-labelledby="account-password-title">
          <div>
            <h2 id="account-password-title">Password</h2>
            <p>Setelah diganti, perangkat lain yang memakai akun ini otomatis keluar. Perangkat ini tetap masuk.</p>
          </div>
          <PasswordForm request={request} onChanged={() => setKeyTurned(true)} />
        </section>
      </div>
    </>
  );
}
