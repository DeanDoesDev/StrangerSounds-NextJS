"""Run with Python Playwright while scripts/demo36.mjs is running locally."""
import os
from playwright.sync_api import sync_playwright
base="http://localhost:3146"
titles={"Paper Moons","Cardboard Disco","Tail Lights"}
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
 p=b.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(12000)
 def data(path):
  r=p.request.get(base+path)
  assert r.ok,(path,r.status,r.text()[:100])
  return r.json()
 day=data('/api/daily')
 assert ' · ' not in day['theme']
 for path in ['/api/community','/api/discover?day=today','/api/discover?day=theme-'+day['date']]:
  rows=data(path)['tracks']
  got=[t for t in rows if t['title'] in titles and t['day']==day['date']]
  assert len(got)==3 and {t['title'] for t in got}==titles,(path,got)
  assert all(t['theme']==day['theme'] for t in got)
  print(path,day['theme'],len(got))
 for t in got:
  s=data('/api/discover?room='+t['room'])
  assert len(s['credits'])==len(s['parts'])==4 and all(x['notes'] for x in s['parts'])
  p.goto(base+'/listen?id='+t['room'])
  p.get_by_role('heading',name=s['title'],exact=True).first.wait_for()
 assert not any(t['room'] in {x['room'] for x in got} for t in data('/api/discover?day=vote')['tracks'])
 for path in ['/discover','/discover?day=theme-'+day['date']]:
  p.goto(base+path)
  for title in titles:p.get_by_text(title,exact=True).first.wait_for()
  assert day['theme'] in p.locator("body").inner_text()
  print(path,"all titles visible")
  if os.getenv("SS_QA_SHOTS"):p.screenshot(path=os.environ["SS_QA_SHOTS"]+"/discover36.png",full_page=True)
 p.goto(base+'/feed')
 seen=set()
 for i in range(3):
  heading=p.locator('.reel22 h1').first
  heading.wait_for()
  title=heading.inner_text()
  assert title not in seen
  seen.add(title)
  p.get_by_role('button',name='Preview',exact=True).first.tap()
  p.locator(".ssButtons button.sun").filter(has_text="Playing").first.wait_for(timeout=30000)
  p.wait_for_timeout(850)
  print('Playback',title)
  p.locator(".ssButtons button.sun").first.tap()
  if i!=2:
   p.get_by_label("Next song").tap()
   p.wait_for_function("(old)=>document.querySelector('.reel22 h1')?.innerText!==old",arg=title)
 assert seen==titles and not errors,(seen,errors)
 b.close()
