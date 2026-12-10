import type { TimelineBucket } from "@crashcard/core";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { useTheme } from "@/lib/theme";

export interface TimelineChartProps {
  timeline: readonly TimelineBucket[];
  usedLineOrderFallback: boolean;
}

interface ChartTooltipPayloadItem {
  payload?: TimelineBucket;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly ChartTooltipPayloadItem[];
}

function TimelineTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const bucket = payload[0]?.payload;
  if (!bucket) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-900">
      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
        {bucket.label}
      </div>
      <div className="mt-1 space-y-0.5 text-slate-700 dark:text-slate-300">
        <div>Errors / Fatals: {bucket.errorCount}</div>
        <div>Warnings: {bucket.warnCount}</div>
      </div>
      {bucket.isTriggerBucket && (
        <div className="mt-1 font-medium text-red-700 dark:text-red-400">Trigger bucket</div>
      )}
      {!bucket.isTriggerBucket && bucket.inCascadeWindow && (
        <div className="mt-1 font-medium text-amber-700 dark:text-amber-400">
          Inside cascade window
        </div>
      )}
    </div>
  );
}

export function TimelineChart({ timeline, usedLineOrderFallback }: TimelineChartProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  if (timeline.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-slate-50 p-4 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        No timeline data available for this input.
      </div>
    );
  }

  const mutableData = [...timeline];
  const triggerBucket = mutableData.find((b) => b.isTriggerBucket);
  const cascadeBuckets = mutableData.filter((b) => b.inCascadeWindow);
  const cascadeStart = cascadeBuckets[0]?.label;
  const cascadeEnd = cascadeBuckets[cascadeBuckets.length - 1]?.label;

  const gridStroke = isDark ? "#334155" : "#e2e8f0";
  const tickColor = isDark ? "#94a3b8" : "#64748b";
  const triggerStroke = isDark ? "#f8fafc" : "#0f172a";
  const cascadeFill = isDark ? "#7f1d1d" : "#fecaca";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>
          Axis:{" "}
          <strong className="font-medium text-slate-900 dark:text-slate-100">
            {usedLineOrderFallback ? "Line numbers (no reliable timestamps)" : "Time (UTC)"}
          </strong>
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-red-600" />
            Errors/Fatals
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
            Warnings
          </span>
          {triggerBucket && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 bg-slate-900 dark:bg-slate-100" />
              Trigger
            </span>
          )}
        </div>
      </div>

      <div className="h-56 w-full sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={mutableData} margin={{ top: 14, right: 12, left: -16, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: tickColor }}
              interval="preserveStartEnd"
              minTickGap={22}
            />
            <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: tickColor }} />
            <Tooltip content={<TimelineTooltip />} />
            {cascadeStart && cascadeEnd && cascadeStart !== cascadeEnd && (
              <ReferenceArea
                x1={cascadeStart}
                x2={cascadeEnd}
                fill={cascadeFill}
                fillOpacity={isDark ? 0.25 : 0.28}
              />
            )}
            <Bar dataKey="errorCount" stackId="events" fill="#dc2626" radius={[2, 2, 0, 0]} />
            <Bar dataKey="warnCount" stackId="events" fill="#f59e0b" radius={[2, 2, 0, 0]} />
            {triggerBucket && (
              <ReferenceLine
                x={triggerBucket.label}
                position="middle"
                stroke={triggerStroke}
                strokeWidth={2}
                strokeDasharray="4 2"
                label={{
                  value: "Trigger",
                  position: "top",
                  fill: triggerStroke,
                  fontSize: 10,
                  fontWeight: 600
                }}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
