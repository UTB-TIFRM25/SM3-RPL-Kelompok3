import { Fragment, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ROLE_NAMES, type Role } from "./AdminUsers";

interface AccountEvent {
  id: number;
  action: string;
  from_role: Role | null;
  to_role: Role | null;
  created_at: string;
  actor_name: string;
  user_name: string;
  user_email: string | null;
}

function dayOf(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hari ini";
  if (date.toDateString() === yesterday.toDateString()) return "Kemarin";
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

/** One entry as a sentence: who did what to whom. */
function Sentence({ event }: { event: AccountEvent }) {
  const actor = <strong>{event.actor_name}</strong>;
  const user = <strong>{event.user_name}</strong>;
  const from = event.from_role && ROLE_NAMES[event.from_role].toLowerCase();
  const to = event.to_role && ROLE_NAMES[event.to_role].toLowerCase();
  switch (event.action) {
    case "created": return <>{actor} membuat akun {to} untuk {user}</>;
    case "updated": return <>{actor} mengubah nama atau email {user}</>;
    case "role_changed": return <>{actor} mengganti peran {user} dari {from} menjadi {to}</>;
    case "disabled": return <>{actor} menonaktifkan {user}</>;
    case "enabled": return <>{actor} mengaktifkan lagi {user}</>;
    case "password_reset": return <>{actor} mereset password {user}</>;
    case "owner_approved": return <>{actor} menyetujui {user} sebagai pemilik</>;
    case "owner_rejected": return <>{actor} menolak pengajuan pemilik {user}</>;
    case "deleted": return <>{actor} menghapus sebuah akun {from}</>;
    default: return <>{actor} mengubah {user}</>;
  }
}

export default function AdminHistory() {
  const [params] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const [list, setList] = useState<{ data: AccountEvent[]; pagination: { pages: number } } | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/admin/account-events?page=${page}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Account history request failed");
        setList(await response.json() as typeof list);
      })
      .catch((failure: unknown) => {
        if (!(failure instanceof DOMException && failure.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [page, reloadKey]);

  return (
    <section className="logbook" aria-labelledby="logbook-title">
      <header>
        <h2 id="logbook-title">Buku catatan akun</h2>
        <p>Setiap tindakan admin terhadap akun tercatat di sini dan tidak bisa diubah.</p>
      </header>
      {failed ? (
        <div className="dash-empty" role="alert">
          <strong>Riwayat belum dapat dimuat</strong> Periksa koneksi, lalu coba lagi.
          <button type="button" className="dash-button dash-button-primary" onClick={() => setReloadKey((key) => key + 1)}>Coba lagi</button>
        </div>
      ) : !list ? <p className="dash-empty" role="status">Memuat riwayat...</p> : list.data.length === 0 ? (
        <p className="dash-empty" role="status"><strong>Belum ada catatan.</strong> Persetujuan pemilik dan perubahan dari Kelola user akan muncul di sini.</p>
      ) : (
        <div className="logbook-page">
          {list.data.map((event, index) => {
            const day = dayOf(event.created_at);
            const isNewDay = index === 0 || day !== dayOf(list.data[index - 1].created_at);
            return (
              <Fragment key={event.id}>
                {isNewDay && <h3>{day}</h3>}
                <div className={`logbook-entry${event.action === "deleted" ? " is-deleted" : ""}`}>
                  <time dateTime={event.created_at}>{new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(new Date(event.created_at))}</time>
                  <p><Sentence event={event} />{event.user_email && <small>{event.user_email}</small>}</p>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {list && list.pagination.pages > 1 && !failed && (
        <nav className="pagination moderation-pages" aria-label="Halaman riwayat">
          {page > 1 && <Link className="dash-button dash-button-outline" to={`?page=${page - 1}`}>Lebih baru</Link>}
          <span>Halaman <strong>{page}</strong> dari {list.pagination.pages}</span>
          {page < list.pagination.pages && <Link className="dash-button dash-button-outline" to={`?page=${page + 1}`}>Lebih lama</Link>}
        </nav>
      )}
    </section>
  );
}
