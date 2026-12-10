import { useEffect, useState } from "react";

type ApiStatus = "checking" | "online" | "offline";

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/health", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("API not ready");
        return response.json();
      })
      .then(() => setApiStatus("online"))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setApiStatus("offline");
      });

    return () => controller.abort();
  }, []);

  const statusLabel = {
    checking: "Memeriksa API",
    online: "API siap",
    offline: "API belum tersedia",
  }[apiStatus];

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Kostara beranda">
          <span className="brand-mark" aria-hidden="true">K</span>
          <span>Kostara</span>
        </a>
        <span className={`service-status service-status--${apiStatus}`} role="status">
          <span className="status-dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </header>

      <section className="welcome" aria-labelledby="welcome-title">
        <p className="eyebrow">Aplikasi pencarian dan pengelolaan kos</p>
        <h1 id="welcome-title">Temukan tempat yang terasa pas.</h1>
        <p className="welcome-copy">
          Fondasi Kostara siap. Fitur pencarian, listing pemilik, dan moderasi akan dibangun bertahap.
        </p>
        <div className="next-step">
          <span className="next-step-number">01</span>
          <div>
            <strong>Fondasi aplikasi</strong>
            <p>Web client terhubung ke API dan PostgreSQL lokal.</p>
          </div>
        </div>
      </section>

      <footer className="page-footer">
        <span>Prototype implementasi awal</span>
        <span>Data listing belum tersedia</span>
      </footer>
    </main>
  );
}