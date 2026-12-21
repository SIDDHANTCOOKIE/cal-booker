# cal-booker

A copy-paste Cal.com booking component built on **API v2** and **[coss ui](https://coss.com/ui)**.

**Live demo:** [cal-booker.vercel.app](https://cal-booker.vercel.app) (demo mode: bookings are simulated)

![The Booker showing event info, a calendar with only bookable days enabled, and time slots](docs/screenshot.png)

```tsx
<Booker username="your-cal-username" eventTypeSlug="30min" />
```

It shows the event info, a month calendar with only bookable days enabled, time slots (12h/24h, any time zone), an attendee form, and a confirmation. It works with any public Cal.com event type, and you don't need an OAuth client or the platform plan.

## Why

`@calcom/atoms` is in maintenance mode, and Cal.com has said the next generation of atoms will be copy-paste components built on coss ui and API v2. This repo is a working attempt at the first one, the Booker.

## Install into your app

Requires Next.js (App Router) + Tailwind v4 with coss ui set up (`npx shadcn@latest init @coss/style`).

```bash
npx shadcn@latest add https://raw.githubusercontent.com/SIDDHANTCOOKIE/cal-booker/main/public/r/cal-booker.json
```

This adds three files and pulls in the coss ui components they use:

| File | What it does |
| --- | --- |
| `components/cal/booker.tsx` | The component |
| `lib/cal.ts` | Typed client for the 3 endpoints + date helpers (no date library) |
| `app/api/cal/[...path]/route.ts` | Server proxy to API v2 |

## Props

| Prop | Type | Default |
| --- | --- | --- |
| `username` | `string` | required |
| `eventTypeSlug` | `string` | required |
| `apiPath` | `string` | `"/api/cal"` |
| `defaultTimeZone` | `string` | browser time zone |
| `defaultAttendee` | `{ name?, email? }` | — |
| `metadata` | `Record<string, string>` | — (stored on the booking) |
| `onBookingSuccess` | `(booking) => void` | — |
| `className` | `string` | — |

## How it talks to API v2

| Step | Endpoint | `cal-api-version` |
| --- | --- | --- |
| Event info | `GET /v2/event-types?username=&eventSlug=` | `2026-06-12` |
| Availability | `GET /v2/slots?username=&eventTypeSlug=&start=&end=&timeZone=` | `2024-09-04` |
| Book | `POST /v2/bookings` | `2026-02-25` |

Each endpoint is versioned on its own, and leaving the header off quietly falls back to an older version. The proxy pins the versions in one place, keeps an optional `CAL_API_KEY` off the client, and allows only these three routes. Slots are fetched one month at a time and refetched when the month, time zone or duration changes.

## Environment

```bash
CAL_API_URL=https://api.cal.com/v2   # optional, e.g. a self-hosted instance
CAL_API_KEY=                          # optional
CAL_DEMO_MODE=true                    # simulate bookings (nothing reaches the host's calendar)
CAL_DEMO_USERNAME=                    # defaults for the demo page
CAL_DEMO_EVENT_SLUG=
```

## Run the demo

```bash
npm install
cp .env.example .env.local   # fill in your own Cal.com username + event slug
npm run dev                  # http://localhost:3000  (or ?user=<username>&event=<slug>)
```

## Not done yet

- Custom booking questions (only name, email and notes for now)
- Team / collective event types (`teamSlug`), seated events, rescheduling
- Dark mode pass, i18n of labels
- Tests beyond the Playwright run-through
