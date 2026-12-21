import { type NextRequest, NextResponse } from "next/server";

/**
 * Thin server-side proxy to Cal.com API v2.
 *
 * Why a proxy instead of calling api.cal.com from the browser:
 *  - an optional CAL_API_KEY stays on the server
 *  - each endpoint gets the `cal-api-version` header it needs, in one place
 *  - only the three routes the Booker uses are reachable (allowlist)
 */

const CAL_API_URL = process.env.CAL_API_URL ?? "https://api.cal.com/v2";

// Each API v2 endpoint is versioned separately. Omitting the header silently
// falls back to an older version, so pin it here.
const ROUTES: Record<string, { method: "GET" | "POST"; version: string }> = {
  "event-types": { method: "GET", version: "2026-06-12" },
  slots: { method: "GET", version: "2024-09-04" },
  bookings: { method: "POST", version: "2026-02-25" },
};

const DEMO_MODE = process.env.CAL_DEMO_MODE === "true";

async function proxy(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path } = await ctx.params;
  const key = path.join("/");
  const route = ROUTES[key];

  if (!route || route.method !== req.method) {
    return NextResponse.json(
      { status: "error", error: { message: `Not allowed: ${req.method} /${key}` } },
      { status: 404 },
    );
  }

  // Demo mode: let people click through the whole flow without putting a
  // real meeting on someone's calendar.
  if (DEMO_MODE && key === "bookings") {
    const body = await req.json();
    return NextResponse.json(
      {
        status: "success",
        data: {
          uid: `demo-${crypto.randomUUID().slice(0, 8)}`,
          status: "accepted",
          start: body.start,
          attendees: [body.attendee],
          demo: true,
        },
      },
      { status: 201 },
    );
  }

  const headers: Record<string, string> = {
    "cal-api-version": route.version,
    "content-type": "application/json",
  };
  if (process.env.CAL_API_KEY) {
    headers.authorization = `Bearer ${process.env.CAL_API_KEY}`;
  }

  const upstream = await fetch(`${CAL_API_URL}/${key}${req.nextUrl.search}`, {
    method: route.method,
    headers,
    body: route.method === "POST" ? await req.text() : undefined,
    cache: "no-store",
  });

  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "content-type": "application/json" },
  });
}

export { proxy as GET, proxy as POST };
