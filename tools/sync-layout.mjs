// Run from the repository root with node tools/sync-layout.mjs.
import { readFile, writeFile } from "node:fs/promises";

const home = await readFile("index.html", "utf8");
const header = home.slice(0, home.indexOf('  <main id="main">'));
const footer = home.slice(home.indexOf("  </main>"));
const routes = ["defence", "swarm", "studios", "sentinel", "signal"];

function relativeLinks(markup) {
  return markup.replaceAll('href="./#about"', 'href="../#about"').replaceAll('href="./">Home', 'href="../">Home').replaceAll(/((?:href|src)=")(?:\.\/)?(defence\/|styles\.css|script\.js|swarm\/|studios\/|sentinel\/|signal\/)/g, "$1../$2")
    .replace('href="./" aria-current="page"', 'href="../"');
}

for (const route of routes) {
  const path = route + "/index.html";
  const page = await readFile(path, "utf8");
  const main = page.slice(page.indexOf('  <main id="main">'), page.indexOf("  </main>"));
  const title = page.match(/<title>[^<]+<\/title>/)[0];
  const description = page.match(/<meta name="description" content="[^"]+">/)[0];
  const current = 'href="../' + route + '/"';

  const layout = relativeLinks(header)
    .replace(/<title>[^<]+<\/title>/, title)
    .replace(/<meta name="description" content="[^"]+">/, description)
    .replace('<body class="home">', '<body class="' + route + '">');
  const result = (layout + main + relativeLinks(footer))
    .replaceAll(current, current + ' aria-current="page"');
  if (result !== page) await writeFile(path, result);
}
