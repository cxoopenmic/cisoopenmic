import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
const code=readFileSync(new URL('../public/frequencies/player-v6.js',import.meta.url),'utf8');
const key=n=>'/account/events/night-'+n+'/resonance/audio/11111111-1111-4111-8111-11111111111'+n;
const row=(n,title,kind='audio')=>`<article data-library-item data-event="night-${n}" data-channel="resonance" data-kind="${kind}" data-search="${title} Toronto Aiden" data-audio-keys='${JSON.stringify(kind==='audio'?[key(n)]:[])}'><strong>${title}</strong><span data-listening-state></span><button data-save-event="night-${n}" disabled>Save</button><span data-save-feedback="night-${n}"></span></article>`;
const markup=`<html lang="en"><body data-frequencies-app><main><h1>Your library</h1><form data-library-tools><input name="q"><select name="status">${['all','saved','new','progress','finished'].map(v=>`<option value="${v}">${v}</option>`)}</select><select name="channel"><option value="all">All</option><option value="resonance">Resonance</option></select><select name="kind">${['all','audio','text'].map(v=>`<option value="${v}">${v}</option>`)}</select><span data-library-count></span><p data-library-sync></p><button type="reset">Clear filters</button></form><section data-library-empty hidden></section>${row(1,'Montréal perspectives')}${row(2,'Leadership')}${row(3,'Security')}${row(4,'Reading edition','text')}</main></body></html>`;
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
function service(){
 const saved={},progress={[key(2)]:{position:35,duration:120,revision:1},[key(3)]:{position:0,duration:90,revision:1,completed:true}};
 let fail=false,hold=null;const writes=[];
 const fetch=async(url,options)=>{
  if(url==='/account/resonance/progress')return {status:200,json:async()=>({ok:true,scope:'account',progress:structuredClone(progress)})};
  assert.equal(url,'/account/resonance/saved');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
  if(fail)throw Error('offline');
  if(options.method==='GET')return {status:200,json:async()=>({ok:true,scope:'account',saved:structuredClone(saved)})};
  const body=JSON.parse(options.body);writes.push(body);if(hold)await hold;
  if(body.revision!==(saved[body.event_id]?.revision||0))return {status:409,json:async()=>({ok:false,error:'saved_conflict',saved:structuredClone(saved[body.event_id])})};
  saved[body.event_id]={saved:body.saved,revision:body.revision+1,updated:Date.now()};
  return {status:200,json:async()=>({ok:true,saved:structuredClone(saved[body.event_id])})};
 };
 return {saved,progress,writes,fetch,set fail(v){fail=v;},set hold(v){hold=v;}};
}
async function fixture(api=service(),query=''){
 const dom=new JSDOM(markup,{url:'https://cisoopenmic.com/account/resonance?view=frequencies&tab=library'+query,runScripts:'outside-only',virtualConsole:new VirtualConsole()});const w=dom.window;w.fetch=api.fetch;await w.eval(code);
 const filter=(name,value)=>{const f=w.document.querySelector(`[name="${name}"]`);f.value=value;f.dispatchEvent(new w.Event('input',{bubbles:true}));};
 const visible=()=>[...w.document.querySelectorAll('[data-library-item]')].filter(e=>!e.hidden).map(e=>e.dataset.event);
 const button=id=>w.document.querySelector(`[data-save-event="night-${id}"]`);
 return {dom,w,api,filter,visible,button};
}
test('search ignores accents, combines filters and preserves query state in the URL',async t=>{
 const f=await fixture();t.after(()=>f.w.close());
 f.filter('q','montreal');assert.deepEqual(f.visible(),['night-1']);assert.equal(new URL(f.w.location.href).searchParams.get('q'),'montreal');
 f.filter('status','finished');assert.deepEqual(f.visible(),[]);assert.equal(f.w.document.querySelector('[data-library-empty]').hidden,false);
 f.w.document.querySelector('form').reset();assert.equal(f.visible().length,4);assert.equal(new URL(f.w.location.href).searchParams.has('q'),false);
 f.filter('kind','text');assert.deepEqual(f.visible(),['night-4']);
 const reopened=await fixture(f.api,'&status=progress&channel=resonance');t.after(()=>reopened.w.close());assert.deepEqual(reopened.visible(),['night-2']);
});
test('listening states distinguish new, in progress, finished and text without autoplay',async t=>{
 const f=await fixture();t.after(()=>f.w.close());
 for(const [status,id] of [['new',1],['progress',2],['finished',3]]){f.filter('status',status);assert.deepEqual(f.visible(),['night-'+id]);}
 assert.match(f.w.document.querySelector('[data-event="night-3"] [data-listening-state]').textContent,/Finished · 1:30/);
 assert.equal(f.w.document.querySelector('.mini-player').hidden,true);
});
test('saving and removing sync across independent clients and stale writes surface a conflict',async t=>{
 const api=service(),a=await fixture(api),stale=await fixture(api);t.after(()=>{a.w.close();stale.w.close();});
 a.button(1).click();await settle();assert.equal(a.button(1).getAttribute('aria-pressed'),'true');assert.equal(api.saved['night-1'].saved,true);
 const b=await fixture(api,'&status=saved');t.after(()=>b.w.close());assert.deepEqual(b.visible(),['night-1']);
 b.button(1).click();await settle();assert.equal(api.saved['night-1'].saved,false);assert.deepEqual(b.visible(),[]);
 stale.button(1).click();await settle();assert.equal(api.saved['night-1'].saved,false);assert.match(stale.w.document.querySelector('[data-save-feedback]').textContent,/another device/);
 stale.button(1).click();await settle();assert.equal(api.saved['night-1'].saved,true);assert.equal(api.saved['night-1'].revision,3);
});
test('save failures do not claim success and repeated clicks cannot race a pending save',async t=>{
 const api=service(),f=await fixture(api);t.after(()=>f.w.close());
 api.fail=true;f.button(2).click();await settle();assert.equal(f.button(2).getAttribute('aria-pressed'),'false');assert.match(f.w.document.querySelector('[data-save-feedback="night-2"]').textContent,/Not saved/);
 api.fail=false;let release;api.hold=new Promise(r=>release=r);f.button(2).click();f.button(2).click();await settle();assert.equal(api.writes.length,1);assert.equal(f.button(2).disabled,true);
 api.hold=null;release();await settle();assert.equal(f.button(2).getAttribute('aria-pressed'),'true');
});
test('saved API outage leaves browsing available and reports unavailable account filters',async t=>{
 const api=service();api.fail=true;const f=await fixture(api);t.after(()=>f.w.close());assert.equal(f.visible().length,4);assert.equal(f.button(1).disabled,true);assert.match(f.w.document.querySelector('[data-library-sync]').textContent,/temporarily unavailable/);
});
