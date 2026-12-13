import { BarChart3, CalendarDays, Coins, LayoutGrid, Ticket } from "lucide-react";
import { money } from "./api";
import type { TicketEvent } from "./api";

export type AdminEvent = TicketEvent & { ticketsBooked: number; bookingCount: number; bookedValueCents: number };
export type AdminEvents = { upcoming: AdminEvent[]; past: AdminEvent[] };

export function AdminAnalytics({ overview }: { overview: AdminEvents }) {
  const all = [...overview.upcoming, ...overview.past];
  const booked = all.reduce((total, event) => total + event.ticketsBooked, 0);
  const value = all.reduce((total, event) => total + event.bookedValueCents, 0);
  const inventory = overview.upcoming.reduce((total, event) => total + event.seats, 0);
  const leaders = all.filter((event) => event.ticketsBooked > 0).sort((a, b) => b.ticketsBooked - a.ticketsBooked).slice(0, 5);
  const highest = leaders[0]?.ticketsBooked || 1;
  const stats = [
    { title: "Upcoming events", value: overview.upcoming.length, description: overview.past.length + (overview.past.length === 1 ? " past event" : " past events"), icon: CalendarDays },
    { title: "Available tickets", value: inventory, description: "Upcoming events only", icon: LayoutGrid },
    { title: "Confirmed tickets", value: booked, description: "Across all events", icon: Ticket },
    { title: "Confirmed booking value", value: money(value), description: "Cancelled bookings excluded", icon: Coins },
  ];
  return <section className="admin-overview" aria-labelledby="overview-title">
    <div className="dashboard-title"><div><p className="eyebrow">At a glance</p><h2 id="overview-title">Booking overview</h2></div>
      <span className="muted">Based on confirmed bookings</span></div>
    <div className="admin-stats">
      {stats.map(({ title, value: total, description, icon: Icon }) => <article className="panel stat" key={title}>
        <div className="stat-label"><span className="stat-icon"><Icon size={18} /></span><h3>{title}</h3></div>
        <strong>{total}</strong><span className="muted">{description}</span>
      </article>)}
    </div>
    <div className="panel ranking">
      <div className="ranking-heading"><h3><BarChart3 size={21} />Top booked events</h3><span className="muted">Confirmed tickets</span></div>
      {leaders.length ? <ol className="ranking-list">
        {leaders.map((event) => <li key={event.id}>
          <span className="ranking-name">{event.name || "Event " + event.id}</span>
          <div className="ranking-track" aria-hidden="true"><div style={{ width: (event.ticketsBooked / highest * 100) + "%" }} /></div>
          <strong>{event.ticketsBooked}</strong>
        </li>)}
      </ol> : <p className="muted ranking-empty">Your most-booked events will appear here once tickets are confirmed.</p>}
    </div>
  </section>;
}
