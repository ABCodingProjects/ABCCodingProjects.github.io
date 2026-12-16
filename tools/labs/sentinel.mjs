import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { checkDeployment } from "./deployment.mjs";

import integrity from "../../sentinel/integrity.js";
const {validateRelease, readApprovedEntries, compareRelease} = integrity;

function localPath(value) {
  if (!value || /^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(value)) {
    throw new Error("Use a local filesystem path.");
  }
  return resolve(value);
}

function outside(root, path) {
  const offset = relative(root, path);
  return isAbsolute(offset) || offset === ".." || offset.startsWith(".." + sep);
}

async function snapshot(root, directory = root) {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  for (const entry of entries) {
    const source = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await snapshot(root, source));
    } else if (entry.isFile()) {
      const path = relative(root, source).split(sep).join("/");
      if (path.includes("\\")) throw new Error("Release filenames must use portable path separators.");
      const hash = createHash("sha256");
      for await (const chunk of createReadStream(source)) hash.update(chunk);
      files.push({ path, sha256: hash.digest("hex") });
    } else {
      throw new Error("Staging must contain only directories and regular files: " + JSON.stringify(relative(root, source)));
    }
  }
  return files;
}

async function main() {
  const [operation, stagingArg, manifestArg, release, ...extra] = process.argv.slice(2);
  if (!["approve", "check", "check-deployed"].includes(operation) || !stagingArg || !manifestArg || extra.length
      || (operation === "approve" ? !release : release !== undefined)) {
    throw new Error("Usage: sentinel.mjs approve <staging-dir> <manifest.json> <release-id> | check <staging-dir> <manifest.json> | check-deployed <base-url> <manifest.json>");
  }
  const manifestPath = localPath(manifestArg);
  if (operation === "check-deployed") {
    if (!(await lstat(manifestPath)).isFile()) throw new Error("The approved manifest must be a regular file.");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    const report = await checkDeployment(stagingArg, manifest.release, readApprovedEntries(manifest));
    console.log(JSON.stringify(report, null, 2));
    if (report.result !== "match") process.exitCode = 2;
    return;
  }

  const stagingPath = localPath(stagingArg);
  if (!(await lstat(stagingPath)).isDirectory()) throw new Error("Staging must be a local directory.");
  const root = await realpath(stagingPath);
  if (!outside(root, await realpath(dirname(manifestPath)))) {
    throw new Error("Store the approved manifest outside staging.");
  }

  if (operation === "approve") {
    validateRelease(release);
    const files = await snapshot(root);
    if (!files.length) throw new Error("Cannot approve an empty release.");
    const manifest = { schema: "sentinel.approved-release.v1", release, files };
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
    return;
  }

  if (!(await lstat(manifestPath)).isFile()) throw new Error("The approved manifest must be a regular file.");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  readApprovedEntries(manifest);
  const files = await snapshot(root);
  const report = compareRelease(manifest, files);
  console.log(JSON.stringify(report, null, 2));
  if (report.result === "drift") process.exitCode = 2;
}

main().catch(error => {
  console.error("Sentinel: " + error.message);
  process.exitCode = 1;
});
