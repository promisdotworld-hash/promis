"use client";
/* A crash in the Lab never leaves a black page: the creator sees what happened, can bring the world back, and the error is kept so it is fixed. */
import { useEffect } from "react";

export default function LabError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { try { void fetch("/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: location.pathname, message: error.message, stack: error.stack ?? "", digest: error.digest }) }); } catch { /* the page still offers the way back */ } }, [error]);
  return (
    <div style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", background: "#07080c", color: "#e8eaf0", font: "500 15px/1.5 system-ui, sans-serif" }}>
      <div style={{ maxWidth: 460, textAlign: "center", padding: 24 }}>
        <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>Something in the Lab went wrong</div>
        <div style={{ opacity: 0.7, marginBottom: 20 }}>Your world is saved. It has been reported so it gets fixed.</div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <button onClick={() => reset()} style={{ padding: "10px 18px", borderRadius: 999, border: 0, background: "#fff", color: "#000", fontWeight: 600, cursor: "pointer" }}>Bring the world back</button>
          <button onClick={() => location.reload()} style={{ padding: "10px 18px", borderRadius: 999, border: "1px solid #ffffff33", background: "transparent", color: "#fff", cursor: "pointer" }}>Reload</button>
        </div>
      </div>
    </div>
  );
}
