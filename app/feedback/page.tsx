"use client";
import { Nav } from "../shared/Pocket";
import { songs, message } from "../shared/songs";
import { useState } from "react";
export default function Feedback() {
  const [busy, set] = useState(false),
    [error, fail] = useState(""),
    [done, thanks] = useState(false);
  return (
    <main className="hub">
      <Nav page="/feedback" />
      <section style={{ maxWidth: 520, margin: "9vh auto", lineHeight: 1.65 }}>
        <h1>{done ? "Thanks for helping!" : "Send feedback"}</h1>
        {done ? (
          <a href="/dashboard">Return home →</a>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const body = new FormData(e.currentTarget).get("body");
              set(true);
              try {
                await songs("feedback", { body });
                thanks(true);
              } catch (e) {
                fail(message(e));
              } finally {
                set(false);
              }
            }}
          >
            <label>
              What worked, or where did you get stuck?
              <textarea
                style={{
                  display: "block",
                  width: "100%",
                  margin: "16px 0",
                  padding: 16,
                  borderRadius: 16,
                  background: "#122238",
                  color: "white",
                }}
                name="body"
                required
                maxLength={800}
                rows={6}
              />
            </label>
            <p>
              Signed-in feedback goes to the team. Leave out private details.
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="gold" disabled={busy}>
              {busy ? "Sending…" : "Send feedback"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
