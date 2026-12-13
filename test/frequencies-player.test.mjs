import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sources=['player-v1.js','player-v2.js'].map(name=>readFileSync(new URL('../public/frequencies/'+name,import.meta.url),'utf8'));
class Element {
 constructor(){this.events={};this.attrs={};this.dataset={};this.children=[];this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),add:c=>this.classes.add(c),remove:c=>this.classes.delete(c)};}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
 async emit(name){for(const fn of this.events[name]||[])await fn();}
 setAttribute(k,v){this.attrs[k]=v;}
 append(child){this.children.push(child);}
 querySelector(selector){return this.nodes?.[selector];}
 set innerHTML(_){this.nodes=Object.fromEntries(['.play-toggle','input','[data-back]','[data-forward]','select','[data-status]','[data-elapsed]','[data-duration]'].map(k=>[k,new Element()]));}
}
function fixture(count=1,lang='en',script=sources[0]){
 const roots=Array.from({length:count},()=>{const root=new Element(),audio=new Element();Object.assign(audio,{paused:true,ended:false,currentTime:0,duration:NaN,controls:true,hidden:false,error:null,playbackRate:1});audio.play=async()=>{if(audio.reject)throw new Error('Unavailable');audio.paused=false;await audio.emit('play');await audio.emit('playing');};audio.pause=()=>{audio.paused=true;void audio.emit('pause');};audio.load=()=>{audio.error=null;};root.nodes={audio};return root;});
 const document={documentElement:{lang},querySelectorAll:()=>roots,createElement:()=>new Element()};vm.runInNewContext(script,{document});return roots.map(root=>({root,a:root.nodes.audio,c:root.children[0].nodes}));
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
