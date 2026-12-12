import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface StoredCardRow {
  id: string;
  delete_token_hash: string;
  payload: unknown;
  redaction_summary: Record<string, number>;
  created_at: string;
  expires_at: string;
  view_count: number;
}

interface StoredMemoryRow {
  id: string;
  owner_id: string;
  exact_key: string;
  class_key: string | null;
  error_title: string;
  note: string;
  project_label: string | null;
  tool_hint: string | null;
  worked_count: number;
  failed_count: number;
  created_at: string;
}

const mockState = vi.hoisted(() => ({
  cards: [] as StoredCardRow[],
  memories: [] as StoredMemoryRow[],
  supabaseShouldFail: false,
  capturedGeminiPrompts: [] as string[],
  geminiBehavior: "success" as "success" | "throw"
}));

vi.mock("@google/genai", () => {
  class MockGoogleGenAI {
    readonly models = {
      generateContent: async (params: { contents: string }) => {
        mockState.capturedGeminiPrompts.push(params.contents);
        if (mockState.geminiBehavior === "throw") {
          throw new Error("Simulated Gemini upstream outage");
        }
        return {
          text: JSON.stringify({
            triggerId: "trig-1",
            headline: "PostgreSQL Connection Refused",
            explanation: "Database refused connection on port 5432.",
            whyThisIsTheTrigger: "Earliest connection error prior to 500 wave.",
            confidence: "high",
            fixes: [{ step: "Verify PostgreSQL is running and reachable." }],
            evidenceLines: [6]
          })
        };
      }
    };
  }
  return { GoogleGenAI: MockGoogleGenAI };
});

