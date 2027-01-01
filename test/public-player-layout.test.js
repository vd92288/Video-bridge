import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../public/public-player.html',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
test('aspect control is accessible before the iframe, not below sharing controls',()=>{
 const pos=html.indexOf('id="publicAspectBtn"');
 assert.ok(pos>html.indexOf('id="publicPlayerWrap"'));
 assert.ok(pos<html.indexOf('id="publicFrameHost"'));
 assert.equal(html.match(/id="publicAspectBtn"/g).length,1);
 assert.match(html,/id="publicAspectBtn"[^>]*aria-pressed="false" hidden/);
 assert.match(html,/id="publicCloseBtn"/);
});
test('portrait/wide fitting is still a display-only iframe adjustment',()=>{
 assert.match(css,/public-embed-frame\.portrait\{[^}]*aspect-ratio:9\/16/);
 assert.match(css,/public-embed-frame\.landscape\{[^}]*aspect-ratio:16\/9/);
 assert.match(css,/#publicAspectBtn\{[^}]*min-height:44px/);
 assert.match(css,/\[hidden\]\{display:none!important\}/);
});
