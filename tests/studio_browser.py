"""Opt-in real browser smoke test. Original generated video; no private footage.

Run: python tests/studio_browser.py after npm run build -- --mode studio-test
Requires Playwright, a working Chromium runtime, ffmpeg/ffprobe and compiled frontend.
Exit 2 if a required capability is missing, nonzero on test failure.
"""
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
    app = page.locator(".app")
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
        colors.add(page.locator(".rail").evaluate("e=>getComputedStyle(e).backgroundColor"))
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
    print("Theme switching, bonus, keyboard, reload, reduced motion and responsive layouts passed.")


def check_tracking_import(browser, url, clip):
    """Mock pose endpoints only. Real browser, file import and UI state transitions."""
    page = browser.new_page()
    page.set_default_timeout(7000)
    requests = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    status = dict(pose_ready=False, model_present=False, missing_pose_packages=["av"])
    page.route("**/api/status", lambda route: route.fulfill(json=status))
    page.route("**/api/analyze?*", lambda route: requests.append(route))
    page.goto(url)
    coaching = page.locator(".coachNext")
    coaching.get_by_text("Missing pose_landmarker_full.task", exact=False).wait_for()
    assert "av" in coaching.inner_text()
    upload = page.locator("input[type=file]").first
    upload.set_input_files(str(clip))
    page.wait_for_function("document.querySelector('video')?.readyState >= 2")
    status.update(pose_ready=True, model_present=True, missing_pose_packages=[])
    coaching.get_by_text("Recheck pose setup").click()
    coaching.get_by_role("button", name="Analyze this clip").wait_for()
    assert not requests
    page.reload()
    upload.set_input_files(str(clip))
    page.locator(".trackingRun").wait_for()
    assert len(requests) == 1
    def point(x, y):
        return dict(x=x, y=y, confidence=1)
    frames = []
    for i in range(58):
        y = .6 - .45 * min(1, max(0, (i-6)/18), max(0, (35-i)/11)) - .4 * min(1, max(0, (i-35)/12))
        pose = dict(left_wrist=point(.48,y), right_wrist=point(.52,y),
                    left_shoulder=point(.4,.35), right_shoulder=point(.6,.35),
                    left_hip=point(.45,.65), right_hip=point(.55,.65))
        frames.append(dict(t=i/30, pose=pose))
    requests[0].fulfill(json=dict(frames=frames, width=320, height=180, fps=30,
                                  timebase="container-presentation", rotation_metadata=0))
    coaching.get_by_text("Review suggestions", exact=False).wait_for()
    assert "Address" in coaching.inner_text()
    brief=page.locator(".brief")
    assert "Estimated checkpoints" in brief.inner_text()
    assert brief.locator(".neutral").count() > 0
    brief.get_by_role("button",name="Use practice targets").click()
    brief.locator(".keep").first.wait_for()
    before = brief.inner_text()
    video = page.locator(".videoCanvas video").element_handle()
    page.get_by_role("button", name="Themes", exact=True).click()
    page.get_by_role("dialog").get_by_text("Coastal Links").click()
    page.keyboard.press("Escape")
    assert video.evaluate("e=>e===document.querySelector('.videoCanvas video')")
    assert brief.inner_text() == before and len(requests) == 1
    page.get_by_role("button",name="Collapse navigation").click()
    page.get_by_role("button",name="Expand navigation").click()
    coaching.get_by_text("Review suggestions", exact=False).click()
    assert "Not marked" in page.locator(".checkpoint").first.inner_text()
    page.get_by_role("navigation").get_by_role("button",name="Swing coach").click()
    help_box = page.locator(".measurementHelp")
    assert not help_box.evaluate("e=>e.open")
    help_box.locator("summary").click()
    assert "Grip and Clubhead" in help_box.inner_text()
    toggle = page.get_by_label("Track new videos automatically")
    toggle.uncheck()
    page.reload()
    assert not toggle.is_checked()
    upload.set_input_files(str(clip))
    coaching.get_by_role("button", name="Analyze this clip").wait_for()
    toggle.check()
    page.get_by_role("button", name="Manual", exact=True).click()
    upload.set_input_files(str(clip))
    coaching.get_by_text("Pause and place landmarks", exact=False).wait_for()
    page.get_by_role("button", name="Automatic", exact=True).click()
    coaching.get_by_role("button", name="Analyze this clip").wait_for()
    assert len(requests) == 1
    upload.set_input_files(str(clip))
    page.locator(".trackingRun").wait_for()
    assert len(requests) == 2
    requests[1].fulfill(status=503, json={"detail": "Test analysis unavailable"})
    page.get_by_text("Test analysis unavailable").wait_for()
    coaching.get_by_role("button", name="Analyze this clip").wait_for()
    assert len(requests) == 2
    coaching.get_by_role("button", name="Analyze this clip").click()
    page.locator(".trackingRun").wait_for()
    assert len(requests) == 3
    page.get_by_role("button", name="Cancel analysis").click()
    requests[2].fulfill(json={})
    page.get_by_text("Analysis cancelled or discarded.", exact=False).wait_for()
    assert len(requests) == 3
    assert not errors, errors
    page.close()
    print("Tracking import passed with simulated pose responses.")


