const assert=require('node:assert/strict'),S=require('../app/src/main/assets/core.js');
const raw={works:[{id:'a',title:'테스트',url:'https://example.com/work',read:2,latest:3,episodes:[]}]};
const state=S.normalize(raw),w=state.works[0];
assert.equal(S.unread(w),1);
const feed='<rss><channel><item><title>第4話</title><link>https://example.com/4</link></item><item><title>第3話</title><link>/3</link></item></channel></rss>';
const entries=S.parseFeed(feed,'https://example.com/rss');
assert.equal(entries.length,2);assert.equal(entries[0].number,4);assert.equal(entries[1].url,'https://example.com/3');
assert.equal(S.mergeFeed(w,entries),2);assert.equal(w.latest,4);assert.equal(S.unread(w),2);assert.equal(S.mergeFeed(w,entries),0);
S.mark(w,w.episodes.find(e=>e.number===4));assert.equal(w.read,4);assert.equal(S.unread(w),1);S.mark(w,w.episodes.find(e=>e.number===3));assert.equal(S.unread(w),0);
const atom='<feed><entry><title>bonus &amp; extra</title><link rel="alternate" href="https://example.com/bonus"/></entry></feed>';
const a=S.parseFeed(atom,'https://example.com/rss');assert.equal(a[0].title,'bonus & extra');assert.equal(a[0].url,'https://example.com/bonus');S.mergeFeed(w,a);assert.equal(S.unread(w),1);
assert.equal(S.safeUrl('javascript:alert(1)'),'');assert.throws(()=>S.parseFeed('<html/>' ,'https://example.com/rss'));assert.throws(()=>S.normalize({}));assert.equal(S.esc('<script>'),'&lt;script&gt;');
console.log('PASS: RSS, Atom, duplicate detection, unread counts, progress, unsafe URLs, malformed backup');
const links=S.renderedLinks('https://comic-walker.com/detail/KC_01','https://comic-walker.com/detail/KC_01',[
{url:'https://comic-walker.com/detail/KC_01/episodes/01',title:'第１話'},
{url:'https://comic-walker.com/detail/KC_02/episodes/02',title:'第2話'},
{url:'https://example.com/episode/03',title:'第3話'}]);
assert.equal(links.length,1);assert.equal(links[0].number,1);
assert.equal(S.renderedLinks('https://example.com/work','https://example.com/other',[{url:'https://example.com/episode/1',title:'第1話'}]).length,0);
console.log('PASS: rendered link filtering and split reading record');
const state2=S.normalize({works:[
{id:'same',title:'테스트 만화',url:'https://example.com/work',sources:['https://other.example/series'],read:0,latest:1,episodes:[{title:'第1話',url:'https://example.com/1',number:1,read:false},{title:'1화',url:'https://other.example/1',number:1,read:false},{title:'第2話(1)',url:'https://example.com/2a',number:2,read:false},{title:'第2話(2)',url:'https://example.com/2b',number:2,read:false}],favorite:true},
{id:'other',title:'다른 작품',url:'https://example.org/book'}]});
const w2=state2.works[0];assert.equal(S.unread(w2),3);S.mark(w2,w2.episodes[0]);assert.equal(S.unread(w2),2);assert.equal(w2.episodes[1].read,true);
S.record(state2,w2,'第1話',w2.episodes[0].url);assert.equal(state2.history.length,1);assert.equal(S.normalize(state2).history[0].workId,'same');
assert.equal(S.duplicate(state2.works,{id:'new',title:'테스트 만화',url:'https://other.example/series',sources:[]}).id,'same');
const merged=S.mergeWorks(w2,{...state2.works[1],title:'테스트 만화'});assert.ok(merged.sources.includes('https://example.org/book'));assert.equal(S.sortedWorks(state2.works,'title')[0].id,'same');
assert.equal(S.normalize({works:[],settings:{interval:0}}).settings.interval,30);
console.log('PASS: multi-source logical deduplication, split chapters, history, favorites, merge and settings migration');
const v3=S.restore({version:2,settings:{autoCheck:false},works:[{id:'test',title:'제목',url:'https://example.org/test',episodes:[{number:7,url:'https://example.org/episode/7',title:'7화',read:true}],read:7,manualRead:7,latest:7}]});
const m=v3.works[0]; S.unmark(m,m.episodes[0]);assert.equal(S.unread(m),1);assert.equal(m.read,6);
m.weekday='토';m.serial='hiatus';m.coverUrl='https://example.org/cover.jpg';m.resumeUrl=m.episodes[0].url;m.offset=1400;
const restored=S.restore(JSON.parse(JSON.stringify(v3))).works[0];
assert.equal(restored.offset,1400);assert.equal(restored.weekday,'토');assert.equal(restored.serial,'hiatus');assert.equal(restored.coverUrl,m.coverUrl);assert.equal(S.nextEpisode(restored).number,7);assert.equal(restored.episodes[0].manualUnread,true);
S.mark(restored,restored.episodes[0]);assert.equal(restored.offset,0);assert.equal(S.unread(restored),0);
assert.throws(()=>S.restore({version:2,settings:{},works:[null]}));
assert.throws(()=>S.restore({version:10,settings:{},works:[]}));
assert(S.newer('0.10.0','0.4.0'));assert(!S.newer('0.4.0','0.4.0'));assert(!S.newer('0.3.9','0.4.0'));
console.log('PASS: restore, reading position, undo, serial status and version comparison');
