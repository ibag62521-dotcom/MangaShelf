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
    if y:print('YNJN',start,d.title[:45],d.execute_script("""return [...document.querySelectorAll('.swiper')].map(s=>[s.className,s.querySelectorAll('.swiper-slide').length,[...s.querySelectorAll('.swiper-slide')].findIndex(a=>a.classList.contains('swiper-slide-active')),s.querySelector('.viewer-comic-slider')!=null,s.parentElement.className,s.innerText.slice(0,60)])"""),flush=True)
    assert not done(), 'opening marked read'
    def pos():
        return d.execute_script("""return [document.querySelector('.splide__slide.is-active,.swiper-slide-active')?.id,
        [...document.querySelectorAll('.js-page-area,.splide__slide,.swiper-slide')].map((e,i)=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.left<innerWidth&&r.width>0?i:null}).filter(i=>i!==null).slice(-5),
        document.querySelectorAll('.js-page-area,.splide__slide,.swiper-slide').length]""")
    initial=pos()
    for step in range(100):
        if done() or d.current_url!=start:break
        if 'jump' in url or 'tonari' in url:
            d.execute_script("const b=document.querySelector('.js-slide-forward');if(b&&!b.getAttribute('href')?.startsWith('/'))b.click()")
        else:ActionChains(d).send_keys(Keys.ARROW_LEFT).perform()
        time.sleep(.39)
        if step==4 and initial==pos():break
    print('END',start,done(),start==d.current_url,initial,pos(),step,flush=True)
    assert len(seen)>1 and len(seen)>=expected, 'incomplete list'
failed=[]
with webdriver.Chrome(options=options) as d:
    d.set_page_load_timeout(32)
    for url in [cases[1],cases[3],cases[0],cases[2]]:
        try:check(d,url)
        except Exception as e:
            print('CHECK FAILED',url,str(e)[:280],flush=True)
            failed.append(url)
if failed:raise AssertionError(failed)
