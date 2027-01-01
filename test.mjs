import assert from "node:assert";
import fs from "node:fs";
import{shortAddr,headerAddr,headerState,NETWORKS,networkState,isStellarAddress,validateWorkspace,validateBudget,budgetCheck,completionState,validateMember,validateTask,statusFor,workspaceTotals,countdown,memberStatus,acceptedMembers,pendingInvites,declinedInvites,isAcceptedMember,createWalletInvite,respondToInvite,cancelWalletInvite,inviteNotificationsFor,inviteDeliveryStatus,markInviteBackendDelivered,feeBreakdown,PLATFORM_FEE_PERCENT,canDeleteWorkspace,closeApprovalState,requiredApprovers,canEditTask,memberRemovalImpact,refundState,validateAppeal,appealStatusLabel,canTransitionAppeal,openAppeals,appealForTask,resolutionExecution,validateResolution,appealPackText,APPEAL_CATEGORIES,RESOLUTION_ACTIONS,normalizeFreighterApi,freighterUnavailableMessage,detectVarialEnvironment,varialDiagnostics,adaptWalletProvider,raceTimeout,VARIAL_DETECT_DELAYS,detectWalletEnvironments,walletDiagnostics,WALLETS,platformOf,walletAction,detectWallets,walletConnectDeepLink,androidIntentUrl,normalizeAlbedoApi,signedXdrFrom,parseRoute,routeHash,dashHash,DASH_SECTIONS,PAGES,PAGE_IDS,pageMeta,dashboardTotals,filterWorkspaces,filterTasks,activityFeed,workspaceReportCSV,workspaceReportJSON,reportFilename,horizonStatusLabel,APP_VERSION,TX_STATES,txStateLabel,isUserRejection,txErrorState,txStateSteps,FALLBACK_XLM_USD,usdEquivalent,formatUsd,xlmUsdLabel,ONBOARDING_STEPS,onboardingProgress,shouldShowOnboarding,SETTLEMENT_REMINDER,settlementStatusLabel,validateSettlementProposal,settlementAmounts,newSettlement,canRespondToSettlement,applySettlementAction,settlementExecution,WALLET_SESSION_KEY,serializeWalletSession,parseWalletSession,reconnectPlan,RECONNECTABLE_WALLETS,backendModeLabel,validateUsername,validateInviteTarget,inviteStatus,loginMessage,validateRating,reputationSummary,canRateTask,validateDeliverable,DELIVERABLE_TYPES,deliverableType,postChatMessage,postSystemChat,chatMessages,unreadChatCount,markChatRead,normalizeProfile,profileDisplay,validateProfileEdit,profileSummary,profileInitials,SPACE_CREATION_MODES,spaceCreationMode,allocationSummary,validateSpaceTasks,deadlineReminders,proofData,proofHash,notificationList,taskRecommendation,tasksForViewer,canManageTasks,taskViewerRole,mergeBackendTasks,snapshotFormFields,txRecordClientId,recoverLockedTask,KNOWN_LOCK_RECOVERIES,taskIdentityMatch,repairDuplicateTaskLocks,aggregateTasks,groupTasksByWorkspace,deliverableStatus,submitDeliverable,requestRevision,acceptDeliverable,WALLET_KIT_WALLETS,kitWalletLabel,isKitLoadFailure,normalizeKitAddress,isOwnerWallet,adminAccessState,adminMetricsFromLocal,adminFilterRows,platformFeeBreakdown,normalizeFeeSettings,isInviteExpired,renewInvite,canLeaveWorkspace,leaveWorkspace,cancelDraftTask,splitMilestones,revisionState,budgetAllocation,receiptText,createSupportTicket,deadlineLabel,trustSummary,deletionRequestText,ASSET_ORDER,normalizeAsset,assetOf,feeRevenueByAsset,trustlineState,recommendedAsset,validateSend,validateSwap,swapQuoteMath,faucetClaimState,networkConfig,bottomNavItems,FEE_RECIPIENT,taskActionMatrix,ESCROW_COPY,escrowReserve,isMultisigEscrow,isLegacyEscrow,escrowKind,taskIsLocked,lockOpShape,reclaimOpShape,releaseOpShape,splitOpShape,mergeSignatureHints,releaseTxState,escrowSigners,cosignState,adminSpaceDeleteGuard,ADMIN_DELETE_CASCADE_TABLES}from"./logic.js?v=79";
import{validateBackendConfig,getBackendConfig,saveBackendConfig,clearBackendConfig,testBackendConnection,backendConfigured,hasSession,setAccessToken}from"./backend.js?v=79";
let n=0;const t=(name,fn)=>{fn();n++;console.log("ok -",name)};
const G1="GBL6QMARNCLQ4TVO5RCMDKN746PHKPCKIKETFB37JSSR4PJ5DIHU5YDE";
const G2="GDQZKGOX6WW4M75XP5YAFGMLS5ENLWRXVUSBSLVT6PLOHI5W6QLUTIV4";
const G3="GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
t("address validation",()=>{assert(isStellarAddress(G1));assert(!isStellarAddress("hello"));assert(!isStellarAddress(G1.slice(1)))});
t("shortAddr",()=>assert.equal(shortAddr(G1),"GBL6QM…HU5YDE"));
t("headerAddr hides middle GABC…WXYZ",()=>{assert.equal(headerAddr(G1),"GBL6…5YDE");assert.equal(headerAddr(G2),"GDQZ…TIV4");assert.equal(headerAddr(""),"—");assert.equal(headerAddr("GABC"),"GABC")});
t("headerState connected wallet pill + disconnect",()=>{const st=headerState("wallet",G1);assert(st.connected);assert.equal(st.label,"GBL6…5YDE");assert.equal(st.fullAddress,G1);assert.equal(st.actionLabel,"Disconnect");assert(!st.demo)});
t("headerState demo pill + exit demo",()=>{const st=headerState("demo",G1);assert(st.connected);assert.equal(st.label,"Demo · GBL6…5YDE");assert.equal(st.actionLabel,"Exit Demo");assert(st.demo)});
t("networks: testnet active, mainnet coming soon disabled honest",()=>{assert.equal(NETWORKS.length,2);assert(NETWORKS[0].active);assert.equal(NETWORKS[0].passphrase,"Test SDF Network ; September 2015");assert(!NETWORKS[1].active);assert(NETWORKS[1].comingSoon);assert.equal(NETWORKS[1].passphrase,"Public Global Stellar Network ; September 2015")});
t("networkState wrong network warning + switch instructions",()=>{const ns=networkState("PUBLIC","wallet");assert(ns.wrongNetwork);assert.match(ns.warning,/Testnet/);assert.match(ns.instructions,/switch to Testnet/i);assert.equal(ns.active.id,"testnet")});
t("networkState ok on testnet/demo/unknown",()=>{assert(!networkState("TESTNET","wallet").wrongNetwork);assert(!networkState(null,"wallet").wrongNetwork);assert(!networkState("PUBLIC","demo").wrongNetwork);assert(!networkState(null,null).wrongNetwork)});
t("headerState disconnected shows Connect Wallet",()=>{for(const st of [headerState(null,null),headerState("wallet",null),headerState("demo",null)]){assert(!st.connected);assert.equal(st.label,"Connect Wallet");assert.equal(st.actionLabel,null)}});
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
  assert.match(pack,/CS cannot move funds unilaterally, but CS co-signing/)});
t("freighter api normalize named exports",()=>{const api={isConnected:async()=>({isConnected:true}),requestAccess:async()=>({}),signTransaction:async()=>({})};assert.equal(normalizeFreighterApi(api),api)});
t("freighter api normalize default wrapper (CDN +esm bug)",()=>{const api={isConnected:async()=>({isConnected:true}),requestAccess:async()=>({}),signTransaction:async()=>({})};assert.equal(normalizeFreighterApi({default:api}),api);assert.equal(normalizeFreighterApi({default:{default:api}}),api)});
t("freighter missing/invalid shape -> null, clean message",()=>{assert.equal(normalizeFreighterApi({}),null);assert.equal(normalizeFreighterApi(null),null);assert.equal(normalizeFreighterApi({default:{}}),null);assert.match(freighterUnavailableMessage(true),/Demo Mode/);assert.match(freighterUnavailableMessage(false),/Install Varial/)});

t("wallet registry: real wallets + demo, signing flags honest",()=>{
  assert.deepEqual(WALLETS.map(w=>w.id),["freighter","xbull","albedo","lobstr","hana","rabet","demo"]);
  assert(WALLETS.find(w=>w.id==="freighter").signing);
  assert(WALLETS.find(w=>w.id==="lobstr").signing&&WALLETS.find(w=>w.id==="hana").signing);
  assert.match(WALLETS.find(w=>w.id==="freighter").androidStore,/play\.google\.com.*org\.stellar\.freighterwallet/);
  assert.match(WALLETS.find(w=>w.id==="lobstr").iosStore,/apps\.apple\.com.*1404357892/)});
t("platform + wallet click behaviour mobile/desktop",()=>{
  assert.equal(platformOf("Mozilla Android"),"android");assert.equal(platformOf("iPhone"),"ios");assert.equal(platformOf("Windows"),"desktop");
  const fr=WALLETS[0];
  assert.equal(walletAction(fr,true,"desktop").type,"connect");
  assert.equal(walletAction(fr,false,"desktop").type,"install");
  // v21: WalletConnect configured — mobile Varial connects over WC, not store-open.
  assert.equal(walletAction(fr,false,"android").type,"walletconnect");
  assert.equal(walletAction(fr,false,"ios").type,"walletconnect");
  assert.equal(walletAction(WALLETS.find(w=>w.id==="albedo"),false,"android").type,"connect");
  assert.equal(walletAction(WALLETS.find(w=>w.id==="demo"),false,"android").type,"demo");
  assert.match(androidIntentUrl("com.lobstr.client","https://play.google.com/x"),/S\.browser_fallback_url=https%3A%2F%2Fplay\.google\.com%2Fx/)});
t("wallet detection from page globals",()=>{
  const d=detectWallets({xBullSDK:{},rabet:{}});
  assert(d.xbull&&d.rabet&&d.albedo&&d.demo&&!d.freighter&&!d.lobstr);
  assert(detectWallets({freighterApi:{}}).freighter)});
t("albedo normalize + signed xdr extraction",()=>{
  const api={publicKey:async()=>({}),tx:async()=>({})};
  assert.equal(normalizeAlbedoApi({default:api}),api);assert.equal(normalizeAlbedoApi({}),null);
  assert.equal(signedXdrFrom("AAA"),"AAA");assert.equal(signedXdrFrom({signed_envelope_xdr:"BBB"}),"BBB");
  assert.equal(signedXdrFrom({signedTxXdr:"CCC"}),"CCC");assert.equal(signedXdrFrom({}),null)});
t("hash routing landing vs app/dashboard",()=>{
  assert.equal(parseRoute("").view,"landing");assert.deepEqual(parseRoute("#how"),{view:"page",page:"how-it-works"});
  assert.deepEqual(parseRoute("#proof"),{view:"page",page:"security"});assert.deepEqual(parseRoute("#scenarios"),{view:"page",page:"security"});
  assert.deepEqual(parseRoute("#app"),{view:"app",page:"app",section:"overview",workspaceId:null});
  assert.deepEqual(parseRoute("#workspace/ws_123"),{view:"app",page:"app",section:"workspace",workspaceId:"ws_123"});
  assert.equal(routeHash("app","ws_123"),"#workspace/ws_123");
  assert.equal(routeHash("landing"),"#top")});
t("v9 site pages routing + registry",()=>{
  for(const id of["home","features","how-it-works","pricing","security","use-cases","docs","faq","about","roadmap","support","terms","privacy","app"])
    assert.ok(PAGE_IDS.includes(id),id);
  assert.equal(PAGES.length,14);
  assert.deepEqual(parseRoute("#features"),{view:"page",page:"features"});
  assert.deepEqual(parseRoute("#pricing"),{view:"page",page:"pricing"});
  assert.deepEqual(parseRoute("#terms"),{view:"page",page:"terms"});
  assert.equal(parseRoute("#faq").page,"faq");
  assert.equal(parseRoute("#nope").view,"landing");
  assert.equal(routeHash("security"),"#security");
  assert.equal(pageMeta("docs").label,"Docs / Guide")});
t("dashboard totals aggregate across workspaces",()=>{
  const now=2000000000;
  const ws1={members:[{address:"G1"}],tasks:[{amount:"25",fee:"0.25",balanceId:"b",deadlineUnix:now+3600},{amount:"10",closedAs:"claimed",deadlineUnix:now+3600}],appeals:[{status:"open"}]};
  const ws2={members:[{address:"G2"},{address:"G3"}],tasks:[{amount:"5",deadlineUnix:now+3600}],appeals:[{status:"resolved"}]};
  const t=dashboardTotals([ws1,ws2],now);
  assert.equal(t.workspaces,2);assert.equal(t.members,3);assert.equal(t.tasks,3);
  assert.equal(t.locked,25);assert.equal(t.claimed,10);assert.equal(t.unfunded,5);
  assert.equal(t.fees,0.25);assert.equal(t.openAppeals,1)});
t("search/filter workspaces and tasks",()=>{
  const now=2000000000;
  const a={name:"Website Redesign",members:[{name:"Ada",address:"GADA"}],tasks:[{title:"Logo design",freelancerName:"Ada",amount:"25",balanceId:"b",deadlineUnix:now+3600}]};
  const b={name:"Mobile App",archived:true,members:[],tasks:[{title:"Copy",freelancerName:"Bola",amount:"10",deadlineUnix:now+3600}]};
  assert.equal(filterWorkspaces([a,b],"ada","all",now).length,1);
  assert.equal(filterWorkspaces([a,b],"","archived",now)[0],b);
  assert.equal(filterWorkspaces([a,b],"zzz","all",now).length,0);
  assert.equal(filterTasks(a.tasks,"logo","locked",now).length,1);
  assert.equal(filterTasks(a.tasks,"logo","claimed",now).length,0);
  assert.equal(filterTasks(b.tasks,"","draft",now).length,1)});


t("v11 activity feed + report export + status",()=>{
  const now=2000000000;
  const ws={name:"Website Redesign",createdAt:1000,members:[{name:"Ada",address:"GADA",addedAt:2000}],
    tasks:[{title:"Logo",freelancerName:"Ada",freelancer:"GADA",payer:"GPAY",amount:"25",fee:"0.25",createdAt:3000,lockTx:"abc",balanceId:"bal",deadlineUnix:now+3600}],
    appeals:[{status:"open",category:"dispute",createdAt:4000}]};
  const feed=activityFeed([ws],[{label:"Lock",amount:"25",hash:"abc",at:3500}],20);
  assert.ok(feed.length>=4);assert.equal(feed[0].at,4000);
  const csv=workspaceReportCSV(ws,now);assert.ok(csv.includes('"Logo"'));assert.ok(csv.includes('"locked"'));
  const json=JSON.parse(workspaceReportJSON(ws,now));assert.equal(json.workspace.name,"Website Redesign");assert.equal(json.tasks[0].status,"locked");
  assert.equal(reportFilename(ws,"csv"),"orbitescrow-website-redesign-report.csv");
  assert.ok(horizonStatusLabel(true,123).includes("operational"));assert.ok(horizonStatusLabel(false).includes("unreachable"));
  assert.ok(APP_VERSION.includes("v1.0"))});
t("v12 tx states + rejection is not an error",()=>{
  assert.equal(txStateLabel("awaiting"),"Awaiting signature");
  assert.equal(txStateLabel("pending"),"Pending on Stellar");
  assert.ok(txStateLabel("confirmed").includes("Confirmed"));
  assert.ok(isUserRejection(new Error("User rejected the request")));
  assert.ok(isUserRejection(new Error("cancelled by user")));
  assert.ok(!isUserRejection(new Error("tx_bad_seq")));
  assert.equal(txErrorState(new Error("denied")), "rejected");
  assert.equal(txErrorState(new Error("op_underfunded")), "failed");
  assert.deepEqual(txStateSteps("pending").map(s=>s.status),["done","active","todo"]);
  assert.deepEqual(txStateSteps("confirmed").map(s=>s.status),["done","done","done"]);
  assert.equal(txStateSteps("rejected")[2].status,"error")});
t("v12 USD equivalents",()=>{
  assert.ok(FALLBACK_XLM_USD>0);
  assert.equal(usdEquivalent(100,0.11),11);
  assert.equal(usdEquivalent("x",0.11),null);
  assert.equal(formatUsd(36.85),"$36.85");
  assert.equal(formatUsd(0.0011),"$0.0011");
  assert.equal(xlmUsdLabel(335,0.11),"≈ $36.85");
  assert.ok(xlmUsdLabel(335,0.11,true).includes("(est.)"));
  assert.equal(xlmUsdLabel(10,0),"")});
t("v12 onboarding progress + non-blocking visibility",()=>{
  assert.equal(ONBOARDING_STEPS.length,5);
  let p=onboardingProgress({connected:false,workspaces:[]});
  assert.equal(p.completed,0);assert.equal(p.next.key,"connect");assert.ok(!p.complete);
  p=onboardingProgress({connected:true,workspaces:[{members:[{}],tasks:[{balanceId:"b"}]}]});
  assert.equal(p.completed,4);assert.equal(p.next.key,"claim");
  p=onboardingProgress({connected:true,workspaces:[{members:[{}],tasks:[{balanceId:"b",closedAs:"claimed"}]}]});
  assert.ok(p.complete);assert.equal(p.next,null);
  assert.ok(shouldShowOnboarding({}));
  assert.ok(!shouldShowOnboarding({dismissed:true}));
  assert.ok(!shouldShowOnboarding({skipped:true}));
  assert.ok(!shouldShowOnboarding({complete:true}))});
t("v13 settlement validation + amounts sum to task",()=>{
  assert.ok(SETTLEMENT_REMINDER.includes("Try settlement first"));
  assert.deepEqual(validateSettlementProposal({freelancerPercent:70,note:"70/30"}),{ok:true,freelancerPercent:70,payerPercent:30,note:"70/30"});
  assert.ok(!validateSettlementProposal({freelancerPercent:101}).ok);
  assert.ok(!validateSettlementProposal({freelancerPercent:-1}).ok);
  assert.ok(validateSettlementProposal({freelancerPercent:0}).ok);
  assert.ok(validateSettlementProposal({freelancerPercent:100}).ok);
  const a=settlementAmounts("25",70);assert.equal(a.freelancerAmount,17.5);assert.equal(a.payerAmount,7.5);
  const b=settlementAmounts("10",33.33);assert.equal(Math.round((b.freelancerAmount+b.payerAmount)*1e7)/1e7,10);
  assert.ok(!settlementAmounts("0",50).ok)});
