import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzeLog,
  computeTriggerFingerprint,
  preprocessInput,
  scrub
} from "@crashcard/core";

describe("@crashcard/core parser & domino detector", () => {
  it("pinpoints ECONNREFUSED on Line 6 and bucket 18:10:02 for Sample 01", async () => {
    const raw = await readFile(
      path.resolve(process.cwd(), "samples/01-postgres-refused.log"),
      "utf8"
    );
    const scrubbed = scrub(preprocessInput(raw).text);
    const analysis = analyzeLog(scrubbed.text);

    expect(analysis.hasFailure).toBe(true);
    expect(analysis.ruleConfidence).toBe("high");
    expect(analysis.trigger).not.toBeNull();
    expect(analysis.trigger?.pattern.classKey).toBe("ECONNREFUSED");
    expect(analysis.trigger?.pattern.firstLine).toBe(6);
    expect(analysis.cascadeTotalEvents).toBeGreaterThan(0);

    const triggerBucket = analysis.timeline.find((b) => b.isTriggerBucket);
    expect(triggerBucket).toBeDefined();
    expect(triggerBucket?.label).toBe("18:10:02");
    expect(triggerBucket?.errorCount).toBeGreaterThanOrEqual(1);
  });

  it("reports no failure for healthy deploy log", async () => {
    const raw = await readFile(
      path.resolve(process.cwd(), "samples/07-healthy-deploy.log"),
      "utf8"
    );
    const analysis = analyzeLog(scrub(preprocessInput(raw).text).text);

    expect(analysis.hasFailure).toBe(false);
    expect(analysis.trigger).toBeNull();
  });

  it("falls back to line-number timeline buckets when timestamps are missing", () => {
    const noTs = [
      "INFO booting worker",
      "ERROR connect ECONNREFUSED 198.51.100.5:5432",
      "ERROR HTTP 500 Internal Server Error"
    ].join("\n");

    const analysis = analyzeLog(scrub(preprocessInput(noTs).text).text);
    expect(analysis.usedLineOrderFallback).toBe(true);
    expect(analysis.timeline[0]?.label).toMatch(/^L\d+/);
    expect(analysis.trigger?.pattern.classKey).toBe("ECONNREFUSED");
  });

  it("distinguishes quoted module names in exactKey and flags low-specificity errors", async () => {
    const fpPsycopg = await computeTriggerFingerprint({
      sample: "ModuleNotFoundError: No module named 'psycopg2'",
      signature: "ModuleNotFoundError: No module named <STR>",
      classKey: "PYTHON_MODULE_NOT_FOUND"
    });
    const fpRedis = await computeTriggerFingerprint({
      sample: "ModuleNotFoundError: No module named 'redis'",
      signature: "ModuleNotFoundError: No module named <STR>",
      classKey: "PYTHON_MODULE_NOT_FOUND"
    });
    const fpUndefined = await computeTriggerFingerprint({
      sample: "Error: undefined",
      signature: "Error: undefined",
      classKey: null
    });
    const fpHttp500 = await computeTriggerFingerprint({
      sample: "GET /api/cards -> 500 Internal Server Error",
      signature: "GET /api/cards -> <NUM> Internal Server Error",
      classKey: "HTTP_5XX"
    });

    expect(fpPsycopg.exactKey).not.toBe(fpRedis.exactKey);
    expect(fpPsycopg.classKey).toBe("PYTHON_MODULE_NOT_FOUND");
    expect(fpPsycopg.isLowSpecificity).toBe(false);
    expect(fpUndefined.isLowSpecificity).toBe(true);
    expect(fpHttp500.isLowSpecificity).toBe(true);
  });
});
