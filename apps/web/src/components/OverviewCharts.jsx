import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

const SEVERITY_ROWS = [
  { key: "fatal", label: "Fatal", colorClass: "bg-red-500" },
  { key: "error", label: "Error", colorClass: "bg-orange-500" },
  { key: "warn", label: "Warn", colorClass: "bg-amber-500" },
  { key: "info", label: "Info", colorClass: "bg-blue-500" }
];

export function OverviewCharts({ timeline, severityBreakdown }) {
  const total =
    Number(severityBreakdown?.fatal || 0) +
    Number(severityBreakdown?.error || 0) +
    Number(severityBreakdown?.warn || 0) +
    Number(severityBreakdown?.info || 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm lg:col-span-8">
        <h2 className="mb-3 text-sm font-semibold">Error Volume Over Time</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timeline} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="bucket"
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={{ stroke: "var(--border)" }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  borderColor: "var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px"
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar dataKey="fatal" name="Fatal" stackId="sev" fill="#ef4444" radius={[0, 0, 0, 0]} />
              <Bar dataKey="error" name="Error" stackId="sev" fill="#f97316" radius={[0, 0, 0, 0]} />
              <Bar dataKey="warn" name="Warn" stackId="sev" fill="#eab308" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm lg:col-span-4">
        <h2 className="mb-4 text-sm font-semibold">Severity Distribution</h2>
        <div className="space-y-4">
          {SEVERITY_ROWS.map((row) => {
            const count = Number(severityBreakdown?.[row.key] || 0);
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={row.key} className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{row.label}</span>
                  <span className="font-mono text-[var(--muted-foreground)]">
                    {count.toLocaleString()} ({pct}%)
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--muted)]">
                  <div
                    className={`h-full rounded-full ${row.colorClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
