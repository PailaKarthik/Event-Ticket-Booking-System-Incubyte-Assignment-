import { useState } from "react";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { api, errorText, eventDate, money, useResource } from "./api";
import type { Booking, Notice, Session } from "./api";
import { Dialog, Empty, Skeletons, Spinner, TextLink } from "./ui";

export function Bookings({ session, notify }: { session: Session; notify: Notice }) {
  const bookings = useResource<Booking[]>("/bookings/me", session.token);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await api("/bookings/" + selected.id + "/cancel", { method: "POST", token: session.token });
      setSelected(null);
      notify("Booking cancelled.");
      bookings.refresh();
    } catch (cause) { setSelected(null); notify(errorText(cause), "error"); bookings.refresh(); }
    finally { setBusy(false); }
  }

  return <section className="shell section">
    <div className="page-head" data-tour="booking-wallet"><p className="eyebrow">Your ticket wallet</p><h1>My bookings<span>.</span></h1>
      <p className="muted">Upcoming plans and your booking history in one place.</p></div>
    {bookings.loading ? <Skeletons label="Loading bookings" rows /> : bookings.error ?
      <Empty title="Couldn't load bookings" description={bookings.error} error><button className="button" type="button" onClick={bookings.refresh}>Try again</button></Empty> :
      !bookings.data?.length ? <Empty title="No bookings yet" description="When you book tickets, they'll appear here."><TextLink href="#discover">Discover events</TextLink></Empty> :
      <div className="stack">
        {bookings.data.map((booking) => {
          const canCancel = booking.status === "confirmed" && Date.parse(booking.eventStartsAt) > Date.now();
          return <article className="panel booking-row" key={booking.id}>
            <div className="booking-icon"><Ticket size={25} /></div>
            <div className="booking-copy">
              <div className="booking-title"><h2>{booking.eventName || "Event " + booking.eventId}</h2><span className={"status " + booking.status}>{booking.status}</span></div>
              <p className="event-meta"><CalendarDays size={16} />{eventDate(booking.eventStartsAt)}</p>
              {booking.eventVenue && <p className="event-meta"><MapPin size={16} />{booking.eventVenue}</p>}
            </div>
            <div className="booking-total"><strong>{money(booking.totalPriceCents)}</strong><span>{booking.quantity} {booking.quantity === 1 ? "ticket" : "tickets"} · #{booking.id}</span></div>
            {canCancel && <button className="button button-small button-quiet" type="button" onClick={() => setSelected(booking)}>Cancel booking</button>}
          </article>;
        })}
      </div>}
    {selected && <Dialog title="Cancel this booking?" description="Your tickets will be released and the booking will stay in your history." onClose={() => { if (!busy) setSelected(null); }}>
      <div className="dialog-actions">
        <button className="button button-quiet" type="button" disabled={busy} onClick={() => setSelected(null)}>Keep tickets</button>
        <button className="button button-danger" type="button" disabled={busy} onClick={cancel} aria-busy={busy}>{busy && <Spinner />}{busy ? "Cancelling…" : "Confirm cancellation"}</button>
      </div>
    </Dialog>}
  </section>;
}