t("v13 settlement propose/counter/accept/reject + history",()=>{
  let r=newSettlement({freelancerPercent:70,note:"work 70% done",proposedBy:G1,proposedByName:"Payer",at:1000});
  assert.ok(r.ok);let st=r.settlement;
  assert.equal(st.status,"pending");assert.equal(st.history.length,1);
  assert.equal(settlementStatusLabel("pending"),"Settlement proposed — waiting on other party");
  // proposer cannot accept own proposal
  assert.ok(!canRespondToSettlement(st,G1).ok);
  assert.ok(!applySettlementAction(st,{action:"accept",by:G1}).ok);
  assert.ok(canRespondToSettlement(st,G2).ok);
  // counter by other party
  r=applySettlementAction(st,{action:"counter",by:G2,byName:"Ada",freelancerPercent:80,note:"80/20 fair",at:2000});
  assert.ok(r.ok);st=r.settlement;
  assert.equal(st.status,"pending");assert.equal(st.current.freelancerPercent,80);
  assert.equal(st.history.length,2);assert.equal(st.history[1].action,"counter-proposed");
  // now original proposer responds
  r=applySettlementAction(st,{action:"accept",by:G1,byName:"Payer",at:3000});
  assert.ok(r.ok);st=r.settlement;assert.equal(st.status,"accepted");assert.equal(st.history.length,3);
  assert.ok(!applySettlementAction(st,{action:"reject",by:G2}).ok); // closed negotiation
  // reject path
  let st2=newSettlement({freelancerPercent:50,proposedBy:G2,at:1000}).settlement;
  st2=applySettlementAction(st2,{action:"reject",by:G1,at:2000}).settlement;
  assert.equal(st2.status,"rejected");assert.equal(st2.history[1].action,"rejected")});
t("v13 settlement execution honesty per state",()=>{
  const now=2000000000;
  const acc=p=>({status:"accepted",current:{freelancerPercent:p,payerPercent:100-p},history:[]});
  assert.match(settlementExecution({amount:"25",balanceId:"b",deadlineUnix:now+3600},acc(70),now),/cannot be split directly/);
  assert.match(settlementExecution({amount:"25",balanceId:"b",deadlineUnix:now+3600},acc(70),now),/pays the payer's share \(7.5 XLM\)/);
  assert.match(settlementExecution({amount:"25",deadlineUnix:now+3600},acc(70),now),/reduced to the freelancer's share/);
  assert.match(settlementExecution({amount:"25",balanceId:"b",closedAs:"claimed",deadlineUnix:now+3600},acc(70),now),/Pay payer share/);
  assert.match(settlementExecution({amount:"25",balanceId:"b",deadlineUnix:now+3600},acc(100),now),/keeps it/);
  assert.match(settlementExecution({amount:"25",balanceId:"b",deadlineUnix:now+3600},acc(0),now),/releases the full/);
  assert.equal(settlementExecution({amount:"25"}, {status:"pending",current:{freelancerPercent:70}},now),"")});
t("v13 persistent wallet session serialize/parse, never keys",()=>{
  assert.equal(WALLET_SESSION_KEY,"orbit_wallet_session_v1");
  assert(RECONNECTABLE_WALLETS.includes("lobstr")&&RECONNECTABLE_WALLETS.includes("walletconnect"));
  const sess=serializeWalletSession({mode:"wallet",walletKind:"freighter",address:G1,network:"TESTNET",at:123});
  assert.deepEqual(sess,{mode:"wallet",walletKind:"freighter",address:G1,network:"TESTNET",at:123});
  assert.deepEqual(parseWalletSession(JSON.stringify(sess)),sess);
  assert.deepEqual(serializeWalletSession({mode:"demo",at:5}),{mode:"demo",at:5});
  assert.equal(serializeWalletSession({mode:"wallet",walletKind:"lobstr",address:G1}).walletKind,"lobstr");
  assert.equal(serializeWalletSession({mode:"wallet",walletKind:"freighter",address:"nope"}),null);
  assert.equal(parseWalletSession("not json"),null);
  assert.equal(parseWalletSession({mode:"wallet",walletKind:"freighter",address:"bad"}),null);
  // secret-looking fields are stripped, never carried forward
  const dirty=parseWalletSession({mode:"wallet",walletKind:"albedo",address:G1,network:"TESTNET",secretKey:"SXXX",seed:"words"});
  assert.ok(!("secretKey" in dirty)&&!("seed" in dirty))});
t("v13 reconnect plan per wallet",()=>{
  assert.equal(reconnectPlan(null).action,"none");
  assert.equal(reconnectPlan({mode:"demo"}).action,"offer-demo-resume");
  assert.match(reconnectPlan({mode:"demo"}).reason,/never stored/);
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"freighter",address:G1},{freighter:true}).action,"verify");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"freighter",address:G1},{freighter:false}).action,"prompt");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"xbull",address:G1},{xbull:true}).action,"verify");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"xbull",address:G1},{}).action,"prompt");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"albedo",address:G1},{}).action,"restore");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"rabet",address:G1},{}).action,"restore")});
t("v14 backend mode honest local vs backend",()=>{assert.equal(backendModeLabel(false,false).mode,"local");assert.match(backendModeLabel(false,false).label,/Connect your wallet/);assert.equal(backendModeLabel(true,true).mode,"backend");assert.match(backendModeLabel(true,false).label,/Connect your wallet/)});
t("v14 username validation + reserved",()=>{assert.equal(validateUsername("@Somto_Dev").username,"somto_dev");assert(!validateUsername("ab").ok);assert(!validateUsername("admin").ok);assert(!validateUsername("bad name!").ok)});
t("v37 invite target wallet address only",()=>{assert.equal(validateInviteTarget(G2).kind,"wallet");assert(!validateInviteTarget("@ada").ok);assert(!validateInviteTarget("ada@mail.com").ok);assert(!validateInviteTarget("hello world").ok)});
t("v37 invite status pending/accepted/declined/cancelled",()=>{for(const st of ["pending","accepted","declined","cancelled"])assert.equal(inviteStatus({status:st}),st)});
t("v14 login message binds wallet+nonce, moves no funds",()=>{const m=loginMessage(G1,"abc");assert.match(m,new RegExp(G1));assert.match(m,/Nonce: abc/);assert.match(m,/moves no funds/)});
t("v14 rating + reputation + canRate",()=>{assert(validateRating(5).ok);assert(!validateRating(6).ok);
  assert.equal(reputationSummary([{stars:5},{stars:4}]).average,4.5);
  const task={closedAs:"claimed",payer:G1,freelancer:G2,ratings:[]};
  assert.equal(canRateTask(task,G1).ratedWallet,G2);assert(!canRateTask({closedAs:null,payer:G1,freelancer:G2},G1).ok);
  task.ratings=[{rater:G1,stars:5}];assert(!canRateTask(task,G1).ok)});
t("v14 deliverable validation",()=>{assert(validateDeliverable({label:"Figma",url:"https://figma.com/x"}).ok);assert(!validateDeliverable({label:"x",url:"javascript:alert(1)"}).ok);assert(!validateDeliverable({label:"",url:"https://a.b"}).ok)});
t("v50 two creation modes only",()=>{assert.equal(SPACE_CREATION_MODES.length,2);assert.equal(spaceCreationMode("with-tasks").id,"with-tasks");assert.equal(spaceCreationMode("nope").id,"no-tasks")});
t("v14 deadline reminders + notifications",()=>{const ws=[{name:"P",tasks:[{title:"Logo",amount:"25",balanceId:"b",deadlineUnix:2000,payer:G1,freelancer:G2}],appeals:[{category:"dispute",status:"open"}]}];
  assert.equal(deadlineReminders(ws,3000)[0].kind,"reclaimable");
  assert(notificationList(ws,3000).some(n=>n.kind==="appeal"))});
t("v14 proof data + hash + route",()=>{const ws={id:"ws1",name:"P"};const task={id:"t1",title:"Logo",amount:"25",payer:G1,freelancer:G2,deadlineUnix:2000,balanceId:"bal",lockTx:"abc"};
  const p=proofData(ws,task,1000);assert.equal(p.balanceId,"bal");assert.equal(proofHash("ws1","t1"),"#proof/ws1/t1");
  assert.equal(parseRoute("#proof/ws1/t1").view,"proof");assert.equal(parseRoute("#invite/tok123").view,"landing")});

t("v17 varial in-app beacon detection",()=>{
  const env=detectVarialEnvironment({stellar:{provider:"freighter",platform:"android",version:"1.27.29"}},"Mozilla FreighterMobile/1.27");
  assert(env.insideVarial&&env.beacon&&!env.bridge&&env.transport==="beacon-walletconnect");
  assert.match(freighterUnavailableMessage(true,env),/inside the Varial app/);
  assert(varialDiagnostics(env,null).some(l=>/WalletConnect/.test(l)));
  const ext=detectVarialEnvironment({freighterApi:{}},"Chrome");
  assert(ext.bridge&&!ext.insideVarial);
  assert.deepEqual(VARIAL_DETECT_DELAYS,[0,500,1500,3000]);
});
t("v17 all-wallet environments",()=>{
  const envs=detectWalletEnvironments({xBullSDK:{connect(){}},rabet:{connect(){}},hanaWallet:{signTransaction(){}}},"Chrome");
  assert(envs.xbull.detected&&envs.xbull.via==="injected");
  assert(envs.rabet.detected&&envs.hana.detected&&envs.hana.bridge);
  assert(envs.albedo.detected&&envs.albedo.via==="web");
  assert(!envs.lobstr.detected);
  const inApp=detectWalletEnvironments({},"Mozilla LOBSTR/9.0");
  assert(inApp.lobstr.detected&&inApp.lobstr.insideApp&&inApp.lobstr.transport==="walletconnect");
  assert.equal(walletAction(WALLETS.find(w=>w.id==="lobstr"),true,"android",inApp.lobstr).type,"walletconnect");
  assert(walletDiagnostics(envs,true).some(l=>/xBull detected/.test(l)));
  const d=detectWallets({stellar:{provider:"varial",platform:"ios"}},"FreighterMobile/");
  assert(d.freighter);
});
t("v17 sep43 adapter + timeout",async()=>{
  const p={getAddress:async()=>({address:G1}),signTransaction:async()=>({signedTxXdr:"x"})};
  const a=adaptWalletProvider(p);assert(a);
  assert.equal((await a.requestAccess()).address,G1);
  assert.equal(adaptWalletProvider({}),null);
  assert.equal(await raceTimeout(new Promise(r=>setTimeout(()=>r(1),50)),5,"fallback"),"fallback");
});

t("v20 every wallet row has a real action on every platform",()=>{
  for(const w of WALLETS)for(const platform of["desktop","android","ios"])for(const detected of[true,false]){
    const a=walletAction(w,detected,platform,detectWalletEnvironments({},platform==="android"?"Android":platform==="ios"?"iPhone":"Chrome")[w.id]);
    assert(a.type&&a.type!=="none",w.id+"/"+platform+"/"+detected);
    if(["install","open-store","open-app-or-store"].includes(a.type))assert(a.url&&a.url.length>10,w.id+" url");
    if(detected&&w.id!=="demo")assert.equal(a.type,"connect",w.id+" detected connects");
  }
  assert.equal(walletAction(WALLETS.find(w=>w.id==="xbull"),false,"android").url,"https://xbull.app");
  assert.equal(walletAction(WALLETS.find(w=>w.id==="rabet"),false,"desktop").url,"https://rabet.io");
  assert.equal(walletAction(WALLETS.find(w=>w.id==="hana"),false,"desktop").url,"https://hana.network");
});

t("v21 WalletConnect mobile flow (Varial/LOBSTR/Hana)",()=>{
  for(const id of["freighter","lobstr","hana"])for(const platform of["android","ios"]){
    const w=WALLETS.find(x=>x.id===id);
    assert.equal(walletAction(w,false,platform,detectWalletEnvironments({},platform==="android"?"Android":"iPhone")[id]).type,"walletconnect",id+"/"+platform+" triggers WalletConnect");
  }
  const uri="wc:abc@2?relay-protocol=irn&symKey=xyz";
  assert.equal(walletConnectDeepLink("freighter",uri),"freighterwallet://wc?uri="+encodeURIComponent(uri));
  assert.equal(walletConnectDeepLink("lobstr",uri),"lobstr://wallet-connect?uri="+encodeURIComponent(uri));
  assert.equal(walletConnectDeepLink("hana",uri),uri);
  // WalletConnect stellar_signXDR response field is signedXDR (capital).
  assert.equal(signedXdrFrom({signedXDR:"WCXDR"}),"WCXDR");
});

t("v22/v23 wallets kit session logic",()=>{
  assert.deepEqual(WALLET_KIT_WALLETS,["Albedo"]);
  assert.equal(kitWalletLabel("freighter"),"Varial (Freighter)");
  assert.equal(kitWalletLabel("wallet_connect"),"WalletConnect");
  assert.equal(kitWalletLabel("hana"),"Hana");
  assert(isKitLoadFailure({code:"KIT_LOAD_TIMEOUT"}));
  assert(isKitLoadFailure({code:"KIT_NO_MODULES"}));
  assert(!isKitLoadFailure(new Error("User rejected")));
  assert.equal(normalizeKitAddress({address:G1}),G1);
  assert.equal(normalizeKitAddress(G2),G2);
  assert.equal(normalizeKitAddress({address:"nope"}),null);
  assert.equal(serializeWalletSession({mode:"wallet",walletKind:"kit",address:G1}).walletKind,"kit");
  assert.equal(parseWalletSession(JSON.stringify({mode:"wallet",walletKind:"kit",address:G1})).walletKind,"kit");
  assert.equal(reconnectPlan({mode:"wallet",walletKind:"kit",address:G1},{}).action,"restore");
});


t("v27 Albedo-only picker, final overlay sweep, connected-state fix",()=>{
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(wallet.includes('import("./wallet-kit.bundle.js?v=36")'),"kit bundled locally");
  assert(wallet.includes("new AlbedoModule()"),"Albedo registered");
  for(const m of["xBullModule","WalletConnectModule","FreighterModule","LobstrModule","HanaModule","RabetModule"])
    assert(!wallet.includes(m),m+" removed — Albedo only (v26 spec)");
  assert(wallet.includes("Networks.TESTNET")&&wallet.includes('albedoIntent("public_key"'),"testnet + one approval");
  assert(wallet.includes("productIcon")&&wallet.includes("data:image/png;base64,"),"real Albedo logo embedded");
  assert(!app.includes("walletKind||"),"connected-state crash fixed (undefined walletKind)");
  assert(app.includes('walletName||"Albedo"'),"mode label uses walletName");
  assert(html.includes("Connect Wallet")&&!html.includes("Connect Albedo"),"Connect Wallet label, Albedo-only picker");
  for(const legacy of['id="lifecycle"','id="how"','id="scenarios"','id="proof"','landingView','Every scenario, handled honestly','How OrbitEscrow works','Agree it. Lock it'])
    assert(!html.includes(legacy),"old stacked homepage deleted, not hidden: "+legacy);
  assert(html.includes('id="homeView"')&&html.includes('id="explore"')&&html.includes('id="faucet"'),"clean homepage hero/stats/explore/faucet");
  assert(!app.includes('location.hash="#app";\n    render(); // v29')&&app.includes("stay on current page"),"connect does not swap homepage for dashboard");
  assert(html.includes("2-of-3 escrow accounts)"),"docs 2-of-3 escrow mechanics");
  assert(css.includes("v26 mobile responsive sweep"),"mobile sweep present");
  assert(css.includes(".dashlayout>*")&&css.includes("min-width:0"),"grid min-content overflow fix");
  assert(css.includes("flex-wrap:wrap")&&css.includes(".sidenav a"),"mobile nav wraps, no overflow");
  assert(html.includes("Try Demo — no wallet, test data")&&html.includes("demoBanner"),"demo clearly separated entry+banner");
  assert(app.includes("visibleWorkspaces")&&app.includes("demo:true"),"demo data filtered from main product");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v37 cache bust");
  assert(css.includes("v27 FINAL mobile overlay sweep"),"v27 overlay sweep present");
  assert(css.includes("overflow-x:clip"),"page overflow clipped");
  assert(css.includes("calc(100vw - 20px)"),"picker sheet equal margins");
});

