import { readFile } from "node:fs/promises";
import { reviewRelease } from "./release-review.mjs";

const hash = /^[a-f0-9]{64}$/;
const kinds = ["missing", "modified", "unexpected"];

function isHash(value) {
  return typeof value === "string" && hash.test(value);
}

function validate(report) {
  if (report?.schema !== "sentinel.release-check.v1"
      || typeof report.release !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(report.release)
      || typeof report.checkedAt !== "string" || Number.isNaN(Date.parse(report.checkedAt))
      || !Number.isSafeInteger(report.approvedFiles) || report.approvedFiles < 1
      || !Number.isSafeInteger(report.checkedFiles) || report.checkedFiles < 0
      || !Array.isArray(report.changes)
      || report.result !== (report.changes.length ? "drift" : "match")) {
    throw new Error("Expected valid Sentinel release-check evidence.");
  }
  const counts = Object.fromEntries(kinds.map(kind => [kind, 0]));
  const paths = new Set();
  for (const change of report.changes) {
    if (!change || !kinds.includes(change.kind) || typeof change.path !== "string"
        || !change.path || paths.has(change.path)
        || (change.kind === "unexpected" ? change.expected !== undefined : !isHash(change.expected))
        || (change.kind === "missing" ? change.observed !== undefined : !isHash(change.observed))
        || (change.kind === "modified" && change.expected === change.observed)) {
      throw new Error("Evidence contains an invalid or duplicate change.");
    }
    paths.add(change.path);
    counts[change.kind]++;
  }
  if (report.approvedFiles - counts.missing + counts.unexpected !== report.checkedFiles
      || counts.missing + counts.modified > report.approvedFiles) {
    throw new Error("Evidence file counts do not reconcile.");
  }
  return counts;
}

function brief(report) {
  const counts = validate(report);
  const lines = [
    "Swarm release brief",
    "Release " + report.release + " · " + new Date(report.checkedAt).toISOString(),
    report.result === "match"
      ? "Result: Staging matches the approved release manifest."
      : "Result: Staging differs from the approved release manifest.",
    "Files: " + report.approvedFiles + " approved, " + report.checkedFiles + " observed.",
    ""
  ];

  if (report.result === "drift") {
    lines.push(
      "Changes: " + counts.modified + " modified, " + counts.missing + " missing, "
        + counts.unexpected + " unexpected.",
      ...report.changes.map(change => {
        const evidence = [];
        if (change.expected) evidence.push("expected SHA-256 " + change.expected);
        if (change.observed) evidence.push("observed SHA-256 " + change.observed);
        return "- " + change.kind + " " + JSON.stringify(change.path) + " · " + evidence.join(" · ");
      }),
      "",
      "Next step: Review the listed differences against the intended deployment. Preserve this evidence before approving a new baseline or authorizing a rollback.",
      "Determining the cause of the file drift requires a separate investigation."
    );
  } else {
    lines.push("Next step: Continue the release review. The check covers file paths and content hashes at the recorded time.");
  }
  return lines.join("\n");
}

function deploymentBrief(report) {
  if (typeof report.release !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(report.release)
      || typeof report.checkedAt !== "string" || Number.isNaN(Date.parse(report.checkedAt))
      || typeof report.baseUrl !== "string" || !Array.isArray(report.files) || !report.files.length) {
    throw new Error("Expected valid Sentinel deployment evidence.");
  }
  const counts = { matched: 0, drift: 0, unavailable: 0, unconfirmed: 0 };
  const details = [];
  function describe(observation) {
    if (!observation || typeof observation.observedAt !== "string" || Number.isNaN(Date.parse(observation.observedAt))
        || !["match", "mismatch", "unavailable"].includes(observation.status)
        || (observation.status === "unavailable"
          ? !["redirect", "http-status", "body-too-large", "transport", "request-timeout", "run-deadline"].includes(observation.reason)
          : !isHash(observation.observed))) {
      throw new Error("Invalid deployment observation.");
    }
    const status = Number.isInteger(observation.httpStatus) ? " · HTTP " + observation.httpStatus : "";
    const evidence = observation.reason ?? ("SHA-256 " + observation.observed);
    return observation.status + status + " · " + evidence + " · " + new Date(observation.observedAt).toISOString();
  }

  for (const file of report.files) {
    if (!file || typeof file.path !== "string" || !file.path || !isHash(file.expected)
        || !["not-needed", "recovered", "confirmed", "inconclusive"].includes(file.confirmation)) {
      throw new Error("Invalid deployment file evidence.");
    }
    const last = describe(file.lastObservation);
    const first = file.firstObservation ? describe(file.firstObservation) : null;
    const observed = file.lastObservation.status;
    if (file.confirmation === "not-needed" && (first || observed !== "match")
        || file.confirmation === "recovered" && (!first || observed !== "match")
        || ["confirmed", "inconclusive"].includes(file.confirmation) && (!first || observed === "match")) {
      throw new Error("Deployment confirmation does not reconcile with observations.");
    }
    if (observed === "match") counts.matched++;
    else if (file.confirmation === "inconclusive") counts.unconfirmed++;
    else if (observed === "mismatch") counts.drift++;
    else counts.unavailable++;
    if (file.confirmation !== "not-needed") {
      details.push("- " + JSON.stringify(file.path) + " · " + file.confirmation + " · expected SHA-256 "
        + file.expected + "\n  First: " + first + "\n  Last: " + last);
    }
  }
  const result = ["drift", "unavailable", "unconfirmed"].find(status => counts[status]) ?? "match";
  if (result !== report.result || Object.keys(counts).some(key => report.counts?.[key] !== counts[key])) {
    throw new Error("Deployment counts do not reconcile.");
  }

  return [
    "Swarm deployment brief",
    "Release " + report.release + " · " + new Date(report.checkedAt).toISOString(),
    "Deployment: " + JSON.stringify(report.baseUrl),
    "Result: " + result,
    "Files: " + counts.matched + " matched, " + counts.drift + " confirmed drift, " + counts.unavailable
      + " unavailable, " + counts.unconfirmed + " inconclusive.",
    "",
    ...details,
    "",
    result === "match" ? "Next step: Continue release review."
      : "Next step: Review the observations against the intended release. Recheck inconclusive or unavailable files before drawing a conclusion about their content."
  ].join("\n");
}

try {
  const [path, ...extra] = process.argv.slice(2);
  if (path === "review" && extra.length === 2) {
    const result = await reviewRelease(...extra);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = { pass: 0, hold: 2, investigate: 1 }[result.decision];
  } else {
    if (!path || extra.length || /^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(path)) {
      throw new Error("Usage: swarm.mjs <local-evidence.json> | review <staging-dir> <manifest.json>");
    }
    const report = JSON.parse(await readFile(path, "utf8"));
    console.log(report?.schema === "sentinel.deployment-check.v1" ? deploymentBrief(report) : brief(report));
  }
} catch (error) {
  console.error("Swarm: " + error.message);
  process.exitCode = 1;
}
