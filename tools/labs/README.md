# Sentinel and Swarm release lab

Sentinel compares a local staging directory with a release that a human has approved. It inventories relative file paths and SHA-256 hashes, then reports which files were modified, removed, or added. Swarm turns the JSON report into a release brief with the exact file evidence and a proposed next step.

## Try it locally

Run these commands from the repository root using Node.js 20 or later and a shell with UTF-8 output redirection such as PowerShell 7. Replace the example paths with local directories under your control.

```text
node tools/labs/sentinel.mjs approve ./approved-build ./release-1.json release-1
node tools/labs/sentinel.mjs check ./local-staging ./release-1.json > ./release-check.json
node tools/labs/swarm.mjs ./release-check.json
```

Create the manifest from a known-good build before checking a separate staging copy. Keep the manifest and evidence outside the staging directory. Supply a new manifest filename for each approved release. The approval command refuses to replace an existing file.

The check exits with code `0` for a match, `2` for file drift, and `1` for an error. Both successful comparisons and drift produce JSON on standard output. Keep the staging copy stable during a comparison so the result describes one release.

These prototypes run against local files. Sentinel verifies artifact integrity. Swarm uses a deterministic template and requires no API credentials or model calls. A human reviews the brief and decides whether a release correction is warranted.

## Check a deployment

Start with a local static server bound to a literal loopback address. Approve the exact bytes the server will serve. If your deployment workflow transforms the files, create the manifest from the build output.

```text
node tools/labs/sentinel.mjs check-deployed http://127.0.0.1:4173/ ./release-1.json > ./deployment-check.json
node tools/labs/swarm.mjs ./deployment-check.json
```

Sentinel accepts loopback origins and the exact HTTPS project base `https://abcodingprojects.github.io/ABCCodingProjects.github.io/`. It requests only the approved paths. A redirect is recorded as unavailable at the approved URL. The checker limits a run to 100 paths, four concurrent requests, 2 MiB per response, three seconds per attempt, and 20 seconds overall. HTTPS uses normal certificate validation.

Each file records the most recent observation and a timestamp. An anomaly gets one retry. Two identical mismatching SHA-256 values confirm drift. Repeated unavailability is reported separately. A match on retry is marked recovered, and other mixed outcomes are inconclusive. The check exits with code `0` when the last observations all match and `2` when any result still needs attention. The evidence is scoped to the manifest inventory and the time of the request.

## Review a release

```text
node tools/labs/swarm.mjs review ./local-staging ./release-1.json
```

Swarm runs three fixed checks in parallel and writes one JSON report. Sentinel compares the staging files to the approved release. The link check verifies static HTML links, asset references, and fragments that resolve within staging. The Signal check runs the existing fixture tests from the trusted review tool checkout. External links and JavaScript-generated references are outside the link check’s scope.

The report includes evidence and a decision for each check. `pass` exits with `0`, `hold` exits with `2` for a known blocker, and `investigate` exits with `1` when a check could not verify its input and there is no known blocker. The report supports a human release decision.

## Verify

```text
node --test tools/labs/labs.test.mjs
```

The tests build controlled temporary staging copies and launch an isolated loopback server. They exercise file drift, approval safeguards, deployed response limits, retry outcomes, and the evidence in both briefs.
