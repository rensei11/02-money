import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import worker from "./worker.mjs";

const mode=process.argv[2]||'baseline';
const input=JSON.parse(readFileSync(new URL('./fixture.json',import.meta.url),'utf8'));
const base=readFileSync(new URL('./base.html',import.meta.url),'utf8');
const candidate=mode==='baseline'?base:readFileSync(new URL('./candidate.html',import.meta.url),'utf8');
const ledgerOrigin='https://rensei11.github.io';
const workerOrigin='https://02-money-event-book.aoigiftmiki.workers.dev';
const url=ledgerOrigin+'/02-money/%E7%A2%BA%E8%AA%8D%E7%94%A8.html';
const prefs='02-money:確認用:一括整理:非表示:v1';
const sony='money-import-2026-027';
const legal='legal-dx-ai-summit-2026';
const dual='networld-wiz-2026';
const logs=[];
const assertLog=(name,fn)=>Promise.resolve().then(fn).then(()=>{logs.push(name);console.log('PASS',name);});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox','--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND']});
const BROWSER_VERSION=browser.version();
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const ghlog=[],workerLog=[],blocked=[];
let db=structuredClone(input), head='a'.repeat(40), pendingTree=null;
const treeId='b'.repeat(40), newCommit='c'.repeat(40), blobs=new Map();
globalThis.fetch=async (u,o={})=>{
  const parsed=new URL(u);
  assert.equal(parsed.origin,'https://api.github.com');
  const root='/repos/rensei11/02-money/';
  assert.ok(parsed.pathname.startsWith(root));
  assert.equal(o.headers.Authorization,'Bearer isolated-fixture-token');
  const path=decodeURIComponent(parsed.pathname.slice(root.length)),method=o.method||'GET';
  ghlog.push([method,path]); const body=o.body?JSON.parse(o.body):null;
  if(method==='GET'&&path.startsWith('contents/')){
    const p=path.slice(9),data=db[p];
    return data===undefined?response({message:'Not Found'},404):
      response({content:Buffer.from(JSON.stringify(data)).toString('base64'),sha:'d'.repeat(40),encoding:'base64'});
  }
  if(method==='GET'&&path==='git/ref/heads/main') return response({object:{sha:head}});
  if(method==='GET'&&path.startsWith('git/commits/'))return response({tree:{sha:treeId}});
  if(method==='POST'&&path==='git/blobs'){
    const id=createHash('sha1').update(body.content).digest('hex');blobs.set(id,JSON.parse(body.content));return response({sha:id},201);
  }
  if(method==='POST'&&path==='git/trees'){pendingTree=body.tree;return response({sha:treeId},201);}
  if(method==='POST'&&path==='git/commits')return response({sha:newCommit},201);
  if(method==='PATCH'&&path==='git/refs/heads/main'){
    assert.equal(body.force,false);
    for(const entry of pendingTree??[]){assert.ok(blobs.has(entry.sha));db[entry.path]=blobs.get(entry.sha);}
    head=body.sha;return response({object:{sha:head}});
  }
  throw Error('Unexpected fixture gateway '+method+' '+path);
};
async function make(html,options={}){
 const context=await browser.newContext({timezoneId:'Asia/Tokyo',serviceWorkers:'block',viewport:options.mobile?{width:390,height:844}:{width:1366,height:920},isMobile:!!options.mobile,hasTouch:!!options.mobile});
 if(options.init)await context.addInitScript(options.init);
 const page=await context.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.setFixedTime(new Date('2026-12-15T08:45:00Z'));
 await context.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url()),m=req.method();
   if(u.origin===ledgerOrigin&&u.pathname.startsWith('/02-money/')&&m==='GET'){
     const path=decodeURIComponent(u.pathname.slice('/02-money/'.length));
     if(path==='確認用.html') return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
     if(path==='未参加イベント.json'&&options.missing)return r.fulfill({status:503,body:'fixture 503'});
     const data=options.fixture??db;
     if(Object.hasOwn(data,path))return r.fulfill({contentType:'application/json; charset=utf-8',body:JSON.stringify(data[path])});
   }
   if(u.origin===workerOrigin){
     workerLog.push([m,u.pathname,req.postDataJSON?.()??null]);
     const headers=await req.allHeaders();
     const result=await worker.fetch(new Request(req.url(),{method:m,headers,body:req.postData()??undefined}),{
       GITHUB_TOKEN:'isolated-fixture-token',EDIT_KEY:'fixture-key',ALLOWED_ORIGIN:ledgerOrigin
     });
     return r.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:await result.text()});
   }
   blocked.push([m,u.origin+u.pathname]);return r.abort();
 });
 await page.goto(url);
 await page.waitForFunction(()=>document.querySelector('#loadStatus')?.textContent.includes('読込完了'),{},{timeout:8500});
 return {context,page,errors};
}
const rows=page=>page.locator('#body .event-row').evaluateAll(es=>es.map(e=>e.dataset.eventId));
const counts=page=>page.locator('[data-mode-count]').allTextContents();
const found=(page,id)=>page.locator('#body [data-event-id="'+id+'"]').count();
const tidy=page=>page.locator('#moneyTidyRows');
const state=page=>page.locator('#moneyTidyState');
const selectFilter=(page,value)=>page.locator('#moneyTidyFilter').selectOption(value);
const btn=(page,name)=>page.locator('#moneyTidy'+name);
async function open(page){
 if(!await page.locator('#moneyTidyPanel').evaluate(e=>e.open))await page.locator('#moneyTidyPanel summary').click();
 await state(page).filter({hasNotText:'読み込んでいます'}).waitFor();
}
const candidateIds=page=>tidy(page).locator('input').evaluateAll(es=>es.map(e=>e.dataset.tidyId));
const storage=page=>page.evaluate(()=>({...localStorage}));
try{
  const b=await make(base);
  console.log('Chromium',BROWSER_VERSION,'baseline rows', (await rows(b.page)).length,'counts',await counts(b.page));
  await assertLog('現行の実画面が初期化される',async()=>{assert.ok((await rows(b.page)).length>40);assert.equal(b.errors.length,0);});
  if(mode!=='baseline'){
   const p=await make(candidate);
   const q=p.page,bd=b.page;
   await assertLog('候補版の既存一覧・4タブの初期件数が現行版と一致',async()=>{assert.deepEqual(await rows(q),await rows(bd));assert.deepEqual(await counts(q),await counts(bd));});
   await assertLog('既存の4タブ・3種区分・絞り込みの表示が現行版と一致',async()=>{
     for(const kind of ['exhibition','gathering','both']){
       for(const m of ['all','upcoming','planned','attended']){
        for(const page of [bd,q]){await page.locator('[data-kind-filter="'+kind+'"]').click();await page.locator('[data-mode="'+m+'"]').click();}
        assert.deepEqual(await rows(q),await rows(bd),kind+'/'+m);
        assert.deepEqual(await counts(q),await counts(bd),kind+'/'+m);
       }
     }
     for(const page of [bd,q])await page.locator('[data-mode="all"]').click();
     for(const id of ['hideIgnoredToggle','highOnlyToggle']){for(const page of [bd,q])await page.locator('#'+id).check();assert.deepEqual(await rows(q),await rows(bd));for(const page of [bd,q])await page.locator('#'+id).uncheck();}
   });
   const before=await storage(q);
   const priorNet=workerLog.length;
   await assertLog('一括整理を実際に開くと、優先候補はソニーの1件だけ',async()=>{await open(q);assert.deepEqual(await candidateIds(q),[sony]);assert.equal(await found(q,legal),await found(bd,legal));});
   await assertLog('個別選択・選択解除・表示中を全選択してまとめて隠せる',async()=>{
     await tidy(q).locator('input').first().check();assert.equal(await btn(q,'Apply').isEnabled(),true);
     await btn(q,'Clear').click();assert.equal(await btn(q,'Apply').isEnabled(),false);
     await selectFilter(q,'reviewLater');const ids=await candidateIds(q);assert.ok(ids.length>=2);
     await btn(q,'Select').click();await btn(q,'Apply').click();
     for(const id of ids)assert.equal(await found(q,id),0,id);
     const changed=await storage(q);assert.deepEqual(Object.keys(changed).filter(k=>changed[k]!==before[k]),[prefs]);
     assert.deepEqual(new Set(JSON.parse(changed[prefs])),new Set(ids));
   });
   await assertLog('再読み込みしても非表示が続き、別のブラウザー領域には引き継がれない',async()=>{
     const hidden=JSON.parse((await storage(q))[prefs]);await q.reload();
     await q.waitForFunction(()=>document.querySelector('#loadStatus').textContent.includes('読込完了'));
     await open(q);await selectFilter(q,'hidden');assert.deepEqual(new Set(await candidateIds(q)),new Set(hidden));
     const fresh=await make(candidate);assert.equal((await storage(fresh.page))[prefs],undefined);await fresh.context.close();
   });
   await assertLog('隠した一覧から1件だけ戻せる。残りは「すべて再表示」で戻る',async()=>{
     const ids=await candidateIds(q);
     await tidy(q).locator('input').first().check();await btn(q,'Apply').click();
     assert.equal(JSON.parse((await storage(q))[prefs]).includes(ids[0]),false);
     await btn(q,'RestoreAll').click();
     assert.deepEqual(JSON.parse((await storage(q))[prefs]),[]);assert.deepEqual(await rows(q),await rows(bd));
   });
   await assertLog('整理・復元で保存Workerへの通信が一度もない',()=>assert.equal(workerLog.length,priorNet));
   await assertLog('保護対象一覧に実地レポート案件があり、選択欄がない',async()=>{await selectFilter(q,'protected');assert.equal((await candidateIds(q)).length,0);assert.match(await tidy(q).innerText(),/保護|参加|実地/);});
   await assertLog('既存の編集・終了処理を開いて無変更で閉じられる',async()=>{
     await q.locator('#addEventBtn').click();assert.ok(await q.locator('#eventEditModal').isVisible());await q.locator('#eventEditClose').click();
     await q.locator('#endProcessBtn').click();assert.ok(await q.locator('#endProcessModal').isVisible());await q.locator('#endProcessClose').click();
     assert.equal(workerLog.length,priorNet);
   });
   await assertLog('別の保護記録を持つ非表示指定は画面に再表示される',async()=>{
     const held=await make(candidate,{init:()=>{
       localStorage.setItem('02-money:確認用:一括整理:非表示:v1',JSON.stringify(['money-import-2026-027']));
       localStorage.setItem('money_copy_ledger_2026_event_edit_drafts_key_v1',JSON.stringify({'money-import-2026-027':{nightText:'編集中の保護試験'}}));
     }});
     assert.ok(await found(held.page,sony));await open(held.page);await selectFilter(held.page,'hidden');
     assert.match(await tidy(held.page).innerText(),/保護のため一覧に再表示中/);
     await held.context.close();
   });
   await assertLog('未参加記録の取得失敗時に元の台帳は表示し、一括整理のみ停止する',async()=>{
     const held=await make(candidate,{missing:true});await open(held.page);
     await state(held.page).filter({hasText:'未参加記録を確認できない'}).waitFor();
     assert.deepEqual(await rows(held.page),await rows(bd));
     assert.equal(await btn(held.page,'Apply').isEnabled(),false);await held.context.close();
   });
   await assertLog('390pxスマホ表示で整理パネル自体が横にはみ出さない',async()=>{
     const mobile=await make(candidate,{mobile:true});await open(mobile.page);
     const size=await mobile.page.locator('#moneyTidyPanel').evaluate(e=>[e.scrollWidth,e.clientWidth,document.documentElement.clientWidth,e.getBoundingClientRect().width]);
     assert.ok(size[0]<=size[1]+3,size.join('/'));assert.ok(size[3]<=size[2]+3,size.join('/'));
     await btn(mobile.page,'Select').click();await btn(mobile.page,'Apply').click();
     assert.equal(await found(mobile.page,sony),0);
     await mobile.context.close();
   });
   await assertLog('破損した非表示設定は原本を隠さず、その設定だけ初期化できる',async()=>{
     const bad=await make(candidate,{init:()=>{
       localStorage.setItem('02-money:確認用:一括整理:非表示:v1','{broken');
       localStorage.setItem('isolation-proof-marker','保護');
     }});
     await open(bad.page);assert.ok(await found(bad.page,sony));
     await state(bad.page).filter({hasText:'非表示設定を読み込めません'}).waitFor();
     await btn(bad.page,'RestoreAll').click();
     const st=await storage(bad.page);assert.equal(st[prefs],undefined);assert.equal(st['isolation-proof-marker'],'保護');
     await bad.context.close();
   });
   await assertLog('保存に失敗した端末では、非表示にしたと誤表示しない',async()=>{
     const bad=await make(candidate,{init:()=>{
       const set=Storage.prototype.setItem;
       Storage.prototype.setItem=function(k,v){
         if(k==='02-money:確認用:一括整理:非表示:v1')throw new DOMException('quota','QuotaExceededError');
         return set.call(this,k,v);
       };
     }});
     await open(bad.page);await btn(bad.page,'Select').click();await btn(bad.page,'Apply').click();
     assert.match(await state(bad.page).innerText(),/設定を保存できませんでした/);
     assert.ok(await found(bad.page,sony));assert.equal((await storage(bad.page))[prefs],undefined);
     await bad.context.close();
   });
   await assertLog('同じブラウザーの別タブで保護した案件を、編集を壊さず再表示する',async()=>{
     const a=await make(candidate);
     const first=a.page, second=await a.context.newPage();
     await second.clock.setFixedTime(new Date('2026-12-15T08:45:00Z'));await second.goto(url);
     await second.waitForFunction(()=>document.querySelector('#loadStatus').textContent.includes('読込完了'));
     await open(first);await btn(first,'Select').click();await btn(first,'Apply').click();
     await second.locator('#body [data-event-id="'+sony+'"]').waitFor({state:'detached'});
     await second.locator('#addEventBtn').click();assert.ok(await second.locator('#eventEditModal').isVisible());
     await second.locator('#eventEditName').fill('編集中の内容を維持');
     await first.evaluate(id=>localStorage.setItem('money_copy_ledger_2026_event_edit_drafts_key_v1',JSON.stringify({[id]:{nightText:'別タブで編集中'}})),sony);
     assert.equal(await second.locator('#eventEditName').inputValue(),'編集中の内容を維持');
     await second.locator('#eventEditClose').click();
     await second.locator('#body [data-event-id="'+sony+'"]').waitFor({state:'attached'});
     await a.context.close();
   });
   await assertLog('送付日の書き順や表記が違っても保護し、締切や資料送付だけなら候補に残す',async()=>{
     const ci=structuredClone(input);
     const baseRow={date:'2026-12-01',endDate:'2026-12-01',dateText:'2026-12-01',url:'',venue:'',rating:'',nightTime:'',nightText:'',attendanceStatus:'',visitDates:[]};
     const scenarios=[
       ['payout-a','2027年1月15日までにギフトコードを送付'],
       ['payout-b','ギフトコードの発送は1/15'],
       ['payout-c','12/25に特典を配布予定'],
       ['payout-d','付与は2027-01-15'],
       ['payout-e','２／１５にクーポンを配信'],
       ['deadline-control','2027年1月15日締切。指定のフォームに入力'],
       ['document-control','資料を1/15までに送付'],
     ];
     for(const [id,cond] of scenarios)
       ci['展示会一覧.json'].events.push({...baseRow,id,name:'検査項目 '+id,conditionLines:['抽選：ギフト1名','条件：'+cond]});
     const x=await make(candidate,{fixture:ci});await open(x.page);
     const ids=await candidateIds(x.page);assert.ok(ids.includes('deadline-control'));assert.ok(ids.includes('document-control'));
     for(const [id] of scenarios.slice(0,5)) assert.ok(!ids.includes(id),id);
     await selectFilter(x.page,'protected');const names=await tidy(x.page).innerText();
     for(const [id] of scenarios.slice(0,5))assert.ok(names.includes(id),id);
     await x.context.close();
   });
   await assertLog('既存の「興味あり」を同じWorkerコード経由で隔離データだけに保存できる',async()=>{
     const a=await make(candidate,{init:()=>localStorage.setItem('money_copy_ledger_2026_end_edit_key_key_v1','fixture-key')});
     const id='money-ai-business-conference-2027-spring-tokyo';
     await a.page.locator('#body [data-event-id="'+id+'"] .interest-toggle').check();
     await a.page.locator('#githubSaveState').filter({hasText:'GitHubへ保存しました'}).waitFor({timeout:8000});
     assert.ok(db['イベント一覧.json'].events.find(e=>e.id===id)?.planning?.interested);
     assert.ok(workerLog.some(([method,path,b])=>method==='POST'&&path==='/save-v2'&&b.action==='planning_state'));
     assert.ok(ghlog.some(([method,path])=>method==='PATCH'&&path==='git/refs/heads/main'));
     assert.equal(input['イベント一覧.json'].events.find(e=>e.id===id)?.planning,undefined);
     await a.context.close();
   });
   await assertLog('例外および予定外のネットワーク接続がない',()=>{assert.deepEqual(b.errors,[]);assert.deepEqual(p.errors,[]);assert.deepEqual(blocked,[]);});
  }
  console.log('TOTAL PASS',logs.length,'WORKER',JSON.stringify(workerLog),'GITHUB_FIXTURE',JSON.stringify(ghlog));
}finally{await browser.close();}
