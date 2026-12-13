import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
for (const version of ['v4','v5','v6','v7']) {
const code=readFileSync(new URL('../public/frequencies/player-'+version+'.js',import.meta.url),'utf8');
const key='/account/events/night/resonance/audio/11111111-1111-4111-8111-111111111111';
class Element {
 constructor(){this.events={};this.attrs={};this.dataset={};this.children=[];this.classList={toggle(){},add(){},remove(){}};}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
 async emit(name){for(const fn of this.events[name]||[])await fn();}
 setAttribute(k,v){this.attrs[k]=v;} getAttribute(k){return this.attrs[k]??null;}
 append(child){this.children.push(child);} querySelector(selector){return this.nodes?.[selector];}
 set innerHTML(_){this.nodes=Object.fromEntries(['.play-toggle','input','[data-back]','[data-forward]','select','[data-status]','[data-elapsed]','[data-duration]','[data-progress-note]','[data-restart]','[data-import]'].map(k=>[k,new Element()]));}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function service(initial={}){
 const progress=structuredClone(initial),writes=[];let unavailable=false,hold=null;
 const fetch=async(url,options)=>{
  assert.equal(url,'/account/resonance/progress');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
  if(unavailable)throw Error('offline');
  if(options.method==='GET')return {status:200,json:async()=>({ok:true,scope:'account-scope',progress:structuredClone(progress)})};
  const body=JSON.parse(options.body);writes.push(body);assert.equal(body.scope,'account-scope');assert.equal(body.audio_id,key.split('/')[6]);assert.equal(body.event_id,'night');
  if(hold)await hold;
  if(body.revision!==(progress[key]?.revision||0))return {status:409,json:async()=>({ok:false,error:'progress_conflict'})};
  progress[key]={position:body.position,duration:body.duration,revision:body.revision+1,updated:Date.now(),completed:!!body.completed};
  return {status:200,json:async()=>({ok:true,progress:structuredClone(progress[key])})};
 };
 return {fetch,progress,writes,set unavailable(v){unavailable=v;},set hold(v){hold=v;}};
}
async function player(api,lang='en',localStorage=undefined){
 const root=new Element(),a=new Element(),window=new Element();
 Object.assign(a,{paused:true,ended:false,currentTime:0,duration:NaN,controls:true,hidden:false,error:null,playbackRate:1});a.attrs.src=key;
 a.play=async()=>{a.paused=false;await a.emit('play');if(!Number.isFinite(a.duration)){a.duration=120;await a.emit('loadedmetadata');}await a.emit('playing');};
 a.pause=()=>{a.paused=true;void a.emit('pause');};a.load=()=>{a.error=null;};root.nodes={audio:a};
 const document=Object.assign(new Element(),{documentElement:{lang},querySelectorAll:s=>s==='[data-frequency-player]'?[root]:[],querySelector:()=>null,createElement:()=>new Element()});
 await vm.runInNewContext(code,{document,window,fetch:api.fetch,localStorage,AbortController,setTimeout,clearTimeout});
 return {a,c:root.children[0].nodes,window,document};
}
test(version+' account progress resumes across independent clients without local storage or autoplay',async()=>{
 const api=service();const first=await player(api);await first.c['.play-toggle'].emit('click');first.a.currentTime=47;await first.a.emit('pause');await settle();
 assert.equal(api.progress[key].position,47);
 const second=await player(api);assert.equal(second.a.paused,true);assert.equal(second.c['[data-status]'].textContent,'Resume at 0:47');
 await second.c['.play-toggle'].emit('click');assert.equal(second.a.currentTime,47);assert.equal(second.a.paused,false);
});
test(version+' restart and completion sync zero with a revision so an old device cannot resurrect progress',async()=>{
 const api=service({[key]:{position:45,duration:120,revision:1,updated:1}});
 const first=await player(api),stale=await player(api);
 await first.c['[data-restart]'].emit('click');await settle();assert.equal(api.progress[key].position,0);
 await stale.c['.play-toggle'].emit('click');stale.a.currentTime=60;await stale.a.emit('pause');await settle();
 assert.equal(api.progress[key].position,0);assert.match(stale.c['[data-progress-note]'].textContent,/changed on another device/);
 const fresh=await player(api);await fresh.c['.play-toggle'].emit('click');fresh.a.currentTime=120;fresh.a.ended=true;await fresh.a.emit('ended');await settle();assert.equal(api.progress[key].position,0);
});
test(version+' outages are visible without blocking playback and reconnecting retries saves',async()=>{
 const api=service();api.unavailable=true;const p=await player(api);assert.match(p.c['[data-progress-note]'].textContent,/Not synced/);
 await p.c['.play-toggle'].emit('click');assert.equal(p.a.paused,false);p.a.currentTime=35;p.a.paused=true;await p.a.emit('pause');
 api.unavailable=false;await p.c['.play-toggle'].emit('click');await settle();assert.equal(api.progress[key].position,35);assert.match(p.c['[data-progress-note]'].textContent,/synced to your account/);
 api.unavailable=true;p.a.currentTime=50;await p.a.emit('pause');await settle();assert.match(p.c['[data-progress-note]'].textContent,/Not synced/);
 api.unavailable=false;await p.a.emit('pause');await settle();assert.equal(api.progress[key].position,50);
});
test(version+' concurrent events serialize saves and retain the newest queued position',async()=>{
 const api=service();const p=await player(api);await p.c['.play-toggle'].emit('click');let release;api.hold=new Promise(resolve=>{release=resolve;});
 p.a.currentTime=10;await p.a.emit('pause');p.a.currentTime=25;await p.a.emit('seeked');p.a.currentTime=30;await p.window.emit('pagehide');
 assert.equal(api.writes.length,1);api.hold=null;release();await settle();assert.equal(api.progress[key].position,30);assert.deepEqual(api.writes.map(w=>w.revision),[0,1]);
});
test(version+' French sync state, skipping and seek retain media behavior',async()=>{
 const api=service();const p=await player(api,'fr');await p.c['.play-toggle'].emit('click');await p.c['[data-forward]'].emit('click');assert.equal(p.a.currentTime,15);await p.c['[data-back]'].emit('click');assert.equal(p.a.currentTime,0);
 p.c.input.value='50';await p.c.input.emit('change');assert.equal(p.a.currentTime,60);await p.a.emit('seeked');await settle();assert.match(p.c['[data-progress-note]'].textContent,/synchronisée avec votre compte/);
});

test(version+' legacy device progress requires an explicit import and never overrides account progress',async()=>{
 const local={getItem:()=>JSON.stringify({[key]:{position:25,duration:120,updated:Date.now()}})};
 const api=service();const p=await player(api,'en',local);assert.equal(api.writes.length,0);assert.equal(p.c['[data-import]'].hidden,false);
 await p.c['[data-import]'].emit('click');await settle();assert.equal(api.progress[key].position,25);
 await p.c['.play-toggle'].emit('click');assert.equal(p.a.currentTime,25);
 const other=await player(api,'en',local);assert.equal(other.c['[data-import]'].events.click,undefined);
});

if(version==='v6')test('v6 sends completed status separately from a zero-position restart',async()=>{
 const api=service(),p=await player(api);await p.c['.play-toggle'].emit('click');p.a.currentTime=120;p.a.ended=true;await p.a.emit('ended');await settle();
 assert.equal(api.writes.at(-1).completed,true);assert.equal(api.progress[key].position,0);
 const fresh=await player(api);await fresh.c['[data-restart]'].emit('click');await settle();assert.equal(api.progress[key].completed,false);
});

}
