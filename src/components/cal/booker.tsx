"use client";

/**
 * <Booker /> — a copy-paste Cal.com booking component built on coss ui + Cal.com API v2.
 *
 *   <Booker username="rick" eventTypeSlug="15min" />
 *
 * Flow: load event type -> pick a day -> pick a time -> enter details -> booked.
 * Talks to API v2 through a small proxy route (default `/api/cal`), see
 * `app/api/cal/[...path]/route.ts`.
 */

import {
  ArrowLeftIcon,
  CalendarCheck2Icon,
  CalendarIcon,
  ClockIcon,
  GlobeIcon,
  VideoIcon,
} from "lucide-react";
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  type CalBooking,
  type CalEventType,
  type CalSlotsByDate,
  createBooking,
  formatLongDate,
  formatTime,
  fromDateKey,
  getEventType,
  getSlots,
  monthRange,
  toDateKey,
} from "@/lib/cal";
import { cn } from "@/lib/utils";

export type BookerProps = {
  /** Cal.com username that owns the event type */
  username: string;
  /** Event type slug, e.g. "15min" */
  eventTypeSlug: string;
  /** Where the API v2 proxy is mounted. Default: "/api/cal" */
  apiPath?: string;
  /** Initial time zone. Default: the visitor's browser time zone */
  defaultTimeZone?: string;
  /** Prefill the attendee form (e.g. from your own app's session) */
  defaultAttendee?: { name?: string; email?: string };
  /** Extra metadata stored on the booking (max 50 keys) */
  metadata?: Record<string, string>;
  onBookingSuccess?: (booking: CalBooking) => void;
  className?: string;
};

type Step = "pick" | "details" | "done";

// Browsers still report some legacy IANA aliases; show people the current names.
const TZ_ALIASES: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Europe/Kiev": "Europe/Kyiv",
  "Asia/Rangoon": "Asia/Yangon",
};
const normalizeTz = (tz: string) => TZ_ALIASES[tz] ?? tz;

const LOCATION_LABELS: Record<string, string> = {
  "cal-video": "Cal Video",
  "google-meet": "Google Meet",
  zoom: "Zoom",
};

