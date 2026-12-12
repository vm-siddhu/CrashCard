import { computeTriggerFingerprint } from "@crashcard/core";
import { useEffect, useState } from "react";
import { matchFixMemories, requestAiDiagnosis } from "@/lib/api";

export function useResultAnalysis(analysisData, retryNonce) {
  const [aiState, setAiState] = useState({ status: "idle" });
  const [memoryMatch, setMemoryMatch] = useState(null);
  const [fingerprint, setFingerprint] = useState(null);

  useEffect(() => {
    if (!analysisData?.analysis?.hasFailure || analysisData.analysis.candidates.length === 0) {
      setAiState({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setAiState({ status: "loading" });

    requestAiDiagnosis(analysisData.analysis, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setAiState({ status: "ready", data });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAiState({ status: "error" });
        }
      });

    return () => controller.abort();
  }, [analysisData, retryNonce]);

  useEffect(() => {
    const trigger = analysisData?.analysis?.trigger;
    setMemoryMatch(null);

    if (!analysisData?.analysis?.hasFailure || !trigger) {
      setFingerprint(null);
      return;
    }

    const controller = new AbortController();
    computeTriggerFingerprint(trigger.pattern)
      .then((fp) => {
        if (controller.signal.aborted) return;
        setFingerprint(fp);
        if (fp.isLowSpecificity) return;

        return matchFixMemories(fp.exactKey, fp.classKey, controller.signal).then((matched) => {
          if (!controller.signal.aborted) {
            setMemoryMatch(matched);
          }
        });
      })
      .catch(() => {
        // Non-blocking memory lookup; ignore offline API failures here.
      });

    return () => controller.abort();
  }, [analysisData]);

  return { aiState, memoryMatch, fingerprint };
}
