import{shortAddr,headerAddr,headerState,NETWORKS,networkState,isStellarAddress,validateWorkspace,validateMember,validateTask,statusFor,statusLabel,workspaceTotals,countdown,explorerTx,encodeShare,decodeShare,feeBreakdown,PLATFORM_FEE_PERCENT,FEE_RECIPIENT,canDeleteWorkspace,closeApprovalState,canEditTask,memberRemovalImpact,refundState,SUPPORT_CONTACT,APPEAL_CATEGORIES,APPEAL_OUTCOMES,APPEAL_STATUSES,RESOLUTION_ACTIONS,appealStatusLabel,validateAppeal,canTransitionAppeal,openAppeals,appealForTask,resolutionExecution,validateResolution,appealPackText,normalizeFreighterApi,freighterUnavailableMessage,detectVarialEnvironment,varialDiagnostics,adaptWalletProvider,raceTimeout,VARIAL_DETECT_DELAYS,detectWalletEnvironments,walletDiagnostics,WALLETS,platformOf,walletAction,detectWallets,walletConnectDeepLink,normalizeAlbedoApi,signedXdrFrom,parseRoute,routeHash,PAGES,pageMeta,dashboardTotals,filterWorkspaces,filterTasks,activityFeed,workspaceReportCSV,workspaceReportJSON,reportFilename,horizonStatusLabel,txStateSteps,txStateLabel,isUserRejection,txErrorState,FALLBACK_XLM_USD,xlmUsdLabel,formatUsd,onboardingProgress,shouldShowOnboarding,SETTLEMENT_REMINDER,settlementStatusLabel,validateSettlementProposal,settlementAmounts,newSettlement,canRespondToSettlement,applySettlementAction,settlementExecution,WALLET_SESSION_KEY,serializeWalletSession,parseWalletSession,reconnectPlan,backendModeLabel,validateUsername,validateInviteTarget,inviteStatus,loginMessage,validateRating,reputationSummary,canRateTask,validateDeliverable,WORKSPACE_TEMPLATES,templateById,deadlineReminders,proofData,proofHash,notificationList}from"./logic.js?v=21";
import{WALLETCONNECT_PROJECT_ID}from"./config.js?v=21";
import{backendConfigured,hasSession,requestLoginNonce,verifyWalletSignature,findProfileByUsername,claimUsername,pushWorkspace,pullWorkspaces,createInvite,myNotifications,postRating,postDeliverable,postAppealMessage}from"./backend.js?v=21";
const $=id=>document.getElementById(id);
const SDK=window.StellarSdk||null, NET=SDK?SDK.Networks.TESTNET:"Test SDF Network ; September 2015";
const horizon=SDK?new SDK.Horizon.Server("https://horizon-testnet.stellar.org"):null;
const rpc=SDK&&SDK.rpc?new SDK.rpc.Server("https://soroban-testnet.stellar.org"):null;
if(!SDK)console.warn("Stellar SDK CDN did not load; wallet modal still opens, transactions need SDK.");
let mode=null; // 'wallet' | 'demo'
let walletAddr=null, freighter=null, walletNetwork=null, walletKind=null, albedoApi=null;
let sep60Provider=null,wcProvider=null,wcSession=null,injectedProvider=null; // v17
let demoAccounts=[]; // [{name,kp}] memory only; [0]=you, rest demo freelancers
let reconnecting=false,pendingReconnect=null; // v13 persistent wallet session
let settlementDraftTaskId=null; // v13 settlement form open for this task
let workspaces=[],txs=[];try{workspaces=JSON.parse(localStorage.getItem("orbit_workspaces_v3")||"[]");txs=JSON.parse(localStorage.getItem("orbit_txs_v3")||"[]")}catch(e){workspaces=[];txs=[]}
let selectedWsId=localStorage.getItem("orbit_selected_ws")||null;
// Migrate v2 invoices into an "Imported escrows" workspace once.
(function migrate(){try{const old=JSON.parse(localStorage.getItem("orbit_invoices")||"[]");
  if(old.length&&!workspaces.some(w=>w.id==="ws_imported_v2")){
    workspaces.push({id:"ws_imported_v2",name:"Imported escrows (v2)",description:"Invoices created before the workspace model.",createdAt:Date.now(),members:[],tasks:old.map(i=>({id:i.id,title:i.title,freelancerName:"Freelancer",freelancer:i.freelancer,payer:i.employer,amount:i.amount,deadlineUnix:i.deadlineUnix,description:i.description||"",terms:"",balanceId:i.balanceId,lockTx:i.lockTx,settleTx:i.settleTx,closedAs:i.closedAs,createdAt:i.createdAt,mode:i.mode}))});
  }}catch(e){}})();
const save=()=>{localStorage.setItem("orbit_workspaces_v3",JSON.stringify(workspaces));localStorage.setItem("orbit_txs_v3",JSON.stringify(txs));if(selectedWsId)localStorage.setItem("orbit_selected_ws",selectedWsId)};
const esc=s=>String(s??"").replace(/[&<>\"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=p=>p+"_"+Date.now()+"_"+Math.random().toString(36).slice(2,7);
const nowUnix=()=>Math.floor(Date.now()/1000);
function toast(msg,err=false){const t=$("toast");t.textContent=msg;t.className="toast"+(err?" err":"");setTimeout(()=>t.classList.add("hidden"),5600)}
function busy(btn,label){if(!btn)return()=>{};const old=btn.innerHTML;btn.disabled=true;btn.innerHTML=`<span class="spinner"></span>${label}`;return()=>{btn.disabled=false;btn.innerHTML=old}}
const myAddr=()=>mode==="wallet"?walletAddr:mode==="demo"?demoAccounts[0]?.kp.publicKey():null;
const selectedWs=()=>workspaces.find(w=>w.id===selectedWsId)||workspaces[0]||null;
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
  try{const r=await fetch(`https://horizon-testnet.stellar.org/accounts/${pub}`);if(!r.ok)return null;const j=await r.json();
    const b=j.balances.find(x=>x.asset_type==="native");return b?Number(b.balance):0}catch{return null}
}
function balanceIdFrom(result){return SDK.getClaimableBalanceIdFromResult(SDK.xdr.TransactionResult.fromXdr(result.result_xdr,"base64"),0)}
async function buildTx(sourcePub,operation){
  const account=await loadAccount(sourcePub);
  const b=new SDK.TransactionBuilder(account,{fee:SDK.BASE_FEE,networkPassphrase:NET});
  (Array.isArray(operation)?operation:[operation]).forEach(op=>b.addOperation(op));
  return b.setTimeout(180).build();
}
const feeRecipient=()=>mode==="demo"?(demoAccounts[3]?.kp.publicKey()||null):(isStellarAddress(FEE_RECIPIENT)?FEE_RECIPIENT:null);
async function signAndSubmit(tx,signerPub,label){
  if(label)txProgressLabel=label;
  showTxProgress(txProgressLabel,"awaiting",mode==="demo"?"Demo Mode is signing with the throwaway demo account…":"Check the amount and address in your wallet popup, then approve.");
  try{
  if(mode==="demo"){
    const acct=demoAccounts.find(a=>a.kp.publicKey()===signerPub);
    if(!acct)throw new Error("Demo Mode can only sign for its demo accounts ("+demoAccounts.map(a=>a.name).join(", ")+"). Connect Freighter to sign as "+shortAddr(signerPub)+".");
    tx.sign(acct.kp);showTxProgress(txProgressLabel,"pending","Submitted to Stellar testnet — waiting for confirmation (~5s)…");const r=await horizon.submitTransaction(tx);showTxProgress(txProgressLabel,"confirmed","Confirmed on Stellar testnet ✓",r.hash);return r;
  }
  if(walletNetwork&&walletNetwork!=="TESTNET")throw new Error("Wallet is on "+walletNetwork+". Switch it to Testnet, reconnect, then sign.");
  let signed=null;
  if(walletKind==="albedo"){
    if(!albedoApi)throw new Error("Albedo not connected. Connect Albedo from the wallet picker.");
    const res=await albedoApi.tx({xdr:tx.toXDR(),pubkey:signerPub,network:"testnet"});
    signed=signedXdrFrom(res);
  }else if(walletKind==="xbull"){
    const xb=window.xBullSDK;
    if(!xb||typeof xb.signXDR!=="function")throw new Error("xBull not detected. Install xBull, reload, reconnect.");
    signed=signedXdrFrom(await xb.signXDR(tx.toXDR(),{network:NET,publicKey:signerPub}));
  }else if(walletKind==="walletconnect"){
    if(!wcProvider||!wcSession)throw new Error("WalletConnect session not active. Reconnect your mobile wallet, then sign.");
    const res=await wcProvider.request({topic:wcSession.topic,chainId:"stellar:testnet",
      request:{method:"stellar_signXDR",params:{xdr:tx.toXDR()}}});
    signed=signedXdrFrom(res);
  }else if((walletKind==="lobstr"||walletKind==="hana")&&injectedProvider){
    const res=await injectedProvider.signTransaction(tx.toXDR(),{networkPassphrase:NET,address:signerPub});
    if(res&&res.error)throw new Error(res.error.message||"Wallet signing was rejected.");
    signed=signedXdrFrom(res);
  }else if(walletKind==="rabet"){
    const rb=window.rabet;
    if(!rb||typeof rb.sign!=="function")throw new Error("Rabet signing not available in this browser. Connect Varial (Freighter), xBull or Albedo to sign.");
    signed=signedXdrFrom(await rb.sign(tx.toXDR(),NET));
  }else{
    if(!freighter||typeof freighter.signTransaction!=="function")throw new Error(freighterUnavailableMessage(isMobileDevice(),detectVarialEnvironment(window,navigator.userAgent||"")));
    const res=await freighter.signTransaction(tx.toXDR(),{networkPassphrase:NET,address:signerPub});
    if(res.error)throw new Error(res.error.message||"Wallet signing was rejected.");
    signed=res.signedTxXdr;
  }
  if(!signed)throw new Error("Wallet did not return a signed transaction.");
  showTxProgress(txProgressLabel,"pending","Signed ✓ Submitted to Stellar testnet — waiting for confirmation (~5s)…");
  const r=await horizon.submitTransaction(SDK.TransactionBuilder.fromXDR(signed,NET));
  showTxProgress(txProgressLabel,"confirmed","Confirmed on Stellar testnet ✓",r.hash);
  return r;
  }catch(e){txFailed(e);throw e}
}
function friendlyError(e){
  const codes=e?.response?.data?.extras?.result_codes;
  if(codes)return"Stellar rejected it: "+JSON.stringify(codes);
  const m=e?.message||String(e);if(/is not a function|Cannot read propert|undefined is not/i.test(m))return freighterUnavailableMessage(isMobileDevice(),detectVarialEnvironment(window,navigator.userAgent||""));return m;
}
function recordTx(label,hash,amount){txs.unshift({label,hash,amount,at:Date.now()});txs=txs.slice(0,30);save();renderTxs()}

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
  const hero=$("heroUsd");if(hero)hero.textContent=usd(335)?`(${usd(335)} at 1 XLM ≈ ${formatUsd(xlmUsd.price)}${priceEstimated()?", estimate":", "+xlmUsd.source})`:"";
  const note=$("priceNote");if(note)note.textContent=`1 XLM ≈ ${formatUsd(xlmUsd.price)} USD (${priceEstimated()?"estimate — live price unavailable":xlmUsd.source}) · USD figures are equivalents only; escrows settle in testnet XLM.`;
  renderOverview();renderWsList();
  const ae=document.activeElement;if(!ae||!/INPUT|TEXTAREA|SELECT/.test(ae.tagName))renderDetail();
}

/* ---------- v12: transaction progress (awaiting → pending → confirmed/failed) ---------- */
let txProgressLabel="Transaction";
function showTxProgress(label,state,detail="",hash=""){
  txProgressLabel=label||txProgressLabel;
  const m=$("txModal");if(!m)return;
  $("txTitle").textContent=txProgressLabel;
  $("txSteps").innerHTML=txStateSteps(state).map(s=>
    `<div class="txstep ${s.status}"><span class="txdot">${s.status==="done"?"✓":s.status==="error"?"✕":s.status==="active"?'<span class="spinner"></span>':"•"}</span><b>${esc(s.label)}</b></div>`).join("");
  $("txDetail").innerHTML=esc(detail)+(hash?` <a href="${explorerTx(hash)}" target="_blank" rel="noopener">View on explorer ↗</a>`:"");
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
    $("modal").classList.remove("hidden");
    $("modalConfirm").onclick=()=>{$("modal").classList.add("hidden");resolve(true)};
    $("modalCancel").onclick=()=>{$("modal").classList.add("hidden");resolve(false)};
  });
}

/* ---------- Connect: Freighter / Demo ---------- */
const isMobileDevice=()=>/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||"");
async function loadFreighter(){
  if(freighter)return freighter;
  // Injected provider first (extension global / SEP-60 announcement / bridge)
  for(const cand of[window.freighterApi,window.freighter,window.varial,window.varialWallet,sep60Provider,window.stellar]){
    const api=normalizeFreighterApi(cand)||adaptWalletProvider(cand);
    if(api){freighter=api;return freighter}}
  for(const u of["https://cdn.jsdelivr.net/npm/@stellar/varial-sdk/+esm","https://esm.sh/@stellar/varial-sdk",
                  "https://cdn.jsdelivr.net/npm/@stellar/freighter-api/+esm","https://esm.sh/@stellar/freighter-api"]){
    try{const api=normalizeFreighterApi(await import(u));if(api){freighter=api;return freighter}}catch(e){}}
  return null;
}
/* v17: poll detection — extensions/WebViews may inject after page load. */
async function probeWallets(onUpdate){
  let last=null;
  for(const delay of VARIAL_DETECT_DELAYS){
    if(delay)await new Promise(r=>setTimeout(r,delay));
    try{window.dispatchEvent(new Event("sep0060:requestProvider"))}catch(e){}
    const envs=detectWalletEnvironments(window,navigator.userAgent||"");
    let apiConnected=null;
    const f=await loadFreighter();
    if(f){try{const c=await raceTimeout(f.isConnected(),2500,null);
      apiConnected=!!(c&&c.isConnected&&!c.error)}catch(e){apiConnected=false}}
    last={envs,apiConnected,varial:envs.freighter.varial};
    if(onUpdate)onUpdate(last);
    if(apiConnected||envs.freighter.bridge)break;
  }
  return last;
}
async function connectFreighter(){
  const f=await loadFreighter();
  if(!f)return false;
  // isConnected can race/timeout on mobile WebViews — requestAccess is the
  // real test, so fall through to it instead of giving up.
  try{await raceTimeout(f.isConnected(),2500,null)}catch(e){}
  let access=null;
  try{access=await f.requestAccess()}catch(e){
    if(isUserRejection(e))throw e;
    return false;}
  if(!access||access.error||!access.address)return false;
  walletAddr=access.address;walletKind="freighter";
  try{const net=typeof f.getNetwork==="function"?await raceTimeout(f.getNetwork(),2500,{}):{};walletNetwork=(net&&net.network)||null;if(walletNetwork&&walletNetwork!=="TESTNET")toast("⚠️ Wallet is on "+walletNetwork+". Switch to Testnet before signing.",true)}catch(e){}
  return true;
}
/* WalletConnect v2 — Varial/LOBSTR/Hana MOBILE apps (no in-page signer).
   v21: Project ID configured in config.js; wallet-specific deep links
   (freighterwallet://wc?uri=…, lobstr://wallet-connect?uri=…) trigger the
   approval screen in the app from Chrome/in-app browsers alike. */
