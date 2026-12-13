#!/usr/bin/env node
import {spawnSync} from "node:child_process";
import {readFileSync,statSync,realpathSync} from "node:fs";
import {reconcile,issueLabels} from "../web/gate.mjs";
const argv=process.argv.slice(2);
const usage=`Project Relay
  node bin/relay.mjs snapshot --repo /path/to/project
  node bin/relay.mjs verify --input combined.json --policy policy.json
  node bin/relay.mjs run --repo /trusted/project --record handoff.json --policy policy.json
Options: --json on verify/run.  Run only the checks in your trusted policy.
Exit codes: 0 verified (or snapshot), 2 blocked, 3 unverified/in progress, 64 usage, 1 operational error.`;
function option(flag){
  const i=argv.indexOf(flag);
  if(i<0)return null;
  if(!argv[i+1]||argv[i+1].startsWith("--"))throw new Error("Missing value for "+flag);
  return argv[i+1];
}
function load(path){
  if(!path||!statSync(path).isFile()||statSync(path).size>1024*1024)throw new Error("Expected a JSON file of at most 1 MiB.");
  return JSON.parse(readFileSync(path,"utf8"));
}
function gitEnv(){
  const env={...process.env,GIT_OPTIONAL_LOCKS:"0",GIT_TERMINAL_PROMPT:"0"};
  for(const key of Object.keys(env)) if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|CONFIG(?:_|$)|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES)/u.test(key))delete env[key];
  return env;
}
function snapshot(input){
  const cwd=realpathSync(input||".");
  const git=(args,check=true)=>{
    const r=spawnSync("git",["-c","core.fsmonitor=false","-c","core.untrackedCache=false","-C",cwd,...args],
      {encoding:"utf8",env:gitEnv(),timeout:8000,maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
    if(check && r.status!==0)throw new Error("Could not read the target Git repository or worktree.");
    return r.status===0?r.stdout.trim():null;
  };
  const root=git(["rev-parse","--show-toplevel"]);
  const head=git(["rev-parse","--verify","HEAD"],false);
  const status=git(["status","--porcelain=v1","--untracked-files=normal","--ignore-submodules=none"],false);
  const branch=git(["symbolic-ref","--quiet","--short","HEAD"],false);
  return {root,commit:head,dirty:status===null?null:status.length>0,branch,checks:[]};
}
function report(result,observed,origin){
  const safeObs=observed?{commit:observed.commit,dirty:observed.dirty,branch:observed.branch??null}:null;
  if(argv.includes("--json"))console.log(JSON.stringify({origin,result,observed:safeObs,receipts:Array.isArray(observed?.checks)?observed.checks.map(x=>({name:x?.name,state:x?.state,commit:x?.commit,durationMs:Number.isFinite(x?.durationMs)?x.durationMs:undefined,exitCode:Number.isInteger(x?.exitCode)?x.exitCode:undefined})):[]},null,2));
  else {
    console.log(`VERDICT: ${result.state.toUpperCase()} · ${origin}`);
    for(const issue of result.issues)console.log(`- ${issueLabels[issue.code]??issue.code}${issue.check?": "+issue.check:""}`);
    for(const row of result.checks)console.log(`  ${row.name}: ${row.state}`);
    console.log("Not proof of a merge, deployment, code review, or untested behavior.");
  }
  process.exitCode=result.state==="verified"?0:result.state==="blocked"?2:3;
}
function run(config,repo){
  if(!Array.isArray(config.required)||!config.required.length||config.required.length>50 ||
     !config.required.every(n=>typeof n==="string"&&/^[A-Za-z0-9][A-Za-z0-9 ._:/-]{0,79}$/u.test(n)) ||
     new Set(config.required).size!==config.required.length)throw new Error("Set a unique nonempty required list in your trusted policy.");
  const start=snapshot(repo);
  const receipts=[];
  if(start.dirty===false&&start.commit){
    for(const name of config.required){
      const spec=config.commands?.[name];
      if(!Array.isArray(spec)||!spec.length||spec.length>20||!spec.every(a=>typeof a==="string"&&a.length>0&&a.length<=2000))
        continue;
      const before=snapshot(start.root);
      if(before.dirty!==false||before.commit!==start.commit)break;
      const stamp=Date.now();
      const r=spawnSync(spec[0],spec.slice(1),{cwd:start.root,timeout:60000,shell:false,env:gitEnv(),stdio:"ignore"});
      const after=snapshot(start.root);
      const stable=after.dirty===false&&after.commit===before.commit;
      receipts.push({name,commit:before.commit,state:!stable||r.error||r.status===null?"unknown":r.status===0?"pass":"fail",
        durationMs:Date.now()-stamp,exitCode:r.status});
      if(!stable)break;
    }
  }
  const end=snapshot(start.root);
  return {...end,checks:receipts};
}
try{
  const cmd=argv[0];
  if(!cmd||["--help","-h"].includes(cmd))console.log(usage);
  else if(cmd==="snapshot"){
    const {root,...s}=snapshot(option("--repo"));console.log(JSON.stringify(s,null,2));
  } else if(cmd==="verify"){
    const input=load(option("--input")), policy=load(option("--policy"));
    report(reconcile(input,{required:policy.required??null}),input.observed,"supplied evidence, not independently collected");
  } else if(cmd==="run"){
    const record=load(option("--record")), policy=load(option("--policy"));
    // Refuse to run even a trusted command if the requested candidate is not checked out.
    const repo=option("--repo"), initial=snapshot(repo);
    const observed=record.commit===initial.commit && record.claim!=="blocked"?run(policy,repo):initial;
    report(reconcile({record,observed},{required:policy.required??null}),observed,"locally observed repository and check exits");
  } else {console.error(usage);process.exitCode=64;}
}catch(e){console.error("Project Relay: "+e.message);process.exitCode=1;}
