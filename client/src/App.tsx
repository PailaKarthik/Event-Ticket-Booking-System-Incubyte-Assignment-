import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CircleHelp, Compass, LogOut, Moon, Shield, Sun, Ticket } from "lucide-react";
import type { Notice, Session } from "./api";
import { Admin } from "./Admin";
import { Auth } from "./Auth";
import { Bookings } from "./Bookings";
import { Events } from "./Events";
import { Brand, Dialog, Toast } from "./ui";

const views = ["home", "discover", "login", "register", "bookings", "admin"] as const;
type View = (typeof views)[number];
const sessionKey = "ticketline-session";
const tourKey = "ticketline-tour-v1";
type Theme = "light" | "dark";

function route(hash: string): View {
  const path = hash.slice(1).split("?")[0];
  return views.find((view) => view === path) ?? "home";
}

function readSession(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(sessionKey) ?? "null");
    return typeof session?.token === "string" && typeof session?.user?.email === "string" &&
      Number.isSafeInteger(session.user.id) && ["user", "admin"].includes(session.user.role) ? session : null;
  } catch { return null; }
}

function readLocal(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function saveLocal(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Storage can be disabled. */ }
}

function initialTheme(): Theme {
  const saved = readLocal("ticketline-theme");
  return saved === "dark" || saved === "light" ? saved : "light";
}

export function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  const view = route(hash);
  const [session, setSession] = useState(readSession);
  const [theme, setTheme] = useState(initialTheme);
  const [tour, setTour] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; kind: "success" | "error" }>();
  const notify = useCallback<Notice>((message, kind = "success") => setToast({ message, kind }), []);

  const go = useCallback(function (next: View) {
    window.location.hash = next;
    setHash("#" + next);
  }, []);

  const saveSession = useCallback(function (value: Session | null) {
    setSession(value);
    try {
      if (value) sessionStorage.setItem(sessionKey, JSON.stringify(value));
      else sessionStorage.removeItem(sessionKey);
    } catch { /* Session still works until reload. */ }
  }, []);

  useEffect(function () {
    function sync() { setHash(window.location.hash); }
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(function () {
    document.documentElement.dataset.theme = theme;
    saveLocal("ticketline-theme", theme);
  }, [theme]);

  useEffect(function () {
    window.scrollTo(0, 0);
    const names: Record<View, string> = { home: "", discover: "Discover", login: "Sign in", register: "Create account", bookings: "My bookings", admin: "Admin studio" };
    document.title = names[view] ? names[view] + " | Ticketline" : "Ticketline | Make a night of it";
  }, [view]);

  useEffect(function () {
    function expire() {
      saveSession(null);
      setTour(null);
      go("login");
      notify("Your session expired. Sign in to continue.", "error");
    }
    window.addEventListener("ticketline:session-expired", expire);
    return () => window.removeEventListener("ticketline:session-expired", expire);
  }, [go, notify, saveSession]);

  useEffect(function () {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), toast.kind === "error" ? 6500 : 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function signIn(value: Session) {
    saveSession(value);
    go("discover");
    const key = tourKey + ":" + value.user.email;
    if (!readLocal(key)) { saveLocal(key, "seen"); setTour(0); }
    else notify("You're signed in.");
  }

  function signOut() {
    saveSession(null);
    setTour(null);
    go("home");
    notify("Signed out.");
  }

  const steps = [
    { view: "discover" as const, icon: Compass, title: "Find your next night out", description: "Filter by event, venue, date or price. Each event shows how many tickets are available." },
    { view: "bookings" as const, icon: Ticket, title: "Your tickets live here", description: "Open My bookings to see confirmed and cancelled tickets. Cancel a confirmed booking before the event starts." },
    ...(session?.user.role === "admin" ? [{ view: "admin" as const, icon: Shield, title: "Meet your admin studio", description: "Create events, edit the details or release more tickets. Events with bookings are protected from deletion." }] : []),
  ];
  const step = tour !== null ? steps[tour] : undefined;
  function finishTour() {
    if (session) saveLocal(tourKey + ":" + session.user.email, "seen");
    setTour(null);
  }

  let content;
  if (view === "home") content = <Landing signedIn={!!session} />;
  else if (view === "discover") content = <Events initialCategory={new URLSearchParams(hash.split("?")[1]).get("category") ?? ""} session={session} notify={notify} onSignIn={() => go("login")} />;
  else if (view === "login" || view === "register" || !session) {
    content = <Auth key={view} mode={view === "register" ? "register" : "login"} onSuccess={signIn} />;
  } else if (view === "bookings") content = <Bookings session={session} notify={notify} />;
  else if (session.user.role === "admin") content = <Admin session={session} notify={notify} />;
  else content = <section className="shell section"><h1>Admin access required</h1><p className="muted">Sign in as an admin to manage events.</p><a className="button" href="#discover">Back to events</a></section>;

  return <>
    <a className="skip-link" href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById("main-content")?.focus(); }}>Skip to content</a>
    <header className="header">
      <div className="shell header-inner">
        <Brand />
        <nav className="nav" aria-label="Main navigation">
          <a href="#discover" className={step?.view === "discover" ? "tour-target" : ""} aria-current={view === "discover" ? "page" : undefined}><Compass size={16} />Discover</a>
          {session && <a href="#bookings" className={step?.view === "bookings" ? "tour-target" : ""} aria-current={view === "bookings" ? "page" : undefined}><Ticket size={16} />My bookings</a>}
          {session?.user.role === "admin" && <a href="#admin" className={step?.view === "admin" ? "tour-target" : ""} aria-current={view === "admin" ? "page" : undefined}><Shield size={16} />Admin studio</a>}
        </nav>
        <div className="header-actions">
          <button type="button" className="icon-button" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun size={19} /> : <Moon size={19} />}</button>
          {session ? <>
            <button type="button" className="icon-button" aria-label="Replay welcome tour" onClick={() => { go("discover"); setTour(0); }}><CircleHelp size={19} /></button>
            <button type="button" className="button button-small button-quiet logout" onClick={signOut}><LogOut size={16} />Sign out</button>
          </> : <a className="button button-small button-primary" href="#login">Sign in<ArrowRight size={15} /></a>}
        </div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} key={hash}>{content}</main>
    <footer className="footer"><div className="shell footer-inner"><Brand /><span>Good nights start here.</span><a href="#discover">Find events <ArrowRight size={14} /></a></div></footer>
    {toast && <Toast {...toast} onClose={() => setToast(undefined)} />}
    {step && tour !== null && <Dialog title={step.title} description={step.description} onClose={finishTour}>
      <div className="tour-card"><step.icon size={28} /><span>Quick tour · {tour + 1} of {steps.length}</span></div>
      <div className="dialog-actions"><button type="button" className="button button-quiet" onClick={finishTour}>Skip tour</button>
        <button type="button" className="button button-primary" onClick={() => {
          if (tour + 1 === steps.length) finishTour();
          else { go(steps[tour + 1].view); setTour(tour + 1); }
        }}>{tour + 1 === steps.length ? "Got it" : "Next"}<ArrowRight size={16} /></button></div>
    </Dialog>}
  </>;
}