async function initWalletConnect(){
  if(wcProvider)return wcProvider;
  if(!WALLETCONNECT_PROJECT_ID)return null;
  let UniversalProvider=null;
  for(const u of["https://cdn.jsdelivr.net/npm/@walletconnect/universal-provider/+esm","https://esm.sh/@walletconnect/universal-provider"]){
    try{const m=await import(u);UniversalProvider=m.UniversalProvider||m.default;if(UniversalProvider)break}catch(e){}}
  if(!UniversalProvider)throw new Error("WalletConnect could not load. Check connection, or use Albedo / Demo Mode.");
  wcProvider=await UniversalProvider.init({projectId:WALLETCONNECT_PROJECT_ID,
    metadata:{name:"OrbitEscrow",description:"Project workspaces with on-chain escrow on Stellar",
      url:location.origin+location.pathname,icons:[location.origin+location.pathname.replace(/[^/]*$/,"")+"logo.png"]}});
  return wcProvider;
}
async function connectWalletConnect(walletName,walletId){
  const provider=await initWalletConnect();
  if(!provider)return false;
  // Reuse a live WalletConnect session from a previous visit if present.
  const existing=provider.session;
  if(existing?.namespaces?.stellar?.accounts?.length){
    const addr=(existing.namespaces.stellar.accounts[0]||"").split(":").pop();
    if(isStellarAddress(addr)){wcSession=existing;walletAddr=addr;walletKind="walletconnect";walletNetwork="TESTNET";return true}
  }
  provider.on("display_uri",uri=>{
    const deep=walletConnectDeepLink(walletId,uri);
    renderWalletDiag(null,"<b>Approve in "+esc(walletName)+"</b><br>Opening "+esc(walletName)+" to approve the connection. If the app does not open, tap the button or copy the link into the wallet's WalletConnect scanner."+
      '<div class="diagbtns"><a class="btn primary small" href="'+esc(deep)+'">Open '+esc(walletName)+'</a>'+
      '<button class="btn ghost small" id="wcCopy">Copy connection link</button></div>');
    const b=$("wcCopy");if(b)b.onclick=()=>copyText(uri,"WalletConnect link copied — paste/scan it in your wallet app.");
    if(platformOf(navigator.userAgent||"")!=="desktop"){try{location.href=deep}catch(e){}}
  });
  wcSession=await provider.connect({optionalNamespaces:{stellar:{
    chains:["stellar:testnet"],
    methods:["stellar_signXDR","stellar_signAndSubmitXDR","stellar_signMessage","stellar_signAuthEntry"],
    events:["accountsChanged","chainChanged"]}}});
  const accounts=wcSession?.namespaces?.stellar?.accounts||[];
  const addr=(accounts[0]||"").split(":").pop();
  if(!isStellarAddress(addr))throw new Error(walletName+" did not return a Stellar account on testnet. Switch the wallet to Testnet and reconnect.");
  walletAddr=addr;walletKind="walletconnect";walletNetwork="TESTNET";
  return true;
}
function renderWalletDiag(probe,extraHtml){
  const el=$("walletDiag");if(!el)return;
  const envs=probe?probe.envs:detectWalletEnvironments(window,navigator.userAgent||"");
  const lines=walletDiagnostics(envs,probe?probe.apiConnected:null);
  el.innerHTML="<b>Wallet check</b><br>"+lines.map(esc).join("<br>")+(extraHtml?"<hr>"+extraHtml:"");
}
function walletConnectSetupHtml(w){
  return "<b>"+esc(w.name)+" connection did not complete.</b><br>WalletConnect is configured — make sure "+esc(w.name)+" is installed, unlocked and on <b>Testnet</b>, then tap "+esc(w.name)+" again and approve in the app. "+
    "Or connect instantly with <b>Albedo</b> (web signer, works on this phone) or <b>Demo Mode</b>."+
    '<div class="diagbtns"><button class="btn primary small" id="diagAlbedo">Connect Albedo</button>'+
    '<button class="btn ghost small" id="diagDemo">Demo Mode</button></div>';
}
async function loadAlbedo(){
  if(albedoApi)return albedoApi;
  for(const u of["https://cdn.jsdelivr.net/npm/@albedo-link/intent/+esm","https://esm.sh/@albedo-link/intent"]){
    try{const api=normalizeAlbedoApi(await import(u));if(api){albedoApi=api;return api}}catch(e){}}
  return null;
}
async function connectAlbedo(){
  const a=await loadAlbedo();
  if(!a)throw new Error("Albedo could not load. Check connection, or use Demo Mode.");
  const res=await a.publicKey({});
  if(!res||!res.pubkey)throw new Error("Albedo did not return an account.");
  walletAddr=res.pubkey;walletKind="albedo";walletNetwork="TESTNET";
  return true;
}
async function connectXBull(){
  const xb=window.xBullSDK;
  if(!xb)throw new Error("xBull not detected.");
  if(typeof xb.connect==="function")await xb.connect({canRequestPublicKey:true,canRequestSign:true});
  const pk=typeof xb.getPublicKey==="function"?await xb.getPublicKey():null;
  const addr=typeof pk==="string"?pk:(pk?.publicKey||pk?.address);
  if(!addr)throw new Error("xBull did not return an account.");
  walletAddr=addr;walletKind="xbull";walletNetwork=null;
  return true;
}
async function connectInjected(id){
  const envs=detectWalletEnvironments(window,navigator.userAgent||"");
  const gname=(envs[id].globals||[])[0];
  const cand=gname?window[gname]:null;
  const api=normalizeFreighterApi(cand)||adaptWalletProvider(cand);
  if(!api)return false;
  let access=null;try{access=await api.requestAccess()}catch(e){if(isUserRejection(e))throw e;return false}
  if(!access||access.error||!access.address)return false;
  injectedProvider=api;walletAddr=access.address;walletKind=id;walletNetwork="TESTNET";
  return true;
}
async function connectRabet(){
  const rb=window.rabet;
  if(!rb||typeof rb.connect!=="function")throw new Error("Rabet detected but connect API unavailable — signing via Varial/xBull/Albedo in this MVP.");
  const res=await rb.connect();
  const addr=typeof res==="string"?res:(res?.publicKey||res?.address);
  if(!addr)throw new Error("Rabet did not return an account.");
  walletAddr=addr;walletKind="rabet";walletNetwork=null;
  return true;
}
/* ---------- v13: persistent wallet session (public info only, never keys) ---------- */
function saveWalletSession(){
  try{const sess=serializeWalletSession({mode,walletKind,address:walletAddr,network:walletNetwork});
    if(sess)localStorage.setItem(WALLET_SESSION_KEY,JSON.stringify(sess));
    else localStorage.removeItem(WALLET_SESSION_KEY)}catch(e){}
}
function clearWalletSession(){try{localStorage.removeItem(WALLET_SESSION_KEY)}catch(e){}pendingReconnect=null}
async function reconnectWalletSession(){
  let sess=null;try{sess=parseWalletSession(localStorage.getItem(WALLET_SESSION_KEY))}catch(e){}
  if(!sess)return;
  // Freighter detection needs the API check before planning.
  const detected=detectWallets(window,navigator.userAgent||"");
  if(sess.walletKind==="freighter"&&!detected.freighter){
    const f=await loadFreighter();
    if(f){try{const c=await f.isConnected();detected.freighter=!!(c&&c.isConnected)}catch(e){}}
  }
  const plan=reconnectPlan(sess,detected);
  if(plan.action==="none")return;
  if(plan.action==="offer-demo-resume"){pendingReconnect={...sess,plan};render();return}
  if(plan.action==="prompt"){pendingReconnect={...sess,plan};render();
    toast("Saved "+sess.walletKind+" session found ("+headerAddr(sess.address)+"), but the wallet is not detected. Open/install it, then tap Reconnect.",true);return}
  reconnecting=true;render();
  try{
    if(plan.action==="verify"&&sess.walletKind==="freighter"){
      const ok=await connectFreighter();
      if(!ok){clearWalletSession();toast("Saved wallet session expired — connect again when ready.");return}
    }else if(plan.action==="verify"&&sess.walletKind==="xbull"){
      const xb=window.xBullSDK;
      let addr=null;
      try{const pk=typeof xb.getPublicKey==="function"?await xb.getPublicKey():null;addr=typeof pk==="string"?pk:(pk?.publicKey||pk?.address)}catch(e){}
      if(addr){walletAddr=addr;walletKind="xbull";walletNetwork=null}
      else{pendingReconnect={...sess,plan:{action:"prompt",reason:"Tap Reconnect to approve xBull again."}};return}
    }else if(sess.walletKind==="walletconnect"){ // v21: restore live WC session for signing
      const provider=await initWalletConnect().catch(()=>null);
      const existing=provider&&provider.session;
      const addr=existing?.namespaces?.stellar?.accounts?.length?(existing.namespaces.stellar.accounts[0]||"").split(":").pop():null;
      if(existing&&isStellarAddress(addr)){wcSession=existing;walletAddr=addr;walletKind="walletconnect";walletNetwork="TESTNET"}
      else{pendingReconnect={...sess,plan:{action:"prompt",reason:"Tap Connect and approve in your mobile wallet again (WalletConnect)."}};return}
    }else{ // restore (albedo/rabet): public address only, signing prompts wallet
      walletAddr=sess.address;walletKind=sess.walletKind;walletNetwork=sess.network||"TESTNET";
      if(sess.walletKind==="albedo")loadAlbedo();
    }
    mode="wallet";demoAccounts=[];pendingReconnect=null;saveWalletSession();
    toast("Wallet reconnected ✓ "+headerAddr(walletAddr)+" ("+walletKind+") — no need to pick again.");
  }catch(e){pendingReconnect={...sess,plan:{action:"prompt",reason:friendlyError(e)}}}
  finally{reconnecting=false;render()}
}
function finishConnect(){
  mode="wallet";demoAccounts=[];pendingReconnect=null;saveWalletSession();
  closeWalletModal();
  toast("Wallet connected: "+shortAddr(walletAddr));
  if(parseRoute(location.hash).view!=="app")location.hash=routeHash("app",selectedWsId);
  render();
}
async function onWalletPick(w,btn){
  if(!w)return;
  const platform=platformOf(navigator.userAgent||"");
  // v20: instant feedback — never wait for detection polling before reacting.
  // Demo/Albedo need no detection at all; others get a short probe race.
  if(w.id==="demo"){closeWalletModal();if(parseRoute(location.hash).view!=="app")location.hash="#app";startDemo(btn);return}
  const done=busy(btn,"Connecting "+w.name+"…");
  try{
    if(w.id==="albedo"){if(await connectAlbedo())finishConnect();return}
    const fallbackProbe={envs:detectWalletEnvironments(window,navigator.userAgent||""),apiConnected:null,varial:detectVarialEnvironment(window,navigator.userAgent||"")};
    const probe=await raceTimeout(probeWallets(p=>{updateWalletBadges(p);renderWalletDiag(p)}),700,fallbackProbe);
    const envs=probe.envs,detected=detectWallets(window,navigator.userAgent||"");
    if(probe.apiConnected)detected.freighter=true;
    const act=walletAction(w,!!detected[w.id],platform,envs[w.id]);
    if(act.type==="walletconnect"){
      if(await connectWalletConnect(w.name,w.id)){finishConnect();return}
      renderWalletDiag(probe,walletConnectSetupHtml(w));
      const a=$("diagAlbedo"),d=$("diagDemo");
      if(a)a.onclick=()=>onWalletPick(WALLETS.find(x=>x.id==="albedo"),a);
      if(d)d.onclick=()=>onWalletPick(WALLETS.find(x=>x.id==="demo"),d);
      return;
    }
    if(act.type==="open-app-or-store"||act.type==="open-store"||act.type==="install"){
      renderWalletDiag(probe,"<b>"+esc(w.name)+" not detected in this browser.</b><br>"+
        (platform==="desktop"?"Install the extension, unlock it, reload this page — detection retries automatically.":
         "Opening the app/store. After installing, open OrbitEscrow inside the wallet app or come back and tap Connect — detection retries automatically."));
      toast("Opening "+w.name+" — then come back and connect.");
      if(act.type==="open-app-or-store"){location.href=act.url;setTimeout(()=>{if(!document.hidden)window.open(act.fallback,"_blank","noopener")},1800)}
      else window.open(act.url,"_blank","noopener");
      return;
    }
    let ok=false;
    if(w.id==="freighter")ok=await connectFreighter();
    else if(w.id==="xbull")ok=await connectXBull();
    else if(w.id==="rabet")ok=await connectRabet();
    else if(w.id==="lobstr"||w.id==="hana")ok=await connectInjected(w.id);
    if(ok)finishConnect();
    else{renderWalletDiag(probe,"<b>Couldn't connect "+esc(w.name)+" yet.</b><br>Unlock the wallet, check it's on <b>Testnet</b>, allow popups for this site, then tap "+esc(w.name)+" again. Albedo and Demo Mode work right now.");
      toast(freighterUnavailableMessage(isMobileDevice(),probe.varial),true)}
  }catch(e){toast(friendlyError(e),true)}finally{done()}
}
function updateWalletBadges(probe){
  if(!probe)return;
  const envs=probe.envs;
  WALLETS.forEach(w=>{
    const row=$("walletList")?.querySelector('[data-wallet="'+w.id+'"] .wmeta');if(!row)return;
    const e=envs[w.id];
    const detected=w.id==="freighter"?(e.detected||probe.apiConnected):e.detected;
    const badge=w.id==="albedo"?'<span class="detected">● Web — no install</span>'
      :w.id==="demo"?'<span class="detected">● Free testnet</span>'
      :detected?'<span class="detected">● '+(e.insideApp&&!e.globals.length?"Detected — in-app":"Detected")+'</span>'
      :'<span class="notdetected">○ Not detected</span>';
    const act=walletAction(w,!!detected,platformOf(navigator.userAgent||""),e);
    row.innerHTML=badge+'<span class="waction">'+esc(act.label)+' ›</span>';
  });
}
async function openWalletModal(){
 try{
  $("walletModal").classList.remove("hidden");$("walletModal").classList.add("orbit-open");$("walletModal").style.setProperty("display","grid","important");
  const platform=platformOf(navigator.userAgent||"");
  const envs=detectWalletEnvironments(window,navigator.userAgent||"");
  const detected=detectWallets(window,navigator.userAgent||"");
  $("walletList").innerHTML=WALLETS.map(w=>{
    const act=walletAction(w,!!detected[w.id],platform,envs[w.id]);
    const e=envs[w.id];
    const badge=w.id==="albedo"?'<span class="detected">● Web — no install</span>'
      :w.id==="demo"?'<span class="detected">● Free testnet</span>'
      :detected[w.id]?'<span class="detected">● '+(e.insideApp&&!e.globals.length?"Detected — in-app":"Detected")+'</span>'
      :'<span class="notdetected">○ Checking…</span>';
    return`<button class="walletrow" data-wallet="${w.id}">
      <span class="wicon" style="background:${w.color}">${esc(w.initials)}</span>
      <span><b>${esc(w.name)}</b><small>${esc(w.desc)}</small></span>
      <span class="wmeta">${badge}<span class="waction">${esc(act.label)} ›</span></span>
    </button>`}).join("");
  $("walletList").querySelectorAll("[data-wallet]").forEach(b=>b.onclick=()=>onWalletPick(WALLETS.find(w=>w.id===b.dataset.wallet),b));
  $("walletModal").classList.remove("hidden");
  renderWalletDiag(null);
  // Live detection: poll 0/500/1500/3000ms, badges + diagnostics update.
  probeWallets(p=>{updateWalletBadges(p);renderWalletDiag(p)});
 }catch(e){console.error(e);$("walletModal").classList.remove("hidden");
  if(window.__orbitOpenWalletFallback)window.__orbitOpenWalletFallback();
  toast("Wallet list opened in fallback mode — "+(e&&e.message?e.message:"script error"),true)}
}
function closeWalletModal(){if(window.__orbitCloseWallet)window.__orbitCloseWallet();else $("walletModal").classList.add("hidden")}
async function connectWallet(btn){openWalletModal()}
/* v18: wire Connect immediately, before any later init can throw */
document.querySelectorAll("[data-connect]").forEach(b=>b.onclick=()=>connectWallet(b));
{const cb=$("connectBtn");if(cb)cb.onclick=e=>connectWallet(e.currentTarget);
 const wc=$("walletClose");if(wc)wc.onclick=closeWalletModal;}
