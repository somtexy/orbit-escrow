// Pure helpers shared by browser app and Node tests. Workspace model v3:
// anyone creates a Workspace/Project, invites multiple freelancers, each
// task/freelancer gets its own escrow. No fixed employer/freelancer roles.
export function shortAddr(a){return a&&a.length>12?a.slice(0,6)+"…"+a.slice(-6):a||"—"}
// Header pill: GABC…WXYZ (first 4 + last 4), middle hidden.
export function headerAddr(a){return a&&a.length>10?a.slice(0,4)+"…"+a.slice(-4):a||"—"}
export const NETWORKS=[
 {id:"testnet",name:"Stellar Testnet",short:"Testnet",passphrase:"Test SDF Network ; September 2015",horizon:"https://horizon-testnet.stellar.org",explorer:"https://stellar.expert/explorer/testnet",usdcIssuer:"GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",faucetsEnabled:true,sendEnabled:true,active:true,comingSoon:false,note:"Active — free testnet XLM/USDC via faucets, no real money."},
 {id:"mainnet",name:"Stellar Mainnet",short:"Mainnet",passphrase:"Public Global Stellar Network ; September 2015",horizon:"https://horizon.stellar.org",explorer:"https://stellar.expert/explorer/public",usdcIssuer:"GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",faucetsEnabled:false,sendEnabled:false,active:false,comingSoon:true,note:"Architecture ready — mainnet send locked until testnet proof + owner approval. No faucets on mainnet."},
];
export function networkConfig(id){return NETWORKS.find(n=>n.id===String(id||"testnet").toLowerCase())||NETWORKS[0]}
export function explorerTxFor(hash,networkId){return networkConfig(networkId).explorer+"/tx/"+hash}
export function networkState(walletNetwork,mode){
  const wrong=!!(mode==="wallet"&&walletNetwork&&String(walletNetwork).toUpperCase()!=="TESTNET");
  return{active:NETWORKS[0],networks:NETWORKS,wrongNetwork:wrong,walletNetwork:walletNetwork||null,
    warning:wrong?`Your wallet is on ${walletNetwork}, but OrbitEscrow MVP runs on Stellar Testnet. Signing is blocked until you switch.`:"",
    instructions:wrong?"Open your wallet (Varial/Freighter, xBull or Albedo) → network/settings → switch to Testnet → come back and reconnect.":""};
}
// Pure header state: what the top-right button shows for each mode.
export function headerState(mode,address){
  if(mode==="wallet"&&address)return{connected:true,label:headerAddr(address),fullAddress:address,actionLabel:"Disconnect",demo:false};
  if(mode==="demo"&&address)return{connected:true,label:"Demo · "+headerAddr(address),fullAddress:address,actionLabel:"Exit Demo",demo:true};
  return{connected:false,label:"Connect Wallet",fullAddress:null,actionLabel:null,demo:false};
}
export function isStellarAddress(a){return typeof a==="string"&&/^G[A-Z2-7]{55}$/.test(a.trim())}
export function validateAmount(v,asset="XLM"){asset=normalizeAsset(asset,"XLM");const n=Number(v);if(!Number.isFinite(n)||n<=0)return{ok:false,error:"Enter an amount greater than 0 "+asset+"."};if(n>100000)return{ok:false,error:"Amount is too large for this testnet demo."};if(String(v).split(".")[1]?.length>7)return{ok:false,error:"Stellar supports up to 7 decimal places."};return{ok:true,value:String(n)}}
export function validateWorkspace({name}){
  if(!name||!String(name).trim())return{ok:false,error:"Give your workspace / project a name."};
  if(String(name).trim().length>80)return{ok:false,error:"Workspace name is too long (80 characters max)."};
  return{ok:true,name:String(name).trim()};
}
export function validateMember({name,address,members=[]}){
  if(!isStellarAddress(address||""))return{ok:false,error:"Member address must be a valid Stellar public key (starts with G, 56 characters)."};
  const dup=members.find(m=>m.address===address.trim());
  if(dup&&memberStatus(dup)==="accepted")return{ok:false,error:"That freelancer is already a member of this workspace."};
  if(dup&&memberStatus(dup)==="pending")return{ok:false,error:"That wallet already has a pending invite to this workspace — waiting for them to Agree or Cancel."};
  return{ok:true,name:(name||"").trim()||"Freelancer",address:address.trim()};
}
// payer = whoever locks this task's escrow (workspace creator, or any member
// funding a task). freelancer = who can claim before the deadline.
export function validateTask({amount,asset="XLM",freelancer,payer,deadlineUnix,nowUnix}){
  asset=normalizeAsset(asset,"XLM");const a=validateAmount(amount,asset);if(!a.ok)return a;
  if(!isStellarAddress(freelancer||""))return{ok:false,error:"Freelancer address must be a valid Stellar public key (starts with G, 56 characters)."};
  if(payer&&!isStellarAddress(payer))return{ok:false,error:"Payer address is not a valid Stellar public key."};
  if(payer&&freelancer.trim()===payer.trim())return{ok:false,error:"Payer and freelancer must be different accounts for this task."};
  if(!deadlineUnix||deadlineUnix<=nowUnix+30)return{ok:false,error:"Choose a deadline at least 1 minute in the future."};
  if(deadlineUnix>nowUnix+365*86400)return{ok:false,error:"Deadline cannot be more than 1 year away."};
  return{ok:true,amount:a.value,asset};
}
export const validateInvoice=validateTask; // back-compat alias
export function statusFor(task,nowUnix){
  if(!task)return"unknown";
  if(task.closedAs==="refunded")return"refunded";
  if(task.closedAs==="claimed")return"claimed";
  if(task.closedAs==="reclaimed")return"reclaimed";
  if(!task.balanceId&&!task.escrowAccount&&!task.lockTx&&!["locked","reclaimable"].includes(task.backendStatus))return"draft";
  return nowUnix<task.deadlineUnix?"locked":"reclaimable";
}
export function statusLabel(s){return{draft:"Agreed — not funded yet",locked:"Payment locked",reclaimable:"Deadline passed · payer can reclaim",claimed:"Claimed by freelancer",reclaimed:"Reclaimed by payer",refunded:"Released back to payer"}[s]||s}
export function validateBudget(value,{required=false,asset="XLM"}={}){asset=normalizeAsset(asset,"XLM");
  if(value===null||value===undefined||String(value).trim()==="")return required?{ok:false,error:"Choose a total budget for this workspace ("+asset+")."}:{ok:true,budget:null,asset};
  const n=Number(value);
  if(!Number.isFinite(n)||n<=0)return{ok:false,error:"Workspace budget must be a number greater than 0 "+asset+"."};
  if(n>100000000)return{ok:false,error:"Workspace budget is too large."};
  return{ok:true,budget:String(Math.round(n*1e7)/1e7),asset};
}
export function budgetCheck(ws,amount,excludeTaskId=null,asset=null){
  const budgetAsset=normalizeAsset(ws?.asset,"XLM");
  const taskAsset=normalizeAsset(asset||budgetAsset,"XLM");
  const allocated=Math.round((ws?.tasks||[]).filter(t=>t.id!==excludeTaskId&&assetOf(ws,t)===taskAsset).reduce((t,x)=>t+(Number(x.amount)||0),0)*1e7)/1e7;
  const amt=Number(amount)||0;
  if(taskAsset!==budgetAsset)return{ok:true,asset:taskAsset,budgetAsset,independent:true,budget:null,allocated,remaining:null,note:taskAsset+" task locks separately from your wallet; the "+budgetAsset+" space budget does not block it."};
  const chosen=Number(ws?.budget)||0;
  const budget=chosen>0?chosen:allocated;
  const remaining=Math.round((budget-allocated)*1e7)/1e7;
  if(chosen>0&&amt>remaining)return{ok:false,asset:taskAsset,budgetAsset,independent:false,budget,allocated,remaining,error:`This task (${amt} ${taskAsset}) exceeds the workspace ${budgetAsset} budget: ${budget} ${budgetAsset} chosen, ${allocated} ${budgetAsset} already allocated, ${remaining} ${budgetAsset} remaining. Increase the workspace budget, lower the task amount, or choose the other asset.`};
  return{ok:true,asset:taskAsset,budgetAsset,independent:false,budget,allocated,remaining:Math.round((remaining-amt)*1e7)/1e7};
}
export function workspaceTotals(ws,nowUnix){
  const tasks=ws?.tasks||[];const budgetAsset=normalizeAsset(ws?.asset,"XLM");const r2=n=>Math.round(n*1e7)/1e7;
  const byAsset={};for(const asset of ASSET_ORDER){const list=tasks.filter(t=>assetOf(ws,t)===asset);const sum=pred=>r2(list.filter(pred).reduce((t,x)=>t+(Number(x.amount)||0),0));byAsset[asset]={asset,tasks:list.length,allocated:sum(()=>true),locked:sum(x=>statusFor(x,nowUnix)==="locked"),reclaimable:sum(x=>statusFor(x,nowUnix)==="reclaimable"),claimed:sum(x=>statusFor(x,nowUnix)==="claimed"),reclaimed:sum(x=>statusFor(x,nowUnix)==="reclaimed"),refunded:sum(x=>statusFor(x,nowUnix)==="refunded"),agreed:sum(x=>statusFor(x,nowUnix)==="draft"),unfunded:sum(x=>statusFor(x,nowUnix)==="draft"),fees:r2(list.reduce((t,x)=>t+(Number(x.fee)||0),0))};}
  const chosen=Number(ws?.budget)||0;const allocated=byAsset[budgetAsset].allocated;const budget=chosen>0?r2(chosen):allocated;
  return{members:acceptedMembers(ws).length,tasks:tasks.length,budget,budgetAsset,budgetSet:chosen>0,allocated,remaining:r2(budget-allocated),locked:byAsset[budgetAsset].locked,reclaimable:byAsset[budgetAsset].reclaimable,claimed:byAsset[budgetAsset].claimed,reclaimed:byAsset[budgetAsset].reclaimed,refunded:byAsset[budgetAsset].refunded,agreed:byAsset[budgetAsset].agreed,unfunded:byAsset[budgetAsset].unfunded,fees:byAsset[budgetAsset].fees,byAsset};
}
export function countdown(deadlineUnix,nowUnix){
  let d=deadlineUnix-nowUnix;if(d<=0)return"deadline passed";
  const days=Math.floor(d/86400),h=Math.floor(d%86400/3600),m=Math.floor(d%3600/60),s=d%60;
  if(days)return`${days}d ${h}h left`;if(h)return`${h}h ${m}m left`;if(m)return`${m}m ${s}s left`;return`${s}s left`;
}
export function explorerTx(hash){return`https://stellar.expert/explorer/testnet/tx/${hash}`}

// ---- v4: fees, delete/archive, edits, member removal (honest custody model) ----
// Proposed platform fee. Payer pays amount + fee; freelancer receives the
// full agreed amount. Fee recipient is config, never a custodial pool:
// escrowed task funds are NEVER held by the platform.
export const PLATFORM_FEE_PERCENT=1;
export const LOCK_FEE_PERCENT=0.5;
export const RELEASE_FEE_PERCENT=0.5;
export const FEE_RECIPIENT="GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE"; // platform fee wallet (owner)
export const DEFAULT_FEE_SETTINGS={enabled:true,lockFeePercent:0.5,releaseFeePercent:0.5,feeWallet:FEE_RECIPIENT,minFee:0,maxFee:0};
export function normalizeFeeSettings(s={}){
  const pct=(v,d)=>{const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=20?n:d};
  const amt=v=>{const n=Number(v);return Number.isFinite(n)&&n>=0?n:0};
  return{enabled:s.enabled!==false,lockFeePercent:pct(s.lockFeePercent??s.lock_fee_percent,0.5),
    releaseFeePercent:pct(s.releaseFeePercent??s.release_fee_percent,0.5),
    feeWallet:isStellarAddress(s.feeWallet||s.fee_wallet||"")?(s.feeWallet||s.fee_wallet):FEE_RECIPIENT,
    minFee:amt(s.minFee??s.min_fee),maxFee:amt(s.maxFee??s.max_fee)};
}
export function platformFeeBreakdown(amount,settings={}){
  const a=Number(amount);if(!Number.isFinite(a)||a<=0)return{ok:false,error:"Enter an amount greater than 0 XLM."};
  const s=normalizeFeeSettings(settings);
  const calc=pct=>{if(!s.enabled||pct<=0)return 0;let f=r7(a*pct/100);if(s.minFee>0)f=Math.max(f,s.minFee);if(s.maxFee>0)f=Math.min(f,s.maxFee);return r7(Math.min(f,a))};
  const lockFee=calc(s.lockFeePercent),releaseFee=calc(s.releaseFeePercent);
  return{ok:true,amount:r7(a),enabled:s.enabled,lockFeePercent:s.lockFeePercent,releaseFeePercent:s.releaseFeePercent,
    totalPercent:r7(s.lockFeePercent+s.releaseFeePercent),lockFee,releaseFee,totalFee:r7(lockFee+releaseFee),
    payerPaysAtLock:r7(a+lockFee),escrowLocked:r7(a),freelancerReceives:r7(a-releaseFee),
    feeWallet:s.feeWallet,minFee:s.minFee,maxFee:s.maxFee,
    asset:settings.asset||"USDC",example:`${r7(a)} ${settings.asset||"USDC"}: lock fee ${lockFee} + release fee ${releaseFee}  = ${r7(lockFee+releaseFee)} ${settings.asset||"USDC"} total platform fee`};
}
const r7=n=>Math.round(n*1e7)/1e7;
export function feeBreakdown(amount,percent=PLATFORM_FEE_PERCENT){
  const a=Number(amount);if(!Number.isFinite(a)||a<=0)return{ok:false,error:"Enter an amount greater than 0 XLM."};
  const pct=Number(percent);if(!Number.isFinite(pct)||pct<0||pct>20)return{ok:false,error:"Fee percent must be between 0 and 20."};
  const fee=r7(a*pct/100);
  return{ok:true,amount:r7(a),feePercent:pct,fee,total:r7(a+fee),freelancerReceives:r7(a)};
}
export function lockedTasks(ws,nowUnix){return(ws?.tasks||[]).filter(x=>["locked","reclaimable"].includes(statusFor(x,nowUnix)))}
// A workspace can only be silently deleted when no escrow is locked on-chain.
// Locked 2-of-3 escrow accounts cannot be cancelled by one party alone:
// release needs any 2 of payer/freelancer/CS; deadline reclaim is
// pre-authorized at lock time. That is the non-custodial guarantee.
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
  if(task?.balanceId||task?.escrowAccount||task?.lockTx||task?.closedAs)return{ok:false,error:"This task is already locked on-chain — its amount cannot be edited. Create a new task/milestone for any change."};
  return{ok:true};
}
export function memberRemovalImpact(ws,address,nowUnix){
  const tasks=(ws?.tasks||[]).filter(x=>x.freelancer===address);
  return{tasks:tasks.length,locked:tasks.filter(x=>["locked","reclaimable"].includes(statusFor(x,nowUnix))).length,
    note:"Removing a member only removes them from this workspace view. Any locked 2-of-3 escrow for them stays in its escrow account until release, split or deadline reclaim — on-chain rules do not change."};
}
export function refundState(task,nowUnix){
  if(!task?.balanceId&&!task?.escrowAccount)return"not-locked";
  if(task.closedAs==="refunded")return"refunded";
  if(task.refundOwed)return"refund-payment-owed";
  if(task.closedAs)return"closed";
  if(nowUnix>=task.deadlineUnix)return"payer-can-reclaim";
  return task.refundRequested?"release-requested":task.escrowAccount?"two-of-three-release":"freelancer-release-only";
}

