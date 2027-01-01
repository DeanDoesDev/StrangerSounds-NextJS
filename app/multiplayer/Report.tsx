"use client";
import { useState } from "react";
import { X } from "lucide-react";
import { names } from "../store";
export function Report({
  items,
  send,
  close,
}: {
  items: number[];
  send: (seat: number, reason: string) => Promise<void>;
  close: () => void;
}) {
  const [error, err] = useState(""),
    [done, set] = useState(false);
  return (
    <div className="veil">
      <div className="lobby" role="dialog">
        <button className="close" onClick={close}>
          <X />
        </button>
        <h2>Report a track</h2>
        {done ? (
          <p>
            Report received for review. You can mute the instrument in the
            mixer.
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                await send(
                  Number(form.get("instrument")),
                  String(form.get("reason")),
                );
                set(true);
              } catch (e) {
                err((e as Error).message);
              }
            }}
          >
            <p>Choose a submitted part. One report per song per account.</p>
            <select
              className="reportselect"
              name="instrument"
              aria-label="Track"
            >
              {items.map((i) => (
                <option key={i} value={i}>
                  {names[i]}
                </option>
              ))}
            </select>
            <select className="reportselect" name="reason" aria-label="Reason">
              <option>Spam</option>
              <option>Inappropriate title or credit</option>
              <option>Disruptive audio</option>
              <option>Rights concern</option>
            </select>
            {error && <p>{error}</p>}
            <button className="gold">Send report</button>
          </form>
        )}
      </div>
    </div>
  );
}