window.__orbitAppReady=true;window.__orbitPickWallet=id=>{const w=WALLETS.find(x=>x.id===id);if(w)onWalletPick(w,null)};
/* ---------- Routing: landing / site pages / app dashboard ---------- */
function applyRoute(){
  const r=parseRoute(location.hash);
  const isApp=r.view==="app",isPage=r.view==="page",isProof=r.view==="proof";
  $("landingView").classList.toggle("hidden",isApp||isPage||isProof);
  $("landingView2").classList.toggle("hidden",isApp||isPage||isProof);
  $("appView").classList.toggle("hidden",!isApp);
  const pv=$("proofView");if(pv)pv.classList.toggle("hidden",!isProof);
  if(isProof)renderProof(r.workspaceId,r.taskId);
  if(r.inviteToken)setTimeout(()=>acceptInviteToken(r.inviteToken),300);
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
  if(isApp&&r.workspaceId&&workspaces.some(w=>w.id===r.workspaceId)){selectedWsId=r.workspaceId;save();render()}
  if(isApp||isPage)window.scrollTo({top:0});
  else if(r.anchor&&r.anchor!=="top"){const el=document.getElementById(r.anchor);if(el)el.scrollIntoView()}
  else if(r.anchor==="top")window.scrollTo({top:0});
}
function closeMobileMenu(){const m=$("mobileMenu");if(m)m.classList.add("hidden");const b=$("menuBtn");if(b)b.setAttribute("aria-expanded","false")}
window.addEventListener("hashchange",applyRoute);
async function startDemo(btn){
  const done=busy(btn,"Creating demo workspace…");
  try{
    demoAccounts=[{name:"You (demo)",kp:SDK.Keypair.random()},{name:"Ada — Designer (demo)",kp:SDK.Keypair.random()},{name:"Bola — Copywriter (demo)",kp:SDK.Keypair.random()},{name:"Platform fees (demo)",kp:SDK.Keypair.random()}];
    for(const a of demoAccounts){
      const r=await fetch(`https://friendbot.stellar.org?addr=${a.kp.publicKey()}`);
      if(!r.ok)throw new Error("Friendbot failed ("+r.status+"). Try again in a minute.");
      await r.json();
    }
    mode="demo";walletAddr=null;pendingReconnect=null;saveWalletSession(); // marker only — demo keys never stored
    // Sample workspace so judges immediately see the multi-freelancer model.
    const ws={id:uid("ws"),name:"Website Redesign Project (demo)",description:"Sample workspace — two freelancers, agreed terms, lock each task to see escrow work.",createdAt:Date.now(),owner:demoAccounts[0].kp.publicKey(),
      members:demoAccounts.slice(1).map(a=>({name:a.name,address:a.kp.publicKey(),addedAt:Date.now()})),
      tasks:[
        {id:uid("task"),title:"Logo + landing page design",freelancerName:demoAccounts[1].name,freelancer:demoAccounts[1].kp.publicKey(),payer:demoAccounts[0].kp.publicKey(),amount:"25",deadlineUnix:nowUnix()+3600,description:"Final design files",terms:"Deliver Figma + PNG exports. Claim after delivery.",createdAt:Date.now(),mode:"demo"},
        {id:uid("task"),title:"Website copywriting",freelancerName:demoAccounts[2].name,freelancer:demoAccounts[2].kp.publicKey(),payer:demoAccounts[0].kp.publicKey(),amount:"10",deadlineUnix:nowUnix()+7200,description:"Homepage + about page copy",terms:"Two revision rounds included.",createdAt:Date.now(),mode:"demo"}]};
    workspaces.unshift(ws);selectedWsId=ws.id;save();location.hash=routeHash("app",ws.id);
    toast("Demo workspace ready — you + Ada + Bola funded (1% demo fee goes to the demo platform account). Lock a task escrow below.");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function fundWallet(btn){
  const addr=myAddr(); if(!addr)return toast("Connect a wallet or start Demo Mode first, then use the faucet.",true);
  const done=busy(btn,"Funding…");
  try{const r=await fetch(`https://friendbot.stellar.org?addr=${addr}`);if(!r.ok)throw new Error("Friendbot "+r.status+" — account may already be funded");await r.json();toast("Testnet faucet funded your account ✓ Free XLM added.")}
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
  toast("Workspace report exported ✓")}

/* ---------- Workspace actions ---------- */
function createWorkspace(){
  const v=validateWorkspace({name:$("wsName").value});
  if(!v.ok)return toast(v.error,true);
  const tpl=templateById($("wsTemplate")?.value||"blank");
  const ws={id:uid("ws"),name:v.name,description:$("wsDesc").value.trim()||tpl.description,createdAt:Date.now(),owner:myAddr(),members:[],tasks:tpl.tasks.map(t=>({id:uid("task"),title:t.title,freelancerName:"Assign freelancer",freelancer:"",payer:myAddr(),amount:t.amount,deadlineUnix:nowUnix()+7*86400,description:"",terms:t.terms,createdAt:Date.now(),templateDraft:true}))};
  workspaces.unshift(ws);selectedWsId=ws.id;save();
  $("wsName").value="";$("wsDesc").value="";
  toast("Workspace created ✓ Now invite freelancers into the space.");
  render();
}
function inviteLink(ws,task){
  const data={type:"workspace-invite",workspace:{name:ws.name,description:ws.description||""},inviter:myAddr()||ws.owner||null,
    members:ws.members,task:task?{title:task.title,freelancerName:task.freelancerName,freelancer:task.freelancer,payer:task.payer,amount:task.amount,deadlineUnix:task.deadlineUnix,description:task.description||"",terms:task.terms||"",balanceId:task.balanceId||null,lockTx:task.lockTx||null}:null};
  return location.origin+location.pathname+"?invite="+encodeShare(data)+"#app";
}
function addMember(ws){
  const v=validateMember({name:$("mName").value,address:$("mAddr").value,members:ws.members});
  if(!v.ok)return toast(v.error,true);
  ws.members.push({name:v.name,address:v.address,addedAt:Date.now()});save();
  toast(v.name+" added to workspace ✓ Send them the invite link so they can see their tasks.");
  render();
}
function addTask(ws){
  const sel=$("tFreelancer").value;
  const member=ws.members.find(m=>m.address===sel);
  const freelancer=sel==="custom"?$("tAddr").value.trim():sel;
  const deadlineUnix=Math.floor(new Date($("tDeadline").value).getTime()/1000);
  const payer=myAddr();
  if(!mode)return toast("Connect Freighter or start Demo Mode first — the payer locks the escrow.",true);
  const v=validateTask({amount:$("tAmount").value,freelancer,payer,deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  const task={id:uid("task"),title:$("tTitle").value.trim()||"Freelance task",
    freelancerName:member?member.name:($("tName").value.trim()||"Freelancer"),freelancer,payer,amount:v.amount,deadlineUnix,
    description:$("tDesc").value.trim(),terms:$("tTerms").value.trim(),createdAt:Date.now(),mode};
  if(!member&&isStellarAddress(freelancer))ws.members.push({name:task.freelancerName,address:freelancer,addedAt:Date.now()});
  ws.tasks.unshift(task);save();
  toast("Task agreed in workspace ✓ Lock its escrow when ready — freelancer verifies on-chain before starting.");
  render();
}
function importEscrow(ws){
  const id=$("impId").value.trim(),payer=$("impPayer").value.trim(),freelancer=$("impFreelancer").value.trim()||myAddr();
  if(id.length<20)return toast("Paste the full claimable balance ID.",true);
  if(!isStellarAddress(payer))return toast("Enter the payer's valid Stellar address.",true);
  if(!isStellarAddress(freelancer||""))return toast("Enter the freelancer's valid Stellar address.",true);
  ws.tasks.unshift({id:uid("task"),title:$("impTitle").value.trim()||"Imported escrow",freelancerName:"Freelancer",freelancer,payer,
    amount:$("impAmount").value||"0",deadlineUnix:Math.floor(new Date($("impDeadline").value).getTime()/1000),
    description:"Imported by claimable balance ID — on-chain escrow is the source of truth.",terms:"",balanceId:id,createdAt:Date.now(),mode});
  save();toast("Escrow imported into workspace ✓");render();
}

/* ---------- Escrow actions (per task) ---------- */
async function lockTask(ws,task,btn){
  if(!mode)return toast("Connect Freighter or start Demo Mode to lock funds.",true);
  if(task.balanceId)return toast("Already locked — double-lock prevented. Balance ID is on the task card.",true);
  const payer=myAddr();
  const v=validateTask({amount:task.amount,freelancer:task.freelancer,payer,deadlineUnix:task.deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  const fb=feeBreakdown(v.amount);const recip=feeRecipient();
  const bal=await balanceOf(payer);
  if(bal!==null&&bal<fb.total+1)return toast(`Insufficient balance: you have ${bal} XLM, need ${fb.total} XLM (amount + ${fb.feePercent}% fee) plus account reserve. Fund the account first.`,true);
  const ok=await confirmTx("Confirm: lock task escrow",[["Workspace",ws.name],["Task",task.title],["Agreed amount",fb.amount+" XLM (testnet)"+usdSuffix(fb.amount)],["Platform fee ("+fb.feePercent+"% proposed)",fb.fee+" XLM"+(recip?"":" — shown, not collected until fee address is configured")],["Total you pay",fb.total+" XLM"+usdSuffix(fb.total)],["Freelancer receives",fb.freelancerReceives+" XLM"+usdSuffix(fb.freelancerReceives)],["Payer (you)",shortAddr(payer)],["Freelancer",task.freelancerName+" · "+shortAddr(task.freelancer)],["Claim deadline",new Date(task.deadlineUnix*1000).toLocaleString()],["Network","Stellar Testnet"],["Custody","None — funds go to a claimable balance, never a platform wallet"]]);
  if(!ok)return;
  const done=busy(btn,"Locking on Stellar…");
  try{
    const before=SDK.Claimant.predicateBeforeAbsoluteTime(String(task.deadlineUnix));
    const ops=[SDK.Operation.createClaimableBalance({asset:SDK.Asset.native(),amount:String(fb.amount),claimants:[
      new SDK.Claimant(task.freelancer,before),
      new SDK.Claimant(payer,SDK.Claimant.predicateNot(before))]})];
    if(recip&&fb.fee>0)ops.push(SDK.Operation.payment({destination:recip,asset:SDK.Asset.native(),amount:String(fb.fee)}));
    const tx=await buildTx(payer,ops);
    const result=await signAndSubmit(tx,payer,"Locking task escrow");
    task.payer=payer;task.balanceId=balanceIdFrom(result);task.lockTx=result.hash;
    task.fee=recip?fb.fee:0;task.feePercent=fb.feePercent;task.feeRecipient=recip||null;save();
    recordTx("Locked · "+task.title,result.hash,fb.amount);
    if(recip&&fb.fee>0)recordTx("Platform fee · "+task.title,result.hash,fb.fee);
    toast("Task escrow locked ✓ "+task.freelancerName+" can verify on-chain and claim before the deadline.");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — nothing was locked, no funds moved.":friendlyError(e),!isUserRejection(e))}finally{done();render()}
}
async function settle(ws,task,kind,btn){
  if(task.closedAs)return toast("Already settled ("+task.closedAs+") — double claim/reclaim prevented.",true);
  if(!task.balanceId)return toast("Not locked yet — nothing to settle.",true);
  const isClaim=kind==="claim";
  const signer=isClaim?task.freelancer:task.payer;
  if(mode==="wallet"&&walletAddr!==signer)
    return toast(`This ${isClaim?"claim":"reclaim"} must be signed by ${shortAddr(signer)}. Connect that wallet in Freighter.`,true);
  if(!mode)return toast("Connect Freighter or start Demo Mode first.",true);
  const ok=await confirmTx(isClaim?"Confirm: claim payment":"Confirm: reclaim funds",
    [["Workspace",ws.name],["Task",task.title],["Amount",task.amount+" XLM (testnet)"+usdSuffix(task.amount)],["Signing as",shortAddr(signer)],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,isClaim?"Claiming…":"Reclaiming…");
  try{
    const tx=await buildTx(signer,SDK.Operation.claimClaimableBalance({balanceId:task.balanceId}));
    const result=await signAndSubmit(tx,signer,isClaim?"Claiming payment":"Reclaiming funds");
    task.closedAs=isClaim?"claimed":"reclaimed";task.settleTx=result.hash;save();
    recordTx((isClaim?"Claimed · ":"Reclaimed · ")+task.title,result.hash,task.amount);
    toast(isClaim?"Payment claimed ✓":"Funds reclaimed ✓");
  }catch(e){
    const now=nowUnix();
    toast(isUserRejection(e)?"Cancelled in wallet — nothing was sent.":friendlyError(e)+(isClaim&&now>=task.deadlineUnix?" (Deadline passed — only the payer can reclaim now.)":!isClaim&&now<task.deadlineUnix?" (Expected: payer cannot reclaim before the deadline.)":""),!isUserRejection(e));
  }finally{done();render()}
}


/* ---------- v4 scenarios: refund release, dispute, delete/archive ---------- */
function requestRefund(ws,task){
  task.refundRequested=true;save();render();
  toast("Refund requested. Honest rule: payer cannot cancel a locked escrow before the deadline. "+task.freelancerName+" can press 'Release back to payer', or you reclaim after the deadline.");
}
async function releaseBack(ws,task,btn){
  // Freelancer claims, then pays the payer back. Two signed steps, never
  // platform custody. If step 2 fails, refundOwed keeps a retry button.
  if(mode==="wallet"&&walletAddr!==task.freelancer)return toast("Release must be signed by the freelancer "+shortAddr(task.freelancer)+". Connect that wallet.",true);
  if(!mode)return toast("Connect Freighter or start Demo Mode first.",true);
  const ok=await confirmTx("Confirm: release escrow back to payer",[["Workspace",ws.name],["Task",task.title],["Amount returned",task.amount+" XLM (testnet)"+usdSuffix(task.amount)],["From (freelancer)",shortAddr(task.freelancer)],["To (payer)",shortAddr(task.payer)],["How","Step 1 claim escrow · Step 2 payment to payer"]]);
  if(!ok)return;
  const done=busy(btn,"Releasing…");
  try{
    if(!task.closedAs){
      const tx1=await buildTx(task.freelancer,SDK.Operation.claimClaimableBalance({balanceId:task.balanceId}));
      const r1=await signAndSubmit(tx1,task.freelancer,"Release back · step 1 claim");
      task.closedAs="claimed";task.settleTx=r1.hash;task.refundOwed=true;save();
      recordTx("Claimed for refund · "+task.title,r1.hash,task.amount);
    }
    const tx2=await buildTx(task.freelancer,SDK.Operation.payment({destination:task.payer,asset:SDK.Asset.native(),amount:String(task.amount)}));
    const r2=await signAndSubmit(tx2,task.freelancer,"Release back · step 2 payment");
    task.closedAs="refunded";task.refundOwed=false;task.refundTx=r2.hash;save();
    recordTx("Released back to payer · "+task.title,r2.hash,task.amount);
    toast("Funds released back to payer ✓");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — step not sent."+(task.refundOwed?" Use 'Retry refund payment' to finish step 2.":""):friendlyError(e)+(task.refundOwed?" Escrow was claimed; use 'Retry refund payment' to finish step 2.":""),!isUserRejection(e))}
  finally{done();render()}
}
function toggleDispute(ws,task){
  task.disputed=!task.disputed;save();render();
  toast(task.disputed?"Marked disputed. If parties cannot agree, press 'Appeal to Support' on this task — CS chats with both parties. Funds still follow the deadline rule until parties execute a resolution.":"Dispute flag cleared.");
}
async function deleteWorkspace(ws){
  const chk=canDeleteWorkspace(ws,nowUnix());
  if(!chk.ok){
    const st=closeApprovalState(ws,nowUnix());
    const rows=chk.lockedTasks.map(t=>[t.title,t.amount+" XLM · deadline "+new Date(t.deadlineUnix*1000).toLocaleString()]);
    const ok=await confirmTx("Delete blocked — mutual agreement required",[["Workspace",ws.name],...rows,
      ["Why",chk.reason],
      ["Approvals",st.required.length?st.approvals.length+"/"+st.required.length+" approved":"No affected members"],
      ["Archive instead?","Confirm = archive (hide locally only). Archive does NOT delete anything on-chain; escrows stay claimable/reclaimable and importable by balance ID."]]);
    if(ok){ws.archived=true;save();toast("Workspace archived locally. On-chain escrows untouched.");render()}
    return;
  }
  const ok=await confirmTx("Delete workspace (mutual agreement complete)?",[["Workspace",ws.name],["Tasks",String(ws.tasks.length)],["Locked escrows","None"],["Approvals","All affected members approved closing"],["Effect","Removes this workspace from this browser only. No on-chain funds move."]]);
  if(!ok)return;
  workspaces=workspaces.filter(w=>w.id!==ws.id);
  if(selectedWsId===ws.id)selectedWsId=workspaces[0]?.id||null;
  save();toast("Workspace deleted by mutual agreement ✓");render();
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
  toast(st.allApproved?"All approvals collected ✓ Workspace can be deleted once no escrow is locked.":"Approval recorded ("+st.approvals.length+"/"+st.required.length+").");
  render();
}
function cancelClose(ws){ws.closeProposal=null;save();toast("Close proposal cancelled.");render()}
function removeMember(ws,address){
  const impact=memberRemovalImpact(ws,address,nowUnix());
  if(!confirm(impact.note+"\n\nThey have "+impact.tasks+" task(s), "+impact.locked+" locked. Remove from workspace view?"))return;
  ws.members=ws.members.filter(m=>m.address!==address);save();toast("Member removed from workspace view. Locked escrows unchanged on-chain.");render();
}
function editTask(ws,task){
  const chk=canEditTask(task);if(!chk.ok)return toast(chk.error,true);
  const amt=prompt("New agreed amount (XLM) for '"+task.title+"':",task.amount);if(amt===null)return;
  const v=validateTask({amount:amt,freelancer:task.freelancer,payer:task.payer,deadlineUnix:task.deadlineUnix,nowUnix:nowUnix()});
  if(!v.ok)return toast(v.error,true);
  task.amount=v.amount;save();toast("Task amount updated (not locked yet) ✓");render();
}
function deleteDraftTask(ws,task){
  const chk=canEditTask(task);if(!chk.ok)return toast(chk.error,true);
  if(!confirm("Delete agreed task '"+task.title+"'? No funds are locked for it."))return;
  ws.tasks=ws.tasks.filter(x=>x.id!==task.id);save();toast("Task deleted ✓");render();
}
function duplicateTask(ws,task){
  const copy={...task,id:uid("task"),title:task.title+" (milestone)",balanceId:undefined,lockTx:undefined,settleTx:undefined,closedAs:undefined,fee:undefined,refundRequested:false,refundOwed:false,disputed:false,deadlineUnix:Math.max(task.deadlineUnix,nowUnix()+3600),createdAt:Date.now()};
  ws.tasks.unshift(copy);save();toast("Milestone copy created — edit amount/deadline, then lock separately. Partial payments = multiple milestone tasks.");render();
}


/* ---------- v13: settlement negotiation (split before CS) ---------- */
// Propose a split %, other party accepts / rejects / counter-proposes,
// full history on the task. Accepted split executes honestly: draft =
// agreed amount reduced before locking; locked = freelancer claims then
// pays payer share back (claimable balances cannot split directly).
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
  toast("Settlement proposed 🤝 Freelancer "+a.freelancerPercent+"% ("+a.freelancerAmount+" XLM) / payer "+a.payerPercent+"% ("+a.payerAmount+" XLM). Waiting on the other party to accept, reject, or counter.");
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
    toast("Settlement accepted ✓ "+settlementExecution(task,task.settlement,nowUnix()));
  }else toast("Settlement rejected. Counter-propose a split, or appeal to CS — CS chats with both parties.");
  save();render();
}
async function payPayerShare(ws,task,btn){
  const a=settlementAmounts(task.originalAmount||task.amount,task.settlement.current.freelancerPercent);
  if(!a.ok||a.payerAmount<=0)return toast("No payer share to pay on this settlement.",true);
  if(mode==="wallet"&&walletAddr!==task.freelancer)return toast("Payer share must be paid by the freelancer "+shortAddr(task.freelancer)+". Connect that wallet.",true);
  if(!mode)return toast("Connect Freighter or start Demo Mode first.",true);
  const ok=await confirmTx("Confirm: pay payer settlement share",[["Workspace",ws.name],["Task",task.title],["Payer share",a.payerAmount+" XLM ("+a.payerPercent+"%)"+usdSuffix(a.payerAmount)],["Freelancer keeps",a.freelancerAmount+" XLM ("+a.freelancerPercent+"%)"],["From (freelancer)",shortAddr(task.freelancer)],["To (payer)",shortAddr(task.payer)],["Network","Stellar Testnet"]]);
  if(!ok)return;
  const done=busy(btn,"Paying payer share…");
  try{
    const tx=await buildTx(task.freelancer,SDK.Operation.payment({destination:task.payer,asset:SDK.Asset.native(),amount:String(a.payerAmount)}));
    const r=await signAndSubmit(tx,task.freelancer,"Paying payer settlement share");
    task.settlement.status="executed";task.settlement.paidTx=r.hash;task.settlement.paidAt=Date.now();save();
    recordTx("Settlement payer share · "+task.title,r.hash,a.payerAmount);
    toast("Settlement executed ✓ Payer received "+a.payerAmount+" XLM, freelancer kept "+a.freelancerAmount+" XLM.");
  }catch(e){toast(isUserRejection(e)?"Cancelled in wallet — payer share not sent.":friendlyError(e),!isUserRejection(e))}
  finally{done();render()}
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
      <div class="escrow-top"><div><h4>🤝 Settlement negotiation</h4>
      <p><b>${a.freelancerPercent}% freelancer</b> (${a.freelancerAmount} XLM${usdSuffix(a.freelancerAmount)}) · <b>${a.payerPercent}% payer</b> (${a.payerAmount} XLM${usdSuffix(a.payerAmount)}) of ${a.amount} XLM</p>
      <p>Proposed by ${esc(cur.byName||partyName(ws,task,cur.by))}${cur.note?" — “"+esc(cur.note)+"”":""}</p></div>
      <span class="badge settle-${st.status}">${settlementStatusLabel(st.status)}</span></div>
      <div class="settlebar" aria-hidden="true"><i style="width:${a.freelancerPercent}%"></i></div>
      ${st.status==="accepted"||st.status==="executed"?`<p class="formnote">${esc(settlementExecution(task,st,now))}</p>`:""}
      <details class="settlehistory"><summary>Status history (${st.history.length})</summary>
      ${st.history.map(h=>`<p>• ${new Date(h.at).toLocaleString()} — <b>${esc(h.action)}</b> by ${esc(h.byName||"Party")}: ${h.freelancerPercent}% / ${h.payerPercent}%${h.note?" — “"+esc(h.note)+"”":""}</p>`).join("")}</details>
      ${st.paidTx?`<p>Payer share tx: <a href="${explorerTx(st.paidTx)}" target="_blank" rel="noopener">${st.paidTx.slice(0,16)}… ↗</a></p>`:""}
      <div class="actions">
      ${st.status==="pending"&&mode!=="demo"&&canRespond?`<button class="btn primary small" data-settle-accept="${task.id}">✓ Accept split</button><button class="btn ghost small" data-settle-reject="${task.id}">Reject</button><button class="btn ghost small" data-settle-counter="${task.id}">↔ Counter-propose</button>`:""}
      ${st.status==="pending"&&mode==="demo"?`<button class="btn primary small" data-settle-accept-sim="${task.id}">✓ Simulate ${esc(partyName(ws,task,otherAddr))} accepts (demo)</button><button class="btn ghost small" data-settle-reject-sim="${task.id}">Simulate reject (demo)</button><button class="btn ghost small" data-settle-counter="${task.id}">↔ Counter-propose</button>`:""}
      ${st.status==="pending"&&mode==="wallet"&&!canRespond?`<span class="formnote">Waiting on the other party — they accept, reject, or counter-propose from their wallet.</span>`:""}
      ${st.status==="accepted"&&a.payerAmount>0&&(task.closedAs==="claimed"||task.refundOwed)?`<button class="btn primary small" data-settle-pay="${task.id}">💸 Pay payer share (${a.payerAmount} XLM)</button>`:""}
      ${st.status==="accepted"&&a.payerAmount>0&&s==="locked"?`<span class="formnote">Execute: freelancer claims above, then “Pay payer share” appears here.</span>`:""}
      ${st.status==="rejected"?`<button class="btn ghost small" data-settle-open="${task.id}">🤝 Propose a new split</button>`:""}
      </div></div>`;
  }
  if(formOpen){
    const startPct=cur?cur.freelancerPercent:70;
    html+=`<div class="settlement form" id="settle-${task.id}">
      <h4>🤝 ${st?.status==="pending"?"Counter-propose a split":"Propose a settlement split"}</h4>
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
// with their own signatures. CS cannot unilaterally move claimable-balance
// funds in this MVP (non-custodial). Demo Mode has a labelled demo CS
// responder; wallet mode records locally + export appeal pack for support.
let appealDraftTaskId=null;
function appealButtonLabel(ws,task){const a=task?appealForTask(ws,task.id):null;return a?"⚖️ Appeal open ("+appealStatusLabel(a.status)+")":"⚖️ Appeal to Support"}
function openAppealForm(ws,task){
  appealDraftTaskId=task?task.id:null;render();
  const el=$("appealSection");if(el)el.scrollIntoView({behavior:"smooth"});
  const sel=$("apTask");if(sel)sel.value=task?task.id:"";
  if(task&&task.disputed)$("apCategory").value="dispute";
  if(task&&task.refundRequested)$("apCategory").value="refund-refused";
  toast("🤝 "+SETTLEMENT_REMINDER+" Appeal form is ready below if you still want CS.");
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
  toast(mode==="demo"?"Appeal sent to CS ✓ Demo CS will reply in the thread below (labelled demo).":"Appeal recorded ✓ Export the appeal pack and send it to support"+(SUPPORT_CONTACT?" ("+SUPPORT_CONTACT+")":"")+" — CS chats with both parties.");
  render();
  const el=$("appealSection");if(el)el.scrollIntoView({behavior:"smooth"});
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
    "open":"Hello, this is OrbitEscrow Support (DEMO CS — simulated for the hackathon demo). We have your appeal"+(task?" about '"+task.title+"' ("+task.amount+" XLM)":"")+". We will chat with BOTH parties here. Other party: please reply with your side and any delivery proof. Honest note: we cannot move escrowed funds ourselves — once we agree a resolution, you execute it with your own signatures.",
    "reviewing":"Thanks for the details (DEMO CS). Reviewing both sides against the agreed terms"+(task&&task.terms?": \""+task.terms+"\"":"")+". If you can agree between yourselves, tell us and we will record it. Otherwise we will propose a resolution below.",
    "waiting":"Still waiting on the other party to reply (DEMO CS). Parties: add anything else in this thread.",
    "resolved":"This appeal is resolved (DEMO CS). Execute the recorded resolution with your own signatures — see the execution note.",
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
  const v=validateResolution({action,note});
  if(!v.ok)return toast(v.error,true);
  const task=appeal.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  appeal.resolution={action:v.action,note:v.note,by:mode==="demo"?"CS (demo decision)":"CS decision recorded from support chat",at:Date.now()};
  appeal.status="resolved";appeal.updatedAt=Date.now();
  appeal.messages.push({id:uid("msg"),from:"cs",author:mode==="demo"?"OrbitEscrow Support (demo)":"OrbitEscrow Support (recorded)",
    text:"Resolution recorded: "+RESOLUTION_ACTIONS[v.action]+". "+v.note+" Execution: "+resolutionExecution(v.action,task),at:Date.now(),demo:mode==="demo"});
  // Split / extend create follow-up draft tasks to lock separately.
  if((v.action==="split"||v.action==="extend")&&task){
    const copy={...task,id:uid("task"),title:task.title+(v.action==="split"?" (split — CS resolution)":" (extended — CS resolution)"),
      balanceId:undefined,lockTx:undefined,settleTx:undefined,closedAs:undefined,fee:undefined,refundRequested:false,refundOwed:false,disputed:false,
      deadlineUnix:nowUnix()+(v.action==="extend"?7*86400:3600),createdAt:Date.now(),
      terms:(task.terms?task.terms+" ":"")+"CS resolution: "+v.note};
    ws.tasks.unshift(copy);
  }
  if(v.action==="close-workspace"){
    ws.csCloseDecision={appealId:appeal.id,note:v.note,at:Date.now()};
  }
  save();render();
  toast("CS resolution recorded ✓ Parties now execute it: "+resolutionExecution(v.action,task));
}
function appealCard(ws,appeal){
  const task=appeal.taskId?ws.tasks.find(x=>x.id===appeal.taskId):null;
  return`<div class="appeal">
    <div class="escrow-top"><div><h4>⚖️ ${esc(APPEAL_CATEGORIES[appeal.category]||appeal.category)}</h4>
    <p>${appeal.taskTitle?"Task: "+esc(appeal.taskTitle)+(task?" · "+esc(task.amount)+" XLM":""):"Whole workspace"} · opened by ${esc(appeal.openedByName||shortAddr(appeal.openedBy))} · ${new Date(appeal.createdAt).toLocaleString()}</p>
    <p>Desired outcome: ${esc(APPEAL_OUTCOMES[appeal.desiredOutcome]||appeal.desiredOutcome)}</p></div>
    <span class="badge appeal-${appeal.status}">${appealStatusLabel(appeal.status)}</span></div>
    <div class="thread">${appeal.messages.map(m=>`<div class="msg ${m.from}"><b>${m.from==="cs"?"🛟":"👤"} ${esc(m.author||"")}</b><span>${new Date(m.at).toLocaleString()}</span><p>${esc(m.text)}</p></div>`).join("")}</div>
    ${appeal.resolution?`<div class="note" style="margin-top:10px"><b>CS resolution:</b> ${esc(RESOLUTION_ACTIONS[appeal.resolution.action]||appeal.resolution.action)} — ${esc(appeal.resolution.note)}<br><b>Execute it:</b> ${esc(resolutionExecution(appeal.resolution.action,task))}</div>`:""}
    <label>Message CS / both parties</label>
    <textarea id="apMsg-${appeal.id}" rows="2" placeholder="Reply in the support thread — CS chats with both parties here."></textarea>
    <div class="actions">
      <button class="btn primary small" data-ap-send="${appeal.id}">Send message</button>
      ${mode==="demo"?`<button class="btn ghost small" data-ap-democs="${appeal.id}">🛟 Simulate CS reply (demo)</button>`:""}
      <button class="btn ghost small" data-ap-export="${appeal.id}">📋 Export appeal pack${SUPPORT_CONTACT?" for "+esc(SUPPORT_CONTACT):" for support"}</button>
    </div>
    <label>CS status ${mode==="demo"?"(demo CS controls)":"(record status from support chat)"}</label>
    <div class="actions">
      ${Object.keys(APPEAL_STATUSES).filter(st=>st!==appeal.status&&st!=="resolved").map(st=>`<button class="btn ghost small" data-ap-status="${appeal.id}:${st}">${appealStatusLabel(st)}</button>`).join("")}
    </div>
    ${appeal.status!=="resolved"?`
    <label>Record CS resolution ${mode==="demo"?"(demo decision)":"(after CS chats with both parties)"}</label>
    <select id="apResAction-${appeal.id}">${Object.entries(RESOLUTION_ACTIONS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <textarea id="apResNote-${appeal.id}" rows="2" placeholder="What did CS decide after hearing both parties? e.g. Both agreed: freelancer releases 10 XLM back, keeps 15 for work done."></textarea>
    <p class="formnote">Honest limit: CS cannot unilaterally move claimable-balance funds in this MVP. The resolution is recorded here and executed by the parties' own signatures. Soroban arbitration escrow (CS/arbitrator co-signer) is the roadmap.</p>
    <button class="btn primary formbtn" data-ap-resolve="${appeal.id}">Record CS resolution</button>`:""}
  </div>`;
}
function appealsSection(ws){
  const appeals=ws.appeals||[];
  const taskOpts=ws.tasks.map(t=>`<option value="${t.id}" ${appealDraftTaskId===t.id?"selected":""}>${esc(t.title)} · ${esc(t.amount)} XLM</option>`).join("");
  return`<h3 class="txh" id="appealSection">⚖️ Appeals &amp; Customer Support ${openAppeals(ws).length?`(${openAppeals(ws).length} open)`:""}</h3>
    <div class="note settle-reminder">🤝 <b>${SETTLEMENT_REMINDER}</b>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
      <button class="btn primary small" id="settleReminderBtn">🤝 Propose a split</button>
      <span class="formnote" style="align-self:center">…or appeal to CS below — your choice, appeal is never blocked.</span></div></div>
    <p class="formnote">Parties not agreeing — close blocked, dispute, refund refused, claim dispute? <b>Appeal to Customer Support.</b> CS chats with <b>both parties</b> in the support thread and records a resolution. ${mode==="demo"?"Demo Mode includes a clearly labelled demo CS responder so judges can see the full flow.":"Messages are recorded here; export the appeal pack and send it to support"+(SUPPORT_CONTACT?" ("+esc(SUPPORT_CONTACT)+")":"")+", then record CS replies/decisions back in the thread."} CS cannot unilaterally move escrowed funds in this MVP — resolutions are executed by the parties' signatures (Soroban arbitration co-signer is roadmap).</p>
    ${appeals.length?`<div class="escrows">${appeals.map(a=>appealCard(ws,a)).join("")}</div>`:`<div class="empty">No appeals in this workspace. If parties cannot agree, open one below.</div>`}
    <h3 class="txh">＋ Appeal to Support</h3>
    <label>About</label>
    <select id="apTask"><option value="">Whole workspace (e.g. close blocked)</option>${taskOpts}</select>
    <label>Disagreement type</label>
    <select id="apCategory">${Object.entries(APPEAL_CATEGORIES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <label>Your side — what happened?</label>
    <textarea id="apDesc" rows="3" placeholder="Explain clearly. CS will ask the other party for their side in the same thread."></textarea>
    <label>Outcome you are asking CS for</label>
    <select id="apOutcome">${Object.entries(APPEAL_OUTCOMES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select>
    <button class="btn primary formbtn" id="submitAppealBtn">⚖️ Send appeal to Customer Support</button>`;
}



/* ---------- Network selector ---------- */
function renderNetwork(){
  const ns=networkState(walletNetwork,mode);
  document.querySelectorAll("[data-network-btn]").forEach(b=>{
    b.classList.toggle("warn",ns.wrongNetwork);
    b.setAttribute("aria-label",ns.wrongNetwork?`Network warning: wallet on ${ns.walletNetwork}, app on Stellar Testnet. Open network selector`:"Network: Stellar Testnet active. Open network selector");
    const full=b.querySelector(".net-full"),short=b.querySelector(".net-short");
    if(full)full.textContent=ns.wrongNetwork?"Testnet ⚠":"Stellar Testnet";
    if(short)short.textContent=ns.wrongNetwork?"Testnet ⚠":"Testnet";
  });
  const warn=$("networkWarning");
  if(warn){
    warn.classList.toggle("hidden",!ns.wrongNetwork);
    if(ns.wrongNetwork)warn.innerHTML=`<b>⚠️ Wrong network — wallet is on ${esc(ns.walletNetwork)}</b><span>${esc(ns.warning)} ${esc(ns.instructions)}</span><button type="button" class="btn ghost small" data-network-btn>How to switch</button>`;
  }
  return ns;
}
async function refreshWalletNetwork(){
  if(mode==="wallet"&&walletKind==="freighter"&&freighter&&typeof freighter.getNetwork==="function"){
    try{const net=await freighter.getNetwork();if(net&&net.network)walletNetwork=net.network}catch(e){}
  }
  renderNetwork();
}
async function openNetworkModal(){
  await refreshWalletNetwork();
  const ns=networkState(walletNetwork,mode);
  $("networkList").innerHTML=NETWORKS.map(n=>`
    <div class="netrow ${n.active?"active":"disabled"}" ${n.comingSoon?'aria-disabled="true"':""}>
      <span class="netdot ${n.active?"on":"off"}"></span>
      <span class="netmeta"><b>${esc(n.name)}</b><small>${esc(n.note)}</small>
      <small class="netpass">${esc(n.passphrase)}</small></span>
      <span class="wmeta">${n.active?'<span class="detected">● Active</span>':'<span class="notdetected">Coming soon</span>'}
      <button type="button" class="btn ghost small netcopy" data-copy-pass="${esc(n.passphrase)}" aria-label="Copy ${esc(n.name)} passphrase">Copy passphrase</button></span>
    </div>`).join("");
  $("networkModalWarning").innerHTML=ns.wrongNetwork?
    `<div class="netwarning"><b>⚠️ Wrong network — wallet is on ${esc(ns.walletNetwork)}</b><span>${esc(ns.warning)}</span><span>${esc(ns.instructions)}</span></div>`:"";
  $("networkModal").classList.remove("hidden");
}
function closeNetworkModal(){$("networkModal").classList.add("hidden")}

/* ---------- Connected wallet header (nav + dashboard) ---------- */
function disconnectWallet(){
  const wasDemo=mode==="demo";
  mode=null;walletAddr=null;walletKind=null;walletNetwork=null;demoAccounts=[];
  clearWalletSession(); // v13: disconnect forgets the saved session
  toast(wasDemo?"Exited Demo Mode. Workspaces stay saved in this browser.":"Wallet disconnected. Workspaces stay saved in this browser.");
  render();
}
function walletPillHTML(st,extra=""){
  const initial=st.demo?"🧪":esc((st.fullAddress||"G").slice(0,1));
  return`<button type="button" class="walletpill ${extra}" data-copy-addr="${esc(st.fullAddress)}" title="Copy full address: ${esc(st.fullAddress)}" aria-label="Connected ${st.demo?"demo account":"wallet"} ${esc(st.label)}. Tap to copy full address"><span class="wp-avatar" aria-hidden="true">${initial}</span><span class="wp-dot" aria-hidden="true"></span><span class="wp-addr">${esc(st.label)}</span><span class="wp-copy" aria-hidden="true">⧉</span></button>`;
}
function disconnectBtnHTML(st,extra=""){
  return`<button type="button" class="btn danger-ghost small disconnect-btn ${extra}" data-disconnect aria-label="${esc(st.actionLabel)}"><span class="disc-full">${esc(st.actionLabel)}</span><span class="disc-icon" aria-hidden="true">⏻</span></button>`;
}
function renderWalletHeader(){
  renderNetwork();
  const st=headerState(mode,myAddr());
  const nav=$("navWallet");
  if(nav){
    nav.innerHTML=st.connected?walletPillHTML(st)+disconnectBtnHTML(st)
      :reconnecting?`<button class="btn primary small" disabled aria-busy="true"><span class="spinner"></span>Reconnecting wallet…</button>`
      :`<button class="btn primary small" data-connect>Connect Wallet</button>`;
    const cb=nav.querySelector("[data-connect]");if(cb)cb.onclick=()=>connectWallet(cb);
  }
  // Dashboard connect bar: Connect button becomes the address pill,
  // existing Disconnect button sits right after it.
  const connectBtn=$("connectBtn"),demoBtn=$("demoBtn"),disc=$("disconnectBtn");
  if(connectBtn){
    if(st.connected){
      connectBtn.outerHTML=walletPillHTML(st,"dashpill").replace('class="walletpill','id="connectBtn" class="walletpill');
    }else if(connectBtn.classList.contains("walletpill")){
      connectBtn.outerHTML=`<button class="btn primary" id="connectBtn">🔐 Connect Wallet</button>`;
      $("connectBtn").onclick=e=>connectWallet(e.currentTarget);
    }
  }
  if(demoBtn)demoBtn.classList.toggle("hidden",st.connected);
  if(disc){disc.classList.toggle("hidden",!st.connected);
    if(st.connected)disc.innerHTML=`<span class="disc-full">${esc(st.actionLabel)}</span><span class="disc-icon" aria-hidden="true">⏻</span>`;
    disc.setAttribute("aria-label",st.actionLabel||"Disconnect");}
  // Landing hero / CTA connect buttons reflect state too.
  document.querySelectorAll("[data-connect]").forEach(b=>{
    if(b.closest("#navWallet"))return;
    b.textContent=st.connected?`✓ ${st.label} — Open Dashboard`:"Connect Wallet";
    b.onclick=()=>{if(headerState(mode,myAddr()).connected)location.hash="#app";else connectWallet(b)};
  });
  return st;
}

/* ---------- Render ---------- */
async function renderAccount(){
  const el=$("accountCard");
  const st=renderWalletHeader();
  if(!mode&&pendingReconnect){
    const pr=pendingReconnect;
    $("modeLabel").textContent=reconnecting?"Reconnecting your saved wallet session…":"Saved session found — reconnect in one tap.";
    el.innerHTML=pr.mode==="demo"
      ?`<b>Demo was active last visit</b><span>Demo keys are never stored, so resuming creates fresh throwaway accounts. Your workspaces stay saved.</span>
        <button class="btn primary small" id="resumeDemoBtn">🧪 Resume Demo (fresh accounts)</button>
        <button class="btn ghost small" id="forgetSessionBtn">Forget saved session</button>`
      :`<b>Saved ${esc(pr.walletKind)} session</b><span>${esc(headerAddr(pr.address))} · Stellar ${esc(pr.network||"TESTNET")}</span>
        <span>${esc(pr.plan?.reason||"Reconnect without picking your wallet again.")}</span>
        <button class="btn primary small" id="reconnectBtn">🔐 Reconnect ${esc(pr.walletKind)}</button>
        <button class="btn ghost small" id="forgetSessionBtn">Forget saved session</button>`;
    const rb=$("reconnectBtn");if(rb)rb.onclick=async()=>{const w=WALLETS.find(x=>x.id===pr.walletKind);if(w)onWalletPick(w,rb)};
    const rd=$("resumeDemoBtn");if(rd)rd.onclick=()=>startDemo(rd);
    const fb=$("forgetSessionBtn");if(fb)fb.onclick=()=>{clearWalletSession();render();toast("Saved session forgotten ✓")};
    $("fundBtn").classList.add("hidden");return;
  }
  if(!mode){el.innerHTML=reconnecting?"<b>Reconnecting wallet…</b><span>Checking your saved session — signing still happens in your wallet.</span>":"<b>Not connected</b><span>Connect a wallet or start Demo Mode</span>";$("modeLabel").textContent="Not connected — choose wallet or demo.";$("fundBtn").classList.add("hidden");return}
  if(mode==="wallet"){
    $("modeLabel").textContent="🔐 Wallet Mode ("+(walletKind||"wallet")+") — you sign every transaction in your wallet.";
    el.innerHTML=`<b>Wallet connected</b><div class="sidewallet">${walletPillHTML(st)}${disconnectBtnHTML(st)}</div><button type="button" class="netpill netbtn sidenet" data-network-btn aria-haspopup="dialog"><span class="netdot"></span><span class="net-full">Stellar Testnet</span><span class="net-short">Testnet</span><span class="net-chev" aria-hidden="true">▾</span></button><span>${esc(walletAddr)}</span><span id="bal">Balance: loading…</span>`;
    renderNetwork();
    const b=await balanceOf(walletAddr);
    const balEl=$("bal");if(balEl)balEl.textContent=b===null?"Balance: account not funded on testnet yet":`Balance: ${b.toLocaleString()} XLM (testnet)${usdSuffix(b)}`;
    $("fundBtn").classList.remove("hidden");
  }else{
    $("modeLabel").textContent="🧪 Demo Mode — sample workspace, free testnet XLM, no wallet needed.";
    $("fundBtn").classList.remove("hidden");
    el.innerHTML=`<b>Demo Mode</b><div class="sidewallet">${walletPillHTML(st)}${disconnectBtnHTML(st)}</div><button type="button" class="netpill netbtn sidenet" data-network-btn aria-haspopup="dialog"><span class="netdot"></span><span class="net-full">Stellar Testnet</span><span class="net-short">Testnet</span><span class="net-chev" aria-hidden="true">▾</span></button><span>Demo accounts (browser only)</span>`+demoAccounts.map(a=>`<span>${esc(a.name)}: ${esc(shortAddr(a.kp.publicKey()))}</span>`).join("<br>");
    renderNetwork();
  }
}
function defaultDeadline(mins=60){const d=new Date(Date.now()+mins*60000);d.setSeconds(0,0);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
let dashQuery="",dashFilter="all",overviewAnimated=false;
function renderOverview(){
  const t=dashboardTotals(workspaces,nowUnix());
  const cards=[["🔒 Locked now",t.locked,"XLM","locked"],["💸 Claimed",t.claimed,"XLM","claimed"],
   ["↩ Reclaimable",t.reclaimable,"XLM","reclaimable"],["🧾 Fees paid",t.fees,"XLM","fees"],
   ["🗂 Workspaces",t.workspaces,"","workspaces"],["👥 Members",t.members,"","members"],
   ["🧾 Tasks",t.tasks,"","tasks"],["⚖️ Open appeals",t.openAppeals,"","appeals"]];
  $("overviewCards").innerHTML=cards.map(([label,val,unit])=>`<div class="ovcard"><span>${label}</span><b><span data-ov="${val}">${val}</span>${unit?" <small>"+unit+"</small>":""}</b>${unit?`<small class="usdeq">${esc(usd(val))}</small>`:""}</div>`).join("");
  if(!overviewAnimated){overviewAnimated=true;
    $("overviewCards").querySelectorAll("[data-ov]").forEach(el=>{el.dataset.count=el.dataset.ov;countUp(el)})}
}
function renderWsList(){
  const el=$("wsList"),now=nowUnix(),sel=selectedWs();
  if(!workspaces.length){el.innerHTML=`<div class="empty">No workspaces yet.<br>Create your first project space below, or start Demo Mode for a sample workspace.</div>`;return}
  const wsStatus=["active","archived","appeals"].includes(dashFilter)?dashFilter:"all";
  const visible=filterWorkspaces(workspaces,dashQuery,wsStatus,now);
  if(!visible.length){el.innerHTML=`<div class="empty">No workspaces match “${esc(dashQuery)}” / filter.<br>Clear search to see all ${workspaces.length} workspace(s).</div>`;return}
  el.innerHTML=visible.map(ws=>{const t=workspaceTotals(ws,now);return`
    <button class="wscard ${sel&&ws.id===sel.id?"active":""}" data-ws="${ws.id}">
      <b>${ws.archived?"📦":"🗂"} ${esc(ws.name)}${ws.archived?" (archived)":""}</b>
      <span>${t.members} freelancer${t.members===1?"":"s"} · ${t.tasks} task${t.tasks===1?"":"s"} · ${t.locked+t.reclaimable} XLM locked${usdSuffix(t.locked+t.reclaimable)} · ${t.claimed} claimed</span>
    </button>`}).join("");
  el.querySelectorAll("[data-ws]").forEach(b=>b.onclick=()=>{selectedWsId=b.dataset.ws;save();location.hash=routeHash("app",selectedWsId);render()});
}
function taskCard(ws,task,now){
  const s=statusFor(task,now);
  return`<div class="escrow"><div class="escrow-top"><div><h4>${esc(task.title)}</h4><div class="amt">${esc(task.amount)} XLM <small class="usdeq">${esc(usd(task.amount))}</small></div></div><span class="badge ${s}">${statusLabel(s)}</span></div>
    <p>👤 ${esc(task.freelancerName)} · ${esc(shortAddr(task.freelancer))} &nbsp;·&nbsp; Payer ${esc(shortAddr(task.payer))}</p>
    <p>Deadline: ${new Date(task.deadlineUnix*1000).toLocaleString()} · <b>${countdown(task.deadlineUnix,now)}</b></p>
    ${task.description?`<p>${esc(task.description)}</p>`:""}
    ${task.terms?`<p>📜 Agreed terms: ${esc(task.terms)}</p>`:""}
    ${task.lockTx?`<p>Lock tx: <a href="${explorerTx(task.lockTx)}" target="_blank" rel="noopener">${task.lockTx.slice(0,16)}… ↗</a></p>`:""}
    ${task.settleTx?`<p>Settlement tx: <a href="${explorerTx(task.settleTx)}" target="_blank" rel="noopener">${task.settleTx.slice(0,16)}… ↗</a></p>`:""}
    ${task.fee?`<p>Platform fee paid: ${esc(task.fee)} XLM (${esc(task.feePercent)}%)</p>`:""}
    ${task.refundRequested&&!task.closedAs?`<p>↩ Refund requested by payer — freelancer may release it back, or payer reclaims after deadline.</p>`:""}
    ${task.disputed?`<p>⚖️ Disputed — funds follow the deadline rule; Soroban approval/arbitration is roadmap, no fake resolution.</p>`:""}
    ${task.refundOwed?`<p>⚠️ Escrow claimed, refund payment still owed to payer.</p>`:""}
    ${(task.deliverables||[]).length?`<p>📦 Deliverables: ${task.deliverables.map(d=>`<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)} ↗</a>`).join(" · ")}</p>`:""}
    ${(task.ratings||[]).length?`<p>${esc(reputationSummary(task.ratings).label)} — ${(task.ratings).map(r=>esc(r.review||"")).filter(Boolean).join(" · ")}</p>`:""}
    <div class="actions">
      ${s==="draft"?`<button class="btn primary small" data-lock="${task.id}">🔒 Lock ${esc(task.amount)} XLM escrow</button>`:""}
      ${s==="locked"?`<button class="btn primary small" data-claim="${task.id}">💸 Freelancer claims</button>`:""}
      ${s==="locked"||s==="reclaimable"?`<button class="btn ghost small" data-reclaim="${task.id}">↩ Payer reclaims</button>`:""}
      ${s==="draft"?`<button class="btn ghost small" data-edit-task="${task.id}">✏️ Edit amount</button><button class="btn ghost small" data-delete-task="${task.id}">Delete task</button>`:""}
      ${s==="locked"?`<button class="btn ghost small" data-refund-req="${task.id}">↩ Request refund</button><button class="btn ghost small" data-release="${task.id}">Release back to payer</button>`:""}
      ${task.refundOwed?`<button class="btn primary small" data-release="${task.id}">Retry refund payment</button>`:""}
      ${s==="locked"||s==="reclaimable"?`<button class="btn ghost small" data-dispute="${task.id}">${task.disputed?"Clear dispute":"⚖️ Mark dispute"}</button>`:""}
      ${!task.settlement||task.settlement.status==="rejected"?`<button class="btn ghost small" data-settle-open="${task.id}">🤝 Propose settlement split</button>`:""}
      <button class="btn ghost small" data-duplicate="${task.id}">＋ Milestone copy</button>
      <button class="btn ghost small" data-appeal-task="${task.id}">${appealButtonLabel(ws,task)}</button>
      <button class="btn ghost small" data-invite-task="${task.id}">🔗 Invite link</button>
      ${task.balanceId?`<button class="btn ghost small" data-copy="${esc(task.balanceId)}">Copy balance ID</button>`:""}
      <button class="btn ghost small" data-deliverable="${task.id}">📦 Add deliverable link</button>
      ${task.closedAs==="claimed"?`<button class="btn ghost small" data-rate="${task.id}">★ Rate freelancer</button>`:""}
      <button class="btn ghost small" data-proof="${task.id}">🌐 Public proof link</button>
    </div>${settlementSection(ws,task,now)}</div>`;
}
function renderDetail(){
  const el=$("wsDetail"),ws=selectedWs(),now=nowUnix();
  if(!ws){el.innerHTML=`<h3>Workspace</h3><div class="empty">Create a workspace on the left, or start Demo Mode to see a sample project with two freelancers.</div>`;return}
  const t=workspaceTotals(ws,now);
  const memberOpts=ws.members.map(m=>`<option value="${esc(m.address)}">${esc(m.name)} · ${esc(shortAddr(m.address))}</option>`).join("");
  el.innerHTML=`
    <div class="panelhead"><h3>${ws.archived?"📦":"🗂"} ${esc(ws.name)}${ws.archived?" (archived)":""}</h3><span><button class="btn ghost small" id="inviteWsBtn">🔗 Invite link</button> <button class="btn ghost small" id="archiveWsBtn">${ws.archived?"Unarchive":"Archive"}</button> <button class="btn danger-ghost small" id="deleteWsBtn">Delete workspace</button></span></div>
    ${ws.description?`<p class="formnote" style="font-size:15px">${esc(ws.description)}</p>`:""}
    <h3 class="txh">💰 Workspace budget — non-custodial space vault</h3>
    <p class="formnote">There is deliberately <b>no platform/space wallet holding your money</b> — that would be custody, trust and regulation risk. "Funding the workspace" means locking each task into its own claimable balance. This vault view adds them up; only the freelancer (before deadline) or payer (after) can move each escrow.</p>
    <div class="totals">
      <div><b>${t.budget} XLM <small class="usdeq">${esc(usd(t.budget))}</small></b><span>total budget agreed</span></div>
      <div><b>${t.locked} XLM <small class="usdeq">${esc(usd(t.locked))}</small></b><span>locked now</span></div>
      <div><b>${t.reclaimable} XLM</b><span>reclaimable</span></div>
      <div><b>${t.claimed} XLM <small class="usdeq">${esc(usd(t.claimed))}</small></b><span>claimed</span></div>
      <div><b>${t.unfunded} XLM</b><span>agreed, unfunded</span></div>
      <div><b>${t.refunded+t.reclaimed} XLM</b><span>returned to payer</span></div>
      <div><b>${t.fees} XLM</b><span>platform fees paid (${PLATFORM_FEE_PERCENT}% proposed)</span></div>
      <div><b>${t.members}</b><span>freelancers</span></div>
      <div><b>${t.tasks}</b><span>tasks</span></div>
    </div>
    <h3 class="txh">🤝 Close workspace — mutual agreement only</h3>
    ${(()=>{const st=closeApprovalState(ws,nowUnix());return st.proposed?
      `<div class="note">Close proposed by ${esc(shortAddr(ws.closeProposal.proposedBy))}. Approvals: <b>${st.approvals.length}/${st.required.length}</b>${st.missing.length?" · waiting on "+st.missing.map(a=>esc(shortAddr(a))).join(", "):" · all approved ✓"}
       <br>Locked escrows still block deletion until claimed, reclaimed after deadline, or released back by agreement. Archive only hides this space locally.
       <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
       ${mode==="wallet"?`<button class="btn primary small" id="approveCloseBtn">Approve close as ${esc(shortAddr(walletAddr))}</button>`:""}
       ${mode==="demo"?st.missing.map(a=>{const m=ws.members.find(x=>x.address===a);const d=demoAccounts.find(x=>x.kp.publicKey()===a);return`<button class="btn ghost small" data-approve-close="${esc(a)}">Simulate approval: ${esc(m?.name||d?.name||shortAddr(a))}</button>`}).join(""):""}
       <button class="btn ghost small" id="cancelCloseBtn">Cancel proposal</button></div></div>`
      :`<p class="formnote">Nobody — including the workspace creator — can wake up and delete this space alone. Closing requires a proposal plus approval from every member with an agreed or locked task, and locked escrows must settle or be released first.</p>
        <button class="btn ghost formbtn" id="proposeCloseBtn">Propose closing this workspace</button>`})()}
    ${ws.csCloseDecision?`<div class="note">🛟 <b>CS close decision recorded</b> (${new Date(ws.csCloseDecision.at).toLocaleString()}): ${esc(ws.csCloseDecision.note)} It substitutes for close approvals, but locked escrows still block deletion until settled/released.</div>`:`<p class="formnote">Parties will not agree to close? <button class="btn ghost small" id="appealCloseBtn">⚖️ Appeal to Support</button> CS chats with both parties and can record a close decision.</p>`}
    ${appealsSection(ws)}
    <h3 class="txh">👥 Members — freelancers in this space</h3>
    ${ws.members.length?`<div class="members">${ws.members.map(m=>`<div class="member"><div class="avatar fre">${esc((m.name||"F").trim()[0].toUpperCase())}</div><div><b>${esc(m.name)}</b><br><span>${esc(shortAddr(m.address))}</span></div><button class="btn ghost small" data-remove-member="${esc(m.address)}">Remove</button></div>`).join("")}</div>`
      :`<div class="empty">No freelancers yet. Invite your first freelancer below.</div>`}
    <label>Freelancer name</label><input id="mName" placeholder="e.g. Ada — Designer">
    <label>Freelancer Stellar address (G…)</label><input id="mAddr" placeholder="G...">
    <button class="btn ghost formbtn" id="addMemberBtn">＋ Invite freelancer into workspace</button>
    <p class="formnote">Then send them the workspace invite link — it opens this space and their task terms. Payment always goes to their own address.</p>

    <h3 class="txh">🧾 Tasks &amp; escrows</h3>
    <div class="escrows">${(()=>{const taskStatus=["draft","locked","reclaimable","claimed"].includes(dashFilter)?dashFilter:"all";
      const visibleTasks=filterTasks(ws.tasks,dashQuery,taskStatus,now);
      if(!ws.tasks.length)return`<div class="empty">No tasks yet. Agree a task with a freelancer below — amount, deadline, terms — then lock its escrow.</div>`;
      if(!visibleTasks.length)return`<div class="empty">No tasks match search/filter in this workspace.</div>`;
      return visibleTasks.map(task=>taskCard(ws,task,now)).join("")})()}</div>

    <h3 class="txh">＋ Agree a new task</h3>
    <label>Task title</label><input id="tTitle" placeholder="e.g. Logo + landing page design">
    <label>Freelancer</label>
    <select id="tFreelancer">${memberOpts}<option value="custom">＋ New freelancer (enter address below)</option></select>
    <label>New freelancer name (if not a member yet)</label><input id="tName" placeholder="e.g. Chidi — Developer">
    <label>New freelancer Stellar address (G…)</label><input id="tAddr" placeholder="G...">
    <label>Agreed amount (XLM, testnet)</label><input id="tAmount" type="number" min="0.0000001" step="any" value="25">
    <label>Claim deadline</label><input id="tDeadline" type="datetime-local" value="${defaultDeadline(60)}">
    <label>Description</label><textarea id="tDesc" rows="2" placeholder="What must be delivered?"></textarea>
    <label>Agreed terms</label><textarea id="tTerms" rows="2" placeholder="e.g. Deliver final files, 2 revision rounds, claim after delivery."></textarea>
    <p class="formnote" id="feePreview"></p>
    <button class="btn primary formbtn" id="addTaskBtn">Agree task in workspace</button>
    <p class="formnote">Agreeing a task records the deal in the space. Locking its escrow (button on the task card) is the on-chain step — you review, then sign ${mode==="wallet"?"in Freighter":"with the demo account"}.</p>

    <h3 class="txh">Import an escrow by balance ID</h3>
    <label>Claimable balance ID</label><input id="impId" placeholder="00000000…">
    <label>Task title</label><input id="impTitle" placeholder="Imported escrow">
    <label>Amount (XLM)</label><input id="impAmount" type="number" step="any" value="25">
    <label>Payer address</label><input id="impPayer" placeholder="G...">
    <label>Freelancer address</label><input id="impFreelancer" placeholder="G...">
    <label>Claim deadline</label><input id="impDeadline" type="datetime-local" value="${defaultDeadline(60)}">
    <button class="btn ghost formbtn" id="impBtn">Add escrow to this workspace</button>
    <p class="formnote">Workspace records live in this browser (no backend yet). The on-chain claimable balance is the source of truth — import by ID on any device.</p>`;
  const feePrev=()=>{const fb=feeBreakdown($("tAmount").value);$("feePreview").textContent=fb.ok?`Fee preview: agreed ${fb.amount} XLM + ${fb.feePercent}% platform fee ${fb.fee} XLM = payer pays ${fb.total} XLM at lock; freelancer receives full ${fb.freelancerReceives} XLM${usdSuffix(fb.freelancerReceives)}.`:""};
  $("tAmount").oninput=feePrev;feePrev();
  $("archiveWsBtn").onclick=()=>{ws.archived=!ws.archived;save();toast(ws.archived?"Workspace archived (hidden state only — escrows untouched).":"Workspace unarchived ✓");render()};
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
    toast("Settlement first 🤝 Propose a split on '"+target.title+"' — appeal stays available below the task.");
  };
  el.querySelectorAll("[data-settle-open]").forEach(b=>b.onclick=()=>openSettlementForm(ws,ws.tasks.find(x=>x.id===b.dataset.settleOpen)));
  el.querySelectorAll("[data-settle-counter]").forEach(b=>b.onclick=()=>openSettlementForm(ws,ws.tasks.find(x=>x.id===b.dataset.settleCounter)));
  el.querySelectorAll("[data-settle-cancel]").forEach(b=>b.onclick=()=>{settlementDraftTaskId=null;render()});
  el.querySelectorAll("[data-settle-submit]").forEach(b=>b.onclick=()=>submitSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleSubmit)));
  el.querySelectorAll("[data-settle-accept]").forEach(b=>b.onclick=()=>respondSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleAccept),"accept"));
  el.querySelectorAll("[data-settle-reject]").forEach(b=>b.onclick=()=>respondSettlement(ws,ws.tasks.find(x=>x.id===b.dataset.settleReject),"reject"));
  el.querySelectorAll("[data-settle-accept-sim]").forEach(b=>b.onclick=()=>{const t=ws.tasks.find(x=>x.id===b.dataset.settleAcceptSim);respondSettlement(ws,t,"accept",t.settlement.current.by===t.freelancer?t.payer:t.freelancer)});
  el.querySelectorAll("[data-settle-reject-sim]").forEach(b=>b.onclick=()=>{const t=ws.tasks.find(x=>x.id===b.dataset.settleRejectSim);respondSettlement(ws,t,"reject",t.settlement.current.by===t.freelancer?t.payer:t.freelancer)});
  el.querySelectorAll("[data-settle-pay]").forEach(b=>b.onclick=()=>payPayerShare(ws,ws.tasks.find(x=>x.id===b.dataset.settlePay),b));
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
  el.querySelectorAll("[data-ap-export]").forEach(b=>b.onclick=()=>copyText(appealPackText(ws,(ws.appeals||[]).find(a=>a.id===b.dataset.apExport)),"Appeal pack copied — send it to support"+(SUPPORT_CONTACT?" ("+SUPPORT_CONTACT+")":"")+" ✓"));
  $("inviteWsBtn").onclick=()=>copyText(inviteLink(ws,null),"Workspace invite link copied — send it to your freelancers ✓");
  $("addMemberBtn").onclick=()=>addMember(ws);
  $("addTaskBtn").onclick=()=>addTask(ws);
  $("impBtn").onclick=()=>importEscrow(ws);
  el.querySelectorAll("[data-lock]").forEach(b=>b.onclick=()=>lockTask(ws,ws.tasks.find(x=>x.id===b.dataset.lock),b));
  el.querySelectorAll("[data-claim]").forEach(b=>b.onclick=()=>settle(ws,ws.tasks.find(x=>x.id===b.dataset.claim),"claim",b));
  el.querySelectorAll("[data-reclaim]").forEach(b=>b.onclick=()=>settle(ws,ws.tasks.find(x=>x.id===b.dataset.reclaim),"reclaim",b));
  el.querySelectorAll("[data-invite-task]").forEach(b=>b.onclick=()=>copyText(inviteLink(ws,ws.tasks.find(x=>x.id===b.dataset.inviteTask)),"Task invite link copied — freelancer opens it to see terms and claim ✓"));
  el.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>copyText(b.dataset.copy,"Balance ID copied ✓"));
}
function renderTxs(){
  $("txList").innerHTML=txs.length?txs.map(t=>`<div class="tx"><div><b>${esc(t.label)}</b> ${t.amount?esc(t.amount)+" XLM"+esc(usdSuffix(t.amount)):""}<br><span>${new Date(t.at).toLocaleString()}</span></div><a href="${explorerTx(t.hash)}" target="_blank" rel="noopener">${t.hash.slice(0,12)}… ↗</a></div>`).join("")
    :`<div class="empty">No transactions yet.<br>Lock, claim or reclaim a task and its verifiable hash appears here.</div>`;
}
function renderActivity(){const el=$("activityList");if(!el)return;const feed=activityFeed(workspaces,txs,20);
  el.innerHTML=feed.length?feed.map(e=>`<div class="tx"><div><b>${e.icon} ${esc(e.label)}</b><br><span>${esc(e.detail||"")} · ${e.at?new Date(e.at).toLocaleString():""}</span></div>${e.hash?`<a href="${explorerTx(e.hash)}" target="_blank" rel="noopener">tx ↗</a>`:""}</div>`).join("")
  :`<div class="empty">No activity yet.<br>Create a workspace, invite a freelancer, or lock a task.</div>`}
function render(){renderAccount();renderOverview();renderWsList();renderDetail();renderTxs();renderActivity();renderBackend();renderNotifications();renderOnboarding()}

/* ---------- v12: guided onboarding — small corner checklist, never blocks ---------- */
let onboardSkipped=sessionStorage.getItem("orbit_onboard_skipped")==="1";
let onboardMinimised=false;
function renderOnboarding(){
  let card=$("onboardCard");
  const dismissed=localStorage.getItem("orbit_onboard_dismissed")==="1";
  const p=onboardingProgress({connected:!!mode,workspaces});
  if(!shouldShowOnboarding({dismissed,skipped:onboardSkipped,complete:p.complete})){if(card)card.remove();return}
  if(!card){card=document.createElement("aside");card.id="onboardCard";card.className="onboard";card.setAttribute("aria-label","Getting started checklist");document.body.appendChild(card)}
  if(onboardMinimised){card.innerHTML=`<button class="onboard-mini" id="onboardExpand">🚀 Getting started · ${p.completed}/${p.total}</button>`;
    $("onboardExpand").onclick=()=>{onboardMinimised=false;renderOnboarding()};return}
  card.innerHTML=`
    <div class="onboard-head"><b>🚀 Getting started</b><span>${p.completed}/${p.total}</span>
      <button class="iconbtn" id="onboardMin" title="Minimise" aria-label="Minimise">–</button>
      <button class="iconbtn" id="onboardDismiss" title="Dismiss forever" aria-label="Dismiss forever">✕</button></div>
    <div class="onboard-bar"><i style="width:${Math.round(p.completed/p.total*100)}%"></i></div>
    <ol class="onboard-steps">${p.steps.map(s=>`<li class="${s.done?"done":""}"><span>${s.done?"✓":"○"}</span>${esc(s.label)}</li>`).join("")}</ol>
    <div class="onboard-actions">
      ${p.next?`<a class="btn primary small" href="#app" id="onboardNext">${esc(p.next.cta)} →</a>`:""}
      <button class="btn ghost small" id="onboardSkip">Skip for now</button>
    </div>
    <p class="onboard-note">Optional guide — it never blocks the app. ✕ dismisses it forever.</p>`;
  $("onboardMin").onclick=()=>{onboardMinimised=true;renderOnboarding()};
  $("onboardDismiss").onclick=()=>{localStorage.setItem("orbit_onboard_dismissed","1");card.remove();toast("Guide dismissed ✓ You can still use Docs / Guide any time.")};
  $("onboardSkip").onclick=()=>{onboardSkipped=true;sessionStorage.setItem("orbit_onboard_skipped","1");card.remove()};
  const nx=$("onboardNext");
  if(nx&&p.next?.key==="connect")nx.onclick=e=>{e.preventDefault();location.hash="#app";openWalletModal()};
}

/* ---------- Proof section ---------- */
const PROOF=[["Invoice #1 lock · 25 XLM","e954380fa14546921bcdc27209cce9d39fa1430369bf976fb81ccd37c6f93e4d"],["Freelancer claim ✓","bd6ff759d521ba6e1fc236556cefac0928dfd316b8bbe98c19529c25514fccca"],["Invoice #2 lock · 10 XLM","6f431ada206632fb3ed117cffe9b8d12fbe88e63b9caa0344524174908d0434c"],["Payer reclaim ✓","6db90f72160b44187317f67f236d38764fc2dcacd28d3a7e57b150d10d7f3017"]];
$("proofGrid").innerHTML=PROOF.map(([t,h])=>`<div class="proof"><span>✓ VERIFIED</span><b>${t}</b><a href="${explorerTx(h)}" target="_blank" rel="noopener">${h} ↗</a></div>`).join("");

/* ---------- Wire up ---------- */
document.querySelectorAll("[data-connect]").forEach(b=>b.onclick=()=>connectWallet(b));
$("connectBtn").onclick=e=>connectWallet(e.currentTarget);
$("demoBtn").onclick=e=>startDemo(e.currentTarget);
$("fundBtn").onclick=e=>fundWallet(e.currentTarget);
$("faucetBtn").onclick=e=>fundWallet(e.currentTarget);
$("exportCsvBtn").onclick=()=>exportReport("csv");
$("exportJsonBtn").onclick=()=>exportReport("json");
$("statusBtn").onclick=checkNetworkStatus;
checkNetworkStatus();
$("disconnectBtn").onclick=disconnectWallet;
document.addEventListener("click",e=>{
  const pill=e.target.closest("[data-copy-addr]");
  if(pill){copyText(pill.dataset.copyAddr,"Wallet address copied ✓ "+headerAddr(pill.dataset.copyAddr));return}
  if(e.target.closest("[data-disconnect]")){disconnectWallet();return}
  const cp=e.target.closest("[data-copy-pass]");
  if(cp){copyText(cp.dataset.copyPass,"Network passphrase copied ✓");return}
  if(e.target.closest("[data-network-btn]"))openNetworkModal();
});
$("createWsBtn").onclick=createWorkspace;
$("refreshBtn").onclick=()=>render();
$("dashSearch").addEventListener("input",e=>{dashQuery=e.target.value;renderWsList();renderDetail()});
$("dashFilter").addEventListener("change",e=>{dashFilter=e.target.value;renderWsList();renderDetail()});
document.querySelectorAll("[data-dash]").forEach(a=>a.addEventListener("click",e=>{
  const target={overview:"dash-overview",workspaces:"dash-workspaces",tasks:"wsDetail",appeals:"appealSection",transactions:"dash-transactions",settings:"dash-settings"}[a.dataset.dash];
  const el=target&&document.getElementById(target);
  if(el){e.preventDefault();if(parseRoute(location.hash).view!=="app")location.hash="#app";
    setTimeout(()=>el.scrollIntoView({behavior:prefersReduced()?"auto":"smooth",block:"start"}),60)}
}));
try{$("profileName").value=localStorage.getItem("orbit_profile_name")||""}catch(e){}
$("saveProfileBtn").onclick=()=>{try{localStorage.setItem("orbit_profile_name",$("profileName").value.trim())}catch(e){}toast("Profile saved locally ✓")};
$("clearLocalBtn").onclick=()=>{if(!confirm("Clear local workspace records in this browser? On-chain escrows remain importable by balance ID."))return;
  workspaces=[];txs=[];selectedWsId=null;save();render();toast("Local data cleared. On-chain escrows untouched.")};
// Invite link: recreate the workspace + task locally so the freelancer sees
// the space and agreed terms; on-chain balance ID travels with the task.
const invite=new URLSearchParams(location.search).get("invite")||new URLSearchParams(location.search).get("invoice");
if(invite){const data=decodeShare(invite);
  if(data&&data.workspace){
    const ws={id:uid("ws"),name:data.workspace.name||"Invited workspace",description:data.workspace.description||"",createdAt:Date.now(),owner:data.inviter||null,
      members:Array.isArray(data.members)?data.members:[],tasks:[]};
    if(data.task)ws.tasks.push({id:uid("task"),title:data.task.title||"Freelance task",freelancerName:data.task.freelancerName||"Freelancer",
      freelancer:data.task.freelancer,payer:data.task.payer,amount:data.task.amount,deadlineUnix:data.task.deadlineUnix,
      description:data.task.description||"",terms:data.task.terms||"",balanceId:data.task.balanceId||undefined,lockTx:data.task.lockTx||undefined,createdAt:Date.now()});
    workspaces.unshift(ws);selectedWsId=ws.id;save();
    setTimeout(()=>toast("Workspace invite opened ✓ Connect your wallet to claim, or Demo Mode to explore."),400);
  }else if(data&&data.freelancer){ // legacy v2 invoice link
    const ws={id:uid("ws"),name:"Invoice workspace",description:"Opened from an invoice link.",createdAt:Date.now(),members:[{name:"Freelancer",address:data.freelancer,addedAt:Date.now()}],
      tasks:[{id:uid("task"),title:data.title||"Freelance invoice",freelancerName:"Freelancer",freelancer:data.freelancer,payer:null,amount:data.amount,deadlineUnix:nowUnix()+3600,description:data.description||"",terms:"",createdAt:Date.now()}]};
    workspaces.unshift(ws);selectedWsId=ws.id;save();
    setTimeout(()=>toast("Invoice opened as a workspace task ✓ Connect wallet or Demo Mode, review, then lock funds."),400);
  }}
$("walletClose").onclick=closeWalletModal;
$("networkClose").onclick=closeNetworkModal;
$("networkModal").addEventListener("click",e=>{if(e.target.id==="networkModal")closeNetworkModal()});
$("menuBtn").onclick=()=>{const m=$("mobileMenu");const open=m.classList.toggle("hidden")===false;$("menuBtn").setAttribute("aria-expanded",String(open))};
document.querySelectorAll("#mobileMenu a").forEach(a=>a.addEventListener("click",closeMobileMenu));
$("walletModal").addEventListener("click",e=>{if(e.target.id==="walletModal")closeWalletModal()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeWalletModal();closeNetworkModal()}});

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
save();render();applyRoute();initAnimations();
window.__orbitWired=true; /* v20: inline fallback hands over to the app */
setInterval(()=>{const a=document.activeElement;if(a&&["INPUT","TEXTAREA","SELECT"].includes(a.tagName))return;if(workspaces.length){renderWsList();renderDetail()}},30000);

/* ---------- v12 init ---------- */
try{$("txClose").onclick=()=>$("txModal").classList.add("hidden")}catch(e){}
refreshXlmPrice();setInterval(refreshXlmPrice,10*60*1000);
window.addEventListener("sep0060:announceProvider",e=>{const p=e.detail&&(e.detail.provider||e.detail);if(p)sep60Provider=p});
try{window.dispatchEvent(new Event("sep0060:requestProvider"))}catch(e){}
probeWallets(()=>{});
reconnectWalletSession(); // v13: restore saved wallet session on load
setTimeout(renderOnboarding,1200);

/* ---------- v14: backend-ready product ---------- */
function localProfile(){try{return JSON.parse(localStorage.getItem("orbit_profile_v14")||"null")}catch(e){return null}}
function saveLocalProfile(p){try{localStorage.setItem("orbit_profile_v14",JSON.stringify(p))}catch(e){}}
function renderBackend(){
  const el=$("backendPanel");if(!el)return;
  const st=backendModeLabel(backendConfigured(),hasSession());
  const pill=$("backendModePill");if(pill)pill.textContent=st.mode==="backend"?"● Backend Mode":"● Local Mode";
  const prof=localProfile(),me=myAddr();
  const reminders=deadlineReminders(workspaces,nowUnix());
  el.innerHTML=`
    <p class="formnote">${esc(st.label)}</p>
    ${reminders.length?`<div class="note">⏰ <b>Deadline reminders</b><br>${reminders.map(r=>esc(r.message)).join("<br>")}</div>`:""}
    <div class="kv"><span>Wallet</span><b>${me?esc(headerAddr(me)):"Not connected"}</b></div>
    <div class="kv"><span>Username</span><b>${prof?.username?"@"+esc(prof.username):"Not claimed yet"}</b></div>
    <label>Claim your @username (invite by name)</label>
    <input id="usernameInput" placeholder="e.g. somto_dev" value="${esc(prof?.username||"")}">
    <div class="toolbtns">
      <button class="btn primary" data-v14="claim-username">Claim username</button>
      <button class="btn ghost" data-v14="wallet-login">🔐 Sign in with wallet signature</button>
      <button class="btn ghost" data-v14="sync-push">⬆ Sync workspaces to backend</button>
      <button class="btn ghost" data-v14="sync-pull">⬇ Pull workspaces from backend</button>
    </div>
    <h3 class="txh">✉️ Invite to selected workspace</h3>
    <label>@username, email, or Stellar address</label>
    <input id="inviteTarget" placeholder="@ada_designs or ada@mail.com or G...">
    <button class="btn ghost formbtn" data-v14="invite-target">Create invite</button>
    <p class="formnote">Username/email invites resolve through the backend profile directory; wallet invites and invite links work in Local Mode too. Invite links expire in 7 days.</p>`;
}
function renderNotifications(){
  const el=$("notificationList");if(!el)return;
  const list=notificationList(workspaces,nowUnix());
  el.innerHTML=list.length?list.map(n=>`<div class="tx"><div><b>${esc(n.title)}</b><br><span>${esc(n.body)}</span></div></div>`).join("")
    :`<div class="empty">No notifications.<br>Deadline, appeal, settlement and rating alerts appear here.</div>`;
}
function renderProof(wsId,taskId){
  const el=$("proofPanel");if(!el)return;
  const ws=workspaces.find(w=>w.id===wsId),task=ws?.tasks.find(t=>t.id===taskId);
  const p=proofData(ws,task,nowUnix());
  document.title="Escrow proof — OrbitEscrow";
  if(!p){el.innerHTML=`<h3>🌐 Public escrow proof</h3><div class="empty">This proof link's workspace is not in this browser${backendConfigured()?" — backend proof lookup by balance ID is available to signed-in users":" (Local Mode: proof data travels with the workspace; connect the backend for global proof pages)"}.<br><a href="#app">Open OrbitEscrow →</a></div>`;return}
  el.innerHTML=`<h3>🌐 Public escrow proof</h3>
    <p class="formnote">Verifiable on Stellar testnet — no account needed to check the transactions.</p>
    <div class="kv"><span>Workspace</span><b>${esc(p.workspace)}</b></div>
    <div class="kv"><span>Task</span><b>${esc(p.task)}</b></div>
    <div class="kv"><span>Amount</span><b>${esc(p.amount)} XLM ${esc(usd(p.amount))}</b></div>
    <div class="kv"><span>Status</span><b>${esc(p.status)}</b></div>
    <div class="kv"><span>Payer</span><b>${esc(shortAddr(p.payer))}</b></div>
    <div class="kv"><span>Freelancer</span><b>${esc(p.freelancerName)} · ${esc(shortAddr(p.freelancer))}</b></div>
    <div class="kv"><span>Deadline</span><b>${new Date(p.deadlineUnix*1000).toLocaleString()}</b></div>
    ${p.balanceId?`<div class="kv"><span>Balance ID</span><b>${esc(p.balanceId.slice(0,20))}…</b></div>`:""}
    ${p.lockTx?`<p>Lock tx: <a href="${explorerTx(p.lockTx)}" target="_blank" rel="noopener">${esc(p.lockTx.slice(0,20))}… ↗</a></p>`:""}
    ${p.settleTx?`<p>Settlement tx: <a href="${explorerTx(p.settleTx)}" target="_blank" rel="noopener">${esc(p.settleTx.slice(0,20))}… ↗</a></p>`:""}
    ${p.deliverables.length?`<p>📦 ${p.deliverables.map(d=>`<a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.label)} ↗</a>`).join(" · ")}</p>`:""}
    <p>${esc(p.reputation.label)}</p>
    <a class="btn primary" href="#app">Open OrbitEscrow</a>`;
}
async function acceptInviteToken(token){
  if(!backendConfigured())return toast("Invite link received. Backend not configured yet — ask the inviter for the workspace invite link, or the owner adds Supabase keys (BACKEND-SETUP.md).",true);
  toast("Invite token "+token.slice(0,8)+"… — sign in with your wallet, then the workspace appears after sync pull.");
}
async function walletSignatureLogin(btn){
  const me=myAddr();if(!me)return toast("Connect your wallet first, then sign in.",true);
  if(mode==="demo")return toast("Demo Mode has no real wallet to sign with. Connect Freighter/xBull/Albedo for signature login.",true);
  if(!backendConfigured())return toast("Local Mode: add Supabase keys in config.js first (BACKEND-SETUP.md). Your wallet connection already works locally.",true);
  const done=busy(btn,"Signing in…");
  try{
    const nonce=await requestLoginNonce(me);
    const message=loginMessage(me,nonce);
    let signature=null;
    if(freighter&&typeof freighter.signMessage==="function"){
      const res=await freighter.signMessage(message,{address:me});
      if(res.error)throw new Error(res.error.message||"Signing rejected.");
      signature=res.signedMessage||res.signature;
    }else if(walletKind==="walletconnect"&&wcProvider&&wcSession){
      const res=await wcProvider.request({topic:wcSession.topic,chainId:"stellar:testnet",
        request:{method:"stellar_signMessage",params:{message}}});
      signature=(res&&(res.signature||res.signedMessage))||res;
    }else if(window.xBullSDK&&typeof window.xBullSDK.signMessage==="function"){
      signature=await window.xBullSDK.signMessage(message);
    }else throw new Error("This wallet does not expose message signing here. Use Varial (Freighter) or xBull to sign in.");
    if(!signature)throw new Error("Wallet did not return a signature.");
    await verifyWalletSignature(me,nonce,signature);
    toast("Signed in with wallet signature ✓ Backend sync unlocked.");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function claimUsernameFlow(btn){
  const me=myAddr();if(!me)return toast("Connect a wallet (or Demo Mode) first.",true);
  const v=validateUsername($("usernameInput").value);
  if(!v.ok)return toast(v.error,true);
  if(!backendConfigured()){
    saveLocalProfile({username:v.username,wallet:me,local:true});
    toast("Username @"+v.username+" saved locally. It becomes global once Supabase keys are added.");
    render();return;
  }
  const done=busy(btn,"Claiming…");
  try{
    const existing=await findProfileByUsername(v.username);
    if(existing&&existing.wallet_address!==me)throw new Error("@"+v.username+" is already taken.");
    if(!existing)await claimUsername(v.username,me,localStorage.getItem("orbit_profile_name")||null);
    saveLocalProfile({username:v.username,wallet:me});
    toast("Username @"+v.username+" claimed ✓ People can now invite you by name.");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function inviteByTarget(btn){
  const ws=selectedWs();if(!ws)return toast("Create or select a workspace first.",true);
  const v=validateInviteTarget($("inviteTarget").value);
  if(!v.ok)return toast(v.error,true);
  if(v.kind==="wallet"){
    if(ws.members.some(m=>m.address===v.wallet))return toast("Already a member of this workspace.",true);
    ws.members.push({name:"Invited freelancer",address:v.wallet,addedAt:Date.now(),status:"invited"});
    save();copyText(inviteLink(ws,null),"Freelancer added + invite link copied — send it to them ✓");render();return;
  }
  if(!backendConfigured())return toast("Inviting by "+v.kind+" needs the backend directory. Add Supabase keys (BACKEND-SETUP.md), or invite by wallet address / link now.",true);
  const done=busy(btn,"Creating invite…");
  try{
    let wallet=null;
    if(v.kind==="username"){
      const prof=await findProfileByUsername(v.username);
      if(!prof)throw new Error("No OrbitEscrow user @"+v.username+" yet. Send them the invite link instead.");
      wallet=prof.wallet_address;
    }
    const inv=await createInvite({workspace_id:ws.backendId||null,invitee_username:v.username||null,
      invitee_email:v.email||null,invitee_wallet:wallet,invited_by:myAddr()});
    const link=location.origin+location.pathname+"#invite/"+inv.token;
    copyText(link,"Invite created ("+inviteStatus(inv)+", expires in 7 days) — link copied ✓");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function syncPush(btn){
  if(!backendConfigured())return toast("Local Mode — nothing to sync to. Add Supabase keys in config.js (BACKEND-SETUP.md).",true);
  if(!hasSession())return toast("Sign in with wallet signature first, then sync.",true);
  const done=busy(btn,"Syncing…");
  try{for(const ws of workspaces){const row=await pushWorkspace(ws,myAddr());if(row)ws.backendId=row.id}
    save();toast("Workspaces synced to backend ✓");
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
async function syncPull(btn){
  if(!backendConfigured())return toast("Local Mode — add Supabase keys first (BACKEND-SETUP.md).",true);
  if(!hasSession())return toast("Sign in with wallet signature first, then pull.",true);
  const done=busy(btn,"Pulling…");
  try{
    const rows=await pullWorkspaces();
    let added=0;
    for(const r of rows||[]){
      if(workspaces.some(w=>w.id===r.client_id||w.backendId===r.id))continue;
      workspaces.push({id:r.client_id||uid("ws"),backendId:r.id,name:r.name,description:r.description||"",
        createdAt:new Date(r.created_at).getTime(),owner:r.owner_wallet,archived:r.archived,
        members:(r.workspace_members||[]).map(m=>({name:m.display_name||m.username||"Member",address:m.wallet_address})),
        tasks:(r.tasks||[]).map(t=>({id:t.client_id||uid("task"),backendId:t.id,title:t.title,
          freelancerName:t.freelancer_name||"Freelancer",freelancer:t.freelancer_wallet,payer:t.payer_wallet,
          amount:String(t.amount_xlm),deadlineUnix:Number(t.deadline_unix),description:t.description||"",
          terms:t.terms||"",balanceId:t.escrows?.[0]?.balance_id||undefined,
          lockTx:t.escrows?.[0]?.lock_tx||undefined,settleTx:t.escrows?.[0]?.settle_tx||undefined,
          deliverables:(t.deliverables||[]).map(d=>({label:d.label,url:d.url}))}))});
      added++;
    }
    save();toast(added?added+" workspace(s) pulled from backend ✓":"Already up to date ✓");
    if(myAddr()){try{const notes=await myNotifications(myAddr());
      if(notes?.length)toast(notes.length+" backend notification(s) — latest: "+notes[0].title)}catch(e){}}
  }catch(e){toast(friendlyError(e),true)}finally{done();render()}
}
// CS chat sync hook: appeal messages mirror to backend when configured.
async function syncAppealMessage(appeal,message){
  if(!backendConfigured()||!hasSession()||!appeal.backendId)return;
  try{await postAppealMessage({appeal_id:appeal.backendId,sender_wallet:myAddr(),
    sender_role:message.role==="support"?"support":"party",body:message.body})}catch(e){}
}
document.addEventListener("click",async e=>{
  const v14=e.target.closest("[data-v14]");
  if(v14){const a=v14.dataset.v14;
    if(a==="claim-username")claimUsernameFlow(v14);
    if(a==="wallet-login")walletSignatureLogin(v14);
    if(a==="invite-target")inviteByTarget(v14);
    if(a==="sync-push")syncPush(v14);
    if(a==="sync-pull")syncPull(v14);
    return}
  const ws=selectedWs();if(!ws)return;
  const del=e.target.closest("[data-deliverable]");
  if(del){const task=ws.tasks.find(t=>t.id===del.dataset.deliverable);if(!task)return;
    const label=prompt("Deliverable label (e.g. Final Figma file)");if(label===null)return;
    const url=prompt("Deliverable link (https://…)");if(url===null)return;
    const v=validateDeliverable({label,url});if(!v.ok)return toast(v.error,true);
    task.deliverables=[...(task.deliverables||[]),{label:v.label,url:v.url,by:myAddr(),at:Date.now()}];
    save();toast("Deliverable added 📦 Evidence link saved on the task.");
    if(backendConfigured()&&hasSession()&&task.backendId)
      postDeliverable({task_id:task.backendId,submitted_by:myAddr(),label:v.label,url:v.url}).catch(()=>{});
    render();return}
  const rate=e.target.closest("[data-rate]");
  if(rate){const task=ws.tasks.find(t=>t.id===rate.dataset.rate);if(!task)return;
    const me=myAddr()||task.payer;
    const can=canRateTask(task,me);if(!can.ok)return toast(can.error,true);
    const stars=prompt("Rate the other party 1–5 stars");if(stars===null)return;
    const v=validateRating(stars);if(!v.ok)return toast(v.error,true);
    const review=prompt("Short review (optional)")||"";
    task.ratings=[...(task.ratings||[]),{rater:me,rated:can.ratedWallet,stars:v.stars,review,at:Date.now()}];
    save();toast("Rating saved ★ "+reputationSummary(task.ratings).label);
    if(backendConfigured()&&hasSession()&&task.backendId)
      postRating({task_id:task.backendId,rater_wallet:me,rated_wallet:can.ratedWallet,stars:v.stars,review}).catch(()=>{});
    render();return}
  const proof=e.target.closest("[data-proof]");
  if(proof){copyText(location.origin+location.pathname+proofHash(ws.id,proof.dataset.proof),
    "Public proof link copied 🌐 Anyone can verify this escrow.");return}
});
document.addEventListener("change",e=>{
  if(e.target.id!=="wsTemplate")return;
  const tpl=templateById(e.target.value);
  if(tpl.id!=="blank"){if(!$("wsName").value)$("wsName").value=tpl.name;
    if(!$("wsDesc").value)$("wsDesc").value=tpl.description;
    toast(tpl.icon+" "+tpl.name+" template: "+tpl.tasks.length+" milestone tasks will be created. Assign freelancers after.");}
});
