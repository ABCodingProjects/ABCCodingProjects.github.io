import { createHash } from "node:crypto";

const approvedSite = "https://abcodingprojects.github.io/ABCCodingProjects.github.io/";
const requestTimeoutMs = 3_000;
const runTimeoutMs = 20_000;
const maxBytes = 2 * 1024 * 1024;
const maxFiles = 100;

function approvedBase(value) {
  const url = new URL(value);
  const loopback = ["127.0.0.1", "[::1]"].includes(url.hostname)
    && ["http:", "https:"].includes(url.protocol);
  if (url.username || url.password || url.search || url.hash
      || !url.pathname.endsWith("/") || (!loopback && url.href !== approvedSite)) {
    throw new Error("Use the approved Smokey Hollow Labs HTTPS project URL or a literal loopback URL ending in /.");
  }
  return url;
}

async function observe(url, expected, deadline) {
  const timeout = AbortSignal.timeout(requestTimeoutMs);
  const signal = AbortSignal.any([timeout, deadline]);
  const evidence = details => ({ observedAt: new Date().toISOString(), ...details });
  try {
    const response = await fetch(url, { redirect: "manual", signal });
    const httpStatus = response.status;
    const unavailable = reason => evidence({ status: "unavailable", reason, httpStatus });
    if (httpStatus >= 300 && httpStatus < 400) {
      await response.body?.cancel();
      return unavailable("redirect");
    }
    if (httpStatus !== 200) {
      await response.body?.cancel();
      return unavailable("http-status");
    }
    if (Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      return unavailable("body-too-large");
    }
    const hash = createHash("sha256");
    let bytes = 0;
    if (response.body) {
      for await (const chunk of response.body) {
        bytes += chunk.byteLength;
        if (bytes > maxBytes) return unavailable("body-too-large");
        hash.update(chunk);
      }
    }
    const observed = hash.digest("hex");
    return evidence({ status: observed === expected ? "match" : "mismatch", httpStatus, observed, bytes });
  } catch {
    return evidence({
      status: "unavailable",
      reason: deadline.aborted ? "run-deadline" : timeout.aborted ? "request-timeout" : "transport"
    });
  }
}

async function checkFile(base, path, expected, deadline) {
  const encoded = path.split("/").map(segment => encodeURIComponent(segment)).join("/");
  const url = new URL(encoded, base);
  const firstObservation = await observe(url, expected, deadline);
  if (firstObservation.status === "match") {
    return { path, expected, confirmation: "not-needed", lastObservation: firstObservation };
  }

  const lastObservation = await observe(url, expected, deadline);
  const sameMismatch = lastObservation.status === "mismatch" && firstObservation.status === "mismatch"
    && firstObservation.observed === lastObservation.observed;
  const repeatedUnavailability = firstObservation.status === "unavailable"
    && lastObservation.status === "unavailable" && lastObservation.reason !== "run-deadline";
  const confirmation = lastObservation.status === "match" ? "recovered"
    : sameMismatch || repeatedUnavailability ? "confirmed" : "inconclusive";
  return { path, expected, confirmation, firstObservation, lastObservation };
}

export async function checkDeployment(baseArgument, release, approved) {
  const base = approvedBase(baseArgument);
  if (approved.size > maxFiles) throw new Error("Deployment checks are limited to " + maxFiles + " approved paths.");
  const deadline = AbortSignal.timeout(runTimeoutMs);
  const entries = [...approved];
  const files = new Array(entries.length);
  let next = 0;
  async function worker() {
    while (next < entries.length) {
      const index = next++;
      const [path, expected] = entries[index];
      files[index] = await checkFile(base, path, expected, deadline);
    }
  }
  await Promise.all(Array.from({ length: Math.min(entries.length, 4) }, worker));

  const counts = { matched: 0, drift: 0, unavailable: 0, unconfirmed: 0 };
  for (const file of files) {
    if (file.lastObservation.status === "match") counts.matched++;
    else if (file.confirmation === "inconclusive") counts.unconfirmed++;
    else if (file.lastObservation.status === "mismatch") counts.drift++;
    else counts.unavailable++;
  }

  const result = ["drift", "unavailable", "unconfirmed"].find(status => counts[status]) ?? "match";
  return {
    schema: "sentinel.deployment-check.v1",
    release,
    checkedAt: new Date().toISOString(),
    baseUrl: base.href,
    result,
    counts,
    files
  };
}
