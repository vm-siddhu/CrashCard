import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

export function IncidentEventsList({ events, relatedEvents = [] }) {
  const [selectedId, setSelectedId] = useState(events?.[0]?.id || null);

  useEffect(() => {
    setSelectedId(events?.[0]?.id || null);
  }, [events]);

  if (!events || events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-sm text-[var(--muted-foreground)]">
        No sample events recorded for this incident yet.
      </div>
    );
  }

  const activeEvent = events.find((ev) => ev.id === selectedId) || events[0];
  const chainSiblings = activeEvent?.requestId
    ? relatedEvents.filter((ev) => ev.requestId === activeEvent.requestId)
    : [];

  return (
    <div className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <h2 className="text-sm font-semibold">
        Clickable event chain ({events.length} sample event{events.length === 1 ? "" : "s"}, max 20)
      </h2>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <ul className="space-y-2 lg:col-span-5">
          {events.map((ev) => {
            const isActive = ev.id === activeEvent.id;
            return (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(ev.id)}
                  className={`w-full rounded-lg border p-2.5 text-left text-xs ${
                    isActive
                      ? "border-[var(--accent)] bg-[var(--muted)]"
                      : "border-[var(--border)] hover:border-[var(--accent)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[var(--muted-foreground)]">
                    <span>{new Date(ev.occurredAt).toLocaleString()}</span>
                    {ev.requestId && <span>req: {ev.requestId}</span>}
                  </div>
                  <p className="mt-1 truncate font-medium">{ev.message}</p>
                </button>
              </li>
            );
          })}
        </ul>

        <div className="space-y-3 lg:col-span-7">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--muted-foreground)]">
              <span>{new Date(activeEvent.occurredAt).toLocaleString()}</span>
              {activeEvent.requestId && <span>requestId: {activeEvent.requestId}</span>}
            </div>
            <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs text-[var(--foreground)]">
              {activeEvent.message}
              {activeEvent.stack ? `\n${activeEvent.stack}` : ""}
            </pre>
          </div>

          {chainSiblings.length > 1 && (
            <div className="rounded-lg border border-[var(--border)] p-3 text-xs">
              <p className="font-semibold">Events sharing request_id &ldquo;{activeEvent.requestId}&rdquo;:</p>
              <ul className="mt-2 space-y-1.5">
                {chainSiblings.map((ev) => (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/incidents/${ev.incidentId}`} className="truncate text-[var(--accent)] hover:underline">
                      {new Date(ev.occurredAt).toLocaleTimeString()} — {ev.message}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
