import express from "express";
import type { NextFunction, Request, Response } from "express";
import type { DatabaseSync } from "node:sqlite";
import { issueAuthToken } from "./auth/authTokens.ts";
import { loginUser } from "./auth/loginUser.ts";
import { registerUser } from "./auth/registerUser.ts";
import { requireAdmin, requireAuth } from "./auth/requireAuth.ts";
import { bookTickets } from "./bookings/bookTickets.ts";
import { cancelBooking } from "./bookings/cancelBooking.ts";
import { listBookings } from "./bookings/listBookings.ts";
import { listEventBookings } from "./bookings/listEventBookings.ts";
import { listAdminEvents } from "./events/listAdminEvents.ts";
import { createEvent, readEventDetails, readEventInput } from "./events/createEvent.ts";
import { addEventSeats, deleteEvent, updateEvent } from "./events/manageEvents.ts";
import { findEvents, readEventFilters } from "./events/findEvents.ts";

function readCredentials(body: unknown): { email: string; password: string } | null {
  if (typeof body !== "object" || body === null) return null;
  const { email, password } = body as Record<string, unknown>;
  if (
    typeof email !== "string" || email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" || password.length === 0 || password.length > 1024
  ) {
    return null;
  }
  return { email, password };
}

function readEventId(value: string): number | null {
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(id) ? id : null;
}

