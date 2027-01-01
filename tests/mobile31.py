"""Optional Playwright test. Run through node tests/integration.mjs --browser."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, os, sqlite3, time, uuid

url = "http://localhost:3145"
assert os.environ.get("SS_TEST_DB") == "1" and os.environ.get("BETTER_AUTH_URL") == url
db = sqlite3.connect(Path("data/temporary-test.sqlite").resolve().as_uri()+"?mode=rw",uri=True)
assert not db.execute("SELECT count(*) FROM seats").fetchone()[0]
pw = sync_playwright().start()
browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
errors = []
def shot(name):
    if os.getenv("SS_QA_SHOTS"):
        p.wait_for_timeout(550)
        p.screenshot(path=Path(os.environ["SS_QA_SHOTS"])/(name+".png"))
players = []
for i in range(4):
    p = browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    p.set_default_timeout(8000)
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("dialog",lambda d:d.accept())
    if not i:
        p.goto(url+"/")
        p.wait_for_timeout(600)
        p.get_by_role("button",name="Try a beat",exact=True).tap()
        p.locator(".practicePages").first.wait_for()
        p.locator(".pads8 .guide").first.tap()
        p.locator(".startBeat").tap()
        p.locator(".beatReady").wait_for(timeout=15000)
        shot("practice34")
        p.locator(".beatReady .advance").tap()
        p.locator("input[name=email]").fill(str(uuid.uuid4())+"@example.com")
        p.locator("input[name=password]").fill(str(uuid.uuid4()))
        p.locator("form.access button.gold").tap()
        p.locator(".matchPage button.gold").first.wait_for()
        assert not db.execute("SELECT count(*) FROM seats").fetchone()[0]
        p.goto(url+"/bands")
        p.get_by_text("No bands yet",exact=True).wait_for()
        print("Guest practice, signup and lobby passed")
        players.append(p)
        continue
    if i == 3:
        time.sleep(12.5)
    res=p.request.post(url+"/api/auth/sign-up/email",headers={"origin":url},
                       data={"name":"Player","email":str(uuid.uuid4())+"@example.com","password":str(uuid.uuid4())})
    assert res.ok,res.status
    players.append(p)

def ready():
    p.wait_for_timeout(450)
    if p.locator("button.genreAction").count():
        if not i: shot("joined34")
        p.locator("button.genreAction").first.tap()
    p.locator('[data-note-step="0"]').first.wait_for()

def join():
    p.goto(url+"/multiplayer")
    p.locator(".matchPage button.gold").first.tap()
    p.wait_for_url("**/multiplayer?band=*")
    ready()
    return p.url

def row():
    return db.execute("SELECT rev,part FROM seats WHERE done=0").fetchone()

def check(n):
    for _ in range(55):
        if row()[0]>=n:
            break
        p.wait_for_timeout(100)
    assert row()[0] == n, (row()[0],n)

def cell(j):
    return p.locator(f'[data-note-step="{j}"]').first

def note(j):
    cell(j).tap()
    assert cell(j).get_attribute("aria-pressed")=="true"

dropped=[]
def interrupt(route):
    if route.request.post_data_json.get("action")=="save" and not dropped:
        r=route.fetch()
        assert r.ok
        dropped.append(1)
        route.abort()
    else:
        route.continue_()

for i,p in enumerate(players):
    current=join()
    if not i:
        song=current
        p.locator(".genreTrigger").first.tap()
        p.locator(".firstExample").wait_for()
        p.locator(".genreExtra summary").tap()
        p.locator(".genreExtra p").wait_for()
        p.locator(".genreExtra summary").tap()
        p.locator("button.genreAction").first.tap()
        p.get_by_text("Stop example",exact=True).wait_for(timeout=15000)
        shot("example34")
        p.locator(".genreClose").tap()
        note(0)
        p.reload()
        ready()
        check(1)
        p.context.set_offline(True)
        note(1)
        p.wait_for_timeout(1050)
        check(1)
        p.context.set_offline(False)
        check(2)
        p.route("**/api/bands",interrupt)
        note(2)
        check(3)
        p.wait_for_timeout(300)
        assert dropped
        note(3)
        check(4)
        assert {n["step"] for n in json.loads(row()[1])["notes"] if n["step"]<64}==set(range(4))
        p.reload()
        ready()
        for step in range(4):
            assert cell(step).get_attribute("aria-pressed")=="true"
        p.wait_for_timeout(800)
        check(4)
        p.get_by_role("button",name="Return home",exact=True).first.tap()
        p.wait_for_url("**/dashboard")
        p.goto(url+"/bands")
        p.locator(".filterBar button").filter(has_text="Your turn").tap()
        p.locator(".bandEntry").filter(has_text="Resume").first.tap()
        ready()
        assert cell(0).get_attribute("aria-pressed")=="true"
        print("Immediate reload, offline reconnect and dropped save passed")
    else:
        assert current==song
        note(i)
    p.locator("button.gold").filter(has_text="Submit").first.tap()
    if i==3:
        p.get_by_placeholder("Name your song").fill("Four friends")
    p.get_by_role("button",name="Submit and lock",exact=True).tap()
    p.locator("#headline24").wait_for()
    print("Turn",i+1,p.locator("#headline24").inner_text())
    if i==3:
        assert p.locator("#headline24").inner_text()=="Four friends"
        shot("finished34")
        p.evaluate("Object.defineProperty(navigator,'share',{value:async data=>window.lastShare=data})")
        p.locator(".next34 button").filter(has_text="Share").tap()
        p.wait_for_function("!!window.lastShare")
        assert p.evaluate("window.lastShare.url")==url+"/listen?id="+song.split("band=")[1]
        p.locator(".next34 button").filter(has_text="Play again").tap()
        p.locator(".matchPage button.gold").first.wait_for()
    else:
        if not i:
            shot("submitted34")
            p.locator(".next34 button").filter(has_text="My bands").tap()
            p.locator(".bandEntry").filter(has_text="Waiting for a player").wait_for()
            shot("wait35")
            p.locator(".wait35 button").tap()
            p.wait_for_url("**/solo?song=*")
            p.locator(".solo25").wait_for()
            p.get_by_role("button",name="Tools",exact=True).first.tap()
            p.get_by_label("Master volume").fill("42")
            assert p.evaluate("localStorage.getItem('ss.monitor')")=="42"
        p.goto(url+"/dashboard")
for p in players[:3]:
    p.evaluate("window.dispatchEvent(new Event('online'))")
    p.locator('.pNav a[href="/bands"] b').first.wait_for(state="attached")
    if p==players[0]:
        p.goto(url+"/bands")
        p.locator(".filterBar button").filter(has_text="Complete").tap()
        p.locator(".bandEntry").filter(has_text="New song").tap()
    else:
        p.goto(song)
    p.locator("#headline24").wait_for()
    assert p.locator("#headline24").inner_text()=="Four friends"
p.goto(url+"/discover")
p.get_by_text("Four friends",exact=True).first.wait_for()
p.locator('.trackLabel a[href*="theme-"]').first.tap()
p.get_by_text("Four friends",exact=True).first.wait_for()
assert db.execute("SELECT count(*) FROM seen").fetchone()[0]==4
# Move only this isolated draft past the real server deadline, then wake the editor.
p=players[1]
join()
note(0)
check(1)
db.execute("UPDATE seats SET until=? WHERE done=0",(int(time.time()*1000)-1000,))
db.commit()
p.evaluate("window.dispatchEvent(new Event('online'))")
p.get_by_text("Your turn expired",exact=True).wait_for()
before_recovery=db.execute("SELECT count(*) FROM solo_songs").fetchone()[0]
assert before_recovery==1
p.locator(".turnSave").tap()
p.get_by_text("Open in My songs",exact=True).wait_for()
assert db.execute("SELECT count(*) FROM solo_songs").fetchone()[0]==before_recovery+1
print("Dashboard badge, expiry popup and private recovery passed")
assert not errors,errors
print("Four isolated mobile sessions, reveals, Discover and theme collection passed")
p=players[0]
room=song.split("band=")[1]
p.goto(url+"/listen?id="+room)
p.locator(".ssRow button").first.tap()
p.locator(".ssRow button[aria-pressed=true]:enabled").wait_for(timeout=15000)
p.locator(".ssRow button").first.tap()
p.get_by_text("☆ Favourite",exact=True).tap()
p.get_by_text("★ Saved",exact=True).wait_for()
p.goto(url+"/feed?tab=Saved")
p.get_by_text("Four friends",exact=True).first.wait_for()
p.get_by_text("Remix in solo",exact=True).first.tap()
p.wait_for_url("**/solo?song=*")
p.locator(".solo25").wait_for()
p.goto(url+"/feedback")
p.wait_for_timeout(500)
p.locator("textarea").fill("The first beat was easy.")
p.locator("form button").tap()
p.get_by_text("Thanks for helping!",exact=True).wait_for()
assert not errors,errors
print("Practice, master volume, isolated preview, favourites, remix and feedback passed")
browser.close()
pw.stop()
db.close()
