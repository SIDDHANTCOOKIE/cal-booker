/**
 * Minimal typed client for the three Cal.com API v2 endpoints a booking flow needs.
 * All calls go through a proxy (default `/api/cal`) so versions and keys live server-side.
 */

export type CalEventType = {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  lengthInMinutes: number;
  lengthInMinutesOptions?: number[] | null;
  locations?: { type: string; integration?: string; address?: string; link?: string }[];
  users?: { name?: string | null; username?: string | null; avatarUrl?: string | null }[];
  bookingFields?: { slug?: string; name?: string; hidden?: boolean; required?: boolean }[];
};

export type CalSlot = { start: string; end?: string };
export type CalSlotsByDate = Record<string, CalSlot[]>;

export type CalBooking = {
  uid: string;
  status: string;
  start: string;
  end?: string;
  title?: string;
  location?: string;
  meetingUrl?: string;
  demo?: boolean;
};

export class CalApiError extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.status !== "success") {
    const message =
      json?.error?.message ?? json?.error?.details?.message ?? `Request failed (${res.status})`;
    throw new CalApiError(message);
  }
  return json.data as T;
}

export async function getEventType(
  apiPath: string,
  username: string,
  eventSlug: string,
): Promise<CalEventType> {
  const q = new URLSearchParams({ username, eventSlug });
  const data = await call<CalEventType[] | CalEventType>(`${apiPath}/event-types?${q}`);
  const eventType = Array.isArray(data) ? data[0] : data;
  if (!eventType) throw new CalApiError("Event type not found");
  return eventType;
}

export async function getSlots(
  apiPath: string,
  params: {
    username: string;
    eventTypeSlug: string;
    start: string; // YYYY-MM-DD
    end: string; // YYYY-MM-DD
    timeZone: string;
    duration?: number;
  },
): Promise<CalSlotsByDate> {
  const q = new URLSearchParams({
    username: params.username,
    eventTypeSlug: params.eventTypeSlug,
    start: params.start,
    end: params.end,
    timeZone: params.timeZone,
  });
  if (params.duration) q.set("duration", String(params.duration));
  return call<CalSlotsByDate>(`${apiPath}/slots?${q}`);
}

export async function createBooking(
  apiPath: string,
  body: {
    eventTypeId: number;
    start: string; // UTC ISO
    lengthInMinutes?: number;
    attendee: { name: string; email: string; timeZone: string; language?: string };
    bookingFieldsResponses?: Record<string, unknown>;
    metadata?: Record<string, string>;
  },
): Promise<CalBooking> {
  const data = await call<CalBooking | CalBooking[]>(`${apiPath}/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return Array.isArray(data) ? data[0] : data;
}

/* ---------- date helpers (no date library needed) ---------- */

export const toDateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const fromDateKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The range of days to ask for when a month is on screen (never before today). */
export function monthRange(month: Date) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  return { start: toDateKey(first < today ? today : first), end: toDateKey(last) };
}

export function formatTime(iso: string, timeZone: string, hour12: boolean) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    hour12,
    timeZone,
  }).format(new Date(iso));
}

export function formatLongDate(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}