export function createApp(db: DatabaseSync) {
  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.post("/api/auth/register", function (request, response) {
    const credentials = readCredentials(request.body);
    if (!credentials) {
      response.status(400).json({ error: "A valid email and password are required" });
      return;
    }

    try {
      response.status(201).json(registerUser(db, credentials));
    } catch (error) {
      if (error instanceof Error && error.message === "User with this email already exists") {
        response.status(409).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  app.post("/api/auth/login", function (request, response) {
    const credentials = readCredentials(request.body);
    if (!credentials) {
      response.status(400).json({ error: "A valid email and password are required" });
      return;
    }

    try {
      const user = loginUser(db, credentials);
      const token = issueAuthToken(db, user.id);
      response.set("Cache-Control", "no-store").json({ token, user });
    } catch (error) {
      if (error instanceof Error && error.message === "Invalid email or password") {
        response.status(401).json({ error: error.message });
        return;
      }
      throw error;
    }
  });

  app.get("/api/events", function (_request, response) {
    response.json(findEvents(db));
  });

  app.get("/api/events/search", function (request, response) {
    const filters = readEventFilters(request.query);
    if (!filters) {
      response.status(400).json({ error: "Invalid event filters" });
      return;
    }

    response.json(findEvents(db, filters));
  });

  app.post("/api/events", requireAuth(db), requireAdmin, function (request, response) {
    const input = readEventInput(request.body);
    if (!input) {
      response.status(400).json({ error: "Invalid event details" });
      return;
    }

    const event = createEvent(db, input);
    if (!event) {
      response.status(409).json({ error: "Event code already exists" });
      return;
    }

    response.status(201).json(event);
  });

  app.get("/api/admin/events", requireAuth(db), requireAdmin, function (_request, response) {
    response.set("Cache-Control", "no-store").json(listAdminEvents(db));
  });

  app.get("/api/events/:id/bookings", requireAuth(db), requireAdmin, function (request, response) {
    const id = readEventId(request.params.id);
    if (id === null) {
      response.status(400).json({ error: "Event ID must be a positive integer" });
      return;
    }

    const bookings = listEventBookings(db, id);
    if (bookings === null) {
      response.status(404).json({ error: "Event not found" });
      return;
    }

    response.set("Cache-Control", "no-store").json(bookings);
  });

  app.put("/api/events/:id", requireAuth(db), requireAdmin, function (request, response) {
    const id = readEventId(request.params.id);
    const details = readEventDetails(request.body);
    if (id === null || !details) {
      response.status(400).json({ error: "Invalid event ID or details" });
      return;
    }

    const result = updateEvent(db, id, details);
    if (result.status === "missing") {
      response.status(404).json({ error: "Event not found" });
    } else if (result.status === "conflict") {
      response.status(409).json({ error: "Event code already exists" });
    } else {
      response.json(result.event);
    }
  });

  app.delete("/api/events/:id", requireAuth(db), requireAdmin, function (request, response) {
    const id = readEventId(request.params.id);
    if (id === null) {
      response.status(400).json({ error: "Event ID must be a positive integer" });
      return;
    }

    const result = deleteEvent(db, id);
    if (result === "missing") {
      response.status(404).json({ error: "Event not found" });
    } else if (result === "conflict") {
      response.status(409).json({ error: "Cannot delete an event with booking history" });
    } else {
      response.status(204).end();
    }
  });

  app.post("/api/events/:id/add-seats", requireAuth(db), requireAdmin, function (request, response) {
    const id = readEventId(request.params.id);
    const seats: unknown = request.body?.seats;
    if (id === null || typeof seats !== "number" || !Number.isSafeInteger(seats) || seats < 1) {
      response.status(400).json({ error: "A valid event ID and a positive whole number of seats are required" });
      return;
    }

    const result = addEventSeats(db, id, seats);
    if (result.status === "missing") {
      response.status(404).json({ error: "Event not found" });
    } else if (result.status === "conflict") {
      response.status(409).json({ error: "The resulting seat count is too large" });
    } else {
      response.json(result.event);
    }
  });

  app.post("/api/events/:id/book", requireAuth(db), function (request, response) {
    const id = request.params.id;
    const eventId = Number(id);
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(eventId)) {
      response.status(400).json({ error: "Event ID must be a positive integer" });
      return;
    }

    const tickets: unknown = request.body?.tickets;
    if (typeof tickets !== "number" || !Number.isSafeInteger(tickets) || tickets < 1) {
      response.status(400).json({ error: "Quantity must be a positive integer" });
      return;
    }

    const { userId } = response.locals.auth;
    try {
      const booking = bookTickets(db, userId, eventId, tickets);
      response.status(201).json(booking);
    } catch (error) {
      if (error instanceof Error) {
        switch (error.message) {
          case "Event not found":
            response.status(404).json({ error: error.message });
            return;
          case "Event has already started":
          case "Not enough seats available":
            response.status(409).json({ error: error.message });
            return;
          case "Tickets are limited to 5 only":
            response.status(400).json({error : error.message});
            return;
        }
      }
      throw error;
    }
  });

  app.get("/api/bookings/me", requireAuth(db), function (_request, response) {
    const { userId } = response.locals.auth;
    response.set("Cache-Control", "no-store").json(listBookings(db, userId));
  });

  app.post("/api/bookings/:id/cancel", requireAuth(db), function (request, response) {
    const id = request.params.id;
    const bookingId = Number(id);
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(bookingId)) {
      response.status(400).json({ error: "Booking ID must be a positive integer" });
      return;
    }

    const { userId } = response.locals.auth;
    try {
      response.json(cancelBooking(db, userId, bookingId));
    } catch (error) {
      if (error instanceof Error) {
        switch (error.message) {
          case "Booking not found":
            response.status(404).json({ error: error.message });
            return;
          case "Booking not found or user does not have permission to cancel this booking":
            response.status(403).json({ error: "You cannot cancel this booking" });
            return;
          case "Booking is already cancelled":
          case "Event has already started, cannot cancel booking":
            response.status(409).json({ error: error.message });
            return;
        }
      }
      throw error;
    }
  });

  app.use(function (error: unknown, _request: Request, response: Response, next: NextFunction) {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof Error && "status" in error) {
      if (error.status === 400) {
        response.status(400).json({ error: "Invalid JSON request body" });
        return;
      }
      if (error.status === 413) {
        response.status(413).json({ error: "Request body is too large" });
        return;
      }
    }
    response.status(500).json({ error: "Internal server error" });
  });

  return app;
}