def check_video_library(browser, clip, tmp):
    """Exercise the real upload, SQLite, restart and UI. Only inference is stubbed."""
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
    url=f"http://127.0.0.1:{port}"
    stub="""
import uvicorn
from backend import main
main.available=lambda: True
main.analyze=lambda path,job: dict(frames=[dict(t=0,pose={})],fps=30,width=320,height=180,timebase="container-presentation",rotation_metadata=0)
uvicorn.run(main.app,host="127.0.0.1",port=PORT)
"""
    def start():
        proc=subprocess.Popen([sys.executable,"-c",stub.replace("PORT",str(port))],cwd=ROOT,
            env={**os.environ,"SWING_DATA_DIR":str(tmp/"library-test")},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(120):
            try:
                with urlopen(url+"/api/status",timeout=.5) as r:
                    if r.status==200:return proc
            except OSError:time.sleep(.1)
        stop(proc)
        raise RuntimeError("Library test server did not start")
    def stop(proc):
        proc.terminate()
        try:proc.wait(timeout=5)
        except subprocess.TimeoutExpired:proc.kill();proc.wait()
    server=start()
    page=browser.new_page()
    page.set_default_timeout(12000)
    uploads=[]
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda r:uploads.append(r.url) if r.method=="POST" else None)
    page.route("**/api/status",lambda route:route.fulfill(json={"pose_ready":True,"model_present":True}))
    nav=page.get_by_role("navigation").get_by_role("button",name="Video library",exact=True)
    def items():
        with urlopen(url+"/api/library") as r:return json.load(r)["items"]
    try:
        page.goto(url)
        checkbox=page.get_by_label("Keep originals on new analyses")
        assert not checkbox.is_checked()
        checkbox.check()
        upload=page.locator("input[type=file]").first
        upload.set_input_files(str(clip))
        page.get_by_text("Original saved.",exact=False).wait_for()
        assert len(uploads)==1 and len(items())==1
        assert items()[0]["videoBytes"]==clip.stat().st_size
        stop(server)
        server=start()
        page.reload()
        assert checkbox.is_checked()
        checkbox.uncheck()
        upload.set_input_files({"name":"renamed.mp4","mimeType":"video/mp4","buffer":clip.read_bytes()})
        page.get_by_text("Reused saved analysis",exact=False).wait_for()
        assert len(uploads)==1
        page.reload()
        nav.click()
        page.get_by_role("button",name="Open video").click()
        page.get_by_text("Reused saved analysis",exact=False).wait_for()
        assert len(uploads)==1
        page.get_by_role("button",name="Reanalyze",exact=True).click()
        page.get_by_text("Pose tracking complete.",exact=False).wait_for()
        assert len(uploads)==2 and len(items())==1
        nav.click()
        page.get_by_text("Manage",exact=True).click()
        page.once("dialog",lambda d:d.accept())
        page.get_by_role("button",name="Delete original").click()
        page.get_by_text("Deleted saved original.",exact=False).wait_for()
        assert items()[0]["videoBytes"]==0 and items()[0]["analysisBytes"]>0
        page.get_by_role("button",name="Save original to library").click()
        page.get_by_text("Original saved on this computer.",exact=True).wait_for()
        assert len(items())==1
        page.once("dialog",lambda d:d.accept())
        page.get_by_role("button",name="Delete both").click()
        page.get_by_text("No saved clips or analyses yet.",exact=True).wait_for()
        assert not items() and not errors,errors
        print("Library passed: opt-in retention, restart, renamed reuse, no repeat uploads, forced refresh, deletion.")
    finally:
        page.close()
        stop(server)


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
            server=subprocess.Popen([sys.executable,"-m","uvicorn","backend.main:app","--host","127.0.0.1","--port",str(port)],cwd=ROOT,env={**os.environ,"SWING_DATA_DIR":str(tmp/"data")},stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            try:
                for _ in range(80):
                    try:
                        with urlopen(url+"/api/status",timeout=.5) as response:
                            if response.status==200:break
                    except OSError:time.sleep(.1)
                else:raise RuntimeError("Local app did not start.")
                check_video_library(browser,clip,tmp)
                check_appearance(browser, url)
                check_tracking_import(browser, url, clip)
                page=browser.new_page(viewport={"width":1280,"height":900},accept_downloads=True)
                errors=[];page.on("pageerror",lambda e: errors.append(str(e)))
                page.goto(url)
                page.get_by_label("Track new videos automatically").uncheck()
                page.locator('input[type=file]').first.set_input_files(str(clip))
                page.wait_for_function("document.querySelector('video')?.readyState >= 2")
                page.get_by_role("navigation").get_by_role("button",name="Drawing tools",exact=True).click()
                page.get_by_role("button",name="Read frame timestamps").click()
                page.wait_for_function("document.querySelector('.timebaseBar')?.innerText.includes('decoded frames')")
                page.get_by_role("button",name="Manual",exact=True).click()
                page.get_by_role("button",name="Line",exact=True).click()
                page.wait_for_function("document.querySelector('.stage')?.style.pointerEvents === 'auto'")
                canvas=page.locator(".stage canvas").first
                canvas.click(position={"x":60,"y":70})
                canvas.click(position={"x":160,"y":110})
                page.get_by_role("navigation").get_by_role("button",name="Checkpoints",exact=True).click()
                page.get_by_role("button",name="Mark",exact=True).first.click()
                page.get_by_role("navigation").get_by_role("button",name="Drawing tools",exact=True).click()
                page.get_by_title("Next indexed frame").click()
                page.wait_for_function("document.querySelector('.stage')?.style.pointerEvents === 'auto'")
                canvas.click(position={"x":80,"y":75});canvas.click(position={"x":180,"y":115})
                page.get_by_role("button",name="Undo",exact=True).click()
                page.get_by_role("button",name="Redo",exact=True).click()
                page.get_by_role("button",name="Horizontal",exact=True).click()
                page.get_by_label("Drawing scope").select_option("guide")
                canvas.click(position={"x":45,"y":40})
                page.get_by_role("button",name="Delete selected").click()
                page.get_by_role("button",name="Undo",exact=True).click()
                with page.expect_download() as dl:
                    page.get_by_role("button",name="Export session").click()
                saved=tmp/"session.json";dl.value.save_as(str(saved));session=json.loads(saved.read_text())
                assert session["schema"]==6 and session["clubProofs"]=={}
                assert session["poseMeta"] is None
                assert session["video"]["frameIndex"]["variable_rate"] is True
                assert len(session["drawings"])==2,"Annotations should be on two distinct frames."
                assert len(session["guides"])==1,"Persistent guide should survive undo."
                assert session["video"]["fingerprint"]["algorithm"]=="sampled-sha256-v1"
                page.get_by_role("button",name="Automatic",exact=True).click()
                assert page.get_by_role("button",name="Line",exact=True).is_disabled()
                page.get_by_role("button",name="Hybrid",exact=True).click()
                # Verify geometry with narrower viewport and restored session.
                page.set_viewport_size({"width":780,"height":900})
                page.get_by_role("navigation").get_by_role("button",name="Session & export",exact=True).click()
                restore=page.locator('label.restore').filter(has_text='Restore a saved session').locator('input')
                restore.set_input_files(str(saved))
                page.get_by_text("Session restored; editing history begins",exact=False).wait_for()
                invalid=tmp/"invalid.json";session["guides"][0]["points"]=[];invalid.write_text(json.dumps(session))
                restore.set_input_files(str(invalid))
                page.get_by_text("Error: Invalid session: persistent guides. No current data was replaced.",exact=True).wait_for()
                with page.expect_download() as dl2:
                    page.get_by_role("button",name="Export session").click()
                restored=tmp/"restored.json";dl2.value.save_as(str(restored));assert len(json.loads(restored.read_text())["guides"])==1
                with page.expect_download(timeout=120000) as movie_download:
                    page.get_by_role("button",name="Export annotated MP4").click()
                movie=tmp/"review.mp4";movie_download.value.save_as(str(movie))
                assert movie.read_bytes()[4:8]==b"ftyp"
                # Checkpoint image export stays local; verify a real PNG download.
                page.get_by_role("navigation").get_by_role("button",name="Compare",exact=True).click()
                comparison=page.locator(".comparePanel")
                with page.expect_download() as sheet_download:
                    comparison.get_by_role("button",name="Export my checkpoints (1)").click()
                png=tmp/"checkpoint.png";sheet_download.value.save_as(str(png))
                assert png.read_bytes()[:8]==bytes.fromhex("89504e470d0a1a0a")
                comparison.locator('input[type=file]').first.set_input_files(str(clip))
                comparison.locator('label.refImport input').wait_for(state='visible')
                page.wait_for_function("!document.querySelector('.refImport input')?.disabled")
                comparison.locator('label.refImport input').set_input_files(str(saved))
                comparison.get_by_text("Validated reference session loaded",exact=False).wait_for()
                comparison.locator('select:has(option[value="elapsed"])').select_option("elapsed")
                comparison.get_by_role("button",name="Play together").click()
                comparison.get_by_role("button",name="Pause",exact=True).click()
                comparison.locator('select:has(option[value="elapsed"])').select_option("independent")
                assert comparison.locator("video[controls]").count()==2
                with page.expect_download() as pair_download:
                    comparison.get_by_role("button",name="Export paired checkpoints (1)").click()
                paired=tmp/"paired.png";pair_download.value.save_as(str(paired))
                assert paired.read_bytes()[:8]==bytes.fromhex("89504e470d0a1a0a")
                # Archive the full annotation session, confirm a round trip from SQLite,
                # export backup, delete, then merge backup back into an empty archive.
                page.get_by_role("navigation").get_by_role("button",name="Practice archive",exact=True).click()
                archive=page.locator(".archivePanel")
                archive.get_by_role("button",name="Save current session").click()
                archive.get_by_text("Session saved to local database.",exact=False).wait_for()
                with page.expect_download() as backup_download:
                    archive.get_by_role("button",name="Export backup").click()
                backup_path=tmp/"archive-backup.json";backup_download.value.save_as(str(backup_path))
                backup=json.loads(backup_path.read_text());assert backup["schema"]==2 and len(backup["records"])==1
                archive.locator("select[size]").first.select_option("session:"+backup["records"][0]["id"])
                archive.get_by_role("button",name="Restore to loaded original video").click()
                archive.get_by_text("Restore attempted",exact=False).wait_for()
                page.once("dialog",lambda dialog: dialog.accept())
                archive.get_by_role("button",name="Delete record").click()
                archive.get_by_text("Record removed from local database.",exact=False).wait_for()
                page.once("dialog",lambda dialog: dialog.accept())
                archive.locator('input[type=file]').set_input_files(str(backup_path))
                archive.get_by_text("1 records added",exact=False).wait_for()
                assert len(json.load(urlopen(url+"/api/archive"))["records"])==1
                # Exercise the practice editor, immutable revision and full-history action.
                practices=page.locator(".practiceSets")
                practices.get_by_label("Title",exact=True).fill("Contact rehearsal")
                practices.get_by_label("Practice goal").fill("Repeat a balanced swing")
                practices.get_by_label("Tags",exact=False).fill("contact, tempo")
                practices.get_by_role("button",name="Save practice set").click()
                practices.get_by_text("Practice revision saved.",exact=False).wait_for()
                practices.get_by_label("Actual result / ball-strike notes").fill("Synthetic smoke test")
                practices.get_by_role("button",name="Save new revision").click()
                page.wait_for_function("document.querySelector('.practiceSets select[aria-label=\"Review to link\"]') !== null")
                page.wait_for_function("async()=> (await (await fetch('/api/archive/practices')).json()).length === 2")
                archive.get_by_role("button",name="Load full archive history").click()
                archive.get_by_text("Full archived review history loaded.",exact=False).wait_for()
                # Future browser run: fake camera device, no real camera or microphone.
                page.context.grant_permissions(["camera"],origin=url)
                page.get_by_role("button",name="Record swing",exact=True).click()
                page.get_by_role("button",name="Enable camera",exact=True).click()
                page.get_by_role("button",name="Start recording",exact=True).wait_for()
                page.wait_for_function("document.querySelector('.cameraPreview video')?.srcObject?.getVideoTracks().length === 1")
                assert page.evaluate("document.querySelector('.cameraPreview video').srcObject.getAudioTracks().length") == 0
                page.get_by_role("button",name="Start recording",exact=True).click()
                page.wait_for_timeout(1500)
                page.get_by_role("button",name="Stop recording",exact=True).click()
                page.get_by_role("button",name="Finalize & review recording",exact=True).wait_for()
                with page.expect_download() as capture_download:
                    page.get_by_role("button",name="Save original",exact=True).click()
                raw=tmp/"camera-original";capture_download.value.save_as(str(raw));assert raw.stat().st_size>0
                page.get_by_role("button",name="Finalize & review recording",exact=True).click()
                page.locator(".cameraPanel").wait_for(state="detached",timeout=45000)
                page.wait_for_function("document.querySelector('.videoCanvas video')?.readyState >= 2 && Number.isFinite(document.querySelector('.videoCanvas video')?.duration)")
                with page.expect_download() as final_download:
                    page.get_by_role("button",name="Save video",exact=True).click()
                final_video=tmp/"camera-finalized";final_download.value.save_as(str(final_video))
                assert final_video.stat().st_size>0
                assert not errors, errors
                print("Browser smoke test PASSED: VFR import/index, drawing on two frames, undo/redo, guides, mode switch, valid restore and rejection without data loss, archive save/restore/backup/delete/merge, fake camera recording and finalization.")
            finally:
                server.terminate()
                try:server.wait(timeout=5)
                except subprocess.TimeoutExpired:server.kill();server.wait()
                browser.close()
    return 0


if __name__=="__main__":
    raise SystemExit(main())