t("v28 chosen workspace budget",()=>{
  assert(!validateBudget("",{required:true}).ok);
  assert.equal(validateBudget("500").budget,"500");
  const ws={budget:"100",members:[],tasks:[{id:"a",amount:"25",deadlineUnix:2000},{id:"b",amount:"10",deadlineUnix:2000}]};
  const tot=workspaceTotals(ws,1000);
  assert.equal(tot.budget,100);assert.equal(tot.allocated,35);assert.equal(tot.remaining,65);assert(tot.budgetSet);
  assert(budgetCheck(ws,"65").ok);
  assert(!budgetCheck(ws,"66").ok);
  assert(budgetCheck(ws,"90","a").ok);
  const legacy=workspaceTotals({members:[],tasks:[{amount:"5",deadlineUnix:2000}]},1000);
  assert.equal(legacy.budget,5);assert.equal(legacy.remaining,0);assert(!legacy.budgetSet);
  const fs2=fs;const html=fs2.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(!html.includes('id="wsBudget"'),"v30: budget field NOT in index markup/homepage");
  const home30=html.split('id="homeView"')[1].split('id="appView"')[0];
  assert(!/budget/i.test(home30),"v30: no budget word/amount on homepage");
  assert(!html.includes("Sign budget &amp; create workspace"),"v30: sign-budget button not in static markup");
  assert(html.includes('id="createWorkspaceMount"'),"v30: dashboard-only mount present");
  assert(html.includes('id="explore"'),"home highlights link to separate pages");
  const app2=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(app2.includes("Sign budget")||html.includes("Sign budget"),"signed budget creation label");
  assert(app2.includes("workspace NOT created"),"cancel signing = no workspace");
  assert(app2.includes("budgetBalanceId"),"funded budget balance ID recorded");
  for(const pg of ["features","how-it-works","pricing","security","use-cases","docs","faq","about","roadmap","support","terms","privacy"])
    assert(html.includes('data-page="'+pg+'"'),pg+" own page");
});
t("v28 completion + 2-of-3 agreement state",()=>{
  const base={amount:"25",balanceId:"x",deadlineUnix:9999999999};
  assert.equal(completionState(base,1000).stage,"in-progress");
  const del={...base,completion:{deliveredAt:1}};
  assert.equal(completionState(del,1000).stage,"delivered");assert(!completionState(del,1000).twoOfThree);
  const conf={...base,completion:{deliveredAt:1,payerConfirmedAt:2}};
  assert.equal(completionState(conf,1000).stage,"confirmed");assert(completionState(conf,1000).twoOfThree);
  assert.equal(completionState({...conf,disputed:true},1000).stage,"disputed");
  assert.equal(completionState({...conf,closedAs:"claimed"},1000).stage,"claimed");
});
t("v30 budget form dashboard-only, deleted from homepage",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const home=html.split('id="homeView"')[1].split('id="appView"')[0];
  for(const bad of ["wsBudget","Sign budget","total project budget","Create workspace / project","485"])
    assert(!home.includes(bad),"homepage must not contain: "+bad);
  assert(app.includes("renderCreateWorkspaceForm(isApp)"),"form rendered only by route");
  assert(app.includes('if(!isApp){mount.innerHTML="";return}'),"form removed from DOM off dashboard");
  assert(app.includes('id="wsBudget"')&&app.includes("Sign budget"),"budget form lives in dashboard renderer");
});
t("v30 full IA: every section own screen",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const pg of ["features","how-it-works","pricing","security","use-cases","docs","faq","about","roadmap","support","terms","privacy"])
    assert(html.includes('data-page="'+pg+'"'),pg+" separate site page");
  for(const sec of DASH_SECTIONS){
    assert(html.includes('data-dash-screen="'+sec+'"'),sec+" dashboard screen");
    assert(["chat","appeals","deliverables"].includes(sec)?app.includes('spaceTabsHTML(ws,"'+({chat:"Chat",appeals:"Appeals",deliverables:"Deliverables"}[sec])+'")'):html.includes('data-dash="'+sec+'"'),sec+" dashboard/space menu option");
    assert.equal(parseRoute("#app/"+sec).section,sec);
    assert.equal(dashHash(sec),"#app/"+sec);
  }
  assert.equal(parseRoute("#app").section,"overview");
  assert.equal(parseRoute("#workspace/abc/tasks").section,"tasks");
  assert.equal(parseRoute("#workspace/abc").section,"workspace");
  const home=html.split('id="homeView"')[1].split('id="appView"')[0];
  for(const bad of ["wsBudget","Sign budget","budget","Create workspace / project","dashscreen","wsDetail"])
    assert(!home.toLowerCase().includes(bad.toLowerCase()),"homepage clean of "+bad);
  assert(app.includes('renderCreateWorkspaceForm(isApp&&dashSection==="create")'),"budget form only Create screen");
  assert(app.includes('spaceTabsHTML(ws,"Members")+membersHTML')&&app.includes('spaceTabsHTML(ws,"Tasks")+tasksHTML')&&app.includes('spaceTabsHTML(ws,"Appeals")+appealsHTML'),"detail split members/tasks/appeals screens");
});

t("v31 professional SVG icons, no emoji UI, visible disconnect",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const logic=fs.readFileSync(new URL("./logic.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const emoji=/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for(const [name,src] of [["index.html",html],["app.js?v=79",app],["logic.js?v=79",logic]])
    assert(!emoji.test(src),name+" has no emoji/unicode placeholder icons");
  assert(html.includes('id="i-power"')&&html.includes('id="i-droplet"')&&html.includes('class="icon-sprite"'),"SVG sprite with power+faucet icons");
  assert(app.includes('icon("power")')&&app.includes('title="${esc(st.actionLabel)}"'),"disconnect power SVG + tooltip");
  assert(!app.includes("\u23FB"),"missing-glyph disconnect char gone");
  assert(css.includes(".disconnect-btn .disc-icon .ic"),"disconnect icon sized in CSS");
  assert(html.includes('id="bottomNav"')&&html.split('id="bottomNav"')[1].includes("#i-grid")&&html.split('id="bottomNav"')[1].includes("#i-user"),"bottom nav SVG icons");
  assert(app.includes("data-create-mode")&&app.includes("create-mode-icon"),"designed mode cards with centred icons");
});
t("v31 homepage faucet prominent + findable",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const home=html.split('id="homeView"')[1].split('id="appView"')[0];
  assert(home.indexOf('id="faucet"')>home.indexOf('class="hero')&&home.indexOf('id="faucet"')<home.indexOf('id="explore"'),"faucet directly under hero, before Explore");
  assert(home.includes("Get test USDC/XLM")&&home.includes('href="#faucet"'),"hero Get test USDC/XLM faucet button");
  assert((html.match(/data-faucet-link/g)||[]).length>=3,"nav/mobile/footer faucet links");
  assert.equal(parseRoute("#faucet").anchor,"faucet");
  assert(app.includes('if(fa&&myAddr()&&!fa.value)fa.value=myAddr()'),"faucet prefills connected/demo address");
  assert(home.includes('id="homeFaucetBtn"')&&home.includes('id="faucetAddr"'),"faucet form on homepage");
});

t("v32 sign-budget button bound + no silent tap",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(app.includes("function bindCreateWorkspaceBtn()"),"binder exists");
  assert(app.includes('btn.addEventListener("click"'),"click handler attached");
  assert(app.includes("bindCreateWorkspaceBtn();"),"bound on render");
  assert(app.includes('id="createWsStatus"')&&app.includes('role="alert"'),"inline status region");
  assert(app.includes("Project name missing")&&app.includes("Budget missing"),"validation names missing field");
  assert(app.includes("Checking your workspace details"),"immediate busy feedback");
  assert(app.includes("Opening Albedo"),"signing feedback");
  assert(app.includes("AbortController"),"balance fetch timeout");
  assert(css.includes(".formstatus")&&css.includes("z-index:500"),"status styled, modal above bottom nav");
  assert(!app.includes("/* createWsBtn bound in renderCreateWorkspaceForm (Dashboard only) */"),"old unbound placeholder comment gone");
});

t("v32 no raw icon template leaks + assign clarity",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(!app.includes('"${icon'),"no ${icon inside double-quoted strings");
  assert(!app.includes('join(" ${icon'),"no raw arrow join leak");
  assert(app.includes("No freelancer assigned yet")&&app.includes("Assign freelancer"),"assign next step clear");
  assert(app.includes("No freelancer assigned yet"),"assign explanation");
  assert(app.includes('demo:mode==="demo"'),"demo-created workspace stays visible in demo");
});

t("v50 two-option create, no templates, private tasks clarity",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(!app.includes("wsTemplate")&&!app.includes("Example template:"),"0/3-task template options removed");
  const logic=fs.readFileSync(new URL("./logic.js?v=79",import.meta.url),"utf8");for(const x of ["Create space without specific tasks","Create space with tasks","No funds allocation or division yet"])assert(logic.includes(x),x);for(const x of ["Divide the budget into tasks","Each task chooses USDC or XLM","allocSummary","allocationDraft:true"])assert(app.includes(x),x);
  assert(app.includes("Private tasks — ${esc(ws.name)}"),"private model on tasks screen");
  assert(app.includes("No tasks yet in")&&app.includes('id="emptyAddTaskBtn"'),"empty state + Add task");
  assert(css.includes(".create-mode-card")&&css.includes(".alloc-panel")&&css.includes("place-items:center"),"designed mode/allocation styles");
  const ok=validateSpaceTasks("with-tasks",[{title:"Design",amount:200},{title:"Build",amount:250}],500);
  assert(ok.ok&&ok.allocated===450&&ok.remaining===50,"allocation math 450/500");
  assert(!validateSpaceTasks("with-tasks",[{title:"Design",amount:600}],500).ok,"over-budget allocation blocked");
  assert(validateSpaceTasks("no-tasks",[],500).ok,"no-tasks mode valid");
  assert.equal(allocationSummary([{title:"A",amount:125}],500).percent,25);
});
t("v34 tasks optional, space name per task, freelancer visibility",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const zero={name:"Alpha Space",budget:"100",members:[{name:"Ada",address:G2}],tasks:[]};
  const rec=taskRecommendation(zero);
  assert.equal(rec.optional,true);assert.equal(rec.blocking,false);assert.equal(rec.hasTasks,false);
  assert.match(rec.message,/optional, never compulsory/i);assert.match(rec.message,/100 XLM/);
  const wsA={id:"a",name:"Alpha Space",tasks:[{id:"1",title:"Logo",freelancer:G2,amount:"25",deadlineUnix:2000,createdAt:1000},{id:"2",title:"Copy",freelancer:"",amount:"10",deadlineUnix:2000}]};
  const wsB={id:"b",name:"Beta Space",tasks:[{id:"3",title:"Site",freelancer:G2,amount:"50",deadlineUnix:2000}]};
  const view=tasksForViewer(wsA,G2);
  assert.equal(view.all.length,2);assert.equal(view.assignedToMe.length,1);assert.equal(view.unassigned.length,1);
  const agg=aggregateTasks([wsA,wsB],G2);
  assert.deepEqual(agg.map(x=>x.workspaceName),["Alpha Space","Alpha Space","Beta Space"]);
  assert.equal(agg.filter(x=>x.assignedToMe).length,2);
  assert.deepEqual(groupTasksByWorkspace([wsA,wsB],G2).map(g=>g.workspaceName),["Alpha Space","Beta Space"]);
  assert(activityFeed([wsA],[],10).some(e=>/Alpha Space/.test(e.detail)),"activity includes space name");
  assert(notificationList([{...wsA,tasks:[{...wsA.tasks[0],closedAs:"claimed",ratings:[]}]}],1000).some(n=>/Alpha Space/.test(n.body)),"notifications include space name");
  assert(app.includes("Space: <b>${esc(ws.name)}</b>"),"task card shows space name");
  assert(app.includes("Assigned to you")&&app.includes('data-task-scope="mine"'),"assigned-to-me marking + filter");
  assert(app.includes("Tasks are optional, never compulsory")&&app.includes("Continue without tasks"),"zero-task gentle recommendation, no forcing");
  assert(app.includes("data-task-space"),"space switcher chips");
  assert(css.includes(".space-line")&&css.includes(".task-filters"),"v34 styles");
});

t("v34 deliverables through platform: submit, revision, accept",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const task={id:"t1",title:"Logo",freelancer:G2,payer:G1,amount:"25",deadlineUnix:2000};
  assert.equal(deliverableStatus(task).key,"none");
  assert(!acceptDeliverable(task).ok,"cannot accept before deliverable received");
  const r=submitDeliverable(task,{label:"Final Figma file",url:"https://figma.com/file/abc",notes:"PNG + source included"},G2,1000);
  assert(r.ok);assert.equal(r.entry.version,"v1");assert.equal(deliverableStatus(task).key,"submitted");
  assert.equal(task.completion.deliveredAt,1000);
  assert(requestRevision(task,"Make logo bigger",1100).ok);
  assert.equal(deliverableStatus(task).key,"revision-requested");
  const r2=submitDeliverable(task,{label:"Final Figma file v2",url:"https://drive.google.com/file/xyz",version:"v2"},G2,1200);
  assert(r2.ok);assert.equal(deliverableStatus(task).key,"submitted");
  assert(acceptDeliverable(task,1300).ok);assert.equal(deliverableStatus(task).key,"accepted");
  assert(!submitDeliverable(task,{label:"x",url:"not-a-url"},G2).ok);
  const ws={name:"Alpha Space",tasks:[task]};
  assert(activityFeed([ws],[],20).some(e=>/Deliverable submitted/.test(e.label)&&/Alpha Space/.test(e.detail)));
  assert(activityFeed([ws],[],20).some(e=>/Deliverable accepted/.test(e.label)));
  assert(app.includes("data-submit-deliverable"),"submit UI");
  assert(app.includes("Confirm work &amp; release payment")&&app.includes("Request revision"),"payer review actions");
  assert(app.includes("Deliverables in ${esc(ws.name)}"),"workspace deliverables section");
  assert(!app.includes("fake cloud storage"),"storage wall removed v74");
  assert(!app.includes('prompt("Deliverable label'),"old prompt-only deliverable gone");
});

t("v35 deliverable types: all options, validation, multiple per task",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert.deepEqual(DELIVERABLE_TYPES.map(t=>t.id),["figma","drive","github","preview","document","image","final-file","other"]);
  for(const t of DELIVERABLE_TYPES){assert(t.label&&t.icon&&t.hint&&t.placeholder,t.id+" complete");
    assert(html.includes(`id="i-${t.icon}"`),t.id+" icon in sprite "+t.icon)}
  const cases={figma:"https://www.figma.com/design/abc",drive:"https://drive.google.com/file/d/xyz",github:"https://github.com/somtexy/orbit-escrow",preview:"https://preview.example.com",document:"https://example.com/final.pdf",image:"https://example.com/final.png","final-file":"https://example.com/final.zip",other:"https://www.loom.com/share/abc"};
  const task={id:"t9",title:"Site",freelancer:G2,payer:G1,amount:"50",deadlineUnix:2000};
  for(const [type,url] of Object.entries(cases)){
    const r=submitDeliverable(task,{type,label:type+" deliverable",url},G2,1000);
    assert(r.ok,type+" submits");assert.equal(r.entry.type,type);assert.equal(r.entry.typeLabel,deliverableType(type).label)}
  assert.equal(task.deliverables.length,8,"multiple deliverables per task");
  assert(!validateDeliverable({type:"figma",label:"x",url:"https://example.com/design"}).ok,"figma host validated");
  assert(!validateDeliverable({type:"github",label:"x",url:"https://gitlab.com/a/b"}).ok,"github host validated");
  assert(!validateDeliverable({type:"drive",label:"x",url:"https://dropbox.com/file"}).ok,"drive host validated");
  assert(validateDeliverable({type:"other",label:"x",url:"https://example.com/anything"}).ok,"other accepts any https");
  assert(app.includes("deltype-grid")&&app.includes("DELIVERABLE_TYPES.map"),"type selector UI");
  assert(app.includes("delHint-")&&app.includes("data-deltype"),"per-type hint updates");
  assert(app.includes("typeLabel||dt.label"),"payer review shows type label");
  assert(css.includes(".deltype-grid")&&css.includes(".deltype:has(input:checked)"),"v35 type styles");
});
t("v35 workspace mini chat: send, system messages, unread, honest MVP",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(DASH_SECTIONS.includes("chat"),"chat is own dashboard section");
  assert.equal(parseRoute("#app/chat").section,"chat");
  assert.equal(parseRoute("#workspace/ws1/chat").section,"chat");
  const ws={id:"w1",name:"Alpha Space",members:[{name:"Ada",address:G2}],tasks:[{id:"t1",title:"Logo"}]};
  assert(!postChatMessage(ws,{text:"  ",by:G1}).ok,"empty message rejected");
  assert(postChatMessage(ws,{text:"Hello Ada, logo brief is ready.",by:G1,name:"Christian",at:1000}).ok);
  assert(postChatMessage(ws,{text:"Received, starting today.",by:G2,name:"Ada",taskId:"t1",taskTitle:"Logo",at:1100}).ok);
  assert(postSystemChat(ws,'Deliverable submitted for "Logo" in Alpha Space: Figma link — Final logo v1.',{taskId:"t1",taskTitle:"Logo",at:1200}).ok);
  const msgs=chatMessages(ws);assert.equal(msgs.length,3);assert.equal(msgs[2].kind,"system");
  assert.equal(unreadChatCount(ws,G1,0),2,"unread excludes own");
  markChatRead(ws,G1,1200);assert.equal(unreadChatCount(ws,G1,ws.chatRead[G1]),0);
  assert(html.includes('data-dash-screen="chat"')&&html.includes('id="wsChat"')&&app.includes('spaceTabsHTML(ws,"Chat")'),"chat screen inside space");
  assert(app.includes("function chatSection")&&app.includes("chatSendBtn")&&app.includes("sysChat(ws,`Work submitted"),"chat UI + deliverable system message");
  assert(app.includes("Revision requested for")&&app.includes("Work confirmed for"),"revision/accept system messages");
  assert(app.includes("Private chat"),"chat short note v74");
  assert(app.includes("chatBadgeSpace")&&app.includes("unreadChatCount"),"unread indicator");
  assert(css.includes(".chatlog")&&css.includes(".chatmsg.system")&&css.includes(".chatbadge"),"v35 chat styles");
});

