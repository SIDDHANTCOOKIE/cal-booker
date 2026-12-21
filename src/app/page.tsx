import { Booker } from "@/components/cal/booker";

// Pick the calendar with ?user=<username>&event=<slug>, or set defaults in .env.local
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; event?: string }>;
}) {
  const { user, event } = await searchParams;
  const username = user ?? process.env.CAL_DEMO_USERNAME ?? "";
  const eventTypeSlug = event ?? process.env.CAL_DEMO_EVENT_SLUG ?? "";
  const demoMode = process.env.CAL_DEMO_MODE === "true";

  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col gap-6 px-4 py-10 sm:py-16">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-muted-foreground text-xs uppercase tracking-wider">
          Cal.com API v2 · coss ui
        </p>
        <h1 className="font-heading font-semibold text-2xl sm:text-3xl">
          A copy-paste booking component
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          One React component plus a small proxy route. No <code>@calcom/atoms</code>, no
          OAuth client: it reads public availability from API v2 and books into any Cal.com event
          type.
        </p>
        {demoMode && (
          <p className="w-fit rounded-md bg-warning/10 px-2 py-1 text-warning-foreground text-xs">
            Demo mode: bookings are simulated and nothing reaches the host&apos;s calendar.
          </p>
        )}
      </header>

      {username && eventTypeSlug ? (
        <Booker username={username} eventTypeSlug={eventTypeSlug} />
      ) : (
        <p className="text-muted-foreground">
          Add <code>?user=&lt;cal-username&gt;&amp;event=&lt;event-slug&gt;</code> to the URL, or
          set <code>CAL_DEMO_USERNAME</code> and <code>CAL_DEMO_EVENT_SLUG</code>.
        </p>
      )}

      <footer className="text-muted-foreground text-xs">
        Source: <code>src/components/cal/booker.tsx</code> ·{" "}
        <code>src/app/api/cal/[...path]/route.ts</code>
      </footer>
    </main>
  );
}
