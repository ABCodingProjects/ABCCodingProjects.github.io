import { lstat, readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const origin = "https://release.invalid/";

function entities(value) {
  const named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, entity) => {
    if (entity[0] !== "#") return named[entity.toLowerCase()];
    const code = entity[1].toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "\ufffd";
  });
}

function parseDocument(html) {
  const ids = new Set();
  const links = [];
  const markup = html.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/(<(?:script|style)\b(?:[^>"']|"[^"]*"|'[^']*')*>)[\s\S]*?<\/(?:script|style)\s*>/gi, "$1");
  for (const tag of markup.matchAll(/<([a-z][\w:-]*)(\s+(?:[^>"']|"[^"]*"|'[^']*')*)?\/?\s*>/gi)) {
    const name = tag[1].toLowerCase();
    for (const attribute of (tag[2] ?? "").matchAll(/\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const key = attribute[1].toLowerCase();
      const value = entities(attribute[2] ?? attribute[3] ?? attribute[4] ?? "");
      if (key === "id" || name === "a" && key === "name") ids.add(value);
      if (key === "href" || key === "src") links.push({ value: value.trim(), base: name === "base" });
    }
  }
  return { ids, links };
}

async function inventory(root, parent = "") {
  const files = [];
  for (const entry of await readdir(join(root, parent), { withFileTypes: true })) {
    const path = parent ? parent + "/" + entry.name : entry.name;
    if (entry.isDirectory()) files.push(...await inventory(root, path));
    else if (entry.isFile()) files.push(path);
    else throw new Error("Link checks require regular staging files and directories.");
  }
  return files;
}

function issueFor(page, link, documents, files) {
  const { value, base } = link;
  if (base) return "HTML base URLs require separate verification";
  if (value.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  try {
    const encodedPage = page.split("/").map(encodeURIComponent).join("/");
    const url = new URL(value, origin + encodedPage);
    if (url.origin + "/" !== origin) return "Invalid local URL";
    const parts = url.pathname.slice(1).split("/").map(decodeURIComponent);
    if (parts.some(part => /[/\\\u0000]/.test(part))) return "Invalid path segment";
    const path = parts.join("/");
    const index = path + (path && !path.endsWith("/") ? "/" : "") + "index.html";
    const target = files.has(path) ? path : files.has(index) ? index : null;
    if (!target) return "Missing local target";
    const fragment = decodeURIComponent(url.hash.slice(1));
    if (documents.has(target) && fragment && fragment.toLowerCase() !== "top"
      && !documents.get(target).ids.has(fragment)) return "Missing local fragment";
    return null;
  } catch {
    return "Invalid local URL encoding";
  }
}

export async function checkSiteLinks(staging) {
  if (!(await lstat(staging)).isDirectory()) throw new Error("Staging must be a local directory.");
  const files = new Set((await inventory(staging)).sort());
  const documents = new Map();
  for (const page of files) {
    if (/\.html?$/i.test(page)) documents.set(page, parseDocument(await readFile(join(staging, page), "utf8")));
  }
  if (!documents.size) throw new Error("Staging contains no HTML pages.");
  const issues = [];
  let localReferences = 0;
  for (const [page, doc] of documents) {
    for (const link of doc.links) {
      if (link.base || !/^(?:\/\/|[a-z][a-z0-9+.-]*:)/i.test(link.value)) localReferences++;
      const issue = issueFor(page, link, documents, files);
      if (issue) issues.push({ page, reference: link.value, issue });
    }
  }
  return { pages: documents.size, localReferences, issues };
}