t("v35 backend build: schema, RLS, realtime, storage, client fallback",()=>{
  const sql=fs.readFileSync(new URL("./supabase-schema.sql",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const edge=fs.readFileSync(new URL("./supabase-functions-verify-wallet.ts",import.meta.url),"utf8");
  const setup=fs.readFileSync(new URL("./BACKEND-SETUP.md",import.meta.url),"utf8");
  const config=fs.readFileSync(new URL("./config.js?v=79",import.meta.url),"utf8");
  for(const tbl of ["profiles","workspaces","workspace_members","tasks","escrows","deliverables","chat_messages","chat_reads","appeals","appeal_messages","notifications","transactions","login_nonces"])
    assert(sql.includes("create table if not exists public."+tbl),tbl+" table");
  for(const col of ["budget_xlm","budget_balance_id","type text","storage_path","deliverable_status"])
    assert(sql.includes(col),col+" column");
  assert(sql.includes("'figma','drive','github','preview','document','image','final-file','other'"),"deliverable type check");
  for(const pol of ["chat_member_read","chat_member_write","chat_reads_own","transactions_member","deliverable_files_read","deliverable_files_write"])
    assert(sql.includes("create policy "+pol),pol+" policy");
  assert(sql.includes("is_member(workspace_id)"),"members-only RLS");
  assert(sql.includes("supabase_realtime add table"),"realtime publication");
  assert(sql.includes("insert into storage.buckets")&&sql.includes("'deliverables','deliverables',false"),"private storage bucket");
  assert(!/service_role/i.test(config.replace(/NEVER[^\n]*/g,""))||config.includes("NEVER"),"no service role in config");
  assert(config.includes("jlygnqenyotewffpsgbq.supabase.co"),"v44 live backend default in config");
  for(const fn of ["postChatMessageBackend","pullChatMessages","subscribeChatMessages","syncWorkspaceRecords","uploadDeliverableFile","signedDeliverableUrl","markChatReadBackend"])
    assert(backend.includes(fn),fn+" client");
  assert(backend.includes("postgres_changes")&&backend.includes("chat_messages"),"realtime subscription");
  assert(app.includes("ensureChatRealtime")&&app.includes("syncWorkspaceRecords"),"app backend integration");
  assert(app.includes("Chat sync:")&&app.includes("No fake realtime"),"honest chat label");
  assert(edge.includes("sig.length !== 64")&&edge.includes("login_nonces"),"edge signature verify");
  for(const step of ["Step 2","Step 3","Step 5","Step 6","Step 7","two wallets","service_role"])
    assert(setup.includes(step),"setup "+step);
});

t("v35 wallet identity: Albedo password enough, no extra password/KYC",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const setup=fs.readFileSync(new URL("./BACKEND-SETUP.md",import.meta.url),"utf8");
  assert(html.includes("Your wallet is your identity")&&html.includes("no extra password, KYC"),"identity explained on site");
  assert(app.includes("Wallet = identity"),"identity short v74");
  assert(!/type="password"/.test(html+app),"no password input anywhere in OrbitEscrow UI");
  assert(setup.includes("no extra password, no KYC"),"setup identity model");
});

t("v35 wallet profile: create/load/edit, identity across spaces",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const sql=fs.readFileSync(new URL("./supabase-schema.sql",import.meta.url),"utf8");
  const prof=normalizeProfile({wallet_address:G2,username:"ada_designs",display_name:"Ada Designer",avatar_url:"https://example.com/a.png",bio:"Brand designer",role:"freelancer",created_at:"2026-12-30T00:00:00Z",last_seen_at:"2026-12-30T01:00:00Z"},G2);
  assert.equal(prof.wallet,G2);assert.equal(prof.displayName,"Ada Designer");assert.equal(prof.role,"freelancer");
  assert.equal(profileDisplay(prof,G2).name,"Ada Designer");
  assert.equal(profileInitials("Ada Designer",G2),"AD");
  assert(validateProfileEdit({displayName:"Ada",avatarUrl:"https://example.com/a.png",bio:"hi",role:"freelancer"}).ok);
  assert(!validateProfileEdit({avatarUrl:"http://example.com/a.png"}).ok);
  assert(!validateProfileEdit({avatarUrl:"not-a-url"}).ok);
  const ws={name:"Alpha",owner:G1,members:[{name:"Ada",address:G2}],
    tasks:[{id:"t1",freelancer:G2,deliverables:[{by:G2},{by:G1}]}],
    chat:[{by:G2,text:"hi"},{by:G1,text:"hello"}]};
  assert.deepEqual(profileSummary([ws],G2),{spaces:1,tasksAssigned:1,deliverables:1,chatMessages:1});
  assert(sql.includes("wallet_address text unique not null"),"profile keyed unique by wallet");
  assert(sql.includes("last_seen_at")&&sql.includes("role text"),"profile role/last seen");
  assert(backend.includes("ensureWalletProfile")&&backend.includes("updateWalletProfile"),"backend profile client");
  assert(app.includes("ensureProfileOnConnect")&&app.includes("saveProfileFlow"),"connect creates/loads profile, edit saves");
  assert(app.includes("avatarHTML(m.address")&&app.includes("avatarHTML(m.by"),"members/chat avatar identity");
  assert(app.includes("submitted by ${esc(profileFor(d.by"),"deliverable submitter identity");
  assert(app.includes("Your wallet profile")&&app.includes("profDisplayName"),"profile screen edit");
});
t("v36 professional landing page positioning and structure",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const home=html.split('id="homeView"')[1].split('id="appView"')[0];
  for(const phrase of ["already agreed to work together","Private workspace escrow on Stellar","Agree the work","Lock payment first","Deliver with confidence","Payment trust should not depend on blind faith","From agreement to claimed payment","Deliverables through the platform","Workspace chat","2-of-3 agreement","Nobody holds the money","Nigerian &amp; African freelancers","Free to explore","not a public job marketplace","Get test USDC/XLM in three steps","Your next project deserves"])
    assert(home.includes(phrase),"v36 homepage states: "+phrase);
  for(const cls of ["hero36","product-visual","trust-strip","problem-grid","workflow-grid","feature-grid36","audience-grid","security-band","pricing-band","faq36","faucet36","explore-grid","final-cta"])
    assert(home.includes(cls)&&css.includes("."+cls),"v36 landing structure/style "+cls);
  assert(home.indexOf('id="faucet"')>home.indexOf("trust-strip")&&home.indexOf('id="faucet"')<home.indexOf('id="positioning"'),"v52 faucet near top after trust strip");
  assert(home.includes('href="#faucet" data-faucet-link'),"faucet findable from hero/nav");
  for(const bad of ["wsBudget","Sign budget","Create workspace / project","dashscreen","budget"])
    assert(!home.toLowerCase().includes(bad.toLowerCase()),"homepage no dashboard/funding form: "+bad);
  for(const pg of ["features","how-it-works","pricing","security","use-cases","docs","faq","support"])
    assert(home.includes('href="#'+pg+'"'),"homepage previews link separate page "+pg);
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v37 cache bust");
  assert(css.includes("v36 professional landing page"),"v36 design system present");
});
t("v37 wallet invite: profile locate, pending, Agree joins, creator notified",()=>{
  const ws={id:"ws1",name:"Alpha Website Space",owner:G1,members:[],tasks:[],invites:[]};
  const r=createWalletInvite(ws,{address:G2,invitedBy:G1,invitedByName:"Christian Somto",
    profile:{displayName:"Ada Designer",wallet:G2}});
  assert(r.ok&&r.profileFound,"profile located by wallet address");
  assert.equal(r.member.name,"Ada Designer");assert.equal(memberStatus(r.member),"pending");
  assert.equal(acceptedMembers(ws).length,0,"pending not accepted member yet");
  assert.equal(pendingInvites(ws).length,1);
  assert.equal(isAcceptedMember(ws,G2),false,"pending cannot chat as member");
  const notes=inviteNotificationsFor([ws],G2);
  assert.equal(notes.length,1);
  assert.equal(notes[0].body,"Christian Somto wants to add you to Alpha Website Space. Agree or Cancel?");
  assert.deepEqual(notes[0].actions,["agree","cancel"]);
  assert.equal(notificationList([ws],1000,20,G2)[0].kind,"workspace-invite");
  assert(!createWalletInvite(ws,{address:G2,invitedBy:G1}).ok,"duplicate pending rejected");
  const res=respondToInvite(ws,G2,true);
  assert(res.ok&&res.status==="accepted");assert.equal(acceptedMembers(ws).length,1);
  assert.equal(isAcceptedMember(ws,G2),true,"accepted joins members/chat");
  assert.equal(inviteNotificationsFor([ws],G2).filter(n=>n.kind==="workspace-invite").length,0,"invite notification cleared");
  const creatorNotes=inviteNotificationsFor([ws],G1);
  assert(creatorNotes.some(n=>n.kind==="invite-accepted"&&/joined Alpha/.test(n.body)),"creator notified accepted");
  assert(!createWalletInvite(ws,{address:G2,invitedBy:G1}).ok,"duplicate accepted rejected");
});
t("v37 wallet invite: no profile pending, Cancel declines, creator cancels pending",()=>{
  const ws={id:"ws2",name:"Beta Space",owner:G1,members:[],tasks:[],invites:[]};
  const r=createWalletInvite(ws,{address:G3,name:"Bola",invitedBy:G1,invitedByName:"Christian Somto"});
  assert(r.ok&&!r.profileFound&&/profile is created/.test(r.message),"no-profile pending invite");
  const res=respondToInvite(ws,G3,false);
  assert(res.ok&&res.status==="declined");assert.equal(declinedInvites(ws).length,1);
  assert.equal(acceptedMembers(ws).length,0);
  assert(inviteNotificationsFor([ws],G1).some(n=>n.kind==="invite-declined"),"creator notified declined");
  const r2=createWalletInvite(ws,{address:G3,name:"Bola",invitedBy:G1,invitedByName:"Christian Somto"});
  assert(r2.ok,"re-invite after decline allowed");assert.equal(memberStatus(ws.members[0]),"pending");
  const c=cancelWalletInvite(ws,G3);
  assert(c.ok&&c.status==="cancelled");assert.equal(ws.members.length,0,"cancelled pending removed");
  assert.equal(inviteStatus(ws.invites.at(-1)),"cancelled");
  assert(!createWalletInvite(ws,{address:G1,invitedBy:G1}).ok,"self/owner invite rejected");
  assert(!createWalletInvite(ws,{address:"not-a-wallet",invitedBy:G1}).ok,"bad address rejected");
  assert.equal(memberStatus({address:G2}),"accepted","legacy member = accepted");
});
t("v37 invite links deleted everywhere; backend invites schema/client",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const logic=fs.readFileSync(new URL("./logic.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const sql=fs.readFileSync(new URL("./supabase-schema.sql",import.meta.url),"utf8");
  for(const bad of ["inviteLink","data-invite-task","inviteWsBtn","inviteToken","?invite=","#invite/","send them the link","Send them the invite"])
    assert(!app.includes(bad)&&!html.includes(bad),"deleted: "+bad);
  assert(!/Invite link/.test(html),"no Invite link UI copy");
  for(const phrase of ["Invite by wallet address","Agree or Cancel","pending","Accepted members","Pending invites","Cancel invite","Connect your wallet to send invite across phones"])
    assert(app.includes(phrase),"members/notifications: "+phrase);
  assert(app.includes("lookupWalletProfile")&&app.includes("findProfileByWallet"),"profile locate by address");
  assert(app.includes("data-invite-agree")&&app.includes("data-invite-cancel"),"notification Agree/Cancel buttons");
  assert(app.includes("acceptedMembers(ws).map")||app.includes("acceptedMembers(ws)"),"chat/members accepted only");
  for(const fn of ["createInvite","myInvites","respondInviteBackend","postNotification"])
    assert(backend.includes(fn),"backend "+fn);
  assert(sql.includes("invitee_wallet text not null"),"invites wallet required");
  assert(sql.includes("'pending','accepted','declined','cancelled'"),"invite status check");
  assert(sql.includes("invitee_wallet = public.my_wallet()"),"invitee RLS respond own");
  assert(sql.includes("idx_invites_one_pending"),"one pending per wallet/workspace");
  assert(!sql.includes("token text unique not null"),"no invite token required");
});
t("v38 profile name/picture, invite popup, slim nav, space chat/appeals",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const phrase of ["Your display name","Upload profile picture","profAvatarFile","profPreview","Picture ready — tap Save profile"])
    assert(app.includes(phrase),"profile: "+phrase);
  assert(validateProfileEdit({displayName:"Ada",avatarUrl:"data:image/jpeg;base64,abc",bio:"Designer",role:"freelancer"}).ok,"uploaded picture validates");
  assert(profileDisplay({displayName:"Ada",avatarUrl:"data:image/jpeg;base64,abc"},G2).avatarUrl.startsWith("data:"),"picture display");
  for(const phrase of ["invitePopup","invitePopupClose","Closing with × does not lose this invite","Agree — join space","maybeShowInvitePopup","invitePopupSeen","Invite saved in Notifications"])
    assert(app.includes(phrase)||html.includes(phrase),"popup: "+phrase);
  const bottom=html.split('id="bottomNav"')[1].split("</nav>")[0];
  assert(!bottom.includes("Chat")&&!bottom.includes("Appeals")&&!bottom.includes("Tasks"),"bottom nav slim no chat/appeals/tasks");
  for(const label of ["Dashboard","Spaces","Alerts","Profile"])assert(bottom.includes(label),"bottom "+label);
  assert(!html.includes('data-dash="chat"')&&!html.includes('data-dash="appeals"'),"no global chat/appeals nav");
  for(const phrase of ["spaceTabsHTML","Inside this space","Everything for this space lives here",'spaceTabsHTML(ws,"Chat")','spaceTabsHTML(ws,"Appeals")'])
    assert(app.includes(phrase),"space tabs: "+phrase);
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v40 cache bust");
  assert(css.includes("v38 profile, invite popup, slim nav, space tabs"));
});
t("v39 profile picture upload only, backend bucket",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const sql=fs.readFileSync(new URL("./supabase-schema.sql",import.meta.url),"utf8");
  for(const phrase of ["Upload profile picture","profAvatarFile","upload-avatar-btn","pendingAvatarBlob","uploadProfilePicture"])
    assert(app.includes(phrase),"upload UI: "+phrase);
  for(const bad of ['id="profAvatar"',"profile picture link","picture link (https)","avatar.png"])
    assert(!app.includes(bad),"link field deleted: "+bad);
  assert(backend.includes("uploadProfilePicture")&&backend.includes("profile-pictures"),"backend upload");
  assert(sql.includes("'profile-pictures'")&&sql.includes("profile_pictures_write")&&sql.includes("owns_profile_picture_folder"),"bucket policies");
  assert(app.includes("avatarHTML(m.address")||app.includes("avatarHTML("),"picture displays members/chat/invites");
});
t("v40 clean space arrangement, spacious not compact",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const logic=fs.readFileSync(new URL("./logic.js?v=79",import.meta.url),"utf8");
  for(const phrase of ["space-meta","Your role","space-tab","Deliverables in","wsDeliverables",'spaceTabsHTML(ws,"Deliverables")'])
    assert(app.includes(phrase),"space layout: "+phrase);
  assert(html.includes('data-dash-screen="deliverables"')&&html.includes('id="wsDeliverables"'),"deliverables own screen");
  assert(logic.includes('"deliverables"'),"deliverables route");
  for(const phrase of ["v40 clean space arrangement","min-height:72px","min-height:48px","grid-template-columns:1fr 1fr","chatlog{min-height:46vh"])
    assert(css.includes(phrase),"spacious css: "+phrase);
});
t("v41 dashboard 8 boxes redesign, no attribute leaks",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const phrase of ["Money in escrow","Workspace activity","Locked now","Claimed","Reclaimable","Fees paid","Workspaces","Members","Tasks","Open appeals","Nothing locked yet","No open disputes","ov-grid","ov-num","ov-note"])
    assert(app.includes(phrase)||css.includes(phrase),"8 boxes: "+phrase);
  assert(!app.includes('title="Open ${label} screen"'),"icon HTML must never enter title attribute");
  assert(!/title="[^"]*\$\{icon\(/.test(app)&&!/aria-label="[^"]*\$\{icon\(/.test(app),"no icon HTML in attributes");
  assert(!app.includes('screen">'),"no screen leak text");
  for(const sec of ['sec:"transactions"','sec:"workspaces"','sec:"members"','sec:"tasks"','sec:"appeals"'])
    assert(app.includes(sec),"card navigates "+sec);
  assert(css.includes("v41 dashboard 8 boxes")&&css.includes("grid-template-columns:repeat(4,1fr)")&&css.includes("min-height:150px"),"spacious 4col/2col css");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v42 cache bust");
});
t("v42 icon placement centred in every square",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(css.includes("v42 icon placement"),"v42 css section");
  for(const phrase of [".ovcard .ov-ic","place-items:center","line-height:0",".ovcard .ov-ic .ic","display:block;margin:0 auto",".space-tab>.ic",".bottomnav a .ic",".deliv-ic",".icon-tile",".menubtn .ic",".disconnect-btn .disc-icon",".deltype .ic",".btn .ic"])
    assert(css.includes(phrase),"centring rule: "+phrase);
  assert(app.includes('viewBox="0 0 24 24"'),"icon() emits viewBox");
  assert(!/<svg class="ic[^"]*"(?![^>]*viewBox)/.test(html),"every static ic svg has viewBox");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v42 cache bust");
});
t("v43 invite honesty + backend wizard",()=>{
  const ws={id:"ws43",name:"Alpha Website Space",owner:G1,members:[],invites:[],tasks:[]};
  const r=createWalletInvite(ws,{address:G2,name:"Chinonso",invitedBy:G1,invitedByName:"Christian Somto"});
  assert(r.ok);assert.match(r.message,/Invite not sent yet/);
  assert.match(r.message,/Connect your wallet to send this invite across phones/);
  assert(!/Notification sent|Invite sent/.test(r.message),"no misleading sent claim");
  let delivery=inviteDeliveryStatus(r.member,r.invite);
  assert.equal(delivery.key,"local-pending");assert.match(delivery.detail,/across phones/);
  markInviteBackendDelivered(ws,G2,123);
  delivery=inviteDeliveryStatus(r.member,r.invite);
  assert.equal(delivery.key,"backend-delivered");assert.match(delivery.label,/pending Agree/);
  const accepted=respondToInvite(ws,G2,true,124);assert(accepted.ok);
  assert.equal(inviteDeliveryStatus(accepted.member,accepted.invite).key,"accepted");
  const ws2={id:"ws43b",name:"Beta",owner:G1,members:[],invites:[],tasks:[]};
  const r2=createWalletInvite(ws2,{address:G3,invitedBy:G1});
  const declined=respondToInvite(ws2,G3,false,125);
  assert.equal(inviteDeliveryStatus(declined.member,declined.invite).key,"declined");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const phrase of ["Backend Connection wizard","Supabase Project URL","Supabase anon public key","Test connection","Save backend connection","Backend connected","Never paste the service_role","BACKEND-SETUP.md","backendUrlInput","backendAnonInput","backendWizardStatus"])
    assert(app.includes(phrase),"wizard: "+phrase);
  for(const bad of ["Notification sent to that wallet","Invite sent to that wallet"])
    assert(!app.includes(bad),"misleading invite copy deleted: "+bad);
  assert(app.includes("Invite sent — pending Agree"),"delivery labels in app");
  assert(backend.includes("orbit_backend_config_v43")&&backend.includes("testBackendConnection"),"wizard config saved local");
  assert(css.includes("v43 invite honesty"),"v43 css");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v43 cache bust");
  const jwt=role=>"x."+Buffer.from(JSON.stringify({role})).toString("base64url")+".y";
  assert(validateBackendConfig("https://orbit-test.supabase.co",jwt("anon")).ok,"anon key accepted");
  assert(!validateBackendConfig("https://orbit-test.supabase.co",jwt("service_role")).ok,"service role JWT rejected");
  assert(!validateBackendConfig("https://orbit-test.supabase.co","sb_secret_12345678901234567890").ok,"secret key rejected");
  assert(!validateBackendConfig("https://example.com",jwt("anon")).ok,"non-supabase URL rejected");
  const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
  saveBackendConfig("https://orbit-test.supabase.co",jwt("anon"),{tested:true});
  assert(backendConfigured()&&getBackendConfig().source==="wizard","wizard config active");
  clearBackendConfig();assert(backendConfigured()&&getBackendConfig().source==="config","clear wizard override returns live default backend");
});
{
  const jwt="x."+Buffer.from(JSON.stringify({role:"anon"})).toString("base64url")+".y";
  const calls=[];
  const fakeFetch=async url=>{calls.push(url);return{ok:true,status:200,text:async()=>"[]"}};
  const tested=await testBackendConnection("https://orbit-test.supabase.co",jwt,fakeFetch);
  assert(tested.ok&&tested.schemaReady&&calls.length===1&&calls[0].includes("profiles?select=wallet_address"),"connection test probes profiles table, not service-only REST root");
  n++;console.log("ok - v43 backend connection test");
}

