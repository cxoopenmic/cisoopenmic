import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sources=['player-v1.js','player-v2.js','player-v3.js'].map(name=>readFileSync(new URL('../public/frequencies/'+name,import.meta.url),'utf8'));
class Element {
 constructor(){this.events={};this.attrs={};this.dataset={};this.children=[];this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),add:c=>this.classes.add(c),remove:c=>this.classes.delete(c)};}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
 async emit(name){for(const fn of this.events[name]||[])await fn();}
 setAttribute(k,v){this.attrs[k]=v;}
 getAttribute(k){return this.attrs[k]??null;}
 append(child){this.children.push(child);}
 querySelector(selector){return this.nodes?.[selector];}
 set innerHTML(_){this.nodes=Object.fromEntries(['.play-toggle','input','[data-back]','[data-forward]','select','[data-status]','[data-elapsed]','[data-duration]','[data-progress-note]','[data-restart]'].map(k=>[k,new Element()]));}
}
function fixture(count=1,lang='en',script=sources[0],storage=new Map(),links=[]){
 const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}; const window=new Element();
 const roots=Array.from({length:count},(_,index)=>{const root=new Element(),audio=new Element();Object.assign(audio,{paused:true,ended:false,currentTime:0,duration:NaN,controls:true,hidden:false,error:null,playbackRate:1});audio.play=async()=>{if(audio.reject)throw new Error('Unavailable');audio.paused=false;await audio.emit('play');await audio.emit('playing');};audio.pause=()=>{audio.paused=true;void audio.emit('pause');};audio.load=()=>{audio.error=null;};audio.attrs.src='/account/events/test/resonance/audio/'+String(index+1).padStart(36,'0');root.nodes={audio};return root;});
 const section=new Element();section.hidden=true;
 const document=Object.assign(new Element(),{documentElement:{lang},querySelectorAll:selector=>selector==='[data-frequency-player]'?roots:links,querySelector:()=>section,createElement:()=>new Element()});vm.runInNewContext(script,{document,window,localStorage});return roots.map(root=>({root,a:root.nodes.audio,c:root.children[0].nodes,window,document,section}));
}
for (const [version,code] of sources.entries()) {
 test('v'+(version+1)+' player uses real media state, bounded seeking, speed and completed playback',async()=>{
 const {root,a,c}=fixture(1,'en',code)[0];assert.equal(a.hidden,true);assert.equal(c.input.disabled,true);assert.equal(a.currentTime,0);
 await c['.play-toggle'].emit('click');assert.equal(a.paused,false);assert.equal(c['.play-toggle'].attrs['aria-label'],'Pause');
 a.duration=32.24;await a.emit('loadedmetadata');assert.equal(c.input.disabled,false);assert.equal(c['[data-duration]'].textContent,'0:32');
 await c['[data-forward]'].emit('click');assert.equal(a.currentTime,15);await c['[data-back]'].emit('click');await c['[data-back]'].emit('click');assert.equal(a.currentTime,0);
 a.currentTime=30;await c['[data-forward]'].emit('click');assert.equal(a.currentTime,32.24);
 c.input.value='50';await c.input.emit('input');await c.input.emit('change');assert.equal(a.currentTime,16.12);
 c.select.value='1.5';await c.select.emit('change');assert.equal(a.playbackRate,1.5);
 await c['.play-toggle'].emit('click');assert.equal(a.paused,true);a.ended=true;await a.emit('ended');assert.equal(root.classes.has('is-playing'),false);assert.match(c['[data-status]'].textContent,/Finished/);
});
test('v'+(version+1)+' only one recording plays and errors preserve retry and library recovery',async()=>{
 const [one,two]=fixture(2,'en',code);await one.c['.play-toggle'].emit('click');await two.c['.play-toggle'].emit('click');assert.equal(one.a.paused,true);assert.equal(two.a.paused,false);
 two.a.pause();two.a.reject=true;await two.c['.play-toggle'].emit('click');assert.match(two.c['[data-status]'].textContent,/Refresh the library/);assert.equal(two.root.classes.has('is-loading'),false);assert.equal(two.c['.play-toggle'].attrs['aria-label'],'Play');
 two.a.error={code:4};await two.a.emit('error');assert.equal(two.c.input.disabled,true);
});
test('v'+(version+1)+' French playback state is localized',async()=>{const {a,c}=fixture(1,'fr',code)[0];assert.equal(c['.play-toggle'].attrs['aria-label'],'Lire');await c['.play-toggle'].emit('click');assert.equal(c['[data-status]'].textContent,'Lecture en cours');a.currentTime=4;a.pause();assert.match(c['[data-status]'].textContent,/En pause|Reprendre l’écoute/);});

}

