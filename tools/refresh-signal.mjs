import { readFile, writeFile, rename, rm, mkdir } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const page = new URL("../signal/index.html", import.meta.url);
const begin = "<!-- signal-snapshot -->";
const end = "<!-- /signal-snapshot -->";

export function chart(rows, date, asOf) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(asOf))) throw Error("Invalid snapshot date");
  const safe = value => String(value).replace(/[&<>"']/g, character => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]));
  const valid = rows.filter(r => r.date === date && r.model_permaslug !== "other");
  if (!valid.length || valid.some(r => typeof r.model_permaslug !== "string" || !/^\d+$/.test(String(r.total_tokens)) || !Number.isSafeInteger(Number(r.total_tokens)))) throw Error("Incomplete ranking snapshot");
  valid.sort((a,b) => Number(b.total_tokens) - Number(a.total_tokens));
  if (new Set(valid.map(r=>r.model_permaslug)).size !== valid.length || !Number(valid[0].total_tokens)) throw Error("Invalid rankings");
  const list = valid.slice(0,5).map(r => {
    const value = Number(r.total_tokens);
    const label = new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:2}).format(value);
    return '<li><span>'+safe(r.model_permaslug)+'</span><strong>'+label+'</strong><meter aria-label="'+safe(r.model_permaslug)+' tokens" min="0" max="'+valid[0].total_tokens+'" value="'+value+'"></meter></li>';
  }).join("\n");
  return '<section class="wrap labs-panel"><p class="eyebrow">Market activity</p><h2>Token usage on OpenRouter</h2><p>Top five models by reported prompt and completion tokens for the completed UTC day ending '+safe(date)+'. Counts cover OpenRouter traffic.</p><ol class="ranking">'+list+'</ol><small>Source: <a href="https://openrouter.ai/rankings">OpenRouter (openrouter.ai/rankings)</a>, as of '+safe(asOf)+'. Licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</small></section>';
}
export async function refresh(archiveDirectory) {
  if (!process.env.OPENROUTER_API_KEY) throw Error("Set OPENROUTER_API_KEY in the runner environment.");
  const date = new Date(Date.now()-86400000).toISOString().slice(0,10);
  const url = new URL("https://openrouter.ai/api/v1/datasets/rankings-daily");
  url.search = new URLSearchParams({start_date:date,end_date:date});
  const response = await fetch(url,{headers:{Authorization:"Bearer "+process.env.OPENROUTER_API_KEY}, redirect:"error",signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error("Rankings request failed: HTTP "+response.status);
  const payload = await response.json();
  if (payload.meta?.end_date !== date || payload.meta?.start_date !== date) throw Error("Source returned another window");
  const replacement = chart(payload.data,date,payload.meta.as_of);
  if (archiveDirectory) {
    const body = JSON.stringify(payload,null,2);
    const digest = createHash("sha256").update(body).digest("hex").slice(0,16);
    await mkdir(archiveDirectory,{recursive:true});
    const target = join(archiveDirectory,date+"-"+digest+".json");
    const staged = target+"."+randomUUID()+".tmp";
    try {
      await writeFile(staged,body,{flag:"wx"});
      await rename(staged,target);
    } finally { await rm(staged,{force:true}); }
  }
  const original = await readFile(page,"utf8");
  const parts = original.split(begin);
  if (parts.length !== 2 || parts[1].split(end).length !== 2) throw Error("Missing chart boundaries");
  const temp = new URL("../signal/.snapshot-"+randomUUID(),import.meta.url);
  try {
    await writeFile(temp,parts[0]+begin+"\n"+replacement+"\n"+end+parts[1].split(end)[1],{flag:"wx"});
    await rename(temp,page);
  } finally { await rm(temp,{force:true}); }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  refresh(process.argv[2]).catch(error=>{console.error(error.message);process.exitCode=1;});
}
