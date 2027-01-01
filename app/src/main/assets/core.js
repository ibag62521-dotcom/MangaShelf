(function(root){
const fresh=()=>({version:3,works:[],history:[],settings:{notifications:true,autoCheck:true,interval:30,autoBackup:true,lastCheck:0,sort:'updated'}});
const safeUrl=v=>{try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return''}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
const num=v=>Math.max(0,Math.min(100000,Math.floor(Number(v)||0)));
const pocket=url=>{
 try {
  const u=new URL(url);
  if(u.origin!=='https://pocket.shonenmagazine.com'||u.username||u.password)return null;
  return u.pathname.match(/^\/title\/(\d+)(?:\/episode\/(\d+))?\/?$/);
 } catch{return null}
};
const sourceKey=url=>{
 const u=safeUrl(url);if(!u)return '';
 const x=new URL(u);x.hash='';x.pathname=x.pathname.replace(/\/$/,'')||'/';
 if(pocket(u))x.search='';
 else {
  for(const k of [...x.searchParams.keys()])if(/^(?:utm_.*|fbclid|gclid|twclid|igshid)$/i.test(k))x.searchParams.delete(k);
  x.searchParams.sort();
 }
 return x.href;
};
const sameBook=(base,current)=>sourceKey(base)===sourceKey(current)||!!(pocket(base)&&pocket(base)[1]===pocket(current)?.[1]);
const findEpisode=(w,url)=>{const key=sourceKey(url);return key&&w.episodes.find(e=>sourceKey(e.url)===key)};
const titleKey=title=>String(title||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const episodeKey=e=>{
 const t=String(e.title||'').replace(/[①-⑳]/g,c=>'('+(c.charCodeAt(0)-9311)+')').normalize('NFKC');
 const n=num(e.number)||chapterLabel(t);
 if(!n||/番外編|特別編|외전|특별편|bonus|おまけ/i.test(t))return 'url:'+sourceKey(e.url);
 const tail=t.split(/(?:第\s*\d+\s*話|\d+\s*(?:화|회|話)|(?:episode|chapter|ep\.?|#)\s*\d+)/i).slice(1).join('');
 const part=tail.match(/(?:[（(【\[「\s]|^)(前編|後編|前篇|後篇|中編|상편|중편|하편|전편|후편|[前後上中下])(?=[)】\]」\s]|$)/)
   ||tail.match(/^\s*[】\]]?\s*(?:[.(\[–-]\s*|part\s*)(\d+|[a-c]\b)/i)
   ||tail.match(/^\s*([a-c]\b)/i);
 const x=part?.[1].toLowerCase();
 const split=({前編:'前',前篇:'前',後編:'後',後篇:'後',中編:'中',전편:'前',후편:'後',상편:'上',하편:'下',중편:'中'})[x]||x;
 return 'n:'+n+(split?':'+split:'');
};
// Retain alternate publishers' links for matching, but show each chapter once.
const rows=w=>{
 const byKey=new Map();
 w.episodes.forEach((e,i)=>{
  const key=episodeKey(e),prior=byKey.get(key);
  if(!prior||e.url===w.resumeUrl)byKey.set(key,{e,i});
 });
 return [...byKey.values()];
};
const consolidate=w=>{
 const urls=new Map(),flags=new Map();
 for(const e of w.episodes){
  const url=sourceKey(e.url);if(!url)continue;
  const prev=urls.get(url);
  if(prev){prev.read=prev.read||e.read;prev.manualUnread=prev.manualUnread||e.manualUnread;
   if(!prev.number&&e.number){prev.title=e.title;prev.number=e.number}
  }else urls.set(url,e);
 }
 w.episodes=[...urls.values()];
 for(const e of w.episodes){
  const k=episodeKey(e);
  flags.set(k,Math.max(flags.get(k)||0,e.manualUnread?2:e.read?1:0));
 }
 for(const e of w.episodes){const flag=flags.get(episodeKey(e));e.read=flag===1;e.manualUnread=flag===2}
 const resume=w.resumeUrl&&urls.get(sourceKey(w.resumeUrl));
 if(resume)w.resumeUrl=resume.url;
 return w;
};
const unread=w=>w.episodes.length?rows(w).filter(({e})=>!e.read).length:Math.max(0,w.latest-w.read);
const record=(state,w,label,url='')=>{state.history=state.history||[];const last=state.history[0];if(last&&last.workId===w.id&&last.episode===label&&Date.now()-last.time<5000)return;state.history.unshift({id:id(),workId:w.id,title:w.title,episode:String(label),url:safeUrl(url),time:Date.now()});state.history=state.history.slice(0,2000)};
const duplicate=(works,w)=>works.find(x=>x.id!==w.id&&([x.url,...(x.sources||[])].some(u=>[w.url,...(w.sources||[])].map(sourceKey).includes(sourceKey(u)))||[x.url,...(x.sources||[])].some(u=>[w.url,...(w.sources||[])].some(v=>sameBook(u,v)))||titleKey(x.title)===titleKey(w.title)));
const mergeWorks=(a,b)=>{const w={...a,sources:[...new Set([...(a.sources||[]),b.url,...(b.sources||[])].filter(u=>sourceKey(u)!==sourceKey(a.url)))].slice(0,8),favorite:a.favorite||b.favorite,read:Math.max(a.read,b.read),latest:Math.max(a.latest,b.latest),manualRead:Math.max(a.manualRead||0,b.manualRead||0),opened:Math.max(a.opened||0,b.opened||0),updated:Math.max(a.updated||0,b.updated||0),tag:[...new Set([a.tag,b.tag].filter(Boolean))].join(', ').slice(0,80),episodes:[...(a.episodes||[])]};const map=new Map(w.episodes.map(e=>[e.url,e]));for(const e of b.episodes||[]){const old=map.get(e.url);if(old)old.read=old.read||e.read;else map.set(e.url,{...e})}w.episodes=[...map.values()];return consolidate(w)};
const sortedWorks=(works,sort)=>[...works].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||(sort==='title'?a.title.localeCompare(b.title,'ko'):sort==='opened'?b.opened-a.opened:sort==='unread'?unread(b)-unread(a):b.updated-a.updated));
const loadRaw=raw=>{if(!raw||!Array.isArray(raw.works))throw Error('올바른 백업 파일이 아닙니다.');return {version:3,settings:{...fresh().settings,...raw.settings,interval:[15,30,60,120,360,720].includes(Number(raw.settings?.interval))?Number(raw.settings.interval):30},history:(Array.isArray(raw.history)?raw.history:[]).filter(h=>h&&h.workId&&h.title).slice(0,2000).map(h=>({id:String(h.id||id()),workId:String(h.workId),title:String(h.title).slice(0,150),episode:String(h.episode||'').slice(0,200),url:safeUrl(h.url),time:Number(h.time)||0})),works:raw.works.filter(w=>w&&safeUrl(w.url)&&String(w.title||'').trim()).map(w=>({id:String(w.id||id()),title:String(w.title).slice(0,150),url:safeUrl(w.url),coverUrl:safeUrl(w.coverUrl).startsWith('https:')?safeUrl(w.coverUrl):'',serial:['hiatus','ended'].includes(w.serial)?w.serial:'ongoing',weekday:[...'월화수목금토일'].includes(w.weekday)?w.weekday:'',resumeUrl:safeUrl(w.resumeUrl),offset:Math.max(0,Math.min(100000000,Number(w.offset)|0)),sources:[...new Set((Array.isArray(w.sources)?w.sources:[]).map(safeUrl).filter(u=>u&&u!==safeUrl(w.url)))].slice(0,8),favorite:!!w.favorite,notifications:w.notifications!==false,checkedAt:Number(w.checkedAt)||0,notes:String(w.notes||'').slice(0,1000),feed:safeUrl(w.feed),sourceMode:['auto','html','rss','manual'].includes(w.sourceMode)?w.sourceMode:'auto',selector:String(w.selector||'').slice(0,180),manualRead:num(w.manualRead??w.read),tag:String(w.tag||'').slice(0,80),status:['reading','planned','finished','paused'].includes(w.status)?w.status:'reading',read:num(w.read),latest:Math.max(num(w.read),num(w.latest)),updated:Number(w.updated)||0,opened:Number(w.opened)||0,checkError:String(w.checkError||''),episodes:(Array.isArray(w.episodes)?w.episodes:[]).filter(e=>e&&safeUrl(e.url)).map(e=>({url:safeUrl(e.url),title:String(e.title||'회차').slice(0,200),date:Number(e.date)||0,number:num(e.number),read:!!e.read,manualUnread:!!e.manualUnread}))}))}};
const normalize=raw=>{const data=loadRaw(raw);data.works.forEach(consolidate);return data};
const decode=s=>String(s||'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,x)=>{if(x[0]==='#'){const n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):parseInt(x.slice(1),10);return n>0&&n<=0x10ffff?String.fromCodePoint(n):m}return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[x.toLowerCase()]||m}).trim();
const getTag=(body,tag)=>{const m=body.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'\\s*>','i'));return m?decode(m[1]):''};
const parseFeed=(xml,base)=>{if(!/<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(xml))throw Error('RSS/Atom 형식이 아닙니다.');const blocks=[...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)];return blocks.map(m=>{const b=m[2];const title=getTag(b,'title')||'새 회차';let link=getTag(b,'link');if(!link){const tags=[...b.matchAll(/<link\s+([^>]+)>/gi)];const a=tags.find(t=>/rel=["']alternate["']/i.test(t[1]))||tags.find(t=>! /rel=/i.test(t[1]));link=a?.[1].match(/href\s*=\s*["']([^"']+)["']/i)?.[1]||''}let url='';try{if(link)url=safeUrl(new URL(decode(link),base).href)}catch{}const number=num((title.match(/(?:第\s*|chapter\s*|ep\.?\s*)(\d+)|(?:^|\s)(\d+)\s*(?:話|화|회)/i)||[]).slice(1).find(Boolean));return {title,url,number,date:Date.parse(getTag(b,'pubDate')||getTag(b,'published')||getTag(b,'updated'))||Date.now(),read:false}}).filter(e=>e.url)};
const mergeFeed=(w,entries,now=Date.now())=>{
 consolidate(w);
 const old=new Map(w.episodes.map(e=>[sourceKey(e.url),e]));
 const known=new Set(w.episodes.map(episodeKey));let added=0;
 for(const e of entries){
  const url=sourceKey(e.url);if(!url)continue;
  const prior=old.get(url);
  if(prior){if(!prior.number&&e.number){prior.title=e.title;prior.number=e.number}continue}
  const key=episodeKey(e);
  old.set(url,{...e,read:!!e.read||(!known.has(key)&&e.number>0&&e.number<=(w.manualRead??w.read))});
  if(!known.has(key)){known.add(key);added++}
  w.latest=Math.max(w.latest||0,e.number||0);
 }
 w.episodes=[...old.values()].sort((a,b)=>b.date-a.date);consolidate(w);
 if(added)w.updated=now;w.checkError='';return added;
};
const unmark=(w,e)=>{const key=episodeKey(e);w.episodes.forEach(x=>{if(episodeKey(x)===key){x.read=false;x.manualUnread=true}});if(e.number&&e.number<=w.manualRead)w.manualRead=e.number-1;if(e.number===w.read)w.read=Math.max(w.manualRead||0,...w.episodes.filter(x=>x.read).map(x=>x.number))};
const mark=(w,e)=>{const key=episodeKey(e);w.episodes.forEach(x=>{if(episodeKey(x)===key){x.read=true;x.manualUnread=false}});if(w.resumeUrl&&episodeKey(findEpisode(w,w.resumeUrl)||{})===key){w.resumeUrl='';w.offset=0}if(e.number)w.read=Math.max(w.read,e.number);w.opened=Date.now()};
const chapterLabel=t=>{const m=String(t).normalize('NFKC').match(/(?:第\s*|chapter\s*|episode\s*|ep\.?\s*|#\s*)(\d+)|(?:^|[^0-9])(\d+)\s*(?:話|화|회)/i);return m?num(m[1]||m[2]):0};
const renderedLinks=(base,current,links,selector='')=>{const b=new URL(base),c=new URL(current);if(!sameBook(base,current))return [];const found=new Map();for(const a of links){const u=safeUrl(a.url),title=String(a.title||'').trim().slice(0,200);if(!u||!title||new URL(u).origin!==b.origin||u===base&&!pocket(base))continue;const url=new URL(u);url.hash='';const p=url.pathname;const n=chapterLabel(title);if(pocket(base)){if(!sameBook(base,u)||!pocket(u)?.[2]||/配信予定|公開予定/.test(title))continue}else if(!n&&!/(番外編|特別編|외전|특별편|bonus|読み切り)/i.test(title))continue;if(b.hostname.endsWith('comic-walker.com')){const work=b.pathname.match(/^(\/detail\/[^/]+)/);if(!work||!p.startsWith(work[1]+'/episodes/'))continue}else if(!/\/(episode[s]?|chapter[s]?|viewer|read|comic|manga|webtoon|detail|board|b|gallery)\//i.test(p)&&!url.search)continue;if(!found.has(sourceKey(u)))found.set(sourceKey(u),{url:url.href,title,number:n,date:Date.now(),read:false})}return [...found.values()]};
const nextEpisode=w=>w.episodes.find(e=>!e.read&&e.url===w.resumeUrl)||w.episodes.filter(e=>!e.read).sort((x,y)=>x.number&&y.number?x.number-y.number:x.date-y.date)[0];
const newer=(remote,local)=>{if(!/^\d+\.\d+\.\d+$/.test(remote))return false;const a=remote.split('.').map(Number),b=local.split('.').map(Number);for(let i=0;i<3;i++)if(a[i]!==b[i])return a[i]>b[i];return false};
const restore=raw=>{
 if(!raw||!Array.isArray(raw.works)||![1,2,3].includes(raw.version)||!raw.settings||typeof raw.settings!=='object')throw Error('지원되는 MangaShelf 백업이 아닙니다.');
 const ids=new Set();
 for(const w of raw.works){
 if(!w?.id||ids.has(w.id)||!String(w.title||'').trim()||!safeUrl(w.url).startsWith('https:')||!Array.isArray(w.episodes)||w.episodes.some(e=>!safeUrl(e?.url).startsWith('https:')))throw Error('백업에 잘못된 작품 또는 회차가 있습니다.');
 ids.add(w.id);
 }
 return normalize(raw);
};
root.Shelf={pocket,sameBook,findEpisode,rows,consolidate,restore,newer,unmark,nextEpisode,sourceKey,titleKey,episodeKey,record,duplicate,mergeWorks,sortedWorks,chapterLabel,renderedLinks,fresh,safeUrl,esc,id,num,unread,normalize,parseFeed,mergeFeed,mark};
if(typeof module!=='undefined')module.exports=root.Shelf;
})(globalThis);
