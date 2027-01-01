(function catalog(){
 const host=location.hostname,links=[];
 let expected=0,expanded=false;
 const all=(root,q)=>[...root.querySelectorAll(q)];
 const label=e=>e?.innerText?.trim()||e?.textContent?.trim()||'';
 const add=(url,title,date=0)=>{
  if(!title||/配信予定|公開予定/.test(title))return;
  const u=new URL(url,location.href);
  if(u.origin===location.origin)links.push({url:u.href,title:title.slice(0,200),listed:true,date});
 };
 if(host==='comic-walker.com'){
  const base=location.pathname.match(/^\/detail\/([\w-]+)/)?.[1];
  const section=document.querySelector('[class*="EpisodesTabContents_root"]');
  if(section){
   section.scrollIntoView({block:'end'});
   for(const a of all(section,'a[href]')){
    if(!a.pathname.startsWith('/detail/'+base+'/episodes/'))continue;
    const title=label(a.querySelector('[class*="EpisodeThumbnail_title__"]'))||label(a).split('\n').find(t=>/話|編/.test(t));
    add(a.href,title,Date.parse(label(a.querySelector('[class*="updateDate"]')))||0);
   }
   const more=all(section,'button').find(b=>/^(もっと見る|さらに表示|すべて表示|全話表示)$/.test(label(b))&&!b.disabled);
   if(more){more.click();expanded=true}
  }
 }else if(host==='ynjn.jp'){
  const base=location.pathname.match(/^\/allEpisodeList\/(\d+)/)?.[1];
  if(!base)return {links,expected,expanded};
  expected=Number(label(document.querySelector('.episodelist__count')).match(/(\d+)話/)?.[1])||0;
  const rows=all(document,'.episodelist__body .title__listItem');
  const seen=new Map();
  for(const row of rows){
   const title=label(row.querySelector('.title__listItemText'));
   if(!title)continue;
   const order=(seen.get(title)||0)+1;seen.set(title,order);
   const link=row.querySelector('a[href*="/viewer/"]');
   // App-only rows expose no URL. Use a local bookmark on the real list instead.
   add(link?.href||location.origin+'/allEpisodeList/'+base+'#shelf-'+order+'-'+encodeURIComponent(title),title);
  }
  if(expected>rows.length)rows.at(-1)?.scrollIntoView({block:'end'});
 }else if(host==='shonenjumpplus.com'||host==='tonarinoyj.jp'){
  const current=label(document.querySelector('.episode-header-title'));
  if(current&&/^\/episode\/\d+\/?$/.test(location.pathname))add(location.origin+location.pathname,current,Date.parse(label(document.querySelector('.episode-header-date')))||0);
  const list=document.querySelector('.js-readable-products-pagination');
  if(list){
   list.scrollIntoView({block:'center'});
   const tabs=all(list,'.js-tab-item').filter(b=>/^\d+\s*[-–]\s*\d+$/.test(label(b)));
   expected=Math.max(0,...tabs.map(t=>parseInt(label(t),10)));
   for(const a of all(list,'a[href*="/episode/"]')){
    if(!/^\/episode\/\d+\/?$/.test(a.pathname))continue;
    if(a.pathname===location.pathname&&current)continue;
    const lines=label(a).split(/\n+/).map(x=>x.trim()).filter(Boolean);
    const date=lines.find(t=>/^\d{4}[/.-]\d{1,2}[/.-]\d{1,2}/.test(t));
    const title=lines.find(t=>t!==date&&!/^(無料|NEW|初回無料|レンタル|\d+pt)/i.test(t));
    add(a.href,title,Date.parse(date)||0);
   }
   const more=all(list,'button').find(b=>label(b)==='もっと見る'&&b.getClientRects().length);
   const active=tabs.findIndex(t=>t.getAttribute('aria-selected')==='true'||t.getAttribute('data-selected')!=null);
   if(more){if(!more.disabled)more.click();expanded=true}
   else if(links.length&&tabs.length>1){
    const state=window.__shelfTabs||(window.__shelfTabs={seen:[],last:'',count:0});
    const signature=links.at(-1).url+':'+links.length;
    if(signature!==state.last){state.last=signature;state.count=0}
    else if(++state.count>=1){
     if(active>=0&&!state.seen.includes(active))state.seen.push(active);
     const i=tabs.findIndex((_,i)=>!state.seen.includes(i));
     if(i>=0){state.seen.push(i);tabs[i].click();state.count=0;expanded=true}
    }
   }
  }
 }
 return {links,expected,expanded};
})
