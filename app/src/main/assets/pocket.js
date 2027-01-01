// Runs in an unprivileged WebView. Only public episode metadata is returned.
(function collect(series) {
 const path=/^\/title\/(\d+)(?:\/episode\/(\d+))?\/?$/;
 if(location.origin!=='https://pocket.shonenmagazine.com'||location.pathname.match(path)?.[1]!==series)return null;
 const found=new Map();
 const add=(href,text)=>{
  try{
   const u=new URL(href,location.href),m=u.pathname.match(path);
   if(u.origin!==location.origin||m?.[1]!==series||!m[2])return;
   let title=String(text||'').trim().replace(/^\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}\s*/,'').replace(/\s+/g,' ').slice(0,200);
   if(!title||/配信予定|公開予定|予告のみ/.test(title))return;
   const url=u.origin+'/title/'+series+'/episode/'+m[2];
   if(!found.has(url)||/第.+話/.test(title)&&!(/第.+話/.test(found.get(url))))found.set(url,title);
  }catch{}
 };
 const heading=document.querySelector('h2')?.textContent;
 add(location.href,heading||document.title.split('|').pop()?.split(' / ')[0]);
 const anchors=[];
 for(const link of document.querySelectorAll('a[href],[data-episode-id],[data-episode-url]')){
  const url=link.href||link.dataset.episodeUrl||(link.dataset.episodeId&&'/title/'+series+'/episode/'+link.dataset.episodeId);
  if(!url)continue;
  const before=found.size;
  add(url,link.innerText||link.textContent||link.getAttribute('aria-label')||link.title||link.querySelector('img[alt]')?.alt);
  if(found.size>before)anchors.push(link);
 }
 const text=document.body?.innerText||'';
 const expected=Number((text.normalize('NFKC').match(/全\s*([\d,]+)\s*話/)?.[1]||'0').replace(/,/g,''));
 const controls=[...document.querySelectorAll('.p-episode__more button.p-episode__more-btn,button.p-episode__more-btn')].filter(el=>
   el.childElementCount<3&&/^(もっと見る|もっと読む|さらに表示|続きを表示|全話表示|すべての話を見る)$/.test(el.textContent.trim())&&el.getClientRects().length);
 let expanded=false;
 for(const control of controls){
  const button=control.closest('button,[role=button],a')||control;
  if(button.disabled||button.closest('form')||button.hasAttribute('href')&&!/^#?$/.test(button.getAttribute('href')))continue;
  if(button.matches?.('button.p-episode__more-btn')){
   if(!button.dataset.shelfClicked){button.dataset.shelfClicked='1';button.click();expanded=true}
   continue;
  }
  let parent=control.parentElement;
  for(let i=0;parent&&i<5&&parent!==document.body;i++,parent=parent.parentElement){
   const list=parent.innerText||'';
   if(list.length>1000000||!(/全\s*[\d,]+\s*話/.test(list)||anchors.filter(a=>parent.contains(a)).length>=2||(list.match(/第\s*\d+\s*話/g)||[]).length>=2))continue;
   if(!button.dataset.shelfClicked){button.dataset.shelfClicked='1';button.click();expanded=true}
   break;
  }
  if(expanded)break;
 }
 return {expected,expanded,links:[...found].map(([url,title])=>({url,title}))};
})