const progressKey='frequencies.progress.v1';
test('v3 restores a bookmark after reopening without autoplay and Start over clears it',async()=>{
 const store=new Map();let {a,c,window}=fixture(1,'en',sources[2],store)[0];
 a.duration=120;await a.emit('loadedmetadata');a.currentTime=47;await a.emit('timeupdate');
 a.currentTime=49;await window.emit('pagehide');
 ({a,c}=fixture(1,'en',sources[2],store)[0]);
 assert.equal(a.paused,true);assert.equal(a.currentTime,0);assert.equal(c['[data-status]'].textContent,'Resume at 0:49');
 a.duration=120;await a.emit('loadedmetadata');assert.equal(a.currentTime,49);assert.equal(a.paused,true);
 await c['[data-restart]'].emit('click');assert.equal(a.currentTime,0);assert.deepEqual(JSON.parse(store.get(progressKey)),{});
});
test('v3 saves on background, pause and seek, and removes completed recordings',async()=>{
 const store=new Map();const {a,c,document}=fixture(1,'en',sources[2],store)[0];a.duration=120;await a.emit('loadedmetadata');
 a.currentTime=20;document.visibilityState='hidden';await document.emit('visibilitychange');
 assert.equal(Object.values(JSON.parse(store.get(progressKey)))[0].position,20);
 a.currentTime=35;await a.emit('pause');assert.equal(Object.values(JSON.parse(store.get(progressKey)))[0].position,35);
 a.currentTime=50;await a.emit('seeked');assert.equal(Object.values(JSON.parse(store.get(progressKey)))[0].position,50);
 a.currentTime=120;a.ended=true;await a.emit('ended');assert.deepEqual(JSON.parse(store.get(progressKey)),{});
 assert.match(c['[data-status]'].textContent,/Finished/);
});
test('v3 handles corrupt, expired, shortened recordings and blocked storage without breaking playback',async()=>{
 const key='/account/events/test/resonance/audio/'+String(1).padStart(36,'0');
 for(const value of ['broken', 'null', JSON.stringify({[key]:{position:40,duration:120,updated:1}}),JSON.stringify({[key]:{position:'bad',duration:120,updated:Date.now()}})]){
  const {a,c}=fixture(1,'en',sources[2],new Map([[progressKey,value]]))[0];a.duration=120;await a.emit('loadedmetadata');assert.equal(a.currentTime,0);await c['.play-toggle'].emit('click');assert.equal(a.paused,false);
 }
 const store=new Map([[progressKey,JSON.stringify({[key]:{position:70,duration:120,updated:Date.now()}})]]);
 const shortened=fixture(1,'en',sources[2],store)[0];shortened.a.duration=32;await shortened.a.emit('loadedmetadata');assert.equal(shortened.a.currentTime,0);assert.deepEqual(JSON.parse(store.get(progressKey)),{});
 const blocked={get(){throw Error('blocked');},set(){throw Error('blocked');}};
 const {a,c}=fixture(1,'en',sources[2],blocked)[0];a.duration=120;await a.emit('loadedmetadata');await c['.play-toggle'].emit('click');a.currentTime=10;await a.emit('pause');assert.match(c['[data-progress-note]'].textContent,/cannot be saved/);
});
test('v3 keeps recordings separate and localizes the resume cue',async()=>{
 const store=new Map();const [one,two]=fixture(2,'en',sources[2],store);one.a.duration=120;await one.a.emit('loadedmetadata');one.a.currentTime=15;await one.a.emit('pause');
 two.a.duration=120;await two.a.emit('loadedmetadata');two.a.currentTime=30;await two.a.emit('pause');
 const [first,second]=fixture(2,'fr',sources[2],store);assert.equal(first.c['[data-status]'].textContent,'Reprendre à 0:15');assert.equal(second.c['[data-status]'].textContent,'Reprendre à 0:30');
});

test('v3 Home shows only the newest available bookmark and never inserts a card during playback',async()=>{
 const key=n=>'/account/events/test/resonance/audio/'+String(n).padStart(36,'0');
 const links=[1,2].map(n=>{const link=new Element();link.dataset.resumeAudio=key(n);link.nodes={'[data-resume-time]':new Element()};return link;});
 const entry=(position,updated)=>({position,duration:120,updated});const now=Date.now();
 const store=new Map([[progressKey,JSON.stringify({[key(1)]:entry(15,now-2000),[key(2)]:entry(45,now-1000),[key(3)]:entry(60,now)})]]);
 const {section}=fixture(1,'en',sources[2],store,links)[0];assert.equal(section.hidden,false);assert.equal(links[0].hidden,true);assert.equal(links[1].hidden,false);assert.equal(links[1].nodes['[data-resume-time]'].textContent,'Resume at 0:45');
 const empty=fixture(1,'en',sources[2],new Map(),links)[0];empty.a.duration=120;await empty.a.emit('loadedmetadata');empty.a.currentTime=20;await empty.a.emit('timeupdate');assert.equal(empty.section.hidden,true);
});
