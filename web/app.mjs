import {reconcile,issueLabels} from "./gate.mjs";
const el=id=>document.getElementById(id);
const statusNames={verified:"Evidence matches",blocked:"Handoff blocked",unverified:"Not verified",in_progress:"Work in progress"};
const statusInfo={
 verified:"The claim and required checks match the reported revision. This is not proof of merge or deployment.",
 blocked:"A check failed or the evidence contradicts the claim. Resolve it before relying on the handoff.",
 unverified:"Evidence is missing, stale or inconsistent. Do not mark this handoff complete.",
 in_progress:"The available evidence matches, but the agent did not claim completion.",
};
const issueText=issueLabels;
let fixtures=[], current=null, summary="";
function node(tag,text,dir){const x=document.createElement(tag);x.textContent=text;if(dir)x.dir=dir;return x;}
function render(input,policy){
 const r=reconcile(input,{required:policy});
 el("result").textContent=statusNames[r.state];el("result").dataset.state=r.state;
 el("meaning").textContent=statusInfo[r.state];
 el("commits").replaceChildren();
 for(const [title,v] of [["Claimed revision",r.meta.agentCommit],["Observed revision",r.meta.head]]){
   el("commits").append(node("dt",title),node("dd",v||"Unknown",v?"ltr":null));
 }
 const list=el("findings");list.replaceChildren();
 for(const item of r.issues.filter(x=>!x.check))list.append(node("li",issueText[item.code]));
 for(const check of r.checks){
   const entry=node("li",issueText[check.why]||check.why);entry.append(document.createTextNode(" · "),node("bdi",check.name));entry.dataset.state=check.state;list.append(entry);
 }
 el("expected").textContent=current?`Expected for this scenario: ${statusNames[current.expected.state]||current.expected.state}`:"";
 summary=["Project Relay — submitted evidence, not an independent CI run", "Verdict: "+r.state,"Claim commit: "+(r.meta.agentCommit||"unknown"),
   "Observed HEAD: "+(r.meta.head||"unknown"),"Required: "+policy.join(", "),...r.issues.map(x=>"- "+x.code+(x.check?" ("+x.check+")":"")),
   "Next: continue from the observed revision; do not merge or deploy based on this summary."].join("\n");
 el("copy").hidden=false;el("copyStatus").textContent="";
}
const policy=()=>el("policy").value.split(",").map(x=>x.trim()).filter(Boolean);
function run(){
 try{render(JSON.parse(el("input").value),policy());}
 catch{clearResult("Invalid JSON. Check your input or load a synthetic scenario.");}
}
function clearResult(why="This preview compares the evidence you provide. It does not run checks."){
  el("result").textContent="Waiting for evidence";delete el("result").dataset.state;
  el("meaning").textContent=why;el("findings").replaceChildren();el("commits").replaceChildren();el("expected").textContent="";
  el("copy").hidden=true;el("copyStatus").textContent="";summary="";
}
function select(row){
 if(!row)return;
 current=row;el("cases").value=row.id;el("policy").value=(row.policy?.required??row.record.required??[]).join(", ");
 const {record,observed}=row;el("input").value=JSON.stringify({record,observed},null,2);run();
}
el("compare").onsubmit=e=>{e.preventDefault();run();};
el("cases").onchange=e=>{const row=fixtures.find(f=>f.id===e.target.value);if(row)select(row);else{current=null;clearResult();}};
el("preset").onclick=()=>select(fixtures.find(f=>f.expected?.issues?.some(x=>(typeof x==="string"?x:x.code)==="check_stale"))??fixtures[0]);
el("clear").onclick=()=>{el("input").value="";el("policy").value="";el("cases").value="";current=null;clearResult();el("input").focus();};
for(const id of ["input","policy"])el(id).oninput=()=>{current=null;el("cases").value="";clearResult();};
el("copy").onclick=async()=>{if(summary)try{await navigator.clipboard.writeText(summary);el("copyStatus").textContent="Copied.";}catch{el("copyStatus").textContent="This browser did not allow clipboard access.";}};
try{
 const r=await fetch("./handoffs.json",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
 if(!r.ok)throw new Error();
 fixtures=await r.json();
 for(const row of fixtures){const o=node("option",row.title);o.value=row.id;el("cases").append(o);}
}catch{el("preset").disabled=true;}