vi.mock("../src/lib/supabase.js", () => {
  type FilterOp =
    | { type: "eq"; col: string; val: unknown }
    | { type: "gte"; col: string; val: string }
    | { type: "lt"; col: string; val: string };

  function matchesFilters(row: Record<string, unknown>, filters: FilterOp[]): boolean {
    return filters.every((f) => {
      const current = row[f.col];
      if (f.type === "eq") return current === f.val;
      if (f.type === "gte") return typeof current === "string" && current >= f.val;
      return typeof current === "string" && current < f.val;
    });
  }

  function createQueryBuilder(table: "debug_cards" | "fix_memories") {
    const filters: FilterOp[] = [];
    let action: "select" | "insert" | "update" | "delete" = "select";
    let insertRow: Record<string, unknown> | null = null;
    let updatePatch: Record<string, unknown> | null = null;
    let limitCount: number | null = null;
    let orderDesc = false;

    const execute = async (): Promise<{
      data: unknown;
      error: { code: string; message: string } | null;
    }> => {
      if (mockState.supabaseShouldFail) {
        return { data: null, error: { code: "CONN_ERR", message: "Mock DB unavailable" } };
      }

      const store = (
        table === "debug_cards" ? mockState.cards : mockState.memories
      ) as unknown as Record<string, unknown>[];

      if (action === "insert" && insertRow) {
        const nowIso = new Date().toISOString();
        const created: Record<string, unknown> =
          table === "debug_cards"
            ? {
                view_count: 0,
                created_at: nowIso,
                ...insertRow
              }
            : {
                id: randomUUID(),
                worked_count: 0,
                failed_count: 0,
                created_at: nowIso,
                ...insertRow
              };
        store.push(created);
        return { data: [created], error: null };
      }

      if (action === "update" && updatePatch) {
        const updatedRows: Record<string, unknown>[] = [];
        for (const row of store) {
          if (matchesFilters(row, filters)) {
            Object.assign(row, updatePatch);
            updatedRows.push(row);
          }
        }
        return { data: updatedRows, error: null };
      }

      if (action === "delete") {
        const removed: Record<string, unknown>[] = [];
        for (let i = store.length - 1; i >= 0; i--) {
          const row = store[i];
          if (row && matchesFilters(row, filters)) {
            removed.push(row);
            store.splice(i, 1);
          }
        }
        return { data: removed, error: null };
      }

      let rows = store.filter((r) => matchesFilters(r, filters));
      if (orderDesc) {
        rows = [...rows].sort((a, b) =>
          String(b["created_at"] ?? "").localeCompare(String(a["created_at"] ?? ""))
        );
      }
      if (limitCount !== null) {
        rows = rows.slice(0, limitCount);
      }
      return { data: rows, error: null };
    };

    const builder = {
      select: (_cols?: string, _opts?: unknown) => builder,
      insert: (row: Record<string, unknown>) => {
        action = "insert";
        insertRow = row;
        return builder;
      },
      update: (patch: Record<string, unknown>) => {
        action = "update";
        updatePatch = patch;
        return builder;
      },
      delete: () => {
        action = "delete";
        return builder;
      },
      eq: (col: string, val: unknown) => {
        filters.push({ type: "eq", col, val });
        return builder;
      },
      gte: (col: string, val: string) => {
        filters.push({ type: "gte", col, val });
        return builder;
      },
      lt: (col: string, val: string) => {
        filters.push({ type: "lt", col, val });
        return builder;
      },
      order: (_col: string, opts?: { ascending?: boolean }) => {
        orderDesc = opts?.ascending === false;
        return builder;
      },
      limit: (count: number) => {
        limitCount = count;
        return builder;
      },
      returns: <T>() => builder as unknown as Promise<{ data: T; error: { code: string; message: string } | null }>,
      maybeSingle: async <T>() => {
        const res = await execute();
        const list = Array.isArray(res.data) ? (res.data as T[]) : [];
        return { data: list[0] ?? null, error: res.error };
      },
      single: async <T>() => {
        const res = await execute();
        const list = Array.isArray(res.data) ? (res.data as T[]) : [];
        return { data: list[0] ?? null, error: res.error };
      },
      then: (
        onFulfilled: (value: { data: unknown; error: { code: string; message: string } | null }) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => execute().then(onFulfilled, onRejected)
    };

    return builder;
  }

  return {
    getSupabaseAdminClient: () => ({
      from: (table: "debug_cards" | "fix_memories") => createQueryBuilder(table)
    })
  };
});

import { app } from "../src/app.js";

describe("CrashCard API routes", () => {
  beforeEach(() => {
    mockState.cards = [];
    mockState.memories = [];
    mockState.supabaseShouldFail = false;
    mockState.capturedGeminiPrompts = [];
    mockState.geminiBehavior = "success";

    process.env["GEMINI_API_KEY"] = "test-live-looking-key-123456";
    process.env["GEMINI_MODEL"] = "gemini-3.5-flash-lite";
    process.env["SUPABASE_URL"] = "https://mock-project.supabase.co";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "mock-service-role-key";
    process.env["AI_DAILY_GLOBAL_LIMIT"] = "200";
    process.env["AI_DAILY_IP_LIMIT"] = "50";
  });

  it("exposes /api/health (liveness) and /api/ready (Supabase readiness)", async () => {
    const health = await request(app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);

    const readyOk = await request(app).get("/api/ready");
    expect(readyOk.status).toBe(200);
    expect(readyOk.body.database).toBe("reachable");

    mockState.supabaseShouldFail = true;
    const readyDown = await request(app).get("/api/ready");
    expect(readyDown.status).toBe(503);
    expect(readyDown.body.ok).toBe(false);
    expect(readyDown.body.error?.code).toBe("NOT_READY");
    expect(JSON.stringify(readyDown.body)).not.toContain("mock-project.supabase.co");
  });

  it("validates POST /api/analyze with Zod and re-scrubs unmasked secrets before Gemini", async () => {
    const badRes = await request(app)
      .post("/api/analyze")
      .send({ rawLog: "SECRET_RAW_PAYLOAD_SHOULD_NOT_ECHO" });

    expect(badRes.status).toBe(400);
    expect(badRes.body.error?.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(badRes.body)).not.toContain("SECRET_RAW_PAYLOAD_SHOULD_NOT_ECHO");

    const shortlistWithLeakedSecrets = {
      candidates: [
        {
          id: "trig-1",
          score: 98,
          knownErrorId: "econnrefused",
          pattern: {
            id: "pat-1",
            signature: "Error: connect ECONNREFUSED <IP>:<NUM>",
            classKey: "ECONNREFUSED",
            severity: "ERROR",
            count: 1,
            firstLine: 6,
            lastLine: 6,
            sample: "postgres://svc:my_secret_pw@db.internal.example:5432/prod"
          },
          contextLines: [
            {
              lineNumber: 6,
              text: "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE dsn=postgres://svc:my_secret_pw@db.internal.example:5432/prod contact=leaked@example.com"
            }
          ]
        }
      ],
      topPatterns: [
        {
          id: "pat-1",
          signature: "connect ECONNREFUSED 198.51.100.42:5432",
          classKey: "ECONNREFUSED",
          severity: "ERROR",
          count: 1,
          firstLine: 6,
          lastLine: 6,
          sample: "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE"
        }
      ],
      toolHint: "Node.js",
      ruleConfidence: "high"
    };

    const aiRes = await request(app).post("/api/analyze").send(shortlistWithLeakedSecrets);
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.source).toBe("ai");
    expect(mockState.capturedGeminiPrompts).toHaveLength(1);

    const sentPrompt = mockState.capturedGeminiPrompts[0] ?? "";
    expect(sentPrompt).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(sentPrompt).not.toContain("my_secret_pw");
    expect(sentPrompt).not.toContain("leaked@example.com");
    expect(sentPrompt).toContain("[API_KEY_1]");
    expect(sentPrompt).toContain("[DB_URL_1]");
    expect(sentPrompt).toContain("[EMAIL_1]");
    expect(sentPrompt).toContain("[IP_1]");
  });

  it("falls back cleanly to knownErrors when Gemini throws", async () => {
    mockState.geminiBehavior = "throw";

    const res = await request(app)
      .post("/api/analyze")
      .send({
        candidates: [
          {
            id: "trig-1",
            score: 95,
            knownErrorId: "econnrefused",
            pattern: {
              id: "pat-1",
              signature: "Error: connect ECONNREFUSED <IP>:<NUM>",
              classKey: "ECONNREFUSED",
              severity: "ERROR",
              count: 1,
              firstLine: 6,
              lastLine: 6,
              sample: "Error: connect ECONNREFUSED [IP_1]:5432"
            },
            contextLines: [{ lineNumber: 6, text: "Error: connect ECONNREFUSED [IP_1]:5432" }]
          }
        ],
        topPatterns: [],
        ruleConfidence: "high"
      });

    expect(res.status).toBe(200);
    expect(res.body.source).toBe("fallback");
    expect(res.body.diagnosis.headline).toContain("Connection Refused");
  });

  it("enforces privacy headers, delete tokens, and 404 on expired/deleted cards", async () => {
    const createRes = await request(app)
      .post("/api/cards")
      .send({
        payload: {
          ruleConfidence: "high",
          usedLineOrderFallback: false,
          truncatedStartNotice: false,
          trigger: {
            id: "trig-1",
            score: 90,
            pattern: {
              id: "pat-1",
              signature: "Error: connect ECONNREFUSED",
              classKey: "ECONNREFUSED",
              severity: "ERROR",
              count: 1,
              firstLine: 6,
              lastLine: 6,
              sample: "postgres://u:pw@db.example.com:5432/app"
            },
            contextLines: [{ lineNumber: 6, text: "email=ops@example.com" }]
          },
          cascadeGroups: [],
          cascadeTotalEvents: 0,
          timeline: [],
          diagnosis: null
        },
        redactionSummary: {},
        expiresInDays: 7
      });

    expect(createRes.status).toBe(201);
    const cardId = createRes.body.id as string;
    const deleteToken = createRes.body.deleteToken as string;

    const getRes = await request(app).get(`/api/cards/${cardId}`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers["x-robots-tag"]).toBe("noindex");
    expect(getRes.headers["referrer-policy"]).toBe("no-referrer");
    expect(getRes.headers["cache-control"]).toBe("no-store");
    expect(getRes.body.payload.trigger.pattern.sample).toBe("postgres://[DB_URL_1]:5432/app");

    const missingTok = await request(app).delete(`/api/cards/${cardId}`);
    expect(missingTok.status).toBe(401);

    const wrongTok = await request(app)
      .delete(`/api/cards/${cardId}`)
      .set("X-Delete-Token", "wrong-token");
    expect(wrongTok.status).toBe(403);

    // Simulate expiry -> returns 404
    const cardRow = mockState.cards.find((c) => c.id === cardId);
    if (cardRow) {
      cardRow.expires_at = new Date(Date.now() - 60_000).toISOString();
    }
    const expiredRes = await request(app).get(`/api/cards/${cardId}`);
    expect(expiredRes.status).toBe(404);

    // Restore expiry and verify delete token removes card -> 404 afterwards
    if (cardRow) {
      cardRow.expires_at = new Date(Date.now() + 60_000).toISOString();
    }
    const delRes = await request(app)
      .delete(`/api/cards/${cardId}`)
      .set("X-Delete-Token", deleteToken);
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const afterDelRes = await request(app).get(`/api/cards/${cardId}`);
    expect(afterDelRes.status).toBe(404);
  });

  it("validates X-Device-Id, isolates devices, scrubs notes, and prevents rapid duplicates on /api/memory", async () => {
    const invalidDev = await request(app).get("/api/memory").set("X-Device-Id", "bad id!");
    expect(invalidDev.status).toBe(400);
    expect(invalidDev.body.error?.code).toBe("INVALID_DEVICE_ID");

    const deviceA = "11111111-1111-4111-8111-111111111111";
    const deviceB = "22222222-2222-4222-8222-222222222222";
    const exactKey = "a".repeat(64);

    const createA = await request(app)
      .post("/api/memory")
      .set("X-Device-Id", deviceA)
      .send({
        exactKey,
        classKey: "ECONNREFUSED",
        errorTitle: "Connection Refused",
        note: "Fixed postgres://svc:pw@db.example.com:5432/app",
        projectLabel: "proj-a"
      });

    expect(createA.status).toBe(201);
    expect(createA.headers["cache-control"]).toBe("no-store");
    expect(createA.body.memory.note).toBe("Fixed postgres://[DB_URL_1]:5432/app");

    // Rapid duplicate insert returns existing record without creating a 2nd row.
    const dupA = await request(app)
      .post("/api/memory")
      .set("X-Device-Id", deviceA)
      .send({
        exactKey,
        classKey: "ECONNREFUSED",
        errorTitle: "Connection Refused",
        note: "Fixed postgres://svc:pw@db.example.com:5432/app",
        projectLabel: "proj-a"
      });
    expect(dupA.status).toBe(201);
    expect(dupA.body.memory.id).toBe(createA.body.memory.id);
    expect(mockState.memories).toHaveLength(1);

    // Device B isolation
    const matchB = await request(app)
      .get(`/api/memory/match?exact=${exactKey}&class=ECONNREFUSED`)
      .set("X-Device-Id", deviceB);
    expect(matchB.status).toBe(200);
    expect(matchB.body.matchType).toBe("none");
    expect(matchB.body.matches).toHaveLength(0);

    const delByB = await request(app)
      .delete(`/api/memory/${createA.body.memory.id as string}`)
      .set("X-Device-Id", deviceB);
    expect(delByB.status).toBe(404);
  });
});
