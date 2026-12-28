// Pure helpers shared by browser app and Node tests. Workspace model v3:
// anyone creates a Workspace/Project, invites multiple freelancers, each
// task/freelancer gets its own escrow. No fixed employer/freelancer roles.
export function shortAddr(a){return a&&a.length>12?a.slice(0,6)+"…"+a.slice(-6):a||"—"}
export function isStellarAddress(a){return typeof a==="string"&&/^G[A-Z2-7]{55}$/.test(a.trim())}
export function validateAmount(v){const n=Number(v);if(!Number.isFinite(n)||n<=0)return{ok:false,error:"Enter an amount greater than 0 XLM."};if(n>100000)return{ok:false,error:"Amount is too large for this testnet demo."};if(String(v).split(".")[1]?.length>7)return{ok:false,error:"Stellar supports up to 7 decimal places."};return{ok:true,value:String(n)}}
export function validateWorkspace({name}){
  if(!name||!String(name).trim())return{ok:false,error:"Give your workspace / project a name."};
  if(String(name).trim().length>80)return{ok:false,error:"Workspace name is too long (80 characters max)."};
  return{ok:true,name:String(name).trim()};
}
export function validateMember({name,address,members=[]}){
  if(!isStellarAddress(address||""))return{ok:false,error:"Member address must be a valid Stellar public key (starts with G, 56 characters)."};
  if(members.some(m=>m.address===address.trim()))return{ok:false,error:"That freelancer is already a member of this workspace."};
  return{ok:true,name:(name||"").trim()||"Freelancer",address:address.trim()};
}
// payer = whoever locks this task's escrow (workspace creator, or any member
// funding a task). freelancer = who can claim before the deadline.
export function validateTask({amount,freelancer,payer,deadlineUnix,nowUnix}){
  const a=validateAmount(amount);if(!a.ok)return a;
  if(!isStellarAddress(freelancer||""))return{ok:false,error:"Freelancer address must be a valid Stellar public key (starts with G, 56 characters)."};
  if(payer&&!isStellarAddress(payer))return{ok:false,error:"Payer address is not a valid Stellar public key."};
  if(payer&&freelancer.trim()===payer.trim())return{ok:false,error:"Payer and freelancer must be different accounts for this task."};
  if(!deadlineUnix||deadlineUnix<=nowUnix+30)return{ok:false,error:"Choose a deadline at least 1 minute in the future."};
  if(deadlineUnix>nowUnix+365*86400)return{ok:false,error:"Deadline cannot be more than 1 year away."};
  return{ok:true,amount:a.value};
}
export const validateInvoice=validateTask; // back-compat alias
export function statusFor(task,nowUnix){
  if(!task)return"unknown";
  if(task.closedAs==="refunded")return"refunded";
  if(task.closedAs==="claimed")return"claimed";
  if(task.closedAs==="reclaimed")return"reclaimed";
  if(!task.balanceId)return"draft";
  return nowUnix<task.deadlineUnix?"locked":"reclaimable";
}
export function statusLabel(s){return{draft:"Agreed — not funded yet",locked:"Locked · freelancer can claim",reclaimable:"Deadline passed · payer can reclaim",claimed:"Claimed by freelancer ✓",reclaimed:"Reclaimed by payer ✓",refunded:"Released back to payer ✓"}[s]||s}
export function workspaceTotals(ws,nowUnix){
  const tasks=ws?.tasks||[];
  const sum=pred=>tasks.filter(pred).reduce((t,x)=>t+(Number(x.amount)||0),0);
  const r2=n=>Math.round(n*1e7)/1e7;
  return{
    members:(ws?.members||[]).length,
    tasks:tasks.length,
    budget:r2(sum(()=>true)),
    locked:r2(sum(x=>statusFor(x,nowUnix)==="locked")),
    reclaimable:r2(sum(x=>statusFor(x,nowUnix)==="reclaimable")),
    claimed:r2(sum(x=>statusFor(x,nowUnix)==="claimed")),
    reclaimed:r2(sum(x=>statusFor(x,nowUnix)==="reclaimed")),
    refunded:r2(sum(x=>statusFor(x,nowUnix)==="refunded")),
    agreed:r2(sum(x=>statusFor(x,nowUnix)==="draft")),
    unfunded:r2(sum(x=>statusFor(x,nowUnix)==="draft")),
    fees:r2(tasks.reduce((t,x)=>t+(Number(x.fee)||0),0)),
  };
}
export function countdown(deadlineUnix,nowUnix){
  let d=deadlineUnix-nowUnix;if(d<=0)return"deadline passed";
  const days=Math.floor(d/86400),h=Math.floor(d%86400/3600),m=Math.floor(d%3600/60),s=d%60;
  if(days)return`${days}d ${h}h left`;if(h)return`${h}h ${m}m left`;if(m)return`${m}m ${s}s left`;return`${s}s left`;
}
export function explorerTx(hash){return`https://stellar.expert/explorer/testnet/tx/${hash}`}
export function encodeShare(obj){return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
export function decodeShare(str){try{return JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g,"+").replace(/_/g,"/")))))}catch{return null}}

