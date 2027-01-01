"use client";
import { useState, useEffect } from "react";
import { X, ArrowRight } from "lucide-react";
import { createAuthClient } from "better-auth/client";
export const authClient = createAuthClient();
export function Login({
  member,
  close,
  destination,
  signup,
}: {
  member?: string;
  close: () => void;
  destination: string;
  signup: boolean;
}) {
  const [mail, setMail] = useState(false),
    [reset, forgot] = useState(false),
    [info, note] = useState("");
  const token = new URLSearchParams(location.search).get("token");
  const [create, setCreate] = useState(signup),
    [pending, setPending] = useState(false),
    [error, err] = useState(""),
    [google, enable] = useState(false);
  useEffect(() => {
    fetch("/api/options")
      .then((r) => r.json())
      .then((o) => {
        enable(o.google);
        setMail(o.mail);
      })
      .catch(() => {});
  }, []);
  return (
    <div className="veil">
      <div className="lobby" role="dialog" aria-label="Account">
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {member ? (
          <>
            <h2>Your account</h2>
            <p>{member}</p>
            <button
              onClick={async () => {
                await authClient.signOut();
                location.assign("/");
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <h2>
              {token
                ? "Choose a password"
                : reset
                  ? "Reset password"
                  : create
                    ? "Join StrangerSounds"
                    : "Welcome back"}
            </h2>
            <p>
              {token
                ? "Enter a new password for your account."
                : reset
                  ? "Enter your email to request a reset link."
                  : create
                    ? "Sign up so you can come back to your part and hear the finished song."
                    : "Sign in to resume your turn or check your bands."}
            </p>
            <form
              className="access"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const email = String(form.get("email")).trim(),
                  password = String(form.get("password"));
                err("");
                setPending(true);
                try {
                  if (token) {
                    const r = await authClient.resetPassword({
                      token,
                      newPassword: password,
                    });
                    if (r.error)
                      err(
                        "This link is invalid or expired. Request another link.",
                      );
                    else location.assign("/?bands=1");
                    return;
                  }
                  if (reset) {
                    const r = await authClient.requestPasswordReset({
                      email,
                      redirectTo: location.origin + "/",
                    });
                    if (r.error)
                      err("Unable to request a reset. Please try again later.");
                    else
                      note(
                        "If the account exists, a reset link will arrive by email.",
                      );
                    return;
                  }
                  const result = create
                    ? await authClient.signUp.email({
                        email,
                        password,
                        callbackURL: location.origin + destination,
                        name: email.split("@")[0].slice(0, 44),
                      })
                    : await authClient.signIn.email({ email, password });
                  if (result.error)
                    err(
                      result.error.message ||
                        "Could not sign in. Check your details.",
                    );
                  else if (create && mail)
                    note(
                      "Check your inbox and verify your email to start playing.",
                    );
                  else location.assign(destination);
                } catch {
                  err("Could not reach the server. Please retry.");
                } finally {
                  setPending(false);
                }
              }}
            >
              {!token && (
                <label>
                  Email
                  <input
                    required
                    autoComplete="email"
                    type="email"
                    name="email"
                    placeholder="you@example.com"
                  />
                </label>
              )}
              {!reset && (
                <label>
                  Password
                  <input
                    required
                    type="password"
                    autoComplete={create ? "new-password" : "current-password"}
                    name="password"
                    placeholder="10 or more characters"
                    minLength={10}
                    maxLength={128}
                  />
                </label>
              )}
              {info && <p role="status">{info}</p>}
              {error && (
                <p className="warn" role="alert">
                  {error}
                </p>
              )}
              <button className="gold" disabled={pending}>
                {pending
                  ? "Connecting…"
                  : token
                    ? "Update password"
                    : reset
                      ? "Send reset link"
                      : create
                        ? "Create account"
                        : "Sign in"}{" "}
                <ArrowRight />
              </button>
            </form>
            {create && destination === "/multiplayer" && !reset && !token && (
              <button
                type="button"
                onClick={() => location.assign("/tutorial")}
              >
                Try a beat without signing up
              </button>
            )}
            {mail && !create && !token && (
              <button
                onClick={() => {
                  forgot(!reset);
                  note("");
                  err("");
                }}
              >
                {reset ? "Back to sign in" : "Forgot password?"}
              </button>
            )}
            {google && !reset && !token && (
              <button
                onClick={() =>
                  authClient.signIn.social({
                    provider: "google",
                    callbackURL: location.origin + destination,
                  })
                }
              >
                Continue with Google
              </button>
            )}
            <button
              hidden={!!token || reset}
              style={{ display: token || reset ? "none" : "flex" }}
              className="textlink"
              onClick={() => {
                note("");
                setCreate(!create);
                err("");
              }}
            >
              {create
                ? "Already registered? Sign in"
                : "New here? Create an account"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
