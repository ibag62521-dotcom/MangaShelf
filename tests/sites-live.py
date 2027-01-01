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
def check(d,url):
    d.get(url)
    time.sleep(5)
    print("CATALOG",d.execute_script(r"""
    const classes=e=>e.tagName+'.'+e.className;
    const all=[...document.querySelectorAll('a[href]')].filter(e=>e.host===location.host&&/episode|title|detail|viewer|chapter|series/.test(e.pathname));
    const samples=new Map();
    for(const el of all){
     const k=classes(el);
     if(!samples.has(k))samples.set(k,[el.pathname,el.innerText.slice(0,16),[el.parentElement,el.parentElement.parentElement,el.parentElement.parentElement.parentElement].map(classes)])
    }
    const list=[...document.querySelectorAll('button,li,p,div,span')].filter(e=>e.childElementCount<=2&&e.innerText?.length<26&&/もっと|全話|すべて|全[0-9]+話|話一覧|次の[0-9]+件|最初から|エピソード一覧/.test(e.innerText));
    const names=[...new Set([...document.querySelectorAll('*')].filter(e=>/page|slide|reader|viewer|episodeList|episode-|pager|counter|comic|swiper/i.test(e.className)).map(classes))];
    return JSON.stringify({path:location.pathname,title:document.title.slice(0,22),links:all.length,samples:[...samples].slice(0,10),actions:list.slice(0,10).map(e=>[classes(e),e.innerText]),classes:names.slice(0,38),iframes:[...document.querySelectorAll('iframe')].map(e=>e.className).slice(0,5)})
    """),flush=True)
failed=[]
with webdriver.Chrome(options=options) as d:
    d.set_page_load_timeout(32)
    for url in cases:
        try:check(d,url)
        except Exception as e:
            print('CHECK FAILED',url,str(e)[:280],flush=True)
            failed.append(url)
if failed:raise AssertionError(failed)
