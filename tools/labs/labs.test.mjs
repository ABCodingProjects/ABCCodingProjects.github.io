import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const runFile = promisify(execFile);

function run(tool, ...args) {
  const script = fileURLToPath(new URL(tool + ".mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  if (result.error) throw result.error;
  return result;
}

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "shl-labs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const staging = join(root, "staging");
  const manifest = join(root, "approved.json");
  const evidence = join(root, "evidence.json");
  await mkdir(join(staging, "assets"), { recursive: true });
  await writeFile(join(staging, "index.html"), "<title>Approved staging</title>");
  await writeFile(join(staging, "assets", "main.css"), "body { color: white; }");
  return { root, staging, manifest, evidence };
}

test("a local release is approved, checked, and summarized", async t => {
  const { staging, manifest, evidence } = await fixture(t);
  const approve = run("sentinel", "approve", staging, manifest, "release-1");
  assert.equal(approve.status, 0, approve.stderr);
  const check = run("sentinel", "check", staging, manifest);
  assert.equal(check.status, 0, check.stderr);
  const report = JSON.parse(check.stdout);
  assert.deepEqual(report.changes, []);
  assert.equal(report.result, "match");
  assert.equal(report.checkedFiles, 2);

  await writeFile(evidence, check.stdout);
  const swarm = run("swarm", evidence);
  assert.equal(swarm.status, 0, swarm.stderr);
  assert.match(swarm.stdout, /Staging matches the approved release manifest/);
});

test("drift records full hashes and the brief cites missing, changed, and added files", async t => {
  const { staging, manifest, evidence } = await fixture(t);
  assert.equal(run("sentinel", "approve", staging, manifest, "release-2").status, 0);
  const approvedBytes = await readFile(manifest, "utf8");
  await writeFile(join(staging, "index.html"), "<title>Changed staging</title>");
  await rm(join(staging, "assets", "main.css"));
  await writeFile(join(staging, "unexpected.html"), "sandbox test file");

  const check = run("sentinel", "check", staging, manifest);
  assert.equal(check.status, 2, check.stderr);
  const report = JSON.parse(check.stdout);
  assert.equal(report.result, "drift");
  assert.deepEqual(report.changes.map(({ path, kind }) => [path, kind]), [
    ["assets/main.css", "missing"], ["index.html", "modified"], ["unexpected.html", "unexpected"]
  ]);
  const modified = report.changes[1];
  assert.match(modified.expected, /^[a-f0-9]{64}$/);
  assert.notEqual(modified.observed, modified.expected);
  assert.equal(await readFile(manifest, "utf8"), approvedBytes);

  await writeFile(evidence, check.stdout);
  const swarm = run("swarm", evidence);
  assert.equal(swarm.status, 0, swarm.stderr);
  assert.match(swarm.stdout, /1 modified, 1 missing, 1 unexpected/);
  assert.ok(swarm.stdout.includes(modified.expected));
  assert.ok(swarm.stdout.includes(modified.observed));
  assert.match(swarm.stdout, /separate investigation/);
});

test("approval refuses to replace a baseline or create one inside staging", async t => {
  const { staging, manifest } = await fixture(t);
  assert.equal(run("sentinel", "approve", staging, manifest, "release-1").status, 0);
  assert.equal(run("sentinel", "approve", staging, manifest, "release-2").status, 1);
  assert.equal(JSON.parse(await readFile(manifest, "utf8")).release, "release-1");
  const inside = run("sentinel", "approve", staging, join(staging, "approved.json"), "release-2");
  assert.equal(inside.status, 1);
  assert.match(inside.stderr, /outside staging/);
});

test("Sentinel rejects symlink entries and remote paths", async t => {
  const { root, staging, manifest } = await fixture(t);
  const outside = join(root, "outside");
  await mkdir(outside);
  await symlink(outside, join(staging, "linked"), process.platform === "win32" ? "junction" : "dir");
  const linked = run("sentinel", "approve", staging, manifest, "release-3");
  assert.equal(linked.status, 1);
  assert.match(linked.stderr, /regular files/);
  const remote = run("sentinel", "check", "https://example.invalid/", manifest);
  assert.equal(remote.status, 1);
  assert.match(remote.stderr, /local filesystem path/);
});

test("Swarm rejects internally inconsistent evidence", async t => {
  const { evidence } = await fixture(t);
  await writeFile(evidence, JSON.stringify({
    schema: "sentinel.release-check.v1",
    release: "release-1",
    checkedAt: "2026-12-10T12:00:00.000Z",
    approvedFiles: 2,
    checkedFiles: 1,
    result: "match",
    changes: []
  }));
  const swarm = run("swarm", evidence);
  assert.equal(swarm.status, 1);
  assert.match(swarm.stderr, /counts do not reconcile/);
});

async function localServer(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return "http://127.0.0.1:" + server.address().port + "/staging/";
}

async function checkDeployment(base, manifest) {
  const script = fileURLToPath(new URL("sentinel.mjs", import.meta.url));
  try {
    const result = await runFile(process.execPath, [script, "check-deployed", base, manifest], { encoding: "utf8" });
    return { code: 0, ...result };
  } catch (error) {
    if (Number.isInteger(error.code)) return error;
    throw error;
  }
}

test("deployed evidence separates matching, drift, absent, oversized, recovered and inconclusive files", async t => {
  const { staging, manifest, evidence } = await fixture(t);
  const bodies = {
    "assets/main.css": "body { color: white; }",
    "index.html": "<title>Approved staging</title>",
    "absent.html": "approved",
    "big.html": "approved",
    "redirect.html": "approved",
    "recovered.html": "approved",
    "unstable.html": "approved",
    "name with #.txt": "approved"
  };
  for (const [path, body] of Object.entries(bodies)) await writeFile(join(staging, path), body);
  assert.equal(run("sentinel", "approve", staging, manifest, "deployed-1").status, 0);
  const requests = new Map();
  const base = await localServer(t, (req, res) => {
    const path = decodeURIComponent(req.url.slice("/staging/".length));
    const attempt = (requests.get(path) ?? 0) + 1;
    requests.set(path, attempt);
    if (path === "absent.html" || path === "recovered.html" && attempt === 1) {
      res.writeHead(path === "absent.html" ? 404 : 503).end();
    } else if (path === "big.html") {
      res.writeHead(200, { "content-length": String(4 * 1024 * 1024) });
      res.end("oversized response");
    } else if (path === "redirect.html") {
      res.writeHead(302, { location: "/staging/not-approved.html" }).end();
    } else if (path === "index.html" || path === "unstable.html") {
      res.end(path === "index.html" ? "constant drift" : "changed-" + attempt);
    } else {
      res.end(bodies[path]);
    }
  });

  const check = await checkDeployment(base, manifest);
  assert.equal(check.code, 2, check.stderr);
  const report = JSON.parse(check.stdout);
  assert.equal(report.result, "drift");
  assert.deepEqual(report.counts, { matched: 3, drift: 1, unavailable: 3, unconfirmed: 1 });
  assert.deepEqual([...requests.keys()].sort(), Object.keys(bodies).sort());
  const files = Object.fromEntries(report.files.map(file => [file.path, file]));
  assert.equal(files["index.html"].confirmation, "confirmed");
  assert.equal(files["index.html"].firstObservation.observed, files["index.html"].lastObservation.observed);
  assert.equal(files["absent.html"].lastObservation.httpStatus, 404);
  assert.equal(files["big.html"].lastObservation.reason, "body-too-large");
  assert.equal(files["redirect.html"].lastObservation.reason, "redirect");
  assert.equal(files["recovered.html"].confirmation, "recovered");
  assert.equal(files["recovered.html"].firstObservation.httpStatus, 503);
  assert.equal(files["unstable.html"].confirmation, "inconclusive");
  assert.notEqual(files["unstable.html"].firstObservation.observed, files["unstable.html"].lastObservation.observed);
  assert.ok(Date.parse(files["index.html"].lastObservation.observedAt));

  await writeFile(evidence, check.stdout);
  const swarm = run("swarm", evidence);
  assert.equal(swarm.status, 0, swarm.stderr);
  assert.match(swarm.stdout, /1 confirmed drift, 3 unavailable, 1 inconclusive/);
  assert.match(swarm.stdout, /First: unavailable · HTTP 503/);
});

test("deployment check caps streamed bodies and request time", async t => {
  const { staging, manifest } = await fixture(t);
  assert.equal(run("sentinel", "approve", staging, manifest, "deployed-2").status, 0);
  const base = await localServer(t, (req, res) => {
    if (req.url.endsWith("/main.css")) {
      res.writeHead(200);
      res.write(Buffer.alloc(2 * 1024 * 1024));
      res.end("one extra byte would be enough");
    }
  });
  const check = await checkDeployment(base, manifest);
  assert.equal(check.code, 2, check.stderr);
  const report = JSON.parse(check.stdout);
  assert.equal(report.result, "unavailable");
  assert.deepEqual(report.files.map(file => [file.confirmation, file.lastObservation.reason]), [
    ["confirmed", "body-too-large"], ["confirmed", "request-timeout"]
  ]);
});

test("deployment check rejects out-of-scope bases before sending requests", async t => {
  const { staging, manifest } = await fixture(t);
  assert.equal(run("sentinel", "approve", staging, manifest, "deployed-3").status, 0);
  for (const url of ["https://example.invalid/", "http://127.0.0.2:4173/", "http://127.0.0.1:4173/?x=y"]) {
    const check = await checkDeployment(url, manifest);
    assert.equal(check.code, 1);
    assert.match(check.stderr, /approved Smokey Hollow Labs HTTPS project URL/);
  }
});

test("Swarm review passes trusted Signal tests, Sentinel and local links", async t => {
  const { staging, manifest } = await fixture(t);
  await mkdir(join(staging, "guide"));
  await writeFile(join(staging, "guide", "index.html"), '<section id="rules">Rules</section>');
  await writeFile(join(staging, "example.js"), 'throw new Error("Staging code must stay inert");');
  await writeFile(join(staging, "index.html"), [
    "<a href=guide/?a=1&amp;b=2#rules>Guide</a>",
    '<a href="#overview">Overview</a>',
    '<section id="overview">Hello</section>',
    '<link href="assets/main.css" rel="stylesheet">',
    '<script src="example.js"></script>',
    '<script>const example = \'<img src="inert.png">\';</script>',
    '<a href="https://example.invalid/">External</a>',
    '<!-- <img src="inert.png"> -->'
  ].join("\n"));
  assert.equal(run("sentinel", "approve", staging, manifest, "review-1").status, 0);
  const review = run("swarm", "review", staging, manifest);
  assert.equal(review.status, 0, review.stderr);
  const report = JSON.parse(review.stdout);
  assert.equal(report.decision, "pass");
  assert.deepEqual(report.jobs.map(job => [job.job, job.decision]), [
    ["sentinel-release", "pass"], ["site-links", "pass"], ["signal-tests", "pass"]
  ]);
  assert.equal(report.jobs[1].evidence.localReferences, 4);
  assert.ok(report.jobs[2].evidence.passed > 0);
});

test("Swarm review holds for known drift and invalid local references", async t => {
  const { staging, manifest } = await fixture(t);
  assert.equal(run("sentinel", "approve", staging, manifest, "review-2").status, 0);
  await writeFile(join(staging, "index.html"), '<a href="missing.html">Missing</a><a href="#absent">Fragment</a>');
  const review = run("swarm", "review", staging, manifest);
  assert.equal(review.status, 2, review.stderr);
  const report = JSON.parse(review.stdout);
  assert.equal(report.decision, "hold");
  assert.equal(report.jobs[0].evidence.changes[0].path, "index.html");
  assert.deepEqual(report.jobs[1].evidence.issues.map(issue => issue.issue), ["Missing local target", "Missing local fragment"]);
  assert.equal(report.jobs[2].decision, "pass");
});

test("Swarm review investigates unverifiable inputs and rejects remote paths", async t => {
  const { staging, manifest } = await fixture(t);
  const review = run("swarm", "review", staging, manifest);
  assert.equal(review.status, 1);
  const report = JSON.parse(review.stdout);
  assert.equal(report.decision, "investigate");
  assert.match(report.jobs[0].evidence.error, /Sentinel/);
  assert.deepEqual(report.jobs.slice(1).map(job => job.decision), ["pass", "pass"]);
  const remote = run("swarm", "review", "https://example.invalid/", manifest);
  assert.equal(remote.status, 1);
  assert.match(remote.stderr, /local filesystem paths/);
});
