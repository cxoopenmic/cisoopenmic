import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import vm from 'node:vm';
const root = new URL('../public/', import.meta.url);
const source = readFileSync(new URL('assets/mobile-nav.js', root), 'utf8');
function setup(lang = 'en') {
  class Element {
    constructor() { this.children=[]; this.attrs={}; this.events={}; this.className=''; this.textContent=''; this.title=''; }
    setAttribute(k,v) { this.attrs[k]=v; }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener(k,fn) { this.events[k]=fn; }
    append(e) { this.children.push(e); }
    replaceChildren() { this.children=[]; }
    focus() { this.focused=true; }
    set href(v) { this.url=new URL(v,'https://cisoopenmic.com/account/').href; }
    get href() { return this.url; }
  }
  const nav=new Element(),header=new Element(),media=new Element(),document=new Element();
  const classes=new Set();
  header.classList={contains:k=>classes.has(k),add:k=>classes.add(k)};
  header.querySelector=()=>nav;
  header.contains=e=>e===header||e===nav||header.children.includes(e)||nav.children.includes(e);
  for(const [href,label] of [['/','Home'],['/events/','Events'],['/faq/','FAQ'],['/account/','My Account']]) {
    const a=new Element();a.href=href;a.textContent=label;nav.append(a);
  }
  nav.querySelectorAll=()=>nav.children.filter(e=>e.href);
  document.querySelector=()=>header;
  document.createElement=()=>new Element();
  document.documentElement={lang};document.readyState='complete';
  const context={document,URL,location:{pathname:'/account/'},matchMedia:()=>media};
  vm.runInNewContext(source,context);
  return {context,document,header,media,button:nav.children.at(-1),panel:header.children[0]};
}
test('mobile menu retains accessible labels and account-only contextual links',()=>{
  const {button,panel}=setup();
  assert.equal(panel.hidden,true);
  button.events.click();
  assert.equal(button.attrs['aria-expanded'],'true');
  assert.deepEqual(panel.children.map(a=>a.textContent),['Home','Blog','Sponsors','Partners','FAQ','My Account','Events']);
  assert.equal(panel.children.find(a=>a.textContent==='My Account').attrs['aria-current'],'page');
  button.events.click();
  assert.equal(panel.hidden,true);
});
test('Escape restores focus; outside click and breakpoint change dismiss the menu',()=>{
  const {button,panel,document,media}=setup();
  button.events.click();
  document.events.keydown({key:'Escape',preventDefault(){}});
  assert.equal(panel.hidden,true);assert.equal(button.focused,true);
  button.events.click();document.events.click({target:{}});
  assert.equal(panel.hidden,true);
  button.events.click();media.events.change();
  assert.equal(panel.hidden,true);
});
test('French labels and duplicate initialization',()=>{
  const {button,panel,context,header}=setup('fr-CA');
  assert.equal(button.attrs['aria-label'],'Ouvrir le menu');
  button.events.click();
  assert.ok(panel.children.some(a=>a.textContent==='Mon compte'));
  vm.runInNewContext(source,context);
  assert.equal(header.children.length,1);
});
test('every static site header loads an entry point that installs the shared menu',()=>{
  const entryPoints=new Set();
  for(const name of ['language','city-20260716','account-nav']) {
    const path='/assets/'+name+'.js';
    const script=readFileSync(new URL('.'+path,root),'utf8');
    // Execute the shared bootstrap before the entry point's page-specific behavior.
    const bootstrap=script.match(/\(\(\) => \{[\s\S]*?\n\}\)\(\);/);
    assert.ok(bootstrap,'Missing mobile-menu bootstrap: '+path);
    const appended=[];
    const document={currentScript:{src:'https://cisoopenmic.com'+path+'?v=current-build'},
      createElement:tag=>({tag}),head:{append:element=>appended.push(element)}};
    const context={window:{},document,URL};
    vm.runInNewContext(bootstrap[0],context);
    vm.runInNewContext(bootstrap[0],context);
    assert.equal(appended.length,2,'Menu bootstrap must run only once: '+path);
    const stylesheet=appended.find(e=>e.tag==='link');
    const loader=appended.find(e=>e.tag==='script');
    assert.equal(stylesheet.rel,'stylesheet');
    for(const [url,expected] of [[stylesheet.href,'/assets/mobile-nav.css'],[loader.src,'/assets/mobile-nav.js']]) {
      const asset=new URL(url);
      assert.equal(asset.origin,'https://cisoopenmic.com');
      assert.equal(asset.pathname,expected);
      assert.ok(readFileSync(new URL('.'+asset.pathname,root)).length);
    }
    entryPoints.add(path);
  }
  function visit(dir) {
    for(const entry of readdirSync(dir,{withFileTypes:true})) {
      const file=new URL(entry.name+(entry.isDirectory()?'/':''),dir);
      if(entry.isDirectory())visit(file);
      else if(entry.name.endsWith('.html')){
        const html=readFileSync(file,'utf8');
        if(html.includes('class="site-head"')) {
          const scripts=[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)];
          assert.ok(scripts.some(([,src])=>{
            const url=new URL(src,'https://cisoopenmic.com');
            return url.origin==='https://cisoopenmic.com' && entryPoints.has(url.pathname);
          }),'No working shared menu entry point: '+file.pathname);
        }
      }
    }
  }
  visit(root);
});
