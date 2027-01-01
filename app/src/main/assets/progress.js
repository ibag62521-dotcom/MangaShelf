(function progress(){
 const title=(document.querySelector('h2')?.innerText||document.title||'').trim().slice(0,200);
 const result={url:location.href,title,done:false};
 const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
 const pocket=location.hostname==='pocket.shonenmagazine.com';
 const root=document.querySelector('.c-viewer')||document.querySelector('[data-reader], [class*="viewer" i], [id*="viewer" i], [class*="reader" i], [id*="reader" i]');
 const area=root||document;
 const locked=pocket&&/ログインして読む|ポイントで読む|購入して読む|この話を購入/.test((root||document.querySelector('.p-episode__header')||document.body)?.innerText||'');
 if(locked)return result;
 const host=location.hostname;
 const inFrame=e=>{
  if(!e||!visible(e)||e.closest('[aria-hidden="true"]'))return false;
  const r=e.getBoundingClientRect(),style=getComputedStyle(e);
  return style.visibility!=='hidden'&&Number(style.opacity)>0&&
   Math.min(r.right,innerWidth)-Math.max(0,r.left)>=Math.min(innerWidth,r.width)*.65&&
   Math.min(r.bottom,innerHeight)-Math.max(0,r.top)>=Math.min(innerHeight,r.height)*.55;
 };
 if(host==='shonenjumpplus.com'||host==='tonarinoyj.jp'){
  const viewer=document.querySelector('.js-viewer');
  const pages=[...(viewer?.querySelectorAll('.js-page-area')||[])];
  const end=viewer?.querySelector('.js-back-matter-area');
  const comics=pages.filter(p=>p.querySelector('.js-page-image')&&!p.querySelector('.js-page-ad,.js-link-page'));
  const last=comics.at(-1);
  result.title=document.querySelector('.episode-header-title')?.innerText?.trim()||title;
  // GigaViewer recycles canvas elements. Only the fixed colophon proves completion
  // unless the final page-area immediately precedes the end matter.
  result.done=!!end&&pages.length>1&&(inFrame(end)||!!last&&pages.indexOf(last)===pages.indexOf(end)-1&&inFrame(last)&&!inFrame(pages[0]));
  return result;
 }
 if(host==='comic-walker.com'){
  const slides=[...document.querySelectorAll('[class*="ViewerSection_viewer"] .splide__slide:not(.splide__slide--clone)')];
  const last=slides.at(-1);
  result.title=document.title;
  result.done=slides.length>1&&inFrame(last)&&!inFrame(slides[0])&&
    (last.classList.contains('is-active')||last.classList.contains('is-visible'));
  return result;
 }
 if(host==='ynjn.jp'){
  if(!/^\/(?:viewer|title)\//.test(location.pathname))return result;
  const bar=document.querySelector('.viewer-comic-slider');
  const strip=bar?.closest('.swiper')||bar?.parentElement?.closest('div')?.parentElement?.querySelector('.swiper')||
    (bar&&document.querySelector('.swiper:has(.swiper-slide-active)'));
  const slides=[...(strip?.querySelectorAll('.swiper-slide:not(.swiper-slide-duplicate)')||[])];
  result.title=document.title;
  // This RTL reader starts at the highest index. Its first DOM slide may
  // advertise the next episode or require sign-in, and is never a comic page.
  const blocked=el=>/アカウント登録|ログインして|購入して|購入が必要|ポイントで読む|この話を読むには/.test(el.innerText||'');
  if(slides.length<2||!inFrame(strip))return result;
  const last=blocked(slides[0])?1:0;
  const page=slides[last];
  if(slides.length<=last+1||blocked(page)||slides.some(s=>inFrame(s)&&blocked(s)))return result;
  result.done=page.classList.contains('swiper-slide-active')&&inFrame(page)&&!inFrame(slides.at(-1));
  return result;
 }
 // Pocket renders the exit screen and recommendations before the user gets there.
 // Test placement within the clipped viewer rather than presence in the DOM.
 if(pocket&&root){
  const frames=root.querySelectorAll('.c-viewer__pages-wrap .c-viewer__comic');
  const exit=root.querySelector('.c-viewer__last');
  const wrap=root.querySelector('.c-viewer__pages-wrap');
  const inView=el=>{
   if(!wrap||!el||!visible(el)||el.closest('[aria-hidden="true"]'))return false;
   const r=el.getBoundingClientRect(),b=wrap.getBoundingClientRect();
   const w=Math.min(innerWidth,b.right,r.right)-Math.max(0,b.left,r.left);
   const h=Math.min(innerHeight,b.bottom,r.bottom)-Math.max(0,b.top,r.top);
   return w>=.65*Math.min(r.width,innerWidth)&&h>=.6*Math.min(r.height,innerHeight)&&
    getComputedStyle(el).visibility!=='hidden'&&Number(getComputedStyle(el).opacity)>0;
  };
  if(frames.length>1&&exit){
   const atEnd=inView(exit)||inView(frames[frames.length-1])&&!inView(frames[0]);
   return {...result,done:atEnd};
  }
 }
 // Page-based readers: an explicit last page outranks page/site scrolling.
 for(const el of area.querySelectorAll('[aria-valuenow][aria-valuemax],input[type=range],.swiper-pagination,[class*="pagination" i],[class*="page-count" i],[class*="pageNumber" i],[class*="counter" i]')){
  if(!visible(el)||el.closest('video,audio,nav')||/volume|zoom|音量/i.test(el.getAttribute('aria-label')||''))continue;
  const text=(el.innerText||'').trim().normalize('NFKC').match(/^(\d+)\s*\/\s*(\d+)$/);
  const now=Number(text?.[1]||el.getAttribute('aria-valuenow')||el.value);
  const total=Number(text?.[2]||el.getAttribute('aria-valuemax')||el.max);
  if(total>1&&now>=0&&now<=total&&(root||text||/page|ページ/.test(el.getAttribute('aria-label')||''))){
   return {...result,page:now,total,done:now===total};
  }
 }
 const slides=area.querySelectorAll('.swiper-slide:not(.swiper-slide-duplicate),[data-page-number]');
 if(slides.length>1){
  const last=slides[slides.length-1];
  return {...result,done:visible(last)&&(last.classList.contains('swiper-slide-active')||last.getAttribute('aria-current')==='true')};
 }
 for(const el of [root,...area.querySelectorAll('[class*="scroll" i],[class*="viewport" i],main,article')]){
  if(!el||!visible(el)||el.clientHeight<150)continue;
  const dy=el.scrollHeight-el.clientHeight,dx=el.scrollWidth-el.clientWidth;
  if(dy>100&&el.scrollTop>0)return {...result,done:el.scrollTop>=dy*.95};
  if(dx>100&&Math.abs(el.scrollLeft)>0)return {...result,done:Math.abs(el.scrollLeft)>=dx*.95};
 }
 const pages=[...area.querySelectorAll('img,canvas')].filter(el=>el.clientWidth>innerWidth*.55&&el.clientHeight>innerHeight*.45);
 if(pages.length>1){
  const last=pages[pages.length-1],r=last.getBoundingClientRect();
  if(visible(last)&&r.bottom<=innerHeight+r.height*.05&&scrollY>0)return {...result,done:true};
 }
 const height=document.scrollingElement.scrollHeight-innerHeight;
 result.done=!pocket&&height>100&&scrollY>=height*.95;
 return result;
})
