import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "./refresh-signal.mjs";
import { comparison } from "./signal-brief.mjs";
import { mkdtemp, mkdir, copyFile, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const snap=(date,tokens)=>({meta:{end_date:date,start_date:date,as_of:date+"T02:00:00Z"}, data:[
  {date,model_permaslug:"<test-model>",total_tokens:tokens},
  {date,model_permaslug:"other",total_tokens:"400"}
]});
test("charts escape model names and omit pooled traffic",()=>{
  const s=snap("2026-12-08","200");
  const html=chart(s.data,s.meta.end_date,s.meta.as_of);
  assert.ok(html.includes("&lt;test-model&gt;") && !html.includes("<test-model>") && !html.includes(">other<"));
  for(const invalid of ["bad",-1,Number.MAX_SAFE_INTEGER+1]) {
    assert.throws(()=>chart(snap(s.meta.end_date,invalid).data,s.meta.end_date,s.meta.as_of));
  }
});
test("brief compares observed volume on adjacent days",()=>{
  const previous=snap("2026-12-08","100");
  assert.equal(comparison(previous,snap("2026-12-09","140")).changes[0].delta,40);
  assert.throws(()=>comparison(previous,snap("2026-12-10","140")));
});

test("authenticated refresh archives a valid result and preserves it after a failed pull", async t=>{
  const dir=await mkdtemp(join(tmpdir(),"shl-signal-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await Promise.all(["signal","tools"].map(name=>mkdir(join(dir,name))));
  const page=join(dir,"signal","index.html");
  await writeFile(page,"<!-- signal-snapshot -->old<!-- /signal-snapshot -->");
  const module=join(dir,"tools","refresh-signal.mjs");
  await copyFile(new URL("./refresh-signal.mjs",import.meta.url),module);
  const {refresh}=await import(pathToFileURL(module).href);
  const saved=process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY="fixture-key";
  t.after(()=>{if(saved===undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY=saved;});
  const mocked=t.mock.method(globalThis,"fetch",async (url,options)=>{
    assert.equal(url.origin,"https://openrouter.ai");
    assert.equal(options.headers.Authorization,"Bearer fixture-key");
    assert.equal(options.redirect,"error");
    const date=url.searchParams.get("end_date");
    return new Response(JSON.stringify(snap(date,45)));
  });
  const history=join(dir,"history");
  await refresh(history);
  const published=await readFile(page,"utf8");
  assert.ok(published.includes("Token usage on OpenRouter") && !published.includes("fixture-key"));
  assert.equal((await readdir(history)).length,1);
  mocked.mock.mockImplementation(async()=>new Response(null,{status:429}));
  await assert.rejects(refresh(history),/429/);
  assert.equal(await readFile(page,"utf8"),published);
});