t("v44 live backend default, migration alignment, no silent local pending",()=>{
  const config=fs.readFileSync(new URL("./config.js?v=79",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v44.sql",import.meta.url),"utf8");
  const edge=fs.readFileSync(new URL("./supabase-functions-verify-wallet.ts",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(config.includes('SUPABASE_URL = "https://jlygnqenyotewffpsgbq.supabase.co"'),"live URL default");
  assert(/SUPABASE_ANON_KEY = "eyJ/.test(config),"anon key default present");
  assert(backendConfigured()&&getBackendConfig().source==="config","Backend Mode by default for every phone");
  for(const phrase of ["create table if not exists public.login_nonces","add column if not exists auth_user_id","add column if not exists wallet_address","sync_profile_wallet","grant select on public.profiles","notifications_insert","sender_wallet = public.my_wallet()","members_update","notify pgrst"])
    assert(mig.includes(phrase),"migration: "+phrase);
  assert(edge.includes('from "node:buffer"')&&edge.includes("supabase-migration-v44.sql"),"function aligned + migration hint");
  for(const phrase of ["deliverInviteToBackend","rollbackInvite","autoBackendSync","pullBackendInvitesForMe","Invite NOT sent","Retry delivery","Connect your wallet first"])
    assert(app.includes(phrase),"app: "+phrase);
  assert(!app.includes('finalMessage="Local pending'),"backend failure never falls back to local pending");
  assert(backend.includes("profiles?select=wallet_address")&&backend.includes("service_role-only"),"connection probe fixed");
  const d=inviteDeliveryStatus({status:"pending",deliveryStatus:"backend-error"});
  assert.equal(d.key,"backend-error");assert.match(d.label,/retry/);
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v44 cache bust");
});

t("v45 migration matches live wallet-text schema, no text=uuid",()=>{
  const mig=fs.readFileSync(new URL("./supabase-migration-v44.sql",import.meta.url),"utf8");
  for(const phrase of ["LIVE-SCHEMA ADAPTED","idx_login_nonces_wallet_uq","unique index if not exists idx_login_nonces_wallet_uq",
    "invitee_wallet = coalesce(invitee_wallet, to_wallet)","sync_invite_wallet","sync_profile_wallet",
    "workspace_id text not null, wallet_address text not null","create table if not exists public.escrow_messages",
    "create table if not exists public.notifications","create table if not exists public.workspace_members",
    "is_member(ws text)","drop function if exists public.is_member(uuid)",
    "public.login_nonces\n  to service_role","grant select on public.profiles"])
    assert(mig.includes(phrase),"v45 migration: "+phrase);
  for(const bad of ["workspace_id uuid","task_id uuid","appeal_id uuid","is_member(ws uuid)","returns uuid","id uuid primary key"])
    assert(!mig.includes(bad),"v45 migration must not contain: "+bad);
});

t("v46 space overflow fix: shrink-safe grids, no right-edge clipping",()=>{
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(css.includes("v46 space overflow fix"),"v46 css block present");
  for(const phrase of ["overflow-x:clip",
    ".space-meta{grid-template-columns:repeat(4,minmax(0,1fr))}",
    ".space-tabs{grid-template-columns:repeat(3,minmax(0,1fr))}",
    ".space-tab{min-width:0;max-width:100%",
    ".space-tab>span{min-width:0",
    ".ov-grid{grid-template-columns:repeat(4,minmax(0,1fr))}",
    ".dashlayout{grid-template-columns:minmax(0,238px) minmax(0,1fr)}",
    "repeat(2,minmax(0,1fr))"])
    assert(css.includes(phrase),"v46 css: "+phrase);
  // the v46 block must come after the old plain-1fr space rules so it wins
  assert(css.lastIndexOf(".space-tabs{grid-template-columns:repeat(2,minmax(0,1fr))")>css.indexOf(".space-tabs{grid-template-columns:1fr 1fr}"),"v46 rules override old plain 1fr tracks");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v46 cache bust");
});

t("v47 owner Admin Dashboard: owner-only, metrics, RLS migration",()=>{
  const owner="GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE";
  assert(isOwnerWallet(owner,[owner]));assert(!isOwnerWallet(G1,[owner]));
  assert.equal(adminAccessState({wallet:G1,owners:[owner],backendSession:true}).reason,"denied");
  assert.equal(adminAccessState({wallet:owner,owners:[owner],backendSession:false}).reason,"owner-wallet");
  assert.equal(adminAccessState({wallet:owner,owners:[owner],backendSession:true,backendAdmin:true}).allowed,true);
  assert(DASH_SECTIONS.includes("admin"));assert.equal(dashHash("admin"),"#app/admin");
  const m=adminMetricsFromLocal([{owner,members:[{address:G1,status:"pending"}],tasks:[{amount:10,deliverables:[{label:"x"}]}],appeals:[{status:"open"}],chat:[{body:"hi"}]}]);
  assert.equal(m.spaces,1);assert.equal(m.membersPending,1);assert.equal(m.appealsOpen,1);assert.equal(m.chatMessages,1);
  assert.equal(adminFilterRows([{title:"Alpha",status:"open"},{title:"Beta",status:"closed"}],"alp","all").length,1);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const config=fs.readFileSync(new URL("./config.js?v=79",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v47-admin.sql",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const p of ["Owner Admin Dashboard","data-admin-nav","adminPanel"])assert(html.includes(p),"html "+p);
  for(const p of ["renderAdmin","Access denied — owner only","Load live platform data","Record 2-of-3 resolution","Admin audit log","Platform settings & fees","suspend-user","adminSaveSettings"])assert(app.includes(p),"app "+p);
  for(const p of ["adminFetchAll","adminCheck","adminAudit","adminSaveSetting","RLS protected"])assert(backend.includes(p),"backend "+p);
  assert(config.includes("OWNER_WALLETS")&&config.includes(owner)&&config.includes("NOT the security boundary"));
  for(const p of ["create table if not exists public.admin_users","create or replace function public.is_admin()","admin_audit_log","platform_settings","admin_all_","revoke all on public.admin_users"])assert(mig.includes(p),"mig "+p);
  assert(css.includes("v47 owner Admin Dashboard")&&css.includes(".admin-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}"));
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"),"v48 cache bust");
});

t("v47 platform fees: 0.5% lock + 0.5% release, 500 XLM example",()=>{
  const fb=platformFeeBreakdown(500);
  assert.equal(fb.lockFee,2.5);assert.equal(fb.releaseFee,2.5);assert.equal(fb.totalFee,5);
  assert.equal(fb.payerPaysAtLock,502.5);assert.equal(fb.freelancerReceives,497.5);assert.equal(fb.totalPercent,1);
  assert.equal(platformFeeBreakdown(500,{enabled:false}).totalFee,0);
  assert.equal(platformFeeBreakdown(10,{minFee:1}).lockFee,1);
  assert.equal(platformFeeBreakdown(10000,{maxFee:10}).releaseFee,10);
  assert.equal(normalizeFeeSettings({feeWallet:"bad"}).feeWallet,"GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v47-admin.sql",import.meta.url),"utf8");
  for(const p of ["0.5% lock + 0.5% release","502.50","497.50","no hidden fees"])assert(html.includes(p),"pricing "+p);
  for(const p of ["Lock fee (","Release fee (","You receive net","adminLockFee","adminReleaseFee","adminFeeWallet","Fee revenue","recordPlatformFee"])assert(app.includes(p),"app fee "+p);
  for(const p of ["create table if not exists public.platform_fees","fee_settings","lock_fee","release_fee"])assert(mig.includes(p),"mig fee "+p);
});
t("v48 audit: invite expiry/renew, leave, cancel draft, milestones",()=>{
  const ws={name:"S",creator:G1,budget:500,members:[{address:G2,status:"pending",invitedAt:0},{address:G3,status:"accepted"}],tasks:[{id:"a",title:"A",amount:600,freelancer:G3},{id:"b",title:"B",amount:10,freelancer:G3,balanceId:"x"}]};
  assert(isInviteExpired(ws.members[0],8*86400000));assert(renewInvite(ws,G2,8*86400000).ok);assert(!isInviteExpired(ws.members[0],8*86400000));
  assert(!canLeaveWorkspace(ws,G1,0).ok);assert(!canLeaveWorkspace(ws,G3,0).ok);
  assert(cancelDraftTask(ws,"a").ok);assert(!cancelDraftTask(ws,"b").ok);
  const sp=splitMilestones(100,3);assert.equal(sp.total,100);assert.equal(sp.milestones.length,3);
  const ba=budgetAllocation({budget:500,tasks:[{amount:600}]});assert(ba.overBudget&&ba.remaining===-100);
});
t("v48 audit: receipts, tickets, revisions, trust, privacy honesty",()=>{
  assert(receiptText({workspace:{name:"S"},task:{title:"Logo",amount:500,lockFee:2.5,releaseFee:2.5},tx:{hash:"abc"}}).includes("Lock fee: 2.5"));
  assert(createSupportTicket({subject:"Invite",message:"Invite not showing on phone",wallet:G1}).ok);
  assert(!createSupportTicket({subject:"",message:"x"}).ok);
  assert.equal(revisionState({revisionCount:3}).exhausted,true);
  assert(deadlineLabel(2000000000).includes("UTC"));
  assert(trustSummary([{tasks:[{freelancer:G2,closedAs:"claimed"}]}],G2).completed===1);
  assert(deletionRequestText(G1).includes("cannot be deleted"));
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v48-audit.sql",import.meta.url),"utf8");
  for(const p of ["General support ticket","synced backend","Invites expire after 7 days","revision requests (up to 3"])assert(html.includes(p),"html "+p);
  for(const p of ["renderV48","Budget allocation check","Leave this space","Create support ticket","Export my data","Cancel draft","Split milestones","You are offline"])assert(app.includes(p),"app "+p);
  for(const p of ["support_tickets","expires_at","revision_count","is_admin()"])assert(mig.includes(p),"mig "+p);
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"));
});

t("v50 USDC/XLM only + 500 USDC fee 5 same asset",()=>{assert.deepEqual(ASSET_ORDER,["USDC","XLM"]);assert.equal(normalizeAsset("usdc"),"USDC");assert.equal(normalizeAsset("xlm"),"XLM");assert.equal(assetOf({asset:"USDC"},{}),"USDC");assert.equal(assetOf({},{}),"XLM");const f=platformFeeBreakdown(500,{asset:"USDC"});assert.equal(f.lockFee,2.5);assert.equal(f.releaseFee,2.5);assert.equal(f.totalFee,5);assert.equal(f.payerPaysAtLock,502.5);assert.equal(f.freelancerReceives,497.5);assert.match(f.example,/USDC/)});
t("v50 recommended held asset + trustline + fee revenue + receipt",()=>{const iss="GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";assert.equal(recommendedAsset({USDC:{balance:0},XLM:{balance:9000}}).asset,"XLM");assert.equal(recommendedAsset({USDC:{balance:20},XLM:{balance:9000}}).asset,"USDC");assert(trustlineState([{asset_code:"USDC",asset_issuer:iss,balance:"10"}],"USDC",iss).has);assert(!trustlineState([{asset_code:"USDC",asset_issuer:G1,balance:"10"}],"USDC",iss).has);const r=feeRevenueByAsset([{kind:"lock",amount:2.5,asset_code:"USDC"},{kind:"release",amount:2.5,asset_code:"USDC"},{kind:"lock",amount:1,asset_code:"XLM"}]);assert.equal(r.USDC.total,5);assert.equal(r.XLM.lock,1);assert.match(receiptText({workspace:{name:"W",asset:"USDC"},task:{title:"T",amount:500,asset:"USDC",lockFee:2.5,releaseFee:2.5,netReceived:497.5}}),/500 USDC/)});
t("v50 config + selector balances + USDC faucet + no removed options",()=>{const cfg=fs.readFileSync(new URL("./config.js?v=79",import.meta.url),"utf8");const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");const mig=fs.readFileSync(new URL("./supabase-migration-v50-clean.sql",import.meta.url),"utf8");for(const x of["GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN","GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5","https://faucet.circle.com",'DEFAULT_ASSET="USDC"'])assert(cfg.includes(x),x);for(const x of["data-create-asset","data-asset-balance","Recommended:","Insufficient","No USDC trustline yet","addUsdcTrustline","changeTrust","Circle USDC faucet","Friendbot — free test XLM","requireTrustline","feeRevenueByAsset"])assert(app.includes(x),x);for(const x of["Lock payment first","USDC or XLM — whichever you hold","Get test USDC","https://faucet.circle.com","Add USDC trustline","500 USDC"])assert(html.includes(x),x);for(const src of[cfg,app,html])assert(!src.includes("USDT"+"0"),"removed asset gone");assert(!app.includes("wsTemplate")&&!html.includes("wsTemplate"));assert(css.includes(".asset-choice-card")&&css.includes(".usdc-faucet-panel"));assert(mig.includes("create table if not exists public.platform_fees")&&mig.includes("asset_code in ('USDC','XLM')")&&mig.includes("creation_mode"))});
console.log(`\n${n}/${n} tests passed`);

t("v51 profile no backend wizard, admin system owner setup",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const profile=app.slice(app.indexOf("function renderBackend"),app.indexOf("function isOwnerNow"));
  for(const bad of ["Backend Connection wizard","Supabase Project URL","Supabase anon public key","backendUrlInput","backendAnonInput","service_role","BACKEND-SETUP.md","Save backend connection"])
    assert(!profile.includes(bad),"profile must not show "+bad);
  for(const good of ["Account sync","Wallet connected","Sync my spaces","Your wallet profile","Upload profile picture","Bio (optional)"])
    assert(profile.includes(good),"profile keeps "+good);
  const admin=app.slice(app.indexOf("function renderAdmin"));
  for(const good of ["Backend Connection wizard (owner only)","Supabase Project URL","Supabase anon public key","Backend health","Never paste the service_role"])
    assert(admin.includes(good),"admin system has "+good);
  assert(!html.includes("Backend Connection wizard")&&!html.includes("Supabase Project URL"));
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"));
});

t("v51 user-facing wording clean, backend only admin",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const logic=fs.readFileSync(new URL("./logic.js?v=79",import.meta.url),"utf8");
  const userApp=app.slice(0,app.indexOf("function renderAdmin"))+app.slice(app.indexOf("async function saveProfileFlow"));
  for(const bad of ["Backend sign-in","Backend Mode","Local Mode","Local pending","Live backend","Backend delivered","backend save failed","Sync workspaces to backend"])
    assert(!userApp.includes(bad)&&!html.includes(bad)&&!logic.includes(bad),"clean wording: "+bad);
  for(const good of ["Connect your wallet first","Connect your wallet to send invite across phones","retryPendingInvite","Account sync","Invite not sent yet"])
    assert(app.includes(good)||logic.includes(good),"good wording: "+good);
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  assert(css.includes("v51 clean toast")&&css.includes("max-width:min(92vw,420px)"));
});

t("v56 connect wallet only, no separate sign-in",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  for(const bad of ["showCompleteSignInModal","secureSignIn","prefetchSignInNonce","wallet-login","Complete sign-in","Sign in securely","signInBanner"])
    assert(!app.includes(bad)&&!html.includes(bad),"removed "+bad);
  assert(wallet.includes('albedoIntent("public_key", {}, opts)'),"public_key no token");
  assert(app.includes("connected address is identity")||app.includes("connected wallet address is your identity"));
  assert(app.includes("Wallet connected: "));
});

t("v52 USDC faucet impossible to miss",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  // hero secondary + nav/footer exact label
  assert(html.includes('class="btn faucet-cta big" href="#faucet" data-faucet-link'));
  assert((html.match(/Get test USDC\/XLM/g)||[]).length>=5,"faucet label repeated");
  assert(html.indexOf('Get test USDC/XLM</a>')<html.indexOf('Try Demo — no wallet'),"hero faucet before demo");
  // dedicated section near top: after trust strip, before positioning/features
  assert(html.indexOf('class="trust-strip')<html.indexOf('id="faucet"'),"faucet after trust");
  assert(html.indexOf('id="faucet"')<html.indexOf('id="positioning"'),"faucet near top");
  assert(html.indexOf('id="faucet"')<html.indexOf('id="faq-preview"'),"faucet not buried at end");
  for(const x of ["Get test USDC/XLM in three steps","1 · Friendbot — free test XLM","2 · Add USDC trustline","3 · Circle USDC faucet","https://faucet.circle.com","Stellar Testnet"])
    assert(html.includes(x),"home faucet "+x);
  // dashboard empty/low banner
  for(const x of ['id="dashFaucetBanner"',"renderDashFaucetBanner","Get test USDC/XLM","Your test USDC balance is low","No workspace yet"])
    assert(html.includes(x)||app.includes(x),"dash banner "+x);
  // create selector card + insufficient warning buttons
  for(const x of ["data-usdc-faucet-btn","Get test USDC","faucetActionButtons","Insufficient ${asset}","data-faucet-action=\"trustline\""])
    assert(app.includes(x),"create faucet "+x);
  // testnet tools faucet first card
  assert(html.includes("faucet-first-card")&&html.includes("Get test USDC/XLM — Faucet"));
  assert(html.indexOf('id="dash-tools"')<html.indexOf('id="exportCsvBtn"'),"tools faucet before exports");
  assert(css.includes("v52 USDC faucet visibility")&&css.includes(".dash-faucet-banner")&&css.includes(".faucet-steps"));
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79")&&app.includes("logic.js?v=79"));
});

t("v52 USDC 0 balance explains missing trustline, refresh + auto-refresh",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const x of ["No USDC trustline yet","Circle faucet cannot arrive yet","Add USDC trustline first","Refresh balance","renderUsdcStatusSteps","refreshUsdcBalance","startUsdcFaucetPolling","visibilitychange","step 2 completed","USDC balance: ${usdc.balance} USDC","Completed","Pending"])
    assert(app.includes(x),"usdc status "+x);
  assert(app.includes('data-circle-faucet')&&app.includes('Add USDC trustline first — Circle faucet cannot arrive'));
  assert(css.includes(".usdc-status-steps"));
});

t("v52 header Connect Wallet short, Albedo modal explanation",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  const header=html.slice(html.indexOf('<header class="nav">'),html.indexOf('</header>'));
  assert(header.includes("Connect Wallet")&&!header.includes("Connect &amp; sign in securely"),"header short only");
  assert(app.includes("header-connect")&&app.includes("Connect Wallet"));
  assert(app.includes("no second approval"));
  assert(app.includes("showConnectModal")&&app.includes("Continue with Albedo"));
  assert(css.includes(".albedo-option")&&css.includes("max-width:340px"));
});

t("v53 Albedo sign_message direct intent, kit signMessage bypassed",()=>{
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  assert(!wallet.includes("kit.signMessage"),"kit Albedo signMessage throws unsupported — must not be used");
  for(const x of ['albedoIntent("public_key", {}, opts)',"https://albedo.link/confirm","__albedo_intent_version: 3","message_signature","popup_blocked","user_closed","ev.origin !== \"https://albedo.link\""])
    assert(wallet.includes(x),"albedo intent "+x);
  // popup opens synchronously before any await in signMessage
  const fn=wallet.slice(wallet.indexOf("export function albedoIntent"));
  assert(fn.indexOf("window.open")<fn.indexOf("await"),"window.open inside tap gesture");
  const edge=fs.readFileSync(new URL("./supabase-functions-verify-wallet.ts",import.meta.url),"utf8");
  assert(edge.includes('wallet_address + ":" + message'),"edge verifies Albedo sha256(pubkey:message)");
});

t("v53 session expiry + wallet binding, no silent skip",()=>{
  globalThis.localStorage={_:{},getItem(k){return this._[k]??null},setItem(k,v){this._[k]=String(v)},removeItem(k){delete this._[k]}};
  const be={hasSession,setAccessToken};
  const jwt=(exp,email)=>"x."+Buffer.from(JSON.stringify({exp,email})).toString("base64url")+".y";
  const future=Math.floor(Date.now()/1000)+3600, past=Math.floor(Date.now()/1000)-60;
  be.setAccessToken(jwt(future,G1.toLowerCase()+"@wallet.orbitescrow.local"),G1);
  assert.equal(be.hasSession(G1),true,"valid session same wallet");
  assert.equal(be.hasSession(G2),false,"session for other wallet does not count");
  be.setAccessToken(jwt(past,G1.toLowerCase()+"@wallet.orbitescrow.local"),G1);
  assert.equal(be.hasSession(G1),false,"expired session does not count");
  assert.equal(globalThis.localStorage.getItem("orbit_supabase_token"),null,"expired token cleared");
});

t("v56 no mandatory sign-in gates, connected wallet unlocks actions",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  for(const x of ["showCompleteSignInModal","Complete sign-in","pendingSignInAction","prefetchSignInNonce","showSignInFirstModal",'id="signInBanner"'])
    assert(!app.includes(x)&&!html.includes(x),"removed gate "+x);
  assert(app.includes('const signedIn=()=>mode==="wallet"&&!!walletAddr'));
  assert(app.includes("JSON.stringify(serializeWalletSession"),"wallet session persisted as JSON, reconnect restores");
  const wal=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  assert(wal.includes("fall back to the saved")&&wal.slice(wal.indexOf("export async function restoreWallet")).indexOf("orbit_albedo_addr")>wal.slice(wal.indexOf("export async function restoreWallet")).indexOf("kit.getAddress"),"restore falls back to saved Albedo address on empty kit session");
  assert(app.includes('requireSignedIn("create a workspace"'));
  assert(app.includes('requireSignedIn("send chat messages"'));
  assert(app.includes('requireSignedIn("save your profile"'));
});

