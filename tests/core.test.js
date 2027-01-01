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
