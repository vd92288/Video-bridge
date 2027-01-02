import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readMovieTimeline,validatePresentation} from '../public/presentation-timing.js';
function box(type,body){const header=Buffer.alloc(8);header.writeUInt32BE(8+body.length);header.write(type,4);return Buffer.concat([header,body]);}
function file(scale,duration){let mv=Buffer.alloc(24);mv.writeUInt32BE(scale,12);mv.writeUInt32BE(duration,16);return Buffer.concat([box('ftyp',Buffer.from('mp42')),box('moov',box('mvhd',mv)),box('mdat',Buffer.from([1]))]);}
const timeline=(n,step,start=0)=>Array.from({length:n},(_,i)=>({time:start+i*step,duration:step}));
test('movie duration reads independent MP4 header and accepts contiguous video starting at zero',()=>{
 const value=readMovieTimeline(file(1000,15000));assert.equal(value.seconds,15);assert.ok(Math.abs(validatePresentation(value,15,timeline(450,1/30))-15)<1e-8);
});
test('aurora edit-list defect refuses raw decoder frames outside declared presentation',()=>{
 assert.throws(()=>validatePresentation(readMovieTimeline(file(2500,26700)),10.76,timeline(268,.04,.04)),/timeline is ambiguous/);
});
test('HH2 edit-list defect refuses positive first timestamp even when normalized length seems close',()=>{
 const step=100/2972;assert.throws(()=>validatePresentation(readMovieTimeline(file(600,2402)),4.037685060565276,timeline(119,step,step)),/timeline is ambiguous/);
});
test('missing, duplicate and discontinuous packets, duration discrepancies and malformed MP4 fail closed',()=>{
 const m=readMovieTimeline(file(1000,1000));const frames=timeline(30,1/30);
 for(const bad of [frames.slice(1),frames.slice(0,-1),[...frames.slice(0,5),frames[4],...frames.slice(5)],[...frames.slice(0,4),...frames.slice(5)]])assert.throws(()=>validatePresentation(m,1,bad),/timeline is ambiguous/);
 assert.throws(()=>validatePresentation(m,1.01,frames),/timeline is ambiguous/);
 assert.throws(()=>readMovieTimeline(new Uint8Array(24)),/timeline is ambiguous/);
});

test('longer publisher presentation is allowed only under its 45-second limit',()=>{
 const bytes=file(30000,982000);
 assert.throws(()=>readMovieTimeline(bytes,30),/30-second rebuild limit/);
 const movie=readMovieTimeline(bytes,45);
 assert.equal(movie.seconds,982/30);
 assert.ok(Math.abs(validatePresentation(movie,982/30,timeline(982,1/30))-982/30)<1e-8);
 assert.throws(()=>readMovieTimeline(file(1000,46000),45),/45-second rebuild limit/);
 assert.throws(()=>readMovieTimeline(bytes,60),/timeline is ambiguous/);
});
