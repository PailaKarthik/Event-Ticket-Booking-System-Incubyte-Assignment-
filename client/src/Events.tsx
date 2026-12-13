import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, CalendarDays, MapPin, Minus, Plus, Search, SlidersHorizontal, Ticket } from "lucide-react";
import { api, ApiError, errorText, eventDate, money, toMinorUnits, useResource } from "./api";
import type { Notice, Session, TicketEvent } from "./api";
import { artFor, Dialog, Empty, Skeletons } from "./ui";

export function Events({ initialCategory, session, notify, onSignIn }: { initialCategory: string; session: Session | null; notify: Notice; onSignIn: () => void }) {
  const [search, setSearch] = useState(() => initialCategory ? new URLSearchParams({ category: initialCategory }).toString() : "");
  const [filtersOpen, setFiltersOpen] = useState(Boolean(initialCategory));
  const [formKey, setFormKey] = useState(0);
  const [filterError, setFilterError] = useState("");
  const [selected, setSelected] = useState<TicketEvent | null>(null);
  const events = useResource<TicketEvent[]>(search ? "/events/search?" + search : "/events");

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilterError("");
    const form = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    try {
      for (const field of ["name", "venue", "category"]) {
        const value = String(form.get(field) ?? "").trim();
        if (value) params.set(field, value);
      }
      const from = String(form.get("from") ?? "");
      const to = String(form.get("to") ?? "");
      if (from && to && from > to) throw new Error("The end date must be on or after the start date.");
      if (from) params.set("from", new Date(from + "T00:00:00").toISOString());
      if (to) params.set("to", new Date(to + "T23:59:59.999").toISOString());
      const min = String(form.get("min") ?? "");
      const max = String(form.get("max") ?? "");
      const minimum = min ? toMinorUnits(min) : undefined;
      const maximum = max ? toMinorUnits(max) : undefined;
      if (minimum !== undefined && maximum !== undefined && minimum > maximum) throw new Error("The maximum price must be at least the minimum price.");
      if (minimum !== undefined) params.set("minPriceCents", String(minimum));
      if (maximum !== undefined) params.set("maxPriceCents", String(maximum));
      setSearch(params.toString());
    } catch (error) { setFilterError(errorText(error)); }
  }

  function clearFilters() {
    if (initialCategory) window.location.hash = "discover";
    setSearch("");
    setFilterError("");
    setFormKey((key) => key + 1);
  }

  return <section className="shell section">
    <div className="page-head"><p className="eyebrow">The events calendar</p><h1>Discover events<span>.</span></h1>
      <p className="muted">Find something worth going out for.</p></div>
    <form className="panel filters" key={formKey} onSubmit={applyFilters} aria-label="Search events">
      <div className="search-bar">
        <label className="search-field"><Search size={19} /><span className="sr-only">Event name</span><input name="name" placeholder="Search event name" /></label>
        <button type="button" className="button button-quiet filter-toggle" aria-expanded={filtersOpen} aria-controls="advanced-filters"
          onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={17} />Filters</button>
        <button className="button button-primary">Search<ArrowRight size={16} /></button>
      </div>
      <div id="advanced-filters" className="filter-grid" hidden={!filtersOpen}>
        <label>Venue<input name="venue" placeholder="e.g. Main Hall" /></label>
        <label>Category<input name="category" defaultValue={formKey === 0 ? initialCategory : ""} placeholder="e.g. Music" /></label>
        <label>From date<input name="from" type="date" /></label>
        <label>To date<input name="to" type="date" /></label>
        <label>Minimum price (₹)<input name="min" type="number" min="0" step=".01" placeholder="0" /></label>
        <label>Maximum price (₹)<input name="max" type="number" min="0" step=".01" placeholder="Any" /></label>
      </div>
      {filterError && <p className="form-error" role="alert">{filterError}</p>}
    </form>
    <div className="results-head"><h2>{search ? "Search results" : "Upcoming events"}</h2>
      {events.data && <span className="muted" aria-live="polite">{events.data.length} {events.data.length === 1 ? "event" : "events"}</span>}
      {search && <button className="button button-small button-quiet" type="button" onClick={clearFilters}>Clear filters</button>}</div>
    {events.loading ? <Skeletons label="Loading events" /> : events.error ?
      <Empty title="Couldn't load events" description={events.error} error><button className="button" type="button" onClick={events.refresh}>Try again</button></Empty> :
      !events.data?.length ? <Empty title={search ? "No matching events" : "No upcoming events yet"}
        description={search ? "Change your filters to see more events." : "New events will appear here when an organiser adds them."}>
        {search && <button className="button" type="button" onClick={clearFilters}>Clear filters</button>}
      </Empty> :
      <div className="event-grid">
        {events.data.map((event) => <EventCard key={event.id} event={event}
          onBook={() => { if (!session) onSignIn(); else setSelected(event); }} />)}
      </div>}
    {selected && session && <BookingDialog event={selected} session={session} notify={notify}
      onClose={() => setSelected(null)} refresh={events.refresh} />}
  </section>;
}