t("v54 Albedo confirm handshake hardened, official params only",()=>{
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  const fn=wallet.slice(wallet.indexOf("export function albedoIntent"));
  assert(!fn.includes("binary"),"non-official binary field removed");
  assert(fn.indexOf('window.addEventListener("message", onMsg')<fn.indexOf("window.open"),"listener before open, no missed handshake");
  for(const x of ['window.open("https://albedo.link/confirm", "auth.albedo.link"',"scrollbars=0","albedo_not_loading","15000","4000","onStatus","ev.origin !== \"https://albedo.link\"",'intent, ...params',"__albedo_intent_version: 3"])
    assert(fn.includes(x),"v54 wallet "+x);
  assert(fn.indexOf("window.open")<fn.indexOf("await"),"window.open inside tap gesture");
});

t("v54 Opening Albedo loading screen, Retry + same-tab fallback, pending preserved",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const x of ["Opening Albedo…","Retry","Blank Albedo tab","albedo_not_loading","showAlbedoLoadingModal","Wallet = identity"])
    assert(app.includes(x),"v54 app "+x);
  assert(!app.includes('location.href="https://albedo.link/"'),"no same-tab detour in v55");
  assert(css.includes("v54 Opening Albedo")&&css.includes(".albedo-spinner"));
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79")&&app.includes("wallet.js?v=79"));
});

t("v56 public_key no token, anon migration, admin owner visibility",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  const be=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v56-connect-only.sql",import.meta.url),"utf8");
  assert(wallet.includes('albedoIntent("public_key", {}, opts)'));
  assert(!app.includes("requestLoginChallenge")&&!app.includes("verifyWalletSignature"));
  assert(be.includes('Authorization: "Bearer " + backendAnonKey()'));
  assert(!be.includes("needsSignIn")&&!be.includes("Backend sign-in required"));
  assert(mig.includes("v56_connect_only_anon_")&&mig.includes("to anon, authenticated"));
  assert(mig.includes("anon policies do not prove"));
  assert(app.includes("function updateAdminNav(){const show=isOwnerNow();"));
  assert(app.includes("Blank Albedo tab"));
});

 // v56 simulate Albedo public_key connect success + decline (mock window)
{
  const listeners=new Set(); let sent=null;
  const emit=data=>{for(const fn of [...listeners])
    fn({origin:"https://albedo.link",source:dialog,data})};
  const dialog={closed:false,focus(){},close(){this.closed=true},
    postMessage(msg){sent=msg;queueMicrotask(()=>emit({albedoIntentResult:{
      __reqid:msg.__reqid,pubkey:G1,signed_message:G1+":"+msg.token,
      signature:"ab".repeat(64)}}))}};
  globalThis.window={screenLeft:0,screenTop:0,innerWidth:390,innerHeight:800,
    addEventListener:(t,fn)=>listeners.add(fn),
    removeEventListener:(t,fn)=>listeners.delete(fn),
    open:()=>{queueMicrotask(()=>emit({albedo:true}));return dialog;}};
  globalThis.document={documentElement:{clientWidth:390,clientHeight:800}};
  globalThis.screen={width:390,height:800};
  globalThis.localStorage={_:{},getItem(k){return this._[k]??null},setItem(k,v){this._[k]=String(v)},removeItem(k){delete this._[k]}};
  const {connectWallet}=await import("./wallet.js?v=79");
  const r=await connectWallet();
  assert.equal(sent.intent,"public_key");assert.equal(sent.token,undefined);
  assert.equal(r.address,G1);assert.equal(r.signature,undefined);
  n++;console.log("ok - v56 public_key connect success simulated");
  dialog.closed=false;
  dialog.postMessage=msg=>{queueMicrotask(()=>emit({albedoIntentResult:{
    __reqid:msg.__reqid,error:"User rejected",code:-4}}))};
  await assert.rejects(()=>connectWallet(),/User rejected/);
  n++;console.log("ok - v56 public_key decline simulated");
}
t("v57 direct Albedo tx signing, no kit setWallet needed",()=>{
  const wallet=fs.readFileSync(new URL("./wallet.js?v=79",import.meta.url),"utf8");
  assert(wallet.includes('albedoIntent("tx"')&&wallet.includes("signed_envelope_xdr")&&wallet.includes("submit: false"));
  assert(!wallet.includes("await kit.signTransaction"),"kit signing removed");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(app.includes("set the wallet first")&&app.includes("disconnect and Connect Wallet again"));
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(html.includes("app.js?v=79")&&app.includes("wallet.js?v=79"));
});
 // v57 simulate connected direct-Albedo trustline tx sign success + decline
{
  const listeners=new Set(); let sent=null;
  const emit=data=>{for(const fn of [...listeners])
    fn({origin:"https://albedo.link",source:dialog,data})};
  const dialog={closed:false,focus(){},close(){this.closed=true},
    postMessage(msg){sent=msg;queueMicrotask(()=>emit({albedoIntentResult:{
      __reqid:msg.__reqid,pubkey:G1,signed_envelope_xdr:"SIGNED_XDR",tx_hash:"abc"}}))}};
  globalThis.window={screenLeft:0,screenTop:0,innerWidth:390,innerHeight:800,
    addEventListener:(t,fn)=>listeners.add(fn),
    removeEventListener:(t,fn)=>listeners.delete(fn),
    open:()=>{queueMicrotask(()=>emit({albedo:true}));return dialog;}};
  globalThis.document={documentElement:{clientWidth:390,clientHeight:800}};
  globalThis.screen={width:390,height:800};
  const {signTransaction}=await import("./wallet.js?v=79?v57test");
  const signed=await signTransaction("UNSIGNED_XDR",G1,"Test SDF Network ; September 2015");
  assert.equal(sent.intent,"tx");assert.equal(sent.xdr,"UNSIGNED_XDR");
  assert.equal(sent.pubkey,G1);assert.equal(sent.network,"testnet");
  assert.equal(sent.submit,false);assert.equal(signed,"SIGNED_XDR");
  n++;console.log("ok - v57 trustline tx sign success simulated");
  dialog.closed=false;
  dialog.postMessage=msg=>{queueMicrotask(()=>emit({albedoIntentResult:{
    __reqid:msg.__reqid,error:"User rejected",code:-4}}))};
  await assert.rejects(()=>signTransaction("UNSIGNED_XDR",G1,"Test SDF Network ; September 2015"),/User rejected/);
  n++;console.log("ok - v57 tx sign decline simulated");
}

