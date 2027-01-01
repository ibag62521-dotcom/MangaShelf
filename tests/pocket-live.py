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
        data=driver.execute_script('return ('+script+')("00617")')
        if not data: continue
        expected=max(expected,data['expected'])
        urls.update(e['url'] for e in data['links'])
        print('Magapoke count',len(urls),'expected',expected,'more',data['expanded'],flush=True)
        if expected and len(urls)>=expected:break
    print('public list diagnostic',driver.execute_script("""
      const shape=el=>el&&[el.tagName,el.className,el.getAttributeNames(),el.querySelectorAll("a").length];
      const rows=[...document.querySelectorAll("li,button,a")].filter(n=>n.innerText?.length<150&&/第[0-9]+話/.test(n.innerText));
      const example=rows[1]||rows[0];
      return {location:location.pathname, row:shape(example), labels:rows.length,
        reader:[...document.querySelectorAll('.c-viewer__pages-wrap > *, .c-viewer input, .c-viewer canvas, .c-viewer iframe, .c-viewer__footer *')].slice(0,20).map(shape),
        track:[...document.querySelectorAll('.c-viewer *')].filter(e=>/^[0-9]+( *\/ *[0-9]+)?$/.test(e.innerText?.trim())).slice(0,10).map(shape),
        children:example&&[...example.querySelectorAll("*")].slice(0,14).map(shape),
        viewer:[...new Set([...document.querySelectorAll('[class*="viewer"],[class*="pager"],[class*="slider"],[class*="progress"],[class*="swiper"],[class*="pagination"]')].map(e=>e.className))].slice(0,30),
        end:[...document.querySelectorAll('.p-episode__more-btn')].map(e=>[e.parentElement.className,e.dataset.shelfClicked,!!e.offsetWidth]),
        list:document.querySelectorAll('li').length};
    """))
    if not expected or len(urls)<expected:
        raise AssertionError('Full public episode list not confirmed')
