import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { checkSiteLinks } from "./site-links.mjs";

const run = promisify(execFile);
const sentinel = fileURLToPath(new URL("./sentinel.mjs", import.meta.url));
const signalTests = fileURLToPath(new URL("../signal.test.mjs", import.meta.url));
const nextSteps = {
  pass: "Continue human release review.",
  hold: "Resolve the reported blockers and rerun the release review.",
  investigate: "Resolve the verification errors and rerun the release review."
};

function localPath(value) {
  if (!value || /^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(value)) {
    throw new Error("Release review requires local filesystem paths.");
  }
  return resolve(value);
}

async function runFixed(args) {
  try {
    const output = await run(process.execPath, args, { encoding: "utf8", timeout: 20_000, env: {} });
    return { code: 0, ...output };
  } catch (error) {
    return { code: error.code, stdout: error.stdout ?? "", stderr: error.stderr ?? "", killed: error.killed };
  }
}

function toolError(output) {
  if (output.killed) return "The fixed job exceeded its execution limit or was interrupted.";
  return (output.stderr.trim() || output.stdout.trim()).slice(0, 4_000) || "The fixed job could not execute.";
}

async function verifyRelease(staging, manifest) {
  const output = await runFixed([sentinel, "check", staging, manifest]);
  if (output.code !== 0 && output.code !== 2) throw new Error(toolError(output));
  const evidence = JSON.parse(output.stdout);
  if (evidence.schema !== "sentinel.release-check.v1" || evidence.result !== (output.code === 0 ? "match" : "drift")) {
    throw new Error("Sentinel returned inconsistent evidence.");
  }
  return { decision: output.code === 0 ? "pass" : "hold", evidence };
}

async function verifySignal() {
  const output = await runFixed(["--test", "--test-reporter=tap", signalTests]);
  const passed = Number(output.stdout.match(/^# pass (\d+)$/m)?.[1]);
  const failed = Number(output.stdout.match(/^# fail (\d+)$/m)?.[1]);
  if (output.code === 0 && passed > 0 && failed === 0) {
    return { decision: "pass", evidence: { passed, failed } };
  }
  if (output.code === 1 && failed > 0 && output.stdout.includes("failureType: 'testCodeFailure'")) {
    return { decision: "hold", evidence: { passed, failed, output: output.stdout.slice(0, 4_000) } };
  }
  throw new Error(toolError(output));
}

async function verifyLinks(staging) {
  const evidence = await checkSiteLinks(staging);
  return { decision: evidence.issues.length ? "hold" : "pass", evidence };
}

export async function reviewRelease(stagingArg, manifestArg) {
  const staging = localPath(stagingArg);
  const manifest = localPath(manifestArg);
  const names = ["sentinel-release", "site-links", "signal-tests"];
  const results = await Promise.allSettled([verifyRelease(staging, manifest), verifyLinks(staging), verifySignal()]);
  const jobs = results.map((result, index) => ({
    job: names[index],
    ...(result.status === "fulfilled" ? result.value : {
      decision: "investigate",
      evidence: { error: result.reason.message }
    })
  }));
  const decision = jobs.some(job => job.decision === "hold") ? "hold"
    : jobs.some(job => job.decision === "investigate") ? "investigate" : "pass";
  return {
    schema: "swarm.release-review.v1",
    checkedAt: new Date().toISOString(),
    decision,
    nextStep: nextSteps[decision],
    jobs
  };
}
