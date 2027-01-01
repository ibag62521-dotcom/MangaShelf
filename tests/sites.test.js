const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const S=require('../app/src/main/assets/core.js');
const work=url=>S.normalize({works:[{id:'w',url,title:'test',episodes:[]}]}).works[0];
const entry=(url,title,listed=true)=>({url,title,listed});
function test(base,current,links){
 const w=work(base),rows=S.renderedLinks(base,current,links);
 assert(rows.length>=2);
 assert.equal(rows.length,links.length);
 S.mergeFeed(w,rows);
 const before=S.rows(w).length;
 const changed=rows.map(e=>{const u=new URL(e.url);u.searchParams.set('from','reader');return {...e,url:u.href}});
 assert.equal(S.mergeFeed(w,changed),0);
 assert.equal(S.rows(w).length,before);
 const e=S.nextEpisode(w);
 assert(e);w.resumeUrl=e.url;w.offset=25;
 const lib={...S.fresh(),works:[w]};
 const copy=S.restore(JSON.parse(JSON.stringify(lib))).works[0];
 assert.equal(S.nextEpisode(copy).url,e.url);
 const one=S.findEpisode(copy,e.url);S.mark(copy,one);
 assert.equal(S.unread(copy),before-1);
 assert.notEqual(S.nextEpisode(copy)?.url,e.url);
 S.unmark(copy,one);S.mergeFeed(copy,rows);
 assert.equal(S.unread(copy),before);
 assert(S.findEpisode(copy,e.url).manualUnread);
 console.log('PASS',new URL(base).host,'imported',rows.length,'displayed',before,'repeated 0, resume, restore, mark and undo');
 return w;
}
if(process.argv[2]==='live'){
 const {base,current,links}=JSON.parse(fs.readFileSync(0,'utf8'));
 const w=test(base,current,links);
 const keys=new Map();
 for(const e of w.episodes){const k=S.episodeKey(e);if(keys.has(k))console.log('GROUP',k,keys.get(k).slice(0,30),e.title.slice(0,30));keys.set(k,e.title)}
 process.exit(0);
}
for(const host of ['shonenjumpplus.com','tonarinoyj.jp']){
 const ep=id=>'https://'+host+'/episode/'+id;
 assert(!S.sameBook(ep(3),ep(5)));
 assert(!S.sameBook(ep(3),ep(3).replace(host,host+'.invalid')));
 const links=[entry(ep(3),'[第1話] title'),entry(ep(4),'特別イラスト'),entry(ep(5),'[第2話] title')];
 const w=test(ep(3),ep(3)+'?from=site',links);
 assert.equal(S.renderedLinks(ep(3),ep(3),[entry(ep(9),'第9話',false),entry('https://example.org/episode/9','第9話')]).length,0);
 assert.equal(S.findEpisode(w,ep(5)+'/?from=list#next').number,2);
}
const cw='https://comic-walker.com/detail/KC_01_S',ep=id=>cw+'/episodes/'+id;
const titles=['第1話','第2話-1','第2話-2','第2.5話','第3話'];
const w=test(cw,ep(1),titles.map((t,i)=>entry(ep(i+1),t)));
assert.equal(S.rows(w).length,5);
assert.equal(S.renderedLinks(cw,cw,[entry(ep(1).replace('01_S','02_S'),'第1話'),entry(ep(6),'第6話 公開予定')]).length,0);
const y='https://ynjn.jp/',all=y+'allEpisodeList/154',viewer=y+'viewer/154/16335';
const book=test(y+'title/154',all,['第1話 はじめまして','第2話 次回'].map(t=>entry(all+'#shelf-1-'+encodeURIComponent(t),t)));
assert(!S.connectViewer(book,viewer.replace('/154/','/1/'),'第1話 はじめまして'));
assert(S.connectViewer(book,viewer,'本の名前 第1話 はじめまして　｜ヤンジャン'));
const saved=S.restore(JSON.parse(JSON.stringify({...S.fresh(),works:[book]}))).works[0];
assert.equal(S.findEpisode(saved,viewer+'?from=x').number,1);
assert(!S.findEpisode(saved,all));
for(const host of ['shonenjumpplus.com','tonarinoyj.jp','ynjn.jp','comic-walker.com']){
 const document={title:'test',querySelector:()=>null,querySelectorAll:()=>[],scrollingElement:{scrollHeight:3000}};
 assert(!vm.runInNewContext(fs.readFileSync('app/src/main/assets/progress.js','utf8')+'()',{document,location:{hostname:host,pathname:'/viewer/154/3'},scrollY:2000,innerHeight:1000}).done);
}
assert.equal(S.parseFeed('<feed><entry><title>【第１２話】test</title><link href="/episode/1"/></entry></feed>',cw)[0].number,12);
console.log('PASS book scope, bookmarks, cross-title, false page-bottom completion and Atom NFKC');