export function Booker({
  username,
  eventTypeSlug,
  apiPath = "/api/cal",
  defaultTimeZone,
  defaultAttendee,
  metadata,
  onBookingSuccess,
  className,
}: BookerProps) {
  const [timeZone, setTimeZone] = React.useState(
    () => normalizeTz(defaultTimeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  const [hour12, setHour12] = React.useState(true);

  const [eventType, setEventType] = React.useState<CalEventType | null>(null);
  const [duration, setDuration] = React.useState<number | undefined>();
  const [month, setMonth] = React.useState(() => new Date());
  const [slots, setSlots] = React.useState<CalSlotsByDate>({});
  const [slotsLoading, setSlotsLoading] = React.useState(true);
  const [selectedDay, setSelectedDay] = React.useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = React.useState<string | null>(null);

  const [step, setStep] = React.useState<Step>("pick");
  const [submitting, setSubmitting] = React.useState(false);
  const [booking, setBooking] = React.useState<CalBooking | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // 1. Event type
  React.useEffect(() => {
    let cancelled = false;
    setError(null);
    getEventType(apiPath, username, eventTypeSlug)
      .then((et) => {
        if (cancelled) return;
        setEventType(et);
        setDuration(et.lengthInMinutes);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [apiPath, username, eventTypeSlug]);

  // 2. Slots for the month on screen (refetch on month / time zone / duration change)
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;
  React.useEffect(() => {
    if (!eventType) return;
    let cancelled = false;
    setSlotsLoading(true);
    const { start, end } = monthRange(month);
    getSlots(apiPath, {
      username,
      eventTypeSlug,
      start,
      end,
      timeZone,
      duration: eventType.lengthInMinutesOptions?.length ? duration : undefined,
    })
      .then((data) => {
        if (cancelled) return;
        setSlots(data);
        // Keep the chosen day if it still has slots, otherwise jump to the first open day.
        setSelectedDay((current) => {
          if (current && data[current]?.length) return current;
          const first = Object.keys(data).sort().find((k) => data[k].length);
          return first ?? null;
        });
      })
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setSlotsLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiPath, username, eventTypeSlug, eventType, monthKey, timeZone, duration]);

  const daySlots = selectedDay ? (slots[selectedDay] ?? []) : [];
  const host = eventType?.users?.[0];
  const showNotes = !eventType?.bookingFields?.some(
    (f) => (f.slug ?? f.name) === "notes" && f.hidden,
  );
  const location = eventType?.locations?.[0];
  const locationLabel = location
    ? (LOCATION_LABELS[location.integration ?? ""] ?? location.integration ?? location.type)
    : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!eventType || !selectedSlot) return;
    const form = new FormData(e.currentTarget);
    const notes = String(form.get("notes") ?? "").trim();
    setSubmitting(true);
    setError(null);
    try {
      const result = await createBooking(apiPath, {
        eventTypeId: eventType.id,
        start: new Date(selectedSlot).toISOString(),
        lengthInMinutes: eventType.lengthInMinutesOptions?.length ? duration : undefined,
        attendee: {
          name: String(form.get("name")),
          email: String(form.get("email")),
          timeZone,
        },
        bookingFieldsResponses: notes ? { notes } : undefined,
        metadata,
      });
      setBooking(result);
      setStep("done");
      onBookingSuccess?.(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  /* ---------------- render ---------------- */

  if (error && !eventType) {
    return (
      <Alert variant="error" className={className}>
        <AlertTitle>Couldn&apos;t load this event</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  return (
    <Card
      data-slot="cal-booker"
      className={cn(
        "w-full overflow-hidden md:grid",
        step === "pick" ? "md:grid-cols-[240px_1fr_220px]" : "md:grid-cols-[240px_1fr]",
        className,
      )}
    >
      {/* Event summary */}
      <aside className="flex flex-col gap-4 border-b p-5 md:border-e md:border-b-0">
        {eventType ? (
          <>
            <div className="flex items-center gap-2">
              <Avatar className="size-7">
                {host?.avatarUrl && <AvatarImage src={host.avatarUrl} alt="" />}
                <AvatarFallback>{host?.name?.[0] ?? "?"}</AvatarFallback>
              </Avatar>
              <span className="text-muted-foreground text-sm">{host?.name ?? username}</span>
            </div>
            <h2 className="font-heading font-semibold text-xl">{eventType.title}</h2>
            {eventType.description && (
              <p className="text-muted-foreground text-sm">{eventType.description}</p>
            )}
            <ul className="flex flex-col gap-2.5 text-sm">
              <li className="flex items-center gap-2">
                <ClockIcon className="size-4 opacity-70" />
                {eventType.lengthInMinutesOptions?.length ? (
                  <SegmentedControl size="sm">
                    {eventType.lengthInMinutesOptions.map((m) => (
                      <SegmentedControlItem
                        key={m}
                        data-pressed={m === duration ? "" : undefined}
                        disabled={step !== "pick"}
                        onClick={() => setDuration(m)}
                      >
                        {m}m
                      </SegmentedControlItem>
                    ))}
                  </SegmentedControl>
                ) : (
                  `${eventType.lengthInMinutes} min`
                )}
              </li>
              {locationLabel && (
                <li className="flex items-center gap-2">
                  <VideoIcon className="size-4 opacity-70" />
                  {locationLabel}
                </li>
              )}
              {selectedSlot && step !== "pick" && (
                <li className="flex items-start gap-2">
                  <CalendarIcon className="mt-0.5 size-4 opacity-70" />
                  <span>
                    {formatLongDate(selectedSlot, timeZone)}
                    <br />
                    {formatTime(selectedSlot, timeZone, hour12)}
                  </span>
                </li>
              )}
              <li className="flex items-center gap-2">
                <GlobeIcon className="size-4 shrink-0 opacity-70" />
                <TimeZoneSelect
                  value={timeZone}
                  onChange={setTimeZone}
                  disabled={step === "done"}
                />
              </li>
            </ul>
          </>
        ) : (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-24" />
          </div>
        )}
      </aside>

      {step === "pick" && (
        <>
          {/* Calendar */}
          <div className="flex justify-center border-b p-4 md:border-e md:border-b-0">
            <Calendar
              mode="single"
              month={month}
              onMonthChange={setMonth}
              startMonth={new Date()}
              selected={selectedDay ? fromDateKey(selectedDay) : undefined}
              onSelect={(d) => {
                if (!d) return;
                setSelectedDay(toDateKey(d));
                setSelectedSlot(null);
              }}
              disabled={(d) => slotsLoading || !slots[toDateKey(d)]?.length}
              className="[--cell-size:--spacing(10)]"
            />
          </div>

          {/* Time slots */}
          <div className="flex min-h-72 flex-col">
            <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
              <span className="font-medium text-sm">
                {selectedDay
                  ? new Intl.DateTimeFormat(undefined, {
                      weekday: "short",
                      day: "numeric",
                    }).format(fromDateKey(selectedDay))
                  : " "}
              </span>
              <SegmentedControl size="sm">
                <SegmentedControlItem
                  data-pressed={hour12 ? "" : undefined}
                  onClick={() => setHour12(true)}
                >
                  12h
                </SegmentedControlItem>
                <SegmentedControlItem
                  data-pressed={!hour12 ? "" : undefined}
                  onClick={() => setHour12(false)}
                >
                  24h
                </SegmentedControlItem>
              </SegmentedControl>
            </div>
            <ScrollArea className="h-80 md:h-[360px]">
              <div className="flex flex-col gap-2 px-4 pb-4">
                {slotsLoading ? (
                  Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-9" />)
                ) : daySlots.length === 0 ? (
                  <p className="py-8 text-center text-muted-foreground text-sm">
                    No open times this month. Try the next one.
                  </p>
                ) : (
                  daySlots.map((s) => (
                    <Button
                      key={s.start}
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        setSelectedSlot(s.start);
                        setStep("details");
                      }}
                    >
                      {formatTime(s.start, timeZone, hour12)}
                    </Button>
                  ))
                )}
              </div>
            </ScrollArea>
          </div>
        </>
      )}

      {step === "details" && (
        <form onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
          <Field>
            <FieldLabel>Your name</FieldLabel>
            <Input name="name" required autoComplete="name" defaultValue={defaultAttendee?.name} />
          </Field>
          <Field>
            <FieldLabel>Email address</FieldLabel>
            <Input
              name="email"
              type="email"
              required
              autoComplete="email"
              defaultValue={defaultAttendee?.email}
            />
          </Field>
          {showNotes && (
            <Field>
              <FieldLabel>Additional notes</FieldLabel>
              <Textarea name="notes" placeholder="Anything that will help prepare for the meeting" />
            </Field>
          )}
          {error && (
            <Alert variant="error">
              <AlertTitle>Booking failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="mt-auto flex justify-between gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setStep("pick");
                setError(null);
              }}
            >
              <ArrowLeftIcon /> Back
            </Button>
            <Button type="submit" loading={submitting}>
              Confirm booking
            </Button>
          </div>
        </form>
      )}

      {step === "done" && booking && (
        <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-success/10 text-success-foreground">
            <CalendarCheck2Icon className="size-6" />
          </div>
          <h3 className="font-heading font-semibold text-lg">This meeting is scheduled</h3>
          <p className="max-w-sm text-muted-foreground text-sm">
            {formatLongDate(booking.start, timeZone)} at{" "}
            {formatTime(booking.start, timeZone, hour12)}. A calendar invite is on its way.
          </p>
          <div className="flex items-center gap-2">
            <Badge variant="outline">uid: {booking.uid}</Badge>
            {booking.demo && <Badge variant="warning">demo, not sent</Badge>}
          </div>
        </div>
      )}
    </Card>
  );
}

/* ---------------- time zone picker ---------------- */

function TimeZoneSelect({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (tz: string) => void;
  disabled?: boolean;
}) {
  const zones = React.useMemo(() => {
    const all =
      typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return all.includes(value) ? all : [value, ...all];
  }, [value]);

  return (
    <Select value={value} onValueChange={(v) => v && onChange(v as string)} disabled={disabled}>
      <SelectTrigger size="sm" className="min-w-0 flex-1">
        <SelectValue />
      </SelectTrigger>
      <SelectPopup className="max-h-72">
        {zones.map((z) => (
          <SelectItem key={z} value={z}>
            {z.replaceAll("_", " ")}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}
