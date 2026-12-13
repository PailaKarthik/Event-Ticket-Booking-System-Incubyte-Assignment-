import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ArrowRight, CalendarDays, CircleAlert, CircleCheck, LoaderCircle, Ticket, X } from "lucide-react";

export function Spinner() {
  return <LoaderCircle size={17} className="spinner" aria-hidden="true" />;
}

export function Brand() {
  return <a className="brand" href="#home" aria-label="Ticketline home">
    <span className="brand-mark"><Ticket size={19} strokeWidth={2.5} /></span>
    Ticketline<span className="brand-dot">.</span>
  </a>;
}

export function Dialog({ title, description, onClose, children }: {
  title: string; description?: string; onClose: () => void; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(function () {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby="dialog-title"
    aria-describedby={description ? "dialog-description" : undefined}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-content">
      <button type="button" className="icon-button close" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
      <h2 id="dialog-title">{title}</h2>
      {description && <p className="muted" id="dialog-description">{description}</p>}
      {children}
    </div>
  </dialog>;
}

export function Skeletons({ label, rows = false }: { label: string; rows?: boolean }) {
  return <div role="status" aria-label={label} className={rows ? "stack" : "event-grid"}>
    {[1, 2, 3].map((item) => <div key={item} aria-hidden="true" className={"skeleton " + (rows ? "skeleton-row" : "")}>
      {!rows && <div className="skeleton-picture" />}
      <div className="skeleton-copy"><i /><i /><i /></div>
    </div>)}
  </div>;
}

export function Empty({ title, description, children, error = false }: {
  title: string; description: string; children?: ReactNode; error?: boolean;
}) {
  return <div className="empty" role={error ? "alert" : undefined}>
    <span className="empty-icon">{error ? <CircleAlert size={24} /> : <CalendarDays size={24} />}</span>
    <h3>{title}</h3><p>{description}</p>{children}
  </div>;
}

export function Toast({ message, kind, onClose }: { message: string; kind: "success" | "error"; onClose: () => void }) {
  return <div className={"toast toast-" + kind} role={kind === "error" ? "alert" : "status"}>
    {kind === "error" ? <CircleAlert size={21} /> : <CircleCheck size={21} />}
    <span>{message}</span>
    <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={onClose}><X size={17} /></button>
  </div>;
}

export function TextLink({ children, href }: { children: ReactNode; href: string }) {
  return <a className="text-link" href={href}>{children}<ArrowRight size={16} /></a>;
}

export function artFor(category: string) {
  const value = category.trim().toLowerCase();
  if (value === "theatre" || value === "sports" || value === "workshops" || value === "festivals" || value === "other") return value;
  if (value === "food & drink") return "food";
  if (/music|concert|festival|live|dj|band/.test(value)) return "music";
  if (/comedy|stand.?up|improv/.test(value)) return "comedy";
  if (/tech|business|workshop|conference/.test(value)) return "tech";
  return "arts";
}
