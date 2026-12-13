import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../public/frequencies/index.html',import.meta.url),'utf8');
test('all channels expose explicit availability and preserve existing listening and editorial destinations',()=>{
 assert.deepEqual([...html.matchAll(/<article class="channel" data-channel="([^"]+)"/g)].map(m=>m[1]),['radar','amplify','resonance','echo']);
 assert.equal([...html.matchAll(/data-en="Audio not available yet"/g)].length,3);
 assert.match(html,/Check released audio in My Account/);
 assert.match(html,/https:\/\/cxoopenmic.com\/ims\/resonance/);
 assert.match(html,/CxO Open Mic Inc\./);assert.doesNotMatch(html,/<audio|localStorage|fetch\(/);
});
test('French entry and language toggle carry the language into the authenticated listener',()=>{
 let click;const button={textContent:'',setAttribute(){},addEventListener(_,fn){click=fn;}};
 const account={href:''},action={href:''},text={dataset:{en:'English',fr:'Français'}};
 const document={documentElement:{lang:'en'},getElementById:()=>button,querySelectorAll:selector=>selector==='[data-frequencies-account]'?[account]:[text],querySelector:()=>action};
 let changed;const context={document,URL,URLSearchParams,location:{href:'https://cisoopenmic.com/frequencies/?lang=fr',search:'?lang=fr'},history:{replaceState(_,__,url){changed=url;}}};
 vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 assert.equal(account.href,'/account/?view=frequencies&lang=fr');assert.equal(document.documentElement.lang,'fr');assert.equal(text.textContent,'Français');assert.equal(action.href,'/account/resonance?view=frequencies&lang=fr');click();assert.equal(document.documentElement.lang,'en');assert.equal(action.href,'/account/resonance?view=frequencies');assert.equal(changed.search,'');assert.equal(account.href,'/account/?view=frequencies');
});
