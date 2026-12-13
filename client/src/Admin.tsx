import { useState } from "react";
import type { FormEvent } from "react";
import { CalendarDays, MapPin, Pencil, Plus, RefreshCw, ShieldCheck, Trash2, Users } from "lucide-react";
import { api, errorText, eventDate, money, toMinorUnits, useResource } from "./api";
import type { Notice, Session, TicketEvent } from "./api";
import { AdminAnalytics } from "./AdminAnalytics";
import type { AdminEvents } from "./AdminAnalytics";
import { CategoryOptions } from "./categories";
import { EventBookings } from "./EventBookings";
import { Dialog, Empty, Skeletons, Spinner } from "./ui";

type AdminWriteAction = { mode: "create" } | { mode: "edit" | "seats" | "delete"; event: TicketEvent };
type Action = AdminWriteAction | { mode: "bookings"; event: TicketEvent };

export function Admin({ session, notify }: { session: Session; notify: Notice }) {
  const events = useResource<AdminEvents>("/admin/events", session.token);
  const [action, setAction] = useState<Action | null>(null);
  const [period, setPeriod] = useState<"upcoming" | "past">("upcoming");
  const activeEvents = events.data?.[period] ?? [];
  const isUpcoming = period === "upcoming";

  return <section className="shell section admin-dashboard">
    <div className="page-head page-head-action admin-heading">
      <div><p className="eyebrow"><ShieldCheck size={16} />Organiser workspace</p><h1>Admin studio<span>.</span></h1>
        <p className="muted">See how bookings are doing and manage your event calendar.</p></div>
      <div className="admin-heading-actions">
        <button className="button button-quiet" type="button" onClick={events.refresh} disabled={events.loading}
          aria-busy={events.loading}>{events.loading ? <Spinner /> : <RefreshCw size={17} />}Refresh</button>
        <button className="button button-primary" type="button" data-tour="create-event" onClick={() => setAction({ mode: "create" })}><Plus size={18} />Create event</button>
      </div>
    </div>
    {events.loading ? <Skeletons label="Loading admin overview" rows /> : events.error ?
      <Empty title="Couldn't load admin overview" description={events.error} error><button className="button" type="button" onClick={events.refresh}>Try again</button></Empty> :
      events.data && <>
        <AdminAnalytics overview={events.data} />
        <section className="admin-calendar" aria-labelledby="event-list-title">
          <div className="dashboard-title">
            <div><p className="eyebrow">Event calendar</p><h2 id="event-list-title">Manage events</h2></div>
            <div className="period-switch" role="group" aria-label="Event period">
              <button type="button" aria-pressed={isUpcoming} onClick={() => setPeriod("upcoming")}>Upcoming <span>{events.data.upcoming.length}</span></button>
              <button type="button" aria-pressed={!isUpcoming} onClick={() => setPeriod("past")}>Past <span>{events.data.past.length}</span></button>
            </div>
          </div>
          <p className="muted period-copy">{isUpcoming ? "Select an event to see its bookings, or use the actions to update it." : "Past events are read-only here. Select an event to review its booking history."}</p>
          {!activeEvents.length ? <Empty title={isUpcoming ? "No upcoming events" : "No past events"}
            description={isUpcoming ? "Create an event to make tickets available." : "Events will appear here after their start time has passed."} /> :
            <div className="stack">
              {activeEvents.map((event) => <article className="panel admin-row admin-event-row" key={event.id}>
                <div className="admin-event">
                  <span className="eyebrow">{event.code || "Event " + event.id}<span className="admin-category">{event.category}</span></span>
                  <h3><button className="event-title-button" type="button" onClick={() => setAction({ mode: "bookings", event })}>{event.name || "Untitled event"}</button></h3>
                  <div className="admin-meta"><p className="event-meta"><CalendarDays size={16} />{eventDate(event.startsAt)}</p>
                    {event.venue && <p className="event-meta"><MapPin size={16} />{event.venue}</p>}</div>
                </div>
                <div className="admin-stock"><strong>{event.ticketsBooked} confirmed</strong>
                  <span>{isUpcoming ? event.seats + " available" : money(event.bookedValueCents) + " booked value"}</span></div>
                <div className="admin-actions">
                  <button className="button button-small button-quiet" type="button" aria-label={"View bookings for " + (event.name || "event")}
                    onClick={() => setAction({ mode: "bookings", event })}><Users size={15} />Bookings</button>
                  {isUpcoming && <>
                    <button className="button button-small button-quiet" type="button" onClick={() => setAction({ mode: "edit", event })}><Pencil size={15} />Edit</button>
                    <button className="button button-small button-quiet" type="button" onClick={() => setAction({ mode: "seats", event })}><Plus size={15} />Add seats</button>
                    <button className="icon-button destructive-icon" type="button" aria-label={"Delete " + (event.name || "event")}
                      onClick={() => setAction({ mode: "delete", event })}><Trash2 size={17} /></button>
                  </>}
                </div>
              </article>)}
            </div>}
        </section>
      </>}
    {action?.mode === "bookings" && <EventBookings event={action.event} session={session} onClose={() => setAction(null)} />}
    {action && action.mode !== "bookings" && <AdminDialog action={action} session={session} notify={notify} onClose={() => setAction(null)}
      onSaved={() => { if (action.mode === "create") setPeriod("upcoming"); setAction(null); events.refresh(); }} />}
  </section>;
}

