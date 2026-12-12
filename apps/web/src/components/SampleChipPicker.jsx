import { ALL_SAMPLES } from "@/lib/samples";

export function SampleChipPicker({ selectedSampleId, rawText, onSelectSample }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {ALL_SAMPLES.map((sample) => {
        const active = selectedSampleId === sample.id && sample.content === rawText;
        return (
          <button
            key={sample.id}
            type="button"
            onClick={() => onSelectSample(sample)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
              active
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "border-[var(--border)] bg-[var(--muted)] hover:border-[var(--accent)]"
            }`}
          >
            {sample.title}
          </button>
        );
      })}
    </div>
  );
}