async function lifecycle(){
 const ui=fs.readFileSync('app/src/main/assets/app.js','utf8');
 const cases=[
  ['https://shonenjumpplus.com/episode/11','https://shonenjumpplus.com/episode/'],
  ['https://tonarinoyj.jp/episode/11','https://tonarinoyj.jp/episode/'],
  [cw,cw+'/episodes/'],[y+'title/154',y+'viewer/154/'],
  ['https://pocket.shonenmagazine.com/title/001','https://pocket.shonenmagazine.com/title/001/episode/']
 ];
 for(const [url,prefix] of cases){
  const w=work(url);w.sourceMode='manual';
  const state=S.fresh();state.works=[w];
  const links=[entry(prefix+11,'第1話'),entry(prefix+12,'第2話')];
  let alerts=0,saves=0,scans=0,opening;
  const ctx={S,URL,JSON,Date,Map,Set,scanSeq:0,state,window:{},android:true,busy:false,workById:()=>w,
    toast(){},render(){},$:()=>({}),setTimeout,clearTimeout,
    storage:{async save(){saves++}},Native:{notifyNew:n=>alerts+=n,openReader(...args){opening=args},save:()=>true,
     scanPocket(token,base){scans++;ctx.window.scanResult(token,JSON.stringify({current:base,links,expected:links.length}))}
    }};
  const code=(a,b)=>ui.slice(ui.indexOf(a),ui.indexOf(b,ui.indexOf(a)));
  vm.runInNewContext(code('window.positionChanged=',"$('editor').addEventListener")+
   code('window.readerState=',"$('import').onchange")+ui.split('\n').find(l=>l.startsWith('async function openEpisode')),ctx);
  await ctx.refresh(false,w.id);
  assert.equal(scans,1);assert.equal(S.unread(w),2);assert.equal(alerts,0);
  await ctx.window.positionChanged(w.id,prefix+11,560);
  await ctx.openEpisode(w,S.nextEpisode(w));assert.equal(opening[3],560);
  assert(ctx.window.autoRead(w.id,prefix+11+'?from=list','第1話'));
  assert(ctx.window.readerState(w.id,prefix+11));assert(w.episodes.some(e=>e.automatic));
  assert.equal(state.history.length,1);assert.equal(S.unread(w),1);
  await ctx.refresh();assert.equal(scans,1);
  w.sourceMode='auto';
  links.push(entry(prefix+13,'第3話'));
  await ctx.refresh();assert.equal(alerts,1);
  await ctx.refresh();assert.equal(alerts,1);assert.equal(S.unread(w),2);
  assert.equal(S.nextEpisode(w).number,2);assert(saves);
  w.notifications=false;links.push(entry(prefix+14,'第4話'));await ctx.refresh();assert.equal(alerts,1);
  w.status='paused';await ctx.refresh();assert.equal(scans,4);
 }
 console.log('PASS 5 sites: manual add, resume, auto-read badge, history, paused/manual skips and notification counts');
}
lifecycle().catch(e=>{console.error(e);process.exitCode=1});
