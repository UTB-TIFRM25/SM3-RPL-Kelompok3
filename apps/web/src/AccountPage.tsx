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

export default function AccountPage<T extends Account>({ user, request, onUserChange }: {
  user: T;
  request: <R>(url: string, method?: string, body?: unknown) => Promise<R>;
  onUserChange: (user: T) => void;
}) {
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const profile = useSave();
  const password = useSave();
  const emailChanged = email.trim().toLowerCase() !== user.email;
  const passwordType = showPasswords ? "text" : "password";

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

  function savePassword(event: React.FormEvent) {
    event.preventDefault();
    void password.save("Password diganti. Perangkat lain yang memakai akun ini sudah dikeluarkan.", async () => {
      await request("/api/users/me/password", "POST", { current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setShowPasswords(false);
    });
  }

  return (
    <div className="account-page">
      {user.status === "rejected" ? (
        <section className="dash-panel owner-section" aria-labelledby="account-profile-title">
          <h2 id="account-profile-title">Data akun</h2>
          <p className="dash-hint">Pengajuan akunmu ditolak. Ubah nama atau email lewat form pengajuan ulang.</p>
          <Link className="dash-button dash-button-outline" to="/owner">Buka pengajuan ulang</Link>
        </section>
      ) : (
        <form className="dash-panel owner-section owner-form" aria-labelledby="account-profile-title" onSubmit={saveProfile}>
          <h2 id="account-profile-title">Data akun</h2>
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

      <form className="dash-panel owner-section owner-form" aria-labelledby="account-password-title" onSubmit={savePassword}>
        <h2 id="account-password-title">Ganti password</h2>
        <label>Password saat ini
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
        {password.error && <p className="auth-error is-wide" role="alert">{password.error}</p>}
        {password.notice && <p className="auth-notice is-wide" role="status">{password.notice}</p>}
        <button type="submit" className="dash-button dash-button-primary" disabled={password.saving}>{password.saving ? "Mengganti…" : "Ganti password"}</button>
      </form>
    </div>
  );
}
