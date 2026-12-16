// Shared with the local Sentinel and Swarm command-line tools.
"use strict";

function validateRelease(value) {
  if (typeof value !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(value)) {
    throw new Error("Use a release identifier of 1–80 letters, digits, dots, underscores, or hyphens.");
  }
}

function readApprovedEntries(manifest) {
  if (manifest?.schema !== "sentinel.approved-release.v1" || !Array.isArray(manifest.files) || !manifest.files.length) {
    throw new Error("Expected a nonempty Sentinel approved manifest.");
  }
  validateRelease(manifest.release);
  const entries = new Map();
  for (const entry of manifest.files) {
    const { path, sha256 } = entry ?? {};
    if (typeof path !== "string" || path.includes("\\")
        || path.split("/").some(segment => !segment || segment === "." || segment === "..")
        || typeof sha256 !== "string" || !hash.test(sha256) || entries.has(path)) {
      throw new Error("Invalid or duplicate file entry in approved manifest.");
    }
    entries.set(path, sha256);
  }
  return entries;
}

function compareRelease(manifest, files) {
  const approved = readApprovedEntries(manifest);
  const actual = new Map(files.map(({ path, sha256 }) => [path, sha256]));
  const changes = [];
  for (const [path, expected] of approved) {
    const observed = actual.get(path);
    if (observed === undefined) changes.push({ kind: "missing", path, expected });
    else if (observed !== expected) changes.push({ kind: "modified", path, expected, observed });
  }
  for (const [path, observed] of actual) {
    if (!approved.has(path)) changes.push({ kind: "unexpected", path, observed });
  }
  const report = {
    schema: "sentinel.release-check.v1",
    release: manifest.release,
    checkedAt: new Date().toISOString(),
    approvedFiles: approved.size,
    checkedFiles: actual.size,
    result: changes.length ? "drift" : "match",
    changes
  };
  return report;
}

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

const integrity = {validateRelease, readApprovedEntries, compareRelease, brief, isHash};
if (typeof module !== "undefined") module.exports = integrity;
