import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
const version='v7';
const code=readFileSync(new URL('../public/frequencies/player-'+version+'.js',import.meta.url),'utf8');
const origin='https://cisoopenmic.com';
const home='/account/resonance?view=frequencies';
const library=home+'&tab=library',channels=home+'&tab=channels';
const id='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
const edition=n=>`/account/events/night-${n}/resonance?view=frequencies`;
const audioPath=n=>`/account/events/night-${n}/resonance/audio/${n===1?id:second}`;
const source=n=>`<div data-queue-source data-queue-key="${audioPath(n)}" data-queue-title="Recording ${n}" data-queue-voice="Aiden" data-queue-edition="${edition(n)}"><button data-queue-add="next">Next ${n}</button><button data-queue-add="last">Add ${n}</button></div>`;
const player=n=>`<section data-frequency-player data-recording-title="Recording ${n}" data-recording-url="${edition(n)}"><h3>Aiden</h3><audio src="${audioPath(n)}" preload="none" controls></audio><p class="download"><a download href="${audioPath(n)}">Download audio</a></p></section>`;
function page(url){const u=new URL(url,origin),tab=u.searchParams.get('tab');const content=u.pathname.includes('night-3')?player(3):u.pathname.includes('night-2')?player(2):u.pathname.includes('/events/')||!tab?player(1):tab==='library'?`<a href="${edition(1)}">First recording</a><a href="${edition(2)}">Second recording</a>`:'<p>Four channels</p>';
 return `<!doctype html><html lang="en"><head><title>${tab||'Listen'} · Frequencies</title></head><body data-frequencies-app><main><h1>${tab||'Home'}</h1>${content}${source(1)}${source(2)}${source(3)}<nav><a href="${home}">Home</a><a href="${library}">Library</a><a href="${channels}">Channels</a><a href="/radar/">Radar articles</a></nav></main></body></html>`;}
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
async function fixture(){
 const dom=new JSDOM(page(home),{url:origin+home,runScripts:'outside-only',virtualConsole:new VirtualConsole()});const w=dom.window;
 const states=new WeakMap();const state=a=>{if(!states.has(a))states.set(a,{paused:true,time:0,duration:NaN,ended:false,plays:0,loads:0});return states.get(a);};
 for(const [name,field] of [['paused','paused'],['duration','duration'],['ended','ended']])Object.defineProperty(w.HTMLMediaElement.prototype,name,{get(){return state(this)[field];}});
 Object.defineProperty(w.HTMLMediaElement.prototype,'currentTime',{get(){return state(this).time;},set(v){state(this).time=v;this.dispatchEvent(new w.Event('seeked'));}});
 let blockPlayback=false;w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
 w.HTMLMediaElement.prototype.play=async function(){if(blockPlayback){const e=Error('blocked');e.name='NotAllowedError';throw e;}const s=state(this);s.plays++;s.paused=false;if(!Number.isFinite(s.duration)){s.duration=120;this.dispatchEvent(new w.Event('loadedmetadata'));}this.dispatchEvent(new w.Event('play'));this.dispatchEvent(new w.Event('playing'));};
 w.HTMLMediaElement.prototype.pause=function(){const s=state(this);if(!s.paused){s.paused=true;this.dispatchEvent(new w.Event('pause'));}};
 w.HTMLMediaElement.prototype.load=function(){const s=state(this);s.loads++;s.time=0;s.duration=NaN;this.dispatchEvent(new w.Event('emptied'));};w.scrollTo=()=>{};
 let denied=false,fail=false,holdLibrary=null,progressDenied=false,holdEdition=null;const progress={},writes=[],requests=[];
 w.fetch=async (url,options={})=>{
  const href=String(url);requests.push(href);
  if(href==='/account/resonance/saved')return {status:200,json:async()=>({ok:true,scope:'account',saved:{}})};
  if(href==='/account/resonance/progress'){
   if(progressDenied)return {status:401,json:async()=>({ok:false})};
   if(options.method==='POST') {const input=JSON.parse(options.body),key=`/account/events/${input.event_id}/resonance/audio/${input.audio_id}`;writes.push(input);progress[key]={position:input.position,duration:input.duration,revision:(progress[key]?.revision||0)+1,updated:Date.now()};return {status:200,json:async()=>({ok:true,progress:progress[key]})};}
   return {status:200,json:async()=>({ok:true,scope:'account',progress:structuredClone(progress)})};
  }
  if(holdEdition&&href.includes('/events/'))await holdEdition;
  if(fail)throw Error('offline');
  if(holdLibrary&&href===origin+library)await holdLibrary;
  if(denied&&href.includes('/events/'))return {status:404,ok:false,url:href};
  return {status:200,ok:true,url:href,text:async()=>page(href)};
 };
 await w.eval(code);
 const click=label=>{const el=[...w.document.querySelectorAll('a,button')].find(e=>e.textContent===label||e.getAttribute('aria-label')===label);assert.ok(el,label);el.click();return el;};
 const navigate=async label=>{click(label);await settle();};
 return {w,dom,state,click,navigate,writes,requests,progress,set blockPlayback(v){blockPlayback=v;},set holdEdition(v){holdEdition=v;},set progressDenied(v){progressDenied=v;},set denied(v){denied=v;},set fail(v){fail=v;},set holdLibrary(v){holdLibrary=v;}};
}

