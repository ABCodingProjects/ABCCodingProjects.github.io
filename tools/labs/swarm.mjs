import { readFile } from "node:fs/promises";
import { reviewRelease } from "./release-review.mjs";

import integrity from "../../sentinel/integrity.js";
const {brief, isHash} = integrity;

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
