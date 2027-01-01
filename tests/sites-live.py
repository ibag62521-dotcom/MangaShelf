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
    time.sleep(4)
    d.execute_script("document.querySelector('.title__allLink')?.click(); document.querySelector('.js-readable-products-pagination')?.scrollIntoView({block:'center'})")
    time.sleep(4)
    print("LIST",d.execute_script(r"""
    const all=s=>[...document.querySelectorAll(s)], cls=e=>String(e.className).split(' ').slice(0,2).join(' ');
    const parent=document.querySelector('.js-readable-products-pagination,.title__listItemLink,[class*=ViewerSection_viewer]');
    const links=all('.series-contents a[href],.episodelist a[href], a[href*=rss]');
    const labels=all('.js-readable-products-pagination button, .js-readable-products-pagination [role=button],.js-readable-products-pagination select,.splide__arrow');
    return JSON.stringify({path:location.pathname,rows:all('.title__listItem').length,sample:parent?.innerText.slice(0,160),tail:parent?.innerText.slice(-120),elements:[...(parent?.querySelectorAll('*')||[])].slice(0,17).map(a=>[a.tagName,cls(a),a.getAttribute('href')?.slice(0,80)]),count:links.length, first:links.slice(0,4).map(a=>[a.pathname,cls(a),a.innerText.slice(0,30)]),buttons:labels.slice(-8).map(a=>[cls(a),a.innerText.slice(0,30),a.title,a.ariaLabel]),pages:all('.js-page-area,.splide__slide,.swiper-slide').length})
    """),flush=True)
    if 'ynjn' in url:
        d.execute_script("document.querySelector('.title__listItemLink')?.click()")
        time.sleep(2)
        print('FIRST',d.current_url,flush=True)
failed=[]
with webdriver.Chrome(options=options) as d:
    d.set_page_load_timeout(32)
    for url in cases:
        try:check(d,url)
        except Exception as e:
            print('CHECK FAILED',url,str(e)[:280],flush=True)
            failed.append(url)
if failed:raise AssertionError(failed)