function localDateInput(iso: string) {
  const value = new Date(iso);
  if (!Number.isFinite(value.getTime())) return "";
  return new Date(value.getTime() - value.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function AdminDialog({ action, session, notify, onClose, onSaved }: {
  action: AdminWriteAction; session: Session; notify: Notice; onClose: () => void; onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = "event" in action ? action.event : null;
  const mode = action.mode;
  const titles = { create: "Create event", edit: "Edit event details", seats: "Add seats", delete: "Delete event?" };
  const descriptions = {
    create: "Publish an event with an opening ticket count.",
    edit: "Changes won’t overwrite available seats or previously booked prices.",
    seats: "These seats are added to the amount already available.",
    delete: "Delete “" + (current?.name ?? "this event") + "”? Events with booking history cannot be deleted.",
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? "").trim();
    const token = session.token;
    try {
      if (mode === "delete") {
        await api("/events/" + current?.id, { method: "DELETE", token });
        notify("Event deleted.");
      } else if (mode === "seats") {
        const seats = Number(read("seats"));
        if (!Number.isSafeInteger(seats) || seats < 1) throw new Error("Enter a positive whole number of seats.");
        await api("/events/" + current?.id + "/add-seats", { method: "POST", token, body: { seats } });
        notify(seats + (seats === 1 ? " seat added." : " seats added."));
      } else {
        const startsAt = new Date(read("startsAt"));
        if (!Number.isFinite(startsAt.getTime())) throw new Error("Enter a valid start date and time.");
        if (startsAt.getTime() <= Date.now()) throw new Error("Choose a start date in the future.");
        const details = { code: read("code"), name: read("name"), venue: read("venue"), category: read("category"), startsAt: startsAt.toISOString(), priceCents: toMinorUnits(read("price")) };
        if (!details.code || !details.name || !details.venue || !details.category) throw new Error("Fill in the code, name, venue, and category.");
        if (mode === "create") {
          const seats = Number(read("seats"));
          if (!Number.isSafeInteger(seats) || seats < 0) throw new Error("Enter a non-negative whole number of seats.");
          await api("/events", { method: "POST", token, body: { ...details, seats } });
          notify("Event published.");
        } else {
          await api("/events/" + current?.id, { method: "PUT", token, body: details });
          notify("Event updated.");
        }
      }
      onSaved();
    } catch (cause) { setError(errorText(cause)); }
    finally { setBusy(false); }
  }

  return <Dialog title={titles[mode]} description={descriptions[mode]} onClose={() => { if (!busy) onClose(); }}>
    <form className="stack form" onSubmit={submit}>
      {(mode === "create" || mode === "edit") && <div className="form-grid">
        <label className="span-two">Event name<input name="name" required maxLength={120} defaultValue={current?.name ?? ""} placeholder="e.g. Midnight Sessions" /></label>
        <label>Event code<input name="code" required maxLength={32} defaultValue={current?.code ?? ""} placeholder="e.g. LIVE-001" /></label>
        <label>Category<select aria-label="Category" name="category" required defaultValue={current?.category ?? ""}>
          <CategoryOptions selected={current?.category ?? ""} /></select></label>
        <label className="span-two">Venue<input name="venue" required maxLength={120} defaultValue={current?.venue ?? ""} placeholder="e.g. Main Hall" /></label>
        <label>Start date and time<input name="startsAt" required type="datetime-local" defaultValue={current ? localDateInput(current.startsAt) : ""} /></label>
        <label>Ticket price (₹)<input name="price" required type="number" min="0" step=".01" defaultValue={current ? current.priceCents / 100 : ""} placeholder="0.00" /></label>
        {mode === "create" && <label>Opening seats<input name="seats" required type="number" min="0" step="1" placeholder="50" /></label>}
      </div>}
      {mode === "seats" && <label>Seats to add<input name="seats" required type="number" min="1" step="1" placeholder="50" /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button button-quiet" type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className={"button " + (mode === "delete" ? "button-danger" : "button-primary")} disabled={busy} aria-busy={busy}>
          {busy && <Spinner />}{busy ? "Working…" : mode === "edit" ? "Save changes" : mode === "delete" ? "Delete event" : titles[mode]}
        </button>
      </div>
    </form>
  </Dialog>;
}