const queueTitles=f=>[...f.w.document.querySelectorAll('[data-queue-list] a')].map(e=>e.textContent);
const action=(f,selector)=>f.w.document.querySelector(selector).click();
const end=async(f,a)=>{f.state(a).ended=true;f.state(a).paused=true;f.state(a).time=120;a.dispatchEvent(new f.w.Event('ended'));await settle();};
test('Play next promotes one unique recording; queue can reorder, remove and clear without starting audio',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Add 1');f.click('Add 2');f.click('Add 3');f.click('Next 3');assert.deepEqual(queueTitles(f),['1. Recording 3','2. Recording 1','3. Recording 2']);
 action(f,'[data-queue-action="down"]');assert.deepEqual(queueTitles(f),['1. Recording 1','2. Recording 3','3. Recording 2']);
 action(f,'[data-queue-action="remove"]');assert.deepEqual(queueTitles(f),['1. Recording 3','2. Recording 2']);
 assert.equal(f.w.document.querySelector('audio').paused,true);assert.equal(f.w.document.querySelector('[data-queue-auto]').checked,false);
 action(f,'[data-queue-clear]');assert.deepEqual(queueTitles(f),[]);
});
test('manual queue playback preserves the view, resumes account progress and consumes only the started item',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.progress[audioPath(2)]={position:35,duration:120,revision:1};f.click('Add 2');f.click('Add 3');
 action(f,'[data-queue-start]');await settle();const a=f.w.document.querySelector('[data-frequency-media] audio[src="'+audioPath(2)+'"]');assert.equal(a.paused,false);assert.equal(a.currentTime,35);assert.equal(f.w.location.pathname,'/account/resonance');assert.deepEqual(queueTitles(f),['1. Recording 3']);assert.equal(f.w.document.querySelector('[data-mini-title]').textContent,'Recording 2');
 await f.navigate('Library');assert.equal(a.paused,false);assert.deepEqual(queueTitles(f),['1. Recording 3']);
 f.w.document.querySelector('[data-mini-open]').click();await settle();assert.equal(f.w.document.querySelectorAll('audio[src="'+audioPath(2)+'"]').length,1);assert.equal(a.paused,false);
});
test('continuous playback is off by default and advances only after explicit opt-in',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Play');await settle();let a=f.w.document.querySelector('audio');f.click('Add 2');await end(f,a);assert.deepEqual(queueTitles(f),['1. Recording 2']);assert.equal(f.w.document.querySelectorAll('audio').length,1);
 action(f,'[data-queue-auto]');f.click('Add 3');action(f,'[data-queue-start]');await settle();a=[...f.w.document.querySelectorAll('audio')].find(a=>!a.paused);assert.ok(a);await end(f,a);
 const next=[...f.w.document.querySelectorAll('audio')].find(a=>!a.paused);assert.ok(next, f.w.document.querySelector('[data-queue-status]').textContent+' '+JSON.stringify(queueTitles(f)));assert.equal(next.getAttribute('src'),audioPath(3));assert.deepEqual(queueTitles(f),[]);assert.ok(f.writes.some(w=>w.completed===true));
});
test('blocked playback and transient failures retain the item for an explicit retry',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Add 2');f.fail=true;action(f,'[data-queue-start]');await settle();assert.deepEqual(queueTitles(f),['1. Recording 2']);
 f.fail=false;f.blockPlayback=true;action(f,'[data-queue-start]');await settle();assert.deepEqual(queueTitles(f),['1. Recording 2']);assert.match(f.w.document.querySelector('[data-queue-status]').textContent,/Retry/);
 f.blockPlayback=false;action(f,'[data-queue-start]');await settle();assert.deepEqual(queueTitles(f),[]);assert.equal(f.w.document.querySelector('[data-mini-title]').textContent,'Recording 2');
});
test('withdrawal removes the unavailable item without silently skipping to another recording',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Add 2');f.click('Add 3');f.denied=true;action(f,'[data-queue-start]');await settle();assert.deepEqual(queueTitles(f),['1. Recording 3']);assert.match(f.w.document.querySelector('[data-queue-status]').textContent,/no longer available/);assert.equal(f.w.document.querySelector('audio').paused,true);
});
test('editing or clearing cancels pending automatic work and account access loss clears the queue',async t=>{
 const f=await fixture();t.after(()=>f.w.close());let release;f.holdEdition=new Promise(r=>release=r);f.click('Add 2');action(f,'[data-queue-start]');await settle();action(f,'[data-queue-clear]');f.holdEdition=null;release();await settle();assert.equal(f.w.document.querySelector('audio').paused,true);assert.deepEqual(queueTitles(f),[]);
 f.click('Play');await settle();f.click('Add 2');f.progressDenied=true;action(f,'[data-queue-start]');await settle();assert.deepEqual(queueTitles(f),[]);assert.equal(f.w.document.querySelector('audio').paused,true);assert.match(f.w.document.querySelector('[data-queue-status]').textContent,/account access changed/);
});

test('clearing the queue leaves current audio running and reloading starts with an empty queue',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Play');await settle();const a=f.w.document.querySelector('audio');f.click('Add 2');action(f,'[data-queue-clear]');assert.equal(a.paused,false);assert.deepEqual(queueTitles(f),[]);
 f.click('Add 2');const reopened=await fixture();t.after(()=>reopened.w.close());assert.deepEqual(queueTitles(reopened),[]);assert.equal(reopened.w.document.querySelector('[data-queue-auto]').checked,false);
});