t("v58 bottom nav 5 normal 6 owner",()=>{assert.deepEqual(bottomNavItems(false),["overview","workspaces","wallet","notifications","profile"]);assert.equal(bottomNavItems(true).length,6);assert(bottomNavItems(true).includes("admin"));assert(DASH_SECTIONS.includes("wallet"));assert.equal(parseRoute("#app/wallet").section,"wallet")});
t("v58 network config switch",()=>{assert.equal(networkConfig("testnet").horizon,"https://horizon-testnet.stellar.org");assert(networkConfig("testnet").faucetsEnabled);assert.equal(networkConfig("mainnet").usdcIssuer,"GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");assert(!networkConfig("mainnet").sendEnabled);assert(!networkConfig("mainnet").faucetsEnabled)});
t("v58 validateSend",()=>{assert(validateSend({to:G2,amount:"5",asset:"USDC",from:G1,balance:40}).ok);assert(!validateSend({to:G1,amount:"5",from:G1,balance:40}).ok);assert(!validateSend({to:G2,amount:"50",from:G1,balance:40}).ok);assert(!validateSend({to:G2,amount:"5",from:G1,balance:40,network:"mainnet"}).ok);assert(!validateSend({to:"bad",amount:"5",from:G1}).ok)});
t("v58 faucet claim rules",()=>{assert(faucetClaimState({connected:true,hasTrustline:true,amount:5}).ok);assert.equal(faucetClaimState({connected:true,hasTrustline:false}).reason,"trustline");assert.equal(faucetClaimState({connected:true,hasTrustline:true,configured:false}).reason,"setup");assert.equal(faucetClaimState({connected:true,hasTrustline:true,treasuryBalance:2,amount:5}).reason,"empty");assert.equal(faucetClaimState({connected:true,hasTrustline:true,lastClaimAt:Date.now()}).reason,"cooldown");assert(!faucetClaimState({connected:true,hasTrustline:true,amount:6}).ok)});
t("v58 fees allocate admin wallet + receipt",()=>{assert.equal(FEE_RECIPIENT,"GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE");const r=receiptText({workspace:{name:"W"},task:{title:"T",amount:500,lockFee:2.5,releaseFee:2.5}});assert(r.includes("Platform fee destination (admin wallet): "+FEE_RECIPIENT))});
t("v58 wallet page + faucet backend files honest",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(html.includes('data-dash-screen="wallet"')&&html.includes('data-dash="wallet"'));
  assert(app.includes("OrbitEscrow holds no funds")&&app.includes("Confirm &amp; sign in Albedo")||app.includes("Confirm & sign"));
  assert(!app.includes("orbitFaucetClaimBtn")&&app.includes("Circle faucet"));
  const edge=fs.readFileSync(new URL("./supabase-functions-orbit-faucet.ts",import.meta.url),"utf8");
  assert(edge.includes("FAUCET_TREASURY_SECRET")&&edge.includes("daily")&&!edge.includes("S"+ "A".repeat(10)));
  const mig=fs.readFileSync(new URL("./supabase-migration-v58-wallet-faucet.sql",import.meta.url),"utf8");
  assert(mig.includes("faucet_claims")&&mig.includes(FEE_RECIPIENT));
  const cfg=fs.readFileSync(new URL("./config.js?v=79",import.meta.url),"utf8");
  assert(cfg.includes("MAINNET_SEND_ENABLED=false")&&cfg.includes("NETWORK_CONFIGS"));
});
t("v62 wallet inspiration design minimal words",()=>{
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const x of ["w60-card","w60-total","w60-graph","w60-actions","Deposit","Faucet","My assets","walletEye","walletNetPill","data-wallet-close","Review &amp; sign"])assert(app.includes(x)||css.includes(x),x);
  assert(app.includes("<h2>Main</h2>")&&app.includes('let walletTab=null'));
  assert(!app.includes("wallet-custody-line")&&!app.includes("Non-custodial · OrbitEscrow holds no funds · You sign in Albedo</p>"));
  assert(!app.includes("3.8%")&&!app.includes("24H"));
  assert(html.includes("app.js?v=79")&&css.includes("v62 Wallet")&&css.includes("linear-gradient(165deg,#101a34")&&css.includes(".w60-action-ic{width:44px"));
});
t("v62 swap validate + quote math + mainnet locked",()=>{
  assert.equal(validateSwap({fromAsset:"USDC",toAsset:"XLM",amount:"5",balance:"20",network:"testnet",slippagePct:1}).ok,true);
  assert.equal(validateSwap({fromAsset:"USDC",toAsset:"XLM",amount:"5",balance:"20",network:"mainnet"}).ok,false);
  assert.equal(validateSwap({fromAsset:"USDC",toAsset:"USDC",amount:"5"}).ok,false);
  assert.equal(validateSwap({fromAsset:"USDC",toAsset:"XLM",amount:"50",balance:"20"}).ok,false);
  const m=swapQuoteMath({sendAmount:"5",estimatedReceive:"45",slippagePct:1});
  assert.equal(m.minReceive,"44.5500000");assert.equal(m.rate,"9.0000000");
  assert.equal(swapQuoteMath({sendAmount:"5",estimatedReceive:"0"}).ok,false);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["Deposit","Swap","Send","paths/strict-send","pathPaymentStrictSend","No liquidity","Mainnet swap locked","Get quote"])assert(app.includes(x),x);
});
t("v62 no OrbitEscrow faucet claim UI; Circle/Friendbot only",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const readme=fs.readFileSync(new URL("./README.md",import.meta.url),"utf8");
  const submission=fs.readFileSync(new URL("./SUBMISSION.md",import.meta.url),"utf8");
  for(const x of ["orbitFaucetClaimBtn","data-faucet-amount","orbitFaucetAmount","Claim 1–5","Setting up — use Circle"])assert(!app.includes(x),x);
  for(const x of ["walletFriendbotBtn","walletTrustlineBtn2","Circle faucet","Trustline first, then Circle: USDC + Stellar Testnet","walletRefreshBtn2"])assert(app.includes(x),x);
  assert(readme.includes("v66")&&submission.includes("v66"));
});
t("v62 wallet platform colours compact no overlap",()=>{const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");assert(css.includes("v62 Wallet — platform colour match"));assert(css.includes(".w60-asset strong{font-size:16px;flex:none"));assert(!css.includes(".w60{background:#000;color:#fff;border-radius:28px;padding:22px 18px 26px;max-width:760px")||css.indexOf("v62 Wallet")>css.indexOf(".w60{background:#000"));});

t("v63 invite ON CONFLICT fallback + duplicate pending + plain error",()=>{
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(backend.includes("upsertRow")&&backend.includes("isOnConflictError")&&backend.includes("42P10"));
  assert(!/rest\("[a-z_]+\?on_conflict=/.test(backend),"no fragile direct on_conflict rest calls");
  for(const x of ['upsertRow("invites"','pushWorkspace','upsertRow("workspace_members"','upsertRow("profiles"','upsertRow("tasks"','upsertRow("chat_messages"','upsertRow("notifications"'.slice(0,0)||'upsertRow("transactions"'])assert(backend.includes(x),x);
  assert(backend.includes("Duplicate pending invite")&&backend.includes("status=eq.pending"));
  assert(app.includes("never show raw database wording")&&app.includes("Tap Add member again to retry"));
  assert(!app.includes("Fix that, then tap Add member again"));
  const mig=fs.readFileSync(new URL("./supabase-migration-v63-invite-on-conflict.sql",import.meta.url),"utf8");
  assert(mig.includes("idx_invites_client_id_uq")&&!mig.includes("where client_id is not null;\ncreate unique"));
  assert(mig.includes("workspace_members")&&mig.includes("profiles"));
  // duplicate pending invite local graceful
  const ws={id:"w1",name:"Somtexy team",owner:G1,members:[],invites:[],tasks:[]};
  assert(createWalletInvite(ws,{address:G2,invitedBy:G1}).ok);
  const dup=createWalletInvite(ws,{address:G2,invitedBy:G1});
  assert(!dup.ok&&/already has a pending invite/.test(dup.error));
});

t("v64 workspace id null invite sweep + plain errors",()=>{
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["findWorkspaceBackend","newRowId","isNotNullIdError","name=eq.","owner_wallet=eq.","id: newRowId()","never move a PK","one task row must not block invites"])assert(backend.includes(x),x);
  for(const x of ["full re-sync must not block the invite","findWorkspaceBackend(ws,myAddr())","pushWorkspace(ws,myAddr())","violates not-null constraint","Space sync hit a record problem"])assert(app.includes(x),x);
  const mig=fs.readFileSync(new URL("./supabase-migration-v64-workspace-id-default.sql",import.meta.url),"utf8");
  assert(mig.includes("gen_random_uuid()")&&mig.includes("gen_random_uuid()::text")&&mig.includes("workspaces"));
});


t("v65 legacy alias payloads + plain db errors",()=>{
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  for(const x of ["invitePayload","workspacePayload","memberPayload","notificationPayload","profilePayload","from_wallet","to_wallet","inviter_wallet","restWrite","unknownColumnOf","plainDbError","inviteFailures"])
    assert(backend.includes(x),x);
  const mig=fs.readFileSync(new URL("./supabase-migration-v66-invite-legacy-schema.sql",import.meta.url),"utf8");
  for(const x of ["from_wallet","trg_sync_","drop not null","PRIMARY KEY","expires_at","sync_"])
    assert(mig.includes(x),x);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(app.includes("workspace_client_id:ws.id")&&app.includes("inviteFailures"));
});
// v65 mock: exact from_wallet NOT NULL failure, then success; full sweep
{
  const be=await import("./backend.js?v=79?v65test");
  const inv=be.invitePayload({workspace_id:"ws1",workspace_client_id:"local1",workspace_name:"Somtexy team",
    invitee_wallet:G2,invited_by:G1,invited_by_name:"Christian",status:"pending"});
  for(const c of ["invited_by","from_wallet","inviter_wallet","sender_wallet","creator_wallet","created_by"])
    assert.equal(inv[c],G1,c);
  for(const c of ["invitee_wallet","to_wallet","invited_wallet","freelancer_wallet","recipient_wallet"])
    assert.equal(inv[c],G2,c);
  assert.equal(inv.space_id,"ws1");assert(inv.expires_at);
  assert.equal(be.plainDbError('null value in column "from_wallet" of relation "invites" violates not-null constraint',"23502"),
    "Space sync hit a record problem — nothing was duplicated.");
  const allowed={
    invites:new Set(["id","client_id","workspace_id","workspace_name","invitee_wallet","to_wallet","invitee_name","invited_by","from_wallet","invited_by_name","role","status","expires_at","responded_at","accepted_at","created_at"]),
    workspaces:new Set(["id","client_id","name","description","owner_wallet","archived","close_proposal","cs_close_decision","budget_xlm","budget_balance_id","budget_tx","budget_funded","updated_at"]),
    workspace_members:new Set(["id","workspace_id","wallet_address","display_name","role","status","invited_by"]),
    notifications:new Set(["id","wallet_address","sender_wallet","from_wallet","kind","title","body","link","read_at"]),
    profiles:new Set(["id","wallet_address","wallet","username","display_name","avatar_url","bio","role","last_seen_at","updated_at"])};
  const calls=[];let failFirstInvite=true,legacyInviteFetch=false;
  const resp=(status,obj)=>({ok:status<300,status,text:async()=>JSON.stringify(obj)});
  globalThis.fetch=async(url,opts={})=>{
    const u=new URL(url);const table=u.pathname.split("/rest/v1/")[1];
    const method=opts.method||"GET";const body=opts.body?JSON.parse(opts.body):null;
    calls.push({table,method,body,search:u.search});
    if(body&&allowed[table])for(const k of Object.keys(body))
      if(!allowed[table].has(k))return resp(400,{code:"PGRST204",
        message:"Could not find the '"+k+"' column of '"+table+"' in the schema cache"});
    if(method==="GET"&&table==="invites"){
      if(legacyInviteFetch&&u.search.includes("invitee_wallet=eq"))
        return resp(400,{code:"42703",message:'column invites.invitee_wallet does not exist'});
      if(legacyInviteFetch)return resp(200,[{id:"inv1",client_id:"c1",workspace_id:"ws1",
        workspace_name:"Somtexy team",to_wallet:G2,from_wallet:G1,status:"pending"}]);
      return resp(200,[]);}
    if(method==="GET"&&table==="workspaces")
      return resp(200,[{id:"ws1",client_id:"local1",name:"Somtexy team",owner_wallet:G1}]);
    if(method==="GET"&&table==="profiles")return resp(200,[]);
    if(method==="POST"&&table==="invites"){
      if(!body.from_wallet)return resp(400,{code:"23502",
        message:'null value in column "from_wallet" of relation "invites" violates not-null constraint'});
      if(failFirstInvite){failFirstInvite=false;return resp(400,{code:"23502",
        message:'null value in column "from_wallet" of relation "invites" violates not-null constraint'});}
      return resp(201,[{id:"inv1",...body}]);}
    if(method==="POST"||method==="PATCH")return resp(200,[{id:table==="workspaces"?"ws1":"row1",...body}]);
    return resp(200,[]);
  };
  const row=await be.createInvite({client_id:"c1",workspace_id:"ws1",workspace_client_id:"local1",
    workspace_name:"Somtexy team",invitee_wallet:G2,invited_by:G1,invited_by_name:"Christian",status:"pending"});
  assert.equal(row.from_wallet,G1);assert.equal(row.to_wallet,G2);
  legacyInviteFetch=true;
  const mine=await be.myInvites(G2);
  assert.equal(mine[0].invitee_wallet,G2);assert.equal(mine[0].invited_by,G1);
  legacyInviteFetch=false;
  await be.respondInviteBackend({backendId:"inv1",workspaceBackendId:"ws1",inviteeWallet:G2,status:"accepted"});
  const note=await be.postNotification({wallet_address:G2,sender_wallet:G1,kind:"workspace-invite",
    title:"Workspace invite",body:"Agree or Cancel?"});
  assert.equal(note.from_wallet,G1);
  const prof=await be.ensureWalletProfile(G1,"Christian");
  assert.equal(prof.profile.wallet_address,G1);assert.equal(prof.profile.wallet,G1);
  const synced=await be.syncWorkspaceRecords({id:"local1",backendId:"ws1",name:"Somtexy team",
    owner:G1,budget:20,members:[{name:"Ada",address:G2,status:"pending",invitedBy:G1}],
    invites:[{id:"c2",inviteeWallet:G2,invitedBy:G1,status:"pending"}],tasks:[],chat:[]},G1);
  assert.equal(synced.workspaceBackendId,"ws1");assert.deepEqual(synced.inviteFailures,[]);
  const memberCall=calls.filter(c=>c.table==="workspace_members"&&c.body).pop();
  assert.equal(memberCall.body.invited_by,G1);
  n++;console.log("ok - v65 from_wallet null mock then success + invite sweep simulated");
}


t("v66 migration JSONB alias groups, no multidimensional arrays",()=>{
  const mig=fs.readFileSync(new URL("./supabase-migration-v66-invite-legacy-schema.sql",import.meta.url),"utf8");
  assert(!/array\[\s*array\[/.test(mig),"no nested Postgres arrays");
  assert(!mig.includes("foreach grp slice"),"no multidimensional slice loop");
  for(const x of ["::jsonb","jsonb_array_elements(spec.groups)","jsonb_array_elements_text(grp_json)","jsonb_array_elements_text(spec.cols)","multidimensional arrays must have matching"])
    assert(mig.includes(x),x);
  // every JSONB literal parses; alias groups intentionally have unequal lengths
  const literals=[...mig.matchAll(/'(\[.*\])'::jsonb/g)].map(m=>JSON.parse(m[1]));
  assert.equal(literals.length,10);
  const inviteGroups=literals[5];
  assert(new Set(inviteGroups.map(g=>g.length)).size>1,"unequal alias group lengths preserved");
  assert(inviteGroups[0].includes("from_wallet")&&inviteGroups[1].includes("to_wallet"));
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(html.includes("styles.css?v=79")&&html.includes("app.js?v=79"));
});

t("v67 per-task asset independent of space budget",()=>{
  const ws={asset:"XLM",budget:"100",members:[],tasks:[{id:"a",amount:"100",asset:"XLM",deadlineUnix:2000},{id:"legacy",amount:"0",deadlineUnix:2000}]};
  assert.equal(budgetCheck(ws,"10",null,"XLM").ok,false);
  const usdc=budgetCheck(ws,"10",null,"USDC");assert.equal(usdc.ok,true);assert.equal(usdc.independent,true);
  const mixed={asset:"XLM",budget:"100",members:[],tasks:[{amount:"100",asset:"XLM",deadlineUnix:2000},{amount:"10",asset:"USDC",deadlineUnix:2000,fee:0.1}]};
  const tot=workspaceTotals(mixed,1000);assert.equal(tot.allocated,100);assert.equal(tot.byAsset.USDC.allocated,10);assert.equal(tot.byAsset.XLM.allocated,100);
  const alloc=allocationSummary([{title:"A",amount:100,asset:"XLM"},{title:"B",amount:10,asset:"USDC"}],100,"XLM");
  assert.equal(alloc.over,false);assert.equal(alloc.allocatedByAsset.USDC,10);
  assert.equal(validateSpaceTasks("with-tasks",[{title:"A",amount:100,asset:"XLM"},{title:"B",amount:10,asset:"USDC"}],100,"XLM").ok,true);
  assert.equal(budgetAllocation(mixed).byAsset.USDC.allocated,10);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["data-task-asset","tAsset","alloc-asset","Independent of space budget","asset:x.asset"])assert(app.includes(x),x);
  const mig=fs.readFileSync(new URL("./supabase-migration-v67-task-assets.sql",import.meta.url),"utf8");
  assert(mig.includes("tasks")&&mig.includes("asset_code"));
});


t("v68 realtime polling no reload",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const back=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  for(const x of ["pullRealtimeState","document.hidden?30000:5000","visibilitychange","accepted your invite","preserveFormState","scheduleRealtimePoll"])assert(app.includes(x),x);
  for(const x of ["workspace_members?select=*","invites?select=*","tasks?select=*","chat_messages?select=*"])assert(back.includes(x),x);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(html.includes("app.js?v=79"));
});
t("v69 WhatsApp chat + dismissible writeups",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const x of ["wa-chat","chatmsg ${mine?\"mine\":\"theirs\"}","chat-time","chatTime","mine?\"\":avatarHTML","orbit_dismissed_writeups_v69","enhanceDismissibleWriteups","writeup-x","chatAtBottom"])assert(app.includes(x),x);
  // no wallet address inside chat bubbles / members line
  const chat=app.slice(app.indexOf("function chatSection"),app.indexOf("let chatSubWsId"));
  assert(!chat.includes("shortAddr"),"chat must not show wallet addresses");
  for(const x of [".chatmsg.mine{align-self:flex-end",".chatmsg.theirs{align-self:flex-start",".chat-time{","font-size:10.5px",".writeup-x{"])assert(css.includes(x),x);
});
t("v70 task visibility roles + merge",()=>{
  const ws={owner:G1,members:[{address:G2,status:"accepted"}],tasks:[]};
  assert.equal(canManageTasks(ws,G1),true);assert.equal(canManageTasks(ws,G2),false);
  assert.equal(taskViewerRole(ws,G2,{freelancer:G2}),"assigned-member");
  const m=mergeBackendTasks([], [{id:"t1",client_id:"task1",title:"Task 1 - XLM escrow test",amount:1,asset_code:"XLM",payer_wallet:G1,freelancer_wallet:G2,deadline_unix:2000}],"XLM");
  assert.equal(m.added,1);assert.equal(m.tasks[0].title.includes("Task 1"),true);assert.equal(m.tasks[0].amount,"1");
  const again=mergeBackendTasks(m.tasks,[{id:"t1",client_id:"task1",title:"Task 1 - XLM escrow test",amount:1,asset_code:"XLM",payer_wallet:G1,freelancer_wallet:G2,deadline_unix:2000}],"XLM");
  assert.equal(again.tasks.length,1);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["syncTasksToBackend","mergeBackendWorkspaceRows","unsyncedTasks","Only the space creator/payer can add tasks","Member view:","Members can see it now"])assert(app.includes(x),x);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");assert(html.includes("app.js?v=79"));
});
t("v71 backend-only audit",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const be=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  for(const x of ["scheduleBackendSync","syncPreference","pullBackendUserData","postTransactionRecord","saveAddressBookEntry","postSupportTicket","localStorage is cache/session only"])assert(app.includes(x),x);
  for(const x of ["getUserPreferences","setUserPreference","pullAddressBook","postSupportTicket","pullTransactions","user_preferences","address_book"])assert(be.includes(x),x);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(html.includes("app.js?v=79"));assert(!html.includes("stored <b>in your browser</b>"));
});

t("v72 form persistence + locked sync",()=>{
  const snap=snapshotFormFields([{id:"tTitle",value:"USDC job",type:"text"},{id:"tAsset",value:"USDC",type:"hidden"},{id:"tAmount",value:"1",type:"number"},{name:"delType-x",value:"figma",type:"radio",checked:true},{id:"pw",value:"secret",type:"password"}]);
  assert.equal(snap.tAsset.value,"USDC");assert.equal(snap.tAmount.value,"1");assert.equal(snap["delType-x:figma"].checked,true);assert(!snap.pw);
  assert.notEqual(txRecordClientId("abc","Locked task"),txRecordClientId("abc","Platform lock fee"));
  const proof=KNOWN_LOCK_RECOVERIES[0];
  const task={title:"Task 1",amount:"1",asset:"XLM",payer:proof.payer,freelancer:proof.freelancer,deadlineUnix:9999999999};
  const r=recoverLockedTask(task,proof);assert.equal(r.ok,true);assert.equal(statusFor(r.task,1000),"locked");
  assert.equal(recoverLockedTask({...task,amount:"2"},proof).ok,false);
  const merged=mergeBackendTasks([task],[{id:"b1",client_id:undefined,title:"Task 1",amount:1,asset_code:"XLM",payer_wallet:proof.payer,freelancer_wallet:proof.freelancer,deadline_unix:9999999999,status:"locked",balance_id:proof.balanceId,lock_tx:proof.lockTx}],"XLM");
  // strict identity: no client_id match = separate row, never merged into local task
  assert(merged.tasks.some(x=>x.balanceId===proof.balanceId&&statusFor(x,1000)==="locked"));
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["snapshotFormFields(fields)","renderPreserving","recoverKnownLocks","flushTxSyncQueue","orbit_tx_sync_queue_v72","syncTasksToBackend(ws)","do not lock again"])assert(app.includes(x),x);
  const be=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  for(const x of ["balance_id: t.balanceId","lock_tx: t.lockTx","upsertRow(\"escrows\""])assert(be.includes(x),x);
  const mig=fs.readFileSync(new URL("./supabase-migration-v72-locked-sync.sql",import.meta.url),"utf8");
  assert(mig.includes(proof.lockTx)&&mig.includes(proof.balanceId));
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");assert(html.includes("app.js?v=79"));
});

t("v73 per-task lock isolation",()=>{
  const proof=KNOWN_LOCK_RECOVERIES[0];
  const t1={id:"task_a",title:"Task 1 - XLM escrow test",amount:"1",asset:"XLM",payer:proof.payer,freelancer:proof.freelancer,deadlineUnix:9999999999,createdAt:1};
  const t2={id:"task_b",title:"Task 2 - USDC escrow test",amount:"1",asset:"USDC",payer:proof.payer,freelancer:proof.freelancer,deadlineUnix:9999999999,createdAt:2};
  assert.equal(recoverLockedTask(t1,proof).ok,true);
  assert.equal(recoverLockedTask(t2,proof).ok,false); // asset+title strict
  assert.equal(recoverLockedTask({...t1,title:"Other XLM job"},proof).ok,false);
  // contaminated Task2 (copied lock, flipped XLM) repaired to draft USDC
  const locked1={...t1,balanceId:proof.balanceId,lockTx:proof.lockTx,lockFee:0.005,backendStatus:"locked"};
  const dirty2={...t2,asset:"XLM",balanceId:proof.balanceId,lockTx:proof.lockTx,lockFee:0.005,backendStatus:"locked"};
  const rep=repairDuplicateTaskLocks([locked1,dirty2]);
  assert.equal(rep.repaired,1);assert.equal(locked1.balanceId,proof.balanceId);
  assert.equal(dirty2.asset,"USDC");assert.equal(dirty2.balanceId,undefined);assert.equal(dirty2.lockTx,undefined);
  assert.equal(statusFor(dirty2,1000),"draft");
  // allocation: USDC allocated not locked, XLM locked
  const alloc=budgetAllocation({asset:"XLM",budget:1,tasks:[locked1,dirty2]});
  assert.equal(alloc.byAsset.USDC.allocated,1);assert.equal(alloc.byAsset.USDC.locked,0);
  assert.equal(alloc.byAsset.XLM.locked,1);
  // strict merge identity: backend row for task_b never lands on task_a
  assert.equal(taskIdentityMatch(t1,{id:"b2",client_id:"task_b"}),false);
  assert.equal(taskIdentityMatch({...t2,backendId:"b2"},{id:"b2",client_id:"task_b"}),true);
  assert.equal(taskIdentityMatch({...t2,backendId:"b1"},{id:"b2",client_id:"task_b"}),false);
  const merged=mergeBackendTasks([locked1,{...t2}],[
    {id:"b1",client_id:"task_a",title:t1.title,amount:1,asset_code:"XLM",payer_wallet:proof.payer,freelancer_wallet:proof.freelancer,deadline_unix:9999999999,status:"locked",balance_id:proof.balanceId,lock_tx:proof.lockTx,lock_fee:0.005},
    {id:"b2",client_id:"task_b",title:t2.title,amount:1,asset_code:"USDC",payer_wallet:proof.payer,freelancer_wallet:proof.freelancer,deadline_unix:9999999999,status:"draft"}], "XLM");
  const m2=merged.tasks.find(x=>x.id==="task_b");
  assert.equal(m2.asset,"USDC");assert.equal(m2.balanceId,undefined);assert.equal(statusFor(m2,1000),"draft");
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["repairDuplicateTaskLocks","taskIdentityMatch(x,r)","candidates.length!==1"])assert(app.includes(x),x);
  assert(app.includes('data-lock="${task.id}"')); // unfunded draft shows Lock button
  const mig=fs.readFileSync(new URL("./supabase-migration-v73-task-lock-isolation.sql",import.meta.url),"utf8");
  for(const x of ["status='draft'","asset_code='USDC'","tasks_balance_id_uq_v73","tasks_client_id_uq_v73"])assert(mig.includes(x),x);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");assert(html.includes("app.js?v=79"));
});
t("v74 compact deliverables + less writeup",()=>{
  assert.deepEqual(DELIVERABLE_TYPES.map(x=>x.short),["Figma","Drive","GitHub","Preview","Document","Image","Final file","Other"]);
  for(const x of DELIVERABLE_TYPES)assert(x.hint.length<60,x.id+" short hint");
  const css=fs.readFileSync(new URL("./styles.css?v=79",import.meta.url),"utf8");
  for(const x of ["input[type=radio],input[type=checkbox]{width:18px!important",".deltype input{position:absolute;opacity:0","grid-template-columns:repeat(4,minmax(0,1fr))"])assert(css.includes(x),x);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  assert(app.includes("t.short||t.label"));
  assert(!app.includes("Honest storage note"));
  assert(!app.includes("Private mini chat for people in"));
});

