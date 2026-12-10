export class LabelRegistry {
  private readonly valueToLabel = new Map<string, string>();
  private readonly categoryCounters = new Map<string, number>();
  private readonly categoryCounts = new Map<string, number>();

  getOrCreateLabel(category: string, rawValue: string): string {
    const lookupKey = `${category}\u0000${rawValue}`;
    const existing = this.valueToLabel.get(lookupKey);
    if (existing !== undefined) {
      this.categoryCounts.set(category, (this.categoryCounts.get(category) ?? 0) + 1);
      return existing;
    }

    const nextIndex = (this.categoryCounters.get(category) ?? 0) + 1;
    this.categoryCounters.set(category, nextIndex);
    this.categoryCounts.set(category, (this.categoryCounts.get(category) ?? 0) + 1);

    const label = `[${category}_${nextIndex}]`;
    this.valueToLabel.set(lookupKey, label);
    return label;
  }

  getCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const [category, count] of this.categoryCounts.entries()) {
      counts[category] = count;
    }
    return counts;
  }
}
