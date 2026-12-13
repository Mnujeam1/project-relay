import {readFileSync} from "node:fs";
import {reconcile} from "../web/gate.mjs";
const cases=JSON.parse(readFileSync(new URL("../web/handoffs.json",import.meta.url),"utf8"));
const results=cases.map(x=>{
 const report=reconcile(x,{required:x.policy?.required??x.record.required});
 const actual=[...new Set(report.issues.map(i=>i.code))].sort();
 const expected=[...new Set(x.expected.issues)].sort();
 return {id:x.id, actual:report.state, expected:x.expected.state,
   stateMatch:report.state===x.expected.state,issueMatch:JSON.stringify(actual)===JSON.stringify(expected),
   actualIssues:actual,expectedIssues:expected,falseClear:report.state==="verified"&&x.expected.state!=="verified",
   baselineFalseClear:x.record.claim==="done"&&x.expected.state!=="verified"};
});
const count=(k)=>results.filter(x=>x[k]).length;
const summary={cases:results.length,verdictMatches:count("stateMatch"),issueMatches:count("issueMatch"),
  expectedNotVerified:results.filter(x=>x.expected!=="verified").length,
  gateFalseClears:count("falseClear"),claimOnlyFalseClears:count("baselineFalseClear"),
  mismatches:results.filter(x=>!x.stateMatch||!x.issueMatch)};
console.log(JSON.stringify(summary,null,2));
if(summary.mismatches.length)process.exitCode=1;