function EventCard({ event, onBook }: { event: TicketEvent; onBook: () => void }) {
  const started = Date.parse(event.startsAt) <= Date.now();
  return <article className="event-card">
    <div className="event-picture"><img src={"/art/" + artFor(event.category ?? "") + ".svg"} alt="" loading="lazy" />
      <span className="picture-tag">{event.category || "Live event"}</span></div>
    <div className="event-copy">
      <h3>{event.name || "Untitled event"}</h3>
      <p className="event-meta"><CalendarDays size={16} />{eventDate(event.startsAt)}</p>
      <p className="event-meta"><MapPin size={16} />{event.venue || "Venue to be announced"}</p>
      <div className="event-card-footer">
        <div><strong>{money(event.priceCents)}</strong><small>{started ? "Event started" : event.seats > 0 ? event.seats + " available" : "Sold out"}</small></div>
        <button className="button button-small button-primary" type="button" disabled={started || event.seats < 1}
          aria-label={started || event.seats < 1 ? undefined : "Book tickets for " + event.name} onClick={onBook}>
          {started ? "Started" : event.seats > 0 ? "Book tickets" : "Sold out"}</button>
      </div>
    </div>
  </article>;
}

function BookingDialog({ event, session, notify, onClose, refresh }: {
  event: TicketEvent; session: Session; notify: Notice; onClose: () => void; refresh: () => void;
}) {
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tickets = Number(quantity);
  const valid = Number.isSafeInteger(tickets) && tickets >= 1 && tickets <= event.seats;

  async function confirm(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    setError("");
    try {
      await api("/events/" + event.id + "/book", { method: "POST", token: session.token, body: { tickets } });
      notify(tickets === 1 ? "Ticket booked. Find it in My bookings." : tickets + " tickets booked. Find them in My bookings.");
      refresh();
      onClose();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        notify(cause.message + ". Availability is being refreshed.", "error");
        refresh();
        onClose();
      } else { setError(errorText(cause)); setBusy(false); }
    }
  }

  return <Dialog title="Book tickets" description={event.name + " · " + eventDate(event.startsAt)} onClose={() => { if (!busy) onClose(); }}>
    <form className="stack form" onSubmit={confirm}>
      <div className="quantity-line">
        <div><strong>Tickets</strong><p className="muted">{event.seats} available · {money(event.priceCents)} each</p></div>
        <div className="quantity">
          <button type="button" className="icon-button" aria-label="Remove one ticket" disabled={busy || tickets <= 1}
            onClick={() => setQuantity(String(Math.max(1, tickets - 1)))}><Minus size={17} /></button>
          <input aria-label="Ticket quantity" value={quantity} type="number" min="1" max={event.seats} step="1" required
            onChange={(e) => setQuantity(e.target.value)} disabled={busy} />
          <button type="button" className="icon-button" aria-label="Add one ticket" disabled={busy || tickets >= event.seats}
            onClick={() => setQuantity(String(Math.min(event.seats, tickets + 1)))}><Plus size={17} /></button>
        </div>
      </div>
      <div className="dialog-total"><span>Booking total</span><strong>{valid ? money(event.priceCents * tickets) : "—"}</strong></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary button-wide" disabled={!valid || busy}><Ticket size={18} />{busy ? "Booking…" : "Confirm booking"}</button>
    </form>
  </Dialog>;
}
