"""Opt-in real browser smoke test. Original generated video; no private footage.

Run: python tests/browser_smoke.py
Requires Playwright, a working Chromium runtime, ffmpeg/ffprobe and compiled frontend.
Exit 2 if a required capability is missing, nonzero on test failure.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

ROOT=Path(__file__).resolve().parents[1]


def check_appearance(browser, url):
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(6000)
    page.goto(url)
    app = page.locator(".coach")
    picker = page.get_by_role("button", name="Themes", exact=True)
    dialog = page.get_by_role("dialog", name="Choose a theme")
    assert app.get_attribute("data-palette") == "fairway"
    picker.click()
    assert dialog.locator("[data-palette]").count() == 5
    page.keyboard.press("Escape")
    assert picker.evaluate("e=>document.activeElement===e")
    page.get_by_role("button", name="Putt on the practice green").click()
    assert "19th Hole" in page.locator(".practicePin").inner_text()
    assert page.locator(".puttBall").evaluate("e=>getComputedStyle(e).animationName") == "none"
    picker.click()
    colors = set()
    for palette in ("fairway","coast","heather","azalea","slate","nineteen"):
        card = dialog.locator(f'button[data-palette="{palette}"]')
        card.click()
        assert card.get_attribute("aria-pressed") == "true"
        assert app.get_attribute("data-palette") == palette
        colors.add(page.locator(".welcome .upload").evaluate("e=>getComputedStyle(e).backgroundColor"))
    assert len(colors) == 6
    dialog.get_by_text("Done", exact=True).click()
    page.reload()
    assert app.get_attribute("data-palette") == "nineteen"
    for width in (1101,901,780,390,320):
        page.set_viewport_size({"width":width,"height":720})
        picker.click()
        assert dialog.locator('button[aria-pressed="true"]').evaluate("e=>e===document.activeElement")
        assert page.evaluate("document.body.scrollWidth<=innerWidth")
        assert dialog.evaluate("e=>e.scrollWidth<=e.clientWidth")
        assert dialog.locator("[data-palette]").count() == 6
        page.keyboard.press("Escape")
    picker.click()
    dialog.get_by_text("Restore green").click()
    assert app.get_attribute("data-palette") == "fairway"
    page.evaluate("localStorage.setItem('swing-coach-appearance-v1','broken')")
    page.reload()
    assert app.get_attribute("data-palette") == "fairway"
    page.close()


def check_drawing(page):
    def button(name):
        return page.get_by_role("button",name=name,exact=True)
    button("Draw").click()
    layer=page.locator(".sketchLayer")
    layer.wait_for()
    page.get_by_text("Indexed frames",exact=False).wait_for()
    tool=page.get_by_label("Drawing tool")
    scope=page.get_by_label("Drawing visibility")
    marks=layer.locator("[data-mark]")
    def stroke(x,y,x2,y2):
        b=layer.bounding_box()
        page.mouse.move(b['x']+x,b['y']+y)
        page.mouse.down()
        page.mouse.move(b['x']+x2,b['y']+y2,steps=5)
        page.mouse.up()
    stroke(50,50,150,120)
    assert marks.count()==1
    button("Undo").click()
    assert marks.count()==0
    button("Redo").click()
    tool.select_option("select")
    stroke(100,85,115,95)
    assert float(marks.locator('line').last.get_attribute('x1'))>60
    button("Red").click()
    assert marks.first.get_attribute("stroke")=="#ff5159"
    button("Delete").click()
    assert marks.count()==0
    tool.select_option("angle")
    for x,y in [(80,40),(80,100),(180,100)]:
        layer.click(position={"x":x,"y":y})
    assert "90.0°" in marks.first.text_content()
    tool.select_option("circle")
    scope.select_option("frame")
    stroke(160,130,195,130)
    assert marks.count()==2
    button("Next frame").click()
    page.wait_for_function("document.querySelectorAll('[data-mark]').length===1")
    button("Previous frame").click()
    page.wait_for_function("document.querySelectorAll('[data-mark]').length===2")
    scope.select_option("swing")
    tool.select_option("vertical")
    layer.click(position={"x":250,"y":80})
    assert marks.count()==3
    button("Hide drawings").click()
    assert not layer.count()
    button("Show drawings").click()
    page.get_by_label("Playback speed").select_option("0.25")
    assert page.locator("video").evaluate("v=>v.playbackRate")==.25
    page.get_by_label("Playback speed").select_option("1")
    original=layer.bounding_box()
    zoom=page.get_by_label("Zoom",exact=True)
    zoom.select_option("2")
    page.wait_for_function("w=>document.querySelector('.sketchLayer').getBoundingClientRect().width>w*1.9",arg=original["width"])
    zoom.select_option("1")
    if button("Full screen").count():
        button("Full screen").click()
        page.wait_for_function("!!document.fullscreenElement")
        assert marks.count()==3
        button("Full screen").click()
        page.wait_for_function("!document.fullscreenElement")
    page.set_viewport_size({"width":390,"height":780})
    page.wait_for_function("document.querySelector('.sketchLayer').getBoundingClientRect().width<390")
    assert page.evaluate("document.body.scrollWidth<=innerWidth")
    assert "90.0°" in marks.first.text_content()
    page.set_viewport_size({"width":1280,"height":800})
    button("Clear all").click()
    assert not marks.count()
    button("Undo").click()
    button("Done").click()
    assert marks.count()==3
    assert page.locator("video[controls]").is_visible()


def main():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("Browser smoke test NOT RUN: install Playwright.");return 2
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        print("Browser smoke test NOT RUN: install FFmpeg and ffprobe.");return 2
    if not (ROOT/"frontend/dist/index.html").is_file():
        print("Browser smoke test NOT RUN: build the frontend.");return 2
    with sync_playwright() as pw:
        executable=os.environ.get("SWING_CHROMIUM",pw.chromium.executable_path)
        if not Path(executable).is_file():
            print("Browser smoke test NOT RUN: working Chromium executable missing.");return 2
        try:
            browser=pw.chromium.launch(executable_path=executable,headless=True,args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
        except Exception as error:
            print("Browser smoke test NOT RUN: Chromium could not launch:",str(error).splitlines()[0]);return 2
        with tempfile.TemporaryDirectory(prefix="swing-smoke-") as tmp:
            tmp=Path(tmp);clip=tmp/"synthetic-vfr.mp4"
            subprocess.run(["ffmpeg","-v","error","-f","lavfi","-i","testsrc2=size=320x180:rate=30","-t","2",
                            "-vf","select='not(mod(n,5))+not(mod(n,3))'","-fps_mode","vfr","-c:v","libx264","-pix_fmt","yuv420p",str(clip)],check=True,timeout=15)
            with socket.socket() as sock:
                sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
            url=f"http://127.0.0.1:{port}"
            # Only inference is simulated. Exercise the real HTTP upload and SQLite cache.
            stub='''
import uvicorn
from backend import main
main.available=lambda: True
def analyze(path,job):
    def point(x,y):return dict(x=x,y=y,confidence=.98)
    frames=[]
    for i in range(58):
        y=.6-.45*min(1,max(0,(i-6)/18),max(0,(35-i)/11))-.4*min(1,max(0,(i-35)/12))
        pose=dict(nose=point(.5 if i<20 else .62,.22),left_wrist=point(.48,y),right_wrist=point(.52,y),
                  left_shoulder=point(.4,.35),right_shoulder=point(.6,.35),
                  left_hip=point(.45,.65),right_hip=point(.55,.65))
        frames.append(dict(t=i/30,pose=pose))
    return dict(frames=frames,width=320,height=180,timebase="container-presentation",fps=30)
main.analyze=analyze
uvicorn.run(main.app,host="127.0.0.1",port=PORT)
'''
            server=subprocess.Popen([sys.executable,"-c",stub.replace("PORT",str(port))],cwd=ROOT,env={**os.environ,"SWING_DATA_DIR":str(tmp/"data"),"SWING_DIRECTORY":str(tmp/"inbox"),"OPENAI_API_KEY":""},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            try:
                for _ in range(80):
                    try:
                        with urlopen(url+"/api/status",timeout=.5) as response:
                            if response.status==200:break
                    except OSError:time.sleep(.1)
                else:raise RuntimeError("Local app did not start.")
                check_appearance(browser,url)
                page=browser.new_page(viewport={"width":1280,"height":800})
                page.set_default_timeout(9000)
                errors=[];uploads=[]
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.on("request",lambda r:uploads.append(r.url) if r.method=="POST" and "/api/analyze?" in r.url else None)
                page.goto(url)
                assert page.get_by_role("button",name="Choose video",exact=True).is_visible()
                mode=page.get_by_label("Analysis mode")
                assert mode.input_value()=="manual"
                assert page.get_by_label("Swing history").count()==0
                upload=page.get_by_label("Choose swing video")
                upload.set_input_files(str(clip))
                digest=hashlib.sha256(clip.read_bytes()).hexdigest()
                assert digest in page.get_by_label("ChatGPT prompt").input_value()
                swings=[dict(start_seconds=i,strengths=[f"Test swing {i+1}"],improvements=[],uncertain=[],
                             next_step=None,measurements=[dict(label="Time",value=i,unit="s",detail="Start")]) for i in range(2)]
                report=dict(swings=swings,video_sha256=digest,video_name=clip.name,schema_version=1,
                            generated_at="2026-04-01T10:00:00Z")
                inbox=tmp/"inbox"/"report.json"
                inbox.write_text(json.dumps(report))
                page.get_by_text("Test swing 1",exact=True).wait_for(timeout=18000)
                page.locator("video").wait_for()
                check_drawing(page)
                page.get_by_label("Practice swing").select_option("1")
                page.get_by_text("Test swing 2",exact=True).wait_for()
                page.wait_for_function("document.querySelectorAll('[data-mark]').length===1")
                assert page.locator("dd").inner_text().startswith("1 s")
                report["generated_at"]="2026-04-02T10:00:00Z"
                swings[1]["strengths"]=["Revised review"]
                update=tmp/"revision.json"
                update.write_text(json.dumps(report))
                page.get_by_label("Select ChatGPT file").set_input_files(str(update))
                page.get_by_text("Revised review",exact=True).wait_for()
                assert page.locator("video").is_visible()
                assert len(list((tmp/"inbox").glob("*.json")))==2
                assert page.locator("[data-mark]").count()==1
                assert not uploads
                mode.select_option("offline")
                page.get_by_text("Next swing",exact=True).wait_for()
                assert page.get_by_text("Posture",exact=True).is_visible()
                assert page.get_by_text("Hips",exact=True).is_visible()
                assert page.get_by_role("heading",name="What went well").is_visible()
                assert page.get_by_role("heading",name="What to improve").is_visible()
                assert page.locator(".keep strong").all_text_contents()==["Posture","Hips"]
                assert page.locator(".review strong").all_text_contents()==["Head"]
                assert "shorter backswing" in page.locator(".focus").inner_text()
                assert page.locator("li").count()==4
                assert page.locator("video[controls]").is_visible()
                page.wait_for_function("document.querySelector('video')?.readyState>=2")
                metrics=page.get_by_role("region",name="Swing measurements")
                values=metrics.locator("dd").all_text_contents()
                assert len(values)==5 and values[4].startswith("0%") and values[2].startswith("71%") and values[3].startswith("0° → 0°")
                assert metrics.bounding_box()["y"]>=page.locator("video").bounding_box()["y"]+page.locator("video").bounding_box()["height"]-1
                chat_requests=[]
                def coach(route):
                    chat_requests.append(route.request.post_data_json)
                    if len(chat_requests)==3:
                        route.fulfill(status=503,json={"detail":"Local Ollama is offline."})
                    else:
                        route.fulfill(json={"answer":"Try one rehearsal."})
                page.route("**/api/coach/chat",coach)
                chat=page.get_by_label("Ask about this swing")
                assert not chat.is_visible()
                page.get_by_text("Ask Coach",exact=True).click()
                for i,question in enumerate(["How was my posture?","What about my hips?","Explain the numbers"]):
                    chat.fill(question)
                    chat.press("Enter")
                    if i<2:
                        page.get_by_text("Try one rehearsal.",exact=False).nth(i).wait_for()
                    else:
                        page.get_by_text("Local Ollama is offline.").wait_for()
                        assert chat.input_value()==question
                assert "Hip shift" in chat_requests[0]["review"]
                assert clip.name not in json.dumps(chat_requests)
                assert chat_requests[1]["history"]==[{"question":"How was my posture?","answer":"Try one rehearsal."}]
                assert metrics.locator("dd").all_text_contents()==values
                page.get_by_text("Ask Coach",exact=True).click()
                video_src=page.locator("video").get_attribute("src")
                page.get_by_role("button",name="Themes",exact=True).click()
                page.get_by_text("Coastal Links",exact=True).click()
                page.keyboard.press("Escape")
                assert page.locator("video").get_attribute("src")==video_src
                assert metrics.locator("dd").all_text_contents()==values
                assert page.locator("input:visible").count()==0
                assert len(uploads)==1
                menu=page.get_by_label("Swing history")
                menu.wait_for()
                item=json.load(urlopen(url+"/api/library"))["items"][0]
                assert item["videoBytes"]==0 and item["analysisBytes"]>0
                assert page.locator("[data-mark]").count()==1
                upload.set_input_files({"name":"copy.mp4","mimeType":"video/mp4","buffer":clip.read_bytes()})
                page.get_by_text("copy.mp4",exact=True).wait_for()
                page.wait_for_function("document.querySelector('video')?.readyState>=2")
                assert not page.locator("[data-mark]").count()
                page.reload()
                menu.select_option(item["digest"])
                page.get_by_text("Next swing",exact=True).wait_for()
                assert page.get_by_text("Posture",exact=True).is_visible()
                assert page.get_by_text("Hips",exact=True).is_visible()
                assert page.locator("video").count()==0
                assert metrics.locator("dd").all_text_contents()==values
                upload.set_input_files({"name":"renamed.mp4","mimeType":"video/mp4","buffer":clip.read_bytes()})
                page.get_by_text("renamed.mp4",exact=True).wait_for()
                page.get_by_text("Next swing",exact=True).wait_for()
                assert len(uploads)==1
                assert page.locator("[data-mark]").count()==0
                for width in (1280,768,390,320):
                    page.set_viewport_size({"width":width,"height":800})
                    assert page.evaluate("document.body.scrollWidth<=innerWidth")
                    rows=metrics.locator("dl div").evaluate_all("els=>new Set(els.map(e=>e.offsetTop)).size")
                    assert rows==(1 if width>=768 else 3), (width,rows)
                upload.set_input_files({"name":"empty.mp4","mimeType":"video/mp4","buffer":b""})
                page.get_by_role("alert").wait_for()
                assert metrics.count()==0
                assert not errors,errors
                print("Simple review passed: import, automatic analysis, feedback, local history, duplicate reuse and responsive layouts.")
            finally:
                server.terminate()
                try:server.wait(timeout=5)
                except subprocess.TimeoutExpired:server.kill();server.wait()
                browser.close()
    return 0


if __name__=="__main__":
    raise SystemExit(main())
