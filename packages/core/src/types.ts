export type RedactionConfidence = "certain" | "possible";

export interface RedactionRange {
  start: number;
  end: number;
  category: string;
  label: string;
  confidence: RedactionConfidence;
}

export interface ScrubResult {
  text: string;
  redactions: RedactionRange[];
  counts: Record<string, number>;
}

export type Severity = "FATAL" | "ERROR" | "WARN" | "INFO";
export type Confidence = "high" | "medium" | "low";

export interface PatternSummary {
  id: string;
  signature: string;
  classKey: string | null;
  severity: Severity;
  count: number;
  firstLine: number;
  lastLine: number;
  lineNumbers?: number[];
  firstTimestamp?: number;
  sample: string;
}

export interface TriggerCandidate {
  id: string;
  pattern: PatternSummary;
  score: number;
  knownErrorId?: string;
  contextLines: { lineNumber: number; text: string }[];
}

export interface TimelineBucket {
  label: string;
  errorCount: number;
  warnCount: number;
  isTriggerBucket: boolean;
  inCascadeWindow: boolean;
}

export interface AnalysisResult {
  hasFailure: boolean;
  truncatedStartNotice: boolean;
  usedLineOrderFallback: boolean;
  toolHint?: string;
  ruleConfidence: Confidence;
  trigger: TriggerCandidate | null;
  runnerUp: TriggerCandidate | null;
  candidates: TriggerCandidate[];
  cascadeGroups: PatternSummary[];
  cascadeTotalEvents: number;
  timeline: TimelineBucket[];
  topPatterns: PatternSummary[];
}

export interface DiagnosisFix {
  step: string;
  command?: string;
  caution?: string;
}

export interface Diagnosis {
  triggerId: string;
  headline: string;
  explanation: string;
  whyThisIsTheTrigger: string;
  confidence: Confidence;
  fixes: DiagnosisFix[];
  evidenceLines: number[];
}

export interface CardPayload {
  toolHint?: string;
  ruleConfidence: Confidence;
  usedLineOrderFallback: boolean;
  truncatedStartNotice: boolean;
  trigger: TriggerCandidate;
  runnerUp?: TriggerCandidate | null;
  cascadeGroups: PatternSummary[];
  cascadeTotalEvents: number;
  timeline: TimelineBucket[];
  diagnosis: Diagnosis | null;
  diagnosisSource?: "ai" | "fallback" | "offline";
}

export interface TriggerFingerprint {
  exactKey: string;
  classKey: string | null;
  isLowSpecificity: boolean;
}

export interface FixMemory {
  id: string;
  ownerId: string;
  exactKey: string;
  classKey: string | null;
  errorTitle: string;
  note: string;
  projectLabel: string | null;
  toolHint: string | null;
  workedCount: number;
  failedCount: number;
  createdAt: string;
}
