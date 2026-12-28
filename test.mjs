import assert from "node:assert";
import{shortAddr,isStellarAddress,validateWorkspace,validateMember,validateTask,statusFor,workspaceTotals,countdown,encodeShare,decodeShare,feeBreakdown,PLATFORM_FEE_PERCENT,canDeleteWorkspace,closeApprovalState,requiredApprovers,canEditTask,memberRemovalImpact,refundState,validateAppeal,appealStatusLabel,canTransitionAppeal,openAppeals,appealForTask,resolutionExecution,validateResolution,appealPackText,APPEAL_CATEGORIES,RESOLUTION_ACTIONS}from"./logic.js";
let n=0;const t=(name,fn)=>{fn();n++;console.log("ok -",name)};
const G1="GBL6QMARNCLQ4TVO5RCMDKN746PHKPCKIKETFB37JSSR4PJ5DIHU5YDE";
const G2="GDQZKGOX6WW4M75XP5YAFGMLS5ENLWRXVUSBSLVT6PLOHI5W6QLUTIV4";
const G3="GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
t("address validation",()=>{assert(isStellarAddress(G1));assert(!isStellarAddress("hello"));assert(!isStellarAddress(G1.slice(1)))});
t("shortAddr",()=>assert.equal(shortAddr(G1),"GBL6QM…HU5YDE"));
t("workspace needs a name",()=>{assert(validateWorkspace({name:"Website Redesign"}).ok);assert(!validateWorkspace({name:"  "}).ok)});
t("member invite validation",()=>{assert(validateMember({name:"Ada",address:G2,members:[]}).ok);assert(!validateMember({name:"Ada",address:"nope",members:[]}).ok)});
t("duplicate member rejected",()=>assert(!validateMember({name:"Ada again",address:G2,members:[{name:"Ada",address:G2}]}).ok));
t("valid task, multiple freelancers one workspace",()=>{
  assert(validateTask({amount:"25",freelancer:G2,payer:G1,deadlineUnix:2000,nowUnix:1000}).ok);
  assert(validateTask({amount:"10",freelancer:G3,payer:G1,deadlineUnix:2000,nowUnix:1000}).ok)});
t("reject same payer and freelancer",()=>assert(!validateTask({amount:"25",freelancer:G1,payer:G1,deadlineUnix:2000,nowUnix:1000}).ok));
t("reject bad amount",()=>assert(!validateTask({amount:"0",freelancer:G2,payer:G1,deadlineUnix:2000,nowUnix:1000}).ok));
t("reject past deadline",()=>assert(!validateTask({amount:"25",freelancer:G2,payer:G1,deadlineUnix:900,nowUnix:1000}).ok));
t("status flow",()=>{const task={balanceId:"x",deadlineUnix:2000};assert.equal(statusFor(task,1000),"locked");assert.equal(statusFor(task,3000),"reclaimable");assert.equal(statusFor({...task,closedAs:"claimed"},3000),"claimed");assert.equal(statusFor({deadlineUnix:2000},1000),"draft")});
t("workspace totals locked/claimed/members",()=>{
  const ws={members:[{address:G2},{address:G3}],tasks:[
    {amount:"25",balanceId:"a",deadlineUnix:2000},
    {amount:"10",balanceId:"b",deadlineUnix:2000,closedAs:"claimed"},
    {amount:"5",deadlineUnix:2000}]};
  const tot=workspaceTotals(ws,1000);
  assert.equal(tot.members,2);assert.equal(tot.tasks,3);
  assert.equal(tot.locked,25);assert.equal(tot.claimed,10);assert.equal(tot.agreed,5)});
t("countdown",()=>{assert.match(countdown(1000+90061,1000),/1d/);assert.equal(countdown(900,1000),"deadline passed")});
t("invite link roundtrip",()=>{globalThis.btoa=s=>Buffer.from(s,"binary").toString("base64");globalThis.atob=s=>Buffer.from(s,"base64").toString("binary");
  const o={type:"workspace-invite",workspace:{name:"Logo ₦ project",description:"Brand work"},task:{title:"Logo",amount:"25",freelancer:G2}};
  assert.deepEqual(decodeShare(encodeShare(o)),o)});
