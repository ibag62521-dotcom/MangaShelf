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
    d.execute_script("document.querySelector('.title__allLink')?.click();window.scrollTo(0,document.body.scrollHeight)")
    time.sleep(3)
    print("PROBE",d.execute_script(r"""
    const all=s=>[...document.querySelectorAll(s)], cls=e=>String(e.className).split(' ').slice(0,2).join(' ');
    const names=[...new Set(all('body *').filter(e=>/episode|series|list-item|pagination|chapter|more-button|page-count|slider-bar/i.test(e.className)).map(cls))];
    const rows=all('.episodelist,.episodelist-wrapper,.episode-list,.js-episode-list,[class*=EpisodeThumbnail_episodeThumbnail]');
    const links=all('a[href]').filter(e=>/episode|title|detail/.test(e.pathname)&&e.host===location.host);
    return JSON.stringify({path:location.pathname,classes:names.slice(-45),count:links.length, rows:rows.slice(0,2).map(e=>[e.innerText.slice(0,100),[...e.querySelectorAll('*')].slice(0,14).map(a=>[a.tagName,cls(a),a.getAttribute('href')])]),last:links.slice(-4).map(a=>[a.pathname,cls(a),a.innerText.slice(0,30)]),nav:all('.js-page-image,.splide__slide,.swiper-slide').length,body:document.body.innerText.slice(0,315)})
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