function Landing({ signedIn }: { signedIn: boolean }) {
  return <div className="shell section landing">
    <section className="hero">
      <div className="hero-copy">
        <span className="eyebrow hero-label"><span />The live events edit</span>
        <h1>Make a<br />night of it<span>.</span></h1>
        <p>Discover live events, grab your tickets, and keep every plan in one place.</p>
        <div className="hero-actions"><a className="button button-primary" href="#discover">Explore events<ArrowRight size={18} /></a>
          {!signedIn && <a className="button button-hero-secondary" href="#register">Create an account</a>}</div>
      </div>
      <div className="hero-art" aria-hidden="true"><img src="/art/hero.svg" alt="" fetchPriority="high" /></div>
    </section>
    <section className="landing-bottom" aria-label="How Ticketline works">
      <div><span className="eyebrow">Find your crowd</span><h2>Something for every kind of night.</h2></div>
      <div className="genre-list">
        <a className="genre" href="#discover?category=Music"><img src="/art/music.svg" alt="" /><span>Live music <ArrowRight size={16} /></span></a>
        <a className="genre" href="#discover?category=Comedy"><img src="/art/comedy.svg" alt="" /><span>Comedy <ArrowRight size={16} /></span></a>
        <a className="genre" href="#discover?category=Arts"><img src="/art/arts.svg" alt="" /><span>Arts & culture <ArrowRight size={16} /></span></a>
      </div>
    </section>
  </div>;
}
