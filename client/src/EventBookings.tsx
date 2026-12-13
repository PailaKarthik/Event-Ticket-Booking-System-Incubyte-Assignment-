import { CalendarDays, Ticket, Users } from "lucide-react";
import { eventDate, money, useResource } from "./api";
import type { Session, TicketEvent } from "./api";
import { Dialog, Empty, Skeletons } from "./ui";

type EventBooking = {
  id: number; customerEmail: string | null; quantity: number;
  totalPriceCents: number; status: "confirmed" | "cancelled"; bookedAt: string;
};

export function EventBookings({ event, session, onClose }: {
  event: TicketEvent; session: Session; onClose: () => void;
}) {
  const roster = useResource<EventBooking[]>("/events/" + event.id + "/bookings", session.token);
  const confirmed = roster.data?.filter((booking) => booking.status === "confirmed") ?? [];
  const total = confirmed.reduce((sum, booking) => sum + booking.quantity, 0);
  return <Dialog title="Event bookings" description={event.name + " · " + event.code} onClose={onClose}>
    <div className="roster">
      {roster.loading ? <Skeletons label="Loading event bookings" rows /> : roster.error ?
        <Empty error title="Couldn't load bookings" description={roster.error}><button className="button button-small" onClick={roster.refresh}>Try again</button></Empty> :
        !roster.data?.length ? <Empty title="No bookings for this event yet" description="Buyers will appear here once they book tickets." /> :
        <>
          <div className="roster-summary"><Users size={17} /><span>{confirmed.length} confirmed {confirmed.length === 1 ? "booking" : "bookings"}</span><span>{total} confirmed {total === 1 ? "ticket" : "tickets"}</span></div>
          <ul className="roster-list">
            {roster.data.map((booking) => <li className="roster-row" key={booking.id}>
              <div className="roster-customer"><strong>{booking.customerEmail ?? "Email unavailable"}</strong>
                <span className={"status " + booking.status}>{booking.status}</span></div>
              <p className="event-meta"><CalendarDays size={15} />Booked {eventDate(booking.bookedAt)}</p>
              <p className="event-meta"><Ticket size={15} />#{booking.id} · {booking.quantity} {booking.quantity === 1 ? "ticket" : "tickets"} · {money(booking.totalPriceCents)} booking total</p>
            </li>)}
          </ul>
        </>}
    </div>
  </Dialog>;
}
