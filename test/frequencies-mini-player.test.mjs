import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
for (const version of ['v5','v6','v7']) {
const code=readFileSync(new URL('../public/frequencies/player-'+version+'.js',import.meta.url),'utf8');
const origin='https://cisoopenmic.com';
const home='/account/resonance?view=frequencies';
const library=home+'&tab=library',channels=home+'&tab=channels';
const id='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';
const edition=n=>`/account/events/night-${n}/resonance?view=frequencies`;
const audioPath=n=>`/account/events/night-${n}/resonance/audio/${n===1?id:second}`;
const player=n=>`<section data-frequency-player data-recording-title="Recording ${n}" data-recording-url="${edition(n)}"><h3>Aiden</h3><audio src="${audioPath(n)}" preload="none" controls></audio><p class="download"><a download href="${audioPath(n)}">Download audio</a></p></section>`;
function page(url){const u=new URL(url,origin),tab=u.searchParams.get('tab');const content=u.pathname.includes('night-2')?player(2):u.pathname.includes('/events/')||!tab?player(1):tab==='library'?`<a href="${edition(1)}">First recording</a><a href="${edition(2)}">Second recording</a>`:'<p>Four channels</p>';
 return `<!doctype html><html lang="en"><head><title>${tab||'Listen'} · Frequencies</title></head><body data-frequencies-app><main><h1>${tab||'Home'}</h1>${content}<nav><a href="${home}">Home</a><a href="${library}">Library</a><a href="${channels}">Channels</a><a href="/radar/">Radar articles</a></nav></main></body></html>`;}
const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
async function fixture(){
 const dom=new JSDOM(page(home),{url:origin+home,runScripts:'outside-only',virtualConsole:new VirtualConsole()});const w=dom.window;
 const states=new WeakMap();const state=a=>{if(!states.has(a))states.set(a,{paused:true,time:0,duration:NaN,ended:false,plays:0,loads:0});return states.get(a);};
 for(const [name,field] of [['paused','paused'],['duration','duration'],['ended','ended']])Object.defineProperty(w.HTMLMediaElement.prototype,name,{get(){return state(this)[field];}});
 Object.defineProperty(w.HTMLMediaElement.prototype,'currentTime',{get(){return state(this).time;},set(v){state(this).time=v;this.dispatchEvent(new w.Event('seeked'));}});
 w.HTMLMediaElement.prototype.play=async function(){const s=state(this);s.plays++;s.paused=false;if(!Number.isFinite(s.duration)){s.duration=120;this.dispatchEvent(new w.Event('loadedmetadata'));}this.dispatchEvent(new w.Event('play'));this.dispatchEvent(new w.Event('playing'));};
 w.HTMLMediaElement.prototype.pause=function(){const s=state(this);if(!s.paused){s.paused=true;this.dispatchEvent(new w.Event('pause'));}};
 w.HTMLMediaElement.prototype.load=function(){const s=state(this);s.loads++;s.time=0;s.duration=NaN;this.dispatchEvent(new w.Event('emptied'));};w.scrollTo=()=>{};
 let denied=false,fail=false,holdLibrary=null,progressDenied=false;const progress={},writes=[],requests=[];
 w.fetch=async (url,options={})=>{
  const href=String(url);requests.push(href);
  if(href==='/account/resonance/saved')return {status:200,json:async()=>({ok:true,scope:'account',saved:{}})};
  if(href==='/account/resonance/progress'){
   if(progressDenied)return {status:401,json:async()=>({ok:false})};
   if(options.method==='POST') {const input=JSON.parse(options.body),key=`/account/events/${input.event_id}/resonance/audio/${input.audio_id}`;writes.push(input);progress[key]={position:input.position,duration:input.duration,revision:(progress[key]?.revision||0)+1,updated:Date.now()};return {status:200,json:async()=>({ok:true,progress:progress[key]})};}
   return {status:200,json:async()=>({ok:true,scope:'account',progress:structuredClone(progress)})};
  }
  if(fail)throw Error('offline');
  if(holdLibrary&&href===origin+library)await holdLibrary;
  if(denied&&href.includes('/events/'))return {status:404,ok:false,url:href};
  return {status:200,ok:true,url:href,text:async()=>page(href)};
 };
 await w.eval(code);
 const click=label=>{const el=[...w.document.querySelectorAll('a,button')].find(e=>e.textContent===label||e.getAttribute('aria-label')===label);assert.ok(el,label);el.click();return el;};
 const navigate=async label=>{click(label);await settle();};
 return {w,dom,state,click,navigate,writes,requests,progress,set progressDenied(v){progressDenied=v;},set denied(v){denied=v;},set fail(v){fail=v;},set holdLibrary(v){holdLibrary=v;}};
}
test(version+' one stable audio element keeps time and playback through Home, Library, Channels, recording and Back',async t=>{
 const f=await fixture();t.after(()=>f.dom.window.close());f.click('Play');await settle();const a=f.w.document.querySelector('[data-frequency-media] audio');a.currentTime=42;
 await f.navigate('Library');assert.equal(a.paused,false);assert.equal(a.currentTime,42);assert.equal(f.w.document.querySelector('h1').textContent,'library');assert.equal(f.w.document.activeElement.tagName,'H1');
 await f.navigate('Channels');await f.navigate('Home');assert.equal(f.w.document.querySelectorAll('audio').length,1);assert.equal(f.w.document.querySelector('audio'),a);assert.equal(f.state(a).plays,1);
 f.w.document.querySelector('[data-mini-open]').click();await settle();assert.equal(f.w.location.pathname,'/account/events/night-1/resonance');assert.equal(a.paused,false);
 const popped=new Promise(resolve=>f.w.addEventListener('popstate',resolve,{once:true}));f.w.history.back();await popped;await settle();assert.equal(f.w.location.pathname,'/account/resonance');assert.equal(a.currentTime,42);
});
test(version+' mini controls pause/resume and close saves position while releasing media',async t=>{
 const f=await fixture();t.after(()=>f.dom.window.close());f.click('Play');await settle();const a=f.w.document.querySelector('audio');a.currentTime=37;await f.navigate('Library');
 f.click('Pause recording');await settle();assert.equal(a.paused,true);assert.equal(f.progress[audioPath(1)].position,37);
 f.click('Resume recording');await settle();assert.equal(a.paused,false);
 f.click('Close player');await settle();assert.equal(a.paused,true);assert.ok(f.state(a).loads>0);assert.equal(f.w.document.querySelector('.mini-player').hidden,true);assert.equal(f.progress[audioPath(1)].position,37);
});
test(version+' switching recording pauses the first and navigation cleans up inactive media',async t=>{
 const f=await fixture();t.after(()=>f.dom.window.close());f.click('Play');await settle();const first=f.w.document.querySelector('audio');
 await f.navigate('Library');await f.navigate('Second recording');f.click('Play');await settle();assert.equal(first.paused,true);assert.equal(f.w.document.querySelector('[data-mini-title]').textContent,'Recording 2');
 await f.navigate('Channels');assert.equal(f.w.document.querySelectorAll('audio').length,1);assert.equal(f.w.document.querySelector('audio').getAttribute('src'),audioPath(2));
});
test(version+' withdrawal stops buffered playback; network failure keeps the current view with a retry message',async t=>{
 const f=await fixture();t.after(()=>f.dom.window.close());f.click('Play');await settle();const a=f.w.document.querySelector('audio');
 f.fail=true;await f.navigate('Library');assert.equal(f.w.document.querySelector('h1').textContent,'Home');assert.equal(f.w.document.querySelector('[role=alert]').hidden,false);assert.equal(a.paused,false);
 f.fail=false;f.denied=true;await f.navigate('Library');assert.equal(a.paused,true);assert.equal(f.w.document.querySelector('.mini-player').hidden,true);
});
test(version+' latest navigation wins and modified/external links retain normal browser behavior',async t=>{
 const f=await fixture();t.after(()=>f.dom.window.close());let release;f.holdLibrary=new Promise(resolve=>{release=resolve;});f.click('Library');await f.navigate('Channels');f.holdLibrary=null;release();await settle();assert.equal(f.w.document.querySelector('h1').textContent,'channels');
 const link=[...f.w.document.querySelectorAll('a')].find(e=>e.textContent==='Home');const modified=new f.w.MouseEvent('click',{bubbles:true,cancelable:true,button:0,ctrlKey:true});link.dispatchEvent(modified);assert.equal(modified.defaultPrevented,false);
 const external=[...f.w.document.querySelectorAll('a')].find(e=>e.textContent==='Radar articles');const event=new f.w.MouseEvent('click',{bubbles:true,cancelable:true,button:0});external.dispatchEvent(event);assert.equal(event.defaultPrevented,false);
});

if(version==='v6')test('v6 hides the mini-player on Now Playing and restores it when browsing',async t=>{
 const f=await fixture();t.after(()=>f.w.close());
 const root=f.w.document.querySelector('[data-frequency-player]');
 const article=f.w.document.createElement('article');article.dataset.nowPlaying='';root.replaceWith(article);article.append(root);
 f.click('Play');await settle();const audio=f.w.document.querySelector('audio');
 assert.equal(f.w.document.querySelector('.mini-player').hidden,true);
 await f.navigate('Library');assert.equal(f.w.document.querySelector('.mini-player').hidden,false);assert.equal(audio.paused,false);
});

if(version==='v6')test('v6 clears buffered playback when account access is lost but survey HTML remains available',async t=>{
 const f=await fixture();t.after(()=>f.w.close());f.click('Play');await settle();const audio=f.w.document.querySelector('audio');
 f.progressDenied=true;await f.navigate('Library');assert.equal(audio.paused,true);assert.equal(f.w.document.querySelector('.mini-player').hidden,true);
});

}
