import { matchKnownError } from "@crashcard/core";

function normalizeFile(raw) {
  return String(raw || "").replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
}

function findChangedFileHits(events, changedFiles) {
  if (!changedFiles || changedFiles.length === 0) return [];
  const normalizedChanged = changedFiles.map((f) => ({ raw: f, norm: normalizeFile(f) }));
  const hits = [];

  for (const ev of events) {
    const lines = `${ev.message || ""}\n${ev.stack || ""}`.split(/\r?\n/);
    for (const line of lines) {
      const normLine = line.replace(/\\/g, "/").toLowerCase();
      for (const file of normalizedChanged) {
        if (file.norm && normLine.includes(file.norm)) {
          hits.push({ file: file.raw, line: line.trim() });
        }
      }
    }
  }
  return hits;
}

export function buildIncidentEvidence({ incident, events, release, surroundingEvents, requestEvents }) {
  const items = [];
  const firstEvent = [...events].sort((a, b) => new Date(a.occurredAt) - new Date(b.occurredAt))[0];

  // 1. Which error came first
  const earlierOther = surroundingEvents.find(
    (ev) => ev.incident_id !== incident.id && new Date(ev.occurred_at) < new Date(incident.firstSeen)
  );
  const isEarliest = !earlierOther && surroundingEvents.length > 0;
  items.push({
    kind: "earliest_error",
    matched: isEarliest,
    summary: isEarliest
      ? "This error appeared first in the surrounding project window."
      : earlierOther
        ? `An earlier error appeared first (${earlierOther.message.slice(0, 100)}).`
        : "Earliest event recorded for this incident.",
    lines: firstEvent ? [firstEvent.message] : [incident.title]
  });

  // 2. Shared request id
  const sharedReq = requestEvents.filter((ev) => ev.incidentId !== incident.id);
  const hasSharedReq = sharedReq.length > 0;
  items.push({
    kind: "shared_request_id",
    matched: hasSharedReq,
    summary: hasSharedReq
      ? `Shares request_id "${sharedReq[0].requestId}" with ${sharedReq.length} other project event(s).`
      : "No linked events found sharing the same request_id.",
    lines: hasSharedReq ? requestEvents.slice(0, 4).map((e) => `[${e.requestId}] ${e.message}`) : []
  });

  // 3. First seen after a release (closeness in time alone is never proof)
  const afterRelease = Boolean(
    release && new Date(incident.firstSeen).getTime() >= new Date(release.deployedAt).getTime()
  );
  items.push({
    kind: "after_release",
    matched: afterRelease,
    summary: afterRelease
      ? `First seen after release ${release.version} (time closeness alone is not proof).`
      : "No release recorded before first seen.",
    lines: afterRelease ? [`Release ${release.version} deployed at ${release.deployedAt}`] : []
  });

  // 4. File in stack trace changed in that release
  const fileHits = release ? findChangedFileHits(events, release.changedFiles) : [];
  const hasFileMatch = fileHits.length > 0;
  items.push({
    kind: "changed_file",
    matched: hasFileMatch,
    summary: hasFileMatch
      ? `Stack trace touches file changed in ${release.version}: ${fileHits[0].file}.`
      : "No stack trace line matched changed files in the preceding release.",
    lines: fileHits.slice(0, 3).map((h) => h.line)
  });

  // 5. Match in knownErrors.ts
  const combinedSample = events[0]?.stack ? `${incident.title}\n${events[0].stack}` : incident.title;
  const known = matchKnownError(combinedSample);
  items.push({
    kind: "known_error",
    matched: Boolean(known),
    summary: known
      ? `Matches known pattern ${known.classKey} (${known.title}).`
      : "No exact rule match in offline error library.",
    lines: known && firstEvent ? [firstEvent.message] : []
  });

  let strength = "not enough evidence";
  if (hasFileMatch || (Boolean(known) && (isEarliest || hasSharedReq))) {
    strength = "strong";
  } else if ((afterRelease && (known || hasSharedReq || isEarliest)) || Boolean(known) || hasSharedReq) {
    strength = "some";
  }

  return { strength, items };
}
