"use strict";
(() => {
  const byId = id => document.getElementById(id);
  const status = byId("status");
  let baseline, build, report;
  let generation = 0;
  let sample = false;

  function updateButtons(busy = false) {
    for (const button of document.querySelectorAll(".checker button:not(.art-toggle)")) {
      button.disabled = busy && button.id !== "reset";
    }
    byId("compare").disabled = busy || !baseline || !build;
    byId("save-base").hidden = !baseline || sample;
  }

  function invalidate() {
    generation++;
    report = null;
    byId("evidence").hidden = true;
    byId("changes").replaceChildren();
    byId("brief").textContent = "";
    status.textContent = "";
  }

  function reset() {
    invalidate();
    baseline = build = null;
    sample = false;
    byId("base-name").textContent = "Select a known-good folder or a saved baseline.";
    byId("build-name").textContent = "Select the folder you plan to publish.";
    updateButtons();
  }

  async function snapshot(files, job) {
    if (!window.crypto?.subtle) throw Error("Open this checker locally or over HTTPS to use SHA-256.");
    const entries = [];
    const paths = new Set();
    for (const file of files) {
      if (job !== generation) return;
      const path = file.webkitRelativePath.split("/").slice(1).join("/");
      if (!path || path.includes("\\") || paths.has(path)) throw Error("Choose one folder with unique relative file paths.");
      if (file.size > 128 * 1024 * 1024) throw Error("For files over 128 MiB, use the streaming Sentinel command-line checker.");
      paths.add(path);
      status.textContent = "Hashing file " + (entries.length + 1) + " of " + files.length;
      const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const sha256 = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("");
      entries.push({path, sha256});
    }
    return entries.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  }

  function manifest(files, release) {
    const value = {schema:"sentinel.approved-release.v1", release, files};
    integrity.readApprovedEntries(value);
    return value;
  }

  function bindPicker(button, input, side) {
    const picker = byId(input);
    byId(button).onclick = () => picker.click();
    picker.onchange = async () => {
      const files = Array.from(picker.files);
      picker.value = "";
      if (!files.length) return;
      if (sample) reset();
      invalidate();
      const job = generation;
      if (side === "base") baseline = null;
      else build = null;
      const name = byId(side + "-name");
      name.textContent = "Reading selection…";
      updateButtons(true);
      try {
        if (input === "baseline") {
          const value = JSON.parse(await files[0].text());
          if (job !== generation) return;
          integrity.readApprovedEntries(value);
          baseline = manifest(value.files.map(({path,sha256}) => ({path,sha256})),value.release);
          name.textContent = baseline.release + " · " + baseline.files.length + " files";
        } else {
          const entries = await snapshot(files, job);
          if (job !== generation) return;
          const folder = files[0].webkitRelativePath.split("/")[0];
          if (side === "base") baseline = manifest(entries,"release-" + Date.now());
          else build = entries;
          name.textContent = folder + " · " + entries.length + " files";
        }
        status.textContent = baseline && build ? "Ready to compare" : "";
      } catch (error) {
        if (job !== generation) return;
        name.textContent = "Choose another selection.";
        status.textContent = error instanceof SyntaxError ? "Invalid JSON. Choose a saved Sentinel baseline." : error.message;
      } finally {
        if (job === generation) updateButtons();
      }
    };
  }

  function showResults() {
    const checked = integrity.compareRelease(baseline, build);
    byId("brief").textContent = integrity.brief(checked);
    report = checked;
    const changed = report.changes.length;
    byId("verdict").textContent = (sample ? "Sample · " : "") +
      (changed ? changed + (changed === 1 ? " difference" : " differences") : "Files match");
    byId("scope").textContent = report.approvedFiles + " trusted · " + report.checkedFiles +
      " current · " + new Date(report.checkedAt).toLocaleString();
    const counts = {modified:0,missing:0,unexpected:0};
    const results = document.createDocumentFragment();
    for (const change of report.changes) {
      counts[change.kind]++;
      const item = document.createElement("details");
      const heading = document.createElement("summary");
      const label = document.createElement("strong");
      label.className = change.kind;
      label.textContent = change.kind === "unexpected" ? "Added" : change.kind === "missing" ? "Missing" : "Modified";
      heading.append(label, document.createTextNode(change.path));
      const hashes = document.createElement("pre");
      hashes.textContent = ["Trusted SHA-256  " + (change.expected || "Absent"), "Current SHA-256  " + (change.observed || "Absent")].join("\n");
      item.append(heading, hashes);
      results.append(item);
    }
    byId("changes").replaceChildren(results);
    const same = report.approvedFiles - counts.modified - counts.missing;
    byId("totals").replaceChildren(...Object.entries({Unchanged:same, Modified:counts.modified, Missing:counts.missing, Added:counts.unexpected}).map(([name,n]) => {
      const stat = document.createElement("span");
      stat.textContent = name + " · " + n;
      return stat;
    }));
    byId("evidence").hidden = false;
    status.textContent = changed ? "Review differences below." : "Comparison complete.";
    byId("evidence").scrollIntoView({block:"nearest"});
  }

  function download(value, suffix) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+"\n"],{type:"application/json"}));
    link.download = value.release + suffix + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  byId("example").onclick = async () => {
    reset();
    sample = true;
    const job = generation;
    updateButtons(true);
    const file = (path,text) => ({webkitRelativePath:"sample/"+path, arrayBuffer:()=>new TextEncoder().encode(text)});
    const common = file("styles.css","body { color: white; }");
    try {
      const trusted = await snapshot([common,file("index.html","First edition"),file("assets/logo.png","logo")],job);
      const current = await snapshot([common,file("index.html","Second edition"),file("notes.txt","release notes")],job);
      if (job !== generation) return;
      baseline = manifest(trusted,"sample-site");
      build = current;
      byId("base-name").textContent = "Sample · Original website";
      byId("build-name").textContent = "Sample · Revised website";
      showResults();
    } catch(error) {
      if (job === generation) status.textContent = error.message;
    } finally {
      if (job === generation) updateButtons();
    }
  };
  bindPicker("choose-base","base-files","base");
  bindPicker("choose-build","build-files","build");
  bindPicker("import-base","baseline","base");
  byId("reset").onclick = reset;
  byId("save-base").onclick = () => download(baseline,"-baseline");
  byId("compare").onclick = showResults;
  byId("report").onclick = () => download(report,"-report");
})();
