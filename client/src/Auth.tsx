import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Ticket } from "lucide-react";
import { api, errorText } from "./api";
import type { Account, Session } from "./api";
import { Spinner } from "./ui";

export function Auth({ mode, onSuccess }: { mode: "login" | "register"; onSuccess: (session: Session) => void }) {
  const register = mode === "register";
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get("email") ?? "").trim(), password: String(form.get("password") ?? "") };
    try {
      if (register && registeredEmail !== credentials.email.toLowerCase()) {
        await api<Account>("/auth/register", { method: "POST", body: credentials });
        setRegisteredEmail(credentials.email.toLowerCase());
      }
      const session = await api<Session>("/auth/login", { method: "POST", body: credentials });
      onSuccess(session);
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return <div className="shell section auth-wrap">
    <a href="#discover" className="text-link"><ArrowLeft size={16} />Back to events</a>
    <div className="auth-layout">
      <div className="auth-form panel">
        <span className="empty-icon"><Ticket size={23} /></span>
        <p className="eyebrow">{register ? "Your ticket to what's on" : "Your account"}</p>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p className="muted">{register ? "Book your next event and find all your tickets in one place." : "Sign in to book events and manage your tickets."}</p>
        <form className="stack form" onSubmit={submit}>
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required /></label>
          <label>Password
            <span className="password-field"><input name="password" type={showPassword ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"} placeholder="Enter your password" maxLength={1024} required />
              <button type="button" className="icon-button" aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {registeredEmail && error && <p className="muted">Your account was created. You can retry signing in.</p>}
          <button className="button button-primary button-wide" disabled={busy} aria-busy={busy}>{busy ? <><Spinner />One moment…</> : <>{register ? "Create account" : "Sign in"}<ArrowRight size={17} /></>}</button>
        </form>
        <p className="auth-switch">{register ? "Already have an account?" : "New to Ticketline?"} <a href={register ? "#login" : "#register"}>{register ? "Sign in" : "Create an account"}</a></p>
      </div>
      <div className="auth-art" aria-hidden="true"><img src="/art/hero.svg" alt="" /><div><LockKeyhole size={20} /><p>The best plans<br />are made live.</p></div></div>
    </div>
  </div>;
}