t("bad invite link decodes to null",()=>assert.equal(decodeShare("!!!not-base64!!!"),null));

t("fee math 1% default, freelancer receives full amount",()=>{const f=feeBreakdown("25");assert.equal(PLATFORM_FEE_PERCENT,1);assert.equal(f.fee,0.25);assert.equal(f.total,25.25);assert.equal(f.freelancerReceives,25)});
t("fee math rounding + custom percent + invalid",()=>{assert.equal(feeBreakdown("10",2).fee,0.2);assert.equal(feeBreakdown("0.0000001").fee,0);assert(!feeBreakdown("0").ok);assert(!feeBreakdown("10",99).ok)});
t("delete blocked while escrow locked, even with approvals",()=>{
  const locked={tasks:[{title:"Logo",amount:"25",balanceId:"a",deadlineUnix:2000,freelancer:G2,payer:G1}],closeProposal:{approvals:[G1,G2]}};
  assert(!canDeleteWorkspace(locked,1000).ok);assert.equal(canDeleteWorkspace(locked,1000).lockedTasks.length,1)});
t("no unilateral delete: draft tasks need every approval",()=>{
  const ws={tasks:[{amount:"5",deadlineUnix:2000,freelancer:G2,payer:G1}]};
  assert.deepEqual(requiredApprovers(ws,1000).sort(),[G1,G2].sort());
  assert(!canDeleteWorkspace(ws,1000).ok);
  ws.closeProposal={approvals:[G1]};assert(!canDeleteWorkspace(ws,1000).ok);
  assert.equal(closeApprovalState(ws,1000).missing.length,1);
  ws.closeProposal={approvals:[G1,G2]};assert(canDeleteWorkspace(ws,1000).ok)});
t("delete allowed when no affected members / all settled",()=>{
  assert(canDeleteWorkspace({tasks:[]},1000).ok);
  assert(canDeleteWorkspace({tasks:[{amount:"5",balanceId:"a",deadlineUnix:2000,closedAs:"claimed",freelancer:G2,payer:G1}]},1000).ok)});
t("edit blocked after lock, allowed on draft",()=>{assert(canEditTask({amount:"5"}).ok);assert(!canEditTask({amount:"5",balanceId:"a"}).ok)});
t("member removal impact counts locked tasks",()=>{
  const ws={tasks:[{freelancer:G2,amount:"25",balanceId:"a",deadlineUnix:2000},{freelancer:G2,amount:"5",deadlineUnix:2000}]};
  const i=memberRemovalImpact(ws,G2,1000);assert.equal(i.tasks,2);assert.equal(i.locked,1)});
t("refund states",()=>{
  assert.equal(refundState({deadlineUnix:2000},1000),"not-locked");
  assert.equal(refundState({balanceId:"a",deadlineUnix:2000},1000),"freelancer-release-only");
  assert.equal(refundState({balanceId:"a",deadlineUnix:2000,refundRequested:true},1000),"release-requested");
  assert.equal(refundState({balanceId:"a",deadlineUnix:2000},3000),"payer-can-reclaim");
  assert.equal(refundState({balanceId:"a",deadlineUnix:2000,closedAs:"refunded"},1000),"refunded");
  assert.equal(refundState({balanceId:"a",deadlineUnix:2000,closedAs:"claimed",refundOwed:true},1000),"refund-payment-owed")});
t("budget totals v4",()=>{
  const ws={members:[{address:G2}],tasks:[
    {amount:"25",balanceId:"a",deadlineUnix:2000,fee:0.25},
    {amount:"10",balanceId:"b",deadlineUnix:500},
    {amount:"5",deadlineUnix:2000},
    {amount:"7",balanceId:"c",deadlineUnix:2000,closedAs:"refunded"}]};
  const tot=workspaceTotals(ws,1000);
  assert.equal(tot.budget,47);assert.equal(tot.locked,25);assert.equal(tot.reclaimable,10);
  assert.equal(tot.unfunded,5);assert.equal(tot.refunded,7);assert.equal(tot.fees,0.25)});

