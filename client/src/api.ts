import { useEffect, useState } from "react";

export type Account = { id: number; email: string; role: "user" | "admin" };
export type Session = { token: string; user: Account };
export type EventDetails = { code: string; name: string; venue: string; category: string; startsAt: string; priceCents: number };
export type TicketEvent = EventDetails & { id: number; seats: number };
export type Booking = {
  id: number; eventId: number; eventName: string | null; eventStartsAt: string;
  eventVenue: string | null; quantity: number; totalPriceCents: number;
  status: "confirmed" | "cancelled"; bookedAt: string;
};
export type Notice = (text: string, kind?: "success" | "error") => void;

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T>(path: string, options: {
  method?: string; body?: unknown; token?: string; signal?: AbortSignal;
} = {}): Promise<T> {
  const { method = "GET", body, token, signal } = options;
  const headers = new Headers();
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", "Bearer " + token);
  let response: Response;
  try {
    response = await fetch("/api" + path, {
      method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError("Can't reach the booking server. Check that it is running and try again.", 0);
  }

  if (response.status === 204) return undefined as T;
  const isJson = response.headers.get("content-type")?.includes("application/json");
  const value = isJson ? await response.json() : null;
  if (!response.ok || !isJson) {
    if (token && response.status === 401) window.dispatchEvent(new Event("ticketline:session-expired"));
    const message = typeof value?.error === "string" ? value.error :
      "The booking server couldn't complete that request. Please try again.";
    throw new ApiError(message, response.status);
  }
  return value as T;
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function useResource<T>(path: string, token?: string) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  const key = path + ":" + revision + ":" + (token ?? "");
  useEffect(function () {
    const controller = new AbortController();
    api<T>(path, { token, signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ key, data }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ key, error: errorText(error) }); },
    );
    return () => controller.abort();
  }, [key, path, token]);
  return {
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    loading: result?.key !== key,
    refresh: () => setRevision((value) => value + 1),
  };
}

const priceFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
export const money = (minor: number) => priceFormat.format(minor / 100);
export const eventDate = (iso: string) => dateFormat.format(new Date(iso));

export function toMinorUnits(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error("Enter a valid amount (up to two decimal places).");
  const [whole, fraction = ""] = value.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) throw new Error("That amount is too large.");
  return minor;
}
