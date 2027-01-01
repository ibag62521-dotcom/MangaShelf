"""Optional, unauthenticated public chapter-list smoke test. Never opens a paid chapter."""
import time
from pathlib import Path
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
options=Options()
options.add_argument('--headless=new')
options.add_argument('--window-size=440,850')
options.page_load_strategy="eager"
script=Path('app/src/main/assets/pocket.js').read_text()
with webdriver.Chrome(options=options) as driver:
    driver.set_page_load_timeout(45)
    driver.get('https://pocket.shonenmagazine.com/title/00617')
    urls={}
    expected=0
    for i in range(20):
        time.sleep(1)
        data=driver.execute_script('return ('+script+')("00617")')
        if not data: continue
        expected=max(expected,data['expected'])
        urls.update((e['url'],e) for e in data['links'])
        print('Magapoke count',len(urls),'expected',expected,'more',data['expanded'],flush=True)
        if expected and len(urls)>=expected:break
    import subprocess,json
    test = """
      const S=require('./app/src/main/assets/core.js');
      const links=JSON.parse(require('fs').readFileSync(0,'utf8'));
      const base='https://pocket.shonenmagazine.com/title/00617';
      const work=S.normalize({works:[{id:'w',url:base,title:'catalog',episodes:[]}]}).works[0];
      const entries=S.renderedLinks(base,base+'/episode/213491',links);
      S.mergeFeed(work,entries);
      const repeated=S.mergeFeed(work,entries);
      console.log('Stored',work.episodes.length,'displayed',S.rows(work).length,'repeated',repeated);
      const counts=new Map();
      for(const e of entries)counts.set(S.episodeKey(e),1+(counts.get(S.episodeKey(e))||0));
      console.log('Repeated numeric keys',Array.from(counts).filter(([k,n])=>k.startsWith('n:')&&n>1));
      if(work.episodes.length!==links.length||S.rows(work).length!==links.length||repeated)process.exit(1);
    """
    subprocess.run(['node','-e',test],input=json.dumps(list(urls.values())),text=True,check=True)
    progress=Path('app/src/main/assets/progress.js').read_text()
    def done():
        return driver.execute_script('return ('+progress+')().done')
    assert not done(), 'opening a page must not imply completion'
    # Test the last page of the public, free viewer using the site's page controls.
    initial=driver.current_url
    count=driver.execute_script("return document.querySelectorAll('.c-viewer__pages-wrap .c-viewer__comic').length")
    print('Viewer page elements',count,flush=True)
    for step in range(min(120,count+6)):
        if done() or driver.current_url!=initial:break
        moved=driver.execute_script(r'''
         const button=document.querySelector('.c-viewer__pager-next');
         if(!button||button.classList.contains('is-disabled')||button.hasAttribute('href')&&!/^(?:#.*|javascript:void\(0\);?|)$/.test(button.getAttribute('href')))return false;
         button.click();return true;
        ''')
        if not moved:break
        time.sleep(.45)
    print('Viewer end detected',done(),'same episode',driver.current_url==initial,flush=True)
    assert done() and driver.current_url==initial, 'last page not confirmed'
    if not expected or len(urls)<expected:
        raise AssertionError('Full public episode list not confirmed')
