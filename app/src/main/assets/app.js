const S=Shelf,$=id=>document.getElementById(id),android=typeof Native!=='undefined';
let state=S.fresh(),tab='home',filter='all',query='',editing=null,busy=false,toastTimer,selecting=false,selected=new Set(),scanSeq=0;
const labels={reading:'읽는 중',planned:'읽을 예정',finished:'다 읽음',paused:'보류'};
const storage={async load(){let raw=android?JSON.parse(Native.load()||'null'):JSON.parse(localStorage.getItem('shelf')||'null');return raw?S.normalize(raw):S.fresh()},async save(){const json=JSON.stringify(state);if(android){if(!Native.save(json))throw Error('저장 공간 또는 데이터 용량을 확인해 주세요.')}else localStorage.setItem('shelf',json)},backup(){return android?Native.backupNow(JSON.stringify(state)):false;}};
const workById=id=>state.works.find(w=>w.id===id);
const safeAttr=S.esc;
window.addEventListener('unhandledrejection',event=>toast(event.reason?.message||'변경 사항을 저장하지 못했습니다.'));
function toast(msg){if(android)Native.feedback(String(msg));$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3800)}
const date=t=>t?new Date(t).toLocaleString('ko-KR'):'기록 없음';
const serialLabel=w=>[w.weekday?w.weekday+'요일':'',w.serial==='ended'?'완결':w.serial==='hiatus'?'휴재':''].filter(Boolean).join(' · ');
const cover=w=>w.coverUrl?'<div class="cover">'+S.esc([...w.title][0])+'<img src="'+S.esc(w.coverUrl)+'" loading="lazy" referrerpolicy="no-referrer" alt=""></div>':'<div class="cover" aria-hidden="true">'+S.esc([...w.title][0])+'</div>';
const empty=(text,add=false)=>'<div class="empty">'+text+(add?'<br><button class="primary" data-add>작품 추가</button>':'')+'</div>';
const stat=(text,val,dest)=>'<button class="stat" data-go="'+dest+'"><span>'+text+'</span><b>'+val+'</b></button>';
const progress=w=>'<div class="progress" aria-label="읽기 진행률"><i style="width:'+(w.latest?Math.min(100,Math.round(w.read/w.latest*100)):0)+'%"></i></div>';
const btn=(key,id,text,extra='')=>'<button data-'+key+'="'+safeAttr(id)+'" '+extra+'>'+text+'</button>';
document.addEventListener('error',event=>{if(event.target.tagName==='IMG')event.target.remove()},true);
function item(w,detail=false){
  return '<article class="item">'+(selecting?'<label class="select-work"><input type="checkbox" data-pick="'+safeAttr(w.id)+'" '+(selected.has(w.id)?'checked':'')+' aria-label="작품 선택"></label>':'')+cover(w)+'<div class="info"><strong>'+S.esc(w.title)+'</strong><small>'+S.esc(new URL(w.url).hostname)+(w.sources.length?' 외 '+w.sources.length+'곳':'')+' · '+w.read+' / '+w.latest+'화'+(serialLabel(w)?' · '+S.esc(serialLabel(w)):'')+(w.tag?' · '+S.esc(w.tag):'')+'</small>'+progress(w)+(detail?'<div class="row-actions">'+btn('open',w.id,'이어서 읽기')+btn('detail',w.id,'상세')+btn('next',w.id,'＋1화 읽음')+btn('edit',w.id,'편집')+'</div>'+(w.checkError?'<div class="feed-status">'+S.esc(w.checkError)+'</div>':''):'')+'</div><div class="item-side">'+btn('favorite',w.id,w.favorite?'★':'☆','class="fav" aria-label="즐겨찾기" aria-pressed="'+w.favorite+'"')+(S.unread(w)?'<span class="pill">+'+S.unread(w)+'</span>':'')+'</div></article>';
}
function updateItem(w){return '<article class="item">'+cover(w)+'<div class="info"><strong>'+S.esc(w.title)+'</strong><small>'+S.unread(w)+'개 미열람 · 최신 '+w.latest+'화</small><div class="row-actions">'+btn('open',w.id,'읽기')+btn('all',w.id,'모두 읽음')+btn('detail',w.id,'회차 목록')+'</div></div><span class="pill">NEW</span></article>'}
function listWorks(){return S.sortedWorks(state.works.filter(w=>(filter==='all'||(filter==='unread'?S.unread(w)>0:filter==='favorite'?w.favorite:filter==='today'?w.weekday==='일월화수목금토'[new Date().getDay()]&&w.serial==='ongoing':filter==='hiatus'||filter==='ended'?w.serial===filter:w.status===filter))&&[w.title,w.tag,w.url,...w.sources,w.notes].join(' ').toLowerCase().includes(query.toLowerCase())),state.settings.sort)}
function resultList(){const list=listWorks();return list.length?list.map(w=>item(w,true)).join(''):empty('표시할 작품이 없습니다.',!state.works.length)}
function render(){const works=state.works,unreads=works.filter(w=>S.unread(w)>0).sort((a,b)=>b.updated-a.updated),reading=works.filter(w=>w.status==='reading').sort((a,b)=>b.opened-a.opened),main=$('main');$('nav').innerHTML=[['home','⌂','홈'],['library','▤','보관함'],['updates','◷','업데이트'],['explore','⌕','탐색'],['settings','⚙','설정']].map(([v,i,t])=>'<button data-go="'+v+'" class="'+(tab===v?'active':'')+'"><span class="nav-icon">'+i+'</span>'+t+'</button>').join('');
if(tab==='home')main.innerHTML='<h1>홈</h1><div class="stats">'+stat('보관 작품',works.length,'library')+stat('미열람 회차',works.reduce((a,w)=>a+S.unread(w),0),'updates')+stat('읽는 중',reading.length,'reading')+'</div><h2>이어서 읽기</h2>'+(reading.length?item(reading[0],true):empty('읽고 있는 작품이 없습니다.',!works.length))+'<h2>최근 업데이트</h2><div class="list">'+(unreads.length?unreads.slice(0,5).map(updateItem).join(''):empty('새로운 회차가 없습니다.'))+'</div><div class="section-head"><h2>최근 읽기 기록</h2><button data-go="history">전체 보기</button></div>'+historyList(state.history.slice(0,3));
else if(tab==='library')main.innerHTML='<div class="section-head"><h1>보관함</h1><button data-select>'+ (selecting?'선택 취소':'선택')+'</button></div><div class="sub">'+works.length+'개 작품</div><input class="search" id="search" placeholder="작품명, 태그, 사이트 검색" value="'+safeAttr(query)+'"><div class="filters">'+[['all','전체'],['unread','미열람'],['favorite','즐겨찾기'],['today','오늘 연재'],['hiatus','휴재'],['ended','완결'],...Object.entries(labels)].map(([v,t])=>'<button data-filter="'+v+'" class="'+(filter===v?'active':'')+'">'+t+'</button>').join('')+'</div><label class="inline-setting">정렬<select id="sort">'+[['updated','최신 연재순'],['title','제목순'],['opened','최근 읽은 순'],['unread','미열람 많은 순']].map(([v,t])=>'<option value="'+v+'" '+(state.settings.sort===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+(selecting?'<div class="bulk"><strong>'+selected.size+'개 선택</strong><button data-select-all>전체 선택</button><button data-bulk="reading">읽는 중</button><button data-bulk="finished">다 읽음</button><button data-bulk="paused">보류</button><button data-bulk="favorite">즐겨찾기</button><button data-bulk="delete" class="danger">삭제</button></div>':'')+'<div class="list" id="results">'+resultList()+'</div>';
else if(tab==='updates')main.innerHTML='<h1>업데이트</h1><div class="sub">최근 확인: '+date(state.settings.lastCheck)+'</div><h2>미열람</h2><div class="list">'+(unreads.length?unreads.map(updateItem).join(''):empty('새로운 회차가 없습니다.'))+'</div><h2>연재처 연결 상태</h2><div class="list">'+(works.filter(w=>w.sourceMode!=='manual').map(w=>'<div class="setting"><strong>'+S.esc(w.title)+'</strong><div class="feed-status">'+S.esc(w.checkError||(w.checkedAt?'확인 성공':'확인 대기'))+' · '+date(w.checkedAt)+'</div>'+btn('scan',w.id,'다시 확인')+'</div>').join('')||empty('자동 확인할 작품을 등록하세요.'))+'</div>';
else if(tab==='explore'){const sites=[["카도코미","https://comic-walker.com/"],["소년 점프+","https://shonenjumpplus.com/"],["영점프+","https://ynjn.jp/"],["마가포케","https://pocket.shonenmagazine.com/"],["이웃집 영점프","https://tonarinoyj.jp/"]];main.innerHTML='<h1>탐색</h1><p class="sub">작품 상세 페이지를 찾아 공유하거나 직접 등록하세요.</p><h2>공식 연재처</h2><div class="list">'+sites.map(([name,url])=>'<div class="setting"><h3>'+S.esc(name)+'</h3><p>'+S.esc(new URL(url).hostname)+'</p>'+btn('site',url,'사이트 열기')+'</div>').join('')+'</div><h2>기타 연재처</h2><div class="setting"><button data-add>주소 직접 등록</button></div>'}
else if(tab==='history')main.innerHTML='<div class="section-head"><h1>읽기 기록</h1><button data-clear-history class="danger">기록 삭제</button></div>'+historyList(state.history);
else if(tab==='settings')main.innerHTML='<h1>설정</h1><h2>데이터</h2><div class="setting"><h3>백업 및 기기 이동</h3><p>JSON 파일로 작품과 읽기 기록을 저장하거나 가져옵니다.</p><button data-export>내보내기</button> <button data-import>가져오기</button></div>'+(android?'<div class="setting"><h3>자동 백업</h3><p>기기 내부에 하루 단위 백업 최대 5개를 저장합니다. 앱 삭제 전에는 외부로 내보내세요.</p><button data-auto-backup>자동 백업 '+(state.settings.autoBackup?'켜짐':'꺼짐')+'</button> <button data-backup-now>지금 백업</button> <button data-go="backups">복원</button></div>':'')+'<h2>업데이트</h2><div class="setting"><h3>업데이트 확인</h3><p>백그라운드 확인 시기는 Android 시스템에 따라 달라질 수 있습니다.</p><button data-auto-check>자동 확인 '+(state.settings.autoCheck?'켜짐':'꺼짐')+'</button><label>확인 주기<select id="interval">'+[15,30,60,120,360,720].map(m=>'<option value="'+m+'" '+(m===state.settings.interval?'selected':'')+'>'+(m<60?m+'분':m/60+'시간')+'</option>').join('')+'</select></label></div><div class="setting"><h3>새 회차 알림</h3><button data-notify>알림 '+(state.settings.notifications?'켜짐':'꺼짐')+'</button></div><div class="setting"><h3>읽기 기록</h3><button data-go="history">열람 기록 보기</button></div><div class="setting"><h3>MangaShelf 0.4.2</h3><p id="releaseStatus">기기 내 저장 · 새 APK는 ChatGPT 대화에서 받으세요.</p><button data-release>앱 업데이트 확인</button></div>';
else if(tab==='backups'){let backups=[];try{backups=JSON.parse(Native.backupList())}catch{}main.innerHTML='<button data-go="settings">‹ 설정</button><h1>자동 백업</h1><div class="list">'+(backups.length?backups.map(x=>'<div class="setting"><h3>'+date(x.time)+'</h3>'+btn('restore',x.id,'복원')+'</div>').join(''):empty('백업이 없습니다.'))+'</div>'}
else if(tab.startsWith('detail:')){const w=workById(tab.slice(7));if(!w){tab='library';return render()}main.innerHTML='<button data-go="library">‹ 보관함</button><h1 style="margin-top:18px">'+S.esc(w.title)+'</h1>'+item(w,true)+(w.notes?'<div class="setting"><p>'+S.esc(w.notes)+'</p></div>':'')+'<h2>연재처</h2><div class="list">'+[w.url,...w.sources].map((u,i)=>'<div class="setting"><h3>'+S.esc(new URL(u).hostname)+(i===0?' · 기본':'')+'</h3>'+btn('source',u,'열기','data-work="'+safeAttr(w.id)+'"')+'</div>').join('')+'</div><div class="section-head"><h2>등록된 회차</h2>'+(S.catalog(w.url)?btn('scan',w.id,'회차 확인'):'')+btn('add-episode',w.id,'회차 추가')+'</div>'+(w.episodes.length?S.rows(w).map(({e,i})=>'<div class="chapter"><div class="info"><strong>'+S.esc(e.title)+'</strong><small>'+S.esc(new URL(e.url).hostname)+' · '+(e.read?e.automatic?'자동 읽음 ✓':'읽음':'미열람')+'</small></div>'+btn('episode',i,S.catalog(e.url)?.bookmark&&!e.viewer?'목록':'열기','data-work="'+safeAttr(w.id)+'"')+btn('mark',i,e.read?'읽음 취소':'읽음','data-work="'+safeAttr(w.id)+'"')+'</div>').join(''):empty('등록된 회차가 없습니다.'))}
}
function historyList(list){return '<div class="list">'+(list.length?list.map(h=>'<div class="setting"><strong>'+S.esc(h.title)+'</strong><p>'+S.esc(h.episode)+' · '+date(h.time)+'</p>'+(workById(h.workId)?btn('detail',h.workId,'작품 보기'):'')+'</div>').join(''):empty('읽기 기록이 없습니다.'))+'</div>'}
function go(v){filter=v==='reading'?'reading':'all';tab=v==='reading'?'library':v;query='';selecting=false;selected.clear();render();window.scrollTo(0,0)}
function editor(w){++infoToken;$('lookupStatus').textContent='';$('coverUrl').value=w?.coverUrl||'';$('serial').value=w?.serial||'ongoing';$('weekday').value=w?.weekday||'';editing=w?.id||null;for(const k of ['title','url','feed','tag','read','latest','status','sourceMode','selector','notes'])$(k).value=w?.[k]??(k==='read'||k==='latest'?0:k==='status'?'reading':k==='sourceMode'?'auto':'');$('sources').value=(w?.sources||[]).join('\n');$('favorite').checked=!!w?.favorite;$('workNotify').checked=w?.notifications!==false;$('dialog-title').textContent=w?'작품 편집':'작품 추가';$('delete').hidden=!w;$('modal').showModal()}
async function save(){await storage.save();render()}
function mark(w,e){if(e.read){S.unmark(w,e);return}S.mark(w,e);S.record(state,w,e.title,e.url)}
function markAll(w){w.read=w.latest;w.manualRead=w.latest;w.episodes.forEach(e=>{e.read=true;e.manualUnread=false});w.resumeUrl="";w.offset=0;w.opened=Date.now();S.record(state,w,w.latest+'화까지 모두 읽음')}
async function openEpisode(w,e,url){w.opened=Date.now();await storage.save();const u=url||e?.viewer||e?.url||w.url;if(android)Native.openReader(u,w.id,e?.url||'',w.resumeUrl===(e?.url||u)?w.offset||0:0);else window.open(u,'_blank','noopener');render()}
let infoToken=0,infoTimer,infoInitial;
function lookup(){
 const url=S.safeUrl($('url').value);
 if(!android||!url.startsWith('https:'))return;
 const token=String(++infoToken);
 infoInitial={url,name:$('title').value,cover:$('coverUrl').value};
 $('lookupStatus').textContent='조회 중…';Native.lookup(token,url)
}
$('lookup').onclick=lookup;
$('url').addEventListener('input',()=>{++infoToken;clearTimeout(infoTimer);infoTimer=setTimeout(()=>{if($('modal').open)lookup()},750)});
window.metadataDone=(token,json)=>{
 if(token!==String(infoToken)||!$('modal').open||infoInitial.url!==S.safeUrl($('url').value))return;
 const info=JSON.parse(json);
 if(info.name&&!$('title').value.trim())$('title').value=info.name.slice(0,150);
 if(info.cover&&!$('coverUrl').value.trim())$('coverUrl').value=info.cover;
 $('lookupStatus').textContent=info.name||info.cover?'작품 정보를 확인해 주세요.':'자동 조회 실패 · 직접 입력 가능';
};
window.releaseDone=(_,version)=>{
 const status=$('releaseStatus');if(!status)return;
 status.textContent=version==='error'?'업데이트 정보를 확인할 수 없습니다. 잠시 후 다시 시도하세요.':S.newer(version,'0.4.2')?version+' 버전이 있습니다. 기존 앱을 유지하고 ChatGPT 대화에서 새 APK를 받아 설치하세요.':'현재 최신 버전입니다.';
};
window.positionChanged=async(id,url,y)=>{
 const w=workById(id);if(!w)return;
 const e=S.findEpisode(w,url);
 if(!e||e.read)return;
 w.resumeUrl=e.url;w.offset=Math.max(0,y|0);await storage.save();
};
const scanCallbacks=new Map();
window.scanResult=(token,json)=>{const cb=scanCallbacks.get(token);if(cb){scanCallbacks.delete(token);cb(json)}};
function scanNative(w,pocket=false){return new Promise((resolve,reject)=>{const token=String(++scanSeq);const timer=setTimeout(()=>{scanCallbacks.delete(token);reject(Error('확인 시간 초과'))},120000);scanCallbacks.set(token,json=>{clearTimeout(timer);try{const r=JSON.parse(json);if(r.error&&!r.episodes?.length)throw Error(r.error);resolve(r)}catch(e){reject(e)}});if(pocket)Native.scanPocket(token,w.url);else Native.scanWorkAsync(token,JSON.stringify(w))})}
async function scanSources(work){
 const urls=[work.url,...work.sources];
 const targets=urls.filter((url,i)=>S.catalog(url)&&(i||(!work.feed||work.sourceMode==='html')&&work.sourceMode!=='rss'&&!work.selector));
 if(!targets.length)return scanNative(work);
 const episodes=[],warnings=[];
 for(const url of targets){
  try{
   const r=await scanNative({url},true);
   const links=S.renderedLinks(url,r.current,r.links);
   if(!links.length)throw Error('공개 목록을 불러오지 못했습니다.');
   episodes.push(...links);
   if(!r.expected||links.length<r.expected)warnings.push(new URL(url).hostname+' '+links.length+'화 확인'+(r.expected?' / 전체 '+r.expected+'화':' · 전체 수 미확인'));
  }catch(err){
   warnings.push(new URL(url).hostname+' 목록 확인 실패 · '+err.message);
   try{const r=await scanNative({url,sourceMode:'html'});episodes.push(...r.episodes)}catch{}
  }
 }
 const others=urls.filter(url=>!targets.includes(url));
 if(others.length){
  try{
   const r=await scanNative({...(others[0]===work.url?work:{sourceMode:'auto'}),url:others[0],sources:others.slice(1)});
   episodes.push(...r.episodes);if(r.warning)warnings.push(r.warning);
  }catch(err){warnings.push(err.message)}
 }
 if(!episodes.length)throw Error(warnings.join(' · '));
 return {episodes,warning:warnings.join(' · ')};
}
const pendingChecks=new Set();
async function refresh(ask=false,id=null){if(busy){if(id)pendingChecks.add(id);if(ask)toast('이미 확인 중입니다.');return}busy=true;$('refresh').disabled=true;let added=0,notify=0,failed=0,checked=0;try{const scanList=state.works.filter(w=>(!id||w.id===id)&&(w.sourceMode!=='manual'||id&&S.catalog(w.url))&&(id||(w.serial!=='ended'&&w.status!=='finished'&&w.status!=='paused')));for(const old of scanList){try{const snapshot=JSON.stringify([old.url,old.feed,old.sources,old.selector,old.sourceMode]);let result;if(android)result=await scanSources(old);else{if(!old.feed)throw Error('브라우저 미리보기에서는 RSS만 지원합니다.');const r=await fetch(old.feed);if(!r.ok)throw Error('HTTP '+r.status);result={episodes:S.parseFeed(await r.text(),old.feed)}}const w=workById(old.id);if(!w||snapshot!==JSON.stringify([w.url,w.feed,w.sources,w.selector,w.sourceMode]))continue;const initial=!w.checkedAt;const before=S.unread(w);S.mergeFeed(w,result.episodes);w.checkedAt=Date.now();w.checkError=result.warning||'';const delta=Math.max(0,S.unread(w)-before);added+=delta;if(!initial&&w.notifications)notify+=delta;checked++;await storage.save()}catch(e){const w=workById(old.id);if(w){w.checkError='확인 실패: '+e.message;w.checkedAt=Date.now();failed++}}}state.settings.lastCheck=Date.now();if(!id)state.settings.lastFullCheck=state.settings.lastCheck;await storage.save();render();if(notify&&state.settings.notifications&&android)Native.notifyNew(notify);if(ask)toast(checked||failed?'새 회차 '+added+'개'+(failed?' · 실패 '+failed+'개':''):'확인 대상이 없습니다.')}finally{busy=false;$('refresh').disabled=false;const first=pendingChecks.values().next().value;if(first){pendingChecks.delete(first);refresh(false,first)}}}
$('editor').addEventListener('submit',async e=>{e.preventDefault();const url=S.safeUrl($('url').value),feed=$('feed').value?S.safeUrl($('feed').value):'',lines=$('sources').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),sources=[...new Set(lines.map(S.safeUrl))].filter(u=>u!==url);if(!url||($('feed').value&&!feed)||sources.includes('')||(android&&[url,feed,...sources].filter(Boolean).some(u=>!u.startsWith('https:'))))return toast('올바른 HTTPS 주소를 입력하세요.');if(sources.length>8)return toast('추가 연재처는 최대 8개입니다.');const coverUrl=S.safeUrl($('coverUrl').value);if($('coverUrl').value&&!coverUrl.startsWith('https:'))return toast('표지는 HTTPS 주소를 입력하세요.');const existing=workById(editing);const w={...(existing||{id:S.id(),episodes:[],updated:0,opened:0,checkedAt:0,checkError:''}),title:$('title').value.trim(),url,feed,sources,coverUrl,serial:$('serial').value,weekday:$('weekday').value,sourceMode:$('sourceMode').value,selector:$('selector').value.trim(),notes:$('notes').value.trim(),favorite:$('favorite').checked,notifications:$('workNotify').checked,manualRead:existing&&existing.read===S.num($('read').value)?existing.manualRead:S.num($('read').value),tag:$('tag').value.trim(),read:S.num($('read').value),latest:Math.max(S.num($('read').value),S.num($('latest').value)),status:$('status').value};if(!w.title)return toast('작품명을 입력하세요.');if(existing)storage.backup();w.episodes.forEach(e=>{if(e.number&&existing?.read!==w.read){e.read=e.number<=w.manualRead;e.automatic=false;e.manualUnread=false}});const duplicate=S.duplicate(state.works,w);let saved=w;if(duplicate&&confirm('비슷한 작품 '+duplicate.title+'이(가) 있습니다. 하나로 합칠까요?')){storage.backup();saved=S.mergeWorks(duplicate,w);state.works=state.works.filter(x=>x.id!==w.id&&x.id!==duplicate.id);state.works.push(saved);state.history.forEach(h=>{if(h.workId===w.id)h.workId=saved.id})}else{if(existing)state.works=state.works.map(x=>x.id===editing?w:x);else state.works.push(w)}await storage.save();$('modal').close();if(tab.startsWith('detail:'))tab='detail:'+saved.id;render();toast('저장했습니다.');if(saved.sourceMode!=='manual'||S.catalog(saved.url)&&(!existing||existing.url!==saved.url))refresh(false,saved.id)});
$('delete').onclick=async()=>{if(!confirm('이 작품을 삭제할까요?'))return;storage.backup();state.works=state.works.filter(w=>w.id!==editing);await storage.save();$('modal').close();go('library')};
$('cancel').onclick=()=>$('modal').close();$('add').onclick=()=>editor();$('refresh').onclick=()=>refresh(true);
document.addEventListener('click',async ev=>{const b=ev.target.closest('button');if(!b)return;const d=b.dataset,w=workById(d.work||d.edit||d.open||d.next||d.all||d.favorite||d.scan||d.addEpisode);
if('release'in d){if(!android)return toast('Android 앱에서 확인하세요.');$('releaseStatus').textContent='새 버전을 확인하고 있습니다.';Native.checkRelease()}else if(d.go)go(d.go);else if(d.site){if(android)Native.openExternal(d.site);else window.open(d.site,'_blank','noopener')}else if('add'in d)editor();else if(d.filter){filter=d.filter;render()}else if(d.detail){tab='detail:'+d.detail;selecting=false;render()}else if(d.edit&&w)editor(w);else if(d.open&&w)openEpisode(w,S.nextEpisode(w));else if(d.source&&w)openEpisode(w,null,d.source);else if('episode'in d&&w)openEpisode(w,w.episodes[Number(d.episode)]);else if('mark'in d&&w){mark(w,w.episodes[Number(d.mark)]);await save()}else if(d.all&&w){markAll(w);await save()}else if(d.next&&w&&w.episodes.length){const e=S.nextEpisode(w);if(!e)return toast('모든 회차를 읽었습니다.');mark(w,e);await save()}else if(d.next&&w){w.read=S.num(w.read+1);w.manualRead=w.read;w.latest=Math.max(w.latest,w.read);w.episodes.forEach(e=>{if(e.number&&e.number<=w.read){e.read=true;e.manualUnread=false}});w.opened=Date.now();S.record(state,w,w.read+'화');await save()}else if(d.favorite&&w){w.favorite=!w.favorite;await save()}else if(d.scan&&w)refresh(true,w.id);else if(d.addEpisode&&w){const title=prompt('회차 이름');if(!title)return;const url=S.safeUrl(prompt('회차 URL'));if(!url||!url.startsWith('https:'))return toast('올바른 HTTPS 주소를 입력하세요.');S.mergeFeed(w,[{title,url,number:S.chapterLabel(title),date:Date.now(),read:false}]);await save()}
else if('select'in d){selecting=!selecting;selected.clear();render()}else if('selectAll'in d){for(const x of listWorks())selected.add(x.id);render()}else if(d.bulk){if(!selected.size)return toast('작품을 선택하세요.');storage.backup();if(d.bulk==='delete'){if(!confirm(selected.size+'개 작품을 삭제할까요?'))return;state.works=state.works.filter(x=>!selected.has(x.id))}else for(const x of state.works.filter(x=>selected.has(x.id))){if(d.bulk==='favorite')x.favorite=true;else x.status=d.bulk}selected.clear();selecting=false;await save()}
else if('export'in d){const json=JSON.stringify(state);if(android)Native.exportData(json);else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));a.download='MangaShelf-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}}else if('import'in d){if(android)Native.importData();else $('import').click()}else if('notify'in d){state.settings.notifications=!state.settings.notifications;await save()}else if('autoCheck'in d){state.settings.autoCheck=!state.settings.autoCheck;await save()}else if('autoBackup'in d){state.settings.autoBackup=!state.settings.autoBackup;await save()}else if('backupNow'in d){toast(storage.backup()?'백업을 저장했습니다.':'백업 저장 실패')}else if(d.restore){try{await importJson(Native.readBackup(d.restore))}catch(e){toast('복원 실패')}}else if('clearHistory'in d){if(confirm('읽기 기록을 삭제할까요?')){storage.backup();state.history=[];await save()}}});
document.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;$('results').innerHTML=resultList()}});
document.addEventListener('change',async e=>{const t=e.target;if(t.dataset.pick){if(t.checked)selected.add(t.dataset.pick);else selected.delete(t.dataset.pick);render()}else if(t.id==='sort'){state.settings.sort=t.value;await save()}else if(t.id==='interval'){state.settings.interval=Number(t.value);await save()}});
async function importJson(s){try{if(busy)throw Error('자동 확인 완료 후 다시 시도해 주세요.');const next=S.restore(JSON.parse(s));if(!confirm('백업의 작품 '+next.works.length+'개와 기록 '+next.history.length+'개로 교체할까요?'))return;if(android&&!storage.backup())throw Error('기존 데이터 백업에 실패해 복원을 중단했습니다.');const prev=state;state=next;try{await storage.save()}catch(err){state=prev;throw err}go('home');toast('가져오기 완료')}catch(e){toast(e.message)}}
window.openSharedUrl=url=>{const safe=S.safeUrl(url);if(safe){if($('modal').open)$('modal').close();const existing=state.works.find(w=>S.findEpisode(w,safe)||[w.url,...w.sources].some(u=>S.sameBook(u,safe)));editor(existing);if(!existing){$('url').value=safe;lookup()}}};
window.manualReadUrl=async(id,url,title)=>{const w=workById(id);if(!w)return;const e=S.findEpisode(w,url)||S.connectViewer(w,url,title);if(e){if(!e.read){S.mark(w,e);S.record(state,w,e.title,e.url)}await save();toast('읽음 표시 완료');return}toast('등록된 회차가 아닙니다. 회차를 먼저 추가하세요.')};
window.refreshPocket=(id,url)=>{
 const w=workById(id);
 if(!w||!S.findEpisode(w,url)&&![w.url,...w.sources].some(base=>S.sameBook(base,url)))return toast('등록한 작품에서만 회차를 가져올 수 있습니다.');
 toast('공개 회차를 확인하고 있습니다.');refresh(true,id);
};
window.discoverLinks=async(id,current,json)=>{try{const w=workById(id);if(!w)return;const base=[w.url,...w.sources].find(u=>S.sameBook(u,current));const entries=base?S.renderedLinks(base,current,JSON.parse(json),w.selector):[];if(!entries.length)return toast('등록한 작품 상세 페이지에서 회차를 찾지 못했습니다.');const count=S.mergeFeed(w,entries);await save();toast('회차 '+count+'개 추가')}catch(e){toast('회차 링크 확인 실패')}};
window.importShelf=importJson;window.reloadShelf=async()=>{if(!busy&&!$('modal').open){try{state=await storage.load();render();maybeRefresh()}catch{}}};
window.readerState=(id,url,title)=>{
 const w=workById(id);if(!w)return false;
 const e=S.findEpisode(w,url)||S.connectViewer(w,url,title);
 if(e?.viewer&&typeof storage!=='undefined')storage.save();
 return !!e?.read;
};
window.autoRead=(id,url,title)=>{
 const w=workById(id);if(!w)return false;
 let e=S.findEpisode(w,url)||S.connectViewer(w,url,title);
 const base=[w.url,...w.sources].find(u=>S.sameBook(u,url));
 if(!e&&base&&S.catalog(url)?.chapter&&title){
  S.mergeFeed(w,S.renderedLinks(base,url,[{url,title}]));
  e=S.findEpisode(w,url);
 }
 if(!e)return false;
 if(e.read)return true;
 const copy=JSON.stringify(state);
 S.mark(w,e,true);S.record(state,w,e.title,e.url);
 if(!Native.save(JSON.stringify(state))){state=S.normalize(JSON.parse(copy));toast('읽음 저장 실패');return false}
 render();toast('자동으로 읽음 기록했습니다.');return true;
};
$('import').onchange=async e=>{if(e.target.files[0])await importJson(await e.target.files[0].text());e.target.value=''};
function maybeRefresh(){if(!document.hidden&&state.works.length&&state.settings.autoCheck&&Date.now()-(state.settings.lastFullCheck||0)>=state.settings.interval*60000)refresh(false)}
(async()=>{try{state=await storage.load()}catch(e){toast('데이터를 불러오지 못했습니다. 자동 저장을 중단했습니다.');state.settings.autoCheck=false;render();return}render();if(android)Native.dashboardReady(String(document.querySelector("#main h1")?.textContent||"missing"));setInterval(maybeRefresh,60000);maybeRefresh()})();
