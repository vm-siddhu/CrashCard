import { describe, expect, it } from "vitest";
import { preprocessInput, scrub } from "@crashcard/core";

describe("@crashcard/core scrubber", () => {
  it("masks API keys, DB URLs, emails, IPs, and overlapping secrets consistently", () => {
    const fakeGithub = `ghp_${"AbCdEfGhIjKlMnOpQrStUvWxYz1234567890"}`;
    const fakeStripe = `sk_test_${"51AbCdEfGhIjKlMnOpQrSt1234"}`;
    const fakeJwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
      "eyJzdWIiOiIxMjM0NTY3ODkwIn0." +
      "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

    const raw = [
      `AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE`,
      `GITHUB_TOKEN=${fakeGithub}`,
      `STRIPE_KEY=${fakeStripe}`,
      `Authorization: Bearer ${fakeJwt}`,
      `DATABASE_URL="postgres://svc_user:sup3r_s3cret@db-prod.internal.example:5432/crashcard"`,
      `LOCAL_DSN=postgres://dev_user:dev_pass@localhost:5432/app`,
      `Contact ops@example.com from 198.51.100.42`,
      `Repeat AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE`
    ].join("\n");

    const res = scrub(preprocessInput(raw).text);

    expect(res.text).not.toContain("AKIAIOSFODNN7EXAMPLE");
    expect(res.text).not.toContain(fakeGithub);
    expect(res.text).not.toContain(fakeStripe);
    expect(res.text).not.toContain(fakeJwt);
    expect(res.text).not.toContain("sup3r_s3cret");
    expect(res.text).not.toContain("db-prod.internal.example");
    expect(res.text).not.toContain("ops@example.com");
    expect(res.text).not.toContain("198.51.100.42");

    // Preserves scheme, port, and localhost; reuses [API_KEY_1] for repeated AWS key.
    expect(res.text).toContain("postgres://[DB_URL_1]:5432/crashcard");
    expect(res.text).toContain("postgres://[DB_URL_2]@localhost:5432/app");
    expect(res.text).toContain("[EMAIL_1]");
    expect(res.text).toContain("[IP_1]");
    expect(res.text.match(/\[API_KEY_1\]/g)?.length).toBe(2);
  });

  it("preserves allow-listed loopback IPs, UUIDs, git SHAs, integrity hashes, and versions", () => {
    const raw = [
      "commit 8f4c2b91a0d3e7c6f1a2b3c4d5e6f7a8b9c0d1e2",
      "requestId=550e8400-e29b-41d4-a716-446655440000",
      "Listening on http://127.0.0.1:4000/api/health and 0.0.0.0:4000",
      "Verified integrity sha512-2jmj7l5rSw0yVb/vlWAYkK/YBwk=",
      "node version=1.2.3.4 cli v2.3.4.5"
    ].join("\n");

    const res = scrub(raw);
    expect(res.text).toBe(raw);
    expect(res.redactions).toHaveLength(0);
  });

  it("is strictly idempotent: scrub(scrub(x)).text === scrub(x).text", () => {
    const raw = [
      "DATABASE_URL=postgres://app:secret_pw@db.internal.example:5432/prod",
      "WORKER_API_KEY=demo_worker_secret_value_12345",
      "Path C:\\Users\\alice\\project\\server.ts",
      "User /home/bob/app/index.ts email=alice@example.com"
    ].join("\n");

    const first = scrub(raw);
    const second = scrub(first.text);
    expect(second.text).toBe(first.text);
  });
});