// ---- v4: fees, delete/archive, edits, member removal (honest custody model) ----
// Proposed platform fee. Payer pays amount + fee; freelancer receives the
// full agreed amount. Fee recipient is config, never a custodial pool:
// escrowed task funds are NEVER held by the platform.
export const PLATFORM_FEE_PERCENT=1;
export const FEE_RECIPIENT=""; // <-- set platform Stellar address to collect in wallet mode; empty = shown, not collected
const r7=n=>Math.round(n*1e7)/1e7;
export function feeBreakdown(amount,percent=PLATFORM_FEE_PERCENT){
  const a=Number(amount);if(!Number.isFinite(a)||a<=0)return{ok:false,error:"Enter an amount greater than 0 XLM."};
  const pct=Number(percent);if(!Number.isFinite(pct)||pct<0||pct>20)return{ok:false,error:"Fee percent must be between 0 and 20."};
  const fee=r7(a*pct/100);
  return{ok:true,amount:r7(a),feePercent:pct,fee,total:r7(a+fee),freelancerReceives:r7(a)};
}
export function lockedTasks(ws,nowUnix){return(ws?.tasks||[]).filter(x=>["locked","reclaimable"].includes(statusFor(x,nowUnix)))}
// A workspace can only be silently deleted when no escrow is locked on-chain.
// Locked claimable balances cannot be cancelled by the payer before the
// deadline — that is the non-custodial guarantee, not a bug.
// Mutual-agreement close: NOBODY can unilaterally delete a workspace that
// other people have agreed/locked tasks in. Required approvers = every
// freelancer with an agreed/locked task + every payer of such a task.
export function requiredApprovers(ws,nowUnix){
  const set=new Set();
  (ws?.tasks||[]).filter(x=>["draft","locked","reclaimable"].includes(statusFor(x,nowUnix)))
    .forEach(x=>{if(x.freelancer)set.add(x.freelancer);if(x.payer)set.add(x.payer)});
  return[...set];
}
export function closeApprovalState(ws,nowUnix){
  const required=requiredApprovers(ws,nowUnix);
  const approvals=ws?.closeProposal?.approvals||[];
  const missing=required.filter(a=>!approvals.includes(a));
  return{proposed:!!ws?.closeProposal,required,approvals,missing,allApproved:required.length>0&&missing.length===0};
}
export function canDeleteWorkspace(ws,nowUnix){
  const locked=lockedTasks(ws,nowUnix);
  if(locked.length)return{ok:false,lockedTasks:locked,
    reason:locked.length+" task escrow(s) are still locked on-chain. Deletion is blocked until each is claimed, reclaimed after its deadline, or released back by mutual agreement. Nobody can cancel a locked escrow unilaterally."};
  const st=closeApprovalState(ws,nowUnix);
  if(st.required.length&&!st.allApproved&&!ws?.csCloseDecision)return{ok:false,lockedTasks:[],
    reason:"Mutual agreement required: "+st.missing.length+" of "+st.required.length+" affected member(s) have not approved closing this workspace. Propose close and collect every approval first — no unilateral delete. If parties will not agree, appeal to Customer Support; a recorded CS decision can substitute for approvals, but never overrides locked escrows."};
  return{ok:true,lockedTasks:[],reason:""};
}
export function canEditTask(task){ // amount/terms editable only before locking
  if(task?.balanceId||task?.closedAs)return{ok:false,error:"This task is already locked on-chain — its amount cannot be edited. Create a new task/milestone for any change."};
  return{ok:true};
}
export function memberRemovalImpact(ws,address,nowUnix){
  const tasks=(ws?.tasks||[]).filter(x=>x.freelancer===address);
  return{tasks:tasks.length,locked:tasks.filter(x=>["locked","reclaimable"].includes(statusFor(x,nowUnix))).length,
    note:"Removing a member only removes them from this workspace view. Any locked escrow for them stays claimable by their address until its deadline — on-chain rules do not change."};
}
export function refundState(task,nowUnix){
  if(!task?.balanceId)return"not-locked";
  if(task.closedAs==="refunded")return"refunded";
  if(task.refundOwed)return"refund-payment-owed";
  if(task.closedAs)return"closed";
  if(nowUnix>=task.deadlineUnix)return"payer-can-reclaim";
  return task.refundRequested?"release-requested":"freelancer-release-only";
}