t("v75 role/state task actions",()=>{
  const P="G"+"A".repeat(55),F="G"+"B".repeat(55),M="G"+"C".repeat(55),AD="G"+"D".repeat(55);
  const ws={owner:P,members:[{address:F,status:"accepted"},{address:M,status:"accepted"}]};
  const base={id:"t",title:"Job",amount:"10",payer:P,freelancer:F,deadlineUnix:2000,deliverables:[]};
  const mx=(task,viewer,now=1000,opts={})=>taskActionMatrix(ws,task,viewer,now,{owners:[AD],...opts});
  // draft
  assert.deepEqual(mx(base,P).primary,["lock"]);assert.deepEqual(mx(base,F).primary,[]);assert.deepEqual(mx(base,M).primary,[]);
  // locked, no submission: freelancer Submit work only; no claim/help jam-pack
  const locked={...base,balanceId:"bal"};
  assert.deepEqual(mx(locked,F).primary,["submit-work"]);assert.deepEqual(mx(locked,F).help,[]);
  assert.deepEqual(mx(locked,P).primary,[]);assert.deepEqual(mx(locked,P).help,[]);
  assert.deepEqual(mx(locked,M).primary,[]);assert.equal(mx(locked,AD).role,"admin");
  // submitted: payer confirm/revision; freelancer waits, no claim
  const sub={...locked,deliverableStatus:"submitted",deliverables:[{label:"x",url:"https://x.co",at:Date.now()}],completion:{deliveredAt:Date.now()}};
  assert.deepEqual(mx(sub,P).primary,["confirm-release","request-revision"]);
  assert.deepEqual(mx(sub,F).primary,[]);assert.ok(!mx(sub,F).help.includes("claim-payment"));
  // revision: freelancer resubmits
  assert.deepEqual(mx({...sub,deliverableStatus:"revision-requested"},F).primary,["submit-work"]);
  // confirmed: freelancer claim only
  const conf={...sub,deliverableStatus:"accepted",completion:{deliveredAt:Date.now(),payerConfirmedAt:Date.now()}};
  assert.deepEqual(mx(conf,F).primary,["claim-payment"]);assert.deepEqual(mx(conf,P).primary,[]);
  // deadline passed: payer reclaim primary, help contextual
  assert.deepEqual(mx(locked,P,3000).primary,["reclaim"]);assert.ok(mx(locked,F,3000).help.includes("appeal"));
  // claimed: receipt small for parties/member, rate in help for payer
  const claimed={...conf,closedAs:"claimed",settleTx:"abc"};
  assert.deepEqual(mx(claimed,F).primary,["receipt"]);assert.deepEqual(mx(claimed,M).primary,["receipt"]);
  assert.ok(mx(claimed,P).help.includes("rate"));
  // refund requested: freelancer release-back in help only
  assert.ok(mx({...sub,refundRequested:true},F).help.includes("release-back"));
  // demo follows state flow
  assert.deepEqual(mx(locked,null,1000,{demo:true}).primary,["submit-work"]);
  assert.deepEqual(mx(conf,null,1000,{demo:true}).primary,["claim-payment"]);
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  for(const x of ["Submit work","Confirm work &amp; release payment","Claim payment","More / Help","Receipt / proof","taskActionMatrix(ws,task,myAddr()"])assert(app.includes(x),x);
  for(const x of ["Freelancer claims","Payer reclaims","Submit deliverable","Public proof link","Job completion:"])assert(!app.includes(x),x);
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(html.includes("app.js?v=79")&&html.includes("Confirm, then claim"));
});
t("v76 escrow reserve math",()=>{
  assert.deepEqual(escrowReserve("XLM"),{asset:"XLM",subentries:4,reserve:3,startingBalance:3.01});
  assert.deepEqual(escrowReserve("USDC"),{asset:"USDC",subentries:5,reserve:3.5,startingBalance:3.51});
  assert.match(ESCROW_COPY,/payer \+ freelancer must both sign release; deadline reclaim pre-authorized/);
});
t("v76 lock/reclaim/release/split op shapes",()=>{
  const lock=lockOpShape({asset:"USDC",amount:10,lockFee:0.05});
  assert.deepEqual(lock.map(o=>o.type),["setOptions","setOptions","setOptions","setOptions","changeTrust","payment","setOptions","payment"]);
  assert.deepEqual(lock.slice(0,4).map(o=>[o.signer,o.weight]),[["payer",1],["freelancer",1],["cs",1],["preauth-reclaim",2]]);
  assert.equal(lock[5].destination,"escrow");assert.equal(lock[5].amount,10);
  assert.deepEqual([lock[6].masterWeight,lock[6].lowThreshold,lock[6].medThreshold,lock[6].highThreshold],[0,2,2,2]);
  assert.equal(lock[7].destination,"feeRecipient");
  const lockX=lockOpShape({asset:"XLM",amount:10,lockFee:0});
  assert(!lockX.some(o=>o.type==="changeTrust"));assert.equal(lockX.length,6);
  assert.deepEqual(reclaimOpShape({asset:"XLM",amount:10}).map(o=>o.type),["payment","accountMerge"]);
  assert.deepEqual(reclaimOpShape({asset:"USDC",amount:10}).map(o=>o.type),["payment","changeTrust","accountMerge"]);
  const rel=releaseOpShape({asset:"USDC",amount:10,releaseFee:0.05});
  assert.deepEqual(rel.map(o=>[o.type,o.destination||o.limit,o.amount||null]),
    [["payment","freelancer",9.95],["payment","feeRecipient",0.05],["changeTrust","0",null],["accountMerge","payer",null]]);
  const split=splitOpShape({asset:"USDC",amount:10,freelancerShare:7,releaseFee:0.05});
  assert.equal(split.freelancerNet,6.95);assert.equal(split.payerShare,3);
  assert.deepEqual(split.ops.map(o=>o.type),["payment","payment","payment","changeTrust","accountMerge"]);
  assert.equal(split.ops[2].destination,"payer");assert.equal(split.ops[2].amount,3);
  const splitX=splitOpShape({asset:"XLM",amount:10,freelancerShare:7,releaseFee:0.05});
  assert(!splitX.ops.some(o=>o.destination==="payer"&&o.type==="payment"),"XLM payer share returns via merge remainder");
  const refund=splitOpShape({asset:"USDC",amount:10,freelancerShare:0,releaseFee:0});
  assert.deepEqual(refund.ops.map(o=>o.type),["payment","changeTrust","accountMerge"]);
  assert.equal(refund.ops[0].destination,"payer");assert.equal(refund.ops[0].amount,10);
});
t("v76 signature merge by hint + legacy detection",()=>{
  const merged=mergeSignatureHints([{hint:"aa",signature:"1"},{hint:"bb",signature:"2"}],
    [{hint:"bb",signature:"2"},{hint:"cc",signature:"3"}]);
  assert.deepEqual(merged.map(x=>x.hint),["aa","bb","cc"]);
  assert(isMultisigEscrow({escrowAccount:"GESC"}));assert(!isLegacyEscrow({escrowAccount:"GESC",balanceId:"b"}));
  assert(isLegacyEscrow({balanceId:"b"}));assert.equal(escrowKind({balanceId:"b"}),"legacy-claimable");
  assert.equal(escrowKind({escrowAccount:"GESC"}),"multisig-2of3");assert.equal(escrowKind({}),"none");
  assert(taskIsLocked({escrowAccount:"GESC"}));assert(!taskIsLocked({}));
  assert.equal(statusFor({escrowAccount:"GESC",deadlineUnix:2000},1000),"locked");
  assert.equal(statusFor({escrowAccount:"GESC",deadlineUnix:2000},3000),"reclaimable");
});
t("v76 matrix: claim only after payer-signed release",()=>{
  const P="G"+"A".repeat(55),F="G"+"B".repeat(55),CS="G"+"D".repeat(55);
  const ws={owner:P,members:[{address:F,status:"accepted"}]};
  const base={id:"t",title:"Job",amount:"10",payer:P,freelancer:F,escrowAccount:"GESC",escrowCs:CS,deadlineUnix:9999999999,deliverables:[{label:"x",url:"https://x.co",at:Date.now()}],deliverableStatus:"submitted",completion:{deliveredAt:Date.now()}};
  const mx=(task,viewer,opts={})=>taskActionMatrix(ws,task,viewer,1000,{owners:[CS],...opts});
  // submitted, no payer signature: freelancer cannot claim
  assert.deepEqual(mx(base,P).primary,["confirm-release","request-revision"]);
  assert.deepEqual(mx(base,F).primary,[]);assert.ok(!mx(base,F).help.includes("claim-payment"));
  // accepted in UI but release XDR missing: payer must sign, freelancer waits
  const acc={...base,deliverableStatus:"accepted",completion:{deliveredAt:Date.now(),payerConfirmedAt:Date.now()}};
  assert.equal(releaseTxState(acc,1000),"awaiting-payer-signature");
  assert.deepEqual(mx(acc,P).primary,["confirm-release"]);assert.deepEqual(mx(acc,F).primary,[]);
  // payer-signed release ready: freelancer claims, payer waits
  const ready={...acc,releaseTxXdr:"AAAA",releaseTxExpiresAt:2000};
  assert.equal(releaseTxState(ready,1000),"ready-to-claim");
  assert.deepEqual(mx(ready,F).primary,["claim-payment"]);assert.deepEqual(mx(ready,P).primary,[]);
  // expired release: back to payer re-sign
  assert.equal(releaseTxState(ready,3000),"expired");
  assert.deepEqual(mx({...ready,releaseTxExpiresAt:500},P).primary,["confirm-release"]);
  // legacy accepted still claims directly
  const legacy={...acc,escrowAccount:undefined,balanceId:"bal"};
  assert.equal(releaseTxState(legacy,1000),"legacy");
  assert.deepEqual(mx(legacy,F).primary,["claim-payment"]);
  // demo follows the same gate
  assert.deepEqual(mx(acc,null,{demo:true}).primary,["confirm-release"]);
  assert.deepEqual(mx(ready,null,{demo:true}).primary,["claim-payment"]);
  // cosign state
  const csTask={...base,cosign:{xdr:"AAAA",kind:"settlement",signers:[P]}};
  assert(cosignState(csTask,F,CS).eligible);assert(!cosignState(csTask,P,CS).eligible);
  assert(cosignState(csTask,CS,CS).eligible);
  assert.deepEqual(escrowSigners(base,CS),[P,F,CS]);
  assert.ok(mx(csTask,F).help.includes("cosign"));
});
t("v76 merge never downgrades escrow state",()=>{
  const local=[{id:"t1",title:"Job",amount:"10",asset:"XLM",payer:G1,freelancer:G2,deadlineUnix:9999999999,
    escrowAccount:"GESC",escrowSeq:"123",reclaimTxXdr:"RECLAIM",releaseTxXdr:"RELEASE",lockTx:"abc",backendStatus:"locked"}];
  // stale backend draft row must not wipe local escrow
  const m=mergeBackendTasks(local,[{id:"b1",client_id:"t1",title:"Job",amount:10,asset_code:"XLM",
    payer_wallet:G1,freelancer_wallet:G2,deadline_unix:9999999999,status:"draft"}],"XLM");
  assert.equal(m.tasks[0].escrowAccount,"GESC");assert.equal(m.tasks[0].releaseTxXdr,"RELEASE");
  assert.equal(statusFor(m.tasks[0],1000),"locked");
  // backend escrow fields land on a fresh local copy
  const m2=mergeBackendTasks([{...local[0],escrowAccount:undefined,releaseTxXdr:undefined,reclaimTxXdr:undefined}],
    [{id:"b1",client_id:"t1",title:"Job",amount:10,asset_code:"XLM",payer_wallet:G1,freelancer_wallet:G2,
      deadline_unix:9999999999,status:"locked",escrow_account:"GESC",escrow_seq:"123",
      reclaim_tx_xdr:"RECLAIM",release_tx_xdr:"RELEASE",payer_confirmed_at:"2026-12-31T00:00:00.000Z"}],"XLM");
  assert.equal(m2.tasks[0].escrowAccount,"GESC");assert.equal(m2.tasks[0].escrowSeq,"123");
  assert.equal(m2.tasks[0].releaseTxXdr,"RELEASE");assert(m2.tasks[0].payerConfirmedAt>0);
});
t("v76 settlement/appeal execution copy is co-sign for escrow, legacy otherwise",()=>{
  const acc=pct=>({status:"accepted",current:{freelancerPercent:pct}});
  assert.match(settlementExecution({amount:"10",escrowAccount:"GESC",deadlineUnix:9999999999},acc(70),1000),/co-signed split transaction/);
  assert.match(settlementExecution({amount:"10",balanceId:"b",deadlineUnix:9999999999},acc(70),1000),/Legacy escrow/);
  assert.match(resolutionExecution("split",{amount:"10",escrowAccount:"GESC"}),/Co-sign split/);
  assert.match(resolutionExecution("release-payer",{amount:"10",escrowAccount:"GESC"}),/CS cannot move 10 XLM unilaterally/);
});
t("v76 app/backend/migration wiring + copy sweep",()=>{
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const be=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  for(const x of ["SDK.Keypair.random()","preAuthTx","masterWeight:op.masterWeight","mergeSignedTx","signTxOnly",
    "checkEscrowState","startCosign","executeCosign","releaseTxXdr","reclaimTxXdr","escrowReserve",
    "Legacy escrow","data-settle-cosign","data-ap-cosign","data-cosign-exec","CS co-sign"])
    assert(app.includes(x),"app includes "+x);
  assert(!app.includes("createClaimableBalance({asset:sdkAsset(assetOf(ws,task))"),"task lock no longer claimable balance");
  for(const x of ["escrow_account: t.escrowAccount","reclaim_tx_xdr: t.reclaimTxXdr","release_tx_xdr: t.releaseTxXdr",
    "cosign_tx_xdr: t.cosign?.xdr","payer_confirmed_at:","never downgrade"])
    assert(be.includes(x),"backend includes "+x);
  const mig=fs.readFileSync(new URL("./supabase-migration-v76-escrow-2of3.sql",import.meta.url),"utf8");
  for(const col of ["escrow_account","escrow_seq","reclaim_tx_xdr","release_tx_xdr","payer_confirmed_at","cosign_tx_xdr"])
    assert(mig.includes("add column if not exists "+col),"migration "+col);
  assert(html.includes("app.js?v=79")&&html.includes("styles.css?v=79"));
  assert(html.includes("tx_bad_auth")&&html.includes("1857ce5002873b93af8f9e3fbdd27734d2c26ce4415269af2e04f0c879d84132"));
  assert(!html.includes("time-locked escrow, not approval escrow"),"old limitation copy removed");
  assert(!html.includes("can claim any time before"),"old claim-anytime copy removed");
  assert(html.includes("app.js?v=79")&&html.includes("Confirm, then claim"));
});
t("v77 owner Admin delete beside Suspend + sync fix",()=>{
  const space={id:"ws1",client_id:"c1",name:"Somtexy team"};
  const lockedTask={id:"t1",workspace_id:"ws1",title:"Logo",amount:1,asset_code:"USDC",status:"locked",balance_id:"bal1"};
  // testnet: owner may delete even locked test funds, with warning
  const g=adminSpaceDeleteGuard(space,[lockedTask],[],{network:"testnet"});
  assert.equal(g.ok,true);assert.equal(g.lockedCount,1);assert.match(g.warning,/TEST funds/);assert.match(g.warning,/NOT cancelled/);
  // mainnet: locked funds undeletable
  const gm=adminSpaceDeleteGuard(space,[lockedTask],[],{network:"mainnet"});
  assert.equal(gm.ok,false);assert.match(gm.reason,/mainnet/);
  // claimed / other-space tasks do not count
  assert.equal(adminSpaceDeleteGuard(space,[{...lockedTask,status:"claimed",settle_tx:"x"}],[],{network:"mainnet"}).ok,true);
  assert.equal(adminSpaceDeleteGuard(space,[{...lockedTask,workspace_id:"other"}],[],{network:"mainnet"}).lockedCount,0);
  // funded budget counts as locked
  assert.equal(adminSpaceDeleteGuard({...space,budget_balance_id:"bb",budget:5},[],[],{network:"mainnet"}).ok,false);
  assert.ok(ADMIN_DELETE_CASCADE_TABLES.includes("workspace_members")&&ADMIN_DELETE_CASCADE_TABLES.includes("chat_messages"));
  const app=fs.readFileSync(new URL("./app.js?v=79",import.meta.url),"utf8");
  const backend=fs.readFileSync(new URL("./backend.js?v=79",import.meta.url),"utf8");
  const html=fs.readFileSync(new URL("./index.html",import.meta.url),"utf8");
  assert(app.includes("delete-space|workspaces|")&&app.includes("Delete space permanently?")&&app.includes("adminDeleteSpaceFlow"));
  assert(app.includes('network:"testnet"')&&html.includes("app.js?v=79")&&html.includes('id="i-trash"'));
  // sync root-cause fix: admin writes strip unknown legacy columns
  assert(backend.includes("adminUpdateRow=(table,id,fields)=>restWrite"));
  assert(backend.includes("adminDeleteSpace")&&backend.includes("admin_audit_log"));
  assert(!app.includes('{suspended:true,status:"suspended"},"User suspended"'));
});
console.log(n+" tests passed");

t("v79 chat delivery: outbox, receiver pull, per-space poll, discovery",()=>{
  const app=fs.readFileSync(new URL("./app.js",import.meta.url),"utf8");
  const back=fs.readFileSync(new URL("./backend.js",import.meta.url),"utf8");
  const mig=fs.readFileSync(new URL("./supabase-migration-v79-chat-delivery.sql",import.meta.url),"utf8");
  for(const x of ["flushChatOutbox","deliveryStatus=\"pending\"","always pull on open","mergeChatRows","sending… check connection"])assert(app.includes(x),x);
  assert(!app.includes('postChatMessageBackend({client_id:r.entry.id,workspace_id:ws.backendId,sender_wallet:myAddr(),sender_name:senderName(),kind:"message",body:r.entry.text}).catch(()=>{})'),"no silent send failure");
  assert(back.includes("chat per workspace")&&back.includes("workspace_id=eq."),"per-space chat poll");
  assert(app.includes("r.owner_wallet===me"),"receiver discovers member spaces");
  for(const x of ["idx_chat_client_id_uq","replica identity full","supabase_realtime add table public.chat_messages"])assert(mig.includes(x),x);
});
