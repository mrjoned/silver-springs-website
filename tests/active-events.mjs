import assert from 'node:assert/strict';
import {activeEvents,eventInstant,splurgeArenaAt} from '../src/lib/active-events.js';
const event={id:'halloween',title:'Spooky Springs',category:'community',allDay:true,start:'2026-10-20',end:'2026-11-02'};
const now=Date.parse('2026-10-25T12:00:00Z');
assert.equal(activeEvents([event],now).length,1);
assert.equal(activeEvents([event],Date.parse('2026-10-20T04:59:59Z')).length,0);
assert.equal(activeEvents([event],Date.parse('2026-10-20T05:00:00Z')).length,1);
assert.equal(activeEvents([event],Date.parse('2026-11-02T06:00:00Z')).length,0);
assert.equal(eventInstant('2026-11-02',true),Date.parse('2026-11-02T06:00:00Z'));
assert.equal(eventInstant('2027-03-15',true),Date.parse('2027-03-15T05:00:00Z'));
assert.equal(activeEvents([{...event,category:'reset'},{...event,category:'rush'},{...event,title:'Resource Reset'}],now).length,0);
assert.equal(activeEvents([{...event,start:'2026-10-26'}],now).length,0);
assert.equal(activeEvents([{...event,end:'2026-10-24'}],now).length,0);
assert.equal(activeEvents([{...event,allDay:false,start:'2026-10-25T06:00:00-05:00',end:'2026-10-25T08:00:00-05:00'}],now).length,1);
assert.equal(activeEvents([event,{...event,id:'second',title:'Build Contest'}],now).length,2);
console.log('Active events: active-only filtering, exclusions, multiple events, timed/all-day boundaries and DST passed.');

const splurgeStart = Date.parse('2026-12-12T19:00:00-06:00');
const splurgeEnd = Date.parse('2026-12-19T19:00:00-06:00');
const at = value => splurgeArenaAt(Date.parse(value), splurgeStart, splurgeEnd);
const expectArena = (instant, stage, target) => assert.deepEqual(at(instant), {stage, target:Date.parse(target)});
assert.equal(at('2026-12-12T18:59:59-06:00'),null);
expectArena('2026-12-12T19:00:00-06:00','next','2026-12-12T21:00:00-06:00');
expectArena('2026-12-12T20:59:59-06:00','next','2026-12-12T21:00:00-06:00');
expectArena('2026-12-12T21:00:00-06:00','warning','2026-12-12T21:05:00-06:00');
expectArena('2026-12-12T21:04:59-06:00','warning','2026-12-12T21:05:00-06:00');
expectArena('2026-12-12T21:05:00-06:00','open','2026-12-12T21:15:00-06:00');
expectArena('2026-12-12T21:14:59-06:00','open','2026-12-12T21:15:00-06:00');
expectArena('2026-12-12T21:15:00-06:00','next','2026-12-13T01:00:00-06:00');
for (const hour of ['01','05','09','13','17','21']) {
  expectArena('2026-12-13T'+hour+':00:00-06:00','warning','2026-12-13T'+hour+':05:00-06:00');
}
expectArena('2026-12-19T17:05:00-06:00','open','2026-12-19T17:15:00-06:00');
assert.equal(at('2026-12-19T17:15:00-06:00'),null);
assert.equal(at('2026-12-19T19:00:00-06:00'),null);
assert.equal(at('2026-12-20T01:00:00-06:00'),null);
assert.equal(splurgeArenaAt(Date.parse('2026-12-13T09:10:00-06:00'),NaN,splurgeEnd),null);
console.log('Splurge arena rotation: six daily slots, pre-event, warning, open, transition, last cycle, and event end passed.');