t("appeal validation",()=>{
  assert(validateAppeal({category:"dispute",description:"Work not delivered as agreed",desiredOutcome:"release-payer"}).ok);
  assert(!validateAppeal({category:"nope",description:"Work not delivered as agreed",desiredOutcome:"release-payer"}).ok);
  assert(!validateAppeal({category:"dispute",description:"short",desiredOutcome:"release-payer"}).ok);
  assert(!validateAppeal({category:"close-blocked",description:"Employer will not approve close",desiredOutcome:"nope"}).ok);
  assert(APPEAL_CATEGORIES["refund-refused"]&&APPEAL_CATEGORIES["claim-dispute"])});
t("appeal status labels + transitions",()=>{
  assert.equal(appealStatusLabel("open"),"Open");assert.equal(appealStatusLabel("reviewing"),"CS reviewing");
  assert.equal(appealStatusLabel("waiting"),"Waiting on parties");assert.equal(appealStatusLabel("resolved"),"Resolved");
  assert(canTransitionAppeal("open","reviewing"));assert(canTransitionAppeal("reviewing","waiting"));
  assert(canTransitionAppeal("waiting","resolved"));assert(!canTransitionAppeal("resolved","waiting"));
  assert(canTransitionAppeal("resolved","open"))});
t("open appeals + per-task lookup",()=>{
  const ws={appeals:[{id:"a1",taskId:"t1",status:"open"},{id:"a2",taskId:"t2",status:"resolved"},{id:"a3",taskId:null,status:"waiting"}]};
  assert.equal(openAppeals(ws).length,2);
  assert.equal(appealForTask(ws,"t1").id,"a1");assert.equal(appealForTask(ws,"t2"),null);
  assert.equal(openAppeals({}).length,0)});
t("resolution validation + all actions",()=>{
  for(const a of Object.keys(RESOLUTION_ACTIONS))assert(validateResolution({action:a,note:"Both parties agreed in CS chat"}).ok,a);
  assert(!validateResolution({action:"seize-funds",note:"CS takes the money"}).ok);
  assert(!validateResolution({action:"split",note:"x"}).ok)});
t("resolution execution honesty: CS cannot move funds",()=>{
  assert.match(resolutionExecution("release-payer",{amount:"25"}),/CS cannot move 25 XLM unilaterally/);
  assert.match(resolutionExecution("release-freelancer",null),/CS cannot claim for them/);
  assert.match(resolutionExecution("split",null),/new milestone tasks/);
  assert.match(resolutionExecution("extend",null),/new task/);
  assert.match(resolutionExecution("close-workspace",null),/locked escrows still block deletion/)});
t("CS close decision substitutes approvals, never locked escrows",()=>{
  const draft={tasks:[{amount:"5",deadlineUnix:2000,freelancer:G2,payer:G1}],csCloseDecision:{note:"CS decided close",at:1}};
  assert(canDeleteWorkspace(draft,1000).ok);
  const locked={tasks:[{amount:"25",balanceId:"a",deadlineUnix:2000,freelancer:G2,payer:G1}],csCloseDecision:{note:"CS decided close",at:1}};
  assert(!canDeleteWorkspace(locked,1000).ok)});
t("appeal pack export contains thread + honesty note",()=>{
  const ws={name:"Website Redesign"};
  const appeal={id:"appeal_1",taskTitle:"Logo",category:"refund-refused",desiredOutcome:"release-payer",
    description:"Freelancer will not release refund",openedByName:"Payer",status:"reviewing",
    messages:[{from:"party",author:"Payer",text:"Please refund",at:1000},{from:"cs",author:"Support",text:"Hearing both parties",at:2000}],
    resolution:{action:"split",note:"Split 15/10 agreed",at:3000}};
  const pack=appealPackText(ws,appeal);
  assert.match(pack,/Appeal to Customer Support/);assert.match(pack,/CS reviewing/);
  assert.match(pack,/Hearing both parties/);assert.match(pack,/Split via new tasks/);
  assert.match(pack,/CS cannot unilaterally move claimable-balance funds/)});
console.log(`\n${n}/${n} tests passed`);
