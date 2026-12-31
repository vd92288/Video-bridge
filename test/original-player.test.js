import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countPresentedAdvance} from '../public/original-player.js';
test('advancing native frames during paced playback count; first frame cannot establish motion',()=>{
 const a={wall:1000,time:1,frames:30},b={wall:1040,time:1.04,frames:31};
 assert.equal(countPresentedAdvance(null,a),0);assert.equal(countPresentedAdvance(a,b),1);
 for(const x of [{...b,time:1},{...b,time:0},{...b,time:8},{...b,frames:30},{...b,wall:1000},{...b,frames:Infinity},{...b,time:NaN}])assert.equal(countPresentedAdvance(a,x),0);
});
