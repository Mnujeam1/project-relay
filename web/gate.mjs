// Deterministic reconciliation. A passed test is usable only for its exact revision.
const commit = x => typeof x==="string" && /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/u.test(x);
const checkName=x=>typeof x==="string" && /^[A-Za-z0-9][A-Za-z0-9 ._:/-]{0,79}$/u.test(x);
const obj=x=>x && typeof x==="object" && !Array.isArray(x)?x:{};
export const checkStates=["pass","fail","not_run","unknown"];
export function reconcile(input,{required:trusted}={}) {
  const {record:raw,observed:rawObservation}=obj(input);
  const hand=obj(raw), observation=obj(rawObservation);
  const issues=[], checks=[], meta={agent: typeof hand.agent==="string"?hand.agent.slice(0,80):null,
    agentCommit:commit(hand.commit)?hand.commit:null,head:commit(observation.commit)?observation.commit:null,
    dirty:typeof observation.dirty==="boolean"?observation.dirty:null,claim:typeof hand.claim==="string"?hand.claim:null};
  const add=(code,blocking,check)=>issues.push({code,blocking,...(check?{check}:{})});
  if(!meta.agent?.trim())add("missing_agent",false);
  if(!meta.agentCommit)add("missing_claim_commit",false);
  if(!meta.head)add("missing_observed_commit",false);
  if(meta.agentCommit && meta.head && meta.agentCommit!==meta.head)add("commit_mismatch",true);
  if(meta.dirty===true)add("dirty_worktree",true);
  else if(meta.dirty===null)add("unknown_worktree",false);
  if(meta.claim==="blocked")add("claim_blocked",true);
  else if(!["done","in_progress"].includes(meta.claim))add("invalid_claim",false);
  const wanted=trusted===undefined?hand.required:trusted;
  const validPolicy=Array.isArray(wanted)&&wanted.length>0&&wanted.length<=50&&wanted.every(checkName)&&new Set(wanted).size===wanted.length;
  if(!validPolicy)add("invalid_required",false);
  const received=Array.isArray(observation.checks)?observation.checks:[];
  for(const name of validPolicy?wanted:[]) {
    const rows=received.filter(x=>obj(x).name===name);
    const exact=meta.head?rows.filter(x=>x.commit===meta.head):[];
    let state, why;
    if(!meta.head){state="unknown";why="check_unbound";add(why,false,name);}
    else if(exact.some(x=>x.state==="fail")){state="fail";why="check_failed";add(why,true,name);}
    else if(new Set(exact.map(x=>x.state)).size>1){state="unknown";why="check_conflict";add(why,false,name);}
    else if(exact.length && exact.every(x=>x.state==="pass")){state="pass";why="same_commit";}
    else if(exact.length){state="unknown";why="check_unconfirmed";add(why,false,name);}
    else if(rows.length && rows.every(x=>commit(x.commit) && x.commit!==meta.head)){state="stale";why="check_stale";add(why,false,name);}
    else if(rows.length){state="unknown";why="check_unbound";add(why,false,name);}
    else{state="missing";why="check_missing";add(why,false,name);}
    checks.push({name,state,why});
  }
  const state=issues.some(x=>x.blocking)?"blocked":issues.length?"unverified":meta.claim==="in_progress"?"in_progress":"verified";
  return {state,issues,checks,meta,requiredOrigin:trusted===undefined?"record":"independent-policy"};
}
export const issueLabels={
 missing_agent:"Agent name missing",missing_claim_commit:"Agent commit missing or invalid",missing_observed_commit:"Observed commit missing or invalid",
 commit_mismatch:"The reported commit is not the observed HEAD",dirty_worktree:"Working tree is not clean",unknown_worktree:"Working tree state is unknown",
 claim_blocked:"The agent explicitly reported a blocker",invalid_claim:"No recognizable completion claim",invalid_required:"Required-check list is missing or invalid",
 check_missing:"Required check missing",check_stale:"Check belongs to a different commit",check_failed:"Required check failed on this commit",
 check_unconfirmed:"Check not run, pending, or not recognized",check_conflict:"Reports disagree for this same check and commit",check_unbound:"Check cannot be tied to an observed commit",
 same_commit:"Passed on observed HEAD",
};