// ---- v5: Appeal to Customer Support (CS) ----
// If parties are not agreeing (close blocked, dispute, refund refused,
// claim dispute), either party appeals to CS. CS chats with BOTH parties
// in the workspace support thread and records a resolution.
// v76 HONESTY: CS is a real 2-of-3 co-signer on every new task escrow
// account, but CS alone still cannot move funds (threshold 2). A CS
// resolution executes when CS co-signs with the freelancer or the payer
// (stored partial-XDR co-sign flow), or the parties co-sign between
// themselves. Legacy claimable-balance tasks keep the old party-executed
// path and are labelled legacy.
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
  if(task?.escrowAccount)return{
    "release-freelancer":"Co-sign release: any 2 of payer, freelancer and CS sign the release transaction (CS co-sign step is labelled in the task). One signature alone cannot move the escrow.",
    "release-payer":"Co-sign refund: any 2 of payer, freelancer and CS sign the refund transaction returning "+amt+" to the payer, or the pre-authorized deadline reclaim runs after the deadline. CS cannot move "+amt+" unilaterally.",
    "split":"Co-sign split: any 2 of payer, freelancer and CS sign one split transaction from the escrow account — freelancer share, platform fee and payer share settle together, no claim-then-pay.",
    "extend":"A new task with the extended deadline is created to lock separately; the original escrow still follows its original deadline reclaim rule.",
    "close-workspace":"CS decision substitutes for close approvals, but locked escrows still block deletion until released, split, or reclaimed after deadline. Archive remains local-only.",
  }[action]||"Any 2 of payer, freelancer and CS co-sign to execute the recorded agreement.";
  return{
    "release-freelancer":"Legacy escrow: after payer confirms work, freelancer presses 'Claim payment' and signs — CS cannot claim for them.",
    "release-payer":"Legacy escrow: freelancer presses 'Release back to payer' (claim + payment back, two signed steps), or payer reclaims after the deadline. CS cannot move "+amt+" unilaterally.",
    "split":"Legacy escrow: parties execute the split by claim/release as agreed, and new milestone tasks are created for the split amounts to lock separately. CS records the split; parties sign.",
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
  lines.push("","Note: OrbitEscrow is non-custodial. New task escrows are 2-of-3 escrow accounts (payer + freelancer + CS, threshold 2): CS cannot move funds unilaterally, but CS co-signing with either party executes a resolution. Deadline reclaim is pre-authorized at lock time.");
  return lines.join("\n");
}
// Freighter CDN ESM wrappers (jsdelivr +esm / esm.sh) may expose the API
// as named exports OR under .default (CJS interop). Normalize both, and
// verify every function we call actually exists before using it.
export function normalizeFreighterApi(mod){
  const candidates=[mod,mod?.default,mod?.default?.default];
  for(const c of candidates){
    if(c&&typeof c.isConnected==="function"&&typeof c.requestAccess==="function"&&typeof c.signTransaction==="function")return c;
  }
  return null;
}
export function freighterUnavailableMessage(isMobile,env){
  if(env&&env.insideVarial&&!env.bridge)
    return "You're inside the Varial app — Varial mobile connects to dApps over WalletConnect. Tap Varial above to connect that way, or use Albedo / Demo Mode here.";
  return isMobile
    ?"Varial mobile connects over WalletConnect — open OrbitEscrow inside the Varial app and tap Connect, or use Albedo (web signer) / Demo Mode on this phone."
    :"Varial wallet not found. Install Varial on this computer, switch it to Testnet, then connect — or use Demo Mode.";
}
/* ---------- v17: Varial mobile in-app browser detection ----------
   Research (Dec 2026): Varial mobile's in-app browser injects a beacon-only
   window.stellar = {provider, platform, version} plus a FreighterMobile/
   User-Agent marker. It carries NO signing methods — mobile dApp connection
   is WalletConnect v2 (stellar:testnet, stellar_signXDR). The desktop
   extension answers @stellar/varial-sdk / @stellar/freighter-api over
   window.postMessage. A newer WebView bridge (window.stellar activated with
   documentToken/protocolVersion + ReactNativeWebView.postMessage) and SEP-60
   provider announcements are also recognised if present. */
export const VARIAL_DETECT_DELAYS=[0,500,1500,3000];
export function detectVarialEnvironment(g={},ua=""){
  const stellar=(g&&typeof g.stellar==="object"&&g.stellar)||null;
  const uaMarker=/FreighterMobile\/|VarialMobile\//i.test(ua||"");
  const provider=stellar&&typeof stellar.provider==="string"?stellar.provider:null;
  const platform=stellar&&typeof stellar.platform==="string"?stellar.platform:null;
  const version=stellar&&stellar.version!=null?String(stellar.version):null;
  const beacon=!!stellar&&(uaMarker||/freighter|varial/i.test(provider||"")||!!platform);
  const globals=["freighterApi","freighter","varial","varialWallet"].filter(k=>!!(g&&g[k]));
  const bridgeMethods=!!stellar&&["signTransaction","requestAccess","getAddress"].some(k=>typeof stellar[k]==="function");
  const bridge=bridgeMethods||!!(stellar&&(stellar.documentToken||stellar.protocolVersion))||globals.length>0;
  const insideVarial=uaMarker||beacon;
  const transport=bridge?"injected-provider":insideVarial?"beacon-walletconnect":"none";
  return{insideVarial,beacon,provider,platform,version,uaMarker,
    reactNativeWebView:!!(g&&g.ReactNativeWebView&&typeof g.ReactNativeWebView.postMessage==="function"),
    globals,bridge,transport,
    label:bridge?"Varial provider detected":insideVarial?"Inside Varial app":"Varial not detected"};
}
export function varialDiagnostics(env,apiConnected){
  if(!env)return["Wallet check: not run yet"];
  const lines=[];
  lines.push(env.insideVarial?"Inside Varial app (in-app browser)":"○ Not inside the Varial app");
  if(env.beacon)lines.push("Varial beacon found"+(env.platform?" · "+env.platform:"")+(env.version?" · v"+env.version:""));
  if(env.uaMarker)lines.push("Varial browser signature recognised");
  if(env.globals&&env.globals.length)lines.push("Wallet provider injected ("+env.globals.join(", ")+")");
  if(env.bridge)lines.push("Signing provider available in this page");
  else if(env.insideVarial)lines.push("→ Mobile connection uses WalletConnect (Varial mobile has no in-page signer)");
  if(apiConnected===true)lines.push("Varial extension answered — ready to connect");
  else if(apiConnected===false&&!env.insideVarial)lines.push("○ No Varial extension answered in this browser");
  return lines;
}
// Adapt an injected SEP-43-style provider (getAddress/signTransaction, maybe
// no isConnected/requestAccess) to the shape the app uses.
export function adaptWalletProvider(p){
  if(!p||typeof p.signTransaction!=="function")return null;
  if(typeof p.isConnected!=="function"&&typeof p.requestAccess!=="function"&&typeof p.getAddress!=="function")return null;
  return{
    isConnected:typeof p.isConnected==="function"?p.isConnected.bind(p):async()=>({isConnected:true}),
    requestAccess:typeof p.requestAccess==="function"?p.requestAccess.bind(p):async()=>{
      const r=await p.getAddress();const address=typeof r==="string"?r:(r&&(r.address||r.publicKey));
      return address?{address}:{error:{message:"Wallet did not return an account."}};},
    signTransaction:p.signTransaction.bind(p),
    getNetwork:typeof p.getNetwork==="function"?p.getNetwork.bind(p):undefined,
    signMessage:typeof p.signMessage==="function"?p.signMessage.bind(p):undefined,
  };
}
export function raceTimeout(promise,ms,fallback){
  return Promise.race([Promise.resolve(promise),
    new Promise(res=>setTimeout(()=>res(fallback),ms))]);
}

