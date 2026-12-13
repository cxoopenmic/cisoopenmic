import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../public'+path,import.meta.url));
test('Frequencies home-screen manifest launches the existing authenticated flow with valid icons',()=>{
 const manifest=JSON.parse(read('/frequencies/manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/account/?view=frequencies');assert.equal(manifest.scope,'/');assert.equal(manifest.id,'/frequencies/');
 for(const icon of manifest.icons){const bytes=read(icon.src);assert.equal(bytes.subarray(1,4).toString(),'PNG');const size=Number(icon.sizes.split('x')[0]);assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);assert.match(icon.purpose,/maskable/);}
 assert.equal(read('/frequencies/icon-180.png').readUInt32BE(16),180);
 const html=read('/frequencies/index.html').toString();assert.match(html,/rel="manifest"/);assert.match(html,/apple-touch-icon/);assert.doesNotMatch(html,/serviceWorker|caches\.open/);
});
test('listening-home channel artwork preserves the existing channel assets',()=>{
 const html=read('/frequencies/index.html').toString();
 for(const name of ['radar','amplify','resonance','echo']){
  const match=html.match(new RegExp('data-channel="'+name+'"><img src="data:image/svg\\+xml;base64,([^"]+)"'));
  assert.ok(match);assert.deepEqual(read('/frequencies/channel-'+name+'.svg'),Buffer.from(match[1],'base64'));
 }
});
