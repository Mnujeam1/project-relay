import test from "node:test";
import assert from "node:assert/strict";
import {reconcile} from "../web/gate.mjs";
import {mkdtempSync,writeFileSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFileSync,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const A="a".repeat(40), B="b".repeat(40);
const record={agent:"Codex",claim:"done",commit:A,required:["unit"]};
const row=(state,commit=A,name="unit")=>({state,commit,name});
const obs=(checks=[],extra={})=>({commit:A,dirty:false,checks,...extra});
test("only the exact observed revision and required successes verify",()=>{
 assert.equal(reconcile({record,observed:obs([row("pass")])}).state,"verified");
 assert.equal(reconcile({record,observed:obs([row("pass",B)])}).state,"unverified");
 assert.equal(reconcile({record,observed:obs([row("pass",B)],{commit:B})}).state,"blocked");
});
test("worktree, run state and policy remain separate",()=>{
 const observed=obs([row("pass")]);
 assert.equal(reconcile({record,observed:{...observed,dirty:true}}).state,"blocked");
 assert.equal(reconcile({record:{...record,claim:"in_progress"},observed}).state,"in_progress");
 assert.equal(reconcile({record,observed},{required:["unit","lint"]}).state,"unverified");
 assert.equal(reconcile({record,observed},{required:null}).state,"unverified");
});
test("exact failure blocks even if another receipt claims pass",()=>{
 assert.equal(reconcile({record,observed:obs([row("pass"),row("fail")])}).state,"blocked");
});
test("pending does not become pass, and old failed check does not block a new, proven head",()=>{
 assert.equal(reconcile({record,observed:obs([row("pass"),row("unknown")])}).state,"unverified");
 assert.equal(reconcile({record,observed:obs([row("fail",B),row("pass")])}).state,"verified");
});
test("trusted local execution binds check to Git HEAD and refuses dirty worktree",()=>{
 const d=mkdtempSync(path.join(tmpdir(),"relay-test-")), repo=path.join(d,"repo");
 const cli=fileURLToPath(new URL("../bin/relay.mjs",import.meta.url));
 const git=(...args)=>execFileSync("git",args,{stdio:["ignore","pipe","ignore"],encoding:"utf8"}).trim();
 try{
  git("init","-q",repo);
  writeFileSync(path.join(repo,"file.txt"),"sample");
  git("-C",repo,"add","file.txt");git("-C",repo,"-c","user.name=Relay Test","-c","user.email=fixture@example.test","-c","commit.gpgsign=false","commit","-qm","fixture");
  const commit=git("-C",repo,"rev-parse","HEAD");
  const h=path.join(d,"handoff.json"),p=path.join(d,"policy.json"),flag=path.join(d,"ran");
  writeFileSync(h,JSON.stringify({...record,commit,required:[],commands:{unit:["failing-not-used"]}}));
  writeFileSync(p,JSON.stringify({required:["unit"],commands:{unit:[process.execPath,"-e","require('node:fs').writeFileSync("+JSON.stringify(flag)+",'ran')"]}}));
  const args=[cli,"run","--repo",repo,"--record",h,"--policy",p,"--json"];
  const clean=spawnSync(process.execPath,args,{encoding:"utf8"});
  assert.equal(clean.status,0,clean.stderr);assert.equal(JSON.parse(clean.stdout).receipts[0].commit,commit);
  assert.ok(existsSync(flag));
  rmSync(flag);
  writeFileSync(path.join(repo,"file.txt"),"changed");
  const dirty=spawnSync(process.execPath,args,{encoding:"utf8"});
  assert.equal(dirty.status,2,dirty.stderr);assert.equal(existsSync(flag),false);
 }finally{rmSync(d,{recursive:true,force:true});}
});
