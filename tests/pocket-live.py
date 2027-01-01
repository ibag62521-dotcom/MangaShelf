"""Optional, unauthenticated public chapter-list smoke test. Never opens a paid chapter."""
import time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
options=Options()
options.add_argument('--headless=new')
options.add_argument('--window-size=440,850')
options.add_experimental_option("prefs", {"profile.managed_default_content_settings.images": 2})
script=Path('app/src/main/assets/pocket.js').read_text()
with webdriver.Chrome(options=options) as driver:
    driver.set_page_load_timeout(45)
    driver.get('https://pocket.shonenmagazine.com/title/00617')
    urls=set()
    expected=0
    for i in range(20):
        time.sleep(1)
        data=driver.execute_script('return '+script+'("00617")')
        if not data: continue
        expected=max(expected,data['expected'])
        urls.update(e['url'] for e in data['links'])
        print('Magapoke count',len(urls),'expected',expected,'more',data['expanded'],flush=True)
        if expected and len(urls)>=expected:break
    if not expected or len(urls)<expected:
        print('public list diagnostic',driver.execute_script("""
          let row=[...document.querySelectorAll('li,button,a,div,p')].find(e=>e.innerText?.length<100&&/第[0-9]+話/.test(e.innerText));
          const shape=[];
          for(let i=0;row&&i<6;i++,row=row.parentElement)shape.push([row.tagName,row.className,row.getAttributeNames(),row.querySelectorAll("a").length]);
          return {shape,links:document.links.length,more:[...document.querySelectorAll('*')].filter(e=>e.childElementCount<2&&e.textContent.trim()==='もっと見る').map(e=>[e.tagName,e.className]), list:document.querySelectorAll('li').length};
        """))
        raise AssertionError('Full public episode list not confirmed')
