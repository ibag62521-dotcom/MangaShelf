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
 const heading=document.querySelector('.p-episode__header h2, .p-episode__ttl')?.textContent;
 add(location.href,heading||document.title.split('|').pop()?.split(' / ')[0]);
 
 for(const link of document.querySelectorAll('a[href],[data-episode-id],[data-episode-url]')){
  const url=link.href||link.dataset.episodeUrl||(link.dataset.episodeId&&'/title/'+series+'/episode/'+link.dataset.episodeId);
  if(!url)continue;
  if(link.matches?.('a.c-episode-item')&&link.href===location.href)found.delete(location.origin+location.pathname);
  
  add(url,link.querySelector?.('.c-episode-item__ttl')?.textContent||link.innerText||link.textContent||link.getAttribute('aria-label')||link.title||link.querySelector('img[alt]')?.alt);

 }
 const text=document.body?.innerText||'';
 const expected=Number((text.normalize('NFKC').match(/全\s*([\d,]+)\s*話/)?.[1]||'0').replace(/,/g,''));
 let expanded=false;
 // The page reuses this button. Wait for an increased count before each click.
 const button=document.querySelector('.p-episode__more button.p-episode__more-btn');
 if(button&&button.getClientRects().length&&!button.disabled&&button.textContent.trim()==='もっと見る'&&
    (!expected||found.size<expected)&&button.dataset.shelfCount!==String(found.size)){
  button.dataset.shelfCount=String(found.size);
  button.click();expanded=true;
 }
 return {expected,expanded,links:[...found].map(([url,title])=>({url,title}))};
})
