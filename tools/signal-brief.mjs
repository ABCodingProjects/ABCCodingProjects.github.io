import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chart } from "./refresh-signal.mjs";

export function comparison(previous, current) {
  for (const snapshot of [previous,current]) {
    chart(snapshot.data,snapshot.meta.end_date,snapshot.meta.as_of);
  }
  if ((Date.parse(current.meta.end_date) - Date.parse(previous.meta.end_date)) !== 86400000) {
    throw Error("Comparison requires consecutive completed UTC days.");
  }
  const counts = snapshot => new Map(snapshot.data
    .filter(row => row.date === snapshot.meta.end_date && row.model_permaslug !== "other")
    .map(row => [row.model_permaslug, Number(row.total_tokens)]));
  const before = counts(previous);
  const changes = [...counts(current)].filter(([model])=>before.has(model))
    .map(([model,tokens])=>({model,tokens,prior:before.get(model),delta:tokens-before.get(model)}))
    .sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  return {coverage:"OpenRouter only, models present on both days",source:"https://openrouter.ai/rankings",
    previous:previous.meta,current:current.meta,changes:changes.slice(0,5)};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const paths=process.argv.slice(2);
    if (paths.length!==2) throw Error("Pass the previous and current snapshot paths.");
    const [previous,current]=await Promise.all(paths.map(async path=>JSON.parse(await readFile(path,"utf8"))));
    console.log(JSON.stringify(comparison(previous,current),null,2));
  } catch(error) { console.error(error.message); process.exitCode=1; }
}
