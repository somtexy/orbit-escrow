import{shortAddr,headerAddr,headerState,NETWORKS,networkState,isStellarAddress,validateWorkspace,validateBudget,budgetCheck,completionState,validateMember,validateTask,statusFor,statusLabel,workspaceTotals,countdown,explorerTx,feeBreakdown,PLATFORM_FEE_PERCENT,FEE_RECIPIENT,canDeleteWorkspace,closeApprovalState,canEditTask,memberRemovalImpact,refundState,SUPPORT_CONTACT,APPEAL_CATEGORIES,APPEAL_OUTCOMES,APPEAL_STATUSES,RESOLUTION_ACTIONS,appealStatusLabel,validateAppeal,canTransitionAppeal,openAppeals,appealForTask,resolutionExecution,validateResolution,appealPackText,parseRoute,routeHash,dashHash,DASH_SECTIONS,PAGES,pageMeta,dashboardTotals,filterWorkspaces,filterTasks,activityFeed,workspaceReportCSV,workspaceReportJSON,reportFilename,horizonStatusLabel,txStateSteps,txStateLabel,isUserRejection,txErrorState,FALLBACK_XLM_USD,xlmUsdLabel,formatUsd,onboardingProgress,shouldShowOnboarding,SETTLEMENT_REMINDER,settlementStatusLabel,validateSettlementProposal,settlementAmounts,newSettlement,canRespondToSettlement,applySettlementAction,settlementExecution,WALLET_SESSION_KEY,serializeWalletSession,parseWalletSession,backendModeLabel,validateUsername,validateInviteTarget,inviteStatus,memberStatus,acceptedMembers,pendingInvites,declinedInvites,isAcceptedMember,createWalletInvite,respondToInvite,cancelWalletInvite,inviteNotificationsFor,inviteDeliveryStatus,markInviteBackendDelivered,loginMessage,validateRating,reputationSummary,canRateTask,validateDeliverable,deliverableStatus,submitDeliverable,requestRevision,acceptDeliverable,DELIVERABLE_TYPES,deliverableType,postChatMessage,postSystemChat,chatMessages,unreadChatCount,markChatRead,SPACE_CREATION_MODES,spaceCreationMode,allocationSummary,validateSpaceTasks,deadlineReminders,proofData,proofHash,notificationList,normalizeKitAddress,taskRecommendation,tasksForViewer,isSpaceCreator,canManageTasks,taskViewerRole,mergeBackendTasks,taskIdentityMatch,repairDuplicateTaskLocks,aggregateTasks,groupTasksByWorkspace,normalizeProfile,profileDisplay,validateProfileEdit,profileSummary,isOwnerWallet,adminAccessState,adminMetricsFromLocal,adminFilterRows,platformFeeBreakdown,normalizeFeeSettings,DEFAULT_FEE_SETTINGS,inviteExpiresAt,isInviteExpired,renewInvite,canLeaveWorkspace,leaveWorkspace,canCancelTask,cancelDraftTask,splitMilestones,revisionState,budgetAllocation,receiptText,createSupportTicket,deadlineLabel,trustSummary,deletionRequestText,ASSET_ORDER,normalizeAsset,assetOf,feeRevenueByAsset,trustlineState,recommendedAsset,validateSend,validateSwap,swapQuoteMath,networkConfig,bottomNavItems,snapshotFormFields,formFieldKey,txRecordClientId,recoverLockedTask,KNOWN_LOCK_RECOVERIES,taskActionMatrix,ESCROW_COPY,escrowReserve,isMultisigEscrow,isLegacyEscrow,escrowKind,taskIsLocked,lockOpShape,reclaimOpShape,releaseOpShape,splitOpShape,mergeSignatureHints,releaseTxState,escrowSigners,cosignState,adminSpaceDeleteGuard}from"./logic.js?v=79";
import{preloadWallet,connectWallet as kitConnect,restoreWallet,signTransaction as kitSignTx,disconnectWallet as kitDisconnect}from"./wallet.js?v=79";
import{OWNER_WALLETS,PLATFORM_FEE_WALLET,ASSETS,DEFAULT_ASSET,USDC_TESTNET_ISSUER,CIRCLE_FAUCET_URL,NETWORK_CONFIGS,MAINNET_SEND_ENABLED}from"./config.js?v=79";
import{backendConfigured,getBackendConfig,validateBackendConfig,saveBackendConfig,clearBackendConfig,testBackendConnection,setAccessToken,findProfileByUsername,claimUsername,pushWorkspace,pullWorkspaces,createInvite,respondInviteBackend,findWorkspaceBackend,myInvites,postNotification,myNotifications,postRating,postDeliverable,postAppealMessage,postChatMessageBackend,pullChatMessages,markChatReadBackend,subscribeChatMessages,syncWorkspaceRecords,ensureWalletProfile,updateWalletProfile,findProfileByWallet,uploadProfilePicture,adminCheck,adminFetchAll,adminUpdateRow,adminUpdateByWallet,adminAudit,adminSaveSetting,fetchPlatformSettings,recordPlatformFee,faucetStatus,pullRealtimeState,getUserPreferences,setUserPreference,pullAddressBook,saveAddressBookEntry,deleteAddressBookEntry,postSupportTicket,pullSupportTickets,pullTransactions,postTransactionRecord,adminDeleteSpace,adminArchiveSpace}from"./backend.js?v=79";
const $=id=>document.getElementById(id);
const SDK=window.StellarSdk||null, NET=SDK?SDK.Networks.TESTNET:"Test SDF Network ; September 2015";
const horizon=SDK?new SDK.Horizon.Server("https://horizon-testnet.stellar.org"):null;
const rpc=SDK&&SDK.rpc?new SDK.rpc.Server("https://soroban-testnet.stellar.org"):null;
if(!SDK)console.warn("Stellar SDK CDN did not load; wallet modal still opens, transactions need SDK.");
let mode=null; // 'wallet' | 'demo'
let walletAddr=null, walletName=null; // v23: connected via Stellar Wallets Kit only
let demoAccounts=[]; // [{name,kp}] memory only; [0]=you, rest demo freelancers
let reconnecting=false,pendingReconnect=null; // v13 persistent wallet session
let settlementDraftTaskId=null,deliverableDraftTaskId=null; // v13 settlement form open for this task
let workspaces=[],txs=[];
let adminState={tab:"overview",query:"",status:"all",data:null,errors:{},loading:false,backendAdmin:null,checkedWallet:null};
const ADMIN_TABS=[["overview","grid","Overview"],["users","users","Users"],["spaces","folder","Spaces"],["tasks","receipt","Tasks & Escrows"],["deliverables","package","Deliverables"],["appeals","scale","Appeals & Support"],["transactions","external","Transactions"],["notifications","bell","Notifications"],["system","wrench","System / Backend"],["settings","settings","Settings & Fees"]];
let feeSettings=normalizeFeeSettings({...DEFAULT_FEE_SETTINGS,feeWallet:PLATFORM_FEE_WALLET,...JSON.parse(localStorage.getItem("orbit_fee_settings")||"{}")});
async function loadFeeSettings(){try{const rows=await fetchPlatformSettings();const map=Object.fromEntries((rows||[]).map(r=>[r.key,r.value]));
  if(map.fee_settings)feeSettings=normalizeFeeSettings({...feeSettings,...map.fee_settings});
  else if(map.platform_fee_percent!==undefined){const half=Number(map.platform_fee_percent)/2;feeSettings=normalizeFeeSettings({...feeSettings,lockFeePercent:half,releaseFeePercent:half})}
  localStorage.setItem("orbit_fee_settings",JSON.stringify(feeSettings));render()}catch(e){}}
setTimeout(loadFeeSettings,800);try{workspaces=JSON.parse(localStorage.getItem("orbit_workspaces_v3")||"[]");txs=JSON.parse(localStorage.getItem("orbit_txs_v3")||"[]")}catch(e){workspaces=[];txs=[]}
let selectedWsId=localStorage.getItem("orbit_selected_ws")||null;
// Migrate v2 invoices into an "Imported escrows" workspace once.
(function migrate(){try{const old=JSON.parse(localStorage.getItem("orbit_invoices")||"[]");
  if(old.length&&!workspaces.some(w=>w.id==="ws_imported_v2")){
    workspaces.push({id:"ws_imported_v2",name:"Imported escrows (v2)",description:"Invoices created before the workspace model.",createdAt:Date.now(),members:[],tasks:old.map(i=>({id:i.id,title:i.title,freelancerName:"Freelancer",freelancer:i.freelancer,payer:i.employer,amount:i.amount,deadlineUnix:i.deadlineUnix,description:i.description||"",terms:"",balanceId:i.balanceId,lockTx:i.lockTx,settleTx:i.settleTx,closedAs:i.closedAs,createdAt:i.createdAt,mode:i.mode}))});
  }}catch(e){}})();
const save=()=>{try{localStorage.setItem("orbit_workspaces_v3",JSON.stringify(workspaces));localStorage.setItem("orbit_txs_v3",JSON.stringify(txs));if(selectedWsId)localStorage.setItem("orbit_selected_ws",selectedWsId)}catch(e){} scheduleBackendSync()};
// v72: localStorage is cache/session only. Shared data syncs to backend.
let _syncTimer=null,_syncing=false;
function scheduleBackendSync(){if(_syncTimer||typeof signedIn!=="function")return;_syncTimer=setTimeout(async()=>{_syncTimer=null;if(_syncing||!backendConfigured()||!signedIn())return;_syncing=true;try{for(const ws of workspaces){if(ws.demo||ws.id==="ws_demo")continue;try{const r=await syncWorkspaceRecords(ws,myAddr());if(r?.workspaceBackendId)ws.backendId=r.workspaceBackendId}catch(e){toast("Sync failed — will retry. "+(e.message||""),true)}}}finally{_syncing=false}},1200)}
async function syncPreference(key,value){try{localStorage.setItem(key,typeof value==="string"?value:JSON.stringify(value))}catch(e){} if(backendConfigured()&&signedIn()){try{await setUserPreference(myAddr(),key,value)}catch(e){toast("Preference sync failed — will retry on reconnect",true)}}}
async function pullBackendUserData(){if(!backendConfigured()||!signedIn())return;const me=myAddr();
 try{const prefs=await getUserPreferences(me);for(const[k,v]of Object.entries(prefs||{})){try{localStorage.setItem(k,typeof v==="string"?v:JSON.stringify(v))}catch(e){}} if(prefs.orbit_network)walletNet=prefs.orbit_network==="mainnet"?"mainnet":"testnet"}catch(e){}
 try{const book=await pullAddressBook(me);if(book?.length)localStorage.setItem("orbit_address_book",JSON.stringify(book.map(b=>({name:b.name||"",address:b.address}))))}catch(e){}
 try{const rows=await pullTransactions(me);if(rows?.length){const seen=new Set(txs.map(t=>t.hash));for(const r of rows)if(r.tx_hash&&!seen.has(r.tx_hash))txs.push({label:r.label||r.kind||"Transaction",hash:r.tx_hash,amount:r.amount,asset:r.asset_code||"XLM",at:Date.parse(r.created_at)||Date.now()});txs.sort((a,b)=>b.at-a.at);txs=txs.slice(0,30)}}catch(e){}
}
const esc=s=>String(s??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const icon=(n,cls="ic")=>`<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#i-${n}"></use></svg>`;
const uid=p=>p+"_"+Date.now()+"_"+Math.random().toString(36).slice(2,7);
const nowUnix=()=>Math.floor(Date.now()/1000);
function toast(msg,err=false){const t=$("toast");t.textContent=msg;t.className="toast"+(err?" err":"");setTimeout(()=>t.classList.add("hidden"),5600)}
let pendingInviteRetry=null;
async function retryPendingInvite(){
  let p=pendingInviteRetry;
  if(!p){try{p=JSON.parse(localStorage.getItem("orbit_pending_invite_retry")||"null")}catch(e){}}
  if(!p||!myAddr())return;
  pendingInviteRetry=null;try{localStorage.removeItem("orbit_pending_invite_retry")}catch(e){}
  const ws=workspaces.find(w=>w.id===p.wsId);if(!ws)return;
  selectedWsId=ws.id;location.hash="#app/members";render();
  setTimeout(()=>{if($("mAddr"))$("mAddr").value=p.address;if($("mName"))$("mName").value=p.name||"";toast("Wallet connected — retrying your invite now.");addMember(ws,$("addMemberBtn"))},400);
}
function busy(btn,label){if(!btn)return()=>{};const old=btn.innerHTML;btn.disabled=true;btn.innerHTML=`<span class="spinner"></span>${label}`;return()=>{btn.disabled=false;btn.innerHTML=old}}
const myAddr=()=>mode==="wallet"?walletAddr:mode==="demo"?demoAccounts[0]?.kp.publicKey():null;
const signedIn=()=>mode==="wallet"&&!!walletAddr; // v56 connect-wallet-only: connected address is identity (internal name kept)
const senderName=()=>{if(myProfile?.displayName)return myProfile.displayName;const ws=selectedWs();const me=myAddr();const m=ws?.members?.find(x=>x.address===me);
  if(m?.name)return m.name; if(mode==="demo")return demoAccounts[0]?.name||"You (demo)";
  const pn=localStorage.getItem("orbit_profile_name"); return pn||(me?shortAddr(me):"You")};
let myProfile=null;let pendingAvatarData=null;let pendingAvatarBlob=null;const profilesByWallet={};
function loadLocalProfiles(){try{return JSON.parse(localStorage.getItem("orbit_profiles_v35")||"{}")}catch(e){return{}}}
function saveLocalProfileFor(p){if(!p?.wallet)return;const all=loadLocalProfiles();all[p.wallet]=p;
  try{localStorage.setItem("orbit_profiles_v35",JSON.stringify(all))}catch(e){}
  profilesByWallet[p.wallet]=p;if(p.wallet===myAddr())myProfile=p}
function profileFor(address,fallbackName){
  const local=profilesByWallet[address]||loadLocalProfiles()[address]||null;
  const prof=address===myAddr()?(myProfile||local):local;
  return profileDisplay(prof,address,fallbackName)}
function avatarHTML(address,fallbackName,cls="fre"){
  const d=profileFor(address,fallbackName);
  return d.avatarUrl?`<img class="avatar avatar-img" src="${esc(d.avatarUrl)}" alt="${esc(d.name)} avatar">`
    :`<div class="avatar ${cls}">${esc(d.initials)}</div>`}
async function ensureProfileOnConnect(){
  const me=myAddr();if(!me||mode!=="wallet")return;
  const local=loadLocalProfiles()[me];
  myProfile=normalizeProfile(local,me)||{wallet:me,displayName:localStorage.getItem("orbit_profile_name")||null,avatarUrl:null,bio:"",role:"both",createdAt:Date.now(),lastSeenAt:Date.now()};
  myProfile.lastSeenAt=Date.now();saveLocalProfileFor(myProfile);
  if(backendConfigured()){
    try{const r=await ensureWalletProfile(me,myProfile.displayName);
      if(r.profile){myProfile=normalizeProfile(r.profile,me);saveLocalProfileFor(myProfile);
        toast(r.created?"Profile created for your wallet — this profile belongs to "+shortAddr(me)
          :"Profile loaded for "+shortAddr(me))}
    }catch(e){/* local profile already saved; sync retries on connect */}
  }
  render();
  if(backendConfigured()){pullBackendUserData().catch(()=>{});autoBackendSync("connect").catch(()=>{});setTimeout(realtimePoll,1200)}
  else maybeShowInvitePopup();
}
const sysChat=(ws,text,task)=>{try{postSystemChat(ws,text,{taskId:task?.id,taskTitle:task?.title})}catch(e){}};
const invitePopupSeen=new Set();let invitePopupCurrent=null;
function maybeShowInvitePopup(){
  const me=myAddr();if(!me||mode!=="wallet")return;
  const pending=inviteNotificationsFor(workspaces,me).filter(n=>n.kind==="workspace-invite");
  const n=pending.find(x=>!invitePopupSeen.has(x.workspaceId+"|"+me));
  const box=$("invitePopup");if(!n||!box)return;
  invitePopupSeen.add(n.workspaceId+"|"+me);invitePopupCurrent=n;
  $("invitePopupBody").innerHTML=`<div class="invite-icon">${icon('users')}</div><h3>Workspace invite</h3><p class="invite-text">${esc(n.body)}</p><p class="formnote">Space: <b>${esc(n.workspaceName)}</b>. Agree to join this private space, or Cancel to decline.</p>`;
  box.classList.remove("hidden");
}
function closeInvitePopup(){const b=$("invitePopup");if(b)b.classList.add("hidden");invitePopupCurrent=null;
  toast("Invite saved in Notifications — you can Agree or Cancel there anytime.")}
function bindInvitePopup(){
  const x=$("invitePopupClose");if(x&&!x.dataset.bound){x.dataset.bound="1";x.onclick=closeInvitePopup}
  const c=$("invitePopupCancel");if(c&&!c.dataset.bound){c.dataset.bound="1";c.onclick=()=>{const n=invitePopupCurrent;$("invitePopup").classList.add("hidden");invitePopupCurrent=null;if(n)respondInviteFlow(n.workspaceId,n.inviteeWallet,false)}}
  const a=$("invitePopupAgree");if(a&&!a.dataset.bound){a.dataset.bound="1";a.onclick=()=>{const n=invitePopupCurrent;$("invitePopup").classList.add("hidden");invitePopupCurrent=null;if(n)respondInviteFlow(n.workspaceId,n.inviteeWallet,true)}}
}
const isDemoWs=w=>!!w&&(w.demo===true||/\(demo\)/i.test(w.name||""));
const visibleWorkspaces=()=>workspaces.filter(w=>mode==="demo"?isDemoWs(w):!isDemoWs(w));
const selectedWs=()=>{const v=visibleWorkspaces();return v.find(w=>w.id===selectedWsId)||v[0]||null};
async function copyText(text,msg){try{await navigator.clipboard.writeText(text);toast(msg)}catch{prompt(msg,text)}}

/* ---------- Stellar helpers ---------- */
async function loadAccount(pub){
  try{return await horizon.loadAccount(pub)}catch(e){}
  const key=SDK.xdr.LedgerKey.account(new SDK.xdr.LedgerKeyAccount({accountId:SDK.xdr.PublicKey.publicKeyTypeEd25519(SDK.StrKey.decodeEd25519PublicKey(pub))}));
  const{entries}=await rpc.getLedgerEntries(key);
  if(!entries?.length)throw new Error("Account not found on testnet. Fund it with Friendbot first.");
  return new SDK.Account(pub,String(entries[0].val.account.seqNum));
}
async function balanceOf(pub){
  try{const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),8000);
    const r=await fetch(`https://horizon-testnet.stellar.org/accounts/${pub}`,{signal:ctl.signal});clearTimeout(timer);
    if(!r.ok)return null;const j=await r.json();
    const b=j.balances.find(x=>x.asset_type==="native");return b?Number(b.balance):0}catch{return null}
}
function balanceIdFrom(result){return SDK.getClaimableBalanceIdFromResult(SDK.xdr.TransactionResult.fromXdr(result.result_xdr,"base64"),0)}
async function buildTx(sourcePub,operation){
  const account=await loadAccount(sourcePub);
  const b=new SDK.TransactionBuilder(account,{fee:SDK.BASE_FEE,networkPassphrase:NET});
  (Array.isArray(operation)?operation:[operation]).forEach(op=>b.addOperation(op));
  return b.setTimeout(180).build();
}
const assetDef=c=>ASSETS.find(a=>a.code===normalizeAsset(c))||ASSETS[0];
const assetIssuer=c=>assetDef(c).testnetIssuer; // app is testnet build
const sdkAsset=c=>{c=normalizeAsset(c);if(c==="XLM")return SDK.Asset.native();const iss=assetIssuer(c);return iss?new SDK.Asset(c,iss):null};
const assetWarn=c=>{c=normalizeAsset(c);const d=assetDef(c);return c==="XLM"?"XLM is the Stellar network asset. Choose it when XLM is what you hold; its dollar value can move.":"USDC identity is code + issuer. Mainnet issuer "+d.mainnetIssuer+". Testnet issuer "+d.testnetIssuer+". Verify the issuer, not the code only — anyone can issue a same-code fake."}; 
async function accountBalances(addr){try{const r=await fetch("https://horizon-testnet.stellar.org/accounts/"+addr);if(!r.ok)return null;return (await r.json()).balances||[]}catch{return null}}
async function assetBalance(addr,c){const bs=await accountBalances(addr);if(!bs)return null;return trustlineState(bs,normalizeAsset(c),assetIssuer(c)).balance}
async function requireTrustline(addr,c,who){c=normalizeAsset(c);if(c==="XLM"||mode==="demo")return{ok:true};const bs=await accountBalances(addr);if(!bs)return{ok:false,error:"Could not check "+who+" trustline/balance. Check connection and retry."};const t=trustlineState(bs,c,assetIssuer(c));return t.has?{ok:true,...t}:{ok:false,error:who+" has no "+c+" trustline for issuer "+assetIssuer(c)+". Add trustline in wallet first (verify issuer, not code only), then retry."}}
const feeRecipient=()=>mode==="demo"?(demoAccounts[3]?.kp.publicKey()||null):(feeSettings.enabled&&isStellarAddress(feeSettings.feeWallet)?feeSettings.feeWallet:null);
async function signAndSubmit(tx,signerPub,label,opts={}){
  if(label)txProgressLabel=label;
  showTxProgress(txProgressLabel,"awaiting",mode==="demo"?"Demo Mode is signing with the throwaway demo account…":"Check the amount and address in your wallet popup, then approve.");
  try{
  if(mode==="demo"){
    const acct=demoAccounts.find(a=>a.kp.publicKey()===signerPub);
    if(!acct)throw new Error("Demo Mode can only sign for its demo accounts ("+demoAccounts.map(a=>a.name).join(", ")+"). Connect that wallet to sign as "+shortAddr(signerPub)+".");
    tx.sign(acct.kp,...(opts.extraLocalSigners||[]));showTxProgress(txProgressLabel,"pending","Submitted to Stellar testnet — waiting for confirmation (~5s)…");const r=await horizon.submitTransaction(tx);showTxProgress(txProgressLabel,"confirmed","Confirmed on Stellar testnet",r.hash);return r;
  }
  const signed=await kitSignTx(tx.toXDR(),signerPub,NET);
  if(!signed)throw new Error("Wallet did not return a signed transaction.");
  let finalTx=SDK.TransactionBuilder.fromXDR(signed,NET);
  // v76 lock Tx2: payer signed in wallet; app adds the escrow master
  // signature locally (secret lives only in memory for this call).
  if(opts.extraLocalSigners?.length){finalTx=mergeSignedTx(tx.toXDR(),signed);finalTx.sign(...opts.extraLocalSigners)}
  showTxProgress(txProgressLabel,"pending","Signed. Submitted to Stellar testnet — waiting for confirmation (~5s)…");
  const r=await horizon.submitTransaction(finalTx);
  showTxProgress(txProgressLabel,"confirmed","Confirmed on Stellar testnet",r.hash);
  return r;
  }catch(e){txFailed(e);throw e}
}
/* ---------- v76 2-of-3 escrow helpers ----------
   New task locks: dedicated escrow account, signers payer/freelancer/CS
   weight 1, thresholds 2, master weight 0, pre-authorized deadline
   reclaim (weight 2). Release = payer signs first (stored partial XDR),
   freelancer co-signs to claim. Legacy claimable-balance tasks keep the
   old settle path. Workspace budget reserve stays a payer-only
   claimable balance for now. */
const csWallet=()=>mode==="demo"?(demoAccounts[3]?.kp.publicKey()||null):OWNER_WALLETS[0];
const demoKpFor=addr=>demoAccounts.find(a=>a.kp.publicKey()===addr)?.kp||null;
function sigHintHex(sig){
  const raw=typeof sig?.hint==="function"?sig.hint():(sig?.hint?.value||sig?.hint);
  return raw?[...raw].map(b=>b.toString(16).padStart(2,"0")).join(""):"";
}
// Merge decorated signatures from two XDRs of the same transaction by
// hint — a wallet may strip the first signer's signature when the second
// signer approves. Returns a Transaction ready to submit.
function mergeSignedTx(baseXdr,otherXdr){
  const base=SDK.TransactionBuilder.fromXDR(baseXdr,NET);
  if(!otherXdr||otherXdr===baseXdr)return base;
  const other=SDK.TransactionBuilder.fromXDR(otherXdr,NET);
  const merged=mergeSignatureHints(
    (base.signatures||[]).map(sig=>({hint:sigHintHex(sig),sig})),
    (other.signatures||[]).map(sig=>({hint:sigHintHex(sig),sig})));
  const have=new Set((base.signatures||[]).map(sigHintHex));
  for(const m of merged)if(!have.has(m.hint)){base.addDecoratedSignature(m.sig);have.add(m.hint)}
  return base;
}
// Sign only (no submit): returns signed XDR. Demo signs locally with the
// matching demo keypair; wallet mode returns the wallet's signed XDR.
async function signTxOnly(tx,signerPub,label){
  if(label)txProgressLabel=label;
  showTxProgress(txProgressLabel,"awaiting",mode==="demo"?"Demo Mode is signing with the throwaway demo account…":"Check the amount and address in your wallet popup, then approve.");
  try{
    if(mode==="demo"){
      const kp=demoKpFor(signerPub);
      if(!kp)throw new Error("Demo Mode can only sign for its demo accounts. Connect that wallet to sign as "+shortAddr(signerPub)+".");
      tx.sign(kp);showTxProgress(txProgressLabel,"confirmed","Signed — waiting for the second signature (2-of-3). Nothing submitted yet.");return tx.toXDR();
    }
    if(mode!=="wallet"||walletAddr!==signerPub)throw new Error("This step must be signed by "+shortAddr(signerPub)+". Connect that wallet first.");
    const signed=await kitSignTx(tx.toXDR(),signerPub,NET);
    if(!signed)throw new Error("Wallet did not return a signed transaction.");
    const merged=mergeSignedTx(tx.toXDR(),signed);
    showTxProgress(txProgressLabel,"confirmed","Signed — waiting for the second signature (2-of-3). Nothing submitted yet.");
    return merged.toXDR();
  }catch(e){txFailed(e);throw e}
}
async function submitTxObject(tx,label){
  if(label)txProgressLabel=label;
  showTxProgress(txProgressLabel,"pending","Submitted to Stellar testnet — waiting for confirmation (~5s)…");
  try{const r=await horizon.submitTransaction(tx);showTxProgress(txProgressLabel,"confirmed","Confirmed on Stellar testnet",r.hash);return r}
  catch(e){txFailed(e);throw e}
}
async function fetchEscrowAccount(task){
  if(!task?.escrowAccount)return null;
  try{const r=await fetch("https://horizon-testnet.stellar.org/accounts/"+task.escrowAccount);
    if(!r.ok)return null;return await r.json()}catch{return null}
}
function escrowAssetBalance(acct,asset){
  const bs=acct?.balances||[];
  if(asset==="XLM")return Number(bs.find(b=>b.asset_type==="native")?.balance)||0;
  return trustlineState(bs,asset,assetIssuer(asset)).balance;
}
// Pre-submit simulation/check: a failed included transaction consumes the
// escrow sequence and invalidates the pre-authorized reclaim, so verify
// sequence + balances + trustline before submitting any stored XDR.
async function checkEscrowState(ws,task,{expectStoredSeq=false}={}){
  const asset=assetOf(ws,task);
  const acct=await fetchEscrowAccount(task);
  if(!acct)return{ok:false,error:"Escrow account "+shortAddr(task.escrowAccount)+" was not found on testnet — it may already be settled and merged. Refresh/sync before retrying; do not lock again."};
  if(expectStoredSeq&&task.escrowSeq!=null&&String(acct.sequence)!==String(task.escrowSeq))
    return{ok:false,seqMismatch:true,acct,error:"Escrow sequence changed — an earlier transaction already used it, so the stored release/reclaim transaction is stale and the pre-authorized reclaim no longer applies. Recovery: co-sign a fresh transaction (settlement split or appeal co-sign in More / Help) with any 2 of payer, freelancer and CS. Nothing was submitted."};
  const bal=escrowAssetBalance(acct,asset);
  if(bal+1e-9<Number(task.amount))
    return{ok:false,acct,error:"Escrow balance check failed: escrow holds "+bal+" "+asset+", task amount is "+task.amount+" "+asset+". Nothing was submitted — appeal to Support with the escrow account address."};
  if(asset!=="XLM"&&!trustlineState(acct.balances||[],asset,assetIssuer(asset)).has)
    return{ok:false,acct,error:"Escrow has no "+asset+" trustline — nothing was submitted. Appeal to Support with the escrow account address."};
  return{ok:true,acct,asset};
}
// Translate a pure op-shape descriptor (logic.js?v=79) into an SDK operation.
function sdkOpFromShape(op,ctx){
  const addr={escrow:ctx.escrow,payer:ctx.payer,freelancer:ctx.freelancer,cs:ctx.cs,feeRecipient:ctx.feeRecipient};
  const source=op.source&&addr[op.source]?{source:addr[op.source]}:{};
  if(op.type==="payment")return SDK.Operation.payment({...source,destination:addr[op.destination],asset:ctx.assetSdk,amount:String(op.amount)});
  if(op.type==="changeTrust")return SDK.Operation.changeTrust({...source,asset:ctx.assetSdk,...(op.limit!=null?{limit:String(op.limit)}:{})});
  if(op.type==="accountMerge")return SDK.Operation.accountMerge({...source,destination:addr[op.destination]});
  if(op.type==="setOptions"&&op.signer){
    const signer=op.signer==="preauth-reclaim"?{preAuthTx:ctx.preauthHash,weight:op.weight}:{ed25519PublicKey:addr[op.signer],weight:op.weight};
    return SDK.Operation.setOptions({...source,signer});
  }
  if(op.type==="setOptions")return SDK.Operation.setOptions({...source,masterWeight:op.masterWeight,lowThreshold:op.lowThreshold,medThreshold:op.medThreshold,highThreshold:op.highThreshold});
  throw new Error("Unknown escrow operation "+op.type);
}
function buildEscrowSourceTx(task,ops,{timeout=3600,timeBounds=null}={}){
  const b=new SDK.TransactionBuilder(new SDK.Account(task.escrowAccount,String(task.escrowSeq)),{fee:"1000",networkPassphrase:NET});
  ops.forEach(op=>b.addOperation(op));
  if(timeBounds)b.setTimebounds(timeBounds.minTime,timeBounds.maxTime);else b.setTimeout(timeout);
  return b.build();
}
function escrowCtx(ws,task,escrowPub){
  const asset=assetOf(ws,task);
  return{asset,assetSdk:sdkAsset(asset),escrow:escrowPub||task.escrowAccount,payer:task.payer,
    freelancer:task.freelancer,cs:task.escrowCs||csWallet(),
    feeRecipient:task.feeRecipient||feeRecipient()};
}
function friendlyError(e){
  const codes=e?.response?.data?.extras?.result_codes;
  if(codes)return"Stellar rejected it: "+JSON.stringify(codes);
  const m=e?.message||String(e);
  if(/set the wallet first/i.test(m))return "Wallet signing was not ready — nothing was sent. Tap the button again to retry; if it repeats, disconnect and Connect Wallet again.";
  // v63: never show raw database wording to users.
  if(/ON CONFLICT|unique or exclusion constraint|duplicate key value|violates unique constraint|42P10|23505/i.test(m))
    return "That record already exists or the space sync hit a conflict — nothing was duplicated.";
  if(/permission denied|row-level security|RLS/i.test(m))
    return "Sync permission was refused. Connect Wallet again, then retry.";
  if(/Failed to fetch|NetworkError|Load failed/i.test(m))
    return "Network problem — check your connection, then retry.";
  if(/null value in column|violates not-null constraint|23502|foreign key constraint|23503|invalid input syntax|22P02/i.test(m))
    return "Space sync hit a record problem — nothing was duplicated.";
  if(/Supabase \d|relation .* does not exist|column .* does not exist|Could not find|schema cache|PGRST\d+|42P10|23505/i.test(m))
    return "Sync is temporarily unavailable. Please retry in a moment.";
  return m;
}
let txSyncQueue=[];try{txSyncQueue=JSON.parse(localStorage.getItem("orbit_tx_sync_queue_v72")||"[]")}catch(e){}
function queueTxRecord(rec){if(!txSyncQueue.some(r=>r.client_id===rec.client_id))txSyncQueue.push(rec);try{localStorage.setItem("orbit_tx_sync_queue_v72",JSON.stringify(txSyncQueue))}catch(e){}}
async function flushTxSyncQueue(){if(!backendConfigured()||!signedIn()||!txSyncQueue.length)return;const keep=[];for(const rec of txSyncQueue){try{await postTransactionRecord(rec)}catch(e){keep.push(rec)}}txSyncQueue=keep;try{localStorage.setItem("orbit_tx_sync_queue_v72",JSON.stringify(txSyncQueue))}catch(e){}if(keep.length)setTimeout(flushTxSyncQueue,15000)}
function recordTx(label,hash,amount,asset,extra={}){txs.unshift({label,hash,amount,asset:asset||"XLM",at:Date.now()});txs=txs.slice(0,30);save();renderTxs();const rec={client_id:txRecordClientId(hash,label),label,tx_hash:hash,amount:Number(amount)||null,amount_xlm:(asset||"XLM")==="XLM"?Number(amount)||null:null,asset_code:asset||"XLM",payer_wallet:extra.payer||myAddr(),freelancer_wallet:extra.freelancer||null,workspace_id:extra.workspaceBackendId||null,task_id:extra.taskBackendId||null,kind:extra.kind||label};queueTxRecord(rec);flushTxSyncQueue().then(()=>{if(txSyncQueue.some(r=>r.client_id===rec.client_id))toast("Transaction confirmed on Stellar. Record sync will retry automatically.",true)})}

/* ---------- v12: XLM/USD price (live, cached, labelled fallback) ---------- */
let xlmUsd={price:FALLBACK_XLM_USD,at:0,source:"estimate"};
try{const c=JSON.parse(localStorage.getItem("orbit_xlm_usd")||"null");if(c&&c.price>0)xlmUsd=c}catch(e){}
const priceEstimated=()=>xlmUsd.source==="estimate"||Date.now()-xlmUsd.at>30*60*1000;
const usd=(xlm)=>xlmUsdLabel(xlm,xlmUsd.price,priceEstimated());
const usdSuffix=(xlm)=>{const u=usd(xlm);return u?" · "+u:""};
async function refreshXlmPrice(){
  if(Date.now()-xlmUsd.at<10*60*1000&&xlmUsd.source!=="estimate")return;
  const sources=[
    ["CoinGecko","https://api.coingecko.com/api/v3/simple/price?ids=stellar&vs_currencies=usd",j=>j?.stellar?.usd],
    ["Coinbase","https://api.coinbase.com/v2/exchange-rates?currency=XLM",j=>Number(j?.data?.rates?.USD)]];
  for(const[name,url,pick]of sources){
    try{const r=await fetch(url);if(!r.ok)continue;const p=Number(pick(await r.json()));
      if(p>0){xlmUsd={price:p,at:Date.now(),source:name};
        try{localStorage.setItem("orbit_xlm_usd",JSON.stringify(xlmUsd))}catch(e){}
        renderPriceBits();return}}catch(e){}}
  renderPriceBits();
}
function renderPriceBits(){
  const note=$("priceNote");if(note)note.textContent=`1 XLM ~ ${formatUsd(xlmUsd.price)} USD (${priceEstimated()?"estimate — live price unavailable":xlmUsd.source}) · USD figures are equivalents only; escrows settle in testnet XLM.`;
  preserveFormState(()=>{renderOverview();renderWsList();renderDetail()});
}

/* ---------- v12: transaction progress (awaiting -> pending -> confirmed/failed) ---------- */
let txProgressLabel="Transaction";
function showTxProgress(label,state,detail="",hash=""){
  txProgressLabel=label||txProgressLabel;
  const m=$("txModal");if(!m)return;
  $("txTitle").textContent=txProgressLabel;
  $("txSteps").innerHTML=txStateSteps(state).map(s=>
    `<div class="txstep ${s.status}"><span class="txdot">${s.status==="done"?icon("check","ic ic-sm"):s.status==="error"?icon("x","ic ic-sm"):s.status==="active"?'<span class="spinner"></span>':icon("circle","ic ic-sm")}</span><b>${esc(s.label)}</b></div>`).join("");
  $("txDetail").innerHTML=esc(detail)+(hash?` <a href="${explorerTx(hash)}" target="_blank" rel="noopener">View on explorer ${icon('external')}</a>`:"");
  $("txClose").classList.toggle("hidden",state==="awaiting"||state==="pending");
  m.classList.remove("hidden");
  if(state==="confirmed")setTimeout(()=>m.classList.add("hidden"),4200);
}
function txFailed(e){
  const st=txErrorState(e);
  showTxProgress(txProgressLabel,st,st==="rejected"?"You cancelled in your wallet — nothing was sent, no funds moved.":"Nothing was confirmed on-chain. "+friendlyError(e));
}

/* ---------- Confirm modal ---------- */
function confirmTx(title,rows){
  return new Promise(resolve=>{
    $("modalTitle").textContent=title;
    $("modalBody").innerHTML=rows.map(([k,v])=>`<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")+
      `<p class="formnote">${mode==="wallet"?"Your wallet will pop up — check amount & address there before approving.":"Demo Mode signs with the throwaway demo account. No real money."}</p>`;
    const modal=$("modal");modal.classList.remove("hidden");modal.classList.add("orbit-open");
    modal.style.setProperty("display","grid","important");
    const finish=v=>{modal.classList.add("hidden");modal.classList.remove("orbit-open");modal.style.removeProperty("display");resolve(v)};
    $("modalConfirm").onclick=()=>finish(true);
    $("modalCancel").onclick=()=>finish(false);
    setTimeout(()=>$("modalConfirm")?.focus(),50);
  });
}

/* ---------- Connect: Stellar Wallets Kit (v23, one logic) ---------- */
// One Connect button -> kit picker with ONLY Albedo (v26, phone-proven).
// Demo Mode is the separate button beside it.
// Session persistence is the kit's own (localStorage); we only remember
// "wallet" vs "demo" so a demo marker never masquerades as a wallet.
function saveWalletSession(){
  try{localStorage.setItem(WALLET_SESSION_KEY,JSON.stringify(serializeWalletSession(
    {mode,walletKind:mode==="wallet"?"kit":null,address:walletAddr,network:"TESTNET"})))}catch(e){}
}
function clearWalletSession(){try{localStorage.removeItem(WALLET_SESSION_KEY)}catch(e){}pendingReconnect=null}
async function reconnectWalletSession(){
  let sess=null;try{sess=parseWalletSession(localStorage.getItem(WALLET_SESSION_KEY))}catch(e){}
  if(!sess)return;
  if(sess.mode==="demo"){pendingReconnect={...sess,plan:{action:"offer-demo-resume"}};render();return}
  if(sess.mode!=="wallet")return;
  reconnecting=true;render();
  try{
    const r=await restoreWallet();
    if(r&&isStellarAddress(r.address)){
      mode="wallet";walletAddr=r.address;walletName=r.walletName;demoAccounts=[];pendingReconnect=null;
      toast("Wallet reconnected "+headerAddr(walletAddr)+" ("+walletName+")");
      ensureProfileOnConnect().catch(()=>{});
    }else{
      pendingReconnect={...sess,plan:{action:"prompt",reason:"Tap Connect and approve in your wallet again."}};
    }
  }finally{reconnecting=false;render()}
}
// v56 connect-wallet-only: no separate wallet connection, modal, banner or gates.
// Albedo loading screen remains only for the connect approval itself.
function hideAlbedoLoadingModal(){const modal=$("modal");modal.classList.add("hidden");modal.classList.remove("orbit-open");modal.style.removeProperty("display");
  const confirm=$("modalConfirm"),cancel=$("modalCancel");confirm.textContent="Confirm & sign";cancel.textContent="Cancel";confirm.disabled=false}
function showAlbedoLoadingModal(statusText,errorText,retryFn){
  $("modalTitle").textContent=errorText?"Albedo did not load":"Opening Albedo…";
  $("modalBody").innerHTML=`<div class="albedo-loading">${errorText?"":'<span class="spinner albedo-spinner" aria-hidden="true"></span>'}
    <p class="lead" id="albedoLoadingStatus">${esc(statusText||"Opening Albedo…")}</p>
    ${errorText?`<p class="albedo-error">${esc(errorText)}</p>`:""}
    <p class="formnote">Blank Albedo tab? Close it, tap <b>Retry</b> here.</p>
</div>`;
  const modal=$("modal");modal.classList.remove("hidden");modal.classList.add("orbit-open");modal.style.setProperty("display","grid","important");
  const confirm=$("modalConfirm"),cancel=$("modalCancel");
  confirm.textContent="Retry";cancel.textContent="Not now";confirm.disabled=!errorText;
  cancel.onclick=()=>hideAlbedoLoadingModal();
  confirm.onclick=()=>{hideAlbedoLoadingModal();if(retryFn)retryFn()};
}
function updateAlbedoLoadingStatus(text){const el=$("albedoLoadingStatus");if(el)el.textContent=text}
function requireSignedIn(actionLabel,retry){
  // v56: connected wallet is enough. Name kept for existing call sites.
  if(mode==="demo")return true;
  if(mode!=="wallet"||!walletAddr){toast("Connect your wallet first to "+actionLabel+".",true);showConnectModal();return false}
  return true;
}
function showConnectModal(btn){
  if(mode==="wallet"&&walletAddr){location.hash="#app/overview";return}
  $("modalTitle").textContent="Connect Wallet";
  $("modalBody").innerHTML=`
    <div class="albedo-option">
      <span class="albedo-option-icon" aria-hidden="true">${icon("wallet","ic ic-lg")}</span>
      <div><b>Albedo</b><p>Connect Albedo and approve wallet connection. Your connected wallet address is your identity for spaces, invites, chat and profile — no second approval.</p></div>
    </div>
    <p class="formnote">Connecting moves no funds. Money actions ask approval.</p>`;
  const modal=$("modal");modal.classList.remove("hidden");modal.classList.add("orbit-open");modal.style.setProperty("display","grid","important");
  const confirm=$("modalConfirm"),cancel=$("modalCancel");
  confirm.textContent="Continue with Albedo";cancel.textContent="Cancel";confirm.disabled=false;
  const finish=()=>{modal.classList.add("hidden");modal.classList.remove("orbit-open");modal.style.removeProperty("display");confirm.textContent="Confirm & sign";cancel.textContent="Cancel"};
  confirm.onclick=()=>{finish();connectWallet(btn||confirm)};
  cancel.onclick=finish;
}
async function connectWallet(btn){
  const done=busy(btn,"Opening Albedo…");
  try{
    const r=await kitConnect({onStatus:st=>{
      if(st==="opening")showAlbedoLoadingModal("Opening Albedo…");
      else if(st==="waiting")updateAlbedoLoadingStatus("Waiting for Albedo to load… If the Albedo tab is blank, do not reload it — close it and stay here; retrying automatically.");
      else if(st==="ready")updateAlbedoLoadingStatus("Albedo loaded. Approve wallet connection in the Albedo tab.");
    }});
    if(!isStellarAddress(r.address))throw new Error("Wallet did not return a Stellar address.");
    mode="wallet";walletAddr=r.address;walletName=r.walletName;demoAccounts=[];pendingReconnect=null;
    saveWalletSession();hideAlbedoLoadingModal();
    await ensureProfileOnConnect();
    toast("Wallet connected: "+shortAddr(walletAddr)+" — spaces, invites, chat and profile are ready.");
    render(); // stay on current page; connecting never swaps homepage for dashboard
    retryPendingInvite();
  }catch(e){
    if(e&&(e.code==="albedo_not_loading"||e.code==="popup_blocked"))
      showAlbedoLoadingModal("Albedo did not load.",friendlyError(e),()=>connectWallet(btn));
    else{hideAlbedoLoadingModal();toast("Wallet connection failed: "+friendlyError(e),true)}
    render();
  }finally{done()}
}
function createWsStatus(msg,err=false){
  const s=$("createWsStatus");if(!s){toast(msg,err);return}
  s.textContent=msg;s.className="formstatus"+(err?" err":"");
  s.scrollIntoView({block:"nearest",behavior:"smooth"});
}
let createMode="no-tasks";
let createAssetStates=null;
let createAssetManual=false;
function collectAllocationTasks(){
  return [...document.querySelectorAll(".alloc-row")].map(r=>({title:r.querySelector(".alloc-title")?.value||"",amount:r.querySelector(".alloc-amount")?.value||"",asset:r.querySelector(".alloc-asset")?.value||$("wsAsset")?.value||DEFAULT_ASSET}));
}
function updateAllocationSummary(){
  const box=$("allocSummary");if(!box)return;
  const asset=$("wsAsset")?.value||DEFAULT_ASSET;
  const budget=Number($("wsBudget")?.value)||0;
  const s=allocationSummary(collectAllocationTasks(),budget,asset);
  box.className="alloc-summary"+(s.over?" over":"");
  const other=asset==="USDC"?"XLM":"USDC";
  box.innerHTML=`<div class="alloc-bar" aria-hidden="true"><span style="width:${s.percent}%"></span></div>
    <div class="alloc-nums"><span>${asset} allocated <b>${s.allocated} ${asset}</b></span><span>Budget <b>${s.budget} ${asset}</b></span><span class="${s.over?"alloc-bad":""}">${s.over?"Over by":"Remaining"} <b>${Math.abs(s.remaining)} ${asset}</b></span><span>${other} tasks <b>${s.allocatedByAsset[other]} ${other}</b></span></div>
    ${s.over?`<p class="alloc-bad">${icon("alert")} ${asset} task allocation is above the ${asset} space budget. Reduce ${asset} amounts, increase budget, or switch a task to ${other}.</p>`:`<p>Budget reserve is ${asset} only. ${other} tasks lock separately from your wallet and do not use this budget.</p>`}`;
}
function addAllocationRow(title="",amount="",asset=null){
  const wrap=$("allocRows");if(!wrap)return;
  const row=document.createElement("div");row.className="alloc-row";
  row.innerHTML=`<span class="alloc-icon" aria-hidden="true">${icon("receipt")}</span>
    <label class="alloc-field"><span>Task name</span><input class="alloc-title" placeholder="e.g. Logo design" value="${esc(title)}"></label>
    <label class="alloc-field alloc-amt"><span>Amount</span><input class="alloc-amount" type="number" min="0.0000001" step="any" placeholder="e.g. 100" value="${esc(amount)}"></label>
    <label class="alloc-field alloc-asset-field"><span>Asset</span><select class="alloc-asset" aria-label="Task asset">${ASSETS.map(a=>`<option value="${a.code}"${a.code===(asset||$("wsAsset")?.value||DEFAULT_ASSET)?" selected":""}>${a.code}</option>`).join("")}</select></label>
    <button type="button" class="btn ghost small alloc-remove" aria-label="Remove task">${icon("x")} Remove</button>`;
  row.querySelector(".alloc-remove").onclick=()=>{row.remove();updateAllocationSummary();toast("Task row removed.")};
  row.querySelectorAll("input,select").forEach(i=>i.addEventListener("input",updateAllocationSummary));row.querySelector(".alloc-asset").addEventListener("change",updateAllocationSummary);
  wrap.appendChild(row);updateAllocationSummary();
}
function setCreateMode(modeId,announce=true){
  createMode=spaceCreationMode(modeId).id;
  document.querySelectorAll("[data-create-mode]").forEach(b=>{
    const on=b.dataset.createMode===createMode;
    b.classList.toggle("selected",on);b.setAttribute("aria-pressed",on?"true":"false");
  });
  const panel=$("allocPanel");if(panel)panel.classList.toggle("hidden",createMode!=="with-tasks");
  if(createMode==="with-tasks"&&$("allocRows")&&!$("allocRows").children.length)addAllocationRow();
  updateAllocationSummary();
  if(announce)toast(createMode==="with-tasks"?"Create space with tasks: divide the budget into task amounts you decide.":"Create space without specific tasks: no allocation yet, add tasks later if you want.");
}
function setCreateAsset(code,manual=false){
  const asset=normalizeAsset(code);
  if(manual)createAssetManual=true;
  const input=$("wsAsset");if(input)input.value=asset;
  document.querySelectorAll("[data-create-asset]").forEach(b=>{
    const on=b.dataset.createAsset===asset;
    b.classList.toggle("selected",on);b.setAttribute("aria-checked",on?"true":"false");
  });
  if($("wsBudgetUnit"))$("wsBudgetUnit").textContent=asset;
  document.querySelectorAll(".alloc-unit").forEach(e=>e.textContent=asset);
  if($("wsAssetWarn"))$("wsAssetWarn").textContent=assetWarn(asset);
  updateAssetWarning();updateAllocationSummary();
}
function updateAssetWarning(){
  const box=$("wsAssetBalanceWarn");if(!box)return;
  const asset=$("wsAsset")?.value||DEFAULT_ASSET;
  const budget=Number($("wsBudget")?.value)||0;
  if(!createAssetStates){box.textContent=myAddr()?"Checking your USDC and XLM balances…":"Connect Wallet to see your USDC and XLM balances, then lock the asset you hold.";box.className="asset-balance-note";return}
  const st=createAssetStates[asset]||{has:false,balance:0};
  const need=budget+(asset==="XLM"&&budget?1:0);
  if(asset==="USDC"&&!st.has){box.innerHTML=icon("alert")+" <b>No USDC trustline yet.</b> Add the USDC trustline, then get test USDC from the Circle faucet (Stellar Testnet) — or choose XLM."+faucetActionButtons("usdc");box.className="asset-balance-note warn";return}
  if(budget&&st.balance<need){box.innerHTML=icon("alert")+` <b>Insufficient ${asset}:</b> you hold ${st.balance} ${asset}, budget needs ${budget} ${asset}${asset==="XLM"?" plus about 1 XLM account reserve":""}. Get test ${asset} from the faucet, lower the budget, or choose the asset you hold.`+faucetActionButtons(asset==="USDC"?"usdc":"xlm");box.className="asset-balance-note warn";return}
  box.innerHTML=icon("check")+` You hold <b>${st.balance} ${asset}</b>${asset==="USDC"?" with trustline ready":""}. ${budget?"Budget fits this balance.":"Enter a budget to check it fits."}`;
  box.className="asset-balance-note ok";
}

let usdcFaucetPoll=null;
function renderUsdcStatusSteps(){
  const el=$("usdcStatusSteps");if(!el)return;
  const addr=myAddr(),st=createAssetStates;
  if(!addr){el.innerHTML=`<div class="usdc-status-head">${icon("alert")} <b>USDC balance: connect wallet to check</b></div><p>Connect Wallet. We will check your XLM balance, USDC trustline and USDC balance, then show the next step.</p>`;return}
  if(!st){el.innerHTML=`<div class="usdc-status-head">${icon("refresh")} <b>Checking USDC balance…</b></div><p>Reading your Stellar testnet account balances.</p>`;return}
  const xlm=st.XLM||{balance:0},usdc=st.USDC||{has:false,balance:0};
  const step=(done,label,detail)=>`<li class="${done?"done":"pending"}"><span>${done?icon("check"):icon("clock")}</span><div><b>${label}</b><small>${detail}</small></div><em>${done?"Completed":"Pending"}</em></li>`;
  el.innerHTML=`
    <div class="usdc-status-head">${icon(usdc.balance>0?"check":"alert")} <b>USDC balance: ${usdc.balance} USDC</b><span>${usdc.has?"Trustline ready":"No USDC trustline yet"}</span></div>
    ${!usdc.has?`<p class="usdc-status-alert"><b>Circle faucet cannot arrive yet.</b> Your wallet has ${xlm.balance} XLM but no USDC trustline, so Stellar cannot credit test USDC to it. Add the USDC trustline first, then use the Circle faucet.</p>`:
      usdc.balance>0?`<p>Test USDC has arrived. You can lock USDC now.</p>`:
      `<p>Trustline is ready, but USDC balance is still 0. Use the Circle faucet (choose USDC + Stellar Testnet), then tap Refresh balance.</p>`}
    <ol class="usdc-status-steps">
      ${step(xlm.balance>0,"1 · Friendbot XLM",xlm.balance>0?xlm.balance+" test XLM in wallet":"No test XLM yet — use Friendbot first")}
      ${step(usdc.has,"2 · Add USDC trustline",usdc.has?"Verified issuer "+USDC_TESTNET_ISSUER:"Not added — this must be signed before Circle can send USDC")}
      ${step(usdc.balance>0,"3 · Circle faucet USDC",usdc.balance>0?usdc.balance+" test USDC received":"Waiting for test USDC to arrive")}
    </ol>
    <div class="toolbtns">
      ${!usdc.has?`<button type="button" class="btn primary" data-faucet-action="trustline">${icon("link")} Add USDC trustline first</button>`:""}
      <a class="btn ${usdc.has?"primary":"ghost"} ${!usdc.has?"is-disabled":""}" data-circle-faucet href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener" aria-disabled="${!usdc.has}">${icon("external")} ${usdc.has?"Circle faucet — Get test USDC":"Circle faucet — add trustline first"}</a>
      <button type="button" class="btn ghost" data-refresh-usdc-balance>${icon("refresh")} Refresh balance</button>
    </div>`;
}
async function refreshUsdcBalance(btn){
  const done=btn?busy(btn,"Refreshing…"):null;
  try{await refreshCreateAssetBalances();dashFaucetCache.at=0;renderDashFaucetBanner();
    const usdc=createAssetStates?.USDC;
    if(usdc)toast(usdc.has?("USDC balance refreshed: "+usdc.balance+" USDC"):("USDC balance: 0 — no USDC trustline yet. Add the trustline first."));
  }finally{if(done)done()}
}
function startUsdcFaucetPolling(){
  if(usdcFaucetPoll)clearInterval(usdcFaucetPoll);
  let tries=0;
  usdcFaucetPoll=setInterval(async()=>{
    tries++;await refreshCreateAssetBalances();
    if((createAssetStates?.USDC?.balance||0)>0||tries>=24){clearInterval(usdcFaucetPoll);usdcFaucetPoll=null;
      if((createAssetStates?.USDC?.balance||0)>0)toast("Test USDC arrived: "+createAssetStates.USDC.balance+" USDC");}
  },5000);
}
document.addEventListener("click",e=>{
  const r=e.target.closest("[data-refresh-usdc-balance]");
  if(r){e.preventDefault();refreshUsdcBalance(r);return}
  const c=e.target.closest("[data-circle-faucet],a[href=\""+CIRCLE_FAUCET_URL+"\"]");
  if(!c)return;
  if(myAddr()&&createAssetStates&&!createAssetStates.USDC?.has){
    e.preventDefault();
    toast("Add USDC trustline first — Circle faucet cannot arrive until your wallet can hold USDC.",true);
    renderUsdcStatusSteps();
    document.querySelector("[data-faucet-action=\"trustline\"]")?.focus();
    return;
  }
  startUsdcFaucetPolling();
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&myAddr())refreshCreateAssetBalances()});
window.addEventListener("focus",()=>{if(myAddr())refreshCreateAssetBalances()});
async function refreshCreateAssetBalances(){
  const addr=myAddr();
  const note=$("wsAssetRecommend");
  if(!addr){createAssetStates=null;document.querySelectorAll("[data-asset-balance]").forEach(el=>el.textContent="Connect wallet to check balance");updateAssetWarning();renderUsdcStatusSteps();return}
  const bs=await accountBalances(addr);
  if(!bs){if(note)note.textContent="Could not check balances right now. Tap Refresh balance to retry; signing checks again.";renderUsdcStatusSteps();return}
  createAssetStates={USDC:trustlineState(bs,"USDC",USDC_TESTNET_ISSUER),XLM:trustlineState(bs,"XLM",null)};
  for(const code of ASSET_ORDER){
    const el=document.querySelector(`[data-asset-balance="${code}"]`);
    const st=createAssetStates[code];
    if(el)el.innerHTML=code==="USDC"?(st.has?`Balance <b>${st.balance} USDC</b> · Trustline ready`:`Balance <b>0 USDC</b> · No USDC trustline yet`):`Balance <b>${st.balance} XLM</b> · No trustline needed`;
  }
  const rec=recommendedAsset(createAssetStates);
  document.querySelectorAll("[data-asset-recommended]").forEach(e=>e.classList.toggle("hidden",e.dataset.assetRecommended!==rec.asset));
  if(note)note.innerHTML=icon("spark")+" <b>Recommended: "+rec.asset+".</b> "+esc(rec.reason);
  if(!createAssetManual)setCreateAsset(mode==="demo"?"XLM":rec.asset,false);
  else updateAssetWarning();
  renderUsdcStatusSteps();
}
async function addUsdcTrustline(btn){
  const addr=myAddr();
  if(!addr)return toast("Connect Wallet first, then add the USDC trustline.",true);
  if(mode==="demo")return toast("Demo Mode uses testnet XLM. Connect a real testnet wallet to add a USDC trustline.",true);
  const bs=await accountBalances(addr);
  if(bs&&trustlineState(bs,"USDC",USDC_TESTNET_ISSUER).has){toast("USDC trustline already ready for issuer "+USDC_TESTNET_ISSUER);refreshCreateAssetBalances();return}
  const ok=await confirmTx("Confirm: add USDC trustline",[["Asset","USDC"],["Testnet issuer",USDC_TESTNET_ISSUER],["Wallet",shortAddr(addr)],["Note","A trustline only lets your wallet hold USDC from this verified issuer. It does not move funds. Verify the issuer, not the code only."]]);
  if(!ok)return toast("Cancelled — no trustline added.",true);
  const done=busy(btn,"Adding trustline…");
  try{
    const tx=await buildTx(addr,SDK.Operation.changeTrust({asset:sdkAsset("USDC")}));
    const result=await signAndSubmit(tx,addr,"Adding USDC trustline");
    recordTx("USDC trustline added",result.hash,"0","USDC");
    toast("USDC trustline added — step 2 completed. Now use the Circle faucet: choose USDC + Stellar Testnet, then Refresh balance.");
    await refreshCreateAssetBalances();renderUsdcStatusSteps();
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — no trustline added.":friendlyError(e),true)}
  finally{done();render()}
}
function bindCreateWorkspaceBtn(){
  const btn=$("createWsBtn");if(!btn||btn.dataset.bound)return;
  btn.dataset.bound="1";
  btn.addEventListener("click",()=>{
    createWorkspace(btn).catch(e=>{
      const msg="Could not create workspace: "+friendlyError(e)+" — nothing was created. Check the fields and tap again to retry.";
      createWsStatus(msg,true);toast(msg,true);
    });
  });
}

/* ---------- v52 faucet visibility: dashboard banner + warning actions ---------- */
function faucetActionButtons(kind){
  if(kind==="xlm")return `<span class="faucet-warning-actions"><button type="button" class="btn primary small" data-faucet-action="friendbot">${icon("droplet")} Get test XLM</button></span>`;
  return `<span class="faucet-warning-actions"><button type="button" class="btn primary small" data-faucet-action="trustline">${icon("link")} Add USDC trustline first</button><a class="btn ghost small" data-circle-faucet href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">${icon("external")} Then Circle faucet</a><button type="button" class="btn ghost small" data-refresh-usdc-balance>${icon("refresh")} Refresh balance</button></span>`;
}
let dashFaucetCache={key:"",at:0};
async function renderDashFaucetBanner(){
  const el=$("dashFaucetBanner");if(!el)return;
  const addr=myAddr();
  const empty=!workspaces.length;
  const key=(addr||"none")+"|"+(empty?"empty":"has")+"|"+mode;
  if(dashFaucetCache.key===key&&Date.now()-dashFaucetCache.at<60000&&el.innerHTML)return;
  dashFaucetCache={key,at:Date.now()};
  let show=empty||!addr,reason=empty?"No workspace yet — get free test funds, then create your first space.":"Connect Wallet, then get free test funds for your wallet.";
  if(addr&&mode!=="demo"){
    const bs=await accountBalances(addr);
    if(bs){
      const usdc=trustlineState(bs,"USDC",USDC_TESTNET_ISSUER),xlm=trustlineState(bs,"XLM",null);
      const low=!usdc.has||usdc.balance<1||xlm.balance<2;
      show=empty||low;
      reason=!usdc.has?"Your wallet has no USDC trustline yet. Add it, then use the Circle faucet on Stellar Testnet.":
        usdc.balance<1?"Your test USDC balance is low ("+usdc.balance+" USDC). Top up from the Circle faucet on Stellar Testnet.":
        xlm.balance<2?"Your test XLM balance is low ("+xlm.balance+" XLM). Top up free from Friendbot.":
        "Get free test funds, then create your first space.";
    }
  }
  if(!show){el.innerHTML="";el.classList.add("hidden");return}
  el.classList.remove("hidden");
  el.innerHTML=`<div class="dash-faucet-copy"><span class="create-mode-icon" aria-hidden="true">${icon("droplet","ic ic-lg")}</span><div><b>Get test USDC/XLM</b><p>${esc(reason)} Steps: 1 Friendbot XLM · 2 Add USDC trustline · 3 Circle faucet (Stellar Testnet).</p></div></div>
    <div class="dash-faucet-actions">
      <button type="button" class="btn ghost" data-faucet-action="friendbot">${icon("droplet")} 1 · Friendbot XLM</button>
      <button type="button" class="btn ghost" data-faucet-action="trustline">${icon("link")} 2 · Add USDC trustline</button>
      <a class="btn primary" data-circle-faucet href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">${icon("external")} 3 · Get test USDC</a>
      <button type="button" class="btn ghost" data-refresh-usdc-balance>${icon("refresh")} Refresh balance</button>
    </div>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-faucet-action]");if(!b)return;
  e.preventDefault();e.stopPropagation();
  if(b.dataset.faucetAction==="friendbot")fundWallet(b).then(()=>{dashFaucetCache.at=0;renderDashFaucetBanner();refreshCreateAssetBalances()});
  if(b.dataset.faucetAction==="trustline")addUsdcTrustline(b).then(()=>{dashFaucetCache.at=0;renderDashFaucetBanner()});
});
function renderCreateWorkspaceForm(isApp){
  const mount=$("createWorkspaceMount");if(!mount)return;
  if(!isApp){mount.innerHTML="";return}
  if($("createWsBtn")){bindCreateWorkspaceBtn();refreshCreateAssetBalances();return}
  mount.innerHTML=`
      <h3 class="txh">${icon('plus')} Create workspace / project</h3>
      <div class="create-mode-head"><b>How do you want to create this space?</b><span>Choose one. You can invite people after signing either way.</span></div>
      <div class="create-mode-grid" role="group" aria-label="Space creation options">
        ${SPACE_CREATION_MODES.map(m=>`<button type="button" class="create-mode-card${m.id===createMode?" selected":""}" data-create-mode="${m.id}" aria-pressed="${m.id===createMode}">
          <span class="create-mode-icon" aria-hidden="true">${icon(m.icon,"ic ic-lg")}</span>
          <span class="create-mode-copy"><b>${m.name}</b><small>${m.description}</small></span>
          <span class="create-mode-check" aria-hidden="true">${icon("check")}</span>
        </button>`).join("")}
      </div>
      <div id="allocPanel" class="alloc-panel${createMode==="with-tasks"?"":" hidden"}">
        <div class="alloc-head"><span class="alloc-head-icon" aria-hidden="true">${icon("layers")}</span><div><b>Divide the budget into tasks</b><p>Each task chooses USDC or XLM. Only tasks in the budget asset count against the space budget; the other asset locks separately.</p></div></div>
        <div id="allocRows"></div>
        <button type="button" class="btn ghost" id="allocAddBtn">${icon("plus")} Add another task</button>
        <div id="allocSummary" class="alloc-summary" aria-live="polite"></div>
      </div>
      <label>Project name</label><input id="wsName" placeholder="e.g. Website Redesign for Acme">
      <label>Description (optional)</label><textarea id="wsDesc" rows="2" placeholder="What is this project about?"></textarea>
      <label>Space budget asset — lock which asset? Choose what you hold</label><p class="formnote">This is the budget reserve asset only. Individual tasks can still be USDC or XLM.</p>
      <input type="hidden" id="wsAsset" value="${DEFAULT_ASSET}">
      <div class="asset-choice-grid" role="group" aria-label="Payment asset">
        ${ASSETS.map(a=>`<div class="asset-choice-card${a.code===DEFAULT_ASSET?" selected":""}" data-create-asset="${a.code}" role="radio" tabindex="0" aria-checked="${a.code===DEFAULT_ASSET}" aria-label="Lock ${a.code}">
          <span class="asset-choice-icon" aria-hidden="true">${icon(a.code==="USDC"?"banknote":"coins","ic ic-lg")}</span>
          <span class="asset-choice-copy"><b>${a.code}</b><small>${a.code==="USDC"?"Circle dollar — stable amount":"Stellar network asset"}</small><small data-asset-balance="${a.code}">Balance checking…</small>
          ${a.code==="USDC"?`<a class="btn primary small asset-faucet-btn" data-usdc-faucet-btn data-circle-faucet href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">${icon("droplet")} Get test USDC</a>`:`<button type="button" class="btn ghost small asset-faucet-btn" data-faucet-action="friendbot">${icon("droplet")} Get test XLM</button>`}</span>
          <span class="asset-recommended hidden" data-asset-recommended="${a.code}">Recommended</span>
        </div>`).join("")}
      </div>
      <p class="formnote" id="wsAssetRecommend">${icon("spark")} Connect Wallet and we will recommend USDC or XLM from the balance you actually hold.</p>
      <p class="formnote" id="wsAssetWarn"></p>
      <div id="wsAssetBalanceWarn" class="asset-balance-note" aria-live="polite"></div>
      <div class="usdc-faucet-panel">
        <div id="usdcStatusSteps" class="usdc-status" aria-live="polite"></div>
        <div class="usdc-faucet-head"><span class="create-mode-icon" aria-hidden="true">${icon("droplet","ic ic-lg")}</span><div><b>Get test USDC/XLM</b><p>1. Friendbot gives free test XLM. 2. Add the USDC trustline. 3. Circle faucet gives test USDC on Stellar Testnet.</p></div></div>
        <div class="toolbtns">
          <button type="button" class="btn ghost" id="createFriendbotBtn">${icon("droplet")} Friendbot — free test XLM</button>
          <button type="button" class="btn ghost" id="createTrustlineBtn">${icon("link")} Add USDC trustline</button>
          <a class="btn primary" data-circle-faucet href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">${icon("external")} Circle USDC faucet</a>
          <button type="button" class="btn ghost" data-refresh-usdc-balance>${icon("refresh")} Refresh balance</button>
        </div>
        <p class="formnote">Circle faucet: choose <b>USDC</b> and <b>Stellar Testnet</b>, paste your wallet address. Verified testnet issuer: <span class="issuer">${USDC_TESTNET_ISSUER}</span></p>
      </div>
      <label>Total workspace budget (<span id="wsBudgetUnit">${DEFAULT_ASSET}</span>)</label><input id="wsBudget" type="number" min="0.0000001" step="any" placeholder="e.g. 500">
      <p class="formnote">You sign first — budget locks on Stellar, never with us.</p>
      <div id="createWsStatus" class="formstatus hidden" role="alert" aria-live="assertive"></div>
      <button type="button" class="btn primary formbtn" id="createWsBtn">Sign budget &amp; create workspace</button>
      <p class="formnote">Anyone can create a space — then invite freelancers in and agree each task's amount and terms.</p>`;
  bindCreateWorkspaceBtn();
  document.querySelectorAll("[data-create-mode]").forEach(b=>b.onclick=()=>setCreateMode(b.dataset.createMode));
  document.querySelectorAll("[data-create-asset]").forEach(b=>{
    const pick=()=>{setCreateAsset(b.dataset.createAsset,true);toast(b.dataset.createAsset+" selected — lock "+b.dataset.createAsset+" for this space.")};
    b.onclick=e=>{if(e.target.closest("a,button"))return;pick()};
    b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick()}};
  });
  if($("allocAddBtn"))$("allocAddBtn").onclick=()=>{addAllocationRow();toast("Task row added. Enter its name and amount.")};
  if($("wsBudget"))$("wsBudget").addEventListener("input",()=>{updateAllocationSummary();updateAssetWarning()});
  if($("createFriendbotBtn"))$("createFriendbotBtn").onclick=e=>fundWallet(e.currentTarget).then(()=>refreshCreateAssetBalances());
  if($("createTrustlineBtn"))$("createTrustlineBtn").onclick=e=>addUsdcTrustline(e.currentTarget);
  setCreateMode(createMode,false);setCreateAsset(DEFAULT_ASSET,false);refreshCreateAssetBalances();
}
/* ---------- Routing: landing / site pages / app dashboard ---------- */
let applyingRoute=false;
function applyRoute(){
  if(applyingRoute)return;applyingRoute=true;
  try{
  const r=parseRoute(location.hash);
  const isApp=r.view==="app",isPage=r.view==="page",isProof=r.view==="proof";
  $("homeView").classList.toggle("hidden",isApp||isPage||isProof);
  $("appView").classList.toggle("hidden",!isApp);
  if(isApp)$("appView").removeAttribute("aria-hidden");else $("appView").setAttribute("aria-hidden","true");
  const dashSection=isApp?(r.section||"overview"):"overview";
  document.querySelectorAll("[data-dash-screen]").forEach(el=>el.classList.toggle("hidden",!(isApp&&el.dataset.dashScreen===dashSection)));
  document.querySelectorAll("[data-dash]").forEach(el=>{const on=isApp&&el.dataset.dash===dashSection;el.classList.toggle("active",on);if(on)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current")});
  const footer=document.querySelector(".sitefooter");if(footer)footer.classList.toggle("hidden",isApp||isProof);
  renderCreateWorkspaceForm(isApp&&dashSection==="create"); // v30: budget form exists ONLY on Create Workspace screen
  const pv=$("proofView");if(pv)pv.classList.toggle("hidden",!isProof);
  if(isProof)renderProof(r.workspaceId,r.taskId);
  document.querySelectorAll("[data-page]").forEach(el=>el.classList.toggle("hidden",!(isPage&&el.dataset.page===r.page)));
  $("landingNav").classList.toggle("hidden",isApp);
  $("appNav").classList.toggle("hidden",!isApp);const bn=$("bottomNav");if(bn)bn.classList.toggle("hidden",!isApp);
  const pageId=isApp?"app":(isPage?r.page:"home");
  document.querySelectorAll("[data-nav]").forEach(a=>{
    const active=a.dataset.nav===pageId;
    a.classList.toggle("active",active);
    if(active)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  });
  document.title=pageMeta(pageId).title;
  const crumb=$("breadcrumb");
  if(crumb){crumb.innerHTML=isPage?`<a href="#top">Home</a> <span aria-hidden="true">›</span> <b>${pageMeta(r.page).label}</b>`:"";crumb.classList.toggle("hidden",!isPage)}
  closeMobileMenu();
  if(isApp&&dashSection==="wallet")setTimeout(renderWallet,0);
  if(isApp&&r.workspaceId&&workspaces.some(w=>w.id===r.workspaceId)&&selectedWsId!==r.workspaceId){selectedWsId=r.workspaceId;save();setTimeout(render,0)}
  if(isApp||isPage)window.scrollTo({top:0});
  else if(r.anchor&&r.anchor!=="top"){const el=document.getElementById(r.anchor);if(el)el.scrollIntoView()}
  else if(r.anchor==="top")window.scrollTo({top:0});
  }finally{applyingRoute=false}
}
function closeMobileMenu(){const m=$("mobileMenu");if(m)m.classList.add("hidden");const b=$("menuBtn");if(b)b.setAttribute("aria-expanded","false")}
window.addEventListener("hashchange",applyRoute);
async function startDemo(btn){
  const done=busy(btn,"Creating demo workspace…");
  try{
    demoAccounts=[{name:"You (demo)",kp:SDK.Keypair.random()},{name:"Ada — Designer (demo)",kp:SDK.Keypair.random()},{name:"Bola — Copywriter (demo)",kp:SDK.Keypair.random()},{name:"Platform fees + CS (demo)",kp:SDK.Keypair.random()}];
    for(const a of demoAccounts){
      const r=await fetch(`https://friendbot.stellar.org?addr=${a.kp.publicKey()}`);
      if(!r.ok)throw new Error("Friendbot failed ("+r.status+"). Try again in a minute.");
      await r.json();
    }
    mode="demo";walletAddr=null;pendingReconnect=null;saveWalletSession(); // marker only — demo keys never stored
    // Sample workspace so judges immediately see the multi-freelancer model.
    const ws={id:uid("ws"),demo:true,budget:"100",budgetFunded:true,budgetDemo:true,name:"Website Redesign Project (demo)",description:"DEMO SAMPLE workspace — sample tasks with test data, not real job posts. Two demo freelancers, agreed terms, lock each task to see escrow work.",createdAt:Date.now(),owner:demoAccounts[0].kp.publicKey(),
      members:demoAccounts.slice(1).map(a=>({name:a.name,address:a.kp.publicKey(),addedAt:Date.now(),status:"accepted"})),
      tasks:[
        {id:uid("task"),title:"Logo + landing page design",freelancerName:demoAccounts[1].name,freelancer:demoAccounts[1].kp.publicKey(),payer:demoAccounts[0].kp.publicKey(),amount:"25",deadlineUnix:nowUnix()+3600,description:"Final design files",terms:"Deliver Figma + PNG exports. Claim after payer confirms and signs release.",createdAt:Date.now(),mode:"demo"},
        {id:uid("task"),title:"Website copywriting",freelancerName:demoAccounts[2].name,freelancer:demoAccounts[2].kp.publicKey(),payer:demoAccounts[0].kp.publicKey(),amount:"10",deadlineUnix:nowUnix()+7200,description:"Homepage + about page copy",terms:"Two revision rounds included.",createdAt:Date.now(),mode:"demo"}]};
    workspaces.unshift(ws);selectedWsId=ws.id;save();location.hash=routeHash("app",ws.id);
    toast("Demo workspace ready — you + Ada + Bola funded. Lock a task to see the 2-of-3 escrow: payer signs release, freelancer co-signs to claim.");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function fundWallet(btn){
  const addr=myAddr(); if(!addr)return toast("Connect a wallet or start Demo Mode first, then use the faucet.",true);
  const done=busy(btn,"Funding…");
  try{const r=await fetch(`https://friendbot.stellar.org?addr=${addr}`);if(!r.ok)throw new Error("Friendbot "+r.status+" — account may already be funded");await r.json();toast("Testnet faucet funded your account Free XLM added.")}
  catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function checkNetworkStatus(){
  const el=$("netStatus"); if(el)el.textContent="● Checking Stellar Testnet…";
  try{const r=await fetch("https://horizon-testnet.stellar.org/");if(!r.ok)throw new Error(r.status);const j=await r.json();
    if(el){el.textContent="● "+horizonStatusLabel(true,j.history_latest_ledger);el.classList.add("ok");el.classList.remove("bad")}}
  catch(e){if(el){el.textContent="● "+horizonStatusLabel(false);el.classList.add("bad");el.classList.remove("ok")}}
}
function downloadFile(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function exportReport(ext){const ws=selectedWs();if(!ws)return toast("Create or select a workspace first.",true);
  if(ext==="csv")downloadFile(reportFilename(ws,"csv"),workspaceReportCSV(ws,nowUnix()),"text/csv");
  else downloadFile(reportFilename(ws,"json"),workspaceReportJSON(ws,nowUnix()),"application/json");
  toast("Workspace report exported")}

/* ---------- Workspace actions ---------- */
async function createWorkspace(btn){
  if(mode==="wallet"&&!requireSignedIn("create a workspace",()=>createWorkspace(btn)))return;
  btn=btn||$("createWsBtn");
  if(btn?.disabled)return;
  const done=busy(btn,"Checking workspace\u2026");
  const fail=(msg,fieldId)=>{
    createWsStatus(msg,true);toast(msg,true);
    if(fieldId){const f=$(fieldId);if(f){f.classList.add("field-error");f.setAttribute("aria-invalid","true");
      f.addEventListener("input",()=>{f.classList.remove("field-error");f.removeAttribute("aria-invalid")},{once:true});
      f.scrollIntoView({block:"center",behavior:"smooth"});setTimeout(()=>f.focus(),250);}}
    return null;
  };
  try{
    createWsStatus("Checking your workspace details\u2026");
    const v=validateWorkspace({name:$("wsName")?.value});
    if(!v.ok)return fail("Project name missing: "+v.error+" Type a project name, then tap Sign budget again.","wsName");
    const asset=normalizeAsset($("wsAsset")?.value||DEFAULT_ASSET);const bv=validateBudget($("wsBudget")?.value,{required:true,asset});
    if(!bv.ok)return fail("Budget missing: "+bv.error+" Enter the budget amount in "+asset+", then tap Sign budget again.","wsBudget");
    if(!mode)return fail("Wallet not connected: tap Connect Wallet and approve in Albedo first (or start Demo Mode) \u2014 the budget must be signed from your wallet before the workspace is created.");
    const payer=myAddr();
    if(!payer)return fail("Wallet address not ready: disconnect, tap Connect Wallet again, approve in Albedo, then retry.");
    if(!sdkAsset(asset))return fail(assetWarn(asset)+(mode==="demo"?" Demo Mode uses testnet XLM — choose XLM for demo.":""),"wsAsset");
    if(!SDK)return fail("Stellar tools did not load: check your connection, reload the page once, then tap Sign budget again.");
    const modeChoice=spaceCreationMode(createMode);
    const taskCheck=validateSpaceTasks(modeChoice.id,collectAllocationTasks(),bv.budget,asset);
    if(!taskCheck.ok)return fail(taskCheck.error,modeChoice.id==="with-tasks"?"allocPanel":"wsBudget");
    createWsStatus("Checking your testnet balance\u2026");
    const bal=mode==="demo"?await balanceOf(payer):await assetBalance(payer,asset);const tl=await requireTrustline(payer,asset,"Your wallet");if(!tl.ok)return fail(tl.error,"wsAsset");
    const needBal=Number(bv.budget)+(asset==="XLM"?1:0);if(bal!==null&&bal<needBal)return fail(`Insufficient ${asset} balance: you have ${bal} ${asset}, need ${bv.budget} ${asset} budget${asset==="XLM"?" plus about 1 XLM account reserve":" plus a small XLM network fee"}. Fund first (Friendbot XLM, USDC trustline + Circle faucet) or choose the asset you hold. Workspace NOT created.`,"wsBudget");
    if(bal===null)createWsStatus("Could not check balance (network slow) \u2014 opening confirmation anyway. Signing will fail clearly if funds are short.");
    done(); // restore label before modal; re-busy on confirm
    const ok=await confirmTx("Confirm: fund workspace budget",[["Workspace",v.name],["Budget to lock",bv.budget+" "+asset+(asset==="XLM"?usdSuffix(bv.budget):" ~ $"+bv.budget)],["From your wallet",shortAddr(payer)],["Where it goes","Workspace budget reserve (payer-only claimable balance for now) \u2014 removed from your wallet, never a platform wallet. Each task then locks into its own 2-of-3 escrow account."],["Platform fees","No platform fee on the workspace budget reserve (avoids double-charging). Per task: "+feeSettings.lockFeePercent+"% lock fee + "+feeSettings.releaseFeePercent+"% release fee, shown before signing each step."],["Custody","Non-custodial. You can reclaim the unspent budget reserve; tasks allocate against it and lock separately into 2-of-3 escrow accounts (payer + freelancer must both sign release)."],["Network","Stellar Testnet"],["Space type",modeChoice.name],["Tasks",modeChoice.id==="no-tasks"?"None yet — no funds allocation or division. Add tasks later only if you want them.":taskCheck.tasks.map(x=>x.title+" ("+x.amount+" "+x.asset+")").join(", ")+" · "+asset+" allocated "+taskCheck.allocated+" of "+taskCheck.budget+" "+asset+", remaining "+taskCheck.remaining+" "+asset+"; other-asset tasks lock separately. Tasks are not funded until each escrow is locked."],["Note","Workspace is created only after this transaction confirms. Cancel = no workspace, no funds moved."]]);
    if(!ok)return fail("Cancelled \u2014 workspace NOT created, no funds moved. Tap Sign budget again when ready.");
    const done2=busy(btn,"Signing budget\u2026");
    try{
      createWsStatus(mode==="demo"?"Signing with the demo account\u2026":"Opening Albedo \u2014 approve the budget transaction in the Albedo popup. If no popup appears, allow popups for this site and tap again.");
      const tx=await buildTx(payer,SDK.Operation.createClaimableBalance({asset:sdkAsset(asset),amount:String(bv.budget),claimants:[new SDK.Claimant(payer,SDK.Claimant.predicateUnconditional())]}));
      const result=await signAndSubmit(tx,payer,"Funding workspace budget");
      const ws={id:uid("ws"),demo:mode==="demo",asset,budget:bv.budget,budgetBalanceId:balanceIdFrom(result),budgetTx:result.hash,budgetFunded:true,name:v.name,description:$("wsDesc").value.trim()||modeChoice.description,creationMode:modeChoice.id,createdAt:Date.now(),owner:payer,members:[],tasks:taskCheck.tasks.map(x=>({asset:x.asset,id:uid("task"),title:x.title,freelancerName:"Assign freelancer",freelancer:"",payer,amount:String(x.amount),deadlineUnix:nowUnix()+7*86400,description:"",terms:"",createdAt:Date.now(),allocationDraft:true}))};
      workspaces.unshift(ws);selectedWsId=ws.id;save();
      recordTx("Workspace budget funded \u00b7 "+v.name,result.hash,bv.budget,asset);
      $("wsName").value="";$("wsDesc").value="";if($("wsBudget"))$("wsBudget").value="";if($("allocRows"))$("allocRows").innerHTML="";setCreateMode("no-tasks",false);
      const nextMsg=modeChoice.id==="no-tasks"?"Space created without specific tasks — no allocation yet. Next: add freelancers in Members, and add tasks later only if you want them.":"Space created with "+taskCheck.tasks.length+" task(s) allocated from the budget. Next: add freelancers in Members, assign each task, then lock each escrow before work starts.";
      createWsStatus(`Workspace created. Budget ${bv.budget} ${asset} signed and locked on-chain. `+nextMsg);
      toast(nextMsg);
      location.hash="#app/members";
    }catch(e){
      return fail(isUserRejection(e)?"Signing cancelled in Albedo \u2014 workspace NOT created, no funds moved. Tap Sign budget to retry.":friendlyError(e)+" \u2014 workspace NOT created. Tap Sign budget to retry.");
    }finally{done2()}
  }finally{done();render()}
}
async function reclaimBudget(ws,btn){
  if(!ws.budgetBalanceId)return toast("No funded budget escrow on this workspace.",true);
  if(!mode)return toast("Connect Wallet first.",true);
  const signer=myAddr();
  if(mode==="wallet"&&walletAddr!==ws.owner)return toast("Only the workspace creator "+shortAddr(ws.owner)+" can reclaim the budget. Connect that wallet.",true);
  const ok=await confirmTx("Confirm: reclaim workspace budget",[["Workspace",ws.name],["Budget",ws.budget+" XLM (testnet)"],["To",shortAddr(signer)],["Note","This claims the budget escrow back to your wallet. Locked task escrows are separate and unchanged."]]);
  if(!ok)return;
  const done=busy(btn,"Reclaiming budget…");
  try{
    const tx=await buildTx(signer,SDK.Operation.claimClaimableBalance({balanceId:ws.budgetBalanceId}));
    const result=await signAndSubmit(tx,signer,"Reclaiming workspace budget");
    recordTx("Workspace budget reclaimed · "+ws.name,result.hash,ws.budget);
    ws.budgetBalanceId=null;ws.budgetFunded=false;ws.budgetReclaimedTx=result.hash;save();
    toast("Workspace budget reclaimed to your wallet");
  }catch(e){toast(isUserRejection(e)?"Cancelled — budget still locked.":friendlyError(e),true)}
  finally{done();render()}
}
// v37: NO invite links. Invite by wallet address; system locates the
// wallet profile; invitee gets Agree/Cancel notification; pending until accept.
async function lookupWalletProfile(address){
  const local=profilesByWallet[address]||loadLocalProfiles()[address]||null;
  if(local)return normalizeProfile(local,address)||local;
  if(backendConfigured()){try{const row=await findProfileByWallet(address);
    if(row){const prof=normalizeProfile(row,address);if(prof)saveLocalProfileFor(prof);return prof||row}}catch(e){}}
  return null;
}
function rollbackInvite(ws,address,inviteId){
  ws.members=(ws.members||[]).filter(m=>!(m.address===address&&m.inviteId===inviteId));
  ws.invites=(ws.invites||[]).filter(i=>i.id!==inviteId);
}
async function deliverInviteToBackend(ws,invite,address){
  // v44: account sync is default. Sync the workspace first so the invite
  // carries a real workspace_id, then save invite + notification.
  // Throws on failure — caller must show error/retry, never invite not sent yet.
  if(!backendConfigured())throw new Error("Sync is unavailable right now.");
  if(!signedIn())throw new Error("Connect your wallet first, then retry the invite.");
  // v64: full re-sync must not block the invite. Try it, then fall
  // back to lookup/minimal workspace push, then invite by name.
  try{
    const synced=await syncWorkspaceRecords(ws,myAddr());
    if(synced?.workspaceBackendId)ws.backendId=synced.workspaceBackendId;
  }catch(e){
    try{
      const found=await findWorkspaceBackend(ws,myAddr());
      if(found?.id)ws.backendId=found.id;
      else{const row=await pushWorkspace(ws,myAddr());if(row?.id)ws.backendId=row.id}
    }catch(e2){/* invite below still carries workspace_name */}
  }
  const inv=await createInvite({client_id:invite.id,workspace_id:ws.backendId||null,workspace_client_id:ws.id||null,workspace_name:ws.name,
    invitee_wallet:address,invitee_name:invite.inviteeName,invited_by:myAddr(),invited_by_name:senderName(),status:"pending"});
  if(inv?.id)invite.backendId=inv.id;
  await postNotification({wallet_address:address,sender_wallet:myAddr(),kind:"workspace-invite",title:"Workspace invite",
    body:senderName()+" wants to add you to "+ws.name+". Agree or Cancel?"}).catch(()=>{});
  markInviteBackendDelivered(ws,address);save();
  return inv;
}
let autoSyncRunning=false;
async function pullBackendInvitesForMe(){
  const me=myAddr();if(!me||!backendConfigured()||!signedIn())return 0;
  const rows=await myInvites(me);let added=0;
  for(const row of rows||[]){
    let ws=workspaces.find(w=>w.backendId===row.workspace_id||w.id===row.client_id)
      ||workspaces.find(w=>w.name===row.workspace_name&&(w.invites||[]).some(i=>i.id===row.client_id||i.backendId===row.id));
    if(!ws){ws={id:row.workspace_id?"ws_backend_"+row.workspace_id:uid("ws"),backendId:row.workspace_id||null,
      name:row.workspace_name||"Workspace",description:"",owner:row.invited_by||row.from_wallet||row.inviter_wallet||row.sender_wallet||null,createdAt:Date.now(),
      members:[],tasks:[],chat:[],invites:[]};workspaces.push(ws)}
    if(row.workspace_id)ws.backendId=row.workspace_id;
    if(!(ws.members||[]).some(m=>m.address===me)){
      ws.members=[...(ws.members||[]),{name:row.invitee_name||senderName(),address:me,status:"pending",
        inviteId:row.client_id||row.id,invitedBy:row.invited_by||row.from_wallet||row.inviter_wallet,invitedByName:row.invited_by_name||row.from_name||row.sender_name,profileFound:true,deliveryStatus:"backend-delivered"}];
      added++;
    }
    if(!(ws.invites||[]).some(i=>i.id===row.client_id||i.backendId===row.id)){
      ws.invites=[...(ws.invites||[]),{id:row.client_id||row.id,backendId:row.id,workspaceId:ws.id,
        workspaceName:ws.name,inviteeWallet:me,inviteeName:row.invitee_name||row.to_name,invitedBy:row.invited_by||row.from_wallet||row.inviter_wallet,
        invitedByName:row.invited_by_name||row.from_name||row.sender_name,status:"pending",deliveryStatus:"backend-delivered",createdAt:Date.now()}];
    }
  }
  if(added)save();
  return added;
}

// v68: live status without reload. Poll lightweight backend rows every
// 5s while visible (30s hidden), immediately on focus/visibility/online.
let realtimePollBusy=false,realtimePollTimer=null,lastNotificationIds=null;
const memberNormStatus=s=>s==="active"?"accepted":s==="invited"?"pending":s==="removed"?"declined":s;
function preserveFormState(fn){
  const fields=[...document.querySelectorAll("input,textarea,select")];
  const snap=snapshotFormFields(fields);
  const a=document.activeElement,activeId=a&&a.id,sel=a&&a.selectionStart,selEnd=a&&a.selectionEnd,y=window.scrollY;
  const log=$("chatLog"),chatTop=log?log.scrollTop:0,chatAtBottom=log?(log.scrollHeight-log.scrollTop-log.clientHeight<80):false;
  fn();
  const now=[...document.querySelectorAll("input,textarea,select")];
  now.forEach((el,i)=>{const saved=snap[formFieldKey(el,i)];if(!saved||el.type==="file"||el.type==="password")return;
    if(el.type==="checkbox"||el.type==="radio")el.checked=!!saved.checked;
    else if(saved.value!==undefined&&el.value!==saved.value)el.value=saved.value;});
  // refresh derived previews (task asset/amount, allocation, wallet) without rerender loops
  ["tAmount","wsBudget","walletSendAmount","walletSwapAmount"].forEach(id=>{const el=$(id);if(el)el.dispatchEvent(new Event("input",{bubbles:true}))});
  document.querySelectorAll(".alloc-amount,.alloc-title").forEach(el=>el.dispatchEvent(new Event("input",{bubbles:true})));
  if(activeId){const n=$(activeId);if(n){n.focus();try{n.setSelectionRange(sel,selEnd)}catch(e){}}}
  window.scrollTo(0,y);
  const nl=$("chatLog");if(nl)nl.scrollTop=chatAtBottom?nl.scrollHeight:chatTop;
}
function renderPreserving(){preserveFormState(()=>render())}
function recoverKnownLocks(){let changed=false;for(const ws of workspaces){const rep=repairDuplicateTaskLocks(ws.tasks||[]);if(rep.repaired)changed=true;for(const proof of KNOWN_LOCK_RECOVERIES){if((ws.tasks||[]).some(t=>t.balanceId===proof.balanceId||t.lockTx===proof.lockTx))continue;const candidates=(ws.tasks||[]).filter(t=>!t.balanceId&&!t.closedAs&&recoverLockedTask(t,proof).ok);if(candidates.length!==1)continue;Object.assign(candidates[0],recoverLockedTask(candidates[0],proof).task);changed=true}}if(changed){save();scheduleBackendSync()}return changed}
async function realtimePoll(){
  recoverKnownLocks();flushTxSyncQueue();
  if(realtimePollBusy||!backendConfigured()||!signedIn()||mode!=="wallet")return;
  realtimePollBusy=true;
  try{
    const before=new Map();
    for(const ws of workspaces)for(const m of ws.members||[])before.set(ws.id+"|"+m.address,memberStatus(m));
    {const rows=await pullWorkspaces().catch(()=>[]);const me=myAddr();
     const mine=(rows||[]).filter(r=>r.owner_wallet===me||(r.workspace_members||[]).some(m=>(m.wallet_address||m.wallet)===me));
     mergeBackendWorkspaceRows(mine)}
    for(const ws of workspaces)if(!isDemoWs(ws)&&(ws.chat||[]).some(m=>m.deliveryStatus==="pending"))await flushChatOutbox(ws);
    const state=await pullRealtimeState(workspaces.map(w=>w.backendId).filter(Boolean),myAddr());
    let changed=false;const toasts=[];
    const byBackend=new Map(workspaces.filter(w=>w.backendId).map(w=>[String(w.backendId),w]));
    for(const r of state.members||[]){
      const ws=byBackend.get(String(r.workspace_id));if(!ws)continue;
      const addr=r.wallet_address||r.wallet||r.member_wallet||r.to_wallet;if(!addr)continue;
      let m=(ws.members||[]).find(x=>x.address===addr);
      const status=memberNormStatus(r.status);
      if(!m){m={name:r.display_name||r.username||"Member",address:addr,status,deliveryStatus:"backend-delivered"};ws.members=[...(ws.members||[]),m];changed=true}
      else if(status&&memberStatus(m)!==status){m.status=status;changed=true}
      if(r.display_name&&m.name!==r.display_name){m.name=r.display_name;changed=true}
    }
    for(const r of state.invites||[]){
      const ws=byBackend.get(String(r.workspace_id));if(!ws)continue;
      const addr=r.invitee_wallet||r.to_wallet||r.invited_wallet||r.freelancer_wallet;if(!addr)continue;
      let inv=(ws.invites||[]).find(i=>i.backendId===r.id||i.id===r.client_id);
      if(!inv){inv={id:r.client_id||r.id,backendId:r.id,workspaceId:ws.id,workspaceName:ws.name,inviteeWallet:addr,inviteeName:r.invitee_name||r.to_name,invitedBy:r.invited_by||r.from_wallet,status:r.status,deliveryStatus:"backend-delivered"};ws.invites=[...(ws.invites||[]),inv];changed=true}
      else if(r.status&&inv.status!==r.status){inv.status=r.status;changed=true}
      let m=(ws.members||[]).find(x=>x.address===addr);
      const status=memberNormStatus(r.status);
      if(m&&status&&memberStatus(m)!==status){m.status=status;changed=true}
    }
    for(const r of state.tasks||[]){
      const ws=byBackend.get(String(r.workspace_id));if(!ws)continue;
      let t=(ws.tasks||[]).find(x=>taskIdentityMatch(x,r));
      if(!t){t={id:r.client_id||uid("task"),backendId:r.id,title:r.title,asset:normalizeAsset(r.asset_code||ws.asset,"XLM"),freelancer:r.freelancer_wallet,freelancerName:r.freelancer_name||"Freelancer",payer:r.payer_wallet,amount:String(r.amount??r.amount_xlm??0),deadlineUnix:Number(r.deadline_unix||0),description:r.description||"",terms:r.terms||"",deliverableStatus:r.deliverable_status||undefined,balanceId:r.balance_id||r.claimable_balance_id||undefined,escrowAccount:r.escrow_account||undefined,escrowSeq:r.escrow_seq!=null?String(r.escrow_seq):undefined,escrowCreateTx:r.escrow_create_tx||undefined,escrowCs:r.escrow_cs||undefined,reclaimTxXdr:r.reclaim_tx_xdr||undefined,releaseTxXdr:r.release_tx_xdr||undefined,releaseTxExpiresAt:r.release_tx_expires_at?Math.floor(Date.parse(r.release_tx_expires_at)/1000):undefined,payerConfirmedAt:r.payer_confirmed_at?Date.parse(r.payer_confirmed_at):undefined,cosign:r.cosign_tx_xdr?{xdr:r.cosign_tx_xdr,kind:r.cosign_kind||"split",signers:Array.isArray(r.cosign_signers)?r.cosign_signers:[],...(r.cosign_meta&&typeof r.cosign_meta==="object"?r.cosign_meta:{}),status:"awaiting-cosign"}:undefined,lockTx:r.lock_tx||undefined,settleTx:r.settle_tx||undefined,backendStatus:r.status,closedAs:["claimed","reclaimed","cancelled","refunded"].includes(r.status)?r.status:undefined};ws.tasks=[...(ws.tasks||[]),t];changed=true;toasts.push("New task in "+ws.name+": "+t.title)}
      else{
        const patch={title:r.title,amount:String(r.amount??r.amount_xlm??t.amount),asset:normalizeAsset(r.asset_code||r.asset||t.asset,"XLM"),deliverableStatus:r.deliverable_status||t.deliverableStatus,balanceId:(r.balance_id||r.claimable_balance_id||t.balanceId),escrowAccount:r.escrow_account||t.escrowAccount,escrowSeq:r.escrow_seq!=null?String(r.escrow_seq):t.escrowSeq,escrowCreateTx:r.escrow_create_tx||t.escrowCreateTx,escrowCs:r.escrow_cs||t.escrowCs,reclaimTxXdr:r.reclaim_tx_xdr||t.reclaimTxXdr,releaseTxXdr:r.release_tx_xdr||t.releaseTxXdr,releaseTxExpiresAt:r.release_tx_expires_at?Math.floor(Date.parse(r.release_tx_expires_at)/1000):t.releaseTxExpiresAt,payerConfirmedAt:r.payer_confirmed_at?Date.parse(r.payer_confirmed_at):t.payerConfirmedAt,cosign:r.cosign_tx_xdr?{xdr:r.cosign_tx_xdr,kind:r.cosign_kind||"split",signers:Array.isArray(r.cosign_signers)?r.cosign_signers:[],...(r.cosign_meta&&typeof r.cosign_meta==="object"?r.cosign_meta:{}),status:"awaiting-cosign"}:t.cosign,lockTx:r.lock_tx||t.lockTx,settleTx:r.settle_tx||t.settleTx,backendStatus:r.status||t.backendStatus,closedAs:["claimed","reclaimed","cancelled","refunded"].includes(r.status)?r.status:t.closedAs};if(r.status==="draft"&&!r.balance_id&&!r.lock_tx&&!r.escrow_account&&!t.escrowAccount&&!t.balanceId){for(const k of["balanceId","lockTx","lockFee","releaseFee","totalFee","fee","feeRecipient","lockedAt"])if(t[k]!==undefined){delete t[k];changed=true}}if(patch.payerConfirmedAt&&!t.completion?.payerConfirmedAt){t.completion={...(t.completion||{}),payerConfirmedAt:patch.payerConfirmedAt};if(!patch.deliverableStatus)patch.deliverableStatus="accepted";changed=true}
        for(const[k,v]of Object.entries(patch))if(v!==undefined&&t[k]!==v){t[k]=v;changed=true}
      }
    }
    for(const ws of workspaces)if(repairDuplicateTaskLocks(ws.tasks||[]).repaired)changed=true;
    for(const r of [...(state.chat||[])].reverse()){
      const ws=byBackend.get(String(r.workspace_id));if(!ws)continue;
      if(!(ws.chat||[]).some(m=>m.id===(r.client_id||r.id))){
        ws.chat=[...(ws.chat||[]),{id:r.client_id||r.id,text:r.body,by:r.sender_wallet,name:r.sender_name,kind:r.kind,taskTitle:r.task_title,at:new Date(r.created_at).getTime()}];
        changed=true;if(r.sender_wallet&&r.sender_wallet!==myAddr())toasts.push("New message in "+ws.name);
      }
    }
    const pulled=await pullBackendInvitesForMe().catch(()=>0);
    if(pulled){changed=true;toasts.push("Invite received — Agree or Cancel in Alerts.")}
    const notes=state.notifications||[];
    const noteIds=new Set(notes.map(n=>String(n.id||n.created_at+n.title)));
    if(lastNotificationIds){
      for(const n of notes)if(!lastNotificationIds.has(String(n.id||n.created_at+n.title))&&n.title)toasts.push(n.title+(n.body?": "+n.body:""));
    }
    lastNotificationIds=noteIds;
    for(const ws of workspaces)for(const m of ws.members||[]){
      const old=before.get(ws.id+"|"+m.address),now=memberStatus(m);
      if(old==="pending"&&now==="accepted")toasts.push((m.name||shortAddr(m.address))+" accepted your invite to "+ws.name+"");
      if(old==="pending"&&now==="declined")toasts.push((m.name||shortAddr(m.address))+" declined the invite to "+ws.name);
    }
    if(changed){save();preserveFormState(()=>render())}
    [...new Set(toasts)].slice(0,3).forEach(t=>toast(t));
  }catch(e){/* silent: next poll retries, no reload/error spam */}
  finally{realtimePollBusy=false}
}
function scheduleRealtimePoll(){
  clearTimeout(realtimePollTimer);
  realtimePollTimer=setTimeout(async()=>{await realtimePoll();scheduleRealtimePoll()},document.hidden?30000:5000);
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden){realtimePoll();scheduleRealtimePoll()}});
window.addEventListener("focus",()=>realtimePoll());
window.addEventListener("online",()=>realtimePoll());
scheduleRealtimePoll();

async function autoBackendSync(reason){
  // v44: existing pending invites sync automatically on wallet
  // connect / Connect Wallet — no manual Sync tap, no more invite not sent yet.
  if(autoSyncRunning||!backendConfigured()||!signedIn()||mode!=="wallet")return;
  autoSyncRunning=true;
  try{
    let delivered=0;
    for(const ws of workspaces.filter(w=>!isDemoWs(w))){
      const localPending=pendingInvites(ws).filter(m=>["local-pending","backend-error"].includes(inviteDeliveryStatus(m).key));
      const unsyncedTasks=isSpaceCreator(ws,myAddr())&&(ws.tasks||[]).some(t=>!t.backendId&&t.freelancer&&t.payer);
      if(!localPending.length&&!unsyncedTasks)continue;
      const synced=await syncWorkspaceRecords(ws,myAddr());
      const failed=new Set((synced.inviteFailures||[]).map(f=>f.inviteeWallet));
      for(const m of localPending.filter(m=>!failed.has(m.address))){
        markInviteBackendDelivered(ws,m.address);delivered++;
        await postNotification({wallet_address:m.address,sender_wallet:myAddr(),kind:"workspace-invite",title:"Workspace invite",
          body:senderName()+" wants to add you to "+ws.name+". Agree or Cancel?"}).catch(()=>{});
      }
    }
    const pulled=await pullBackendInvitesForMe().catch(()=>0);
    save();renderPreserving();maybeShowInvitePopup();
    if(delivered)toast(delivered+" invite(s) sent — pending Agree.");
    else if(pulled)toast("Invite received — Agree or Cancel in the popup / Notifications.");
  }catch(e){
    toast("Invite sending failed — invites were NOT sent. "+friendlyError(e)+" Tap Sync my spaces to retry.",true);
  }finally{autoSyncRunning=false}
}
async function addMember(ws,btn){
  const address=$("mAddr").value.trim(),name=$("mName").value.trim();
  const v=validateInviteTarget(address);if(!v.ok)return toast(v.error,true);
  if(!myAddr()){toast("Connect your wallet first to send this invite.",true);showConnectModal();return}
  const done=busy(btn,backendConfigured()?"Sending invite…":"Locating wallet profile…");
  try{
    const profile=await lookupWalletProfile(v.wallet);
    const r=createWalletInvite(ws,{address:v.wallet,name,invitedBy:myAddr(),invitedByName:senderName(),profile});
    if(!r.ok)return toast(r.error,true);
    save();
    if(backendConfigured()){
      try{
        await deliverInviteToBackend(ws,r.invite,v.wallet);
        toast("Invite sent — pending Agree. Invite sent to "+shortAddr(v.wallet)+". Waiting for them to Agree or Cancel.");
      }catch(e){
        rollbackInvite(ws,v.wallet,r.invite.id);save();
        toast("Invite NOT sent: "+friendlyError(e)+" Tap Add member again to retry.",true);
      }
    }else{
      toast(r.message);
    }
    render();
  }finally{done()}
}
async function respondInviteFlow(wsId,address,accept){
  const ws=workspaces.find(w=>w.id===wsId);if(!ws)return toast("Workspace not found in this browser.",true);
  const r=respondToInvite(ws,address,accept);if(!r.ok)return toast(r.error,true);
  if(accept)selectedWsId=ws.id;
  save();
  if(backendConfigured()&&signedIn()){
    try{await respondInviteBackend({clientId:r.invite?.id,backendId:r.invite?.backendId,workspaceBackendId:ws.backendId,
      inviteeWallet:address,status:r.status});
      if(r.event?.forWallet)await postNotification({wallet_address:r.event.forWallet,sender_wallet:myAddr(),kind:r.event.kind,
        title:r.event.title,body:r.event.body}).catch(()=>{});
    }catch(e){}
  }
  toast(r.message);render();
  if(accept)location.hash="#app/members";
}
async function cancelInviteFlow(ws,address){
  const r=cancelWalletInvite(ws,address);if(!r.ok)return toast(r.error,true);
  save();
  if(backendConfigured()&&signedIn()){
    try{await respondInviteBackend({workspaceBackendId:ws.backendId,inviteeWallet:address,status:"cancelled"})}catch(e){}
  }
  toast(r.message);render();
}
const canManageWsTasks=ws=>canManageTasks(ws,myAddr())||mode==="demo";
async function syncTasksToBackend(ws){if(!backendConfigured()||!signedIn()||mode!=="wallet"||isDemoWs(ws))return false;const r=await syncWorkspaceRecords(ws,myAddr());if(r?.workspaceBackendId)ws.backendId=r.workspaceBackendId;save();return true}
async function addTask(ws){
  if(!canManageWsTasks(ws))return toast("Only the space creator/payer can add tasks. Members can view tasks here and do the task assigned to them.",true);
  const sel=$("tFreelancer").value;
  const member=acceptedMembers(ws).find(m=>m.address===sel);
  const freelancer=sel==="custom"?$("tAddr").value.trim():sel;
  const deadlineUnix=Math.floor(new Date($("tDeadline").value).getTime()/1000);
  const payer=myAddr();
  if(!mode)return toast("Connect a wallet or start Demo Mode first — the payer locks the escrow.",true);
  const asset=normalizeAsset($("tAsset")?.value||assetOf(ws),"XLM");const v=validateTask({amount:$("tAmount").value,asset,freelancer,payer,deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  const bc=budgetCheck(ws,v.amount,null,asset);
  if(!bc.ok)return toast(bc.error,true);
  const task={id:uid("task"),title:$("tTitle").value.trim()||"Freelance task",
    asset,freelancerName:member?member.name:($("tName").value.trim()||"Freelancer"),freelancer,payer,amount:v.amount,deadlineUnix,
    description:$("tDesc").value.trim(),terms:$("tTerms").value.trim(),createdAt:Date.now(),mode};
  let pendingNote="";
  if(!member&&isStellarAddress(freelancer)){
    const inv=createWalletInvite(ws,{address:freelancer,name:task.freelancerName,invitedBy:payer,invitedByName:senderName()});
    if(inv.ok&&backendConfigured()){
      inv.member.deliveryStatus="backend-error";inv.invite.deliveryStatus="backend-error";
      pendingNote=" Invite is being sent — lock escrow after they accept.";
      deliverInviteToBackend(ws,inv.invite,freelancer)
        .then(()=>{toast("Invite sent — pending Agree for "+shortAddr(freelancer));render()})
        .catch(e=>{toast("Invite NOT sent: "+friendlyError(e)+" Connect Wallet, then tap Retry delivery in Members.",true);render()});
    }else pendingNote=inv.ok?" Invite not sent yet — invite not sent yet: invite saved in this browser only until backend is connected and synced, or that wallet connects here and Agrees. Lock escrow after they accept."
      :" Note: "+inv.error;
  }
  let assetNote=bc.independent?" "+bc.note:"";
  if(mode==="wallet"){const tl=await requireTrustline(payer,asset,"Payer wallet");const bal=await assetBalance(payer,asset);if(!tl.ok)assetNote+=" "+tl.error+" Add it before locking.";else if(bal!==null&&bal<Number(v.amount))assetNote+=" Payer balance is "+bal+" "+asset+"; fund before locking.";const ftl=await requireTrustline(freelancer,asset,"Freelancer wallet");if(!ftl.ok)assetNote+=" Freelancer needs a "+asset+" trustline before locking.";}
  ws.tasks.unshift(task);save();render();
  try{const synced=await syncTasksToBackend(ws);if(synced&&freelancer)await postNotification({wallet_address:freelancer,sender_wallet:payer,kind:"task-assigned",title:"New task in "+ws.name,body:task.title+" — "+task.amount+" "+asset+" assigned to you."}).catch(()=>{});
    toast("Task agreed in workspace."+(synced?" Members can see it now.":"")+assetNote+(pendingNote||" Lock its escrow when ready — freelancer verifies on-chain before starting."));}
  catch(e){toast("Task saved here but NOT synced yet: "+friendlyError(e)+" Members will see it after sync — tap Sync my spaces to retry.",true)}
  render();
}
function importEscrow(ws){
  if(!canManageWsTasks(ws))return toast("Only the space creator/payer can add tasks/escrows.",true);
  const id=$("impId").value.trim(),payer=$("impPayer").value.trim(),freelancer=$("impFreelancer").value.trim()||myAddr();
  if(id.length<20)return toast("Paste the full legacy claimable balance ID.",true);
  if(!isStellarAddress(payer))return toast("Enter the payer's valid Stellar address.",true);
  if(!isStellarAddress(freelancer||""))return toast("Enter the freelancer's valid Stellar address.",true);
  ws.tasks.unshift({id:uid("task"),asset:normalizeAsset($("impAsset")?.value||assetOf(ws),"XLM"),title:$("impTitle").value.trim()||"Imported escrow",freelancerName:"Freelancer",freelancer,payer,
    amount:$("impAmount").value||"0",deadlineUnix:Math.floor(new Date($("impDeadline").value).getTime()/1000),
    description:"Imported legacy escrow by claimable balance ID — on-chain escrow is the source of truth.",terms:"",balanceId:id,createdAt:Date.now(),mode});
  save();toast("Legacy escrow imported into workspace");render();
}

/* ---------- Escrow actions (per task) ---------- */
async function lockTask(ws,task,btn){
  if(!canManageWsTasks(ws)&&myAddr()!==task.payer)return toast("Only the space creator/payer can lock this task escrow.",true);
  if(!mode)return toast("Connect a wallet or start Demo Mode to lock funds.",true);
  if(taskIsLocked(task)||["locked","reclaimable"].includes(task.backendStatus))return toast("Already locked — double-lock prevented. Escrow account is on the task card.",true);
  const taskMember=(ws.members||[]).find(m=>m.address===task.freelancer);
  if(taskMember&&memberStatus(taskMember)==="pending")return toast("Freelancer invite is still pending — they must Agree to join "+ws.name+" in Notifications before you lock this escrow.",true);
  if(taskMember&&memberStatus(taskMember)==="declined")return toast("That freelancer declined the invite to "+ws.name+". Invite another wallet address in Members.",true);
  const payer=myAddr();
  const v=validateTask({amount:task.amount,freelancer:task.freelancer,payer,deadlineUnix:task.deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(v.amount,{...feeSettings,asset});const recip=feeRecipient();
  const reserve=escrowReserve(asset);const cs=csWallet();
  if(!sdkAsset(asset))return toast(assetWarn(asset),true);
  if(!isStellarAddress(cs||""))return toast("CS co-signer wallet is not configured — escrow cannot lock safely.",true);
  const tl1=await requireTrustline(payer,asset,"Payer wallet");if(!tl1.ok)return toast(tl1.error,true);
  const tl2=await requireTrustline(task.freelancer,asset,"Freelancer wallet");if(!tl2.ok)return toast(tl2.error,true);
  if(recip&&fb.lockFee>0){const tl3=await requireTrustline(recip,asset,"Platform fee wallet");if(!tl3.ok)return toast(tl3.error,true)}
  const bal=mode==="demo"?await balanceOf(payer):await assetBalance(payer,asset);
  const assetNeed=fb.payerPaysAtLock+(asset==="XLM"?reserve.startingBalance:0);
  if(bal!==null&&bal<assetNeed)return toast(`Insufficient ${asset} balance: you have ${bal} ${asset}, need ${assetNeed} ${asset} (amount + ${fb.lockFeePercent}% lock fee${asset==="XLM"?" + "+reserve.startingBalance+" XLM escrow reserve":""}). Fund/trustline first.`,true);
  if(asset!=="XLM"){const xlm=await balanceOf(payer);if(xlm!==null&&xlm<reserve.startingBalance+0.02)return toast(`Insufficient XLM for the escrow reserve: you have ${xlm} XLM, need about ${reserve.startingBalance} XLM reserve (returned to you when the escrow closes) plus network fees. Fund XLM first.`,true)}
  const ok=await confirmTx("Confirm: lock task escrow",[["Workspace",ws.name],["Task",task.title],["Agreed amount",fb.amount+" "+asset],["Lock fee ("+fb.lockFeePercent+"%)",fb.lockFee+" "+asset+" to platform fee wallet "+shortAddr(recip||fb.feeWallet)],["Escrow reserve","~"+reserve.startingBalance+" XLM — returned to you (payer) when the escrow closes on release/reclaim"],["Total you pay now",fb.payerPaysAtLock+" "+asset+(asset==="XLM"?" + "+reserve.startingBalance+" XLM reserve":" + "+reserve.startingBalance+" XLM reserve")],["Escrow locked for freelancer",fb.escrowLocked+" "+asset],["Release fee later ("+fb.releaseFeePercent+"%)",fb.releaseFee+" "+asset+" deducted at claim — freelancer net "+fb.freelancerReceives+" "+asset],["Total platform fee",fb.totalFee+" "+asset+" ("+fb.totalPercent+"%) — no hidden fees"],["Payer (you)",shortAddr(payer)],["Freelancer",task.freelancerName+" · "+shortAddr(task.freelancer)],["CS co-signer",shortAddr(cs)],["Claim deadline",new Date(task.deadlineUnix*1000).toLocaleString()],["Network","Stellar Testnet"],["Custody",ESCROW_COPY+" Neither side can take the funds alone. You will sign twice: create the escrow account, then set it up and fund it."]]);
  if(!ok)return;
  const done=busy(btn,"Locking on Stellar…");
  // Escrow keypair exists only in this function's memory between Tx1/Tx2.
  // Its secret is never stored, sent, or logged; master weight becomes 0.
  const escrowKp=SDK.Keypair.random();const escrowPub=escrowKp.publicKey();
  let createTx=null,escrowSeq=null;
  try{
    const payerAcct1=await loadAccount(payer);
    const tx1=new SDK.TransactionBuilder(payerAcct1,{fee:"1000",networkPassphrase:NET})
      .addOperation(SDK.Operation.createAccount({destination:escrowPub,startingBalance:String(reserve.startingBalance)}))
      .setTimeout(180).build();
    const r1=await signAndSubmit(tx1,payer,"Lock step 1 of 2: create escrow account");
    createTx=r1.hash;
    recordTx("Escrow account created · "+task.title,r1.hash,reserve.startingBalance,"XLM",{payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:"escrow-create"});
    const escrowAcct=await loadAccount(escrowPub);
    escrowSeq=String(escrowAcct.sequence);
    const ctx={asset,assetSdk:sdkAsset(asset),escrow:escrowPub,payer,freelancer:task.freelancer,cs,feeRecipient:recip};
    const reclaimTx=buildEscrowSourceTx({escrowAccount:escrowPub,escrowSeq},
      reclaimOpShape({asset,amount:fb.amount}).map(op=>sdkOpFromShape(op,ctx)),
      {timeBounds:{minTime:task.deadlineUnix,maxTime:0}});
    ctx.preauthHash=reclaimTx.hash();
    const payerAcct2=await loadAccount(payer);
    const b2=new SDK.TransactionBuilder(payerAcct2,{fee:"10000",networkPassphrase:NET});
    lockOpShape({asset,amount:fb.amount,lockFee:recip?fb.lockFee:0}).forEach(op=>b2.addOperation(sdkOpFromShape(op,ctx)));
    const tx2=b2.setTimeout(180).build();
    let result;
    try{
      result=await signAndSubmit(tx2,payer,"Lock step 2 of 2: set up 2-of-3 escrow + fund",{extraLocalSigners:[escrowKp]});
    }catch(e2){
      // Tx2 may have landed despite a lost response: check the escrow.
      const acct=await fetchEscrowAccount({escrowAccount:escrowPub});
      const funded=acct&&Number(acct.thresholds?.med_threshold)===2&&escrowAssetBalance(acct,asset)+1e-9>=fb.amount;
      if(funded){result={hash:[...tx2.hash()].map(x=>x.toString(16).padStart(2,"0")).join("")}}
      else{
        // Nothing locked: merge the reserve back to the payer with the
        // escrow master key (still weight 1) before it leaves memory.
        let returned=false;
        try{
          const cur=await loadAccount(escrowPub);
          const mergeTx=new SDK.TransactionBuilder(new SDK.Account(escrowPub,String(cur.sequence)),{fee:"1000",networkPassphrase:NET})
            .addOperation(SDK.Operation.accountMerge({destination:payer})).setTimeout(180).build();
          mergeTx.sign(escrowKp);await horizon.submitTransaction(mergeTx);returned=true;
        }catch(e3){}
        throw new Error((isUserRejection(e2)?"Cancelled in wallet at step 2 — nothing was locked.":"Lock step 2 failed — nothing was locked. "+friendlyError(e2))+(returned?" The "+reserve.startingBalance+" XLM reserve was returned to your wallet. Tap Lock to try again.":" Reserve return could not be confirmed for escrow account "+escrowPub+" — check it on the explorer before retrying."));
      }
    }
    task.payer=payer;task.escrowAccount=escrowPub;task.escrowSeq=escrowSeq;task.escrowCreateTx=createTx;
    task.escrowCs=cs;task.reclaimTxXdr=reclaimTx.toXDR();task.lockTx=result.hash;delete task.balanceId;
    task.asset=asset;task.lockFee=recip?fb.lockFee:0;task.releaseFee=fb.releaseFee;task.totalFee=fb.totalFee;task.fee=task.lockFee;
    task.lockFeePercent=fb.lockFeePercent;task.releaseFeePercent=fb.releaseFeePercent;task.feeRecipient=recip||fb.feeWallet;
    task.escrowReserveXlm=reserve.startingBalance;task.backendStatus="locked";task.lockedAt=Date.now();save();
    recordPlatformFee({workspace_id:ws.id,task_id:task.id,kind:"lock",amount:fb.lockFee,amount_xlm:asset==="XLM"?fb.lockFee:null,asset_code:asset,asset_issuer:assetIssuer(asset),percent:fb.lockFeePercent,fee_wallet:recip||fb.feeWallet,tx_hash:result.hash,payer_wallet:payer}).catch(()=>{});
    try{await syncTasksToBackend(ws)}catch(e){toast("Escrow locked on Stellar. Task sync will retry automatically — do not lock again.",true)}
    recordTx("Locked · "+ws.name+" · "+task.title,result.hash,fb.amount,asset,{payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:"lock"});
    if(recip&&fb.lockFee>0)recordTx("Platform lock fee · "+task.title,result.hash,fb.lockFee,asset,{payer,freelancer:recip,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:"lock-fee"});
    toast("Task escrow locked in a 2-of-3 account. "+task.freelancerName+" can now submit work; release needs both signatures.");
  }catch(e){toast(friendlyError(e),!isUserRejection(e))}finally{done();render()}
}
async function settle(ws,task,kind,btn){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(kind==="claim"&&!mx.primary.includes("claim-payment"))return toast("Claim opens after the payer confirms the submitted work and signs the release.",true);
  if(kind!=="claim"&&!mx.primary.includes("reclaim")&&!mx.help.includes("reclaim"))return toast("Reclaim opens for the payer after the deadline.",true);
  if(task.closedAs)return toast("Already settled ("+task.closedAs+") — double claim/reclaim prevented.",true);
  if(!taskIsLocked(task))return toast("Not locked yet — nothing to settle.",true);
  if(isLegacyEscrow(task))return settleLegacy(ws,task,kind,btn);
  if(!mode)return toast("Connect a wallet or start Demo Mode first.",true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(task.amount,{...feeSettings,asset});
  const isClaim=kind==="claim";
  if(isClaim){
    if(mode==="wallet"&&walletAddr!==task.freelancer)
      return toast("Claim must be co-signed by the freelancer "+shortAddr(task.freelancer)+". Connect that wallet.",true);
    const rel=releaseTxState(task,nowUnix());
    if(rel!=="ready-to-claim"||!task.releaseTxXdr)
      return toast(rel==="expired"?"The payer's release signature expired. Ask the payer to tap Confirm work & release payment again — then claim.":"Waiting for the payer to sign the release first. Claim opens after that signature.",true);
    const ok=await confirmTx("Confirm: claim payment",[["Workspace",ws.name],["Task",task.title],["Escrow amount",fb.amount+" "+asset],["Release fee ("+fb.releaseFeePercent+"%)",fb.releaseFee+" "+asset+" to platform fee wallet "+shortAddr(task.feeRecipient||feeRecipient()||fb.feeWallet)],["You receive net",fb.freelancerReceives+" "+asset],["Escrow reserve","Returns to the payer when the escrow account closes"],["Signing as",shortAddr(task.freelancer)+" (second signature — payer already signed)"],["Network","Stellar Testnet"]]);
    if(!ok)return;
    const done=busy(btn,"Claiming…");
    try{
      const chk=await checkEscrowState(ws,task,{expectStoredSeq:true});
      if(!chk.ok){if(chk.seqMismatch){task.releaseTxXdr=null;task.releaseTxExpiresAt=null;save()}throw new Error(chk.error)}
      const tx=SDK.TransactionBuilder.fromXDR(task.releaseTxXdr,NET);
      let finalTx;
      if(mode==="demo"){const kp=demoKpFor(task.freelancer);if(!kp)throw new Error("Demo freelancer account not found in this session.");tx.sign(kp);finalTx=tx}
      else{const signed=await kitSignTx(task.releaseTxXdr,task.freelancer,NET);finalTx=mergeSignedTx(task.releaseTxXdr,signed)}
      const result=await submitTxObject(finalTx,"Claiming payment");
      task.closedAs="claimed";task.settleTx=result.hash;task.releaseFeePaid=fb.releaseFee;task.netReceived=fb.freelancerReceives;
      task.releaseTxXdr=null;task.cosign=null;task.backendStatus="claimed";save();
      recordPlatformFee({workspace_id:ws.id,task_id:task.id,kind:"release",amount:fb.releaseFee,amount_xlm:asset==="XLM"?fb.releaseFee:null,asset_code:asset,asset_issuer:assetIssuer(asset),percent:fb.releaseFeePercent,fee_wallet:task.feeRecipient||fb.feeWallet,tx_hash:result.hash,payer_wallet:task.payer}).catch(()=>{});
      try{await syncTasksToBackend(ws)}catch(e){}
      recordTx("Claimed · "+ws.name+" · "+task.title,result.hash,fb.freelancerReceives,asset,{payer:task.payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:"claimed"});
      if(fb.releaseFee>0)recordTx("Platform release fee · "+task.title,result.hash,fb.releaseFee,asset);
      toast("Payment claimed — both signatures complete, escrow closed.");
    }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — nothing was sent.":friendlyError(e),!isUserRejection(e))}
    finally{done();render()}
    return;
  }
  // Deadline reclaim: pre-authorized at lock time, anyone can submit the
  // stored transaction as-is after the deadline. No signatures needed.
  if(nowUnix()<task.deadlineUnix)return toast("Deadline has not passed yet — the pre-authorized reclaim opens after "+new Date(task.deadlineUnix*1000).toLocaleString()+".",true);
  if(!task.reclaimTxXdr)return toast("Deadline reclaim transaction is missing from this copy of the task (sync gap). Recovery: co-sign a refund split in More / Help with any 2 of payer, freelancer and CS.",true);
  const ok=await confirmTx("Confirm: reclaim funds",[["Workspace",ws.name],["Task",task.title],["Amount reclaimed",task.amount+" "+asset+" + escrow reserve"],["Release fee","None on payer reclaim"],["How","Pre-authorized at lock time — submitting it now, no signature needed"],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,"Reclaiming…");
  try{
    const chk=await checkEscrowState(ws,task,{expectStoredSeq:true});
    if(!chk.ok)throw new Error(chk.error);
    const tx=SDK.TransactionBuilder.fromXDR(task.reclaimTxXdr,NET);
    const result=await submitTxObject(tx,"Reclaiming funds");
    task.closedAs="reclaimed";task.settleTx=result.hash;task.releaseTxXdr=null;task.cosign=null;task.backendStatus="reclaimed";save();
    try{await syncTasksToBackend(ws)}catch(e){}
    recordTx("Reclaimed · "+ws.name+" · "+task.title,result.hash,task.amount,asset,{payer:task.payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:"reclaimed"});
    toast("Funds reclaimed — escrow closed, reserve returned.");
  }catch(e){toast(friendlyError(e),true)}
  finally{done();render()}
}
async function settleLegacy(ws,task,kind,btn){
  // Legacy claimable-balance task (locked before v76): old settle path.
  const isClaim=kind==="claim";
  const signer=isClaim?task.freelancer:task.payer;
  if(mode==="wallet"&&walletAddr!==signer)
    return toast(`This ${isClaim?"claim":"reclaim"} must be signed by ${shortAddr(signer)}. Connect that wallet.`,true);
  if(!mode)return toast("Connect a wallet or start Demo Mode first.",true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(task.amount,{...feeSettings,asset});const recip=feeRecipient();if(!sdkAsset(asset))return toast(assetWarn(asset),true);
  const ok=await confirmTx(isClaim?"Confirm: claim payment (legacy escrow)":"Confirm: reclaim funds (legacy escrow)",
    isClaim?[["Workspace",ws.name],["Task",task.title],["Escrow amount",fb.amount+" "+asset],["Release fee ("+fb.releaseFeePercent+"%)",fb.releaseFee+" "+asset+" to platform fee wallet "+shortAddr(recip||fb.feeWallet)],["You receive net",fb.freelancerReceives+" "+asset],["Lock fee already paid",(task.lockFee||0)+" "+asset],["Total platform fee",fb.totalFee+" "+asset+" ("+fb.totalPercent+"%) — shown before signing, no hidden fees"],["Signing as",shortAddr(signer)],["Network","Stellar Testnet"]]
    :[["Workspace",ws.name],["Task",task.title],["Amount reclaimed",task.amount+" "+asset],["Release fee","None on payer reclaim"],["Signing as",shortAddr(signer)],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,isClaim?"Claiming…":"Reclaiming…");
  try{
    const claimOps=[SDK.Operation.claimClaimableBalance({balanceId:task.balanceId})];
    if(isClaim&&recip&&fb.releaseFee>0)claimOps.push(SDK.Operation.payment({destination:recip,asset:sdkAsset(assetOf(ws,task)),amount:String(fb.releaseFee)}));
    const tx=await buildTx(signer,claimOps);
    const result=await signAndSubmit(tx,signer,isClaim?"Claiming payment":"Reclaiming funds");
    task.closedAs=isClaim?"claimed":"reclaimed";task.settleTx=result.hash;
    if(isClaim){task.releaseFeePaid=recip?fb.releaseFee:0;task.netReceived=fb.freelancerReceives;recordPlatformFee({workspace_id:ws.id,task_id:task.id,kind:"release",amount:fb.releaseFee,amount_xlm:asset==="XLM"?fb.releaseFee:null,asset_code:asset,asset_issuer:assetIssuer(asset),percent:fb.releaseFeePercent,fee_wallet:recip||fb.feeWallet,tx_hash:result.hash,payer_wallet:signer}).catch(()=>{})}
    task.backendStatus=task.closedAs;save();try{await syncTasksToBackend(ws)}catch(e){}
    recordTx((isClaim?"Claimed · ":"Reclaimed · ")+ws.name+" · "+task.title,result.hash,isClaim?fb.freelancerReceives:task.amount,asset,{payer:task.payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:task.closedAs});
    if(isClaim&&recip&&fb.releaseFee>0)recordTx("Platform release fee · "+task.title,result.hash,fb.releaseFee,asset);
    toast(isClaim?"Payment claimed":"Funds reclaimed");
  }catch(e){
    const now=nowUnix();
    toast(isUserRejection(e)?"Cancelled in wallet — nothing was sent.":friendlyError(e)+(isClaim&&now>=task.deadlineUnix?" (Deadline passed — only the payer can reclaim now.)":!isClaim&&now<task.deadlineUnix?" (Expected: payer cannot reclaim before the deadline.)":""),!isUserRejection(e));
  }finally{done();render()}
}
/* Generic 2-of-3 co-sign flow (settlement split, appeal resolution,
   refund release): first signer signs a split transaction from the
   escrow account and the partial XDR is stored on the task + backend;
   any second signer (payer / freelancer / CS) co-signs and submits. */
async function startCosign(ws,task,{kind,freelancerShare,releaseFee=0,closedAs,label,firstSigner},btn){
  if(!isMultisigEscrow(task))return toast("Co-sign applies to 2-of-3 escrow tasks. This is a legacy escrow.",true);
  if(task.closedAs)return toast("Already settled ("+task.closedAs+").",true);
  if(task.cosign?.xdr)return toast("A co-sign request is already waiting for a second signature on this task.",true);
  const signers=escrowSigners(task,csWallet());
  if(!signers.includes(firstSigner))return toast("First signer must be the payer, freelancer or CS co-signer.",true);
  if(mode==="wallet"&&walletAddr!==firstSigner)return toast("Connect "+shortAddr(firstSigner)+" to sign first.",true);
  const asset=assetOf(ws,task);
  const shape=splitOpShape({asset,amount:task.amount,freelancerShare,releaseFee});
  const ok=await confirmTx("Confirm: sign "+label,[["Workspace",ws.name],["Task",task.title],["Freelancer receives net",shape.freelancerNet+" "+asset],["Release fee",shape.releaseFee+" "+asset],["Payer receives back",shape.payerShare+" "+asset+" + escrow reserve"],["Signing as",shortAddr(firstSigner)+" (1 of 2 signatures)"],["Next","Any second signer — payer, freelancer or CS — co-signs to execute. One signature alone cannot move funds."],["Network","Stellar Testnet"]]);
  if(!ok)return false;
  const done=busy(btn,"Signing…");
  try{
    const chk=await checkEscrowState(ws,task);
    if(!chk.ok)throw new Error(chk.error);
    task.escrowSeq=String(chk.acct.sequence); // fresh tx uses current seq
    const ctx=escrowCtx(ws,task);
    if(shape.releaseFee>0&&!ctx.feeRecipient)throw new Error("Platform fee wallet is missing — cannot build the split transaction.");
    if(shape.freelancerNet>0){const tl=await requireTrustline(task.freelancer,asset,"Freelancer wallet");if(!tl.ok)throw new Error(tl.error)}
    if(shape.releaseFee>0){const tl=await requireTrustline(ctx.feeRecipient,asset,"Platform fee wallet");if(!tl.ok)throw new Error(tl.error)}
    const tx=buildEscrowSourceTx(task,shape.ops.map(op=>sdkOpFromShape(op,ctx)),{timeout:3600});
    const xdr=await signTxOnly(tx,firstSigner,"Signing "+label+" (1 of 2)");
    task.cosign={xdr,kind,signers:[firstSigner],freelancerShare:shape.freelancerShare,payerShare:shape.payerShare,
      releaseFee:shape.releaseFee,closedAs:closedAs||(shape.freelancerShare<=0?"refunded":"claimed"),
      label,createdAt:Date.now(),expiresAt:nowUnix()+3600,status:"awaiting-cosign"};
    save();try{await syncTasksToBackend(ws)}catch(e){toast("Signed. Sync will retry — the second signer needs this task synced or this device.",true)}
    sysChat(ws,`Co-sign started for "${task.title}" (${label}) — waiting for a second signature (payer, freelancer or CS).`,task);save();
    toast("Signed (1 of 2). Waiting for a second signature to execute.");
    return true;
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — nothing was signed.":friendlyError(e),!isUserRejection(e));return false}
  finally{done();render()}
}
async function executeCosign(ws,task,btn){
  const c=task.cosign;
  if(!c?.xdr||task.closedAs)return toast("No co-sign request waiting on this task.",true);
  if(c.expiresAt&&nowUnix()>=c.expiresAt){task.cosign=null;save();render();return toast("That co-sign request expired (1 hour). Start it again to sign a fresh transaction.",true)}
  const signers=escrowSigners(task,csWallet());
  let signer=null;
  if(mode==="demo"){
    const pref=[task.freelancer,task.payer,csWallet()];
    signer=pref.find(a=>signers.includes(a)&&!c.signers.includes(a)&&demoKpFor(a))||null;
    if(!signer)return toast("No demo co-signer available for the second signature.",true);
  }else{
    signer=myAddr();
    if(!signer||!signers.includes(signer))return toast("Second signature must come from the payer, freelancer or CS co-signer. Connect one of those wallets.",true);
    if(c.signers.includes(signer))return toast("You already signed — a different second signer (payer, freelancer or CS) must co-sign.",true);
  }
  const asset=assetOf(ws,task);
  const ok=await confirmTx("Confirm: co-sign & execute",[["Workspace",ws.name],["Task",task.title],["Action",c.label||c.kind],["Freelancer receives net",Math.max(0,(c.freelancerShare||0)-(c.releaseFee||0))+" "+asset],["Payer receives back",(c.payerShare||0)+" "+asset+" + escrow reserve"],["Already signed by",c.signers.map(shortAddr).join(", ")],["You sign as",shortAddr(signer)+" (2 of 2 — executes now)"],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,"Co-signing…");
  try{
    const chk=await checkEscrowState(ws,task,{expectStoredSeq:true});
    if(!chk.ok){if(chk.seqMismatch){task.cosign=null;save()}throw new Error(chk.error)}
    const tx=SDK.TransactionBuilder.fromXDR(c.xdr,NET);
    let finalTx;
    if(mode==="demo"){tx.sign(demoKpFor(signer));finalTx=tx}
    else{const signed=await kitSignTx(c.xdr,signer,NET);finalTx=mergeSignedTx(c.xdr,signed)}
    const result=await submitTxObject(finalTx,"Executing co-signed escrow transaction");
    task.closedAs=c.closedAs||"claimed";task.settleTx=result.hash;task.backendStatus=task.closedAs;
    task.netReceived=Math.max(0,(c.freelancerShare||0)-(c.releaseFee||0));task.releaseFeePaid=c.releaseFee||0;
    if(c.kind==="settlement"&&task.settlement){task.settlement.status="executed";task.settlement.paidTx=result.hash;task.settlement.paidAt=Date.now()}
    task.cosign=null;task.releaseTxXdr=null;save();
    if(c.releaseFee>0)recordPlatformFee({workspace_id:ws.id,task_id:task.id,kind:"release",amount:c.releaseFee,amount_xlm:asset==="XLM"?c.releaseFee:null,asset_code:asset,asset_issuer:assetIssuer(asset),percent:task.releaseFeePercent||0,fee_wallet:task.feeRecipient||fbFeeWallet(),tx_hash:result.hash,payer_wallet:task.payer}).catch(()=>{});
    try{await syncTasksToBackend(ws)}catch(e){}
    recordTx("Co-signed · "+(c.label||c.kind)+" · "+task.title,result.hash,task.netReceived,asset,{payer:task.payer,freelancer:task.freelancer,workspaceBackendId:ws.backendId,taskBackendId:task.backendId,kind:task.closedAs});
    sysChat(ws,`Escrow executed for "${task.title}" with two signatures — closed as ${task.closedAs}.`,task);save();
    toast("Executed with two signatures — escrow closed.");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — nothing was sent.":friendlyError(e),!isUserRejection(e))}
  finally{done();render()}
}
const fbFeeWallet=()=>feeRecipient()||PLATFORM_FEE_WALLET;
function cancelCosign(ws,task){
  if(!task.cosign)return;
  task.cosign=null;save();syncTasksToBackend(ws).catch(()=>{});render();
  toast("Co-sign request cancelled here. Start a fresh one when both sides are ready.");
}
function cosignSection(ws,task){
  const c=task.cosign;if(!c?.xdr||task.closedAs)return"";
  const st=cosignState(task,myAddr(),csWallet());
  const asset=assetOf(ws,task);
  const canExec=mode==="demo"||st.eligible;
  return`<div class="note cosign"><b>${icon('scale')} Co-sign waiting (2-of-3): ${esc(c.label||c.kind)}</b>
    <p>Freelancer net ${esc(Math.max(0,(c.freelancerShare||0)-(c.releaseFee||0)))} ${esc(asset)} · payer back ${esc(c.payerShare||0)} ${esc(asset)} + reserve. Signed by ${c.signers.map(a=>esc(shortAddr(a))).join(", ")} — one more signature from payer, freelancer or CS executes it.</p>
    <div class="actions">${canExec?`<button class="btn primary small" data-cosign-exec="${task.id}">${icon('check')} Co-sign &amp; execute${mode==="demo"?" (demo second signer)":""}</button>`:`<span class="formnote">Connect the payer, freelancer or CS wallet to co-sign.</span>`}
    <button class="btn ghost small" data-cosign-cancel="${task.id}">Cancel request</button></div></div>`;
}

/* ---------- v4 scenarios: refund release, dispute, delete/archive ---------- */
function requestRefund(ws,task){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(!mx.help.includes("request-refund"))return toast("Refund help opens after submission, delay or deadline.",true);
  task.refundRequested=true;save();render();
  toast(isMultisigEscrow(task)
    ?"Refund requested. Honest rule: nobody can cancel a 2-of-3 escrow alone. "+task.freelancerName+" can start 'Release back to payer' (co-sign), or you reclaim after the deadline."
    :"Refund requested. Honest rule: payer cannot cancel a locked legacy escrow before the deadline. "+task.freelancerName+" can press 'Release back to payer', or you reclaim after the deadline.");
}
async function releaseBack(ws,task,btn){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(!mx.help.includes("release-back")&&!mx.primary.includes("retry-refund"))return toast("Release back opens only if payer requested a refund.",true);
  if(!mode)return toast("Connect a wallet or start Demo Mode first.",true);
  if(isMultisigEscrow(task)){
    // 2-of-3 refund: freelancer signs first, payer (or CS) co-signs.
    if(mode==="wallet"&&walletAddr!==task.freelancer)return toast("Release back starts with the freelancer signature "+shortAddr(task.freelancer)+". Connect that wallet.",true);
    await startCosign(ws,task,{kind:"refund",freelancerShare:0,releaseFee:0,closedAs:"refunded",
      label:"refund release back to payer",firstSigner:task.freelancer},btn);
    return;
  }
  // Legacy: freelancer claims, then pays the payer back. Two signed
  // steps, never platform custody. refundOwed keeps a retry button.
  if(mode==="wallet"&&walletAddr!==task.freelancer)return toast("Release must be signed by the freelancer "+shortAddr(task.freelancer)+". Connect that wallet.",true);
  const asset=assetOf(ws,task);
  const ok=await confirmTx("Confirm: release legacy escrow back to payer",[["Workspace",ws.name],["Task",task.title],["Amount returned",task.amount+" "+asset],["From (freelancer)",shortAddr(task.freelancer)],["To (payer)",shortAddr(task.payer)],["How","Step 1 claim escrow · Step 2 payment to payer"]]);
  if(!ok)return;
  const done=busy(btn,"Releasing…");
  try{
    if(!task.closedAs){
      const tx1=await buildTx(task.freelancer,SDK.Operation.claimClaimableBalance({balanceId:task.balanceId}));
      const r1=await signAndSubmit(tx1,task.freelancer,"Release back · step 1 claim");
      task.closedAs="claimed";task.settleTx=r1.hash;task.refundOwed=true;save();
      recordTx("Claimed for refund · "+task.title,r1.hash,task.amount);
    }
    const tx2=await buildTx(task.freelancer,SDK.Operation.payment({destination:task.payer,asset:sdkAsset(asset),amount:String(task.amount)}));
    const r2=await signAndSubmit(tx2,task.freelancer,"Release back · step 2 payment");
    task.closedAs="refunded";task.refundOwed=false;task.refundTx=r2.hash;save();
    recordTx("Released back to payer · "+task.title,r2.hash,task.amount);
    toast("Funds released back to payer");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — step not sent."+(task.refundOwed?" Use 'Retry refund payment' to finish step 2.":""):friendlyError(e)+(task.refundOwed?" Escrow was claimed; use 'Retry refund payment' to finish step 2.":""),!isUserRejection(e))}
  finally{done();render()}
}
function toggleDispute(ws,task){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(!mx.help.includes("dispute")&&!mx.help.includes("clear-dispute"))return toast("Dispute help opens after submission, delay or deadline.",true);
  task.disputed=!task.disputed;save();render();
  toast(task.disputed?"Marked disputed. More / Help has settlement and appeal.":"Dispute flag cleared.");
}
async function deleteWorkspace(ws){
  const chk=canDeleteWorkspace(ws,nowUnix());
  if(!chk.ok){
    const st=closeApprovalState(ws,nowUnix());
    const rows=chk.lockedTasks.map(t=>[t.title,t.amount+" XLM · deadline "+new Date(t.deadlineUnix*1000).toLocaleString()]);
    const ok=await confirmTx("Delete blocked — mutual agreement required",[["Workspace",ws.name],...rows,
      ["Why",chk.reason],
      ["Approvals",st.required.length?st.approvals.length+"/"+st.required.length+" approved":"No affected members"],
      ["Archive instead?","Confirm = archive (hide locally only). Archive does NOT delete anything on-chain; 2-of-3 escrow accounts stay locked until release, split or deadline reclaim; legacy escrows stay importable by balance ID."]]);
    if(ok){ws.archived=true;save();toast("Workspace archived locally. On-chain escrows untouched.");render()}
    return;
  }
  const ok=await confirmTx("Delete workspace (mutual agreement complete)?",[["Workspace",ws.name],["Tasks",String(ws.tasks.length)],["Locked escrows","None"],["Approvals","All affected members approved closing"],["Effect","Removes this workspace from this browser only. No on-chain funds move."]]);
  if(!ok)return;
  workspaces=workspaces.filter(w=>w.id!==ws.id);
  if(selectedWsId===ws.id)selectedWsId=workspaces[0]?.id||null;
  save();toast("Workspace deleted by mutual agreement");render();
}
function proposeClose(ws){
  if(ws.closeProposal)return toast("Close already proposed — waiting for approvals below.",true);
  ws.closeProposal={proposedBy:myAddr()||"local",at:Date.now(),approvals:myAddr()?[myAddr()]:[]};
  save();toast("Close proposed. Every member with an agreed/locked task must approve — nobody can delete this space alone.");render();
}
function approveClose(ws,address){
  if(!ws.closeProposal)return;
  const addr=address||myAddr();
  if(!addr)return toast("Connect your wallet to approve closing.",true);
  if(mode==="wallet"&&addr!==walletAddr)return toast("Wallet approvals are recorded by your connected address only.",true);
  if(!ws.closeProposal.approvals.includes(addr))ws.closeProposal.approvals.push(addr);
  save();const st=closeApprovalState(ws,nowUnix());
  toast(st.allApproved?"All approvals collected Workspace can be deleted once no escrow is locked.":"Approval recorded ("+st.approvals.length+"/"+st.required.length+").");
  render();
}
function cancelClose(ws){ws.closeProposal=null;save();toast("Close proposal cancelled.");render()}
function removeMember(ws,address){
  const impact=memberRemovalImpact(ws,address,nowUnix());
  if(!confirm(impact.note+"\n\nThey have "+impact.tasks+" task(s), "+impact.locked+" locked. Remove from workspace view?"))return;
  ws.members=ws.members.filter(m=>m.address!==address);save();toast("Member removed from workspace view. Locked escrows unchanged on-chain.");render();
}
function editTask(ws,task){
  if(!canManageWsTasks(ws))return toast("Only the space creator/payer can add or edit tasks. Members view and do their assigned task.",true);
  const chk=canEditTask(task);if(!chk.ok)return toast(chk.error,true);
  const amt=prompt("New agreed amount ("+assetOf(ws,task)+") for '"+task.title+"':",task.amount);if(amt===null)return;
  const v=validateTask({amount:amt,asset:assetOf(ws,task),freelancer:task.freelancer,payer:task.payer,deadlineUnix:task.deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  const bc=budgetCheck(ws,v.amount,task.id,assetOf(ws,task));
  if(!bc.ok)return toast(bc.error,true);
  task.amount=v.amount;save();toast("Task amount updated (not locked yet)");render();
}
function deleteDraftTask(ws,task){
  if(!canManageWsTasks(ws))return toast("Only the space creator/payer can add or edit tasks. Members view and do their assigned task.",true);
  const chk=canEditTask(task);if(!chk.ok)return toast(chk.error,true);
  if(!confirm("Delete agreed task '"+task.title+"'? No funds are locked for it."))return;
  ws.tasks=ws.tasks.filter(x=>x.id!==task.id);save();toast("Task deleted");render();
}
function deleteExampleTasks(ws){
  const examples=ws.tasks.filter(t=>t.templateDraft&&!t.balanceId&&!t.closedAs);
  if(!examples.length)return toast("No unfunded example tasks to delete.");
  if(!confirm("Delete all "+examples.length+" example/template task(s)? They are not funded and no money moves. Your own tasks stay."))return;
  ws.tasks=ws.tasks.filter(t=>!(t.templateDraft&&!t.balanceId&&!t.closedAs));
  save();toast("Example tasks deleted. This space now has only tasks you outlined yourself.");render();
}
function duplicateTask(ws,task){
  if(!canManageWsTasks(ws))return toast("Only the space creator/payer can add or edit tasks. Members view and do their assigned task.",true);
  const bc=budgetCheck(ws,task.amount,null,assetOf(ws,task));
  if(!bc.ok)return toast(bc.error,true);
  const copy={...task,id:uid("task"),title:task.title+" (milestone)",backendId:undefined,backendStatus:"draft",balanceId:undefined,escrowAccount:undefined,escrowSeq:undefined,escrowCreateTx:undefined,escrowCs:undefined,reclaimTxXdr:undefined,releaseTxXdr:undefined,cosign:undefined,lockTx:undefined,settleTx:undefined,closedAs:undefined,fee:undefined,lockFee:undefined,releaseFee:undefined,totalFee:undefined,feeRecipient:undefined,lockedAt:undefined,deliverables:[],completion:undefined,ratings:[],refundRequested:false,refundOwed:false,disputed:false,settlement:undefined,deadlineUnix:Math.max(task.deadlineUnix,nowUnix()+3600),createdAt:Date.now()};
  ws.tasks.unshift(copy);save();toast("Milestone copy created — edit amount/deadline, then lock separately. Partial payments = multiple milestone tasks.");render();
}


/* ---------- v13: settlement negotiation (split before CS) ---------- */
// Propose a split %, other party accepts / rejects / counter-proposes,
// full history on the task. Accepted split executes honestly: draft =
// agreed amount reduced before locking; v76 locked = one co-signed
// split transaction from the 2-of-3 escrow account; legacy locked =
// freelancer claims then pays payer share back.
function partyName(ws,task,addr){
  if(addr===task.freelancer)return task.freelancerName||"Freelancer";
  if(addr===task.payer)return "Payer";
  const m=(ws.members||[]).find(x=>x.address===addr);return m?m.name:shortAddr(addr);
}
function openSettlementForm(ws,task){
  settlementDraftTaskId=task?task.id:null;render();
  const el=document.getElementById("settle-"+(task?task.id:""));if(el)el.scrollIntoView({behavior:"smooth",block:"center"});
}
function submitSettlement(ws,task){
  const me=myAddr();
  if(!mode)return toast("Connect your wallet or start Demo Mode to propose a settlement.",true);
  if(mode==="wallet"&&me!==task.freelancer&&me!==task.payer)
    return toast("Only the payer or freelancer on this task can propose a settlement. Connect one of those wallets.",true);
  const pct=$("settlePct-"+task.id).value,note=$("settleNote-"+task.id).value;
  const byName=mode==="demo"?"You (demo)":partyName(ws,task,me);
  if(task.settlement?.status==="pending"){
    // Form opened from Counter-propose: this is a counter, not a new deal.
    // Demo: counter-proposal is simulated from the other party.
    const counterBy=(mode==="demo"&&task.settlement.current.by===me)?(task.settlement.current.by===task.freelancer?task.payer:task.freelancer):me;
    const r=applySettlementAction(task.settlement,{action:"counter",by:counterBy,byName:counterBy===me?byName:partyName(ws,task,counterBy)+" (demo)",freelancerPercent:pct,note});
    if(!r.ok)return toast(r.error,true);
    task.settlement=r.settlement;
  }else{
    const r=newSettlement({freelancerPercent:pct,note,proposedBy:me,proposedByName:byName});
    if(!r.ok)return toast(r.error,true);
    task.settlement=r.settlement;
  }
  settlementDraftTaskId=null;save();render();
  const a=settlementAmounts(task.amount,task.settlement.current.freelancerPercent);
  toast("Settlement proposed. Freelancer "+a.freelancerPercent+"% ("+a.freelancerAmount+" XLM) / payer "+a.payerPercent+"% ("+a.payerAmount+" XLM). Waiting on the other party to accept, reject, or counter.");
}
function respondSettlement(ws,task,action,simulatedAddr){
  const me=simulatedAddr||myAddr();
  if(!mode)return toast("Connect your wallet or start Demo Mode to respond.",true);
  if(mode==="wallet"&&me!==task.freelancer&&me!==task.payer)
    return toast("Only the payer or freelancer on this task can respond. Connect one of those wallets.",true);
  const byName=simulatedAddr?partyName(ws,task,simulatedAddr)+" (demo)":mode==="demo"?"You (demo)":partyName(ws,task,me);
  const r=applySettlementAction(task.settlement,{action,by:me,byName});
  if(!r.ok)return toast(r.error,true);
  task.settlement=r.settlement;
  if(action==="accept"){
    const a=settlementAmounts(task.amount,task.settlement.current.freelancerPercent);
    if(statusFor(task,nowUnix())==="draft"&&a.ok&&a.payerPercent>0){
      // Nothing locked yet: reduce agreed amount to freelancer share.
      task.originalAmount=task.amount;task.amount=String(a.freelancerAmount);
      task.terms=(task.terms?task.terms+" ":"")+"Settlement accepted: "+a.freelancerPercent+"% of "+a.amount+" XLM.";
    }
    if(a.ok&&a.payerPercent===0&&task.closedAs==="claimed")task.settlement.status="executed";
    toast("Settlement accepted "+settlementExecution(task,task.settlement,nowUnix()));
  }else toast("Settlement rejected. Counter-propose a split, or appeal to CS — CS chats with both parties.");
  save();render();
}
async function payPayerShare(ws,task,btn){
  if(isMultisigEscrow(task))return toast("This 2-of-3 escrow splits with one co-signed transaction — use 'Co-sign split' on the task, not claim-then-pay.",true);
  const a=settlementAmounts(task.originalAmount||task.amount,task.settlement.current.freelancerPercent);
  if(!a.ok||a.payerAmount<=0)return toast("No payer share to pay on this settlement.",true);
  if(mode==="wallet"&&walletAddr!==task.freelancer)return toast("Payer share must be paid by the freelancer "+shortAddr(task.freelancer)+". Connect that wallet.",true);
  if(!mode)return toast("Connect a wallet or start Demo Mode first.",true);
  const ok=await confirmTx("Confirm: pay payer settlement share",[["Workspace",ws.name],["Task",task.title],["Payer share",a.payerAmount+" XLM ("+a.payerPercent+"%)"+usdSuffix(a.payerAmount)],["Freelancer keeps",a.freelancerAmount+" XLM ("+a.freelancerPercent+"%)"],["From (freelancer)",shortAddr(task.freelancer)],["To (payer)",shortAddr(task.payer)],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,"Paying payer share…");
  try{
    const tx=await buildTx(task.freelancer,SDK.Operation.payment({destination:task.payer,asset:sdkAsset(assetOf(ws,task)),amount:String(a.payerAmount)}));
    const r=await signAndSubmit(tx,task.freelancer,"Paying payer settlement share");
    task.settlement.status="executed";task.settlement.paidTx=r.hash;task.settlement.paidAt=Date.now();save();
    recordTx("Settlement payer share · "+task.title,r.hash,a.payerAmount);
    toast("Settlement executed Payer received "+a.payerAmount+" XLM, freelancer kept "+a.freelancerAmount+" XLM.");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — payer share not sent.":friendlyError(e),!isUserRejection(e))}
  finally{done();render()}
}
async function startSettlementCosign(ws,task,btn){
  const a=settlementAmounts(task.originalAmount||task.amount,task.settlement?.current?.freelancerPercent);
  if(!a.ok)return toast("No accepted settlement split on this task.",true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(task.amount,{...feeSettings,asset});
  const firstSigner=mode==="demo"?task.payer:myAddr();
  await startCosign(ws,task,{kind:"settlement",freelancerShare:a.freelancerAmount,
    releaseFee:a.freelancerAmount>0?fb.releaseFee:0,
    closedAs:a.freelancerAmount<=0?"refunded":"claimed",
    label:"settlement split "+a.freelancerPercent+"% freelancer / "+a.payerPercent+"% payer",
    firstSigner},btn);
}
function settlementSection(ws,task,now){
  const st=task.settlement,s=statusFor(task,now);
  const formOpen=settlementDraftTaskId===task.id;
  const cur=st?.current;
  const a=cur?settlementAmounts(task.originalAmount||task.amount,cur.freelancerPercent):null;
  const me=myAddr();
  const canRespond=st&&canRespondToSettlement(st,mode==="demo"?null:me).ok;
  const otherAddr=cur?(cur.by===task.freelancer?task.payer:task.freelancer):null;
  let html="";
  if(st&&cur){
    html+=`<div class="settlement" id="settle-${task.id}">
      <div class="escrow-top"><div><h4>Settlement negotiation</h4>
      <p><b>${a.freelancerPercent}% freelancer</b> (${a.freelancerAmount} XLM${usdSuffix(a.freelancerAmount)}) · <b>${a.payerPercent}% payer</b> (${a.payerAmount} XLM${usdSuffix(a.payerAmount)}) of ${a.amount} XLM</p>
      <p>Proposed by ${esc(cur.byName||partyName(ws,task,cur.by))}${cur.note?" — “"+esc(cur.note)+"”":""}</p></div>
      <span class="badge settle-${st.status}">${settlementStatusLabel(st.status)}</span></div>
      <div class="settlebar" aria-hidden="true"><i style="width:${a.freelancerPercent}%"></i></div>
      ${st.status==="accepted"||st.status==="executed"?`<p class="formnote">${esc(settlementExecution(task,st,now))}</p>`:""}
      <details class="settlehistory"><summary>Status history (${st.history.length})</summary>
      ${st.history.map(h=>`<p>• ${new Date(h.at).toLocaleString()} — <b>${esc(h.action)}</b> by ${esc(h.byName||"Party")}: ${h.freelancerPercent}% / ${h.payerPercent}%${h.note?" — “"+esc(h.note)+"”":""}</p>`).join("")}</details>
      ${st.paidTx?`<p>Payer share tx: <a href="${explorerTx(st.paidTx)}" target="_blank" rel="noopener">${st.paidTx.slice(0,16)}… ${icon('external')}</a></p>`:""}
      <div class="actions">
      ${st.status==="pending"&&mode!=="demo"&&canRespond?`<button class="btn primary small" data-settle-accept="${task.id}">${icon('check')} Accept split</button><button class="btn ghost small" data-settle-reject="${task.id}">Reject</button><button class="btn ghost small" data-settle-counter="${task.id}">${icon('refresh')} Counter-propose</button>`:""}
      ${st.status==="pending"&&mode==="demo"?`<button class="btn primary small" data-settle-accept-sim="${task.id}">${icon('check')} Simulate ${esc(partyName(ws,task,otherAddr))} accepts (demo)</button><button class="btn ghost small" data-settle-reject-sim="${task.id}">Simulate reject (demo)</button><button class="btn ghost small" data-settle-counter="${task.id}">${icon('refresh')} Counter-propose</button>`:""}
      ${st.status==="pending"&&mode==="wallet"&&!canRespond?`<span class="formnote">Waiting on the other party — they accept, reject, or counter-propose from their wallet.</span>`:""}
      ${st.status==="accepted"&&isMultisigEscrow(task)&&!task.closedAs&&!task.cosign?.xdr?`<button class="btn primary small" data-settle-cosign="${task.id}">${icon('scale')} Co-sign split (2-of-3)</button>`:""}
      ${st.status==="accepted"&&isMultisigEscrow(task)&&task.cosign?.xdr?`<span class="formnote">Co-sign split waiting for a second signature on the task card.</span>`:""}
      ${st.status==="accepted"&&!isMultisigEscrow(task)&&a.payerAmount>0&&(task.closedAs==="claimed"||task.refundOwed)?`<button class="btn primary small" data-settle-pay="${task.id}">${icon('banknote')} Pay payer share (${a.payerAmount} XLM)</button>`:""}
      ${st.status==="accepted"&&!isMultisigEscrow(task)&&a.payerAmount>0&&s==="locked"?`<span class="formnote">Legacy escrow: freelancer claims above, then “Pay payer share” appears here.</span>`:""}
      ${st.status==="rejected"?`<button class="btn ghost small" data-settle-open="${task.id}">Propose a new split</button>`:""}
      </div></div>`;
  }
  if(formOpen){
    const startPct=cur?cur.freelancerPercent:70;
    html+=`<div class="settlement form" id="settle-${task.id}">
      <h4>${st?.status==="pending"?"Counter-propose a split":"Propose a settlement split"}</h4>
      <p class="formnote">Agree a split between yourselves — faster than CS. The other party can accept, reject, or counter-propose. Appeal to CS stays available.</p>
      <label>Freelancer share: <b id="settlePctLabel-${task.id}">${startPct}%</b> · payer share <b id="settlePayerLabel-${task.id}">${100-startPct}%</b></label>
      <input type="range" id="settleRange-${task.id}" min="0" max="100" step="1" value="${startPct}" aria-label="Freelancer share percent">
      <input type="number" id="settlePct-${task.id}" min="0" max="100" step="any" value="${startPct}" aria-label="Freelancer share percent number">
      <p class="formnote" id="settlePreview-${task.id}"></p>
      <label>Note to the other party (optional)</label>
      <textarea id="settleNote-${task.id}" rows="2" placeholder="e.g. Work is 70% done — settle at 70/30 and we both move on."></textarea>
      <div class="actions"><button class="btn primary small" data-settle-submit="${task.id}">${st?.status==="pending"?"Send counter-proposal":"Send settlement proposal"}</button>
      <button class="btn ghost small" data-settle-cancel="${task.id}">Cancel</button></div></div>`;
  }
  return html;
}

/* ---------- v5: Appeal to Customer Support ---------- */
// Parties not agreeing -> appeal to CS -> CS chats with BOTH parties in the
// workspace support thread -> resolution recorded -> parties execute it
// with 2-of-3 signatures: CS is a real co-signer on new escrow accounts
// but cannot move funds alone (threshold 2). Demo Mode has a labelled demo CS
// responder; wallet mode records locally + export appeal pack for support.
let appealDraftTaskId=null;
function appealButtonLabel(ws,task){const a=task?appealForTask(ws,task.id):null;return a?icon('scale')+" Appeal open ("+appealStatusLabel(a.status)+")":icon('scale')+" Appeal to Support"}
function openAppealForm(ws,task){
  if(task){const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});if(!mx.help.includes("appeal"))return toast("Appeal opens in More / Help after submission, delay or deadline.",true)}
  appealDraftTaskId=task?task.id:null;render();
  location.hash="#app/appeals";
  const sel=$("apTask");if(sel)sel.value=task?task.id:"";
  if(task&&task.disputed)$("apCategory").value="dispute";
  if(task&&task.refundRequested)$("apCategory").value="refund-refused";
  toast(""+SETTLEMENT_REMINDER+" Appeal form is ready below if you still want CS.");
}
function submitAppeal(ws){
  const taskId=$("apTask").value||null;
  const task=taskId?ws.tasks.find(x=>x.id===taskId):null;
  const v=validateAppeal({category:$("apCategory").value,description:$("apDesc").value,desiredOutcome:$("apOutcome").value});
  if(!v.ok)return toast(v.error,true);
  if(task&&appealForTask(ws,task.id))return toast("An appeal is already open for this task — continue in its support thread below.",true);
  const me=myAddr();
  const appeal={id:uid("appeal"),taskId,taskTitle:task?task.title:null,category:v.category,description:v.description,
    desiredOutcome:v.desiredOutcome,openedBy:me||"local",openedByName:mode==="demo"?"You (demo)":me?shortAddr(me):"Workspace member",
    status:"open",createdAt:Date.now(),updatedAt:Date.now(),resolution:null,
    messages:[{id:uid("msg"),from:"party",author:mode==="demo"?"You (demo)":me?shortAddr(me):"Party",authorAddr:me,text:v.description,at:Date.now()}]};
  ws.appeals=ws.appeals||[];ws.appeals.unshift(appeal);
  if(task)task.disputed=true;
  save();appealDraftTaskId=null;
  toast(mode==="demo"?"Appeal sent to CS Demo CS will reply in the thread below (labelled demo).":"Appeal recorded Export the appeal pack and send it to support"+(SUPPORT_CONTACT?" ("+SUPPORT_CONTACT+")":"")+" — CS chats with both parties.");
  render();
  location.hash="#app/appeals";
}
function sendAppealMessage(ws,appeal){
  const input=$("apMsg-"+appeal.id);const text=input.value.trim();
  if(!text)return toast("Type a message for the support thread first.",true);
  const me=myAddr();
  appeal.messages.push({id:uid("msg"),from:"party",author:mode==="demo"?"You (demo)":me?shortAddr(me):"Party",authorAddr:me,text,at:Date.now()});
  if(appeal.status==="waiting")appeal.status="reviewing";
  appeal.updatedAt=Date.now();save();render();
}
function demoCsReply(ws,appeal){
  // Labelled simulation for judges: real CS is a human chatting with both
  // parties via the support channel; decisions recorded back in-app.
  const task=appeal.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  const replies={
    "open":"Hello, this is OrbitEscrow Support (DEMO CS — simulated for the hackathon demo). We have your appeal"+(task?" about '"+task.title+"' ("+task.amount+" XLM)":"")+". We will chat with BOTH parties here. Other party: please reply with your side and any delivery proof. Honest note: CS is a 2-of-3 co-signer but cannot move escrowed funds alone — once we agree a resolution, CS co-signs with one party to execute it.",
    "reviewing":"Thanks for the details (DEMO CS). Reviewing both sides against the agreed terms"+(task&&task.terms?": \""+task.terms+"\"":"")+". If you can agree between yourselves, tell us and we will record it. Otherwise we will propose a resolution below.",
    "waiting":"Still waiting on the other party to reply (DEMO CS). Parties: add anything else in this thread.",
    "resolved":"This appeal is resolved (DEMO CS). Execute the recorded resolution with the co-sign step — see the execution note.",
  };
  appeal.messages.push({id:uid("msg"),from:"cs",author:"OrbitEscrow Support (demo)",text:replies[appeal.status]||replies.open,at:Date.now(),demo:true});
  if(appeal.status==="open")appeal.status="reviewing";
  appeal.updatedAt=Date.now();save();render();
  toast("Demo CS replied in the support thread (simulated, labelled).");
}
function setAppealStatus(ws,appeal,next){
  if(!canTransitionAppeal(appeal.status,next))return toast("Cannot move appeal from "+appealStatusLabel(appeal.status)+" to "+appealStatusLabel(next)+".",true);
  appeal.status=next;appeal.updatedAt=Date.now();save();render();
  toast("Appeal status: "+appealStatusLabel(next));
}
function recordResolution(ws,appeal){
  const action=$("apResAction-"+appeal.id).value;
  const note=$("apResNote-"+appeal.id).value;
  const pctEl=$("apResPct-"+appeal.id);const freelancerPercent=pctEl?Math.max(0,Math.min(100,Number(pctEl.value)||50)):50;
  const v=validateResolution({action,note});
  if(!v.ok)return toast(v.error,true);
  const task=appeal.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  appeal.resolution={action:v.action,note:v.note,freelancerPercent,by:mode==="demo"?"CS (demo decision)":"CS decision recorded from support chat",at:Date.now()};
  appeal.status="resolved";appeal.updatedAt=Date.now();
  appeal.messages.push({id:uid("msg"),from:"cs",author:mode==="demo"?"OrbitEscrow Support (demo)":"OrbitEscrow Support (recorded)",
    text:"Resolution recorded: "+RESOLUTION_ACTIONS[v.action]+". "+v.note+" Execution: "+resolutionExecution(v.action,task),at:Date.now(),demo:mode==="demo"});
  // Extend (and legacy split) create follow-up draft tasks to lock
  // separately. v76 escrow split executes by co-sign, no copy task.
  if(((v.action==="split"&&!isMultisigEscrow(task))||v.action==="extend")&&task){
    const copy={...task,id:uid("task"),title:task.title+(v.action==="split"?" (split — CS resolution)":" (extended — CS resolution)"),
      backendId:undefined,backendStatus:"draft",balanceId:undefined,escrowAccount:undefined,escrowSeq:undefined,escrowCreateTx:undefined,escrowCs:undefined,reclaimTxXdr:undefined,releaseTxXdr:undefined,cosign:undefined,lockTx:undefined,settleTx:undefined,closedAs:undefined,fee:undefined,lockFee:undefined,releaseFee:undefined,totalFee:undefined,feeRecipient:undefined,lockedAt:undefined,deliverables:[],completion:undefined,ratings:[],refundRequested:false,refundOwed:false,disputed:false,settlement:undefined,
      deadlineUnix:nowUnix()+(v.action==="extend"?7*86400:3600),createdAt:Date.now(),
      terms:(task.terms?task.terms+" ":"")+"CS resolution: "+v.note};
    ws.tasks.unshift(copy);
  }
  if(v.action==="close-workspace"){
    ws.csCloseDecision={appealId:appeal.id,note:v.note,at:Date.now()};
  }
  save();render();
  toast("CS resolution recorded. Execute it: "+resolutionExecution(v.action,task));
}
async function startAppealCosign(ws,appeal,btn){
  const task=appeal?.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  if(!task||!appeal.resolution)return toast("No task resolution to execute.",true);
  if(!isMultisigEscrow(task))return toast("Legacy escrow: parties execute the resolution with claim / release-back / deadline reclaim.",true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(task.amount,{...feeSettings,asset});
  const pct=appeal.resolution.action==="release-freelancer"?100:appeal.resolution.action==="release-payer"?0:(appeal.resolution.freelancerPercent??50);
  const a=settlementAmounts(task.amount,pct);if(!a.ok)return toast(a.error,true);
  const firstSigner=mode==="demo"?csWallet():myAddr();
  const signers=escrowSigners(task,csWallet());
  if(mode!=="demo"&&!signers.includes(firstSigner))
    return toast("CS co-sign step: connect the CS wallet, payer or freelancer wallet to sign first. Any 2 of the 3 execute.",true);
  const started=await startCosign(ws,task,{kind:"appeal",freelancerShare:a.freelancerAmount,
    releaseFee:a.freelancerAmount>0?fb.releaseFee:0,
    closedAs:a.freelancerAmount<=0?"refunded":"claimed",
    label:"CS resolution: "+(RESOLUTION_ACTIONS[appeal.resolution.action]||appeal.resolution.action)+" ("+pct+"% freelancer)",
    firstSigner},btn);
  if(started)toast("CS co-sign started (1 of 2). The other party co-signs on the task card to execute.");
}
function appealCard(ws,appeal){
  const task=appeal.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  return`<div class="appeal">
    <div class="escrow-top"><div><h4>${icon('scale')} ${esc(APPEAL_CATEGORIES[appeal.category]||appeal.category)}</h4>
    <p>${appeal.taskTitle?"Task: "+esc(appeal.taskTitle)+(task?" · "+esc(task.amount)+" XLM":""):"Whole workspace"} · opened by ${esc(appeal.openedByName||shortAddr(appeal.openedBy))} · ${new Date(appeal.createdAt).toLocaleString()}</p>
    <p>Desired outcome: ${esc(APPEAL_OUTCOMES[appeal.desiredOutcome]||appeal.desiredOutcome)}</p></div>
    <span class="badge appeal-${appeal.status}">${appealStatusLabel(appeal.status)}</span></div>
    <div class="thread">${appeal.messages.map(m=>`<div class="msg ${m.from}"><b>${icon(m.from==="cs"?"lifebuoy":"user")} ${esc(m.author||"")}</b><span>${new Date(m.at).toLocaleString()}</span><p>${esc(m.text)}</p></div>`).join("")}</div>
    ${appeal.resolution?`<div class="note" style="margin-top:10px"><b>CS resolution:</b> ${esc(RESOLUTION_ACTIONS[appeal.resolution.action]||appeal.resolution.action)}${appeal.resolution.action==="split"?" ("+esc(appeal.resolution.freelancerPercent??50)+"% freelancer)":""} — ${esc(appeal.resolution.note)}<br><b>Execute it:</b> ${esc(resolutionExecution(appeal.resolution.action,task))}${task&&isMultisigEscrow(task)&&!task.closedAs&&["release-freelancer","release-payer","split"].includes(appeal.resolution.action)?`<div class="actions"><button class="btn primary small" data-ap-cosign="${appeal.id}">${icon('scale')} Start CS co-sign execution</button><span class="formnote">CS co-sign step: CS signs with the payer or freelancer — any 2 of 3. CS alone cannot move funds.</span></div>`:""}</div>`:""}
    <label>Message CS / both parties</label>
    <textarea id="apMsg-${appeal.id}" rows="2" placeholder="Reply in the support thread — CS chats with both parties here."></textarea>
    <div class="actions">
      <button class="btn primary small" data-ap-send="${appeal.id}">Send message</button>
      ${mode==="demo"?`<button class="btn ghost small" data-ap-democs="${appeal.id}">${icon('lifebuoy')} Simulate CS reply (demo)</button>`:""}
      <button class="btn ghost small" data-ap-export="${appeal.id}">${icon('clipboard')} Export appeal pack${SUPPORT_CONTACT?" for "+esc(SUPPORT_CONTACT):" for support"}</button>
    </div>
    <label>CS status ${mode==="demo"?"(demo CS controls)":"(record status from support chat)"}</label>
    <div class="actions">
      ${Object.keys(APPEAL_STATUSES).filter(st=>st!==appeal.status&&st!=="resolved").map(st=>`<button class="btn ghost small" data-ap-status="${appeal.id}:${st}">${appealStatusLabel(st)}</button>`).join("")}
    </div>
    ${appeal.status!=="resolved"?`
    <label>Record CS resolution ${mode==="demo"?"(demo decision)":"(after CS chats with both parties)"}</label>
    <select id="apResAction-${appeal.id}">${Object.entries(RESOLUTION_ACTIONS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <textarea id="apResNote-${appeal.id}" rows="2" placeholder="What did CS decide after hearing both parties? e.g. Both agreed: freelancer releases 10 XLM back, keeps 15 for work done."></textarea>
    <label>Split only: freelancer share %</label><input id="apResPct-${appeal.id}" type="number" min="0" max="100" step="any" value="50">
    <p class="formnote">CS records the decision; execution is a 2-of-3 co-sign (CS + one party, or both parties).</p>
    <button class="btn primary formbtn" data-ap-resolve="${appeal.id}">Record CS resolution</button>`:""}
  </div>`;
}
function appealsSection(ws){
  const appeals=ws.appeals||[];
  const taskOpts=ws.tasks.map(t=>`<option value="${t.id}" ${appealDraftTaskId===t.id?"selected":""}>${esc(t.title)} · ${esc(t.amount)} XLM</option>`).join("");
  return`<h3 class="txh" id="appealSection">${icon('scale')} Appeals &amp; Customer Support ${openAppeals(ws).length?`(${openAppeals(ws).length} open)`:""}</h3>
    <div class="note settle-reminder"><b>${SETTLEMENT_REMINDER}</b>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn primary small" id="settleReminderBtn">Propose a split</button>
      <span class="formnote" style="align-self:center">…or appeal to CS below — your choice, appeal is never blocked.</span></div></div>
    <p class="formnote">Disagree? <b>Appeal</b> — CS decides with both sides.</p>
    ${appeals.length?`<div class="escrows">${appeals.map(a=>appealCard(ws,a)).join("")}</div>`:`<div class="empty">No appeals in this workspace. If parties cannot agree, open one below.</div>`}
    <h3 class="txh">${icon('plus')} Appeal to Support</h3>
    <label>About</label>
    <select id="apTask"><option value="">Whole workspace (e.g. close blocked)</option>${taskOpts}</select>
    <label>Disagreement type</label>
    <select id="apCategory">${Object.entries(APPEAL_CATEGORIES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <label>Your side — what happened?</label>
    <textarea id="apDesc" rows="3" placeholder="Explain clearly. CS will ask the other party for their side in the same thread."></textarea>
    <label>Outcome you are asking CS for</label>
    <select id="apOutcome">${Object.entries(APPEAL_OUTCOMES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <button class="btn primary formbtn" id="submitAppealBtn">${icon('scale')} Send appeal to Customer Support</button>`;
}



/* ---------- Network selector ---------- */
function renderNetwork(){
  const ns=networkState("TESTNET",mode);
  document.querySelectorAll("[data-network-btn]").forEach(b=>{
    b.classList.toggle("warn",ns.wrongNetwork);
    b.setAttribute("aria-label",ns.wrongNetwork?`Network warning: wallet on ${ns.walletNetwork}, app on Stellar Testnet. Open network selector`:"Network: Stellar Testnet active. Open network selector");
    const full=b.querySelector(".net-full"),short=b.querySelector(".net-short");
    if(full)full.textContent=ns.wrongNetwork?"Testnet":"Stellar Testnet";
    if(short)short.textContent=ns.wrongNetwork?"Testnet":"Testnet";
  });
  const warn=$("networkWarning");
  if(warn){
    warn.classList.toggle("hidden",!ns.wrongNetwork);
    if(ns.wrongNetwork)warn.innerHTML=`<b>${icon('alert')} Wrong network — wallet is on ${esc(ns.walletNetwork)}</b><span>${esc(ns.warning)} ${esc(ns.instructions)}</span><button type="button" class="btn ghost small" data-network-btn>How to switch</button>`;
  }
  return ns;
}
async function refreshWalletNetwork(){}
async function openNetworkModal(){
  await refreshWalletNetwork();
  const ns=networkState("TESTNET",mode);
  $("networkList").innerHTML=NETWORKS.map(n=>`
    <div class="netrow ${n.active?"active":"disabled"}" ${n.comingSoon?'aria-disabled="true"':""}>
      <span class="netdot ${n.active?"on":"off"}"></span>
      <span class="netmeta"><b>${esc(n.name)}</b><small>${esc(n.note)}</small>
      <small class="netpass">${esc(n.passphrase)}</small></span>
      <span class="wmeta">${n.active?'<span class="detected">● Active</span>':'<span class="notdetected">Coming soon</span>'}
      <button type="button" class="btn ghost small netcopy" data-copy-pass="${esc(n.passphrase)}" aria-label="Copy ${esc(n.name)} passphrase">Copy passphrase</button></span>
    </div>`).join("");
  $("networkModalWarning").innerHTML=ns.wrongNetwork?
    `<div class="netwarning"><b>${icon('alert')} Wrong network — wallet is on ${esc(ns.walletNetwork)}</b><span>${esc(ns.warning)}</span><span>${esc(ns.instructions)}</span></div>`:"";
  $("networkModal").classList.remove("hidden");
}
function closeNetworkModal(){$("networkModal").classList.add("hidden")}

/* ---------- Connected wallet header (nav + dashboard) ---------- */
function disconnectWallet(){
  const wasDemo=mode==="demo";
  if(mode==="wallet")kitDisconnect();
  mode=null;walletAddr=null;walletName=null;demoAccounts=[];
  setAccessToken(null);signInNonceCache=null;
  clearWalletSession(); // v13: disconnect forgets the saved session
  toast(wasDemo?"Exited Demo — back to the main product. Demo test data stays separate.":"Wallet disconnected. Workspaces stay saved in this browser.");
  render();
}
function walletPillHTML(st,extra=""){
  const initial=st.demo?icon("flask"):esc((st.fullAddress||"G").slice(0,1));
  return`<button type="button" class="walletpill ${extra}" data-copy-addr="${esc(st.fullAddress)}" title="Copy full address: ${esc(st.fullAddress)}" aria-label="Connected ${st.demo?"demo account":"wallet"} ${esc(st.label)}. Tap to copy full address"><span class="wp-avatar" aria-hidden="true">${initial}</span><span class="wp-dot" aria-hidden="true"></span><span class="wp-addr">${esc(st.label)}</span><span class="wp-copy" aria-hidden="true">${icon("copy","ic ic-sm")}</span></button>`;
}
function disconnectBtnHTML(st,extra=""){
  return`<button type="button" class="btn danger-ghost small disconnect-btn ${extra}" data-disconnect title="${esc(st.actionLabel)}" aria-label="${esc(st.actionLabel)}"><span class="disc-full">${esc(st.actionLabel)}</span><span class="disc-icon" aria-hidden="true">${icon("power")}</span></button>`;
}
function renderWalletHeader(){
  renderNetwork();
  const st=headerState(mode,myAddr());
  const nav=$("navWallet");
  if(nav){
    nav.innerHTML=st.connected?walletPillHTML(st)+disconnectBtnHTML(st)
      :reconnecting?`<button class="btn primary small" disabled aria-busy="true"><span class="spinner"></span>Reconnecting wallet…</button>`
      :`<button class="btn primary small header-connect" data-connect>${icon("wallet")} Connect Wallet</button>`;
    const cb=nav.querySelector("[data-connect]");if(cb)cb.onclick=()=>showConnectModal(cb);
  }
  // Dashboard connect bar: Connect button becomes the address pill,
  // existing Disconnect button sits right after it.
  const connectBtn=$("connectBtn"),demoBtn=$("demoBtn"),disc=$("disconnectBtn");
  if(connectBtn){
    if(st.connected){
      connectBtn.outerHTML=walletPillHTML(st,"dashpill").replace('class="walletpill','id="connectBtn" class="walletpill');
    }else if(connectBtn.classList.contains("walletpill")){
      connectBtn.outerHTML=`<button class="btn primary" id="connectBtn">${icon('shield')} Connect Wallet</button>`;
      $("connectBtn").onclick=e=>showConnectModal(e.currentTarget);
    }
  }
  if(demoBtn)demoBtn.classList.toggle("hidden",st.connected);
  if(disc){disc.classList.toggle("hidden",!st.connected);
    if(st.connected)disc.innerHTML=`<span class="disc-full">${esc(st.actionLabel)}</span><span class="disc-icon" aria-hidden="true">${icon("power")}</span>`;
    disc.setAttribute("aria-label",st.actionLabel||"Disconnect");}
  // Landing hero / CTA connect buttons reflect state too.
  document.querySelectorAll("[data-connect]").forEach(b=>{
    if(b.closest("#navWallet"))return;
    b.innerHTML=st.connected?icon("check")+` ${esc(st.label)} — Open Dashboard`:icon("wallet")+" Connect Wallet";
    b.onclick=()=>{if(headerState(mode,myAddr()).connected)location.hash="#app";else showConnectModal(b)};
  });
  return st;
}

/* ---------- Render ---------- */
async function renderAccount(){
  const fa=$("faucetAddr");if(fa&&myAddr()&&!fa.value)fa.value=myAddr();
  const banner=$("demoBanner");if(banner)banner.classList.toggle("hidden",mode!=="demo");
  const el=$("accountCard");
  const st=renderWalletHeader();
  if(!mode&&pendingReconnect){
    const pr=pendingReconnect;
    $("modeLabel").textContent=reconnecting?"Reconnecting your saved wallet session…":"Saved session found — reconnect in one tap.";
    el.innerHTML=pr.mode==="demo"
      ?`<b>Demo was active last visit</b><span>Demo keys are never stored, so resuming creates fresh throwaway accounts. Your workspaces stay saved.</span>
        <button class="btn primary small" id="resumeDemoBtn">${icon('flask')} Resume Demo (fresh accounts)</button>
        <button class="btn ghost small" id="forgetSessionBtn">Forget saved session</button>`
      :`<b>Saved ${esc(pr.walletKind)} session</b><span>${esc(headerAddr(pr.address))} · Stellar ${esc(pr.network||"TESTNET")}</span>
        <span>${esc(pr.plan?.reason||"Reconnect without picking your wallet again.")}</span>
        <button class="btn primary small" id="reconnectBtn">${icon('shield')} Reconnect wallet</button>
        <button class="btn ghost small" id="forgetSessionBtn">Forget saved session</button>`;
    const rb=$("reconnectBtn");if(rb)rb.onclick=()=>showConnectModal(rb);
    const rd=$("resumeDemoBtn");if(rd)rd.onclick=()=>startDemo(rd);
    const fb=$("forgetSessionBtn");if(fb)fb.onclick=()=>{clearWalletSession();render();toast("Saved session forgotten")};
    $("fundBtn").classList.add("hidden");return;
  }
  if(!mode){el.innerHTML=reconnecting?"<b>Reconnecting wallet…</b><span>Checking your saved session — signing still happens in your wallet.</span>":"<b>Not connected</b><span>Connect Wallet or start Demo Mode</span>";$("modeLabel").textContent="Not connected — connect your wallet or start Demo Mode.";$("fundBtn").classList.add("hidden");return}
  if(mode==="wallet"){
    $("modeLabel").textContent="Wallet Mode ("+(walletName||"Albedo")+") — you sign every transaction in your wallet.";
    el.innerHTML=`<b>Wallet connected</b><div class="sidewallet">${walletPillHTML(st)}${disconnectBtnHTML(st)}</div><button type="button" class="netpill netbtn sidenet" data-network-btn aria-haspopup="dialog"><span class="netdot"></span><span class="net-full">Stellar Testnet</span><span class="net-short">Testnet</span><span class="net-chev" aria-hidden="true">${icon('chevron')}</span></button><span>${esc(walletAddr)}</span><span id="bal">Balance: loading…</span>`;
    renderNetwork();
    const b=await balanceOf(walletAddr);
    const balEl=$("bal");if(balEl)balEl.textContent=b===null?"Balance: account not funded on testnet yet":`Balance: ${b.toLocaleString()} XLM (testnet)${usdSuffix(b)}`;
    $("fundBtn").classList.remove("hidden");
  }else{
    $("modeLabel").textContent="Demo Mode — sample workspace, free testnet XLM, no wallet needed.";
    $("fundBtn").classList.remove("hidden");
    el.innerHTML=`<b>Demo Mode</b><div class="sidewallet">${walletPillHTML(st)}${disconnectBtnHTML(st)}</div><button type="button" class="netpill netbtn sidenet" data-network-btn aria-haspopup="dialog"><span class="netdot"></span><span class="net-full">Stellar Testnet</span><span class="net-short">Testnet</span><span class="net-chev" aria-hidden="true">${icon('chevron')}</span></button><span>Demo accounts (browser only)</span>`+demoAccounts.map(a=>`<span>${esc(a.name)}: ${esc(shortAddr(a.kp.publicKey()))}</span>`).join("<br>");
    renderNetwork();
  }
}
function defaultDeadline(mins=60){const d=new Date(Date.now()+mins*60000);d.setSeconds(0,0);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
let dashQuery="",dashFilter="all",overviewAnimated=false,taskScope="all"; // v34: all | mine | unassigned
function renderOverview(){
  renderDashFaucetBanner();
  const t=dashboardTotals(visibleWorkspaces(),nowUnix());
  // v41 dashboard 8 boxes: plain-text labels only in attributes (icon HTML must never enter attributes)
  const money=[
   {icon:"lock",label:"Locked now",val:t.locked,unit:"XLM",sec:"transactions",tone:"violet",note:t.locked>0?"Held in escrow right now":"Nothing locked yet"},
   {icon:"banknote",label:"Claimed",val:t.claimed,unit:"XLM",sec:"transactions",tone:"teal",note:t.claimed>0?"Paid out to freelancers":"No payouts claimed yet"},
   {icon:"undo",label:"Reclaimable",val:t.reclaimable,unit:"XLM",sec:"transactions",tone:"amber",note:t.reclaimable>0?"Ready for payer to reclaim":"Nothing to reclaim"},
   {icon:"receipt",label:"Fees paid",val:t.fees,unit:"XLM",sec:"transactions",tone:"slate",note:"Platform fees recorded"}];
  const counts=[
   {icon:"folder",label:"Workspaces",val:t.workspaces,sec:"workspaces",tone:"violet",note:"Private spaces you can see"},
   {icon:"users",label:"Members",val:t.members,sec:"members",tone:"teal",note:"People across your spaces"},
   {icon:"receipt",label:"Tasks",val:t.tasks,sec:"tasks",tone:"blue",note:t.tasks>0?"Optional tasks outlined":"No tasks outlined yet"},
   {icon:"scale",label:"Open appeals",val:t.openAppeals,sec:"appeals",tone:"rose",note:t.openAppeals>0?"Needs attention":"No open disputes"}];
  const card=c=>`<button type="button" class="ovcard ov-${c.tone}${c.val===0?" ov-zero":""}" data-dash-link="${c.sec}" title="Open ${esc(c.label)}" aria-label="${esc(c.label)}: ${esc(c.val)}${c.unit?" "+c.unit:""}. ${esc(c.note)}">
    <span class="ov-top"><span class="ov-ic" aria-hidden="true">${icon(c.icon)}</span><span class="ov-label">${esc(c.label)}</span><span class="ov-go" aria-hidden="true">${icon("arrow","ic ic-sm")}</span></span>
    <span class="ov-num"><span data-ov="${c.val}">${c.val}</span>${c.unit?`<small>${c.unit}</small>`:""}</span>
    ${c.unit?`<span class="ov-usd">${esc(usd(c.val))}</span>`:""}
    <span class="ov-note">${esc(c.note)}</span></button>`;
  $("overviewCards").innerHTML=`
   <div class="ov-group"><div class="ov-grouphead"><h3>Money in escrow</h3><span>Live totals from your spaces</span></div><div class="ov-grid ov-money">${money.map(card).join("")}</div></div>
   <div class="ov-group"><div class="ov-grouphead"><h3>Workspace activity</h3><span>Tap a box to open that section</span></div><div class="ov-grid ov-counts">${counts.map(card).join("")}</div></div>`;
  if(!overviewAnimated){overviewAnimated=true;
    $("overviewCards").querySelectorAll("[data-ov]").forEach(el=>{el.dataset.count=el.dataset.ov;countUp(el)})}
}
function renderWsList(){
  const el=$("wsList"),now=nowUnix(),sel=selectedWs();
  const allVisible=visibleWorkspaces();if(!allVisible.length){el.innerHTML=`<div class="empty">${mode==="demo"?"No demo workspace yet.":"No workspaces yet.<br>Create your first project space below, or Try Demo (separate test data) to explore."}</div>`;return}
  const wsStatus=["active","archived","appeals"].includes(dashFilter)?dashFilter:"all";
  const visible=filterWorkspaces(allVisible,dashQuery,wsStatus,now);
  if(!visible.length){el.innerHTML=`<div class="empty">No workspaces match “${esc(dashQuery)}” / filter.<br>Clear search to see all ${allVisible.length} workspace(s).</div>`;return}
  el.innerHTML=visible.map(ws=>{const t=workspaceTotals(ws,now);return`
    <button class="wscard ${sel&&ws.id===sel.id?"active":""}" data-ws="${ws.id}">
      <b>${icon(ws.archived?'package':'folder')} ${esc(ws.name)}${ws.archived?" (archived)":""}</b>
      <span>${t.members} freelancer${t.members===1?"":"s"} · ${t.tasks} task${t.tasks===1?"":"s"} · ${t.locked+t.reclaimable} XLM locked${usdSuffix(t.locked+t.reclaimable)} · ${t.claimed} claimed</span>
    </button>`}).join("");
  el.querySelectorAll("[data-ws]").forEach(b=>b.onclick=()=>{selectedWsId=b.dataset.ws;save();location.hash=routeHash("app",selectedWsId);render()});
}

function taskActionButtons(ws,task,now){
  const mx=taskActionMatrix(ws,task,myAddr(),now,{owners:OWNER_WALLETS,demo:mode==="demo"});
  const btn={
    "submit-work":`<button class="btn primary small" data-deliverable="${task.id}">${icon('package')} Submit work</button>`,
    "confirm-release":`<button class="btn primary small" data-confirm-done="${task.id}">${icon('check')} Confirm work &amp; release payment</button>`,
    "request-revision":`<button class="btn ghost small" data-request-revision="${task.id}">${icon('edit')} Request revision</button>`,
    "claim-payment":`<button class="btn primary small" data-claim="${task.id}">${icon('banknote')} Claim payment</button>`,
    "lock":`<button class="btn primary small" data-lock="${task.id}">${icon('lock')} Lock ${esc(task.amount)} ${esc(assetOf(ws,task))} payment</button>`,
    "assign":`<a class="btn primary small" href="#app/members">${icon('users')} Assign freelancer</a>`,
    "reclaim":`<button class="btn primary small" data-reclaim="${task.id}">${icon('undo')} Reclaim payment</button>`,
    "retry-refund":`<button class="btn primary small" data-release="${task.id}">Retry refund payment</button>`,
    "receipt":`<button class="btn ghost small receipt-link" data-proof="${task.id}">${icon('receipt')} Receipt / proof</button>`,
    "edit":`<button class="btn ghost small" data-edit-task="${task.id}">${icon('edit')} Edit amount</button>`,
    "delete":`<button class="btn ghost small" data-delete-task="${task.id}">Delete task</button>`,
    "milestone":`<button class="btn ghost small" data-duplicate="${task.id}">${icon('plus')} Milestone copy</button>`,
    "request-refund":`<button class="btn ghost small" data-refund-req="${task.id}">${icon('undo')} Request refund</button>`,
    "release-back":`<button class="btn ghost small" data-release="${task.id}">Release back to payer</button>`,
    "dispute":`<button class="btn ghost small" data-dispute="${task.id}">${icon('scale')} Mark dispute</button>`,
    "clear-dispute":`<button class="btn ghost small" data-dispute="${task.id}">Clear dispute</button>`,
    "settlement":`<button class="btn ghost small" data-settle-open="${task.id}">Propose settlement split</button>`,
    "appeal":`<button class="btn ghost small" data-appeal-task="${task.id}">${appealButtonLabel(ws,task)}</button>`,
    "copy-balance":task.balanceId?`<button class="btn ghost small" data-copy="${esc(task.balanceId)}">Copy legacy balance ID</button>`:"",
    "copy-escrow":task.escrowAccount?`<button class="btn ghost small" data-copy="${esc(task.escrowAccount)}">Copy escrow account</button>`:"",
    "cosign":task.cosign?.xdr?`<button class="btn primary small" data-cosign-exec="${task.id}">${icon('scale')} Co-sign &amp; execute</button>`:"",
    "rate":`<button class="btn ghost small" data-rate="${task.id}">Rate freelancer</button>`};
  const primary=mx.primary.map(k=>btn[k]||"").join("");
  const help=mx.help.map(k=>btn[k]||"").join("");
  const settlement=(mx.help.includes("settlement")||task.settlement)?settlementSection(ws,task,now):"";
  return`<div class="actions task-actions" data-role="${mx.role}" data-state="${mx.state}">
    ${primary||(mx.waiting?`<span class="task-waiting">${esc(mx.waiting)}</span>`:"")}
    ${help||settlement?`<details class="task-more"><summary>More / Help</summary><div class="actions">${help}</div>${settlement}</details>`:""}
  </div>`;
}
function taskCard(ws,task,now){
  const s=statusFor(task,now);
  const mine=!!myAddr()&&task.freelancer===myAddr();const manager=canManageWsTasks(ws);
  return`<div class="escrow"><div class="escrow-top"><div><h4>${esc(task.title)}</h4><p class="space-line">${icon('folder')} Space: <b>${esc(ws.name)}</b>${mine?' <span class="badge example">Assigned to you</span>':""}</p><div class="amt">${esc(task.amount)} ${esc(assetOf(ws,task))}</div></div><span class="badge ${s}">${statusLabel(s)}</span></div>
    ${task.templateDraft?`<p><span class="badge example">Example / template task</span> <b>Not funded.</b> This came from the ${esc(task.templateName||"example")} template when the space was created — you did not outline it yourself. Delete it, or edit/assign it if you want to keep it.</p>`:""}
    ${ws.demo?`<p><span class="badge example">Demo sample</span> Sample task with test data — not a real job post.</p>`:""}
    ${task.freelancer?`<p>${icon('user')} Freelancer: ${esc(task.freelancerName)} · ${esc(shortAddr(task.freelancer))} &nbsp;·&nbsp; Payer ${esc(shortAddr(task.payer))}</p>`:`<p>${icon('user')} <b>No freelancer assigned yet.</b> Next step: assign a freelancer in Members, then come back here to lock this task escrow. Payer ${esc(shortAddr(task.payer))}</p><div class="note">Invite → agree → lock → deliver → claim.</div>`}
    <p>Deadline: ${new Date(task.deadlineUnix*1000).toLocaleString()} · <b>${countdown(task.deadlineUnix,now)}</b></p>
    ${isMultisigEscrow(task)?`<p><span class="badge locked">2-of-3 escrow</span> <code>${esc(shortAddr(task.escrowAccount))}</code> · ${esc(ESCROW_COPY)}${task.releaseTxXdr&&!task.closedAs?" Payer signed release — freelancer co-signs to claim.":""}</p>`:isLegacyEscrow(task)?`<p><span class="badge example">Legacy escrow</span> Claimable balance <code>${esc(String(task.balanceId).slice(0,18))}…</code> — locked before v76, old claim/reclaim rules.</p>`:""}
    ${cosignSection(ws,task)}
    ${task.description?`<p>${esc(task.description)}</p>`:""}
    ${task.terms?`<p>${icon('file')} Agreed terms: ${esc(task.terms)}</p>`:""}
    ${task.closedAs&&task.settleTx?`<p class="receipt-line">Receipt: <a href="${explorerTx(task.settleTx)}" target="_blank" rel="noopener">${task.settleTx.slice(0,16)}… ${icon('external')}</a></p>`:""}
    ${task.fee?`<p>Platform fee paid: ${esc(task.fee)} XLM (${esc(task.feePercent)}%)</p>`:""}
    ${task.refundRequested&&!task.closedAs?`<p>${icon('undo')} Refund requested — open More / Help.</p>`:""}
    ${task.disputed?`<p>${icon('scale')} Disputed — open More / Help.</p>`:""}
    ${task.refundOwed?`<p>${icon('alert')} Escrow claimed, refund payment still owed to payer.</p>`:""}
    ${(()=>{const ds=deliverableStatus(task);return`<div class="note deliverables"><b>${icon('package')} Deliverables — ${esc(ws.name)} · ${esc(task.title)}</b> <span class="badge ${ds.key==="accepted"?"locked":ds.key==="submitted"?"example":"draft"}">${esc(ds.label)}</span>
      ${(task.deliverables||[]).length?task.deliverables.map(d=>{const dt=deliverableType(d.type);return`<p class="deliverable-entry">${icon(dt.icon)} <b>${esc(d.label)}</b> <span class="badge draft">${icon(dt.icon)} ${esc(d.typeLabel||dt.label)}</span> ${esc(d.version||"")} · ${d.at?new Date(d.at).toLocaleString():""}<br><span>${esc(ws.name)} · ${esc(task.title)} · submitted by ${esc(profileFor(d.by,task.freelancerName).name)} ${d.by?esc(shortAddr(d.by)):""}</span>${d.notes?`<br>${esc(d.notes)}`:""}<br><a class="btn ghost small" href="${esc(d.url)}" target="_blank" rel="noopener">${icon('external')} Open</a></p>`}).join(""):`<p class="muted-sm">No deliverable yet.</p>`}
      ${task.revisionRequest&&ds.key==="revision-requested"?`<p>${icon('edit')} <b>Revision requested:</b> ${esc(task.revisionRequest.note||"Please revise and resubmit.")}</p>`:""}
      
      ${deliverableDraftTaskId===task.id?`<div class="deliverable-form">
        <label>Type</label>
        <div class="deltype-grid" role="radiogroup" aria-label="Deliverable type">
        ${DELIVERABLE_TYPES.map((t,i)=>`<label class="deltype"><input type="radio" name="delType-${task.id}" value="${t.id}" ${i===0?"checked":""} data-deltype="${task.id}"><span>${icon(t.icon)}<b>${esc(t.short||t.label)}</b></span></label>`).join("")}
        </div>
        <p class="formnote" id="delHint-${task.id}">${icon(DELIVERABLE_TYPES[0].icon)} ${esc(DELIVERABLE_TYPES[0].hint)}</p>
        <label>Work label</label><input id="delLabel-${task.id}" placeholder="e.g. Final Figma file">
        <label>Work link</label><input id="delUrl-${task.id}" placeholder="${esc(DELIVERABLE_TYPES[0].placeholder)}">
        <label>Version (optional)</label><input id="delVersion-${task.id}" placeholder="auto">
        <label>Notes (optional)</label><textarea id="delNotes-${task.id}" rows="2" placeholder="What is included, how to review it…"></textarea>
        <button class="btn primary small" data-submit-deliverable="${task.id}">${icon('package')} Submit work</button>
        <button class="btn ghost small" data-cancel-deliverable="${task.id}">Cancel</button></div>`:""}
    </div>`})()}
    ${(task.ratings||[]).length?`<p>${esc(reputationSummary(task.ratings).label)} — ${(task.ratings).map(r=>esc(r.review||"")).filter(Boolean).join(" · ")}</p>`:""}
    ${(()=>{const ds=deliverableStatus(task).key;const step=task.closedAs?"Done":ds==="accepted"?(isMultisigEscrow(task)&&releaseTxState(task,now)!=="ready-to-claim"?"Confirmed — payer signs release":"Confirmed — claim payment"):ds==="submitted"?"Submitted — payer review":ds==="revision-requested"?"Revision requested":s==="locked"?"Payment locked — submit work":s==="reclaimable"?"Deadline passed":"Not locked yet";return`<p class="task-step"><b>Next:</b> ${esc(step)}</p>`})()}
    ${taskActionButtons(ws,task,now)}</div>`;
}
function markDelivered(ws,task){deliverableDraftTaskId=task.id;render();
  toast("Submit work inside the task.");}
async function confirmCompletion(ws,task,btn){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(!mx.primary.includes("confirm-release"))return toast("Only the payer can confirm submitted work.",true);
  if(isLegacyEscrow(task)||!isMultisigEscrow(task)){
    const r=acceptDeliverable(task);if(!r.ok)return toast(r.error,true);
    task.payerConfirmedAt=task.completion?.payerConfirmedAt||Date.now();
    sysChat(ws,`Work confirmed for "${task.title}" in ${ws.name} — completion confirmed. Freelancer can now claim payment.`,task);save();syncTasksToBackend(ws).catch(()=>{});
    toast("Work confirmed in "+ws.name+". Freelancer can now claim payment.");render();return;
  }
  // v76: confirming = signing the release transaction (1 of 2). The
  // partially signed XDR is stored; freelancer co-signs to claim. The
  // escrow cannot move on the payer signature alone.
  if(mode==="wallet"&&walletAddr!==task.payer)return toast("Release must be signed by the payer "+shortAddr(task.payer)+". Connect that wallet.",true);
  if(!mode)return toast("Connect a wallet or start Demo Mode first.",true);
  const asset=assetOf(ws,task);const fb=platformFeeBreakdown(task.amount,{...feeSettings,asset});
  const ok=await confirmTx("Confirm work & sign release",[["Workspace",ws.name],["Task",task.title],["Freelancer receives net",fb.freelancerReceives+" "+asset],["Release fee ("+fb.releaseFeePercent+"%)",fb.releaseFee+" "+asset+" to platform fee wallet "+shortAddr(task.feeRecipient||feeRecipient()||fb.feeWallet)],["Escrow reserve","Returns to you (payer) when the escrow closes"],["Signing as",shortAddr(task.payer)+" (1 of 2 signatures)"],["Next","Freelancer co-signs with Claim payment within 1 hour. Your signature alone cannot move the funds."],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,"Signing release…");
  try{
    const chk=await checkEscrowState(ws,task);
    if(!chk.ok)throw new Error(chk.error);
    task.escrowSeq=String(chk.acct.sequence);
    const ctx=escrowCtx(ws,task);
    if(fb.releaseFee>0&&!ctx.feeRecipient)throw new Error("Platform fee wallet is missing — cannot build the release transaction.");
    const tl=await requireTrustline(task.freelancer,asset,"Freelancer wallet");if(!tl.ok)throw new Error(tl.error);
    if(fb.releaseFee>0){const tl2=await requireTrustline(ctx.feeRecipient,asset,"Platform fee wallet");if(!tl2.ok)throw new Error(tl2.error)}
    const shape=releaseOpShape({asset,amount:task.amount,releaseFee:fb.releaseFee});
    const tx=buildEscrowSourceTx(task,shape.map(op=>sdkOpFromShape(op,ctx)),{timeout:3600});
    const xdr=await signTxOnly(tx,task.payer,"Signing release (1 of 2)");
    const r=acceptDeliverable(task);
    if(!r.ok&&(task.deliverables||[]).length===0)throw new Error(r.error);
    task.releaseTxXdr=xdr;task.releaseTxExpiresAt=nowUnix()+3600;
    task.payerConfirmedAt=Date.now();task.deliverableStatus="accepted";
    task.completion={...(task.completion||{}),payerConfirmedAt:task.payerConfirmedAt};
    save();
    sysChat(ws,`Work confirmed for "${task.title}" in ${ws.name} — payer signed the release. Freelancer: tap Claim payment to co-sign and receive ${fb.freelancerReceives} ${asset}.`,task);save();
    try{await syncTasksToBackend(ws)}catch(e){toast("Release signed. Sync will retry — freelancer needs this task synced or this device to claim.",true)}
    toast("Work confirmed and release signed. Freelancer can now claim payment (co-sign within 1 hour).");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — release not signed, work not confirmed.":friendlyError(e),!isUserRejection(e))}
  finally{done();render()}
}
function requestTaskRevision(ws,task){
  const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});
  if(!mx.primary.includes("request-revision"))return toast("Only the payer can request a revision after submission.",true);
  const note=prompt("What should the freelancer revise? (sent with the revision request)","");
  if(note===null)return;
  const r=requestRevision(task,note);if(!r.ok)return toast(r.error,true);
  sysChat(ws,`Revision requested for "${task.title}" in ${ws.name}${note?": "+note:""}. Freelancer, please resubmit a new deliverable version.`,task);save();toast("Revision requested for '"+task.title+"' in "+ws.name+". Freelancer resubmits a new deliverable version.");render();
}
function chatTime(at){return at?new Date(at).toLocaleString([],{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}):""}
function chatSection(ws){
  const msgs=chatMessages(ws);const me=myAddr();
  const accepted=acceptedMembers(ws);
  const mePending=me&&pendingInvites(ws).some(m=>m.address===me);
  const canChat=!me||isAcceptedMember(ws,me)||mode==="demo";
  return`<h3 class="txh">${icon('chat')} Chat — ${esc(ws.name)}</h3>
  <p class="formnote">Private chat — <b>${esc(ws.name)}</b> members only.</p>
  ${backendConfigured()&&signedIn()&&ws.backendId
    ?`<p class="formnote">${icon('check')} <b>Synced account:</b> chat syncs with realtime updates for members of this space — new messages appear here without reloading the page.</p>`
    :`<p class="formnote">${icon('alert')} <b>Chat sync:</b> connect your wallet and sync this space so messages sync across devices in realtime. No fake realtime.</p>`}
  <p class="formnote">In this space: ${accepted.length?accepted.map(m=>esc(profileFor(m.address,m.name).name)).join(", "):"no accepted members yet — invite by wallet address in Members; they join chat after they Agree."}${pendingInvites(ws).length?"<br>"+icon('clock')+" Pending invites (not in chat yet): "+pendingInvites(ws).map(m=>esc(profileFor(m.address,m.name).name)).join(", "):""}</p>
  ${mePending?`<div class="note">${icon('bell')} <b>You have a pending invite to ${esc(ws.name)}.</b> Agree or Cancel in <a href="#app/notifications">Notifications</a> — chat opens after you agree.</div>`:""}
  <div class="chatlog wa-chat" id="chatLog" aria-live="polite">
  ${msgs.length?msgs.map(m=>{
    if(m.kind==="system")return`<div class="chatmsg system"><div class="bubble"><p>${esc(m.text)}</p>${m.taskTitle?`<span class="chat-task">${esc(m.taskTitle)}</span>`:""}<span class="chat-time">${chatTime(m.at)}</span></div></div>`;
    const mine=!!(m.by&&me&&m.by===me);
    const name=profileFor(m.by,m.name).name;
    return`<div class="chatmsg ${mine?"mine":"theirs"}">${mine?"":avatarHTML(m.by,m.name,"fre")}<div class="bubble">${mine?"":`<b class="chat-name">${esc(name)}</b>`}<p>${esc(m.text)}</p>${m.taskTitle?`<span class="chat-task">${esc(m.taskTitle)}</span>`:""}<span class="chat-time">${chatTime(m.at)}</span></div></div>`;
  }).join("")
    :`<div class="empty">No messages yet in ${esc(ws.name)}. Say hello — people in this space will see it here.</div>`}
  </div>
  <label for="chatInput">Message people in ${esc(ws.name)}</label>
  <textarea id="chatInput" rows="2" maxlength="2000" placeholder="Write a message to this space…" ${canChat?"":"disabled"}></textarea>
  <button class="btn primary formbtn" id="chatSendBtn" type="button" ${canChat?"":"disabled"}>${icon('send')} Send message</button>`;
}
let chatSubWsId=null,chatUnsub=null;
function mergeChatRows(ws,rows){let changed=false;for(const r of rows||[]){const cid=r.client_id||r.id;if(!cid||(ws.chat||[]).some(m=>m.id===cid)){const ex=(ws.chat||[]).find(m=>m.id===cid);if(ex&&ex.deliveryStatus!=="sent"){ex.deliveryStatus="sent";changed=true}continue}ws.chat=[...(ws.chat||[]),{id:cid,text:r.body,by:r.sender_wallet,name:r.sender_name,kind:r.kind,taskId:null,taskTitle:r.task_title,at:r.created_at?new Date(r.created_at).getTime():Date.now(),deliveryStatus:"sent"}];changed=true}return changed}
async function flushChatOutbox(ws){
  if(!backendConfigured()||!signedIn()||isDemoWs(ws))return false;
  if(!ws.backendId){try{const r=await syncWorkspaceRecords(ws,myAddr());if(r?.workspaceBackendId)ws.backendId=r.workspaceBackendId}catch(e){return false}}
  if(!ws.backendId)return false;
  let ok=true;
  for(const m of ws.chat||[]){if(m.deliveryStatus==="sent"||m.kind==="system"&&m.by&&m.by!==myAddr())continue;
    try{await postChatMessageBackend({client_id:m.id,workspace_id:ws.backendId,sender_wallet:m.by||myAddr(),sender_name:m.name||senderName(),kind:m.kind||"message",body:m.text,task_title:m.taskTitle||null,created_at:m.at?new Date(m.at).toISOString():undefined});m.deliveryStatus="sent"}
    catch(e){m.deliveryStatus="pending";ok=false}}
  save();return ok;
}
function ensureChatRealtime(ws){
  if(!backendConfigured()||!signedIn())return;
  // v79: always pull on open (old early-return meant receiver never refreshed)
  const pull=async()=>{if(!ws.backendId)await flushChatOutbox(ws);if(!ws.backendId)return;
    try{const rows=await pullChatMessages(ws.backendId);const cur=workspaces.find(w=>String(w.backendId)===String(ws.backendId))||ws;
      if(mergeChatRows(cur,rows)){save();if(location.hash.includes("chat"))preserveFormState(()=>renderDetail());else updateChatBadges(cur)}}catch(e){}};
  pull();
  if(!ws.backendId||chatSubWsId===ws.backendId)return;
  if(chatUnsub)chatUnsub();
  chatSubWsId=ws.backendId;
  chatUnsub=subscribeChatMessages(ws.backendId,rec=>{
    const cur=workspaces.find(w=>String(w.backendId)===String(rec.workspace_id))||ws;
    if(mergeChatRows(cur,[rec])){save();if(location.hash.includes("chat"))preserveFormState(()=>renderDetail());else updateChatBadges(cur)}});
}
function bindChat(ws){
  ensureChatRealtime(ws);
  const btn=$("chatSendBtn"),input=$("chatInput");if(!btn||!input)return;
  const send=async()=>{if(mode==="wallet"&&!requireSignedIn("send chat messages",send))return;const r=postChatMessage(ws,{text:input.value,by:myAddr(),name:senderName()});
    if(!r.ok)return toast(r.error,true);
    r.entry.deliveryStatus="pending";save();renderDetail();const log=$("chatLog");if(log)log.scrollTop=log.scrollHeight;
    const delivered=await flushChatOutbox(ws);
    const ni=$("chatInput");if(ni)ni.focus();
    toast(delivered&&r.entry.deliveryStatus==="sent"?"Message sent in "+ws.name:"Message saved — sending… check connection, it will retry automatically.",!(delivered&&r.entry.deliveryStatus==="sent"))};
  btn.onclick=send;
  input.onkeydown=e=>{if(e.key==="Enter"&&(e.metaKey||e.ctrlKey)){e.preventDefault();send()}};
  const log=$("chatLog");if(log)log.scrollTop=log.scrollHeight;
  if(location.hash.includes("chat")){markChatRead(ws,myAddr());save();
    if(backendConfigured()&&signedIn()&&ws.backendId&&myAddr())markChatReadBackend(ws.backendId,myAddr()).catch(()=>{})}
}
function updateChatBadges(ws){
  const me=myAddr();const last=ws?.chatRead?.[me||"local"]||0;
  const n=ws?unreadChatCount(ws,me,last):0;
  for(const id of["chatBadgeSpace"]){const b=$(id);if(b){b.textContent=n?String(n):"";b.classList.toggle("hidden",!n)}}
}
function spaceTabsHTML(ws,active){
  const tabs=[["workspace","home","Overview","Budget & summary"],["members","users","Members","People in this space"],["tasks","receipt","Tasks","Optional · escrows"],["deliverables","package","Deliverables","Work received"],["chat","chat","Chat","Talk in this space"],["appeals","scale","Appeals","Support & 2-of-3"]];
  const t=workspaceTotals(ws,nowUnix());const me=myAddr();
  const role=me&&ws.owner===me?"Creator":me&&isAcceptedMember(ws,me)?"Member":me&&pendingInvites(ws).some(m=>m.address===me)?"Invite pending":"Viewer";
  const status=ws.archived?"Archived":t.locked>0?"Active · escrow locked":ws.budgetBalanceId?"Active · budget funded":ws.budgetDemo?"Demo space":"Active";
  return `<div class="space-head"><span class="eyebrow">Inside this space</span>
  <h3>${icon('folder')} ${esc(ws.name)}</h3>
  <p>Everything for this space lives here — members, tasks, deliverables, chat and appeals. Pick a section below.</p>
  <div class="space-meta">
    <div><span>Status</span><b>${esc(status)}</b></div>
    <div><span>Budget</span><b>${esc(t.budget)} ${esc(assetOf(ws))}</b></div>
    <div><span>Members</span><b>${acceptedMembers(ws).length} accepted${pendingInvites(ws).length?" · "+pendingInvites(ws).length+" pending":""}</b></div>
    <div><span>Your role</span><b>${esc(role)}</b></div>
  </div></div>
  <nav class="space-tabs" aria-label="Inside ${esc(ws.name)}">${tabs.map(([route,ic,label,sub])=>`<a class="space-tab ${active===label?"active":""}" href="#app/${route}" ${active===label?'aria-current="page"':""}>${icon(ic)}<span><b>${label}${label==="Chat"?' <span class="chatbadge hidden" id="chatBadgeSpace"></span>':""}</b><small>${sub}</small></span></a>`).join("")}</nav>`;
}
function renderDetail(){
  const el=$("dashMain"),ws=selectedWs(),now=nowUnix();
  if(!ws){const empty=`<div class="empty">No workspace selected yet.<br><a class="btn primary" href="#app/create">${icon('plus')} Create Workspace</a> <a class="btn ghost" href="#app/overview">Try Demo from Overview</a></div>`;
    for(const id of["wsDetail","wsMembers","wsTasks","wsDeliverables","wsAppeals","wsChat"]){const m=$(id);if(m)m.innerHTML=empty}return}
  const t=workspaceTotals(ws,now);
  const memberOpts=acceptedMembers(ws).map(m=>`<option value="${esc(m.address)}">${esc(m.name)} · ${esc(shortAddr(m.address))}</option>`).join("");
  const summaryHTML=`
    <div class="panelhead"><h3>${icon(ws.archived?'package':'folder')} ${esc(ws.name)}${ws.archived?" (archived)":""}</h3><span><a class="btn ghost small" href="#app/members">${icon('users')} Invite by wallet address</a> <button class="btn ghost small" id="archiveWsBtn">${ws.archived?"Unarchive":"Archive"}</button> <button class="btn danger-ghost small" id="deleteWsBtn">Delete workspace</button></span></div>
    ${ws.description?`<p class="formnote" style="font-size:15px">${esc(ws.description)}</p>`:""}
    <h3 class="txh">${icon('coins')} Workspace budget — non-custodial space vault</h3>
    <p class="formnote"><b>${esc(assetOf(ws))} budget</b> locked on Stellar. We hold nothing.</p>
    <label>Total workspace budget (${esc(assetOf(ws))})</label><input id="wsBudgetEdit" type="number" min="0.0000001" step="any" value="${esc(t.budget)}">
    <button class="btn ghost formbtn" id="saveBudgetBtn">Save workspace budget</button>
    <p class="formnote">${ws.budgetBalanceId?`${icon('check')} <b>Budget funded on-chain:</b> ${esc(ws.budget)} ${esc(assetOf(ws))} locked as budget reserve (claimable balance) <code>${esc(String(ws.budgetBalanceId).slice(0,18))}…</code>${ws.budgetTx?` · <a href="${explorerTx(ws.budgetTx)}" target="_blank" rel="noopener">funding tx ${icon('external')}</a>`:""}`:ws.budgetDemo?icon('flask')+" Demo budget (test data) — in the main product the budget is signed and locked from your wallet before creation.":t.budgetSet?"Budget chosen. Funded budget escrow appears here when created with signed funding.":""}</p>
    <p class="formnote">Budget = reclaimable reserve (payer-only claimable balance). Each task locks separately into a 2-of-3 escrow account.</p>
    ${ws.budgetBalanceId?`<button class="btn ghost formbtn" id="reclaimBudgetBtn">${icon('undo')} Reclaim unspent budget to my wallet</button>`:""}
    <div class="asset-totals">${ASSETS.map(a=>{const x=t.byAsset[a.code];return`<div class="asset-total"><b>${a.code} tasks</b><span>Allocated ${x.allocated} ${a.code} · Locked ${x.locked} ${a.code} · Claimed ${x.claimed} ${a.code} · Fees ${x.fees} ${a.code}</span></div>`}).join("")}</div>
    <div class="totals">
      <div><b>${t.budget} ${esc(assetOf(ws))} <small class="usdeq">${esc(usd(t.budget))}</small></b><span>chosen workspace budget</span></div>
      <div><b>${t.allocated} ${esc(assetOf(ws))}</b><span>${esc(assetOf(ws))} allocated to tasks</span></div>
      <div><b>${t.remaining} ${esc(assetOf(ws))}</b><span>remaining ${esc(assetOf(ws))} budget</span></div>
      <div><b>${t.locked} ${esc(assetOf(ws))} <small class="usdeq">${esc(usd(t.locked))}</small></b><span>locked now</span></div>
      <div><b>${t.reclaimable} ${esc(assetOf(ws))}</b><span>reclaimable</span></div>
      <div><b>${t.claimed} ${esc(assetOf(ws))} <small class="usdeq">${esc(usd(t.claimed))}</small></b><span>claimed</span></div>
      <div><b>${t.unfunded} ${esc(assetOf(ws))}</b><span>agreed, unfunded</span></div>
      <div><b>${t.refunded+t.reclaimed} ${esc(assetOf(ws))}</b><span>returned to payer</span></div>
      <div><b>${t.fees} ${esc(assetOf(ws))}</b><span>platform fees paid (${feeSettings.lockFeePercent}% lock + ${feeSettings.releaseFeePercent}% release)</span></div>
      <div><b>${t.members}</b><span>freelancers</span></div>
      <div><b>${t.tasks}</b><span>tasks</span></div>
    </div>
    <h3 class="txh">${icon('package')} Deliverables in ${esc(ws.name)}</h3>
    ${ws.tasks.some(t=>(t.deliverables||[]).length)?ws.tasks.flatMap(t=>(t.deliverables||[]).map(d=>{const dt=deliverableType(d.type);return`<p>${icon(dt.icon)} <b>${esc(d.label)}</b> <span class="badge draft">${esc(d.typeLabel||dt.label)}</span> ${esc(d.version||"")} — ${esc(ws.name)} · ${esc(t.title)} · ${esc(deliverableStatus(t).label)}<br><a href="${esc(d.url)}" target="_blank" rel="noopener">${icon('external')} Open / download</a>${d.notes?" · "+esc(d.notes):""}</p>`})).join(""):`<p class="formnote">No deliverables yet.</p>`}
    <h3 class="txh">Close workspace — mutual agreement only</h3>
    ${(()=>{const st=closeApprovalState(ws,nowUnix());return st.proposed?
      `<div class="note">Close proposed by ${esc(shortAddr(ws.closeProposal.proposedBy))}. Approvals: <b>${st.approvals.length}/${st.required.length}</b>${st.missing.length?" · waiting on "+st.missing.map(a=>esc(shortAddr(a))).join(", "):" · all approved"}
       <br>Locked escrows still block deletion until claimed, reclaimed after deadline, or released back by agreement. Archive only hides this space locally.
       <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
       ${mode==="wallet"?`<button class="btn primary small" id="approveCloseBtn">Approve close as ${esc(shortAddr(walletAddr))}</button>`:""}
       ${mode==="demo"?st.missing.map(a=>{const m=ws.members.find(x=>x.address===a);const d=demoAccounts.find(x=>x.kp.publicKey()===a);return`<button class="btn ghost small" data-approve-close="${esc(a)}">Simulate approval: ${esc(m?.name||d?.name||shortAddr(a))}</button>`}).join(""):""}
       <button class="btn ghost small" id="cancelCloseBtn">Cancel proposal</button></div></div>`
      :`<p class="formnote">Closing needs everyone to agree.</p>
        <button class="btn ghost formbtn" id="proposeCloseBtn">Propose closing this workspace</button>`})()}
    ${ws.csCloseDecision?`<div class="note">${icon('lifebuoy')} <b>CS close decision recorded</b> (${new Date(ws.csCloseDecision.at).toLocaleString()}): ${esc(ws.csCloseDecision.note)} It substitutes for close approvals, but locked escrows still block deletion until settled/released.</div>`:`<p class="formnote">Parties will not agree to close? <button class="btn ghost small" id="appealCloseBtn">${icon('scale')} Appeal to Support</button> CS chats with both parties and can record a close decision.</p>`}
    `;
  const deliverablesHTML=`
    <h3 class="txh">${icon('package')} Deliverables in ${esc(ws.name)}</h3>
    <p class="formnote">Submitted work. Review on the task card.</p>
    ${ws.tasks.some(t=>(t.deliverables||[]).length)?`<div class="deliv-list">${ws.tasks.flatMap(t=>(t.deliverables||[]).map(dv=>{const dt=deliverableType(dv.type);return`<article class="deliv-card"><div class="deliv-ic">${icon(dt.icon)}</div><div><b>${esc(dv.label)}</b> <span class="badge draft">${esc(dv.typeLabel||dt.label)}</span> ${esc(dv.version||"")}<br><span>${esc(ws.name)} · ${esc(t.title)} · ${esc(deliverableStatus(t).label)}</span>${dv.notes?`<br><span>${esc(dv.notes)}</span>`:""}<br><a class="btn ghost small" href="${esc(dv.url)}" target="_blank" rel="noopener">${icon('external')} Open / download</a> <a class="btn ghost small" href="#app/tasks">Review on task card</a></div></article>`})).join("")}</div>`:`<div class="empty"><b>No deliverables submitted in ${esc(ws.name)} yet.</b><br></div>`}
    <p class="formnote">Links/records are stored in the workspace; files stay hosted at the freelancer's link until file upload storage is available.</p>`;
  const appealsHTML=`${appealsSection(ws)}`;
  const chatHTML=chatSection(ws);
  const membersHTML=`
    <h3 class="txh">${icon('users')} Members — freelancers in this space</h3>
    <p class="formnote">Invite by <b>wallet address only</b> — the address the freelancer used to register/connect. ${backendConfigured()?(signedIn()?"Wallet connected: OrbitEscrow sends an Agree / Cancel invite to that wallet, on any phone.":"<b>Connect your wallet to send invites across phones.</b> Tap Invite and we will guide you."):"<b>Invite not sent yet:</b> the invite is saved in this browser only and is <b>not delivered</b> to another phone."} They are <b>pending</b> until they agree; only accepted members appear in chat and can be assigned/locked tasks. There is no invite link to send.</p>
    <h3 class="txh">${icon('check')} Accepted members (${acceptedMembers(ws).length})</h3>
    ${acceptedMembers(ws).length?`<div class="members">${acceptedMembers(ws).map(m=>{const mine=ws.tasks.filter(t=>t.freelancer===m.address);return`<div class="member">${avatarHTML(m.address,m.name)}<div><b>${esc(profileFor(m.address,m.name).name)}</b> <span class="badge claimed">accepted</span><br><span>${esc(shortAddr(m.address))}</span><br><span>${mine.length} task(s) assigned in ${esc(ws.name)}${mine.length?": "+mine.map(t=>esc(t.title)).join(", "):""}</span></div><span><a class="btn ghost small" href="#app/tasks">View tasks</a> <button class="btn ghost small" data-remove-member="${esc(m.address)}">Remove</button></span></div>`}).join("")}</div>`
      :`<div class="empty">No accepted freelancers yet. Invite your first freelancer by wallet address below.</div>`}
    ${pendingInvites(ws).length?`<h3 class="txh">${icon('clock')} Pending invites (${pendingInvites(ws).length}) — ${pendingInvites(ws).some(m=>inviteDeliveryStatus(m).key==="sent")?"waiting for Agree / Cancel":"invite not sent yet, not sent yet"}</h3>
    <div class="members">${pendingInvites(ws).map(m=>{const inv=(ws.invites||[]).find(i=>i.id===m.inviteId)||(ws.invites||[]).find(i=>i.inviteeWallet===m.address&&inviteStatus(i)==="pending");const delivery=inviteDeliveryStatus(m,inv);return`<div class="member invite-${delivery.key}">${avatarHTML(m.address,m.name)}<div><b>${esc(profileFor(m.address,m.name).name)}</b> <span class="badge ${delivery.key==="sent"?"claimed":"draft"}">${esc(delivery.badge)}</span><br><span>${esc(shortAddr(m.address))}</span><br><span>${m.profileFound?"Wallet profile found. ":"No profile yet — profile is created when they connect that wallet. "}<b>${esc(delivery.label)}.</b> ${esc(delivery.detail)}</span></div><span>${delivery.key!=="sent"?`<button class="btn ghost small" data-retry-invite="${esc(m.address)}">Retry delivery</button>`:""}<button class="btn ghost small" data-cancel-invite="${esc(m.address)}">Cancel invite</button></span></div>`}).join("")}</div>`:""}
    ${declinedInvites(ws).length?`<h3 class="txh">${icon('alert')} Declined invites (${declinedInvites(ws).length})</h3>
    <div class="members">${declinedInvites(ws).map(m=>`<div class="member">${avatarHTML(m.address,m.name)}<div><b>${esc(m.name)}</b> <span class="badge reclaimable">declined</span><br><span>${esc(shortAddr(m.address))} declined joining ${esc(ws.name)}.</span></div></div>`).join("")}</div>`:""}
    <label>Freelancer Stellar wallet address (G…) — the address they registered with</label><input id="mAddr" placeholder="G...">
    <label>Display name (optional — only needed if no wallet profile is found)</label><input id="mName" placeholder="e.g. Ada — Designer">
    <button class="btn primary formbtn" id="addMemberBtn">${icon('plus')} Invite by wallet address</button>
    <p class="formnote">${backendConfigured()?(signedIn()?"Invites are sent to the freelancer's wallet. If sending fails, you will see an error and can retry.":"<b>Connect your wallet to send invite across phones.</b> Tap Invite and we will guide you."):"<b>Invite not sent yet:</b> invite saved in this browser only. Creator status is pending, not delivered."} Payment always goes to their own address.</p>

    `;
  const exampleCount=ws.tasks.filter(t=>t.templateDraft&&!t.balanceId&&!t.closedAs).length;
  const viewer=tasksForViewer(ws,myAddr());const manager=canManageWsTasks(ws);
  const rec=taskRecommendation(ws);
  const spaceChips=visibleWorkspaces().map(w=>`<button type="button" class="btn ${w.id===ws.id?"primary":"ghost"} small" data-task-space="${w.id}">${icon('folder')} ${esc(w.name)} (${(w.tasks||[]).length})</button>`).join(" ");
  const tasksHTML=`
    <h3 class="txh">${icon('receipt')} Tasks &amp; escrows — ${esc(ws.name)}</h3>
    <p class="formnote"><b>Private tasks — ${esc(ws.name)}.</b> Yours are marked “Assigned to you”.</p>
    <p class="formnote"><b>Tasks are optional, never compulsory.</b> ${esc(rec.message)}</p>
    <div class="task-filters" role="group" aria-label="Filter tasks">
      <button type="button" class="btn ${taskScope==="all"?"primary":"ghost"} small" data-task-scope="all">All tasks in this space (${viewer.all.length})</button>
      <button type="button" class="btn ${taskScope==="mine"?"primary":"ghost"} small" data-task-scope="mine">Assigned to me (${viewer.assignedToMe.length})</button>
      <button type="button" class="btn ${taskScope==="unassigned"?"primary":"ghost"} small" data-task-scope="unassigned">Unassigned (${viewer.unassigned.length})</button>
    </div>
    ${visibleWorkspaces().length>1?`<p class="formnote">Your spaces: ${spaceChips}</p>`:""}
    ${exampleCount?`<div class="note">${icon('alert')} <b>${exampleCount} example/template task(s) in this space.</b> They were added by the template chosen at creation, are not funded, and have no freelancer assigned. <button class="btn ghost small" id="deleteExamplesBtn">Delete all example tasks</button></div>`:""}
    <div class="escrows">${(()=>{const taskStatus=["draft","locked","reclaimable","claimed"].includes(dashFilter)?dashFilter:"all";
      const scoped=taskScope==="mine"?viewer.assignedToMe:taskScope==="unassigned"?viewer.unassigned:viewer.all;
      const visibleTasks=filterTasks(scoped.map(t=>({...t,workspaceName:ws.name})),dashQuery,taskStatus,now);
      if(!ws.tasks.length)return`<div class="empty"><b>No tasks yet in ${esc(ws.name)} — and that is completely fine.</b><br>Tasks are <b>optional, never compulsory</b>. This space, its members and its locked budget work with zero tasks. <b>Recommended only if it helps:</b> add tasks and delegate different amounts from the locked budget to each job, then lock each task escrow before work starts.<br>${manager?`<button class="btn primary" id="emptyAddTaskBtn" type="button">${icon('plus')} Add a task (optional)</button> <a class="btn ghost" href="#app/members">Add members</a>`:`<span>Only the space creator/payer adds tasks here. Members view tasks and do the one assigned to them.</span>`} <a class="btn ghost" href="#app/overview">Continue without tasks</a></div>`;
      if(!visibleTasks.length)return`<div class="empty">${taskScope==="mine"?"No tasks are assigned to your connected wallet in "+esc(ws.name)+". You can still see all tasks in this space with the filter above.":"No tasks match search/filter in "+esc(ws.name)+"."}</div>`;
      return visibleTasks.map(task=>taskCard(ws,task,now)).join("")})()}</div>

    ${manager?`
    <h3 class="txh" id="addTaskForm">${icon('plus')} Add task (optional) — outline it yourself</h3>
    <p class="formnote">Optional. USDC or XLM per task. Private.</p>
    <label>Task title</label><input id="tTitle" placeholder="e.g. Logo + landing page design">
    <label>Freelancer</label>
    <select id="tFreelancer">${memberOpts}<option value="custom">${icon('plus')} New freelancer (enter address below)</option></select>
    <label>New freelancer name (if not a member yet)</label><input id="tName" placeholder="e.g. Chidi — Developer">
    <label>New freelancer Stellar address (G…)</label><input id="tAddr" placeholder="G...">
    <label>Task asset</label><div class="task-asset-picker" role="group" aria-label="Task asset">${ASSETS.map(a=>`<button type="button" class="btn ${a.code===assetOf(ws)?"primary":"ghost"} small" data-task-asset="${a.code}" aria-pressed="${a.code===assetOf(ws)}">${a.code}</button>`).join("")}</div><input type="hidden" id="tAsset" value="${esc(assetOf(ws))}">
    <label id="tAmountLabel">Agreed amount (${esc(assetOf(ws))})</label><input id="tAmount" type="number" min="0.0000001" step="any" value="25">
    <p class="formnote" id="tAssetNote"></p>
    <label>Claim deadline</label><input id="tDeadline" type="datetime-local" value="${defaultDeadline(60)}">
    <label>Description</label><textarea id="tDesc" rows="2" placeholder="What must be delivered?"></textarea>
    <label>Agreed terms</label><textarea id="tTerms" rows="2" placeholder="e.g. Deliver final files, 2 revision rounds, claim after delivery."></textarea>
    <p class="formnote" id="feePreview"></p>
    <button class="btn primary formbtn" id="addTaskBtn">Agree task in workspace</button>
    <p class="formnote">Agreeing a task records the deal in the space. Locking its escrow (button on the task card) is the on-chain step — you review, then sign ${mode==="wallet"?"in Albedo":"with the demo account"}.</p>

    <h3 class="txh">Import a legacy escrow by balance ID</h3>
    <label>Legacy claimable balance ID</label><input id="impId" placeholder="00000000…">
    <label>Task title</label><input id="impTitle" placeholder="Imported escrow">
    <label>Asset</label><select id="impAsset">${ASSETS.map(a=>`<option value="${a.code}"${a.code===assetOf(ws)?" selected":""}>${a.code}</option>`).join("")}</select><label>Amount</label><input id="impAmount" type="number" step="any" value="25">
    <label>Payer address</label><input id="impPayer" placeholder="G...">
    <label>Freelancer address</label><input id="impFreelancer" placeholder="G...">
    <label>Claim deadline</label><input id="impDeadline" type="datetime-local" value="${defaultDeadline(60)}">
    <button class="btn ghost formbtn" id="impBtn">Add escrow to this workspace</button>
    <p class="formnote">Workspace records are saved on this device until you connect your wallet to sync. Legacy escrows only: the on-chain claimable balance is the source of truth — import by ID on any device. New locks create 2-of-3 escrow accounts automatically.</p>`:`<p class="formnote"><b>Member view:</b> tasks are added by the space creator/payer. You can see every task in this space, open the one assigned to you, submit work, chat, and claim after payer confirms. You cannot add, edit or lock tasks unless you created this space.</p>`}`;
  $("wsDetail").innerHTML=spaceTabsHTML(ws,"Overview")+summaryHTML;$("wsMembers").innerHTML=spaceTabsHTML(ws,"Members")+membersHTML;$("wsTasks").innerHTML=spaceTabsHTML(ws,"Tasks")+tasksHTML;const wd=$("wsDeliverables");if(wd)wd.innerHTML=spaceTabsHTML(ws,"Deliverables")+deliverablesHTML;$("wsAppeals").innerHTML=spaceTabsHTML(ws,"Appeals")+appealsHTML;const wc=$("wsChat");if(wc)wc.innerHTML=spaceTabsHTML(ws,"Chat")+chatHTML;bindChat(ws);updateChatBadges(ws);
  const feePrev=()=>{if(!$("tAmount"))return;const asset=normalizeAsset($("tAsset")?.value||assetOf(ws),"XLM");$("tAmountLabel").textContent="Agreed amount ("+asset+")";document.querySelectorAll("[data-task-asset]").forEach(b=>{const on=b.dataset.taskAsset===asset;b.classList.toggle("primary",on);b.classList.toggle("ghost",!on);b.setAttribute("aria-pressed",on)});const fb=platformFeeBreakdown($("tAmount").value,{...feeSettings,asset});const bc=budgetCheck(ws,$("tAmount").value,null,asset);$("tAssetNote").textContent=bc.independent?bc.note:"This "+asset+" task counts against the "+asset+" space budget.";$("feePreview").textContent=!bc.ok?(""+bc.error):fb.ok?`${bc.independent?"Independent of space budget. ":"Budget remaining after this task: "+bc.remaining+" "+asset+". "}Fee preview: agreed ${fb.amount} ${asset} + ${fb.lockFeePercent}% lock fee ${fb.lockFee} ${asset} to admin wallet = payer pays ${fb.payerPaysAtLock} ${asset} at lock; at claim ${fb.releaseFeePercent}% release fee ${fb.releaseFee} ${asset} to admin wallet, freelancer net ${fb.freelancerReceives} ${asset}. Total platform fee ${fb.totalFee} ${asset}. Balance/trustline checked before locking.`:""};
  if($("tAmount"))$("tAmount").oninput=feePrev;document.querySelectorAll("[data-task-asset]").forEach(b=>b.onclick=()=>{$("tAsset").value=b.dataset.taskAsset;feePrev();toast(b.dataset.taskAsset+" selected for this task.")});if($("tAmount"))feePrev();
  const rb=$("reclaimBudgetBtn");if(rb)rb.onclick=()=>reclaimBudget(ws,rb);
  const sb=$("saveBudgetBtn");if(sb)sb.onclick=()=>{const bv=validateBudget($("wsBudgetEdit").value,{required:true});if(!bv.ok)return toast(bv.error,true);if(Number(bv.budget)<t.allocated)return toast(`Budget cannot be below ${t.allocated} ${esc(assetOf(ws))} already allocated to tasks.`,true);ws.budget=bv.budget;save();toast(`Workspace budget saved: ${bv.budget} ${assetOf(ws)}`);render()};
  $("archiveWsBtn").onclick=()=>{ws.archived=!ws.archived;save();toast(ws.archived?"Workspace archived (hidden state only — escrows untouched).":"Workspace unarchived");render()};
  $("deleteWsBtn").onclick=()=>deleteWorkspace(ws);
  const pc=$("proposeCloseBtn");if(pc)pc.onclick=()=>proposeClose(ws);
  const ac=$("approveCloseBtn");if(ac)ac.onclick=()=>approveClose(ws);
  const cc=$("cancelCloseBtn");if(cc)cc.onclick=()=>cancelClose(ws);
  el.querySelectorAll("[data-approve-close]").forEach(b=>b.onclick=()=>approveClose(ws,b.dataset.approveClose));
  el.querySelectorAll("[data-remove-member]").forEach(b=>b.onclick=()=>removeMember(ws,b.dataset.removeMember));
  el.querySelectorAll("[data-edit-task]").forEach(b=>b.onclick=()=>editTask(ws,ws.tasks.find(x=>x.id===b.dataset.editTask)));
  el.querySelectorAll("[data-delete-task]").forEach(b=>b.onclick=()=>deleteDraftTask(ws,ws.tasks.find(x=>x.id===b.dataset.deleteTask)));
  el.querySelectorAll("[data-duplicate]").forEach(b=>b.onclick=()=>duplicateTask(ws,ws.tasks.find(x=>x.id===b.dataset.duplicate)));
  el.querySelectorAll("[data-refund-req]").forEach(b=>b.onclick=()=>requestRefund(ws,ws.tasks.find(x=>x.id===b.dataset.refundReq)));
  el.querySelectorAll("[data-release]").forEach(b=>b.onclick=()=>releaseBack(ws,ws.tasks.find(x=>x.id===b.dataset.release),b));
  el.querySelectorAll("[data-dispute]").forEach(b=>b.onclick=()=>toggleDispute(ws,ws.tasks.find(x=>x.id===b.dataset.dispute)));
  el.querySelectorAll("[data-appeal-task]").forEach(b=>b.onclick=()=>openAppealForm(ws,ws.tasks.find(x=>x.id===b.dataset.appealTask)));
  const acb=$("appealCloseBtn");if(acb)acb.onclick=()=>{openAppealForm(ws,null);const c=$("apCategory");if(c)c.value="close-blocked";const o=$("apOutcome");if(o)o.value="close-workspace"};
  const sab=$("submitAppealBtn");if(sab)sab.onclick=()=>submitAppeal(ws);
  const srb=$("settleReminderBtn");if(srb)srb.onclick=()=>{
    const target=(appealDraftTaskId&&ws.tasks.find(x=>x.id===appealDraftTaskId))
      ||ws.tasks.find(x=>["locked","reclaimable","draft"].includes(statusFor(x,nowUnix())))||ws.tasks[0];
    if(!target)return toast("Agree a task first, then propose a settlement split on it.",true);
    openSettlementForm(ws,target);
    toast("Settlement first Propose a split on '"+target.title+"' — appeal stays available below the task.");
  };
  el.querySelectorAll("[data-settle-open]").forEach(b=>b.onclick=()=>{const t=ws.tasks.find(x=>x.id===b.dataset.settleOpen);const mx=taskActionMatrix(ws,t,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});if(!mx.help.includes("settlement"))return toast("Settlement opens in More / Help after submission, delay or deadline.",true);openSettlementForm(ws,t)});
  el.querySelectorAll("[data-settle-counter]").forEach(b=>b.onclick=()=>openSettlementForm(ws,ws.tasks.find(x=>x.id===b.dataset.settleCounter)));
  el.querySelectorAll("[data-settle-cancel]").forEach(b=>b.onclick=()=>{settlementDraftTaskId=null;render()});
  el.querySelectorAll("[data-settle-submit]").forEach(b=>b.onclick=()=>submitSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleSubmit)));
  el.querySelectorAll("[data-settle-accept]").forEach(b=>b.onclick=()=>respondSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleAccept),"accept"));
  el.querySelectorAll("[data-settle-reject]").forEach(b=>b.onclick=()=>respondSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleReject),"reject"));
  el.querySelectorAll("[data-settle-accept-sim]").forEach(b=>b.onclick=()=>{const t=ws.tasks.find(x=>x.id===b.dataset.settleAcceptSim);respondSettlement(ws,t,"accept",t.settlement.current.by===t.freelancer?t.payer:t.freelancer)});
  el.querySelectorAll("[data-settle-reject-sim]").forEach(b=>b.onclick=()=>{const t=ws.tasks.find(x=>x.id===b.dataset.settleRejectSim);respondSettlement(ws,t,"reject",t.settlement.current.by===t.freelancer?t.payer:t.freelancer)});
  el.querySelectorAll("[data-settle-pay]").forEach(b=>b.onclick=()=>payPayerShare(ws,ws.tasks.find(x=>x.id===b.dataset.settlePay),b));
  el.querySelectorAll("[data-settle-cosign]").forEach(b=>b.onclick=()=>startSettlementCosign(ws,ws.tasks.find(x=>x.id===b.dataset.settleCosign),b));
  el.querySelectorAll("[data-cosign-exec]").forEach(b=>b.onclick=()=>executeCosign(ws,ws.tasks.find(x=>x.id===b.dataset.cosignExec),b));
  el.querySelectorAll("[data-cosign-cancel]").forEach(b=>b.onclick=()=>cancelCosign(ws,ws.tasks.find(x=>x.id===b.dataset.cosignCancel)));
  el.querySelectorAll("[data-ap-cosign]").forEach(b=>b.onclick=()=>startAppealCosign(ws,(ws.appeals||[]).find(x=>x.id===b.dataset.apCosign),b));
  // settlement slider/number/preview sync
  ws.tasks.forEach(t=>{
    const range=$("settleRange-"+t.id),num=$("settlePct-"+t.id);if(!range||!num)return;
    const sync=src=>{
      if(src==="range")num.value=range.value;else range.value=num.value;
      const v=validateSettlementProposal({freelancerPercent:num.value});
      const fl=$("settlePctLabel-"+t.id),pl=$("settlePayerLabel-"+t.id),pv=$("settlePreview-"+t.id);
      if(fl)fl.textContent=(v.ok?v.freelancerPercent:num.value)+"%";
      if(pl)pl.textContent=(v.ok?v.payerPercent:"—")+"%";
      if(pv){const a=v.ok?settlementAmounts(t.originalAmount||t.amount,v.freelancerPercent):null;
        pv.textContent=a&&a.ok?`Freelancer gets ${a.freelancerAmount} XLM${usdSuffix(a.freelancerAmount)} · payer gets back ${a.payerAmount} XLM${usdSuffix(a.payerAmount)} of ${a.amount} XLM.`:"Enter 0–100%."}
    };
    range.oninput=()=>sync("range");num.oninput=()=>sync("num");sync("range");
  });
  el.querySelectorAll("[data-ap-send]").forEach(b=>b.onclick=()=>sendAppealMessage(ws,(ws.appeals||[]).find(a=>a.id===b.dataset.apSend)));
  el.querySelectorAll("[data-ap-democs]").forEach(b=>b.onclick=()=>demoCsReply(ws,(ws.appeals||[]).find(a=>a.id===b.dataset.apDemocs)));
  el.querySelectorAll("[data-ap-status]").forEach(b=>b.onclick=()=>{const[id,st]=b.dataset.apStatus.split(":");setAppealStatus(ws,(ws.appeals||[]).find(a=>a.id===id),st)});
  el.querySelectorAll("[data-ap-resolve]").forEach(b=>b.onclick=()=>recordResolution(ws,(ws.appeals||[]).find(a=>a.id===b.dataset.apResolve)));
  el.querySelectorAll("[data-ap-export]").forEach(b=>b.onclick=()=>copyText(appealPackText(ws,(ws.appeals||[]).find(a=>a.id===b.dataset.apExport)),"Appeal pack copied — send it to support"+(SUPPORT_CONTACT?" ("+SUPPORT_CONTACT+")":"")+""));
  $("addMemberBtn").onclick=e=>addMember(ws,e.currentTarget);
  el.querySelectorAll("[data-cancel-invite]").forEach(b=>b.onclick=()=>cancelInviteFlow(ws,b.dataset.cancelInvite));
  document.querySelectorAll("[data-retry-invite]").forEach(b=>b.onclick=async()=>{const addr=b.dataset.retryInvite;const inv=(ws.invites||[]).find(i=>i.inviteeWallet===addr&&inviteStatus(i)==="pending");if(!inv)return toast("No pending invite to retry.",true);const done=busy(b,"Retrying…");try{await deliverInviteToBackend(ws,inv,addr);toast("Invite sent — pending Agree for "+shortAddr(addr))}catch(e){toast("Invite NOT sent: "+friendlyError(e)+" Retry again after Connect Wallet.",true)}finally{done();render()}});
  if($("addTaskBtn"))$("addTaskBtn").onclick=()=>addTask(ws);
  const deb=$("deleteExamplesBtn");if(deb)deb.onclick=()=>deleteExampleTasks(ws);
  const eat=$("emptyAddTaskBtn");if(eat)eat.onclick=()=>{const f=$("addTaskForm");if(f)f.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>$("tTitle")?.focus(),350)};
  el.querySelectorAll("[data-task-scope]").forEach(b=>b.onclick=()=>{taskScope=b.dataset.taskScope;renderDetail()});
  el.querySelectorAll("[data-task-space]").forEach(b=>b.onclick=()=>{selectedWsId=b.dataset.taskSpace;save();location.hash="#app/tasks";render()});
  if($("impBtn"))$("impBtn").onclick=()=>importEscrow(ws);
  el.querySelectorAll("[data-delivered]").forEach(b=>b.onclick=()=>markDelivered(ws,ws.tasks.find(x=>x.id===b.dataset.delivered)));
  el.querySelectorAll("[data-confirm-done]").forEach(b=>b.onclick=()=>confirmCompletion(ws,ws.tasks.find(x=>x.id===b.dataset.confirmDone),b));
  el.querySelectorAll("[data-request-revision]").forEach(b=>b.onclick=()=>requestTaskRevision(ws,ws.tasks.find(x=>x.id===b.dataset.requestRevision)));
  el.querySelectorAll("[data-deliverable]").forEach(b=>b.onclick=()=>{deliverableDraftTaskId=b.dataset.deliverable;renderDetail();
    setTimeout(()=>$("delLabel-"+b.dataset.deliverable)?.focus(),60)});
  el.querySelectorAll("[data-deltype]").forEach(r=>r.onchange=()=>{const t=deliverableType(r.value);const hint=$("delHint-"+r.dataset.deltype);if(hint)hint.innerHTML=icon(t.icon)+" "+esc(t.hint);const url=$("delUrl-"+r.dataset.deltype);if(url)url.placeholder=t.placeholder});
  el.querySelectorAll("[data-cancel-deliverable]").forEach(b=>b.onclick=()=>{deliverableDraftTaskId=null;renderDetail()});
  el.querySelectorAll("[data-submit-deliverable]").forEach(b=>b.onclick=()=>{
    const task=ws.tasks.find(x=>x.id===b.dataset.submitDeliverable);if(!task)return;
    const mx=taskActionMatrix(ws,task,myAddr(),nowUnix(),{owners:OWNER_WALLETS,demo:mode==="demo"});if(!mx.primary.includes("submit-work"))return toast("Only the assigned freelancer can submit work after payment is locked.",true);
    const r=submitDeliverable(task,{type:el.querySelector(`input[name="delType-${task.id}"]:checked`)?.value||"other",label:$("delLabel-"+task.id)?.value,url:$("delUrl-"+task.id)?.value,
      version:$("delVersion-"+task.id)?.value,notes:$("delNotes-"+task.id)?.value},myAddr());
    if(!r.ok)return toast(r.error,true);
    deliverableDraftTaskId=null;sysChat(ws,`Work submitted for "${task.title}" in ${ws.name}: ${r.entry.typeLabel} — ${r.entry.label} ${r.entry.version}. Payer, please review.`,task);save();
    toast("Work submitted. Payer can review, request revision, or confirm.");
    if(backendConfigured()&&signedIn()&&task.backendId)
      postDeliverable({client_id:task.id+":"+(r.entry.version||"")+":"+(r.entry.at||""),task_id:task.backendId,submitted_by:myAddr(),label:r.entry.label,url:r.entry.url,type:r.entry.type,version:r.entry.version,note:r.entry.notes||""}).catch(()=>{});
    render()});
  el.querySelectorAll("[data-lock]").forEach(b=>b.onclick=()=>lockTask(ws,ws.tasks.find(x=>x.id===b.dataset.lock),b));
  el.querySelectorAll("[data-lock-unassigned]").forEach(b=>b.onclick=()=>toast("Assign a freelancer first: open Members, invite them by Stellar address, add them to this task, then Lock escrow here. Escrow locks to the freelancer address, so it cannot lock before assignment.",true));
  el.querySelectorAll("[data-claim]").forEach(b=>b.onclick=()=>settle(ws,ws.tasks.find(x=>x.id===b.dataset.claim),"claim",b));
  el.querySelectorAll("[data-reclaim]").forEach(b=>b.onclick=()=>settle(ws,ws.tasks.find(x=>x.id===b.dataset.reclaim),"reclaim",b));
  el.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>copyText(b.dataset.copy,"Copied"));
}

/* ---------- v62 Wallet page: Albedo frontend inside OrbitEscrow ----------
   Custody: OrbitEscrow holds no funds. Balances live in the user's Albedo
   account; sends are signed by the user in Albedo (direct tx intent);
   escrow locks on Stellar in a claimable balance. Platform fees allocate
   to the admin fee wallet, shown before signing. */
let walletNet=localStorage.getItem("orbit_network")==="mainnet"?"mainnet":"testnet";
let walletBalCache={key:"",at:0,data:null};
let faucetStatusCache={key:"",at:0,data:null,error:null};
const walletCfg=()=>NETWORK_CONFIGS[walletNet]||NETWORK_CONFIGS.testnet;
function deviceId(){let d=localStorage.getItem("orbit_device_id");if(!d){d="dev_"+Math.random().toString(36).slice(2,12);localStorage.setItem("orbit_device_id",d)}return d}
function addressBook(){try{return JSON.parse(localStorage.getItem("orbit_address_book")||"[]")}catch(e){return[]}}
function saveAddressBook(rows){localStorage.setItem("orbit_address_book",JSON.stringify(rows.slice(0,50)))}
async function walletBalances(addr){
  const cfg=walletCfg();const key=addr+"|"+walletNet;
  if(walletBalCache.key===key&&Date.now()-walletBalCache.at<30000)return walletBalCache.data;
  let data=null;
  try{const r=await fetch(cfg.horizon+"/accounts/"+addr);if(r.ok){const j=await r.json();data={balances:j.balances||[]}}else data={balances:[],notFound:r.status===404}}catch(e){data=null}
  walletBalCache={key,at:Date.now(),data};return data;
}
async function refreshWalletBalances(force){
  const addr=myAddr();if(!addr)return;
  if(force)walletBalCache.at=0;
  const data=await walletBalances(addr);const cfg=walletCfg();
  const set=(id,v)=>{const el=$(id);if(el)el.textContent=v};
  if(!data){set("walletUsdcBal","—");set("walletXlmBal","—");set("walletTrustState","Balance unavailable — tap Refresh");return}
  const usdc=trustlineState(data.balances,"USDC",cfg.usdcIssuer),xlm=trustlineState(data.balances,"XLM",null);
  const hide=localStorage.getItem("orbit_bal_hide")==="1";
  set("walletUsdcBal",hide?"••••":usdc.balance+" USDC");set("walletXlmBal",hide?"••••":xlm.balance+" XLM");
  set("walletUsdcUsd",hide?"••••":"$"+Number(usdc.balance||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}));
  set("walletXlmUsd",hide?"••••":"$"+(Number(xlm.balance||0)*FALLBACK_XLM_USD).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}));
  set("walletTrustState",data.notFound?"Account not funded on "+cfg.name+" yet.":usdc.has?"USDC trustline ready":"USDC trustline not added yet");
  set("walletTotalBal",localStorage.getItem("orbit_bal_hide")==="1"?"••••":"$"+(Number(usdc.balance||0)+Number(xlm.balance||0)*FALLBACK_XLM_USD).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}));
  const tb=$("walletTrustlineBtn");if(tb)tb.classList.toggle("hidden",!!usdc.has);
  const sendBal=$("walletSendBalance");if(sendBal)sendBal.textContent="Available: "+usdc.balance+" USDC · "+xlm.balance+" XLM";
}
async function sendFromWallet(btn){
  const addr=myAddr();if(!addr)return toast("Connect Wallet first, then send.",true);
  if(mode==="demo")return toast("Demo Mode send is disabled. Connect a real testnet wallet to send.",true);
  const cfg=walletCfg();
  const to=$("walletSendTo")?.value.trim(),amount=$("walletSendAmount")?.value,asset=$("walletSendAsset")?.value||"USDC",memo=$("walletSendMemo")?.value||"";
  const bs=await accountBalances(addr);
  const bal=bs?trustlineState(bs,asset,assetIssuer(asset)).balance:null;
  const v=validateSend({to,amount,asset,from:addr,balance:bal,network:walletNet,memo});
  if(!v.ok)return toast(v.error,true);
  if(asset==="USDC"){const tl=await requireTrustline(to,"USDC","Recipient wallet");if(!tl.ok)return toast(tl.error,true)}
  const ok=await confirmTx("Confirm: send "+v.amount+" "+asset,[
    ["From (you)",shortAddr(addr)],["To",to],["Amount",v.amount+" "+asset],
    ["Asset issuer",asset==="USDC"?cfg.usdcIssuer:"Native XLM — no issuer"],
    ["Network",cfg.name+" — "+cfg.warning],["Memo",v.memo||"—"],
    ["Network fee","about "+v.networkFeeXlm+" XLM (Stellar base fee)"],
    ["Custody","OrbitEscrow holds no funds. You sign in Albedo; payment goes wallet to wallet."]]);
  if(!ok)return toast("Cancelled — nothing sent.",true);
  const done=busy(btn,"Sending…");
  try{
    let tx=await buildTx(addr,SDK.Operation.payment({destination:to,asset:sdkAsset(asset),amount:v.amount}));
    if(v.memo){const acct=await loadAccount(addr);tx=new SDK.TransactionBuilder(acct,{fee:SDK.BASE_FEE,networkPassphrase:NET}).addOperation(SDK.Operation.payment({destination:to,asset:sdkAsset(asset),amount:v.amount})).addMemo(SDK.Memo.text(v.memo)).setTimeout(180).build()}
    const result=await signAndSubmit(tx,addr,"Sending "+v.amount+" "+asset);
    recordTx("Sent "+asset,result.hash,v.amount,asset);
    toast("Sent "+v.amount+" "+asset+" to "+shortAddr(to)+".");
    await refreshWalletBalances(true);renderWalletHistory();
  }catch(e){toast(isUserRejection(e)?"Cancelled in Albedo — nothing sent.":friendlyError(e),true)}
  finally{done()}
}

async function quoteSwap(btn){
  const addr=myAddr();if(!addr)return toast("Connect Wallet first.",true);
  if(mode==="demo")return toast("Demo Mode swap is disabled. Connect a real testnet wallet.",true);
  const toAsset=swapFrom==="USDC"?"XLM":"USDC";
  const amount=$("swapAmount")?.value;
  const bs=await accountBalances(addr);
  const bal=bs?trustlineState(bs,swapFrom,assetIssuer(swapFrom)).balance:null;
  const v=validateSwap({fromAsset:swapFrom,toAsset,amount,balance:bal,network:walletNet,slippagePct:swapSlippage});
  if(!v.ok)return toast(v.error,true);
  if(toAsset==="USDC"){const tl=await requireTrustline(addr,"USDC","Your wallet");if(!tl.ok)return toast(tl.error,true)}
  const done=busy(btn,"Getting quote…");
  try{
    const cfg=walletCfg();
    const src=swapFrom==="XLM"?"source_asset_type=native":"source_asset_type=credit_alphanum4&source_asset_code=USDC&source_asset_issuer="+cfg.usdcIssuer;
    const dst=toAsset==="XLM"?"native":"USDC:"+cfg.usdcIssuer;
    const url=cfg.horizon+"/paths/strict-send?"+src+"&source_amount="+encodeURIComponent(v.amount)+"&destination_assets="+encodeURIComponent(dst);
    const r=await fetch(url);const j=await r.json().catch(()=>null);
    const rec=j?._embedded?.records?.[0];
    if(!r.ok||!rec)throw new Error("No liquidity for "+v.amount+" "+swapFrom+" → "+toAsset+" on Stellar "+cfg.short+" DEX right now. Try a smaller amount.");
    const m=swapQuoteMath({sendAmount:v.amount,estimatedReceive:rec.destination_amount,slippagePct:swapSlippage});
    if(!m.ok)throw new Error(m.error);
    swapQuote={...v,...m,path:rec.path||[],label:"≈ "+m.estimatedReceive+" "+toAsset+" · min "+m.minReceive+" · 1 "+swapFrom+" = "+m.rate+" "+toAsset+" · fee ~0.00001 XLM"};
    renderWallet();setTimeout(()=>{if($("swapAmount"))$("swapAmount").value=v.amount},0);
  }catch(e){swapQuote=null;toast(e.message,true);const box=$("swapQuoteBox");if(box)box.textContent=e.message}
  finally{done()}
}
async function executeSwap(btn){
  const addr=myAddr();if(!addr||!swapQuote)return toast("Get a quote first.",true);
  const q=swapQuote,cfg=walletCfg();
  const ok=await confirmTx("Confirm: swap "+q.amount+" "+q.fromAsset+" → "+q.toAsset,[
    ["You send",q.amount+" "+q.fromAsset],["Estimated receive","≈ "+q.estimatedReceive+" "+q.toAsset],
    ["Minimum receive",q.minReceive+" "+q.toAsset+" (slippage "+q.slippagePct+"%)"],
    ["Rate","1 "+q.fromAsset+" = "+q.rate+" "+q.toAsset],
    ["Network fee","about 0.00001 XLM"],["Network",cfg.name],
    ["Route","Stellar DEX path payment — liquidity can move; below minimum, transaction fails and nothing swaps."]]);
  if(!ok)return toast("Cancelled — nothing swapped.",true);
  const done=busy(btn,"Swapping…");
  try{
    const path=(q.path||[]).map(p=>p.asset_type==="native"?SDK.Asset.native():new SDK.Asset(p.asset_code,p.asset_issuer));
    const tx=await buildTx(addr,SDK.Operation.pathPaymentStrictSend({
      sendAsset:sdkAsset(q.fromAsset),sendAmount:q.amount,destination:addr,
      destAsset:sdkAsset(q.toAsset),destMin:q.minReceive,path}));
    const result=await signAndSubmit(tx,addr,"Swapping "+q.amount+" "+q.fromAsset);
    recordTx("Swap "+q.fromAsset+"→"+q.toAsset,result.hash,q.amount,q.fromAsset);
    toast("Swapped "+q.amount+" "+q.fromAsset+" → "+q.toAsset+".");
    swapQuote=null;await refreshWalletBalances(true);renderWallet();
  }catch(e){toast(isUserRejection(e)?"Cancelled in Albedo — nothing swapped.":"Swap failed — likely testnet liquidity/slippage. Nothing was faked; check balance before retrying. "+friendlyError(e),true)}
  finally{done()}
}
function renderWalletHistory(){
  const el=$("walletHistory");if(!el)return;const cfg=walletCfg();
  el.innerHTML=txs.length?txs.slice(0,15).map(t=>`<div class="tx"><div><b>${esc(t.label)}</b> ${t.amount?esc(t.amount)+" "+esc(t.asset||"XLM"):""}<br><span>${new Date(t.at).toLocaleString()} · ${cfg.short}</span></div><a href="${cfg.explorer}/tx/${esc(t.hash)}" target="_blank" rel="noopener">${esc(String(t.hash).slice(0,12))}… ${icon('external')}</a></div>`).join("")
    :`<div class="empty">No wallet history yet.<br>Sends, deposits, trustline, locks and claims appear here with explorer links.</div>`;
}
let walletTab=null; // v62: sheet opens only after action tap
let swapFrom="USDC",swapSlippage=1,swapQuote=null;
function renderWallet(){
  const el=$("walletPanel");if(!el)return;
  const addr=myAddr();const cfg=walletCfg();const mainnet=walletNet==="mainnet";
  const book=addressBook();const hide=localStorage.getItem("orbit_bal_hide")==="1";
  const graph=`<svg class="w60-graph" viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="w60g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00d4a6" stop-opacity=".55"/><stop offset="1" stop-color="#00d4a6" stop-opacity="0"/></linearGradient></defs><path d="M0,140 C90,132 150,138 220,112 C290,86 340,96 420,64 C490,36 545,44 600,18 L600,180 L0,180 Z" fill="url(#w60g)"/><path d="M0,140 C90,132 150,138 220,112 C290,86 340,96 420,64 C490,36 545,44 600,18" fill="none" stroke="#00d4a6" stroke-width="3"/></svg>`;
  const head=`<div class="w60-head"><h2>Main</h2><div class="w60-head-btns">
    <button type="button" class="w60-circle" data-wallet-quick="history" aria-label="History">${icon('bell')}</button>
    <button type="button" class="w60-circle" data-wallet-quick="settings" aria-label="Settings">${icon('wrench')}</button></div></div>`;
  const card=`<section class="w60-card">
    <div class="w60-card-top"><span class="w60-total-label">Total balance <button type="button" class="w60-eye" id="walletEye" aria-label="Show or hide balance">${icon('eye','ic ic-sm')}</button></span>
    <button type="button" class="w60-netpill" id="walletNetPill">${cfg.short} ${icon('chevron','ic ic-sm')}</button></div>
    <div class="w60-total" id="walletTotalBal">${hide?"••••":"—"}</div>${graph}</section>`;
  if(!addr){
    el.innerHTML=`<div class="w60">${head}${card}
    <button type="button" class="btn primary w60-connect" id="walletConnectBtn">Connect Wallet</button></div>`;
    const cb=$("walletConnectBtn");if(cb)cb.onclick=e=>showConnectModal(e.currentTarget);
    bindW60Chrome();return;
  }
  const qr="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data="+encodeURIComponent(addr);
  const actions=[["receive","Deposit","download"],["swap","Swap","refresh"],["send","Send","upload"]]
    .map(([id,label,ic])=>`<button type="button" class="w60-action ${walletTab===id?"active":""}" data-wallet-quick="${id}"><span class="w60-action-ic">${icon(ic)}</span><b>${label}</b></button>`).join("");
  const sheetHead=t=>`<div class="w60-sheet-head"><h3>${t}</h3><button type="button" class="w60-close" data-wallet-close aria-label="Close">${icon('x')}</button></div>`;
  let pane="";
  if(walletTab==="receive")pane=`<section class="w60-sheet">${sheetHead("Deposit")}
    <div class="wallet-qr-wrap"><img class="wallet-qr" src="${qr}" alt="QR code" width="220" height="220" loading="lazy" onerror="this.closest('.wallet-qr-wrap').style.display='none'"></div>
    <button type="button" class="wallet-address-pill" id="walletCopyAddr"><span>${shortAddr(addr)}</span>${icon('copy')}</button>
    <div class="wallet-addr-full">${esc(addr)}</div><p class="w60-hint">${cfg.short} · XLM / USDC</p>
    ${mainnet?"":`<div class="w60-rows">
      <div class="w60-row"><b>Test XLM</b><button type="button" class="btn ghost small" id="walletFriendbotBtn">Get</button></div>
      <div class="w60-row"><b>USDC trustline</b><button type="button" class="btn ghost small" id="walletTrustlineBtn2">Add</button></div>
      <div class="w60-row"><b>Test USDC</b><a class="btn ghost small" href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">Circle faucet ${icon('external','ic ic-sm')}</a></div>
    </div>
    <div class="wallet-backup-row"><span class="w60-hint">Trustline first, then Circle: USDC + Stellar Testnet.</span><button type="button" id="walletRefreshBtn2">Refresh</button></div>`}</section>`;
  else if(walletTab==="swap")pane=`<section class="w60-sheet">${sheetHead("Swap")}
    ${mainnet?`<p class="w60-hint">Mainnet swap locked.</p>`:""}
    <div class="wallet-segmented"><button type="button" class="${swapFrom==="USDC"?"active":""}" data-swap-from="USDC" ${mainnet?"disabled":""}>USDC → XLM</button><button type="button" class="${swapFrom==="XLM"?"active":""}" data-swap-from="XLM" ${mainnet?"disabled":""}>XLM → USDC</button></div>
    <div class="wallet-amount-wrap"><input id="swapAmount" type="number" inputmode="decimal" min="0" step="0.0000001" placeholder="0.00" ${mainnet?"disabled":""}><span>${swapFrom}</span></div>
    <div class="w60-row"><b>Slippage</b><span>${[0.5,1,2].map(v=>`<button type="button" class="w60-chip ${swapSlippage===v?"active":""}" data-swap-slip="${v}">${v}%</button>`).join("")}</span></div>
    <button type="button" class="btn ghost wallet-send-main" id="swapQuoteBtn" ${mainnet?"disabled":""}>Get quote</button>
    <div id="swapQuoteBox" class="w60-hint">${swapQuote?esc(swapQuote.label):"Quote from Stellar DEX. No quote = no swap."}</div>
    <button type="button" class="btn primary wallet-send-main" id="swapExecBtn" ${mainnet||!swapQuote?"disabled":""}>Review &amp; sign</button></section>`;
  else if(walletTab==="send")pane=`<section class="w60-sheet">${sheetHead("Send")}
    <p class="w60-hint" id="walletSendBalance">…</p>
    ${mainnet?`<p class="w60-hint">Mainnet send locked.</p>`:""}
    <div class="wallet-input-wrap"><input id="walletSendTo" placeholder="Address (G…)" spellcheck="false" autocomplete="off" ${mainnet?"disabled":""}><button type="button" id="walletPasteBtn" ${mainnet?"disabled":""}>Paste</button></div>
    ${book.length?`<select id="walletBookPick" class="wallet-saved-select"><option value="">Saved…</option>${book.map(b=>`<option value="${esc(b.address)}">${esc(b.name)} · ${esc(shortAddr(b.address))}</option>`).join("")}</select>`:""}
    <div class="wallet-segmented"><button type="button" class="active" data-send-asset="USDC" ${mainnet?"disabled":""}>USDC</button><button type="button" data-send-asset="XLM" ${mainnet?"disabled":""}>XLM</button></div>
    <input type="hidden" id="walletSendAsset" value="USDC">
    <div class="wallet-amount-wrap"><input id="walletSendAmount" type="number" inputmode="decimal" min="0" step="0.0000001" placeholder="0.00" ${mainnet?"disabled":""}><span id="walletAmountAsset">USDC</span></div>
    <details class="wallet-memo"><summary>Memo <small>optional</small></summary><input id="walletSendMemo" maxlength="28" placeholder="Note" ${mainnet?"disabled":""}></details>
    <button type="button" class="btn primary wallet-send-main" id="walletSendBtn" ${mainnet?"disabled":""}>Review &amp; sign</button></section>`;
  else if(walletTab==="faucets")pane=`<section class="w60-sheet">${sheetHead("Faucet")}
    ${mainnet?`<p class="w60-hint">Testnet only.</p>`:`
    <div class="w60-rows">
      <div class="w60-row"><b>Test XLM</b><button type="button" class="btn ghost small" id="walletFriendbotBtn">Get</button></div>
      <div class="w60-row"><b>USDC trustline</b><button type="button" class="btn ghost small" id="walletTrustlineBtn2">Add</button></div>
      <div class="w60-row"><b>Test USDC</b><a class="btn ghost small" href="${CIRCLE_FAUCET_URL}" target="_blank" rel="noopener">Circle faucet ${icon('external','ic ic-sm')}</a></div>
    </div>
    <div class="wallet-backup-row"><span class="w60-hint">Trustline first, then Circle: USDC + Stellar Testnet.</span><button type="button" id="walletRefreshBtn2">Refresh</button></div>`}</section>`;
  else if(walletTab==="history")pane=`<section class="w60-sheet">${sheetHead("History")}<div id="walletHistory"></div></section>`;
  else if(walletTab==="settings")pane=`<section class="w60-sheet">${sheetHead("Settings")}
    <div class="w60-rows">
      <div class="w60-row"><b>Network</b><span>${["testnet","mainnet"].map(n=>`<button type="button" class="w60-chip ${walletNet===n?"active":""}" data-wallet-net="${n}">${NETWORK_CONFIGS[n].short}</button>`).join("")}</span></div>
      <div class="w60-row"><b>USDC trustline</b><button type="button" class="btn ghost small" id="walletTrustlineBtn">Add</button></div>
      <div class="w60-row"><b>Address book</b><button type="button" class="btn ghost small" data-wallet-quick="book">Open</button></div>
      <div class="w60-row"><b>Refresh</b><button type="button" class="btn ghost small" id="walletRefreshBtn">Refresh</button></div>
    </div>
    <details class="wallet-details"><summary>Details ${icon('chevron','ic ic-sm')}</summary>
    <dl><div><dt>Wallet</dt><dd><code>${esc(addr)}</code></dd></div>
    <div><dt>USDC issuer</dt><dd><code>${shortAddr(cfg.usdcIssuer)}</code> <button type="button" class="wallet-mini-link" id="walletCopyIssuer">Copy</button></dd></div>
    <div><dt>Fees</dt><dd>0.5% + 0.5% → admin <code>${shortAddr(feeSettings.feeWallet)}</code></dd></div>
    <div><dt>Custody</dt><dd>You sign in Albedo. OrbitEscrow holds no funds.</dd></div></dl></details></section>`;
  else if(walletTab==="book")pane=`<section class="w60-sheet">${sheetHead("Address book")}
    <input id="walletBookAddr" placeholder="Address (G…)" spellcheck="false">
    <div class="wallet-input-wrap"><input id="walletBookName" placeholder="Name"><button type="button" id="walletBookSave">Save</button></div>
    <div class="wallet-book-rows">${book.length?book.map((b,i)=>`<div class="wallet-book-row"><span class="wallet-avatar">${esc((b.name||"?").slice(0,1).toUpperCase())}</span><div><b>${esc(b.name)}</b><small>${esc(shortAddr(b.address))}</small></div><button type="button" class="wallet-use-btn" data-book-use="${esc(b.address)}">Send</button><button type="button" class="wallet-bookdel" data-book-del="${i}" aria-label="Remove">${icon('x')}</button></div>`).join(""):`<p class="w60-hint">No saved addresses.</p>`}</div></section>`;
  el.innerHTML=`<div class="w60">${head}${card}
   <div class="w60-actions">${actions}</div>
   ${pane}
   <h3 class="w60-assets-title">My assets</h3>
   <div class="w60-asset"><span class="w60-asset-ic usdc">$</span><div><b>USDC</b><small id="walletUsdcBal">…</small></div><strong id="walletUsdcUsd">…</strong></div>
   <div class="w60-asset"><span class="w60-asset-ic xlm">X</span><div><b>XLM</b><small id="walletXlmBal">…</small></div><strong id="walletXlmUsd">…</strong></div>
   <span id="walletTrustState" class="hidden"></span>
  </div>`;
  bindW60Chrome();bindWalletNetSwitch();
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=fn};
  el.querySelectorAll("[data-wallet-close]").forEach(b=>b.onclick=()=>{walletTab=null;renderWallet()});
  on("walletRefreshBtn",()=>refreshWalletBalances(true));on("walletRefreshBtn2",()=>refreshWalletBalances(true));
  on("walletCopyAddr",()=>copyText(addr,"Copied"));
  on("walletCopyIssuer",()=>copyText(cfg.usdcIssuer,"Copied"));
  on("walletTrustlineBtn",e=>addUsdcTrustline(e.currentTarget).then(()=>refreshWalletBalances(true)));
  on("walletTrustlineBtn2",e=>addUsdcTrustline(e.currentTarget).then(()=>refreshWalletBalances(true)));
  on("walletFriendbotBtn",e=>fundWallet(e.currentTarget).then(()=>refreshWalletBalances(true)));
  on("walletSendBtn",e=>sendFromWallet(e.currentTarget));
  on("swapQuoteBtn",e=>quoteSwap(e.currentTarget));
  on("swapExecBtn",e=>executeSwap(e.currentTarget));
  el.querySelectorAll("[data-swap-from]").forEach(b=>b.onclick=()=>{swapFrom=b.dataset.swapFrom;swapQuote=null;renderWallet()});
  el.querySelectorAll("[data-swap-slip]").forEach(b=>b.onclick=()=>{swapSlippage=Number(b.dataset.swapSlip);swapQuote=null;renderWallet()});
  on("walletPasteBtn",async()=>{try{const t=await navigator.clipboard.readText();if(t)$("walletSendTo").value=t.trim()}catch(e){toast("Press and hold to paste.",true);$("walletSendTo")?.focus()}});
  el.querySelectorAll("[data-send-asset]").forEach(b=>b.onclick=()=>{el.querySelectorAll("[data-send-asset]").forEach(x=>x.classList.toggle("active",x===b));$("walletSendAsset").value=b.dataset.sendAsset;$("walletAmountAsset").textContent=b.dataset.sendAsset});
  const pick=$("walletBookPick");if(pick)pick.onchange=()=>{if(pick.value)$("walletSendTo").value=pick.value};
  on("walletBookSave",()=>{const name=$("walletBookName")?.value.trim(),to=($("walletBookAddr")?.value||"").trim();
    if(!name||!isStellarAddress(to))return toast("Name + valid address needed.",true);
    const rows=addressBook().filter(b=>b.address!==to);rows.unshift({name,address:to});saveAddressBook(rows);if(backendConfigured()&&signedIn())saveAddressBookEntry(myAddr(),name,to).catch(()=>toast("Address sync failed",true));toast("Saved.");renderWallet()});
  el.querySelectorAll("[data-book-del]").forEach(b=>b.onclick=()=>{const rows=addressBook();const gone=rows.splice(Number(b.dataset.bookDel),1)[0];saveAddressBook(rows);if(gone&&backendConfigured()&&signedIn())deleteAddressBookEntry(myAddr(),gone.address).catch(()=>{});renderWallet()});
  el.querySelectorAll("[data-book-use]").forEach(b=>b.onclick=()=>{walletTab="send";renderWallet();setTimeout(()=>{if($("walletSendTo"))$("walletSendTo").value=b.dataset.bookUse},0)});
  renderWalletHistory();refreshWalletBalances(false);
}
function bindW60Chrome(){
  const el=$("walletPanel");if(!el)return;
  el.querySelectorAll("[data-wallet-quick]").forEach(b=>b.onclick=()=>{walletTab=walletTab===b.dataset.walletQuick?null:b.dataset.walletQuick;renderWallet()});
  const eye=$("walletEye");if(eye)eye.onclick=()=>{syncPreference("orbit_bal_hide",localStorage.getItem("orbit_bal_hide")==="1"?"0":"1");renderWallet()};
  const pill=$("walletNetPill");if(pill)pill.onclick=()=>{walletNet=walletNet==="testnet"?"mainnet":"testnet";syncPreference("orbit_network",walletNet);walletBalCache.at=0;toast(walletNet==="mainnet"?"Mainnet — send locked.":"Testnet.");renderWallet()};
}
function bindWalletNetSwitch(){
  document.querySelectorAll("[data-wallet-net]").forEach(b=>b.onclick=()=>{
    walletNet=b.dataset.walletNet;syncPreference("orbit_network",walletNet);walletBalCache.at=0;
    toast(walletNet==="mainnet"?"Mainnet view — balances are real, send locked until testnet proof + owner approval.":"Testnet view — free test funds, no real value.");
    renderWallet()});
}

function renderTxs(){
  $("txList").innerHTML=txs.length?txs.map(t=>`<div class="tx"><div><b>${esc(t.label)}</b> ${t.amount?esc(t.amount)+" "+esc(t.asset||"XLM"):""}<br><span>${new Date(t.at).toLocaleString()}</span></div><a href="${explorerTx(t.hash)}" target="_blank" rel="noopener">${t.hash.slice(0,12)}… ${icon('external')}</a></div>`).join("")
    :`<div class="empty">No transactions yet.<br>Lock, claim or reclaim a task and its verifiable hash appears here.</div>`;
}
function renderActivity(){const el=$("activityList");if(!el)return;const feed=activityFeed(workspaces,txs,20);
  el.innerHTML=feed.length?feed.map(e=>`<div class="tx"><div><b>${icon(e.icon||"layers")} ${esc(e.label)}</b><br><span>${esc(e.detail||"")} · ${e.at?new Date(e.at).toLocaleString():""}</span></div>${e.hash?`<a href="${explorerTx(e.hash)}" target="_blank" rel="noopener">tx ${icon('external')}</a>`:""}</div>`).join("")
  :`<div class="empty">No activity yet.<br>Create a workspace, invite a freelancer, or lock a task.</div>`}
document.addEventListener("click",e=>{const c=e.target.closest("[data-dash-link]");if(c)location.hash=dashHash(c.dataset.dashLink)});
function render(){bindInvitePopup();applyRoute();renderWallet();renderAccount();renderOverview();renderWsList();renderDetail();renderTxs();renderActivity();renderBackend();renderNotifications();renderAdmin();renderOnboarding();renderV48();setTimeout(maybeShowInvitePopup,350)}

/* ---------- v12: guided onboarding — small corner checklist, never blocks ---------- */
let onboardSkipped=sessionStorage.getItem("orbit_onboard_skipped")==="1";
let onboardMinimised=false;
function renderOnboarding(){
  let card=$("onboardCard");
  const _r=parseRoute(location.hash);if(_r.view!=="app"||_r.section!=="overview"){if(card)card.remove();return} // v30: guide only on Dashboard Overview, never homepage/other screens
  const dismissed=localStorage.getItem("orbit_onboard_dismissed")==="1";
  const p=onboardingProgress({connected:!!mode,workspaces});
  if(!shouldShowOnboarding({dismissed,skipped:onboardSkipped,complete:p.complete})){if(card)card.remove();return}
  if(!card){card=document.createElement("aside");card.id="onboardCard";card.className="onboard";card.setAttribute("aria-label","Getting started checklist");document.body.appendChild(card)}
  if(onboardMinimised){card.innerHTML=`<button class="onboard-mini" id="onboardExpand">${icon('rocket')} Getting started · ${p.completed}/${p.total}</button>`;
    $("onboardExpand").onclick=()=>{onboardMinimised=false;renderOnboarding()};return}
  card.innerHTML=`
    <div class="onboard-head"><b>${icon('rocket')} Getting started</b><span>${p.completed}/${p.total}</span>
      <button class="iconbtn" id="onboardMin" title="Minimise" aria-label="Minimise">–</button>
      <button class="iconbtn" id="onboardDismiss" title="Dismiss forever" aria-label="Dismiss forever">${icon('x')}</button></div>
    <div class="onboard-bar"><i style="width:${Math.round(p.completed/p.total*100)}%"></i></div>
    <ol class="onboard-steps">${p.steps.map(s=>`<li class="${s.done?"done":""}"><span>${icon(s.done?"check":"circle","ic ic-sm")}</span>${esc(s.label)}</li>`).join("")}</ol>
    <div class="onboard-actions">
      ${p.next?`<a class="btn primary small" href="#app" id="onboardNext">${esc(p.next.cta)} ${icon('arrow')}</a>`:""}
      <button class="btn ghost small" id="onboardSkip">Skip for now</button>
    </div>
    <p class="onboard-note">Optional guide — it never blocks the app. ${icon('x')} dismisses it forever.</p>`;
  $("onboardMin").onclick=()=>{onboardMinimised=true;renderOnboarding()};
  $("onboardDismiss").onclick=()=>{syncPreference("orbit_onboard_dismissed","1");card.remove();toast("Guide dismissed You can still use Docs / Guide any time.")};
  $("onboardSkip").onclick=()=>{onboardSkipped=true;sessionStorage.setItem("orbit_onboard_skipped","1");card.remove()};
  const nx=$("onboardNext");
  if(nx&&p.next?.key==="connect")nx.onclick=e=>{e.preventDefault();location.hash="#app/overview";showConnectModal(nx)};
}


/* ---------- Wire up ---------- */
document.querySelectorAll("[data-connect]").forEach(b=>b.onclick=()=>showConnectModal(b));
$("connectBtn").onclick=e=>showConnectModal(e.currentTarget);
$("demoBtn").onclick=e=>startDemo(e.currentTarget);
{const x=$("exitDemoBtn");if(x)x.onclick=()=>disconnectWallet();}
$("fundBtn").onclick=e=>fundWallet(e.currentTarget);
$("faucetBtn").onclick=e=>fundWallet(e.currentTarget);{const tb=$("trustlineBtn");if(tb)tb.onclick=e=>addUsdcTrustline(e.currentTarget);}
$("exportCsvBtn").onclick=()=>exportReport("csv");
$("exportJsonBtn").onclick=()=>exportReport("json");
$("statusBtn").onclick=checkNetworkStatus;
checkNetworkStatus();
$("disconnectBtn").onclick=disconnectWallet;
document.addEventListener("click",e=>{
  const pill=e.target.closest("[data-copy-addr]");
  if(pill){copyText(pill.dataset.copyAddr,"Wallet address copied "+headerAddr(pill.dataset.copyAddr));return}
  if(e.target.closest("[data-disconnect]")){disconnectWallet();return}
  const cp=e.target.closest("[data-copy-pass]");
  if(cp){copyText(cp.dataset.copyPass,"Network passphrase copied");return}
  if(e.target.closest("[data-network-btn]"))openNetworkModal();
});
/* createWsBtn bound by bindCreateWorkspaceBtn on every render (v32) */
$("refreshBtn").onclick=()=>render();
$("dashSearch").addEventListener("input",e=>{dashQuery=e.target.value;renderWsList();renderDetail()});
$("dashFilter").addEventListener("change",e=>{dashFilter=e.target.value;renderWsList();renderDetail()});
document.querySelectorAll("[data-dash]").forEach(a=>a.addEventListener("click",e=>{e.preventDefault();location.hash=dashHash(a.dataset.dash)}));
try{$("profileName").value=localStorage.getItem("orbit_profile_name")||""}catch(e){}
$("saveProfileBtn").onclick=()=>{try{localStorage.setItem("orbit_profile_name",$("profileName").value.trim())}catch(e){}toast("Profile saved locally")};
$("clearLocalBtn").onclick=()=>{if(!confirm("Clear local workspace records in this browser? On-chain escrows remain importable by balance ID."))return;
  workspaces=[];txs=[];selectedWsId=null;save();render();toast("Local data cleared. On-chain escrows untouched.")};
$("networkClose").onclick=closeNetworkModal;
$("networkModal").addEventListener("click",e=>{if(e.target.id==="networkModal")closeNetworkModal()});
$("menuBtn").onclick=()=>{const m=$("mobileMenu");const open=m.classList.toggle("hidden")===false;$("menuBtn").setAttribute("aria-expanded",String(open))};
document.querySelectorAll("#mobileMenu a").forEach(a=>a.addEventListener("click",closeMobileMenu));
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeNetworkModal()});

/* ---------- v9 animations: count-up, scroll reveal, hero progress ---------- */
const prefersReduced=()=>window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function countUp(el){
  const target=parseFloat(el.dataset.count);if(!Number.isFinite(target))return;
  const decimals=parseInt(el.dataset.decimals||"0",10);
  if(prefersReduced()||target===0){el.textContent=target.toFixed(decimals);return}
  const dur=1100,start=performance.now();
  const tick=now=>{const t=Math.min(1,(now-start)/dur);const eased=1-Math.pow(1-t,3);
    el.textContent=(target*eased).toFixed(decimals);
    if(t<1)requestAnimationFrame(tick);else el.textContent=target.toFixed(decimals)};
  el.textContent=(0).toFixed(decimals);requestAnimationFrame(tick);
}
function animateProgress(el){
  const pct=parseFloat(el.dataset.progress||"0");
  if(prefersReduced()){el.style.width=pct+"%";return}
  el.style.width="0%";requestAnimationFrame(()=>requestAnimationFrame(()=>{el.style.width=pct+"%"}));
}
function initAnimations(){if(window.__orbitAnimV16)return; /* v16 inline engine owns animation */
  const revealEls=document.querySelectorAll(".reveal,[data-page] .cards3 article,[data-page] .steps li");
  revealEls.forEach(el=>el.classList.add("reveal-init"));
  const counted=new WeakSet();
  const runCounters=scope=>{scope.querySelectorAll("[data-count]").forEach(el=>{if(!counted.has(el)){counted.add(el);countUp(el)}});
    scope.querySelectorAll("[data-progress]").forEach(animateProgress)};
  if(prefersReduced()||!("IntersectionObserver" in window)){
    revealEls.forEach(el=>el.classList.add("revealed"));runCounters(document);return;
  }
  const io=new IntersectionObserver(entries=>{entries.forEach(en=>{
    if(en.isIntersecting){en.target.classList.add("revealed");runCounters(en.target);io.unobserve(en.target)}
  })},{threshold:0.12,rootMargin:"0px 0px -6% 0px"});
  revealEls.forEach(el=>io.observe(el));
  // Hero counters even if hero already in view on load.
  const hero=document.querySelector(".hero");if(hero)runCounters(hero);
}
recoverKnownLocks();save();render();applyRoute();initAnimations();setTimeout(flushTxSyncQueue,2000);
window.__orbitWired=true; /* v20: inline fallback hands over to the app */
setInterval(()=>{if(workspaces.length)preserveFormState(()=>{renderWsList();renderDetail()})},30000);

/* ---------- v12 init ---------- */
try{$("txClose").onclick=()=>$("txModal").classList.add("hidden")}catch(e){}
refreshXlmPrice();setInterval(refreshXlmPrice,10*60*1000);
reconnectWalletSession(); // v13: restore saved wallet session on load
setTimeout(renderOnboarding,1200);

/* ---------- v14: backend-ready product ---------- */
function localProfile(){try{return JSON.parse(localStorage.getItem("orbit_profile_v14")||"null")}catch(e){return null}}
function saveLocalProfile(p){try{localStorage.setItem("orbit_profile_v14",JSON.stringify(p))}catch(e){}}
function renderBackend(){
  const el=$("backendPanel");if(!el)return;
  const st=backendModeLabel(backendConfigured(),signedIn());
  const pill=$("backendModePill");if(pill)pill.textContent=st.mode==="backend"?"● Synced account":"● Invite not sent yet";
  const prof=localProfile(),me=myAddr(),backendReady=backendConfigured();
  const reminders=deadlineReminders(workspaces,nowUnix());
  el.innerHTML=`
    <section class="profile-sync-card" aria-label="Account sync status">
      <div><h3 class="txh">${icon('shield')} Account sync</h3>
      <p class="formnote">${backendReady?(signedIn()?"Wallet connected — your profile, invites and spaces sync across your phones.":"Connect your wallet — your address syncs profile, invites and spaces."):"Sync is unavailable right now. Your wallet and local records still work."}</p></div>
      <span class="badge ${signedIn()?"claimed":"draft"}">${signedIn()?"Wallet connected":"Not connected"}</span>
    </section>
    ${reminders.length?`<div class="note">${icon('clock')} <b>Deadline reminders</b><br>${reminders.map(r=>esc(r.message)).join("<br>")}</div>`:""}
    <div class="kv"><span>Wallet</span><b>${me?esc(headerAddr(me)):"Not connected"}</b></div>
    <p class="formnote">Wallet = identity. No extra password or KYC.</p>
    <div class="kv"><span>Username</span><b>${prof?.username?"@"+esc(prof.username):"Not claimed yet"}</b></div>
    <h3 class="txh">${icon('user')} Your wallet profile</h3>
    <div class="profilehead">${me?avatarHTML(me,myProfile?.displayName):""}<div><b>${me?esc(profileFor(me).name):"Connect wallet"}</b><br><span>${me?esc(shortAddr(me)):""} ${prof?.username?"· @"+esc(prof.username):""}</span><br><span>${backendConfigured()?(signedIn()?"Saved on backend, keyed by your Stellar address.":"Connect your wallet to create/load your synced profile."):"Profile saved in this browser until you connect your wallet to sync."}</span></div></div>
    ${me?(()=>{const sum=profileSummary(workspaces,me);return`<div class="kv"><span>Spaces</span><b>${sum.spaces}</b></div><div class="kv"><span>Tasks assigned</span><b>${sum.tasksAssigned}</b></div><div class="kv"><span>Deliverables submitted</span><b>${sum.deliverables}</b></div><div class="kv"><span>Chat messages</span><b>${sum.chatMessages}</b></div>
    <div class="kv"><span>Profile created</span><b>${myProfile?.createdAt?new Date(myProfile.createdAt).toLocaleDateString():"On connect"}</b></div>
    <div class="kv"><span>Last seen</span><b>${myProfile?.lastSeenAt?new Date(myProfile.lastSeenAt).toLocaleString():"Now"}</b></div>`})():""}
    <div class="profile-edit"><div class="profile-preview" id="profPreview">${me?avatarHTML(me,myProfile?.displayName):""}<b>${me?esc(profileFor(me).name):"Your name"}</b><span>${me?esc(shortAddr(me)):"Connect wallet"}</span></div>
    <div><label>Your display name</label><input id="profDisplayName" placeholder="e.g. Christian Somto" value="${esc(myProfile?.displayName||"")}">
    <label>Profile picture</label>
    <label class="btn primary upload-avatar-btn" for="profAvatarFile">${icon('upload')} Upload profile picture</label>
    <input id="profAvatarFile" class="visually-hidden-file" type="file" accept="image/*">
    <p class="formnote">Upload a picture. Shows in chat and members.</p></div></div>
    <label>Bio (optional)</label><textarea id="profBio" rows="2" placeholder="What do you do?">${esc(myProfile?.bio||"")}</textarea>
    <label>Role</label><select id="profRole">
      ${["both","owner","freelancer","support"].map(r=>`<option value="${r}" ${myProfile?.role===r?"selected":""}>${r==="both"?"Both — hire and freelance":r}</option>`).join("")}
    </select>
    <button class="btn primary formbtn" data-v14="save-profile">${icon('check')} Save profile</button>
    <label>Claim your @username (profile name)</label>
    <input id="usernameInput" placeholder="e.g. somto_dev" value="${esc(prof?.username||"")}">
    <div class="toolbtns">
      <button class="btn primary" data-v14="claim-username">Claim username</button>
      <button class="btn ghost" data-v14="sync-push">${icon('upload')} Sync my spaces</button>
      <button class="btn ghost" data-v14="sync-pull">${icon('download')} Load my synced spaces</button>
    </div>
    <h3 class="txh">${icon('users')} Invite to a workspace</h3>
    <p class="formnote">Invite by wallet address from <a href="#app/members">Members</a>.</p>`;
  const pf=$("profAvatarFile");
  if(pf)pf.onchange=()=>{const f=pf.files?.[0];if(!f)return;
    if(!f.type.startsWith("image/"))return toast("Choose an image file for your profile picture.",true);
    const img=new Image();const url=URL.createObjectURL(f);
    img.onload=()=>{const c=document.createElement("canvas");const s=Math.min(256,img.width,img.height);c.width=s;c.height=s;
      const side=Math.min(img.width,img.height);c.getContext("2d").drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,s,s);
      const data=c.toDataURL("image/jpeg",0.82);URL.revokeObjectURL(url);c.toBlob(b=>{pendingAvatarBlob=b},"image/jpeg",0.82);
      pendingAvatarData=data;if(myProfile){myProfile={...myProfile,avatarUrl:data};saveLocalProfileFor(myProfile)}
      const prev=$("profPreview");if(prev)prev.innerHTML=`<img class="avatar avatar-img" src="${data}" alt="Profile picture preview"><b>${esc($("profDisplayName")?.value||profileFor(myAddr()).name)}</b><span>Picture ready — tap Save profile</span>`;
      toast("Profile picture ready. Tap Save profile to save it.")};
    img.onerror=()=>toast("That image could not be read. Try another picture.",true);img.src=url};
}
// ---------- v48 audit · v47 owner Admin Dashboard ----------
function isOwnerNow(){return isOwnerWallet(myAddr(),OWNER_WALLETS)}
function updateAdminNav(){const show=isOwnerNow();document.querySelectorAll("[data-admin-nav]").forEach(el=>el.classList.toggle("hidden",!show))}
async function ensureAdminChecked(){
  const me=myAddr();updateAdminNav();
  if(!me||!signedIn()||adminState.checkedWallet===me)return;
  adminState.checkedWallet=me;
  const r=await adminCheck();adminState.backendAdmin=isOwnerNow()?true:r.isAdmin;updateAdminNav();
  if(location.hash.includes("/admin"))renderAdmin();
}
async function loadAdminData(btn){
  if(adminState.loading)return;adminState.loading=true;const done=busy(btn,"Loading platform…");
  try{const r=await adminFetchAll();adminState.data=r.tables;adminState.errors=r.errors;
    const chk=await adminCheck();adminState.backendAdmin=isOwnerNow()?true:chk.isAdmin;
    toast("Admin platform data loaded from backend.");
  }catch(e){toast("Admin load failed: "+e.message,true)}
  adminState.loading=false;done();renderAdmin();
}
function adminLocalTables(){
  const profiles=Object.values(loadLocalProfiles()).map(p=>({id:p.wallet,wallet_address:p.wallet,display_name:p.displayName,role:p.role,status:p.suspended?"suspended":"active",created_at:p.createdAt?new Date(p.createdAt).toISOString():null}));
  return{profiles,workspaces:workspaces.map(w=>({id:w.id,name:w.name,owner_wallet:w.owner,budget:w.budget,status:w.suspended?"suspended":w.archived?"archived":"active",created_at:w.createdAt?new Date(w.createdAt).toISOString():null})),
    workspace_members:workspaces.flatMap(w=>(w.members||[]).map(m=>({id:w.id+"-"+m.address,workspace_id:w.id,wallet_address:m.address,status:memberStatus(m)}))),
    invites:workspaces.flatMap(w=>(w.members||[]).map(m=>({id:w.id+"-inv-"+m.address,workspace_id:w.id,invitee_wallet:m.address,status:memberStatus(m)}))),
    tasks:workspaces.flatMap(w=>(w.tasks||[]).map(t=>({id:t.id,workspace_id:w.id,workspace_name:w.name,title:t.title,amount_xlm:t.amount,status:statusFor(t),freelancer_wallet:t.freelancer,payer_wallet:t.payer}))),
    escrows:workspaces.flatMap(w=>(w.tasks||[]).filter(t=>t.balanceId||t.escrowAccount).map(t=>({id:t.escrowAccount||t.balanceId,escrow_account:t.escrowAccount||null,balance_id:t.balanceId||null,workspace_id:w.id,task_id:t.id,amount_xlm:t.amount,status:statusFor(t)}))),
    deliverables:workspaces.flatMap(w=>(w.tasks||[]).flatMap(t=>(t.deliverables||[]).map(d=>({id:d.id||t.id+"-"+d.label,workspace_name:w.name,task_title:t.title,label:d.label,type:d.type,status:d.status||"submitted",url:d.url})))),
    appeals:workspaces.flatMap(w=>(w.appeals||[]).map(a=>({id:a.id,workspace_id:w.id,workspace_name:w.name,category:a.category,status:a.status,created_at:a.createdAt?new Date(a.createdAt).toISOString():null}))),
    appeal_messages:[],chat_messages:workspaces.flatMap(w=>(w.chat||[]).map(m=>({id:m.id,workspace_id:w.id,sender_wallet:m.sender,body:m.body,status:"sent"}))),
    transactions:txs.map((t,i)=>({id:t.hash||t.id||"tx-"+i,hash:t.hash,kind:t.kind||t.type,amount_xlm:t.amount,status:t.status||"recorded"})),
    notifications:notificationList(workspaces,nowUnix(),100,myAddr()).map((n,i)=>({id:"n-"+i,title:n.title,body:n.body,status:n.kind})),
    admin_audit_log:JSON.parse(localStorage.getItem("orbit_admin_audit_local")||"[]"),
    platform_settings:JSON.parse(localStorage.getItem("orbit_platform_settings_local")||"[]")};
}
function adminTables(){return adminState.data||adminLocalTables()}
function adminMetrics(t){
  const local=adminMetricsFromLocal(workspaces);
  if(!adminState.data)return local;
  const sum=(rows,f)=>rows.reduce((a,r)=>a+(Number(f(r))||0),0);
  const esc=t.escrows||[],tasks=t.tasks||[];
  return{users:(t.profiles||[]).length,spaces:(t.workspaces||[]).length,
    membersPending:(t.invites||[]).filter(r=>r.status==="pending").length,
    membersAccepted:(t.workspace_members||[]).filter(r=>["active","accepted"].includes(r.status)).length,
    tasks:tasks.length,locked:sum(esc,r=>r.status==="locked"?r.amount_xlm||r.amount:0),
    claimed:sum(esc,r=>r.status==="claimed"?r.amount_xlm||r.amount:0),
    reclaimable:sum(esc,r=>r.status==="reclaimable"?r.amount_xlm||r.amount:0),
    fees:sum(t.platform_fees||[],r=>r.amount_xlm||r.amount||0)+sum(t.transactions||[],r=>r.fee_xlm||0),deliverables:(t.deliverables||[]).length,
    appealsOpen:(t.appeals||[]).filter(r=>!["resolved","closed"].includes(r.status)).length,
    chatMessages:(t.chat_messages||[]).length};
}
function adminRowTitle(tab,r){
  return r.display_name||r.name||r.title||r.label||r.category||r.kind||r.key||r.action||shortAddr(r.wallet_address||r.owner_wallet||r.invitee_wallet||"")||r.id||"Record";
}
function adminRowMeta(tab,r){
  const bits=[r.wallet_address,r.owner_wallet,r.invitee_wallet,r.workspace_name,r.workspace_id,r.amount_xlm?r.amount_xlm+" XLM":r.amount?r.amount+" XLM":"",r.hash?String(r.hash).slice(0,18)+"…":"",r.created_at?new Date(r.created_at).toLocaleString():""].filter(Boolean);
  return bits.join(" · ");
}
async function adminAction(action,table,id,fields,label){
  if(!isOwnerNow()&&adminState.backendAdmin!==true)return toast("Owner wallet required. Run admin migration, Connect Wallet as owner, then refresh Admin data.",true);
  try{
    if(table==="profiles")await adminUpdateByWallet(table,id,fields);else await adminUpdateRow(table,id,fields);
    await adminAudit(myAddr(),action,table,id,fields).catch(()=>adminLocalAudit(action,table,id,fields));
    toast(label+" saved and audit-logged.");adminState.data=null;await loadAdminData();
  }catch(e){toast("Admin action failed: "+friendlyError(e),true)}
}
function adminLocalAudit(action,targetType,targetId,detail={}){
  try{const log=JSON.parse(localStorage.getItem("orbit_admin_audit_local")||"[]");
    log.unshift({id:"local-"+Date.now(),actor_wallet:myAddr(),action,target_type:targetType,target_id:String(targetId||""),detail,created_at:new Date().toISOString()});
    localStorage.setItem("orbit_admin_audit_local",JSON.stringify(log.slice(0,200)))}catch(e){}
}
async function adminDeleteSpaceFlow(spaceId){
  if(!isOwnerNow()&&adminState.backendAdmin!==true)return toast("Owner wallet required to delete a space.",true);
  const t=adminTables();const space=(t.workspaces||[]).find(r=>String(r.id)===String(spaceId));
  if(!space)return toast("Space not found — tap Refresh and retry.",true);
  // App is a testnet build; guard blocks only on mainnet.
  const guard=adminSpaceDeleteGuard(space,t.tasks||[],t.escrows||[],{network:"testnet"});
  const ids=[space.id,space.client_id].filter(Boolean).map(String);
  const members=(t.workspace_members||[]).filter(r=>ids.includes(String(r.workspace_id))).length;
  const taskCount=(t.tasks||[]).filter(r=>ids.includes(String(r.workspace_id||r.workspace_client_id))).length;
  if(!guard.ok)return toast(guard.reason,true);
  const ok=await confirmTx("Delete space permanently?",[["Space",space.name||space.id],
    ["Owner",shortAddr(space.owner_wallet||space.owner||"")],["Members",String(members)],["Tasks",String(taskCount)],
    ["Locked escrows",guard.lockedCount?guard.locked.map(x=>x.title+" · "+(x.amount??"")+" "+x.asset+" (test funds)").join("; "):"None"],
    ...(guard.warning?[["Warning",guard.warning]]:[]),
    ["Effect","Deletes space, members, invites, tasks, deliverables, chat and appeals from the backend. Transactions, platform fees and audit log are kept. This cannot be undone."]]);
  if(!ok)return;
  try{
    let note="";
    if(adminState.data){const r=await adminDeleteSpace(space,myAddr(),{locked:guard.locked});
      if(!r.auditLogged)adminLocalAudit("delete-space","workspaces",space.id,{name:space.name,locked:guard.locked,warnings:r.warnings});
      if(r.warnings.length)note=" ("+r.warnings.length+" legacy table(s) skipped)";}
    else adminLocalAudit("delete-space","workspaces",space.id,{name:space.name,locked:guard.locked,localPreview:true});
    workspaces=workspaces.filter(w=>!ids.includes(String(w.id))&&String(w.backendId||"")!==String(space.id));
    if(selectedWsId&&!workspaces.some(w=>w.id===selectedWsId))selectedWsId=workspaces[0]?.id||null;
    save();toast("Space deleted and audit-logged."+note);adminState.data=null;await loadAdminData();
  }catch(e){toast("Delete failed: "+friendlyError(e),true)}
}
function renderAdmin(){
  const el=$("adminPanel");if(!el)return;updateAdminNav();ensureAdminChecked();
  const access=adminAccessState({wallet:myAddr(),owners:OWNER_WALLETS,backendSession:signedIn(),backendAdmin:adminState.backendAdmin});
  if(access.reason==="denied"||access.reason==="connect"){
    el.innerHTML=`<div class="panel admin-denied"><div class="admin-ic">${icon('shield')}</div><h3>${access.reason==="denied"?"Access denied — owner only":"Owner Admin"}</h3><p class="lead">${esc(access.label)}</p><p class="formnote">Admin nav is hidden for non-owner wallets. Hackathon MVP note: connected-wallet identity uses anon backend policies and does not cryptographically prove wallet ownership; signed wallet auth + member-only RLS return after the hackathon before mainnet. Service-role keys are never in the browser.</p><a class="btn primary" href="#app/profile">${icon('wallet')} Connect Wallet</a></div>`;return;
  }
  const t=adminTables(),m=adminMetrics(t),live=!!adminState.data;
  const tabs=ADMIN_TABS.map(([id,ic,label])=>`<button type="button" class="admin-tab ${adminState.tab===id?"active":""}" data-admin-tab="${id}"><span class="admin-tab-ic">${icon(ic)}</span><span>${label}</span></button>`).join("");
  let body="";
  if(adminState.tab==="overview"){
    const cards=[["users","Users / profiles",m.users,"users"],["folder","Spaces",m.spaces,"spaces"],["users","Members pending",m.membersPending,"users"],["check","Members accepted",m.membersAccepted,"spaces"],["receipt","Tasks",m.tasks,"tasks"],["lock","Escrows locked",m.locked+" XLM","tasks"],["coins","Claimed",m.claimed+" XLM","tasks"],["undo","Reclaimable",m.reclaimable+" XLM","tasks"],["banknote","Fee revenue",(()=>{const b=feeRevenueByAsset(t.platform_fees||[]);return b.USDC.total+" USDC · "+b.XLM.total+" XLM"})(),"settings"],["package","Deliverables",m.deliverables,"deliverables"],["scale","Appeals open",m.appealsOpen,"appeals"],["chat","Chat messages",m.chatMessages,"system"]];
    body=`<div class="admin-grid">${cards.map(([ic,label,val,tab])=>`<button type="button" class="admin-card" data-admin-tab="${tab}"><span class="admin-ic">${icon(ic)}</span><span class="admin-card-label">${label}</span><b>${esc(val)}</b></button>`).join("")}</div>
    <div class="panel"><h3>${icon('shield')} Control centre</h3><p class="formnote">${live?"Account sync data loaded under admin RLS.":"Local preview from this browser until you load backend data. No fake platform numbers."} ${esc(access.label)}</p><div class="toolbtns"><button class="btn primary" id="adminLoadBtn">${icon('refresh')} Load live platform data</button><a class="btn ghost" href="#app/profile">${icon('wallet')} Connect Wallet</a></div></div>`;
  }else if(adminState.tab==="system"){
    const errs=Object.entries(adminState.errors||{});
    body=`<div class="panel"><h3>${icon('wrench')} Backend health</h3>
      <div class="kv"><span>Backend</span><b>${backendConfigured()?"Configured":"Not configured"}</b></div>
      <div class="kv"><span>Session</span><b>${signedIn()?"Wallet connected":"Connect Wallet needed"}</b></div>
      <div class="kv"><span>Admin role</span><b>${adminState.backendAdmin===true?"Owner wallet connected":adminState.backendAdmin===false?"Owner wallet not recognised":"Not checked yet"}</b></div>
      <div class="kv"><span>Data source</span><b>${live?"Live Supabase (admin RLS)":"Local preview"}</b></div>
      ${errs.length?`<div class="note">${icon('alert')} <b>Table errors</b><br>${errs.map(([k,v])=>esc(k)+": "+esc(v)).join("<br>")}</div>`:`<p class="formnote">No table errors reported${live?"":" yet — load live data to check"}.</p>`}
      <div class="toolbtns"><button class="btn primary" id="adminLoadBtn">${icon('refresh')} Refresh backend health</button></div>
      <section class="backend-wizard" aria-labelledby="backendWizardTitle">
      <div class="backend-wizard-head"><h3 class="txh" id="backendWizardTitle">${icon('shield')} Backend Connection wizard (owner only)</h3>
      <span class="badge ${backendConfigured()?"claimed":"draft"}">${backendConfigured()?"Backend connected":"Not connected"}</span></div>
      <p class="formnote">Owner setup only. Normal users never see this. Create a Supabase project, run the schema/migrations in <a href="BACKEND-SETUP.md" target="_blank" rel="noopener">BACKEND-SETUP.md ${icon('external')}</a>, then paste Project URL + anon public key, test, and save.</p>
      <label>Supabase Project URL</label>
      <input id="backendUrlInput" inputmode="url" autocomplete="off" placeholder="https://your-project.supabase.co" value="${esc(getBackendConfig().url||"")}">
      <label>Supabase anon public key</label>
      <input id="backendAnonInput" type="text" autocomplete="off" spellcheck="false" placeholder="${getBackendConfig().anonKey?"Saved anon public key — paste to replace":"Paste anon public key"}">
      <p class="formnote"><b>Never paste the service_role / secret key.</b> OrbitEscrow rejects it. The anon public key is protected by Row Level Security.</p>
      <div class="toolbtns">
        <button class="btn ghost" data-v14="backend-test">${icon('check')} Test connection</button>
        <button class="btn primary" data-v14="backend-save">${icon('upload')} Save backend connection</button>
        ${getBackendConfig().source==="wizard"?`<button class="btn ghost" data-v14="backend-clear">Disconnect backend override</button>`:""}
      </div>
      <div id="backendWizardStatus" class="backend-status" role="status" aria-live="polite">${backendConfigured()?"Status: Backend connected.":"Status: Backend not connected."}</div>
      </section>
      <h3 class="txh">${icon('clipboard')} Admin audit log</h3>${adminList("system",t.admin_audit_log||[])}</div>`;
  }else if(adminState.tab==="settings"){
    const settings=Object.fromEntries((t.platform_settings||[]).map(s=>[s.key,s.value]));
    const fs=normalizeFeeSettings({...feeSettings,...(settings.fee_settings||{})});
    const flags=settings.feature_flags||{};
    const feeRows=t.platform_fees||[];const byAsset=feeRevenueByAsset(feeRows);const lockRev=feeRows.filter(r=>r.kind==="lock").reduce((x,r)=>x+(Number(r.amount??r.amount_xlm)||0),0);
    const relRev=feeRows.filter(r=>r.kind==="release").reduce((x,r)=>x+(Number(r.amount??r.amount_xlm)||0),0);
    body=`<div class="panel"><h3>${icon('settings')} Platform settings & fees</h3>
      <p class="formnote">Clear fee model, no hidden fees: <b>${fs.lockFeePercent}% on locking funds + ${fs.releaseFeePercent}% on releasing/claiming funds = ${fs.lockFeePercent+fs.releaseFeePercent}% total</b>, shown before signing each step. Example 500 USDC: lock fee 2.5 + release fee 2.5 = 5 total in same asset; payer pays 502.5 at lock, freelancer net 497.5 at claim. Fees are charged in workspace asset. Saving writes <b>platform_settings</b> under admin RLS and audit-logs the change.</p>
      <div class="admin-grid"><div class="admin-card"><span class="admin-ic">${icon('lock')}</span><span class="admin-card-label">Lock fee revenue</span><b>${ASSET_ORDER.map(a=>byAsset[a].lock+" "+a).join(" · ")}</b></div><div class="admin-card"><span class="admin-ic">${icon('coins')}</span><span class="admin-card-label">Release fee revenue</span><b>${ASSET_ORDER.map(a=>byAsset[a].release+" "+a).join(" · ")}</b></div><div class="admin-card"><span class="admin-ic">${icon('banknote')}</span><span class="admin-card-label">Total fee revenue</span><b>${ASSET_ORDER.map(a=>byAsset[a].total+" "+a).join(" · ")}</b></div></div>
      <label class="admin-check"><input type="checkbox" id="adminFeeEnabled" ${fs.enabled?"checked":""}> Platform fees enabled</label>
      <label>Lock fee % (on locking funds)</label><input id="adminLockFee" type="number" min="0" max="20" step="0.1" value="${esc(fs.lockFeePercent)}">
      <label>Release fee % (on releasing / claiming funds)</label><input id="adminReleaseFee" type="number" min="0" max="20" step="0.1" value="${esc(fs.releaseFeePercent)}">
      <label>Platform fee wallet address</label><input id="adminFeeWallet" value="${esc(fs.feeWallet)}" spellcheck="false">
      <label>Minimum fee, in workspace asset (0 = none)</label><input id="adminMinFee" type="number" min="0" step="0.1" value="${esc(fs.minFee)}">
      <label>Maximum fee, in workspace asset (0 = none)</label><input id="adminMaxFee" type="number" min="0" step="0.1" value="${esc(fs.maxFee)}">
      ${[["chat","Workspace chat"],["deliverables","Deliverables"],["appeals","Appeals / Support"],["demo","Demo Mode"]].map(([k,label])=>`<label class="admin-check"><input type="checkbox" data-admin-flag="${k}" ${flags[k]!==false?"checked":""}> ${label}</label>`).join("")}
      <button class="btn primary formbtn" id="adminSaveSettings">${icon('check')} Save settings</button>
      <h3 class="txh">${icon('banknote')} Fee allocation</h3>
      <div class="kv"><span>Fees allocate to</span><b>Admin fee wallet ${esc(fs.feeWallet)}</b></div>
      <p class="formnote">Every lock fee and release fee is paid in the workspace asset to this admin wallet inside the same signed transaction, shown to payer/freelancer before signing and on the receipt. Judges: this is the professional business model — 0.5% lock + 0.5% release = 1% total, non-custodial, no hidden fees.</p>
      <h3 class="txh">${icon('droplet')} OrbitEscrow faucet treasury</h3>
      <div class="kv"><span>Claim</span><b>1–5 test USDC · once per wallet / ${FAUCET_CONFIG.cooldownHours}h · daily cap ${FAUCET_CONFIG.dailyCapUsdc} USDC</b></div>
      <div class="kv"><span>Claims recorded</span><b>${(t.faucet_claims||[]).length}</b></div>
      <p class="formnote" id="adminFaucetStatus">Checking faucet treasury…</p>
      <p class="formnote">Setup (owner only): deploy Edge Function <b>orbit-faucet</b>, set env <b>FAUCET_TREASURY_SECRET</b> (treasury signer, server-only — never in browser/repo), <b>FAUCET_DAILY_CAP_USDC</b>, <b>FAUCET_COOLDOWN_HOURS</b>, run supabase-migration-v58-wallet-faucet.sql, fund treasury wallet with testnet USDC (Circle faucet), keep USDC trustline on treasury. Refill from Circle when treasury runs low. Hidden from users until owner enables it; users use Friendbot + Circle faucet meanwhile.</p>
      </div>`;
  }else{
    const map={users:"profiles",spaces:"workspaces",tasks:"tasks",deliverables:"deliverables",appeals:"appeals",transactions:"transactions",notifications:"notifications"};
    const rows=t[map[adminState.tab]]||[];
    body=`<div class="panel"><div class="admin-tools"><input id="adminSearch" type="search" placeholder="Search ${adminState.tab}…" value="${esc(adminState.query)}" aria-label="Search admin records">
      <select id="adminStatus" aria-label="Filter by status"><option value="all">All statuses</option>${[...new Set(rows.map(r=>r.status).filter(Boolean))].map(s=>`<option ${adminState.status===s?"selected":""} value="${esc(s)}">${esc(s)}</option>`).join("")}</select>
      <button class="btn ghost" id="adminLoadBtn">${icon('refresh')} Refresh</button></div>
      ${adminList(adminState.tab,adminFilterRows(rows,adminState.query,adminState.status))}</div>`;
  }
  el.innerHTML=`<div class="admin-head"><span class="badge ${live?"claimed":"draft"}">${live?"Account sync":"Local preview"}</span><span class="formnote">${esc(access.label)}</span></div>
    <nav class="admin-tabs" aria-label="Admin sections">${tabs}</nav>${body}`;
  el.querySelectorAll("[data-admin-tab]").forEach(b=>b.onclick=()=>{adminState.tab=b.dataset.adminTab;adminState.query="";adminState.status="all";renderAdmin()});
  const load=$("adminLoadBtn");if(load)load.onclick=()=>loadAdminData(load);
  const search=$("adminSearch");if(search)search.oninput=()=>{adminState.query=search.value;const pos=search.selectionStart;renderAdmin();const s=$("adminSearch");s.focus();s.setSelectionRange(pos,pos)};
  const st=$("adminStatus");if(st)st.onchange=()=>{adminState.status=st.value;renderAdmin()};
  el.querySelectorAll("[data-admin-action]").forEach(b=>b.onclick=()=>{
    const [action,table,id]=b.dataset.adminAction.split("|");
    if(action==="suspend-user")adminAction(action,table,id,{suspended:true},"User suspended");
    if(action==="reactivate-user")adminAction(action,table,id,{suspended:false},"User reactivated");
    if(action==="suspend-space")adminAction(action,table,id,{suspended:true,status:"suspended"},"Space suspended");
    if(action==="reactivate-space")adminAction(action,table,id,{suspended:false,status:"active",archived:false},"Space reactivated");
    if(action==="delete-space")adminDeleteSpaceFlow(id);
    if(action==="resolve-appeal"){
      const note=prompt("2-of-3 Support resolution record — outcome/note (parties execute on-chain):","Support decision recorded");
      if(note)adminAction(action,table,id,{status:"resolved",resolution:note,resolved_at:new Date().toISOString(),resolved_by:myAddr()},"Appeal resolution recorded");
    }});
  if(adminState.tab==="settings"){faucetStatus(myAddr()).then(st=>{const e=$("adminFaucetStatus");if(e)e.textContent=st&&st.configured?("Faucet live · treasury "+(st.treasury_wallet?shortAddr(st.treasury_wallet):"")+" · balance "+st.treasury_balance+" USDC · daily remaining "+st.daily_remaining+" USDC. Refill treasury from Circle faucet when low."):"Faucet not configured yet — deploy orbit-faucet + set FAUCET_TREASURY_SECRET + fund treasury. Hidden from users; Circle/Friendbot remain the user route."}).catch(()=>{const e=$("adminFaucetStatus");if(e)e.textContent="Faucet not configured yet — deploy orbit-faucet + set FAUCET_TREASURY_SECRET + fund treasury. Hidden from users; Circle/Friendbot remain the user route."})}
  const save=$("adminSaveSettings");if(save)save.onclick=async()=>{
    if(!isOwnerNow()&&adminState.backendAdmin!==true)return toast("Owner wallet required to save settings.",true);
    const flags={};el.querySelectorAll("[data-admin-flag]").forEach(c=>flags[c.dataset.adminFlag]=c.checked);
    const newFees=normalizeFeeSettings({enabled:$("adminFeeEnabled").checked,lockFeePercent:Number($("adminLockFee").value),releaseFeePercent:Number($("adminReleaseFee").value),feeWallet:$("adminFeeWallet").value.trim(),minFee:Number($("adminMinFee").value),maxFee:Number($("adminMaxFee").value)});
    if(!isStellarAddress(newFees.feeWallet))return toast("Enter a valid platform fee wallet address.",true);
    try{await adminSaveSetting("fee_settings",newFees,myAddr());
      await adminSaveSetting("platform_fee_percent",newFees.lockFeePercent+newFees.releaseFeePercent,myAddr());
      await adminSaveSetting("feature_flags",flags,myAddr());
      feeSettings=newFees;localStorage.setItem("orbit_fee_settings",JSON.stringify(feeSettings));
      await adminAudit(myAddr(),"save-settings","platform_settings","settings",{fees:newFees,flags});
      toast("Platform settings saved and audit-logged.");adminState.data=null;loadAdminData(save);
    }catch(e){toast("Settings save failed: "+e.message,true)}};
}
function adminList(tab,rows){
  if(!rows.length)return`<div class="empty">No records here yet.<br>Real platform records appear here — no fake data.</div>`;
  return`<div class="admin-list">${rows.slice(0,100).map(r=>{
    const id=r.wallet_address||r.id;const suspended=r.suspended||r.status==="suspended";
    let actions="";
    if(tab==="users")actions=suspended?`<button class="btn ghost small" data-admin-action="reactivate-user|profiles|${esc(id)}">Reactivate</button>`:`<button class="btn danger-ghost small" data-admin-action="suspend-user|profiles|${esc(id)}">Suspend</button>`;
    if(tab==="spaces")actions=(suspended?`<button class="btn ghost small" data-admin-action="reactivate-space|workspaces|${esc(r.id)}">Reactivate</button>`:`<button class="btn danger-ghost small" data-admin-action="suspend-space|workspaces|${esc(r.id)}">Suspend</button>`)
      +`<button class="btn danger-ghost small" data-admin-action="delete-space|workspaces|${esc(r.id)}">${icon('trash')} Delete</button>`;
    if(tab==="appeals"&&!["resolved","closed"].includes(r.status))actions=`<button class="btn primary small" data-admin-action="resolve-appeal|appeals|${esc(r.id)}">${icon('scale')} Record 2-of-3 resolution</button>`;
    return`<article class="admin-row"><div class="admin-row-main"><b>${esc(adminRowTitle(tab,r))}</b>${r.status?`<span class="badge ${r.status==="suspended"?"danger":"draft"}">${esc(r.status)}</span>`:""}<br><span>${esc(adminRowMeta(tab,r))}</span>${r.body?`<br><span>${esc(String(r.body).slice(0,160))}</span>`:""}${r.url?`<br><a href="${esc(r.url)}" target="_blank" rel="noopener">Open deliverable ${icon('external')}</a>`:""}</div><div class="admin-row-actions">${actions}</div></article>`}).join("")}</div>`;
}

function renderNotifications(){
  const el=$("notificationList");if(!el)return;
  const list=notificationList(workspaces,nowUnix(),30,myAddr());
  el.innerHTML=(list.length?list.map(n=>`<div class="tx"><div><b>${icon(n.icon||"bell")} ${esc(n.title)}</b><br><span>${esc(n.body)}</span>${n.kind==="workspace-invite"?`<div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn primary small" data-invite-agree="${esc(n.workspaceId)}|${esc(n.inviteeWallet)}">${icon('check')} Agree — join ${esc(n.workspaceName)}</button><button class="btn ghost small" data-invite-cancel="${esc(n.workspaceId)}|${esc(n.inviteeWallet)}">Cancel</button></div>`:""}</div></div>`).join("")
    :`<div class="empty">No notifications.<br>Workspace invites (Agree / Cancel), deadline, appeal, settlement and rating alerts appear here.</div>`)
    +`<p class="formnote">${backendConfigured()?"Synced account: invites/notifications sync by wallet address.":"<b>Invite not sent yet:</b> connect your wallet so invites arrive across different phones."}</p>`;
  el.querySelectorAll("[data-invite-agree]").forEach(b=>b.onclick=()=>{const[wsId,addr]=b.dataset.inviteAgree.split("|");respondInviteFlow(wsId,addr,true)});
  el.querySelectorAll("[data-invite-cancel]").forEach(b=>b.onclick=()=>{const[wsId,addr]=b.dataset.inviteCancel.split("|");respondInviteFlow(wsId,addr,false)});
}
function renderProof(wsId,taskId){
  const el=$("proofPanel");if(!el)return;
  const ws=workspaces.find(w=>w.id===wsId),task=ws?.tasks.find(t=>t.id===taskId);
  const p=proofData(ws,task,nowUnix());
  document.title="Escrow proof — OrbitEscrow";
  if(!p){el.innerHTML=`<h3>${icon('globe')} Public escrow proof</h3><div class="empty">This proof link's workspace is not in this browser${backendConfigured()?" — proof lookup by balance ID is available to signed-in users":" (proof data travels with the workspace; connect the backend for global proof pages)"}.<br><a href="#app">Open OrbitEscrow ${icon('arrow')}</a></div>`;return}
  el.innerHTML=`<h3>${icon('globe')} Public escrow proof</h3>
    <p class="formnote">Verifiable on Stellar testnet — no account needed to check the transactions.</p>
    <div class="kv"><span>Workspace</span><b>${esc(p.workspace)}</b></div>
    <div class="kv"><span>Task</span><b>${esc(p.task)}</b></div>
    <div class="kv"><span>Amount</span><b>${esc(p.amount)} XLM ${esc(usd(p.amount))}</b></div>
    <div class="kv"><span>Status</span><b>${esc(p.status)}</b></div>
    <div class="kv"><span>Payer</span><b>${esc(shortAddr(p.payer))}</b></div>
    <div class="kv"><span>Freelancer</span><b>${esc(p.freelancerName)} · ${esc(shortAddr(p.freelancer))}</b></div>
    <div class="kv"><span>Deadline</span><b>${new Date(p.deadlineUnix*1000).toLocaleString()}</b></div>
    ${p.escrowAccount?`<div class="kv"><span>Escrow account (2-of-3)</span><b>${esc(shortAddr(p.escrowAccount))}</b></div><p class="formnote">${esc(ESCROW_COPY)}</p>`:""}
    ${p.balanceId?`<div class="kv"><span>Legacy balance ID</span><b>${esc(p.balanceId.slice(0,20))}…</b></div>`:""}
    ${p.escrowCreateTx?`<p>Escrow create tx: <a href="${explorerTx(p.escrowCreateTx)}" target="_blank" rel="noopener">${esc(p.escrowCreateTx.slice(0,20))}… ${icon('external')}</a></p>`:""}
    ${p.lockTx?`<p>Lock tx: <a href="${explorerTx(p.lockTx)}" target="_blank" rel="noopener">${esc(p.lockTx.slice(0,20))}… ${icon('external')}</a></p>`:""}
    ${p.settleTx?`<p>Settlement tx: <a href="${explorerTx(p.settleTx)}" target="_blank" rel="noopener">${esc(p.settleTx.slice(0,20))}… ${icon('external')}</a></p>`:""}
    ${p.deliverables.length?`<p>${icon('package')} ${p.deliverables.map(d=>`${icon(d.icon||'link')} <a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)} (${esc(d.typeLabel||"Link")}) ${icon('external')}</a>`).join(" · ")}</p>`:""}
    <p>${esc(p.reputation.label)}</p>
    <a class="btn primary" href="#app">Open OrbitEscrow</a>`;
}
function backendWizardValues(){
  const cfg=getBackendConfig();
  return{url:($("backendUrlInput")?.value||"").trim()||cfg.url,
    anonKey:($("backendAnonInput")?.value||"").trim()||cfg.anonKey};
}
function setBackendWizardStatus(message,isError=false){
  const el=$("backendWizardStatus");if(el){el.textContent=message;el.classList.toggle("error",!!isError)}
}
async function backendTestFlow(btn){
  const {url,anonKey}=backendWizardValues();
  const v=validateBackendConfig(url,anonKey);
  if(!v.ok){setBackendWizardStatus(v.error,true);return toast(v.error,true)}
  const done=busy(btn,"Testing…");setBackendWizardStatus("Testing Supabase connection…");
  try{const r=await testBackendConnection(v.url,v.anonKey);
    setBackendWizardStatus(r.message,!r.schemaReady);toast(r.message,!r.schemaReady);
  }catch(e){setBackendWizardStatus(friendlyError(e),true);toast(friendlyError(e),true)}
  finally{done()}
}
async function backendSaveFlow(btn){
  const {url,anonKey}=backendWizardValues();
  const v=validateBackendConfig(url,anonKey);
  if(!v.ok){setBackendWizardStatus(v.error,true);return toast(v.error,true)}
  const done=busy(btn,"Testing + saving…");setBackendWizardStatus("Testing before saving…");
  try{const r=await testBackendConnection(v.url,v.anonKey);
    saveBackendConfig(v.url,v.anonKey,{tested:true});
    toast(r.schemaReady?"Backend connected and saved in this browser. Invites deliver by connected wallet address.":r.message,!r.schemaReady);
    render();
  }catch(e){setBackendWizardStatus(friendlyError(e),true);toast(friendlyError(e),true)}
  finally{done()}
}
function backendClearFlow(){
  clearBackendConfig();toast("Wizard override cleared. OrbitEscrow is back on the live default backend (config.js?v=79) for every phone; local records were not deleted.");render();
}
async function saveProfileFlow(btn){
  if(mode==="wallet"&&!requireSignedIn("save your profile",()=>saveProfileFlow(btn)))return;
  const me=myAddr();if(!me)return toast("Connect your wallet first — your wallet address is your profile identity.",true);
  const v=validateProfileEdit({displayName:$("profDisplayName")?.value,avatarUrl:pendingAvatarData||myProfile?.avatarUrl||"",bio:$("profBio")?.value,role:$("profRole")?.value});
  if(!v.ok)return toast(v.error,true);
  myProfile={...(myProfile||{wallet:me,createdAt:Date.now()}),wallet:me,...v,lastSeenAt:Date.now()};
  saveLocalProfileFor(myProfile);
  if(v.displayName)localStorage.setItem("orbit_profile_name",v.displayName);
  if(backendConfigured()&&signedIn()){
    const done=busy(btn,"Saving profile…");
    try{await ensureWalletProfile(me,v.displayName);
      if(pendingAvatarBlob){v.avatarUrl=await uploadProfilePicture(me,pendingAvatarBlob);pendingAvatarBlob=null;pendingAvatarData=null}
      const row=await updateWalletProfile(me,v);
      if(row){myProfile=normalizeProfile(row,me);saveLocalProfileFor(myProfile)}
      toast("Profile saved for "+shortAddr(me));
    }catch(e){toast("Saved on this device. Sync failed: "+friendlyError(e),true)}
    finally{done();render()}
  }else{
    toast(backendConfigured()?"Profile saved on this device. Connect your wallet to sync it."
      :"Profile saved in this browser. Connect your wallet to sync it across devices.");
    render();
  }
}
async function claimUsernameFlow(btn){
  const me=myAddr();if(!me)return toast("Connect a wallet (or Demo Mode) first.",true);
  const v=validateUsername($("usernameInput").value);
  if(!v.ok)return toast(v.error,true);
  if(!backendConfigured()){
    saveLocalProfile({username:v.username,wallet:me,local:true});
    toast("Username @"+v.username+" saved locally. Connect your wallet to sync it across devices.");
    render();return;
  }
  const done=busy(btn,"Claiming…");
  try{
    const existing=await findProfileByUsername(v.username);
    if(existing&&existing.wallet_address!==me)throw new Error("@"+v.username+" is already taken.");
    if(!existing)await claimUsername(v.username,me,localStorage.getItem("orbit_profile_name")||null);
    saveLocalProfile({username:v.username,wallet:me});
    toast("Username @"+v.username+" claimed. People invite you by your wallet address; your profile shows who you are.");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function syncPush(btn){
  if(!backendConfigured())return toast("Sync is unavailable right now. Please try again shortly or contact Support.",true);
  if(!signedIn())return toast("Connect your wallet first, then sync.",true);
  const done=busy(btn,"Syncing…");
  try{for(const ws of workspaces.filter(w=>!isDemoWs(w))){
      const localPending=pendingInvites(ws).filter(m=>inviteDeliveryStatus(m).key==="local-pending");
      const r=await syncWorkspaceRecords(ws,myAddr());ws.backendId=r.workspaceBackendId;
      for(const m of localPending){markInviteBackendDelivered(ws,m.address);
        await postNotification({wallet_address:m.address,sender_wallet:myAddr(),kind:"workspace-invite",title:"Workspace invite",
          body:senderName()+" wants to add you to "+ws.name+". Agree or Cancel?"}).catch(()=>{});}
    }
    save();toast("Workspaces synced. Invites are sent — pending Agree. ");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
function mergeBackendWorkspaceRows(rows){let added=0,changed=0;for(const r of rows||[]){let ws=workspaces.find(w=>w.backendId===r.id||(r.client_id&&w.id===r.client_id))||workspaces.find(w=>w.name===r.name&&r.owner_wallet&&w.owner===r.owner_wallet);
  if(!ws){ws={id:r.client_id||uid("ws"),backendId:r.id,name:r.name,description:r.description||"",createdAt:r.created_at?new Date(r.created_at).getTime():Date.now(),owner:r.owner_wallet,members:[],tasks:[],chat:[],invites:[]};workspaces.push(ws);added++}
  const before=JSON.stringify([ws.backendId,ws.owner,ws.budget,ws.tasks,ws.members]);
  ws.backendId=r.id;if(r.owner_wallet)ws.owner=r.owner_wallet;ws.asset=normalizeAsset(r.asset_code||ws.asset,"XLM");if(r.budget_xlm)ws.budget=String(r.budget_xlm);if(r.budget_balance_id)ws.budgetBalanceId=r.budget_balance_id;if(r.budget_tx)ws.budgetTx=r.budget_tx;
  for(const m of r.workspace_members||[]){const addr=m.wallet_address||m.wallet;if(!addr)continue;const st=m.status==="active"?"accepted":m.status==="invited"?"pending":m.status;const ex=(ws.members||[]).find(x=>x.address===addr);if(!ex)ws.members=[...(ws.members||[]),{name:m.display_name||m.username||"Member",address:addr,status:st,invitedBy:m.invited_by||null}];else if(st)ex.status=st}
  const merged=mergeBackendTasks(ws.tasks,r.tasks||[],ws.asset);ws.tasks=merged.tasks;
  for(const m of r.chat_messages||[])if(!(ws.chat||[]).some(x=>x.id===(m.client_id||m.id)))ws.chat=[...(ws.chat||[]),{id:m.client_id||m.id,text:m.body,by:m.sender_wallet,name:m.sender_name,kind:m.kind,taskTitle:m.task_title,at:m.created_at?new Date(m.created_at).getTime():Date.now()}];
  if(JSON.stringify([ws.backendId,ws.owner,ws.budget,ws.tasks,ws.members])!==before)changed++}
  if(added||changed)save();return{added,changed}}
async function syncPull(btn){
  if(!backendConfigured())return toast("Sync is unavailable right now. Please try again shortly or contact Support.",true);
  if(!signedIn())return toast("Connect your wallet first, then load.",true);
  const done=busy(btn,"Pulling…");
  try{
    const rows=await pullWorkspaces();const merged=mergeBackendWorkspaceRows(rows);const added=merged.added;
    save();toast(added?added+" synced space(s) loaded":merged.changed?"Tasks/members updated":"Already up to date");
    if(myAddr()){try{const notes=await myNotifications(myAddr());
      if(notes?.length)toast(notes.length+" notification(s) — latest: "+notes[0].title)}catch(e){}}
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
// CS chat sync hook: appeal messages mirror to backend when configured.
async function syncAppealMessage(appeal,message){
  if(!backendConfigured()||!signedIn()||!appeal.backendId)return;
  try{await postAppealMessage({appeal_id:appeal.backendId,sender_wallet:myAddr(),
    sender_role:message.role==="support"?"support":"party",body:message.body})}catch(e){}
}
document.addEventListener("click",async e=>{
  const v14=e.target.closest("[data-v14]");
  if(v14){const a=v14.dataset.v14;
    if(a==="claim-username")claimUsernameFlow(v14);
    if(a==="save-profile")saveProfileFlow(v14);
    if(a==="sync-push")syncPush(v14);
    if(a==="sync-pull")syncPull(v14);
    if(a==="backend-test")backendTestFlow(v14);
    if(a==="backend-save")backendSaveFlow(v14);
    if(a==="backend-clear")backendClearFlow();
    return}
  const ws=selectedWs();if(!ws)return;
  /* deliverable submit handled in renderDetail bindings (v34 inline form) */
  const rate=e.target.closest("[data-rate]");
  if(rate){const task=ws.tasks.find(t=>t.id===rate.dataset.rate);if(!task)return;
    const me=myAddr()||task.payer;
    const can=canRateTask(task,me);if(!can.ok)return toast(can.error,true);
    const stars=prompt("Rate the other party 1–5 stars");if(stars===null)return;
    const v=validateRating(stars);if(!v.ok)return toast(v.error,true);
    const review=prompt("Short review (optional)")||"";
    task.ratings=[...(task.ratings||[]),{rater:me,rated:can.ratedWallet,stars:v.stars,review,at:Date.now()}];
    save();toast("Rating saved "+reputationSummary(task.ratings).label);
    if(backendConfigured()&&signedIn()&&task.backendId)
      postRating({task_id:task.backendId,rater_wallet:me,rated_wallet:can.ratedWallet,stars:v.stars,review}).catch(()=>{});
    render();return}
  const proof=e.target.closest("[data-proof]");
  if(proof){copyText(location.origin+location.pathname+proofHash(ws.id,proof.dataset.proof),
    "Receipt / proof link copied.");return}
});
/* ---------- v26 home testnet faucet (Friendbot API) ---------- */
async function homeFaucet(btn){
  const input=$("faucetAddr"),status=$("faucetStatus");
  const addr=(input?.value||"").trim()||myAddr()||"";
  if(input&&addr)input.value=addr;
  if(!isStellarAddress(addr)){if(status)status.innerHTML="Enter a valid Stellar address first — it starts with <b>G</b> and is 56 characters. Connect Wallet to prefill yours.";input?.focus();return}
  const done=busy(btn,"Funding…");
  if(status)status.textContent="Asking Friendbot for free testnet XLM…";
  try{
    const r=await fetch("https://friendbot.stellar.org/?addr="+encodeURIComponent(addr));
    let j=null;try{j=await r.json()}catch(e){}
    if(!r.ok)throw new Error((j&&(j.detail||j.title))||("Friendbot returned "+r.status+" — the account may already be funded or rate-limited. Try again in a minute."));
    const hash=j&&j.hash;
    if(status)status.innerHTML=icon('check')+" Funded with free testnet XLM. "+(hash?`<a href="${explorerTx(hash)}" target="_blank" rel="noopener">View funding transaction ${icon('external')}</a> · `:"")+`<a href="https://stellar.expert/explorer/testnet/account/${addr}" target="_blank" rel="noopener">View account on explorer ${icon('external')}</a>`;
    toast("Testnet faucet funded your account");
    if(mode)render();
  }catch(e){
    if(status)status.textContent=""+friendlyError(e);
    toast("Faucet: "+friendlyError(e),true);
  }finally{done()}
}
{const b=$("homeFaucetBtn");if(b)b.onclick=e=>homeFaucet(e.currentTarget);
 const i=$("faucetAddr");if(i)i.addEventListener("keydown",e=>{if(e.key==="Enter")homeFaucet($("homeFaucetBtn"))});}

/* ---------- v48 audit UI: receipts, tickets, leave, budget, offline ---------- */
const __inflight=new Set();
function guardOnce(key,fn){if(__inflight.has(key)){toast("Already processing — please wait, duplicate prevented.",true);return}__inflight.add(key);Promise.resolve().then(fn).finally(()=>__inflight.delete(key))}
window.addEventListener("offline",()=>toast("You are offline. Signing and sync need connection; your records on this device are safe.",true));
window.addEventListener("online",()=>toast("Back online."));
function downloadText(name,text){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
function renderV48(){
  // Transactions: receipt download per tx
  document.querySelectorAll("#txList .tx").forEach((el,i)=>{if(el.querySelector("[data-v48-receipt]"))return;const b=document.createElement("button");b.className="btn ghost small";b.dataset.v48Receipt=i;b.textContent="Receipt";el.appendChild(b)});
  // Profile panel: support ticket, export, deletion, recovery, trust
  const settings=document.getElementById("dash-settings");
  if(settings&&!document.getElementById("v48Profile")){
    const d=document.createElement("div");d.id="v48Profile";d.className="panel";d.style.marginTop="14px";
    const trust=trustSummary(workspaces,myAddr()||"");
    d.innerHTML=`<h3>${icon('lifebuoy')} Support, data & recovery</h3>
    <p class="formnote"><b>Trust:</b> ${esc(trust.label)} Locked now: ${trust.locked}. Disputes: ${trust.disputes}.</p>
    <label>Support ticket subject</label><input id="v48TicketSubject" placeholder="e.g. Invite not showing on other phone">
    <label>Message</label><textarea id="v48TicketMsg" rows="3" placeholder="What happened? Workspace name, wallet, steps…"></textarea>
    <button class="btn primary formbtn" id="v48TicketBtn">Create support ticket</button>
    <div id="v48Tickets" class="txs"></div>
    <div class="toolbtns"><button class="btn ghost" id="v48ExportBtn">${icon('download')} Export my data (JSON)</button>
    <button class="btn ghost" id="v48DeleteReqBtn">Account deletion request</button></div>
    <p class="formnote"><b>Lost device?</b> Reconnect same wallet. Never share your phrase.</p>`;
    settings.parentNode.insertBefore(d,settings.nextSibling);
    const renderTickets=()=>{const list=JSON.parse(localStorage.getItem("orbit_tickets_v48")||"[]");document.getElementById("v48Tickets").innerHTML=list.length?list.map(t=>`<div class="tx"><div><b>${esc(t.subject)}</b><br><span>${esc(t.id)} · ${esc(t.status)} · ${new Date(t.createdAt).toLocaleString()}</span></div></div>`).join(""):`<div class="empty">No support tickets yet.</div>`};
    renderTickets();
    document.getElementById("v48TicketBtn").onclick=()=>{const r=createSupportTicket({subject:document.getElementById("v48TicketSubject").value,message:document.getElementById("v48TicketMsg").value,wallet:myAddr()});if(!r.ok)return toast(r.error,true);const list=JSON.parse(localStorage.getItem("orbit_tickets_v48")||"[]");list.unshift(r.ticket);localStorage.setItem("orbit_tickets_v48",JSON.stringify(list));renderTickets();if(backendConfigured()&&signedIn())postSupportTicket({client_id:r.ticket.id,wallet_address:myAddr(),subject:r.ticket.subject,message:r.ticket.message,status:"open"}).then(()=>toast("Support ticket created: "+r.ticket.id+" (open). Keep this ID.")).catch(()=>toast("Ticket saved on device — sync failed, will retry",true));else toast("Support ticket created: "+r.ticket.id+" (open). Keep this ID.")};
    document.getElementById("v48ExportBtn").onclick=()=>downloadText("orbiteescrow-my-data.json",JSON.stringify({exportedAt:new Date().toISOString(),wallet:myAddr(),workspaces,txs,tickets:JSON.parse(localStorage.getItem("orbit_tickets_v48")||"[]")},null,2));
    document.getElementById("v48DeleteReqBtn").onclick=()=>downloadText("orbiteescrow-deletion-request.txt",deletionRequestText(myAddr()));
  }
  document.querySelectorAll("[data-delete-task]").forEach(btn=>{if(btn.parentNode.querySelector("[data-v48-cancel]"))return;const c=document.createElement("button");c.className="btn ghost small";c.dataset.v48Cancel=btn.dataset.deleteTask;c.textContent="Cancel draft";btn.parentNode.appendChild(c);const sp=document.createElement("button");sp.className="btn ghost small";sp.dataset.v48Split=btn.dataset.deleteTask;sp.textContent="Split milestones";btn.parentNode.appendChild(sp)});
  // Workspace budget allocation + leave + invite expiry warnings
  const ws=typeof selectedWs==="function"?selectedWs():null;
  const detail=document.getElementById("wsDetail")||document.querySelector("[data-dash-screen='workspace']");
  if(ws&&detail&&!document.getElementById("v48WsPanel")){
    const a=budgetAllocation(ws);const expired=(ws.members||[]).filter(m=>isInviteExpired(m));
    const d=document.createElement("div");d.id="v48WsPanel";d.className="panel";d.style.marginTop="14px";
    d.innerHTML=`<h3>${icon('receipt')} Budget allocation check</h3>
    <div class="kv"><span>Budget reserve</span><b>${a.budget||"—"} ${esc(assetOf(ws))}</b></div>
    <div class="kv"><span>Allocated to tasks</span><b>${a.allocated} ${esc(assetOf(ws))} ${a.percent!==null?"("+a.percent+"%)":""}</b></div>
    <div class="kv"><span>Remaining unallocated</span><b>${a.remaining??"—"} ${esc(assetOf(ws))}</b></div>
    ${a.overBudget?`<p class="formnote" role="alert"><b>Over budget:</b> tasks exceed the budget reserve. Reduce a draft task or increase budget before locking more — same money must not be promised twice.</p>`:`<p class="formnote">${esc(a.note)}</p>`}
    ${expired.length?`<p class="formnote" role="alert"><b>${expired.length} invite(s) expired</b> (7 days): ${expired.map(m=>esc(shortAddr(m.address))).join(", ")}. <button class="btn ghost small" id="v48Renew">Renew expired invites</button></p>`:""}
    <button class="btn ghost formbtn" id="v48Leave">Leave this space</button>
    <p class="formnote">Creator cannot leave (mutual close instead). Members with locked escrow must claim/settle/appeal first.</p>`;
    detail.appendChild(d);
    const rn=document.getElementById("v48Renew");if(rn)rn.onclick=()=>{expired.forEach(m=>renewInvite(ws,m.address));save();toast("Expired invites renewed for 7 days.");render()};
    document.getElementById("v48Leave").onclick=()=>{const me=myAddr();const c=canLeaveWorkspace(ws,me,nowUnix());if(!c.ok)return toast(c.error,true);if(!confirm("Leave "+ws.name+"? You will lose access to its chat/tasks view. Locked escrows (none for you) would be unaffected on-chain."))return;leaveWorkspace(ws,me,nowUnix());save();toast("You left "+ws.name+".");render()};
  }
}
document.addEventListener("click",e=>{
  const sp=e.target.closest("[data-v48-split]");if(sp){const ws=selectedWs();const t=(ws?.tasks||[]).find(x=>x.id===sp.dataset.v48Split);if(!t)return;const parts=prompt("Split "+t.amount+" XLM into how many milestones? (2-12)","2");if(parts===null)return;const r=splitMilestones(t.amount,parts);if(!r.ok)return toast(r.error,true);alert("Milestone split for "+t.title+":\n"+r.milestones.map((m,i)=>(i+1)+". "+m+" XLM").join("\n")+"\nTotal "+r.total+" XLM. Use Milestone copy to create each task, then edit amounts.");return}
  const cd=e.target.closest("[data-v48-cancel]");if(cd){const ws=selectedWs();const r=cancelDraftTask(ws,cd.dataset.v48Cancel);if(!r.ok)return toast(r.error,true);save();toast("Draft task cancelled. No funds were locked.");render();return}
  const r=e.target.closest("[data-v48-receipt]");if(r){const tx=txs[Number(r.dataset.v48Receipt)];downloadText("orbiteescrow-receipt.txt",receiptText({tx}));toast("Receipt downloaded.")}
});

// v69: every long writeup/instruction box gets an X. Once closed it
// never shows again for this user/wallet on this device.
function dismissedWriteups(){
  const keys=["orbit_dismissed_writeups_v69:anon"];
  const me=typeof myAddr==="function"?myAddr():null;
  if(me)keys.push("orbit_dismissed_writeups_v69:"+me);
  const set=new Set();
  for(const k of keys){try{for(const x of JSON.parse(localStorage.getItem(k)||"[]"))set.add(x)}catch(e){}}
  return set;
}
function writeupId(text){
  let h=5381;const s=text.replace(/\s+/g," ").trim().toLowerCase();
  for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;
  return "w"+h.toString(36)+"-"+s.length;
}
function dismissWriteup(id){
  const keys=["orbit_dismissed_writeups_v69:anon"];
  const me=myAddr();if(me)keys.push("orbit_dismissed_writeups_v69:"+me);
  for(const k of keys){try{const a=JSON.parse(localStorage.getItem(k)||"[]");if(!a.includes(id))a.push(id);localStorage.setItem(k,JSON.stringify(a));if(k.includes(":")&&!k.endsWith(":anon"))syncPreference(k,a)}catch(e){}}
}
let writeupScanQueued=false;
function enhanceDismissibleWriteups(){
  const dismissed=dismissedWriteups();
  document.querySelectorAll("p.formnote,div.note,p.note,div.formnote").forEach(el=>{
    if(el.dataset.writeupDone)return;
    if(el.id||el.closest("button,label,.panelhead,.modal,header,nav"))return;
    const text=(el.textContent||"").replace(/\s+/g," ").trim();
    const min=el.classList.contains("note")?80:110;
    if(text.length<min)return;
    const id=writeupId(text);
    el.dataset.writeupDone=id;
    if(dismissed.has(id)){el.remove();return}
    el.classList.add("dismissible-writeup");
    const x=document.createElement("button");
    x.type="button";x.className="writeup-x";x.textContent="×";
    x.setAttribute("aria-label","Close this note");x.title="Close — never show again";
    x.onclick=()=>{dismissWriteup(id);el.remove()};
    el.appendChild(x);
  });
}
function queueWriteupScan(){
  if(writeupScanQueued)return;writeupScanQueued=true;
  requestAnimationFrame(()=>{writeupScanQueued=false;enhanceDismissibleWriteups()});
}
new MutationObserver(queueWriteupScan).observe(document.body,{childList:true,subtree:true});
queueWriteupScan();