/* ---------- v7 wallet connect modal registry ---------- */
// Freighter was renamed Varial (Oct 2026); @stellar/freighter-api still works.
export const WALLETS=[
 {id:"freighter",name:"Varial (Freighter)",initials:"V",color:"#7c5cff",kind:"extension+mobile",signing:true,
  desc:"Stellar's official wallet — extension & mobile app",
  installUrl:"https://varialwallet.com",
  androidPackage:"org.stellar.freighterwallet",
  androidStore:"https://play.google.com/store/apps/details?id=org.stellar.freighterwallet",
  iosStore:"https://apps.apple.com/ng/app/varial-wallet/id6743947720"},
 {id:"xbull",name:"xBull",initials:"xB",color:"#ffb020",kind:"extension+web",signing:true,
  desc:"Stellar wallet extension & web wallet",
  installUrl:"https://xbull.app"},
 {id:"albedo",name:"Albedo",initials:"A",color:"#00d4a6",kind:"web",signing:true,
  desc:"Web signer — no install, works on phone & desktop",
  installUrl:"https://albedo.link"},
 {id:"lobstr",name:"LOBSTR",initials:"L",color:"#ff5c7a",kind:"mobile+extension",signing:true,
  desc:"Stellar mobile wallet & signer extension — WalletConnect on mobile",
  installUrl:"https://lobstr.co",
  androidPackage:"com.lobstr.client",
  androidStore:"https://play.google.com/store/apps/details?id=com.lobstr.client",
  iosStore:"https://apps.apple.com/us/app/lobstr-stellar-lumens-wallet/id1404357892"},
 {id:"hana",name:"Hana",initials:"H",color:"#4da3ff",kind:"extension+mobile",signing:true,
  desc:"Stellar wallet extension & mobile — WalletConnect on mobile",
  installUrl:"https://hana.network"},
 {id:"rabet",name:"Rabet",initials:"R",color:"#c4aaff",kind:"extension",signing:true,
  desc:"Stellar browser extension wallet",
  installUrl:"https://rabet.io"},
 {id:"demo",name:"Demo Mode",initials:"D",color:"#00d4a6",kind:"demo",signing:true,
  desc:"No wallet — free testnet XLM, sample workspace for judges"},
];
export function platformOf(ua=""){
  if(/Android/i.test(ua))return"android";
  if(/iPhone|iPad|iPod/i.test(ua))return"ios";
  return"desktop";
}
// Android intent: opens the app if installed, falls back to Play Store if not.
export function androidIntentUrl(pkg,fallback){
  return `intent://open#Intent;package=${pkg};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
// Decide what clicking a wallet does. detected: extension/provider present in page.
export function walletAction(wallet,detected,platform,env){
  if(!wallet)return{type:"none"};
  if(wallet.id==="demo")return{type:"demo",label:"Start Demo"};
  if(wallet.id==="albedo")return{type:"connect",label:"Connect"}; // web popup, no install
  if(env&&env.insideApp&&!env.bridge)
    return{type:"walletconnect",label:"Connect"}; // in-app browser detected; WalletConnect transport
  if(wallet.id==="freighter"&&env&&env.insideVarial&&!env.bridge)
    return{type:"walletconnect",label:"Connect"};
  if(detected)return{type:"connect",label:"Connect"};
  // v21: WalletConnect Project ID configured — on a phone, Varial/LOBSTR/Hana
  // connect for real over WalletConnect (deep link opens the app to approve),
  // instead of merely opening the app/store with no connection triggered.
  if(platform!=="desktop"&&["freighter","lobstr","hana"].includes(wallet.id))
    return{type:"walletconnect",label:"Connect"};
  if(platform==="android"&&wallet.androidPackage)
    return{type:"open-app-or-store",label:"Open / Get app",url:androidIntentUrl(wallet.androidPackage,wallet.androidStore),fallback:wallet.androidStore};
  if(platform==="ios"&&wallet.iosStore)
    return{type:"open-store",label:"Open / Get app",url:wallet.iosStore}; // App Store shows Open if installed
  if(platform!=="desktop")return{type:"install",label:"Get wallet",url:wallet.installUrl};
  return{type:"install",label:"Install",url:wallet.installUrl};
}
/* v17: detection for ALL wallets. Injected globals (extension):
   Varial window.freighterApi, xBull window.xBullSDK, Rabet window.rabet,
   Hana window.hanaWallet, LOBSTR signer extension (no reliable global —
   @lobstrco/signer-extension-api is a library, probed in app.js).
   In-app browsers: Varial beacon/UA; other wallets recognised by UA marker.
   Mobile apps without an in-page signer connect over WalletConnect v2. */
export const WALLET_GLOBALS={
  freighter:["freighterApi","freighter","varial","varialWallet"],
  xbull:["xBullSDK","xbull"],
  albedo:[],
  lobstr:["lobstr","lobstrSigner","lobstrWallet"],
  hana:["hanaWallet","hana"],
  rabet:["rabet"],
  demo:[],
};
export const WALLET_UA_MARKERS={
  freighter:/FreighterMobile\/|VarialMobile\//i,
  xbull:/xBull/i,
  lobstr:/LOBSTR/i,
  hana:/HanaWallet|Hana\//i,
  rabet:/Rabet/i,
};
export function detectWalletEnvironments(g={},ua=""){
  const varial=detectVarialEnvironment(g,ua);
  const out={};
  for(const id of["freighter","xbull","albedo","lobstr","hana","rabet","demo"]){
    const globals=(WALLET_GLOBALS[id]||[]).filter(k=>!!(g&&g[k]));
    const uaMarker=!!(WALLET_UA_MARKERS[id]&&WALLET_UA_MARKERS[id].test(ua||""));
    const insideApp=id==="freighter"?varial.insideVarial:uaMarker;
    const providerObj=globals.length?(g[globals[0]]):null;
    const bridge=id==="freighter"?varial.bridge
      :!!providerObj&&["signTransaction","signXDR","sign","connect","getPublicKey","getAddress","requestAccess"].some(k=>typeof providerObj[k]==="function");
    const detected=id==="albedo"||id==="demo"?true:globals.length>0||insideApp;
    out[id]={id,detected,globals,uaMarker,insideApp,bridge,
      via:globals.length?"injected":insideApp?"in-app-browser":(id==="albedo"?"web":id==="demo"?"demo":"none"),
      transport:bridge?"injected-provider":insideApp?"walletconnect":(id==="albedo"?"web-popup":id==="demo"?"demo":"none"),
      label:detected?(insideApp&&!globals.length?"Detected — in-app browser":"Detected"):"Not detected"};
  }
  out.freighter.varial=varial;
  return out;
}
export function walletDiagnostics(envs,apiConnected){
  const lines=[];
  const names={freighter:"Varial",xbull:"xBull",albedo:"Albedo",lobstr:"LOBSTR",hana:"Hana",rabet:"Rabet"};
  for(const id of["freighter","xbull","albedo","lobstr","hana","rabet"]){
    const e=envs&&envs[id];if(!e)continue;
    if(e.via==="injected")lines.push(""+names[id]+" detected in this browser"+(e.globals.length?" ("+e.globals.join(", ")+")":""));
    else if(e.via==="in-app-browser")lines.push("You're inside the "+names[id]+" app — connects over WalletConnect");
    else if(e.via==="web")lines.push("Albedo web signer — no install, works here");
    else lines.push("○ "+names[id]+" not detected here");
  }
  if(apiConnected===true)lines.push("Varial extension answered — ready to connect");
  return lines;
}
export function detectWallets(g={},ua=""){
  const envs=detectWalletEnvironments(g,ua);
  return{freighter:envs.freighter.detected,xbull:envs.xbull.detected,albedo:true,
    lobstr:envs.lobstr.detected,hana:envs.hana.detected,rabet:envs.rabet.detected,demo:true};
}
export function normalizeAlbedoApi(mod){
  const c=[mod,mod?.default,mod?.default?.default].find(x=>x&&typeof x.publicKey==="function"&&typeof x.tx==="function");
  return c||null;
}
export function signedXdrFrom(res){
  if(!res)return null;
  if(typeof res==="string")return res;
  // WalletConnect stellar_signXDR returns {signedXDR}; extension returns signedTxXdr.
  return res.signedXDR||res.signedTxXdr||res.signedXdr||res.signed_envelope_xdr||res.signedEnvelopeXdr||res.xdr||null;
}
// v21: wallet-specific WalletConnect deep links (pairing URI embedded).
// Varial/Freighter registers freighterwallet://wc?uri=…; LOBSTR registers
// lobstr://wallet-connect?uri=…; Hana/other WC wallets take the raw wc: URI.
export function walletConnectDeepLink(walletId,uri){
  if(!uri)return uri;
  if(walletId==="freighter")return "freighterwallet://wc?uri="+encodeURIComponent(uri);
  if(walletId==="lobstr")return "lobstr://wallet-connect?uri="+encodeURIComponent(uri);
  return uri;
}
/* ---------- v9 hash routing: full professional site pages + app ---------- */
export const PAGES=[
 {id:"home",hash:"#top",label:"Home",title:"OrbitEscrow — Project workspaces with on-chain escrow on Stellar"},
 {id:"features",hash:"#features",label:"Features",title:"Features — OrbitEscrow"},
 {id:"how-it-works",hash:"#how-it-works",label:"How It Works",title:"How It Works — OrbitEscrow"},
 {id:"pricing",hash:"#pricing",label:"Pricing & Fees",title:"Pricing & Fees — OrbitEscrow"},
 {id:"security",hash:"#security",label:"Security & Trust",title:"Security & Trust — OrbitEscrow"},
 {id:"use-cases",hash:"#use-cases",label:"Use Cases",title:"Use Cases — OrbitEscrow"},
 {id:"docs",hash:"#docs",label:"Docs / Guide",title:"Docs & Guide — OrbitEscrow"},
 {id:"faq",hash:"#faq",label:"FAQ",title:"FAQ — OrbitEscrow"},
 {id:"about",hash:"#about",label:"About",title:"About & Mission — OrbitEscrow"},
 {id:"roadmap",hash:"#roadmap",label:"Roadmap",title:"Roadmap — OrbitEscrow"},
 {id:"support",hash:"#support",label:"Support",title:"Support — OrbitEscrow"},
 {id:"terms",hash:"#terms",label:"Terms of Service",title:"Terms of Service — OrbitEscrow"},
 {id:"privacy",hash:"#privacy",label:"Privacy Policy",title:"Privacy Policy — OrbitEscrow"},
 {id:"app",hash:"#app",label:"Dashboard",title:"Dashboard — OrbitEscrow"}];
export const PAGE_IDS=PAGES.map(p=>p.id);
export function pageMeta(id){return PAGES.find(p=>p.id===id)||PAGES[0]}
export const DASH_SECTIONS=["overview","workspaces","wallet","create","workspace","members","tasks","deliverables","chat","appeals","transactions","notifications","tools","profile","admin"];
export function dashHash(section){return "#app/"+(DASH_SECTIONS.includes(section)?section:"overview")}
export function parseRoute(hash=""){
  const h=String(hash).replace(/^#/,"").replace(/^\//,"");
  if(h===""||h==="top")return{view:"landing",page:"home",anchor:"top"};
  if(h==="faucet"||h==="explore")return{view:"landing",page:"home",anchor:h};
  if(h==="how")return{view:"page",page:"how-it-works"};if(h==="proof"||h==="scenarios")return{view:"page",page:"security"};
  if(h==="app"||h==="app/")return{view:"app",page:"app",section:"overview",workspaceId:null};
  const dm=h.match(/^app\/([a-z-]+)$/);
  if(dm&&DASH_SECTIONS.includes(dm[1]))return{view:"app",page:"app",section:dm[1],workspaceId:null};
  const m=h.match(/^workspace\/([^/]+)(?:\/([a-z-]+))?$/);
  if(m){const tab=m[2]==="summary"?"workspace":m[2];return{view:"app",page:"app",section:DASH_SECTIONS.includes(tab)?tab:"workspace",workspaceId:decodeURIComponent(m[1])}}
  const pm=h.match(/^proof\/([^/]+)\/(.+)$/);
  if(pm)return{view:"proof",page:"proof",workspaceId:decodeURIComponent(pm[1]),taskId:decodeURIComponent(pm[2])};
  if(PAGE_IDS.includes(h)&&h!=="home"&&h!=="app")return{view:"page",page:h};
  return{view:"landing",page:"home",anchor:"top"};
}
export function routeHash(view,workspaceId){
  if(view==="app")return workspaceId?"#workspace/"+encodeURIComponent(workspaceId):"#app";
  if(view==="landing"||view==="home"||!view)return"#top";
  const meta=PAGES.find(p=>p.id===view);
  return meta?meta.hash:"#top";
}

/* ---------- v9 dashboard aggregates + search/filter ---------- */
export function dashboardTotals(workspaces=[],nowUnix){
  const r2=n=>Math.round(n*1e7)/1e7;
  const out={workspaces:workspaces.length,members:0,tasks:0,budget:0,locked:0,reclaimable:0,claimed:0,unfunded:0,fees:0,openAppeals:0};
  for(const ws of workspaces){const t=workspaceTotals(ws,nowUnix);
    out.members+=t.members;out.tasks+=t.tasks;out.budget+=t.budget;out.locked+=t.locked;
    out.reclaimable+=t.reclaimable;out.claimed+=t.claimed;out.unfunded+=t.unfunded;out.fees+=t.fees;
    out.openAppeals+=(ws.appeals||[]).filter(a=>a.status!=="resolved").length;}
  for(const k of["budget","locked","reclaimable","claimed","unfunded","fees"])out[k]=r2(out[k]);
  return out;
}
export function filterWorkspaces(workspaces=[],query="",status="all",nowUnix){
  const q=String(query).trim().toLowerCase();
  return workspaces.filter(ws=>{
    if(status==="archived"&&!ws.archived)return false;
    if(status==="active"&&ws.archived)return false;
    if(status==="appeals"&&!(ws.appeals||[]).some(a=>a.status!=="resolved"))return false;
    if(!q)return true;
    const hay=[ws.name,ws.description,...(ws.members||[]).map(m=>m.name+" "+m.address),
      ...(ws.tasks||[]).map(t=>t.title+" "+t.freelancerName+" "+statusFor(t,nowUnix))].join(" ").toLowerCase();
    return hay.includes(q);
  });
}
export function filterTasks(tasks=[],query="",status="all",nowUnix){
  const q=String(query).trim().toLowerCase();
  return tasks.filter(t=>{
    if(status!=="all"&&statusFor(t,nowUnix)!==status)return false;
    if(!q)return true;
    return (t.title+" "+t.freelancerName+" "+(t.description||"")+" "+(t.workspaceName||"")).toLowerCase().includes(q);
  });
}
/* v34: tasks are optional. A workspace is complete with zero tasks;
   adding tasks is a gentle recommendation for delegating the locked
   budget across jobs, never a requirement or blocking warning. */
export function taskRecommendation(ws){
  const tasks=ws?.tasks||[];
  const budget=Number(ws?.budget)||0;
  if(tasks.length)return{optional:true,hasTasks:true,blocking:false,
    message:"Tasks are optional. You can delegate different amounts from the locked budget to different tasks, or keep this space with fewer tasks."};
  return{optional:true,hasTasks:false,blocking:false,
    message:"No tasks yet — and that is completely fine. Tasks are optional, never compulsory. Recommended only if it helps: add tasks and delegate different amounts from your locked "+(budget?budget+" XLM ":"")+"budget to each job. You can also add members first, or continue without tasks."};
}
export function isSpaceCreator(ws,addr){return !!addr&&!!ws&&(ws.owner===addr||ws.creator===addr)}
export function canManageTasks(ws,addr){return isSpaceCreator(ws,addr)||!!ws?.demo}
export function taskViewerRole(ws,addr,task){if(isSpaceCreator(ws,addr))return"creator";if(task&&addr&&task.freelancer===addr)return"assigned-member";if(addr&&(ws?.members||[]).some(m=>m.address===addr&&(m.status==="accepted"||m.status==="active")))return"member";return"viewer"}
export function taskIdentityMatch(local,row){if(!local||!row)return false;const clientOk=!row.client_id||!local.id||String(local.id)===String(row.client_id);const backendOk=!row.id||!local.backendId||String(local.backendId)===String(row.id);const exact=(row.client_id&&local.id&&String(local.id)===String(row.client_id))||(row.id&&local.backendId&&String(local.backendId)===String(row.id));return !!(exact&&clientOk&&backendOk)}
export function repairDuplicateTaskLocks(tasks=[]){let repaired=0;const groups=new Map();for(const t of tasks||[]){const key=t.escrowAccount||t.balanceId||t.lockTx;if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}for(const group of groups.values()){if(group.length<2)continue;const score=t=>(/usdc/i.test(t.title||"")?-4:0)+(/xlm|task\s*1/i.test(t.title||"")?4:0)+(normalizeAsset(t.asset,"XLM")==="XLM"?2:-2);const owner=[...group].sort((a,b)=>score(b)-score(a)||(a.createdAt||0)-(b.createdAt||0))[0];for(const t of group){if(t===owner)continue;if(/usdc/i.test(t.title||""))t.asset="USDC";delete t.balanceId;delete t.escrowAccount;delete t.escrowSeq;delete t.reclaimTxXdr;delete t.releaseTxXdr;delete t.escrowCreateTx;delete t.cosign;delete t.lockTx;delete t.lockFee;delete t.releaseFee;delete t.totalFee;delete t.fee;delete t.feeRecipient;delete t.lockedAt;if(!t.closedAs)t.backendStatus="draft";repaired++}}return{tasks,repaired}}
export function mergeBackendTasks(localTasks=[],rows=[],wsAsset="XLM"){const out=[...(localTasks||[])];let added=0,updated=0;for(const r of rows||[]){const bal=r.balance_id||r.claimable_balance_id||r.escrow_balance_id||undefined;const t={id:r.client_id||r.id,backendId:r.id,title:r.title,asset:normalizeAsset(r.asset_code||r.asset||wsAsset,"XLM"),freelancerName:r.freelancer_name||"Freelancer",freelancer:r.freelancer_wallet,payer:r.payer_wallet,amount:String(r.amount??r.amount_xlm??0),deadlineUnix:Number(r.deadline_unix||0),description:r.description||"",terms:r.terms||"",deliverableStatus:r.deliverable_status||undefined,balanceId:bal,lockTx:r.lock_tx||r.locked_tx||undefined,settleTx:r.settle_tx||undefined,lockFee:r.lock_fee??undefined,releaseFee:r.release_fee??undefined,totalFee:r.total_fee??undefined,fee:r.lock_fee??undefined,feeRecipient:r.fee_recipient||r.fee_wallet||undefined,backendStatus:r.status||undefined,closedAs:["claimed","reclaimed","cancelled","refunded"].includes(r.status)?r.status:undefined,escrowAccount:r.escrow_account||undefined,escrowSeq:r.escrow_seq!=null?String(r.escrow_seq):undefined,escrowCreateTx:r.escrow_create_tx||undefined,escrowCs:r.escrow_cs||undefined,reclaimTxXdr:r.reclaim_tx_xdr||undefined,releaseTxXdr:r.release_tx_xdr||undefined,releaseTxExpiresAt:r.release_tx_expires_at?Math.floor(Date.parse(r.release_tx_expires_at)/1000):undefined,payerConfirmedAt:r.payer_confirmed_at?Date.parse(r.payer_confirmed_at):undefined,cosign:r.cosign_tx_xdr?{xdr:r.cosign_tx_xdr,kind:r.cosign_kind||"split",signers:Array.isArray(r.cosign_signers)?r.cosign_signers:[],...(r.cosign_meta&&typeof r.cosign_meta==="object"?r.cosign_meta:{}),status:"awaiting-cosign"}:undefined};const i=out.findIndex(x=>taskIdentityMatch(x,r));if(i<0){out.push(t);added++}else{const before=JSON.stringify(out[i]);const merged={...out[i],...Object.fromEntries(Object.entries(t).filter(([,v])=>v!==undefined&&v!==""&&v!==null))};if(r.status==="draft"&&!bal&&!t.lockTx&&!t.escrowAccount&&!out[i].escrowAccount&&!out[i].balanceId){delete merged.balanceId;delete merged.lockTx;delete merged.lockFee;delete merged.releaseFee;delete merged.totalFee;delete merged.fee;delete merged.feeRecipient;merged.backendStatus="draft"}else{for(const k of["balanceId","lockTx","escrowAccount","escrowSeq","escrowCreateTx","escrowCs","reclaimTxXdr","releaseTxXdr","releaseTxExpiresAt","payerConfirmedAt","cosign","closedAs","settleTx"])if(out[i][k]&&!merged[k])merged[k]=out[i][k]}out[i]=merged;if(JSON.stringify(out[i])!==before)updated++}}const rep=repairDuplicateTaskLocks(out);return{tasks:rep.tasks,added,updated,repaired:rep.repaired}}
export function tasksForViewer(ws,viewerAddress){
  const tasks=ws?.tasks||[];
  return{all:tasks,
    assignedToMe:viewerAddress?tasks.filter(t=>t.freelancer===viewerAddress):[],
    unassigned:tasks.filter(t=>!t.freelancer),
    workspaceName:ws?.name||"Workspace"};
}
/* Aggregate across spaces, always carrying the space name so a freelancer
   in 2-3 spaces knows which task belongs to which space. */
export function aggregateTasks(workspaces=[],viewerAddress=null){
  const out=[];
  for(const ws of workspaces||[])for(const t of ws.tasks||[])
    out.push({...t,workspaceId:ws.id,workspaceName:ws.name,assignedToMe:!!viewerAddress&&t.freelancer===viewerAddress});
  return out;
}
export function groupTasksByWorkspace(workspaces=[],viewerAddress=null){
  return (workspaces||[]).map(ws=>({workspaceId:ws.id,workspaceName:ws.name,
    tasks:aggregateTasks([ws],viewerAddress)}));
}

/* ---------- v11 logo, faucet, activity, status, export ---------- */
export const APP_VERSION="v1.0 · Testnet MVP";
export const CHANGELOG=[{version:"v1.0",label:"Testnet MVP",notes:"Workspaces, wallet modal, mutual close, 1% fee model, appeal to CS, activity feed, report export."}];
export function horizonStatusLabel(ok,ledger){return ok?`Stellar Testnet operational${ledger?" · ledger "+ledger:""}`:"Stellar Testnet unreachable — check connection"}
export function activityFeed(workspaces=[],txs=[],limit=20){
  const ev=[];
  for(const ws of workspaces){
    if(ws.createdAt)ev.push({at:ws.createdAt,icon:"folder",label:`Workspace created: ${ws.name}`,detail:ws.archived?"Archived":"Active"});
    for(const m of ws.members||[])if(m.addedAt)ev.push({at:m.addedAt,icon:"users",label:`${m.name} ${memberStatus(m)==="pending"?"invited to":memberStatus(m)==="declined"?"declined invite to":"joined"} ${ws.name}`,detail:"Wallet-address invite · "+memberStatus(m)});
    for(const e of ws.inviteEvents||[])ev.push({at:e.at,icon:"bell",label:e.title,detail:e.body});
    for(const t of ws.tasks||[]){
      if(t.createdAt)ev.push({at:t.createdAt,icon:"receipt",label:`Task agreed: ${t.title}`,detail:`${ws.name} · ${t.amount} XLM · ${t.freelancerName||"Freelancer"}`});
      if(t.lockTx)ev.push({at:t.lockedAt||t.createdAt||0,icon:"lock",label:`Escrow locked: ${t.title}`,detail:`${ws.name} · ${t.amount} XLM`,hash:t.lockTx});
      if(t.settleTx)ev.push({at:t.settledAt||t.createdAt||0,icon:t.closedAs==="claimed"?"banknote":"undo",label:`${t.closedAs==="claimed"?"Claimed":"Reclaimed"}: ${t.title}`,detail:`${ws.name} · ${t.amount} XLM`,hash:t.settleTx});
    }
    for(const t of ws.tasks||[])for(const d of t.deliverables||[])ev.push({at:d.at||0,icon:"package",label:`Deliverable submitted: ${t.title}`,detail:`${ws.name} · ${d.label} ${d.version||""}`.trim()});
    for(const t of ws.tasks||[]){if(t.revisionRequest?.at)ev.push({at:t.revisionRequest.at,icon:"edit",label:`Revision requested: ${t.title}`,detail:ws.name});
      if(t.completion?.payerConfirmedAt)ev.push({at:t.completion.payerConfirmedAt,icon:"check",label:`Deliverable accepted: ${t.title}`,detail:ws.name});}
    for(const t of ws.tasks||[])for(const h of t.settlement?.history||[])ev.push({at:h.at||0,icon:"agreement",label:`Settlement ${h.action}: ${t.title}`,detail:`${ws.name} · ${h.freelancerPercent}% freelancer / ${h.payerPercent}% payer`});
    for(const a of ws.appeals||[])if(a.createdAt)ev.push({at:a.createdAt,icon:"scale",label:`Appeal ${a.status}: ${ws.name}`,detail:a.category||"Support appeal"});
  }
  for(const t of txs)ev.push({at:t.at||0,icon:"↗",label:t.label,detail:t.amount?t.amount+" XLM":"Transaction",hash:t.hash});
  const seen=new Set();
  return ev.filter(e=>{const k=e.hash?e.hash+e.label:e.at+e.label;if(seen.has(k))return false;seen.add(k);return true})
    .sort((a,b)=>b.at-a.at).slice(0,limit);
}
const csvCell=v=>`"${String(v??"").replaceAll('"','""')}"`;
export function workspaceReportCSV(ws,nowUnix){
  const rows=[["workspace","task","freelancer","freelancer_address","payer","amount_xlm","fee_xlm","status","deadline_iso","balance_id","lock_tx","settle_tx"]];
  for(const t of ws?.tasks||[])rows.push([ws.name,t.title,t.freelancerName,t.freelancer,t.payer,t.amount,t.fee||"",statusFor(t,nowUnix),t.deadlineUnix?new Date(t.deadlineUnix*1000).toISOString():"",t.balanceId||"",t.lockTx||"",t.settleTx||""]);
  return rows.map(r=>r.map(csvCell).join(",")).join("\n");
}
export function workspaceReportJSON(ws,nowUnix){
  return JSON.stringify({app:"OrbitEscrow",version:APP_VERSION,exportedAt:new Date().toISOString(),network:"Stellar Testnet",
    workspace:{id:ws?.id,name:ws?.name,description:ws?.description||"",members:ws?.members||[],totals:ws?workspaceTotals(ws,nowUnix):null},
    tasks:(ws?.tasks||[]).map(t=>({...t,status:statusFor(t,nowUnix)})),
    appeals:ws?.appeals||[]},null,2);
}
export function reportFilename(ws,ext){return "orbitescrow-"+String(ws?.name||"workspace").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")+"-report."+ext}


/* ---------- v12: transaction states ---------- */
export const TX_STATES={awaiting:"Awaiting signature",pending:"Pending on Stellar",confirmed:"Confirmed",failed:"Failed",rejected:"Cancelled in wallet"};
export function txStateLabel(s){return TX_STATES[s]||s}
export function isUserRejection(e){
  const m=String(e?.message||e||"").toLowerCase();
  return /reject|denied|declin|cancel|user closed|4001|not approved|refused/.test(m);
}
export function txErrorState(e){return isUserRejection(e)?"rejected":"failed"}
export function txStateSteps(state){
  const order=["awaiting","pending","confirmed"];
  if(state==="failed"||state==="rejected")return[{key:"awaiting",label:TX_STATES.awaiting,status:"done"},{key:"pending",label:TX_STATES.pending,status:"done"},{key:state,label:TX_STATES[state],status:"error"}];
  const i=order.indexOf(state);
  return order.map((k,j)=>({key:k,label:TX_STATES[k],status:j<i?"done":j===i?(state==="confirmed"?"done":"active"):"todo"}));
}

/* ---------- v12: XLM/USD equivalents ---------- */
export const FALLBACK_XLM_USD=0.11; // labelled estimate only when live price APIs are unreachable
export function usdEquivalent(xlm,price){const n=Number(xlm),p=Number(price);return Number.isFinite(n)&&Number.isFinite(p)&&p>0?n*p:null}
export function formatUsd(v){
  if(v===null||v===undefined||!Number.isFinite(Number(v)))return"";
  const n=Number(v);
  if(n!==0&&Math.abs(n)<0.01)return"$"+n.toFixed(4);
  return"$"+n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
}
export function xlmUsdLabel(xlm,price,estimated=false){
  const u=usdEquivalent(xlm,price);if(u===null)return"";
  return"≈ "+formatUsd(u)+(estimated?" (est.)":"");
}

/* ---------- v12: guided onboarding (non-blocking) ---------- */
export const ONBOARDING_STEPS=[
  {key:"connect",label:"Connect a wallet or start Demo Mode",cta:"Connect / Demo"},
  {key:"workspace",label:"Create your first workspace",cta:"Create workspace"},
  {key:"invite",label:"Invite a freelancer",cta:"Invite freelancer"},
  {key:"lock",label:"Agree a task & lock its escrow",cta:"Lock escrow"},
  {key:"claim",label:"Claim payment after payer confirms",cta:"View tasks"}];
export function onboardingProgress({connected=false,workspaces=[]}={}){
  const ws=workspaces||[];
  const done={
    connect:!!connected,
    workspace:ws.length>0,
    invite:ws.some(w=>acceptedMembers(w).length>0||pendingInvites(w).length>0),
    lock:ws.some(w=>(w.tasks||[]).some(t=>t.balanceId)),
    claim:ws.some(w=>(w.tasks||[]).some(t=>t.closedAs==="claimed"||t.closedAs==="refunded"))};
  const steps=ONBOARDING_STEPS.map(s=>({...s,done:!!done[s.key]}));
  const completed=steps.filter(s=>s.done).length;
  return{steps,completed,total:steps.length,complete:completed===steps.length,next:steps.find(s=>!s.done)||null};
}
export function shouldShowOnboarding({dismissed=false,skipped=false,complete=false}={}){
  return !dismissed&&!skipped&&!complete;
}

/* ---------- v13: settlement negotiation (split before CS) ---------- */
// Parties first try to settle between themselves: propose a split %,
// counter-propose, accept/reject — full status history kept on the task.
// HONESTY: legacy claimable balances cannot be split directly on-chain;
// v76 2-of-3 escrow accounts split in one co-signed transaction.
// in this MVP. An accepted split is executed by the parties: freelancer
// claims the escrow, then pays the payer's share back (signed payment);
// 100% payer = release back; 0% payer = claim and keep. On a draft
// (unlocked) task, accepting simply reduces the agreed amount to the
// freelancer's share before anything is locked. Appeal to CS remains
// available at every step — settlement is a reminder, never a block.
export const SETTLEMENT_REMINDER="Try settlement first? Propose a split — most disagreements settle faster between the parties than through CS. You can still appeal below.";
export const SETTLEMENT_STATUSES={pending:"Settlement proposed — waiting on other party",accepted:"Settlement accepted",rejected:"Settlement rejected",executed:"Settlement executed"};
export function settlementStatusLabel(s){return SETTLEMENT_STATUSES[s]||s}
export function validateSettlementProposal({freelancerPercent,note}){
  const p=Number(freelancerPercent);
  if(!Number.isFinite(p)||p<0||p>100)return{ok:false,error:"Freelancer share must be between 0% and 100%."};
  if(note&&String(note).trim().length>500)return{ok:false,error:"Settlement note is too long (500 characters max)."};
  const fp=Math.round(p*100)/100;
  return{ok:true,freelancerPercent:fp,payerPercent:Math.round((100-fp)*100)/100,note:String(note||"").trim()};
}
export function settlementAmounts(amount,freelancerPercent){
  const a=Number(amount),p=Number(freelancerPercent);
  if(!Number.isFinite(a)||a<=0||!Number.isFinite(p)||p<0||p>100)return{ok:false,error:"Invalid amount or split percent."};
  const freelancerAmount=r7(a*p/100);
  return{ok:true,amount:r7(a),freelancerPercent:p,payerPercent:Math.round((100-p)*100)/100,
    freelancerAmount,payerAmount:r7(a-freelancerAmount)};
}
// One negotiation per task: current proposal + append-only history.
export function newSettlement({freelancerPercent,note,proposedBy,proposedByName,at}){
  const v=validateSettlementProposal({freelancerPercent,note});
  if(!v.ok)return v;
  const entry={action:"proposed",by:proposedBy||null,byName:proposedByName||"Party",at:at||Date.now(),
    freelancerPercent:v.freelancerPercent,payerPercent:v.payerPercent,note:v.note};
  return{ok:true,settlement:{status:"pending",current:entry,history:[entry]}};
}
export function canRespondToSettlement(settlement,address){
  if(!settlement||settlement.status!=="pending")return{ok:false,error:"No pending settlement proposal to respond to."};
  if(address&&settlement.current?.by&&address===settlement.current.by)
    return{ok:false,error:"You made this proposal — the other party must accept, reject, or counter-propose."};
  return{ok:true};
}
// action: accept | reject | counter (counter carries new percent/note)
export function applySettlementAction(settlement,{action,by,byName,at,freelancerPercent,note}){
  if(!settlement)return{ok:false,error:"No settlement negotiation on this task yet."};
  if(settlement.status!=="pending")return{ok:false,error:"This settlement is "+settlementStatusLabel(settlement.status).toLowerCase()+" — start a new proposal to renegotiate."};
  const chk=canRespondToSettlement(settlement,by);
  if(!chk.ok)return chk;
  const when=at||Date.now();
  if(action==="counter"){
    const v=validateSettlementProposal({freelancerPercent,note});
    if(!v.ok)return v;
    const entry={action:"counter-proposed",by:by||null,byName:byName||"Party",at:when,
      freelancerPercent:v.freelancerPercent,payerPercent:v.payerPercent,note:v.note};
    return{ok:true,settlement:{status:"pending",current:entry,history:[...settlement.history,entry]}};
  }
  if(action==="accept"||action==="reject"){
    const entry={action:action==="accept"?"accepted":"rejected",by:by||null,byName:byName||"Party",at:when,
      freelancerPercent:settlement.current.freelancerPercent,payerPercent:settlement.current.payerPercent,note:String(note||"").trim()};
    return{ok:true,settlement:{status:action==="accept"?"accepted":"rejected",current:settlement.current,history:[...settlement.history,entry]}};
  }
  return{ok:false,error:"Unknown settlement action."};
}
export function openSettlement(task){return task?.settlement?.status==="pending"?task.settlement:null}
// How an accepted split is actually executed, honestly, per task state.
export function settlementExecution(task,settlement,nowUnix){
  if(!settlement||settlement.status!=="accepted"&&settlement.status!=="executed")return"";
  const a=settlementAmounts(task?.amount,settlement.current.freelancerPercent);
  if(!a.ok)return"";
  const s=statusFor(task,nowUnix);
  if(settlement.status==="executed")return"Settlement executed: freelancer kept "+a.freelancerAmount+" XLM ("+a.freelancerPercent+"%), payer received "+a.payerAmount+" XLM ("+a.payerPercent+"%).";
  if(task?.escrowAccount){
    if(a.payerPercent===0)return"Co-sign release of the full "+a.amount+" XLM to the freelancer — any 2 of payer, freelancer and CS sign; payer share is 0%.";
    if(a.freelancerPercent===0)return"Co-sign refund of the full "+a.amount+" XLM back to the payer — any 2 of payer, freelancer and CS sign, or deadline reclaim after the deadline.";
    return"Execute with one co-signed split transaction from the 2-of-3 escrow account: freelancer "+a.freelancerAmount+" XLM, payer "+a.payerAmount+" XLM back (release fee deducted from the freelancer share). Any 2 of payer, freelancer and CS sign — no claim-then-pay.";
  }
  if(a.payerPercent===0)return"Freelancer claims the full "+a.amount+" XLM and keeps it — payer share is 0%, nothing to pay back.";
  if(a.freelancerPercent===0)return"Freelancer releases the full "+a.amount+" XLM back to the payer ('Release back to payer'), or payer reclaims after the deadline.";
  if(s==="draft")return"Nothing is locked yet, so the agreed amount is reduced to the freelancer's share ("+a.freelancerAmount+" XLM) before locking. The payer's "+a.payerAmount+" XLM share is simply never locked.";
  if(task?.closedAs==="claimed"||task?.refundOwed)return"Escrow claimed. Freelancer now pays the payer's share ("+a.payerAmount+" XLM) back with the 'Pay payer share' button — one signed payment.";
  return"Legacy escrow: a locked claimable balance cannot be split directly on-chain. Execute in two signed steps: 1) freelancer claims the "+a.amount+" XLM escrow, 2) freelancer pays the payer's share ("+a.payerAmount+" XLM) back. Freelancer keeps "+a.freelancerAmount+" XLM.";
}

/* ---------- v13: persistent wallet session (never stores keys) ---------- */
// Remember wallet type/address/network so a refresh reconnects instead of
// forcing the picker again. Only public info is stored — signing always
// happens in the wallet. Disconnect clears the session. Demo Mode stores
// only a marker: demo keys are never persisted, so resuming demo creates
// fresh throwaway accounts (workspaces stay saved locally).
export const WALLET_SESSION_KEY="orbit_wallet_session_v1";
export const RECONNECTABLE_WALLETS=["kit","freighter","xbull","albedo","rabet","lobstr","hana","walletconnect"];
export function serializeWalletSession({mode,walletKind,address,network,at}={}){
  if(mode==="demo")return{mode:"demo",at:at||Date.now()};
  if(mode!=="wallet"||!RECONNECTABLE_WALLETS.includes(walletKind)||!isStellarAddress(address||""))return null;
  return{mode:"wallet",walletKind,address,network:network||"TESTNET",at:at||Date.now()};
}
export function parseWalletSession(raw){
  let o=raw;
  if(typeof raw==="string"){try{o=JSON.parse(raw)}catch{return null}}
  if(!o||typeof o!=="object")return null;
  if(o.mode==="demo")return{mode:"demo",at:o.at||null};
  if(o.mode!=="wallet"||!RECONNECTABLE_WALLETS.includes(o.walletKind)||!isStellarAddress(o.address||""))return null;
  // Defensive: never carry secret-looking fields forward.
  return{mode:"wallet",walletKind:o.walletKind,address:o.address,network:o.network||"TESTNET",at:o.at||null};
}
// What to do on page load with a saved session.
// freighter/xbull: verify silently with the extension if present.
// albedo/rabet: restore the public address; signing still prompts the
// wallet, so no popup is forced on load. demo: offer fresh demo resume.
export function reconnectPlan(session,detected={}){
  if(!session)return{action:"none"};
  if(session.mode==="demo")return{action:"offer-demo-resume",reason:"Demo keys are never stored — resuming creates fresh demo accounts."};
  if(session.walletKind==="freighter")
    return detected.freighter?{action:"verify",walletKind:"freighter",address:session.address}
      :{action:"prompt",walletKind:"freighter",address:session.address,reason:"Varial (Freighter) extension not detected — install/open it, then reconnect."};
  if(session.walletKind==="xbull")
    return detected.xbull?{action:"verify",walletKind:"xbull",address:session.address}
      :{action:"prompt",walletKind:"xbull",address:session.address,reason:"xBull extension not detected — install/open it, then reconnect."};
  return{action:"restore",walletKind:session.walletKind,address:session.address,
    reason:"Session restored. Signing will still prompt your wallet."};
}

/* ---------- v14: backend-ready product (profiles, invites, reputation,
   deliverables, templates, reminders, public proof, notifications) ---------- */
// Honest mode label: backend only when Supabase config is present.
export function backendModeLabel(configured,hasSession){
  if(!configured)return{mode:"local",label:"Connect your wallet to sync your profile, invites and spaces across phones."};
  return hasSession
    ?{mode:"backend",label:"Wallet connected — your spaces sync across your phones."}
    :{mode:"backend",label:"Connect your wallet to sync your profile, invites and spaces across phones."};
}
export function validateUsername(u){
  const s=String(u||"").trim().toLowerCase().replace(/^@/,"");
  if(!/^[a-z0-9_]{3,24}$/.test(s))return{ok:false,error:"Username: 3–24 characters, lowercase letters, numbers, underscore."};
  if(["admin","support","orbitescrow","stellar","system"].includes(s))return{ok:false,error:"That username is reserved."};
  return{ok:true,username:s};
}
// v37: invites are by wallet address ONLY. No invite links, no
// username/email invite targets. The address is the account they
// registered/connected with; the system locates their wallet profile.
export function validateInviteTarget(v){
  const s=String(v||"").trim();
  if(!s)return{ok:false,error:"Enter the freelancer's Stellar wallet address (G…)." };
  if(isStellarAddress(s))return{ok:true,kind:"wallet",wallet:s};
  return{ok:false,error:"Enter a valid Stellar wallet address (starts with G, 56 characters). Invites go to that wallet — there is no invite link."};
}
export function inviteStatus(invite){
  if(!invite)return"missing";
  if(["accepted","declined","cancelled","pending"].includes(invite.status))return invite.status;
  if(invite.status==="revoked")return"cancelled";
  return"pending";
}
// v43 invite delivery honesty: a pending invite is only "delivered"
// after it is actually saved to the connected backend. In Invite not sent yet
// it exists in the creator's browser only — the other phone cannot see
// it, even if the same wallet connects there.
export function inviteDeliveryStatus(memberOrInvite,inviteRecord=null){
  const status=memberOrInvite?.status==="invited"?"pending":(memberOrInvite?.status||inviteRecord?.status||"pending");
  if(status==="accepted")return{key:"accepted",label:"Accepted",badge:"accepted",
    detail:"They agreed and joined this space."};
  if(status==="declined")return{key:"declined",label:"Declined",badge:"declined",
    detail:"They cancelled/declined this invite."};
  if(status==="cancelled"||status==="revoked"||status==="removed")return{key:"cancelled",label:"Cancelled",badge:"cancelled",
    detail:"This invite was cancelled."};
  const delivery=memberOrInvite?.deliveryStatus||inviteRecord?.deliveryStatus||"local";
  if(delivery==="backend-delivered")return{key:"backend-delivered",label:"Invite sent — pending Agree",badge:"invite sent · pending",
    detail:"Sent to that wallet. Waiting for them to Agree or Cancel."};
  if(delivery==="backend-error")return{key:"backend-error",label:"Invite not sent — retry",badge:"delivery failed · retry",
    detail:"This invite was NOT sent. Connect your wallet, then tap Retry delivery."};
  return{key:"local-pending",label:"Invite not sent yet",badge:"not delivered",
    detail:"Connect your wallet to send this invite across phones."};
}
export function markInviteBackendDelivered(ws,address,at=Date.now()){
  const member=(ws?.members||[]).find(m=>m.address===address);
  const invite=(ws?.invites||[]).find(i=>i.id===member?.inviteId)||(ws?.invites||[]).find(i=>i.inviteeWallet===address&&inviteStatus(i)==="pending");
  if(member){member.deliveryStatus="backend-delivered";member.deliveredAt=at}
  if(invite){invite.deliveryStatus="backend-delivered";invite.deliveredAt=at}
  return{member:member||null,invite:invite||null};
}
export function loginMessage(address,nonce){
  return `OrbitEscrow login\nWallet: ${address}\nNonce: ${nonce}\nSigning proves you own this wallet. It moves no funds.`;
}
export function validateRating(stars){
  const n=Number(stars);
  if(!Number.isInteger(n)||n<1||n>5)return{ok:false,error:"Rating must be 1–5 stars."};
  return{ok:true,stars:n};
}
export function reputationSummary(ratings=[]){
  const list=(ratings||[]).filter(r=>validateRating(r.stars).ok);
  if(!list.length)return{count:0,average:0,label:"No ratings yet"};
  const avg=Math.round(list.reduce((a,r)=>a+Number(r.stars),0)/list.length*100)/100;
  return{count:list.length,average:avg,label:`${avg.toFixed(2)} (${list.length} rating${list.length===1?"":"s"})`};
}
export function canRateTask(task,raterWallet){
  if(!task||task.closedAs!=="claimed")return{ok:false,error:"Ratings open after the freelancer claims payment."};
  if(raterWallet!==task.payer&&raterWallet!==task.freelancer)return{ok:false,error:"Only the payer or freelancer can rate this task."};
  if((task.ratings||[]).some(r=>r.rater===raterWallet))return{ok:false,error:"You already rated this task."};
  return{ok:true,ratedWallet:raterWallet===task.payer?task.freelancer:task.payer};
}
/* v35 deliverable types: ALL options available. Freelancer chooses
   the type, each with professional icon, hint and host validation. */
export const DELIVERABLE_TYPES=[
 {id:"figma",label:"Figma link",short:"Figma",icon:"palette",hint:"Figma link — payer must be able to open it.",placeholder:"https://www.figma.com/design/…",hosts:["figma.com"]},
 {id:"drive",label:"Google Drive file / folder",short:"Drive",icon:"folder",hint:"Drive link — set sharing so payer can open it.",placeholder:"https://drive.google.com/file/d/…",hosts:["drive.google.com","docs.google.com"]},
 {id:"github",label:"GitHub repo",short:"GitHub",icon:"code",hint:"Repo / PR link payer can access.",placeholder:"https://github.com/owner/repo",hosts:["github.com"]},
 {id:"preview",label:"Live website preview",short:"Preview",icon:"globe",hint:"Live preview URL payer can test.",placeholder:"https://your-preview.example.com",hosts:null},
 {id:"document",label:"Document",short:"Document",icon:"file",hint:"Document link payer can open.",placeholder:"https://…/final-document.pdf",hosts:null},
 {id:"image",label:"Image",short:"Image",icon:"image",hint:"Image link payer can view.",placeholder:"https://…/final-design.png",hosts:null},
 {id:"final-file",label:"Final file",short:"Final file",icon:"package",hint:"Final file / zip download link.",placeholder:"https://…/final-files.zip",hosts:null},
 {id:"other",label:"Other link",short:"Other",icon:"link",hint:"Any link payer can open.",placeholder:"https://…",hosts:null},
];
export function deliverableType(id){return DELIVERABLE_TYPES.find(t=>t.id===id)||DELIVERABLE_TYPES.at(-1)}
export function validateDeliverable({label,url,notes,version,type}={}){
  const l=String(label||"").trim(),u=String(url||"").trim();
  const t=deliverableType(String(type||"other").trim()||"other");
  if(!l)return{ok:false,error:"Give the deliverable a label (e.g. Final Figma file)."};
  let parsed;try{parsed=new URL(u)}catch{return{ok:false,error:"Deliverable link must be a valid URL. "+t.hint}};
  if(!["http:","https:"].includes(parsed.protocol))return{ok:false,error:"Deliverable link must start with https://"};
  if(t.hosts&&!t.hosts.some(h=>parsed.hostname===h||parsed.hostname.endsWith("."+h)))
    return{ok:false,error:`That link is not a ${t.label} link (${parsed.hostname}). Paste a ${t.hosts.join(" or ")} link, or choose a different deliverable type.`};
  return{ok:true,label:l,url:u,type:t.id,typeLabel:t.label,icon:t.icon,notes:String(notes||"").trim().slice(0,1000),version:String(version||"").trim().slice(0,40)};
}
/* v34 deliverables through the platform: the person who paid receives
   what they paid for inside the task. MVP stores deliverable links and
   records in the workspace; files stay hosted at the freelancer's link
   (Drive/GitHub/Figma/preview). Backend file storage is roadmap. */
export function deliverableStatus(task){
  const ds=task?.deliverables||[];
  if(task?.completion?.payerConfirmedAt||task?.deliverableStatus==="accepted")
    return{key:"accepted",label:"Deliverable accepted"};
  if(task?.deliverableStatus==="revision-requested")
    return{key:"revision-requested",label:"Revision requested"};
  if(ds.length||task?.completion?.deliveredAt)
    return{key:"submitted",label:"Deliverable submitted — awaiting payer review"};
  return{key:"none",label:"No deliverable submitted yet"};
}
export function submitDeliverable(task,input,by,at){
  const v=validateDeliverable(input);if(!v.ok)return v;
  const version=v.version||("v"+((task.deliverables||[]).length+1));
  const entry={label:v.label,url:v.url,type:v.type,typeLabel:v.typeLabel,icon:v.icon,notes:v.notes,version,by:by||null,at:at||Date.now(),status:"submitted"};
  task.deliverables=[...(task.deliverables||[]),entry];
  task.deliverableStatus="submitted";
  task.completion={...(task.completion||{}),deliveredAt:entry.at,evidence:v.url};
  return{ok:true,entry,status:deliverableStatus(task)};
}
export function requestRevision(task,note,at){
  if(!(task?.deliverables||[]).length)return{ok:false,error:"No deliverable submitted yet — nothing to revise."};
  task.deliverableStatus="revision-requested";
  task.revisionRequest={note:String(note||"").trim().slice(0,1000),at:at||Date.now()};
  if(task.completion)task.completion={...task.completion,payerConfirmedAt:null};
  return{ok:true,status:deliverableStatus(task)};
}
export function acceptDeliverable(task,at){
  if(!(task?.deliverables||[]).length&&!task?.completion?.deliveredAt)
    return{ok:false,error:"No deliverable received yet — freelancer must submit it inside the task first."};
  task.deliverableStatus="accepted";
  task.completion={...(task.completion||{}),payerConfirmedAt:at||Date.now()};
  return{ok:true,status:deliverableStatus(task)};
}
/* v35 workspace mini chat: people in a private space communicate
   inside OrbitEscrow. Honest MVP: messages are browser-local records
   in the workspace until backend is connected — no fake realtime
   across devices. Backend realtime chat is roadmap. Support appeal
   chat remains separate. */
export function validateChatMessage(text){
  const t=String(text||"").trim();
  if(!t)return{ok:false,error:"Write a message first."};
  if(t.length>2000)return{ok:false,error:"Message is too long (2000 characters max)."};
  return{ok:true,text:t};
}
export function postChatMessage(ws,{text,by,name,taskId,taskTitle,kind,at}={}){
  const v=validateChatMessage(text);if(!v.ok)return v;
  const entry={id:"msg_"+(at||Date.now())+"_"+Math.random().toString(36).slice(2,7),
    text:v.text,by:by||null,name:String(name||"").trim().slice(0,80)||null,
    taskId:taskId||null,taskTitle:taskTitle||null,kind:kind||"message",at:at||Date.now()};
  ws.chat=[...(ws.chat||[]),entry].slice(-500);
  return{ok:true,entry};
}
export function postSystemChat(ws,text,{taskId,taskTitle,at}={}){
  return postChatMessage(ws,{text,by:null,name:"OrbitEscrow",taskId,taskTitle,kind:"system",at});
}
export function chatMessages(ws){return[...(ws?.chat||[])].sort((a,b)=>(a.at||0)-(b.at||0))}
export function unreadChatCount(ws,viewerAddr,lastReadAt){
  const since=Number(lastReadAt||0);
  return chatMessages(ws).filter(m=>(m.at||0)>since&&m.by!==viewerAddr).length;
}
export function markChatRead(ws,viewerAddr,at){
  ws.chatRead={...(ws.chatRead||{}),[viewerAddr||"local"]:at||Date.now()};
  return ws.chatRead[viewerAddr||"local"];
}

/* v35 wallet profile model: one profile per Stellar address (unique).
   Connected wallet is identity; Albedo password/signing proves
   ownership. No extra password/KYC. Backend profile when configured,
   local fallback labelled in UI. */
export function profileInitials(name,address){
  const n=String(name||"").trim();
  if(n)return n.split(/\s+/).slice(0,2).map(w=>w[0].toUpperCase()).join("");
  return String(address||"G?").slice(0,2).toUpperCase();
}
export function normalizeProfile(row,address){
  if(!row&&!address)return null;
  const wallet=row?.wallet_address||row?.wallet||address;
  return{wallet,username:row?.username||null,
    displayName:row?.display_name||row?.displayName||null,
    avatarUrl:row?.avatar_url||row?.avatarUrl||null,
    bio:row?.bio||"",role:row?.role||"both",
    createdAt:row?.created_at?new Date(row.created_at).getTime():(row?.createdAt||null),
    lastSeenAt:row?.last_seen_at?new Date(row.last_seen_at).getTime():(row?.lastSeenAt||null),
    reputationAvg:row?.reputation_avg??row?.reputationAvg??0,
    reputationCount:row?.reputation_count??row?.reputationCount??0};
}
export function profileDisplay(profile,address,fallbackName){
  const name=profile?.displayName||fallbackName||(profile?.username?"@"+profile.username:null)||"Wallet user";
  return{name,short:address?shortAddr(address):"",avatarUrl:profile?.avatarUrl||null,
    initials:profileInitials(name==="Wallet user"?null:name,address)};
}
export function validateProfileEdit({displayName,avatarUrl,bio,role}={}){
  const dn=String(displayName||"").trim().slice(0,80);
  const av=String(avatarUrl||"").trim();
  if(av&&av.startsWith("data:image/")){if(av.length>350000)return{ok:false,error:"Profile picture is too large. Upload a smaller image."}}
  else if(av){let u;try{u=new URL(av)}catch{return{ok:false,error:"Profile picture could not be saved. Upload the picture again."}}
    if(u.protocol!=="https:")return{ok:false,error:"Profile picture could not be saved. Upload the picture again."};}
  const r=["owner","freelancer","both","support"].includes(role)?role:"both";
  return{ok:true,displayName:dn||null,avatarUrl:av||null,bio:String(bio||"").trim().slice(0,500),role:r};
}
export function profileSummary(workspaces=[],address){
  let spaces=0,tasksAssigned=0,deliverables=0,chatMessages=0;
  for(const ws of workspaces||[]){
    const member=(ws.members||[]).some(m=>m.address===address)||ws.owner===address;
    if(member)spaces++;
    for(const t of ws.tasks||[]){
      if(t.freelancer===address)tasksAssigned++;
      deliverables+=(t.deliverables||[]).filter(d=>d.by===address).length;
    }
    chatMessages+=(ws.chat||[]).filter(m=>m.by===address).length;
  }
  return{spaces,tasksAssigned,deliverables,chatMessages};
}
export const SPACE_CREATION_MODES=[
 {id:"no-tasks",icon:"folder",name:"Create space without specific tasks",description:"No funds allocation or division yet. Invite your people first and add tasks later only if you want them."},
 {id:"with-tasks",icon:"layers",name:"Create space with tasks",description:"Divide the budget now. You decide each task name and amount; total allocation is checked against the budget."}];
export function spaceCreationMode(id){return SPACE_CREATION_MODES.find(m=>m.id===id)||SPACE_CREATION_MODES[0]}
export function allocationSummary(tasks=[],budget=0,budgetAsset="XLM"){
 budgetAsset=normalizeAsset(budgetAsset,"XLM");
 const clean=(tasks||[]).map(x=>({title:String(x?.title||"").trim(),amount:Number(x?.amount)||0,asset:normalizeAsset(x?.asset,budgetAsset)}));
 const allocatedByAsset={USDC:0,XLM:0};for(const x of clean)allocatedByAsset[x.asset]=Math.round((allocatedByAsset[x.asset]+x.amount)*1e7)/1e7;
 const allocated=allocatedByAsset[budgetAsset];const total=Math.round((Number(budget)||0)*1e7)/1e7;const remaining=Math.round((total-allocated)*1e7)/1e7;
 return{tasks:clean,allocated,allocatedByAsset,budget:total,budgetAsset,remaining,over:allocated>total,percent:total>0?Math.min(100,Math.round(allocated/total*1000)/10):0};
}
export function validateSpaceTasks(mode,tasks=[],budget=0,budgetAsset="XLM"){
 if(mode!=="with-tasks")return{ok:true,tasks:[],...allocationSummary([],budget,budgetAsset)};
 const rows=(tasks||[]).filter(x=>String(x?.title||"").trim()||String(x?.amount??"").trim()!=="");
 if(!rows.length)return{ok:false,error:"Add at least one task with a name and amount, or choose Create space without specific tasks."};
 for(const [i,x] of rows.entries()){
  if(!String(x.title||"").trim())return{ok:false,error:"Task "+(i+1)+" needs a name."};
  if(!(Number(x.amount)>0))return{ok:false,error:"Task "+(i+1)+" amount must be above zero."};
 }
 const s=allocationSummary(rows,budget,budgetAsset);
 if(s.over)return{ok:false,error:"Task allocation "+s.allocated+" "+s.budgetAsset+" is above the space budget "+s.budget+" "+s.budgetAsset+". Reduce "+s.budgetAsset+" task amounts, increase the budget, or put a task in the other asset.",...s};
 return{ok:true,...s,tasks:s.tasks};
}
// Tasks whose deadline is near (locked) or passed unclaimed — reminder banner.
export function deadlineReminders(workspaces=[],nowUnix,horizonHours=24){
  const out=[];
  for(const ws of workspaces||[])for(const t of ws.tasks||[]){
    const s=statusFor(t,nowUnix);
    if(s==="reclaimable")out.push({workspace:ws.name,task:t.title,kind:"reclaimable",
      message:`${ws.name} · "${t.title}" deadline passed — payer can reclaim ${t.amount} ${assetOf(ws,t)}.`});
    else if(s==="locked"&&t.deadlineUnix-nowUnix<=horizonHours*3600)
      out.push({workspace:ws.name,task:t.title,kind:"soon",
        message:`${ws.name} · "${t.title}" claim deadline ${countdown(t.deadlineUnix,nowUnix)} — freelancer should claim in time.`});
  }
  return out;
}
// Public proof page data: everything shareable, nothing private.
export function proofData(ws,task,nowUnix){
  if(!ws||!task)return null;
  return{workspace:ws.name,task:task.title,amount:task.amount,status:statusLabel(statusFor(task,nowUnix)),
    payer:task.payer,freelancer:task.freelancer,freelancerName:task.freelancerName||"Freelancer",
    deadlineUnix:task.deadlineUnix,balanceId:task.balanceId||null,escrowAccount:task.escrowAccount||null,escrowKind:escrowKind(task),escrowCreateTx:task.escrowCreateTx||null,
    lockTx:task.lockTx||null,settleTx:task.settleTx||null,fee:task.fee||null,
    deliverableStatus:deliverableStatus(task),deliverables:(task.deliverables||[]).map(d=>({label:d.label,url:d.url,type:d.type||"other",typeLabel:d.typeLabel||deliverableType(d.type).label,icon:d.icon||deliverableType(d.type).icon,notes:d.notes||"",version:d.version||"",at:d.at||null})),
    reputation:reputationSummary(task.ratings||[])};
}
export function proofHash(wsId,taskId){return"#proof/"+encodeURIComponent(wsId)+"/"+encodeURIComponent(taskId)}
// Notifications derived locally (backend notifications table mirrors these).
export function notificationList(workspaces=[],nowUnix,limit=20,viewerAddress=null){
  const out=[];
  for(const n of inviteNotificationsFor(workspaces,viewerAddress))out.push(n);
  for(const r of deadlineReminders(workspaces,nowUnix))out.push({kind:"deadline",title:"Deadline",icon:"clock",body:r.message,at:null});
  for(const ws of workspaces||[]){
    for(const a of ws.appeals||[])if(a.status!=="resolved")
      out.push({kind:"appeal",title:"Open appeal",icon:"scale",body:`${ws.name}: ${a.category} — ${appealStatusLabel(a.status)}`,at:a.updatedAt||a.createdAt||null});
    for(const t of ws.tasks||[]){
      if(t.settlement&&t.settlement.status==="proposed")
        out.push({kind:"settlement",title:"Settlement proposed",icon:"agreement",body:`${ws.name} · "${t.title}": ${t.settlement.current.freelancerPercent}% freelancer split awaiting response.`,at:t.settlement.current.at||null});
      const ds=deliverableStatus(t);
      if(ds.key==="submitted")out.push({kind:"deliverable",title:"Deliverable awaiting review",icon:"package",body:`${ws.name} · "${t.title}" deliverable submitted — payer opens it, requests revision or accepts.`,at:(t.deliverables||[]).at(-1)?.at||null});
      if(ds.key==="revision-requested")out.push({kind:"deliverable",title:"Revision requested",icon:"edit",body:`${ws.name} · "${t.title}": ${t.revisionRequest?.note||"payer requested a revision."}`,at:t.revisionRequest?.at||null});
      if(t.closedAs==="claimed"&&!(t.ratings||[]).length)
        out.push({kind:"rating",title:"Rate this task",icon:"star",body:`${ws.name} · "${t.title}" was claimed — leave a reputation rating.`,at:null});
    }
  }
  return out.slice(0,limit);
}

/* ---------- v22: Stellar Wallets Kit (one provider, kit-owned modal) ----------
   Same pattern as RainbowKit/AppKit on EVM: configure once, one Connect
   button, kit modal handles wallet list / QR / deep links / install
   labels, session persists, address pill + disconnect in the header.
   Hand-rolled per-wallet rows remain only as a CDN-failure fallback. */
export const WALLET_KIT_WALLETS=["Albedo"];
export function kitWalletLabel(walletId){
  const map={freighter:"Varial (Freighter)",varial:"Varial (Freighter)",xbull:"xBull",albedo:"Albedo",
    lobstr:"LOBSTR",hana:"Hana",rabet:"Rabet",wallet_connect:"WalletConnect",walletconnect:"WalletConnect"};
  return map[String(walletId||"").toLowerCase()]||"Stellar wallet";
}
export function isKitLoadFailure(e){
  return !!(e&&typeof e.code==="string"&&e.code.indexOf("KIT_")===0);
}
export function normalizeKitAddress(res){
  const a=typeof res==="string"?res:(res&&res.address);
  return isStellarAddress(a||"")?a:null;
}

export function completionState(task,nowUnix){
  const c=task?.completion||{};
  const s=statusFor(task,nowUnix);
  const approvals=[];
  if(c.deliveredAt)approvals.push("freelancer-delivered");
  if(c.payerConfirmedAt)approvals.push("payer-confirmed");
  if(c.csDecision)approvals.push("cs-decision");
  let stage="agreed";
  if(task?.closedAs==="claimed")stage="claimed";
  else if(task?.closedAs)stage="resolved";
  else if(task?.disputed)stage="disputed";
  else if(c.payerConfirmedAt)stage="confirmed";
  else if(c.deliveredAt)stage="delivered";
  else if(s==="locked"||s==="reclaimable")stage="in-progress";
  return{stage,approvals,agreement:approvals.length+"/3 recorded",twoOfThree:approvals.length>=2};
}

/* ---------- v37: wallet-address invites (NO invite links) ----------
   Creator enters the freelancer's wallet address — the address they
   registered/connected with. The system locates that wallet profile.
   The invited person gets a notification "<creator> wants to add you
   to <space>. Agree or Cancel?" Member status is pending until they
   accept; accepted joins, declined is recorded and the creator is
   notified; creator can cancel a pending invite. Chat/members reflect
   accepted members only. Legacy members without a status = accepted. */
export function memberStatus(m){
  if(!m)return"missing";
  if(m.status==="pending"||m.status==="invited")return"pending";
  if(m.status==="declined")return"declined";
  if(m.status==="cancelled"||m.status==="revoked"||m.status==="removed")return"cancelled";
  return"accepted";
}
export function acceptedMembers(ws){return(ws?.members||[]).filter(m=>memberStatus(m)==="accepted")}
export function pendingInvites(ws){return(ws?.members||[]).filter(m=>memberStatus(m)==="pending")}
export function declinedInvites(ws){return(ws?.members||[]).filter(m=>memberStatus(m)==="declined")}
export function isAcceptedMember(ws,address){
  if(!address)return false;
  if(ws?.owner===address)return true;
  return acceptedMembers(ws).some(m=>m.address===address);
}
export function createWalletInvite(ws,{address,name="",invitedBy=null,invitedByName="",profile=null,at=Date.now(),id=null}={}){
  if(!ws)return{ok:false,error:"Create or select a workspace first."};
  const addr=String(address||"").trim();
  if(!isStellarAddress(addr))return{ok:false,error:"Enter the freelancer's valid Stellar wallet address (starts with G, 56 characters)."};
  if(ws.owner&&addr===ws.owner)return{ok:false,error:"That is the workspace creator's own wallet — they are already in this space."};
  if(invitedBy&&addr===invitedBy)return{ok:false,error:"That is your own wallet address. Enter the freelancer's wallet address."};
  const existing=(ws.members||[]).find(m=>m.address===addr);
  if(existing&&memberStatus(existing)==="accepted")return{ok:false,error:"That freelancer is already a member of this workspace."};
  if(existing&&memberStatus(existing)==="pending")return{ok:false,error:"That wallet already has a pending invite to this workspace — waiting for them to Agree or Cancel."};
  const profileFound=!!profile;
  const displayName=(profile&&(profile.displayName||profile.display_name||profile.name))||String(name||"").trim()||"Freelancer";
  const invite={id:id||("inv_"+at+"_"+Math.random().toString(36).slice(2,7)),
    workspaceId:ws.id,workspaceName:ws.name,inviteeWallet:addr,inviteeName:displayName,
    profileFound,invitedBy,invitedByName:invitedByName||(invitedBy?shortAddr(invitedBy):"Workspace creator"),
    status:"pending",deliveryStatus:"local",createdAt:at,respondedAt:null};
  ws.invites=[...(ws.invites||[]).filter(i=>!(i.inviteeWallet===addr&&inviteStatus(i)==="pending")),invite];
  const member={name:displayName,address:addr,addedAt:at,status:"pending",inviteId:invite.id,
    invitedBy,invitedByName:invite.invitedByName,profileFound,deliveryStatus:"local"};
  if(existing)Object.assign(existing,member);else ws.members=[...(ws.members||[]),member];
  return{ok:true,invite,member,profileFound,
    message:(profileFound
      ?"Profile found for "+displayName+" ("+shortAddr(addr)+"). "
      :"No OrbitEscrow profile found for "+shortAddr(addr)+" yet — profile is created when they connect that wallet. ")
      +"Invite not sent yet. Connect your wallet to send this invite across phones."};
}
export function respondToInvite(ws,address,accept,at=Date.now()){
  const addr=String(address||"").trim();
  const member=(ws?.members||[]).find(m=>m.address===addr);
  if(!member||memberStatus(member)!=="pending")return{ok:false,error:"No pending invite for that wallet in this workspace."};
  const status=accept?"accepted":"declined";
  member.status=status;member.deliveryStatus=status;member.respondedAt=at;if(accept)member.acceptedAt=at;
  const invite=(ws.invites||[]).find(i=>i.id===member.inviteId)||(ws.invites||[]).find(i=>i.inviteeWallet===addr&&inviteStatus(i)==="pending");
  if(invite){invite.status=status;invite.deliveryStatus=status;invite.respondedAt=at}
  const creator=member.invitedBy||ws.owner||null;
  const event={id:"iev_"+at+"_"+Math.random().toString(36).slice(2,7),kind:"invite-"+status,
    forWallet:creator,workspaceId:ws.id,workspaceName:ws.name,inviteeWallet:addr,at,
    title:accept?"Invite accepted":"Invite declined",
    body:accept?member.name+" ("+shortAddr(addr)+") agreed and joined "+ws.name+"."
               :member.name+" ("+shortAddr(addr)+") cancelled/declined the invite to "+ws.name+"." };
  ws.inviteEvents=[...(ws.inviteEvents||[]),event];
  return{ok:true,status,member,invite:invite||null,event,
    message:accept?"You agreed — you are now a member of "+ws.name+".":"You cancelled the invite to "+ws.name+". The creator has been notified."};
}
export function cancelWalletInvite(ws,address,at=Date.now()){
  const addr=String(address||"").trim();
  const member=(ws?.members||[]).find(m=>m.address===addr);
  if(!member||memberStatus(member)!=="pending")return{ok:false,error:"No pending invite for that wallet to cancel."};
  const invite=(ws.invites||[]).find(i=>i.id===member.inviteId);
  if(invite){invite.status="cancelled";invite.deliveryStatus="cancelled";invite.respondedAt=at}
  ws.members=(ws.members||[]).filter(m=>m.address!==addr);
  const event={id:"iev_"+at+"_"+Math.random().toString(36).slice(2,7),kind:"invite-cancelled",
    forWallet:addr,workspaceId:ws.id,workspaceName:ws.name,inviteeWallet:addr,at,
    title:"Invite cancelled",body:"The pending invite to "+ws.name+" for "+shortAddr(addr)+" was cancelled by the creator."};
  ws.inviteEvents=[...(ws.inviteEvents||[]),event];
  return{ok:true,status:"cancelled",event,message:"Pending invite cancelled for "+shortAddr(addr)+"."};
}
// Notifications: pending invites addressed to the viewer (Agree/Cancel),
// plus accept/decline outcomes addressed to the creator.
export function inviteNotificationsFor(workspaces=[],viewerAddress=null){
  const out=[];
  for(const ws of workspaces||[]){
    for(const m of pendingInvites(ws)){
      if(viewerAddress&&m.address!==viewerAddress)continue;
      const creator=m.invitedByName||(m.invitedBy?shortAddr(m.invitedBy):"Workspace creator");
      out.push({kind:"workspace-invite",icon:"users",at:m.addedAt||null,
        workspaceId:ws.id,workspaceName:ws.name,inviteeWallet:m.address,
        title:"Workspace invite",
        body:creator+" wants to add you to "+ws.name+". Agree or Cancel?",
        actions:["agree","cancel"]});
    }
    for(const e of ws.inviteEvents||[]){
      if(e.kind==="invite-cancelled")continue;
      if(viewerAddress&&e.forWallet&&e.forWallet!==viewerAddress)continue;
      out.push({kind:e.kind,icon:"bell",at:e.at,workspaceId:ws.id,workspaceName:ws.name,
        inviteeWallet:e.inviteeWallet,title:e.title,body:e.body});
    }
  }
  return out.sort((a,b)=>(b.at||0)-(a.at||0));
}

// ---------- v48 audit · v47 owner Admin Dashboard ----------
export function isOwnerWallet(addr, owners=[]){
  if(!addr||!Array.isArray(owners))return false;
  return owners.map(x=>String(x).trim().toUpperCase()).includes(String(addr).trim().toUpperCase());
}
export function adminAccessState({wallet=null,owners=[],backendSession=false,backendAdmin=null}={}){
  // v56 connect-wallet-only: owner wallet visibility; no sign-in gate.
  if(!wallet)return{allowed:false,reason:"not-connected",label:"Connect the owner wallet to open Admin."};
  if(!isOwnerWallet(wallet,owners)&&backendAdmin!==true)return{allowed:false,reason:"denied",label:"Access denied — Admin is owner-only."};
  return{allowed:true,reason:"owner-wallet",label:"Owner wallet connected."};
}
export function adminMetricsFromLocal(workspaces=[]){
  const tasks=workspaces.flatMap(w=>w.tasks||[]);
  const members=workspaces.flatMap(w=>w.members||[]);
  const appeals=workspaces.flatMap(w=>w.appeals||[]);
  const deliverables=tasks.flatMap(t=>t.deliverables||[]);
  const chats=workspaces.flatMap(w=>w.chat||w.chatMessages||[]);
  const sum=(arr,f)=>arr.reduce((a,x)=>a+(Number(f(x))||0),0);
  return{users:new Set([...workspaces.map(w=>w.owner),...members.map(m=>m.address||m.wallet_address)].filter(Boolean)).size,
    spaces:workspaces.length,membersPending:members.filter(m=>memberStatus(m)==="pending").length,
    membersAccepted:members.filter(m=>memberStatus(m)==="accepted").length,tasks:tasks.length,
    locked:sum(tasks,t=>statusFor(t)==="locked"?t.amount:0),claimed:sum(tasks,t=>statusFor(t)==="claimed"?t.amount:0),
    reclaimable:sum(tasks,t=>statusFor(t)==="reclaimable"?t.amount:0),fees:sum(tasks,t=>t.fee||0),
    deliverables:deliverables.length,appealsOpen:appeals.filter(a=>!["resolved","closed"].includes(a.status)).length,
    chatMessages:chats.length};
}
export function adminFilterRows(rows=[],query="",status="all"){
  const q=String(query||"").trim().toLowerCase();
  return rows.filter(r=>{
    const text=JSON.stringify(r||{}).toLowerCase();
    const st=String(r?.status||r?.state||"").toLowerCase();
    return(!q||text.includes(q))&&(status==="all"||st===String(status).toLowerCase());
  });
}

/* ---------- v48 full-platform audit fixes ---------- */
export const INVITE_EXPIRY_DAYS=7;
export function inviteExpiresAt(member){const at=Number(member?.invitedAt??member?.createdAt??0);return (member?.invitedAt!=null||member?.createdAt!=null)?at+INVITE_EXPIRY_DAYS*86400000:null}
export function isInviteExpired(member,nowMs=Date.now()){return memberStatus(member)==="pending"&&!!inviteExpiresAt(member)&&nowMs>inviteExpiresAt(member)}
export function renewInvite(ws,address,nowMs=Date.now()){const m=(ws?.members||[]).find(x=>x.address===address);if(!m)return{ok:false,error:"Invite not found."};if(memberStatus(m)!=="pending")return{ok:false,error:"Only a pending invite can be renewed."};m.invitedAt=nowMs;m.renewedAt=nowMs;return{ok:true,member:m,expiresAt:inviteExpiresAt(m)}}
export function canLeaveWorkspace(ws,address,nowUnix){if(!ws||!address)return{ok:false,error:"Connect your wallet first."};if(ws.creator===address||ws.owner===address)return{ok:false,error:"Workspace creator cannot leave — use mutual-agreement close, or transfer ownership (roadmap)."};const locked=(ws.tasks||[]).filter(t=>t.freelancer===address&&(t.balanceId||t.escrowAccount)&&!t.closedAs);if(locked.length)return{ok:false,error:"You have "+locked.length+" locked escrow task(s). Claim, settle, or appeal before leaving so payment is not stranded.",locked:locked.length};return{ok:true}}
export function leaveWorkspace(ws,address,nowUnix){const c=canLeaveWorkspace(ws,address,nowUnix);if(!c.ok)return c;ws.members=(ws.members||[]).filter(m=>m.address!==address);ws.leftMembers=[...(ws.leftMembers||[]),{address,at:Date.now()}];return{ok:true}}
export function canCancelTask(task){if(!task)return{ok:false,error:"Task not found."};if(task.balanceId||task.escrowAccount)return{ok:false,error:"Locked escrow cannot be cancelled here — request refund, settle, reclaim after deadline, or appeal."};if(task.closedAs)return{ok:false,error:"Task is already closed."};return{ok:true}}
export function cancelDraftTask(ws,taskId){const t=(ws?.tasks||[]).find(x=>x.id===taskId);const c=canCancelTask(t);if(!c.ok)return c;t.cancelledAt=Date.now();t.closedAs="cancelled";return{ok:true,task:t}}
export function splitMilestones(amount,parts){const n=Number(amount),p=Math.floor(Number(parts));if(!(n>0)||!(p>=2&&p<=12))return{ok:false,error:"Split into 2–12 milestones with amount above 0."};const each=Math.floor((n/p)*1e7)/1e7;const arr=Array(p).fill(each);arr[p-1]=Math.round((n-each*(p-1))*1e7)/1e7;return{ok:true,milestones:arr,total:Math.round(arr.reduce((a,b)=>a+b,0)*1e7)/1e7}}
export const MAX_REVISIONS=3;
export function revisionState(task){const count=(task?.deliverables||[]).filter(d=>d.status==="revision-requested").length+(task?.revisionCount||0);return{count,max:MAX_REVISIONS,remaining:Math.max(0,MAX_REVISIONS-count),exhausted:count>=MAX_REVISIONS,note:count>=MAX_REVISIONS?"Revision limit reached — accept, settle a split, or appeal to Support with evidence.":"Revision "+(count+1)+" of "+MAX_REVISIONS+" available. Be specific so the freelancer can fix it once."}}
export function budgetAllocation(ws){const budgetAsset=normalizeAsset(ws?.asset,"XLM");const budget=Number(ws?.budget)||0;const active=(ws?.tasks||[]).filter(t=>t.closedAs!=="cancelled");const byAsset={};for(const asset of ASSET_ORDER){const list=active.filter(t=>assetOf(ws,t)===asset);byAsset[asset]={asset,allocated:Math.round(list.reduce((s,t)=>s+(Number(t.amount)||0),0)*1e7)/1e7,locked:list.filter(t=>(t.balanceId||t.escrowAccount)&&!t.closedAs).reduce((s,t)=>s+(Number(t.amount)||0),0),claimed:list.filter(t=>t.closedAs==="claimed").reduce((s,t)=>s+(Number(t.amount)||0),0)};}const a=byAsset[budgetAsset];return{budget,budgetAsset,allocated:a.allocated,locked:a.locked,claimed:a.claimed,remaining:budget?Math.round((budget-a.allocated)*1e7)/1e7:null,overBudget:budget>0&&a.allocated>budget,percent:budget?Math.min(999,Math.round(a.allocated/budget*100)):null,byAsset,note:"Budget reserve is in "+budgetAsset+" only. "+budgetAsset+" tasks allocate against it; tasks in the other asset lock separately from the payer wallet and are not blocked by this budget. Each task locks its own escrow."}}
export function receiptText({workspace,task,tx}={}){const lines=["OrbitEscrow receipt (Stellar Testnet — no real funds)","Workspace: "+(workspace?.name||tx?.workspace||"—"),"Task: "+(task?.title||tx?.label||"—"),"Asset: "+(task?.asset||workspace?.asset||tx?.asset||"XLM")+" (verify issuer, not code only)","Amount: "+(task?.amount||tx?.amount||"—")+" "+(task?.asset||workspace?.asset||tx?.asset||"XLM"),"Lock fee: "+(task?.lockFee??"—")+" "+(task?.asset||workspace?.asset||tx?.asset||"XLM"),"Release fee: "+(task?.releaseFee??"—")+" "+(task?.asset||workspace?.asset||tx?.asset||"XLM"),"Platform fee destination (admin wallet): "+(task?.feeRecipient||tx?.feeRecipient||FEE_RECIPIENT)+" — fees allocate to the platform admin wallet, shown before signing","Freelancer net: "+(task?.netReceived??"—")+" "+(task?.asset||workspace?.asset||tx?.asset||"XLM"),"Payer: "+(task?.payer||"—"),"Freelancer: "+(task?.freelancer||"—"),"Escrow account (2-of-3): "+(task?.escrowAccount||"—"),"Legacy balance ID: "+(task?.balanceId||"—"),"Transaction: "+(tx?.hash||task?.lockTx||task?.settleTx||"—"),"Deadline: "+(task?.deadlineUnix?new Date(task.deadlineUnix*1000).toISOString():"—"),"Generated: "+new Date().toISOString()];return lines.join("\n")}
export function validateSupportTicket({subject,message}={}){if(!String(subject||"").trim())return{ok:false,error:"Add a short subject."};if(String(message||"").trim().length<10)return{ok:false,error:"Describe the issue in at least 10 characters."};return{ok:true}}
export function createSupportTicket(input,at=Date.now()){const v=validateSupportTicket(input);if(!v.ok)return v;return{ok:true,ticket:{id:"ticket_"+at,subject:String(input.subject).trim().slice(0,120),message:String(input.message).trim().slice(0,2000),wallet:input.wallet||null,status:"open",createdAt:at}}}
export function deadlineLabel(unix){if(!unix)return"—";const d=new Date(unix*1000);return d.toLocaleString()+" local · "+d.toISOString().replace("T"," ").slice(0,16)+" UTC"}
export function trustSummary(workspaces,address){let completed=0,locked=0,disputes=0;for(const ws of workspaces||[])for(const t of ws.tasks||[]){if(t.freelancer!==address&&t.payer!==address)continue;if(t.closedAs==="claimed")completed++;if((t.balanceId||t.escrowAccount)&&!t.closedAs)locked++;if(t.disputed)disputes++}return{completed,locked,disputes,label:completed?completed+" completed escrow task(s)":"New wallet — no completed escrow yet. Start with a small task."}}
export function deletionRequestText(wallet){return "OrbitEscrow data deletion request\nWallet: "+(wallet||"—")+"\nPlease delete my synced profile, chat and workspace records. I understand Stellar on-chain transactions are public and cannot be deleted, and locked escrows follow network rules."}

/* ---------- v51 profile cleanup · v50 USDC/XLM only ---------- */
export const ASSET_ORDER=["USDC","XLM"];
export function normalizeAsset(c,fallback="USDC"){const x=String(c||"").toUpperCase();return ASSET_ORDER.includes(x)?x:fallback}
export function assetOf(ws,task){return normalizeAsset(task?.asset||ws?.asset,"XLM")}
export function recommendedAsset(states={}){const u=Number(states.USDC?.balance)||0,x=Number(states.XLM?.balance)||0;if(u>0)return{asset:"USDC",reason:x>0?"You hold both — USDC keeps the dollar amount stable.":"You hold USDC, so lock USDC."};if(x>0)return{asset:"XLM",reason:"You hold XLM, so lock XLM."};return{asset:"USDC",reason:"No USDC or XLM balance found yet — fund testnet first."}}
export function feeRevenueByAsset(rows=[]){const out={USDC:{lock:0,release:0,total:0},XLM:{lock:0,release:0,total:0}};for(const r of rows){const raw=String(r.asset_code||r.asset||"XLM").toUpperCase();if(!ASSET_ORDER.includes(raw))continue;const a=raw;const amt=Number(r.amount??r.amount_xlm)||0;if(r.kind==="release")out[a].release+=amt;else out[a].lock+=amt;out[a].total+=amt}for(const a of ASSET_ORDER)for(const k of["lock","release","total"])out[a][k]=Math.round(out[a][k]*1e7)/1e7;return out}
export function trustlineState(balances,code,issuer){if(code==="XLM")return{has:true,balance:Number(balances?.find(b=>b.asset_type==="native")?.balance)||0};const b=(balances||[]).find(x=>x.asset_code===code&&x.asset_issuer===issuer);return{has:!!b,balance:b?Number(b.balance)||0:0,warning:b?"":"No trustline for "+code+" issuer "+issuer+". Add trustline first — verify issuer, not code only; anyone can issue a token with same code."}}

/* ---------- v59 Wallet send + OrbitEscrow faucet rules (pure) ---------- */
export function validateSend({to,amount,asset="USDC",from,balance,network="testnet",memo=""}={}){
 const net=networkConfig(network);
 if(!net.sendEnabled)return{ok:false,error:net.name+" send is locked until testnet proof + owner approval. Architecture is ready; no real funds can move yet."};
 if(!isStellarAddress(to||""))return{ok:false,error:"Recipient must be a valid Stellar address (starts with G, 56 characters)."};
 if(from&&to.trim()===from)return{ok:false,error:"Recipient is your own wallet. Choose a different recipient."};
 const a=validateAmount(amount);if(!a.ok)return{ok:false,error:a.error.replace(" XLM"," "+asset)};
 if(balance!==null&&balance!==undefined&&Number(a.value)>Number(balance))return{ok:false,error:"Insufficient "+asset+" balance: you have "+balance+" "+asset+", sending "+a.value+" "+asset+"." };
 if(memo&&new TextEncoder().encode(String(memo)).length>28)return{ok:false,error:"Memo is too long (28 bytes max for a Stellar text memo)."};
 return{ok:true,to:to.trim(),amount:a.value,asset:normalizeAsset(asset),network:net.id,memo:String(memo||"").trim(),networkFeeXlm:"0.00001"};
}
export function faucetClaimState({connected,hasTrustline,amount=5,lastClaimAt=0,now=Date.now(),treasuryBalance=null,configured=true,cooldownHours=24}={}){
 const amt=Number(amount);
 if(![1,2,3,4,5].includes(amt))return{ok:false,reason:"amount",label:"Choose a claim amount between 1 and 5 USDC."};
 if(!connected)return{ok:false,reason:"connect",label:"Connect Wallet first, then claim test USDC."};
 if(!hasTrustline)return{ok:false,reason:"trustline",label:"Add the USDC trustline first — the platform already asks for it before any faucet request. Verify the issuer, not the code only."};
 if(!configured)return{ok:false,reason:"setup",label:"OrbitEscrow faucet is being set up. Use the Circle faucet backup meanwhile — choose USDC + Stellar Testnet."};
 if(treasuryBalance!==null&&Number(treasuryBalance)<amt)return{ok:false,reason:"empty",label:"OrbitEscrow faucet treasury is refilling. Use the Circle faucet backup meanwhile."};
 const waitMs=cooldownHours*3600*1000-(now-(lastClaimAt||0));
 if(lastClaimAt&&waitMs>0)return{ok:false,reason:"cooldown",label:"Already claimed. Next OrbitEscrow faucet claim in about "+Math.ceil(waitMs/3600000)+" hour(s). Circle faucet remains available as backup.",retryAfterMs:waitMs};
 return{ok:true,reason:"ready",amount:amt,label:"Claim "+amt+" test USDC from the OrbitEscrow faucet."};
}
export function bottomNavItems(isOwner){const base=["overview","workspaces","wallet","notifications","profile"];return isOwner?[...base.slice(0,4),"admin","profile"]:base}

export function validateSwap({fromAsset="USDC",toAsset="XLM",amount,balance,network="testnet",slippagePct=1}={}){
 const net=networkConfig(network);
 if(!net.sendEnabled)return{ok:false,error:net.name+" swap is locked until testnet proof + owner approval. No real funds can move yet."};
 const f=normalizeAsset(fromAsset),t=normalizeAsset(toAsset);
 if(f===t)return{ok:false,error:"Choose two different assets to swap."};
 if(!["USDC","XLM"].includes(f)||!["USDC","XLM"].includes(t))return{ok:false,error:"Swap supports USDC and XLM only."};
 const a=validateAmount(amount);if(!a.ok)return{ok:false,error:a.error.replace(" XLM"," "+f)};
 if(balance!==null&&balance!==undefined&&Number(a.value)>Number(balance))return{ok:false,error:"Insufficient "+f+" balance: you have "+balance+" "+f+"."};
 const slip=Number(slippagePct);
 if(![0.5,1,2].includes(slip))return{ok:false,error:"Slippage must be 0.5%, 1% or 2%."};
 return{ok:true,fromAsset:f,toAsset:t,amount:a.value,network:net.id,slippagePct:slip,networkFeeXlm:"0.00001"};
}
export function swapQuoteMath({sendAmount,estimatedReceive,slippagePct=1}={}){
 const send=Number(sendAmount),est=Number(estimatedReceive),slip=Number(slippagePct);
 if(!(send>0)||!(est>0)||!(slip>=0))return{ok:false,error:"No liquidity quote available for this pair/amount on Stellar DEX."};
 const minReceive=est*(1-slip/100);
 return{ok:true,estimatedReceive:est.toFixed(7),minReceive:minReceive.toFixed(7),rate:(est/send).toFixed(7),slippagePct:slip};
}

// v72 form persistence + locked reconcile helpers (pure, tested)
export function formFieldKey(el,i){if(el?.type==="radio"||el?.type==="checkbox")return (el.name||el.id||"field"+i)+":"+el.value;return el?.id||el?.name||el?.dataset?.preserve||("field"+i)}
export function snapshotFormFields(fields){const out={};[...(fields||[])].forEach((el,i)=>{if(!el||el.type==="file"||el.type==="password")return;out[formFieldKey(el,i)]={value:el.value,checked:!!el.checked}});return out}
export function txRecordClientId(hash,label){return String(hash||"")+":"+String(label||"tx").toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,60)}
export function recoverLockedTask(task,proof){if(!task||!proof?.balanceId||!proof?.lockTx)return{ok:false};if(task.balanceId&&task.balanceId!==proof.balanceId)return{ok:false,error:"different-balance"};if(proof.taskClientId&&String(task.id)!==String(proof.taskClientId))return{ok:false,error:"task-identity-mismatch"};if(proof.titleIncludes&&!String(task.title||"").toLowerCase().includes(String(proof.titleIncludes).toLowerCase()))return{ok:false,error:"title-mismatch"};if(normalizeAsset(task.asset,"XLM")!==normalizeAsset(proof.asset,"XLM"))return{ok:false,error:"asset-mismatch"};const amt=Number(task.amount),pamt=Number(proof.amount);if(!pamt||!amt||Math.abs(pamt-amt)>1e-7)return{ok:false,error:"amount-mismatch"};if(!proof.payer||task.payer!==proof.payer)return{ok:false,error:"payer-mismatch"};if(!proof.freelancer||task.freelancer!==proof.freelancer)return{ok:false,error:"freelancer-mismatch"};return{ok:true,task:{...task,balanceId:proof.balanceId,lockTx:proof.lockTx,backendStatus:"locked",asset:normalizeAsset(proof.asset,"XLM"),lockFee:proof.lockFee??task.lockFee,fee:proof.lockFee??task.fee}}}
export const KNOWN_LOCK_RECOVERIES=[{titleIncludes:"Task 1",lockTx:"52af0666bdf3a13851fa61179263fa112c9fb66a4e532b8c1c741621133ca225",balanceId:"000000002f5653bb1148151ba99c3bfb8b081988a30f5b5f2302876c83e98a325bbc4b79",amount:"1",asset:"XLM",payer:"GA2JWGHNRGZV7ANDKAJ2WUJQT4HEELCVKXU35TWR6T3U2C67KPBZHZV6",freelancer:"GAI32G4X6OLEZBLKOLL2ITMNLYHTOKT4ZTOHQAIXYOWTKTPNBSLPFIWE",lockFee:0.005}];

/* ---------- v76 role/state task actions ----------
   One primary next step per person. Secondary remedies appear only
   contextually in More / Help. Enforcement is on-chain: new tasks lock
   into a 2-of-3 escrow account, so Claim exists only after the payer
   has signed the release transaction; legacy tasks keep the old path. */
export function taskActionMatrix(ws,task,viewer,nowUnix=Math.floor(Date.now()/1000),opts={}){
  const s=statusFor(task,nowUnix), ds=deliverableStatus(task).key;
  const payer=!!opts.demo||(!!viewer&&(task?.payer===viewer||isSpaceCreator(ws,viewer)));
  const freelancer=!!opts.demo||(!!viewer&&task?.freelancer===viewer);
  const admin=!!viewer&&isOwnerWallet(viewer,opts.owners||[])&&!payer&&!freelancer;
  const member=!!viewer&&isAcceptedMember(ws,viewer)&&!payer&&!freelancer;
  const role=opts.demo?"demo":payer?"payer":freelancer?"freelancer":admin?"admin":member?"member":"viewer";
  const party=payer||freelancer;
  const deadlinePassed=!!task&&nowUnix>=Number(task.deadlineUnix||0);
  const submittedAt=task?.completion?.deliveredAt||Math.max(0,...(task?.deliverables||[]).map(d=>d.at||0));
  const reviewDelay=ds==="submitted"&&submittedAt&&Date.now()-submittedAt>48*3600*1000;
  const confirmedAt=task?.completion?.payerConfirmedAt||0;
  const claimDelay=!!confirmedAt&&Date.now()-confirmedAt>24*3600*1000&&!task.closedAs;
  const disagreement=!!task?.disputed||!!task?.refundRequested||!!task?.settlement&&task.settlement.status==="pending";
  const helpEligible=party&&(ds!=="none"||deadlinePassed||disagreement||reviewDelay||claimDelay);
  const primary=[],help=[];let waiting="";
  if(task?.refundOwed){ if(freelancer)primary.push("retry-refund"); else waiting="Refund payment pending."; }
  else if(s==="draft"){
    if(payer)primary.push(task.freelancer?"lock":"assign");
    else if(freelancer)waiting="Waiting for payer to lock payment.";
    else waiting="Payment not locked yet.";
    if(payer)help.push("edit","delete","milestone");
  }else if(s==="locked"&&ds==="none"){
    if(freelancer)primary.push("submit-work");
    else if(payer)waiting="Waiting for work submission.";
    else waiting="Work in progress.";
  }else if(s==="locked"&&ds==="revision-requested"){
    if(freelancer)primary.push("submit-work");
    else if(payer)waiting="Revision requested — waiting for updated work.";
    else waiting="Revision in progress.";
  }else if(s==="locked"&&ds==="submitted"){
    if(payer)primary.push("confirm-release","request-revision");
    else if(freelancer)waiting="Submitted — waiting for payer review.";
    else waiting="Work submitted for review.";
  }else if(s==="locked"&&ds==="accepted"){
    const rel=releaseTxState(task,nowUnix);
    if(rel==="awaiting-payer-signature"||rel==="expired"){
      if(payer)primary.push("confirm-release");
      else if(freelancer)waiting=rel==="expired"?"Release signature expired — waiting for payer to sign again.":"Work confirmed — waiting for payer to sign the release.";
      else waiting="Waiting for payer release signature.";
    }else{
      if(freelancer)primary.push("claim-payment");
      else if(payer)waiting="Work confirmed — waiting for freelancer to claim.";
      else waiting="Payment released for claim.";
    }
  }else if(s==="reclaimable"){
    if(payer)primary.push("reclaim");
    else if(freelancer)waiting="Deadline passed — payer can reclaim.";
    else waiting="Deadline passed.";
  }else if(["claimed","reclaimed","refunded"].includes(s)){
    if(party||member||admin)primary.push("receipt");
    if(payer&&s==="claimed")help.push("rate");
    waiting=s==="claimed"?"Payment claimed.":s==="reclaimed"?"Payment reclaimed.":"Payment returned.";
  }
  if(helpEligible&&!task.closedAs){
    if(payer&&s==="reclaimable"&&!primary.includes("reclaim"))help.push("reclaim");
    if(payer&&s==="locked"&&!task.refundRequested)help.push("request-refund");
    if(freelancer&&task.refundRequested&&s==="locked")help.push("release-back");
    if(party&&s!=="draft")help.push(task.disputed?"clear-dispute":"dispute","settlement","appeal");
    if(party&&task.escrowAccount)help.push("copy-escrow");
    if(party&&task.balanceId&&!task.escrowAccount)help.push("copy-balance");
  }
  if(task?.cosign?.xdr&&!task.closedAs&&(party||admin||opts.demo))help.push("cosign");
  if(admin&&task?.escrowAccount)help.push("copy-escrow");
  if(admin&&task?.balanceId&&!task?.escrowAccount)help.push("copy-balance");
  return{role,state:s,deliverable:ds,primary:[...new Set(primary)],help:[...new Set(help)],waiting,deadlinePassed,reviewDelay:!!reviewDelay,claimDelay:!!claimDelay,helpEligible:!!helpEligible};
}

/* ---------- v76 approval-enforced 2-of-3 escrow accounts ----------
   New task locks create a dedicated Stellar escrow account per task.
   Signers: payer, freelancer, CS/admin — weight 1 each, thresholds
   low/med/high = 2, master weight 0. A pre-authorized deadline reclaim
   transaction (preauth_tx signer, weight 2) is stored at lock time and
   can be submitted by anyone after the deadline with no signatures.
   Release needs payer signature first (Confirm work & release stores the
   partially signed release XDR), then freelancer co-signs (Claim).
   Neither party alone can move the funds — proven on testnet
   (freelancer-alone and payer-alone both tx_bad_auth; early reclaim
   tx_too_early). Legacy claimable-balance tasks (balanceId, no
   escrowAccount) keep the old settle path and are labelled legacy. */
export const ESCROW_COPY="2-of-3 escrow account: payer + freelancer must both sign release; deadline reclaim pre-authorized.";
export const ESCROW_TX_FEE_STROOPS=1000;
export function isMultisigEscrow(task){return !!task?.escrowAccount}
export function isLegacyEscrow(task){return !!task?.balanceId&&!task?.escrowAccount}
export function escrowKind(task){return task?.escrowAccount?"multisig-2of3":task?.balanceId?"legacy-claimable":"none"}
export function taskIsLocked(task){return !!(task?.escrowAccount||task?.balanceId||task?.lockTx||["locked","reclaimable"].includes(task?.backendStatus))}
// Reserve: base reserve 0.5 XLM x (2 + subentries). Subentries = 4 signers
// (payer, freelancer, CS, preauth_tx) + 1 trustline for issued assets.
// +0.01 XLM buffer covers the escrow-source transaction fee. The reserve
// returns to the payer via accountMerge on release/reclaim/split.
export function escrowReserve(asset){
  const code=normalizeAsset(asset,"XLM");
  const subentries=4+(code==="XLM"?0:1);
  const reserve=r7((2+subentries)*0.5);
  return{asset:code,subentries,reserve,startingBalance:r7(reserve+0.01)};
}
// Operation shapes (pure descriptors; app.js builds real SDK operations
// in exactly this order — tests pin the shapes).
export function lockOpShape({asset,amount,lockFee=0}={}){
  const code=normalizeAsset(asset,"XLM");const ops=[
    {type:"setOptions",source:"escrow",signer:"payer",weight:1},
    {type:"setOptions",source:"escrow",signer:"freelancer",weight:1},
    {type:"setOptions",source:"escrow",signer:"cs",weight:1},
    {type:"setOptions",source:"escrow",signer:"preauth-reclaim",weight:2}];
  if(code!=="XLM")ops.push({type:"changeTrust",source:"escrow",asset:code});
  ops.push({type:"payment",source:"payer",destination:"escrow",asset:code,amount:r7(Number(amount))});
  ops.push({type:"setOptions",source:"escrow",masterWeight:0,lowThreshold:2,medThreshold:2,highThreshold:2});
  if(Number(lockFee)>0)ops.push({type:"payment",source:"payer",destination:"feeRecipient",asset:code,amount:r7(Number(lockFee))});
  return ops;
}
export function reclaimOpShape({asset,amount}={}){
  const code=normalizeAsset(asset,"XLM");const ops=[
    {type:"payment",source:"escrow",destination:"payer",asset:code,amount:r7(Number(amount))}];
  if(code!=="XLM")ops.push({type:"changeTrust",source:"escrow",asset:code,limit:"0"});
  ops.push({type:"accountMerge",source:"escrow",destination:"payer"});
  return ops;
}
export function releaseOpShape({asset,amount,releaseFee=0}={}){
  const code=normalizeAsset(asset,"XLM");const fee=r7(Math.min(Number(releaseFee)||0,Number(amount)||0));
  const net=r7((Number(amount)||0)-fee);const ops=[];
  if(net>0)ops.push({type:"payment",source:"escrow",destination:"freelancer",asset:code,amount:net});
  if(fee>0)ops.push({type:"payment",source:"escrow",destination:"feeRecipient",asset:code,amount:fee});
  if(code!=="XLM")ops.push({type:"changeTrust",source:"escrow",asset:code,limit:"0"});
  ops.push({type:"accountMerge",source:"escrow",destination:"payer"});
  return ops;
}
// Split/refund: freelancerShare is the gross share; release fee comes out
// of it. XLM payer share returns via accountMerge remainder (+reserve);
// USDC payer share is paid explicitly before trustline removal + merge.
export function splitOpShape({asset,amount,freelancerShare,releaseFee=0}={}){
  const code=normalizeAsset(asset,"XLM");const total=r7(Number(amount)||0);
  const share=r7(Math.max(0,Math.min(Number(freelancerShare)||0,total)));
  const fee=r7(Math.min(Number(releaseFee)||0,share));
  const net=r7(share-fee),payerShare=r7(total-share);const ops=[];
  if(net>0)ops.push({type:"payment",source:"escrow",destination:"freelancer",asset:code,amount:net});
  if(fee>0)ops.push({type:"payment",source:"escrow",destination:"feeRecipient",asset:code,amount:fee});
  if(code!=="XLM"&&payerShare>0)ops.push({type:"payment",source:"escrow",destination:"payer",asset:code,amount:payerShare});
  if(code!=="XLM")ops.push({type:"changeTrust",source:"escrow",asset:code,limit:"0"});
  ops.push({type:"accountMerge",source:"escrow",destination:"payer"});
  return{ops,freelancerShare:share,freelancerNet:net,releaseFee:fee,payerShare};
}
// Merge decorated signatures by hint (wallet may strip the first signer's
// signature when adding the second). Pure: [{hint,signature}] in/out.
export function mergeSignatureHints(existing=[],incoming=[]){
  const seen=new Map();
  for(const s of[...(existing||[]),...(incoming||[])])
    if(s&&s.hint&&!seen.has(String(s.hint)))seen.set(String(s.hint),s);
  return[...seen.values()];
}
export function releaseTxState(task,nowUnix=Math.floor(Date.now()/1000)){
  if(isLegacyEscrow(task))return"legacy";
  if(!isMultisigEscrow(task))return"none";
  if(!task.releaseTxXdr)return"awaiting-payer-signature";
  if(task.releaseTxExpiresAt&&nowUnix>=Number(task.releaseTxExpiresAt))return"expired";
  return"ready-to-claim";
}
export function escrowSigners(task,csWallet){
  return[...new Set([task?.payer,task?.freelancer,task?.escrowCs||csWallet].filter(Boolean))];
}
export function cosignState(task,viewer,csWallet){
  const c=task?.cosign||null;
  const signers=escrowSigners(task,csWallet);
  const signed=c?.signers||[];
  return{pending:!!(c&&c.xdr&&!task?.closedAs),kind:c?.kind||null,signed,
    eligible:!!viewer&&signers.includes(viewer)&&!signed.includes(viewer),
    signers,needed:2};
}
/* ---------- v77 owner Admin space delete guard ---------- */
// Hard delete is blocked on MAINNET while escrow/budget is locked;
// testnet owner delete is allowed with warning (test funds only). Deleting backend rows can never cancel a Stellar
// claimable balance, so locked spaces archive/suspend instead.
export function adminSpaceDeleteGuard(space={},tasks=[],escrows=[],opts={}){
  const ids=[space.id,space.client_id,space.clientId,space.backendId].filter(Boolean).map(String);
  const mine=r=>!ids.length||[r.workspace_id,r.workspace_client_id,r.space_id,r.workspaceId].filter(Boolean).some(v=>ids.includes(String(v)));
  const closed=s=>["claimed","reclaimed","refunded","closed","settled","cancelled"].includes(String(s||"").toLowerCase());
  const locked=[];
  for(const t of (tasks||[]).filter(mine)){
    const st=String(t.status||"").toLowerCase();
    const bal=t.balance_id||t.claimable_balance_id||t.balanceId;
    if(["locked","reclaimable"].includes(st)||(bal&&!closed(st)&&!t.closedAs&&!t.settle_tx&&!t.settleTx))
      locked.push({kind:"task",id:t.id||t.client_id||null,title:t.title||"Task",amount:t.amount??t.amount_xlm??null,asset:t.asset_code||t.asset||"XLM",status:st||"locked",balanceId:bal||null});
  }
  for(const e of (escrows||[]).filter(mine)){
    const st=String(e.status||"").toLowerCase();
    if(["locked","reclaimable","active","funded"].includes(st)&&!locked.some(x=>x.balanceId&&(x.balanceId===e.balance_id||x.balanceId===e.claimable_balance_id||x.balanceId===e.id)))
      locked.push({kind:"escrow",id:e.id||null,title:e.title||"Escrow",amount:e.amount??e.amount_xlm??null,asset:e.asset_code||e.asset||"XLM",status:st,balanceId:e.balance_id||e.claimable_balance_id||e.id||null});
  }
  const budgetBal=space.budget_balance_id||space.budgetBalanceId||space.claimable_balance_id;
  if(budgetBal&&!space.budget_reclaimed_tx&&!space.budgetReclaimedTx&&!closed(space.budget_status))
    locked.push({kind:"budget",id:space.id||null,title:"Workspace budget",amount:space.budget??null,asset:space.asset_code||space.asset||"XLM",status:"locked",balanceId:budgetBal});
  const network=String(opts.network||space.network||"testnet").toLowerCase();
  const mainnet=network==="mainnet"||network==="public";
  // Chinonso correction 2026-12-31: locked funds are undeletable on
  // MAINNET only. On testnet the owner Admin may delete any space,
  // even with locked test funds, after a clear warning. Deleting
  // records never cancels the on-chain claimable balance either way.
  return{ok:!mainnet||locked.length===0,locked,lockedCount:locked.length,network:mainnet?"mainnet":"testnet",
    warning:locked.length?(mainnet
      ?locked.length+" escrow(s) still locked on-chain. Delete is blocked on mainnet — archive or suspend instead. Locked funds stay claimable/reclaimable under Stellar rules; deleting records cannot cancel them."
      :"WARNING: "+locked.length+" escrow(s) still locked with TEST funds. Deleting removes the space records; the on-chain testnet claimable balance itself is NOT cancelled and stays claimable by the freelancer / reclaimable by the payer after deadline, but OrbitEscrow proof/task records for it will be gone."):"",
    reason:mainnet&&locked.length?locked.length+" escrow(s) still locked on-chain. Delete is blocked on mainnet.":""};
}
export const ADMIN_DELETE_CASCADE_TABLES=["appeal_messages","chat_messages","escrow_messages","deliverables","appeals","escrows","tasks","invites","workspace_members","notifications"];
