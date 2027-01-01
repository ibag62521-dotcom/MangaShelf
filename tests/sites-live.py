"""Unauthenticated, public reader and title integration checks. No paid links."""
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
import json,time,sys,subprocess
options=Options()
options.add_argument('--headless=new')
options.add_argument('--window-size=440,850')
options.page_load_strategy="eager"
cases=[
 'https://comic-walker.com/detail/KC_021583_S/episodes/KC_0215830000200011_E?episodeType=first',
 'https://ynjn.jp/title/154',
 'https://shonenjumpplus.com/episode/10834108156648240735',
 'https://tonarinoyj.jp/episode/13932016480028985383',
]
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.common.action_chains import ActionChains
assets=Path('app/src/main/assets')
script=(assets/'catalog.js').read_text()
progress=(assets/'progress.js').read_text()
def check(d,url):
    y='ynjn.jp' in url
    d.get(url.replace('/title/','/allEpisodeList/') if y else url)
    seen={}
    stable=expected=0
    for i in range(53):
        time.sleep(.8)
        res=d.execute_script('return ('+script+')()')
        before=len(seen)
        expected=max(expected,res['expected'])
        seen.update((e['url'],e) for e in res['links'])
        stable=stable+1 if len(seen)==before and not res['expanded'] else 0
        if expected and len(seen)>=expected or stable>=8 and len(seen)>1 or stable>=16:break
    print('LIST',url,len(seen),expected,'samples', [e['title'][:24] for e in list(seen.values())[:2]],flush=True)
    subprocess.run(['node','tests/sites.test.js','live'],input=json.dumps(dict(base=url,current=d.current_url,links=list(seen.values()))),text=True,check=True)
    if y:d.execute_script("document.querySelector('.title__listItemLink')?.click()")
    else:d.execute_script('window.scrollTo(0,0)')
    time.sleep(2)
    def done():return d.execute_script('return ('+progress+')().done')
    start=d.current_url
    if y:
        print('Viewer matched',subprocess.run(['node','-e',"""
         const S=require('./app/src/main/assets/core.js');
         const {base,links,viewer,title}=JSON.parse(require('fs').readFileSync(0,'utf8'));
         const w=S.normalize({works:[{url:base,title:'check',episodes:links}]}).works[0];
         if(!S.connectViewer(w,viewer,title)||!S.findEpisode(w,viewer))process.exit(1);
        """],input=json.dumps(dict(base=url,links=list(seen.values()),viewer=start,title=d.title)),text=True,check=True).returncode==0,flush=True)
    assert not done(), 'opening marked read'
    def pos():
        return d.execute_script("""return [document.querySelector('.splide__slide.is-active,.swiper-slide-active')?.id,
        [...document.querySelectorAll('.js-page-area,.splide__slide,.swiper-slide')].map((e,i)=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.left<innerWidth&&r.width>0?i:null}).filter(i=>i!==null).slice(-5),
        document.querySelectorAll('.js-page-area,.splide__slide,.swiper-slide').length]""")
    initial=pos()
    for step in range(12 if y else 100):
        if done() or d.current_url!=start:break
        if 'jump' in url or 'tonari' in url:
            d.execute_script("const b=document.querySelector('.js-slide-forward');if(b&&!b.getAttribute('href')?.startsWith('/'))b.click()")
        else:ActionChains(d).send_keys(Keys.ARROW_LEFT).perform()
        time.sleep(.39)
        if y:print('PAGE',d.execute_script("""const ss=[...document.querySelectorAll('.swiper-slide')],n=ss.findIndex(e=>e.classList.contains('swiper-slide-active'));return [n,!!document.querySelector('.viewer-comic-slider'),!!ss[n]?.querySelector('canvas,img'),/アカウント登録|ログイン/.test(ss[n]?.innerText||'')]"""),done(),flush=True)
        if step==4 and initial==pos():break
    print('END',start,done(),start==d.current_url,initial,pos(),step,flush=True)
    assert done() and start==d.current_url, "last page not confirmed"
    assert len(seen)>1 and len(seen)>=expected, 'incomplete list'
def run(url):
    with webdriver.Chrome(options=options) as d:
        d.set_page_load_timeout(32)
        try:check(d,url)
        except Exception as e:
            print('CHECK FAILED',url,str(e)[:280],flush=True)
            return url
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(max_workers=2) as pool:
    failed=list(filter(None,pool.map(run,[cases[1],cases[3],cases[2],cases[0]])))
if failed:raise AssertionError(failed)