// ---- v5: Appeal to Customer Support (CS) ----
// If parties are not agreeing (close blocked, dispute, refund refused,
// claim dispute), either party appeals to CS. CS chats with BOTH parties
// in the workspace support thread and records a resolution.
// HONESTY: in this MVP CS cannot unilaterally move claimable-balance
// funds — nobody can, that is the non-custodial guarantee. A CS
// resolution is an agreement the parties then execute themselves
// (freelancer claims / releases back, payer reclaims after deadline,
// split/extend via new tasks). Roadmap: Soroban arbitration escrow
// where CS/arbitrator is a co-signer who can enforce a decision.
export const SUPPORT_CONTACT=""; // <-- set support email/handle e.g. "support@orbitescrow.example"; empty = export appeal pack and send it to support
export const APPEAL_CATEGORIES={
  "close-blocked":"Workspace close blocked — parties won't agree",
  "dispute":"Task dispute — work / delivery disagreement",
  "refund-refused":"Refund refused — freelancer won't release back",
  "claim-dispute":"Claim dispute — payment claimed / not claimed unfairly",
  "other":"Other disagreement",
};
export const APPEAL_OUTCOMES={
  "release-freelancer":"Release payment to freelancer",
  "release-payer":"Release funds back to payer",
  "split":"Split payment between parties",
  "extend":"Extend deadline / new task",
  "close-workspace":"Close workspace by CS decision",
  "other":"CS to decide after hearing both parties",
};
export const APPEAL_STATUSES={open:"Open",reviewing:"CS reviewing",waiting:"Waiting on parties",resolved:"Resolved"};
export const RESOLUTION_ACTIONS={
  "release-freelancer":"Release to freelancer",
  "release-payer":"Release back to payer",
  "split":"Split via new tasks",
  "extend":"Extend deadline via new task",
  "close-workspace":"Close workspace by CS decision",
};
export function appealStatusLabel(s){return APPEAL_STATUSES[s]||s}
export function validateAppeal({category,description,desiredOutcome}){
  if(!APPEAL_CATEGORIES[category])return{ok:false,error:"Choose what the disagreement is about."};
  if(!description||String(description).trim().length<10)return{ok:false,error:"Describe the disagreement in at least 10 characters — CS chats with both parties, so give your side clearly."};
  if(String(description).trim().length>2000)return{ok:false,error:"Appeal description is too long (2000 characters max)."};
  if(!APPEAL_OUTCOMES[desiredOutcome])return{ok:false,error:"Choose the outcome you are asking CS for."};
  return{ok:true,category,description:String(description).trim(),desiredOutcome};
}
const APPEAL_TRANSITIONS={open:["reviewing","waiting","resolved"],reviewing:["waiting","resolved","open"],waiting:["reviewing","resolved"],resolved:["open"]};
export function canTransitionAppeal(from,to){return(APPEAL_TRANSITIONS[from]||[]).includes(to)}
export function openAppeals(ws){return(ws?.appeals||[]).filter(a=>a.status!=="resolved")}
export function appealForTask(ws,taskId){return(ws?.appeals||[]).find(a=>a.taskId===taskId&&a.status!=="resolved")||null}
// What executing a recorded CS resolution actually requires, honestly.
export function resolutionExecution(action,task){
  const amt=task?task.amount+" XLM":"the task amount";
  return{
    "release-freelancer":"Freelancer presses 'Freelancer claims' on the task card and signs — CS cannot claim for them in this MVP.",
    "release-payer":"Freelancer presses 'Release back to payer' (claim + payment back, two signed steps), or payer reclaims after the deadline. CS cannot move "+amt+" unilaterally.",
    "split":"Parties execute the split: freelancer claims/releases as agreed, and new milestone tasks are created for the split amounts to lock separately. CS records the split; parties sign.",
    "extend":"A new task with the extended deadline is created to lock separately; the original escrow still follows its original deadline rule.",
    "close-workspace":"CS decision substitutes for close approvals, but locked escrows still block deletion until claimed, reclaimed after deadline, or released back. Archive remains local-only.",
  }[action]||"Parties execute the recorded agreement with their own signatures.";
}
export function validateResolution({action,note}){
  if(!RESOLUTION_ACTIONS[action])return{ok:false,error:"Choose a CS resolution action."};
  if(!note||String(note).trim().length<5)return{ok:false,error:"Record the CS decision note (what was agreed after chatting with both parties)."};
  return{ok:true,action,note:String(note).trim()};
}
// Plain-text pack a party can send to support (wallet mode has no backend,
// so the thread is recorded locally and exported; CS replies by the
// support contact channel and decisions are recorded back in-app).
export function appealPackText(ws,appeal){
  const lines=[
    "OrbitEscrow — Appeal to Customer Support",
    "Workspace: "+(ws?.name||"—"),
    "Appeal ID: "+appeal.id,
    "Status: "+appealStatusLabel(appeal.status),
    "Category: "+(APPEAL_CATEGORIES[appeal.category]||appeal.category),
    "Task: "+(appeal.taskTitle||"Whole workspace"),
    "Opened by: "+(appeal.openedByName||appeal.openedBy||"—"),
    "Desired outcome: "+(APPEAL_OUTCOMES[appeal.desiredOutcome]||appeal.desiredOutcome),
    "Description: "+appeal.description,
    "",
    "Support thread (CS chats with both parties):",
    ...(appeal.messages||[]).map(m=>"["+new Date(m.at).toISOString()+"] "+(m.from==="cs"?"CS":"Party")+" "+(m.author||"")+": "+m.text),
  ];
  if(appeal.resolution)lines.push("","CS resolution: "+(RESOLUTION_ACTIONS[appeal.resolution.action]||appeal.resolution.action)+" — "+appeal.resolution.note,
    "Execution: "+resolutionExecution(appeal.resolution.action,null));
  lines.push("","Note: OrbitEscrow is non-custodial. CS cannot unilaterally move claimable-balance funds in this MVP; resolutions are executed by the parties' own signatures. Soroban arbitration escrow (CS/arbitrator co-signer) is the roadmap.");
  return lines.join("\n");
}
