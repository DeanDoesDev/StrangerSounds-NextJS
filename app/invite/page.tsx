"use client";
import { BandArt } from "../shared/Pocket";
import { useState, useEffect } from "react";
import { call, songURL } from "../shared/bandClient";
import { Login } from "../shared/Login";
import { useInbox } from "../shared/useInbox";
export default function Invite() {
  const { member, isPending } = useInbox();
  const [token, set] = useState<string>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(
    () => set(new URLSearchParams(location.search).get("key") || ""),
    [],
  );
  if (token === undefined || isPending) return null;
  if (!member)
    return (
      <Login
        signup={true}
        destination={"/invite?key=" + encodeURIComponent(token)}
        close={() => location.assign("/")}
      />
    );
  return (
    <div className="veil">
      <div className="lobby">
        <BandArt />
        <h2>{token ? "You're invited" : "Private band"}</h2>
        <p>
          Four friends, one song. Each player submits a part before the next
          friend joins. Only members can listen to the finished song. Keep your
          invite link within the group.
        </p>
        {error && <p role="alert">{error}</p>}
        <button
          className="gold"
          disabled={busy}
          onClick={async () => {
            wait(true);
            try {
              const b = await call(token ? "invite" : "private", { token });
              location.replace(songURL(b.room));
            } catch (e) {
              fail((e as Error).message);
              wait(false);
            }
          }}
        >
          {busy
            ? "Connecting…"
            : token
              ? "Join or resume"
              : "Create private band"}
        </button>
        <a href="/bands">My bands</a>
      </div>
    </div>
  );
}
