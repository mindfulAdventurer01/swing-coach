"""Isolated ECharts interaction check on ten generated reviews, no video required."""
import os,sys,socket,tempfile,subprocess,time
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from backend.archive import Archive
def main():
 with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
  exe=os.getenv("SWING_CHROMIUM",pw.chromium.executable_path)
  if not Path(exe).is_file():return 2
  archive=Archive(Path(tmp)/"archive.sqlite3")
  for i in range(10):
   at=f"2026-12-{i+1:02d}T12:00:00Z"
   profile=dict(club="7-iron",shot="Full swing",view="Down the line",handed="Right",enabled=True,headMax=.2,torsoMax=15,shaftTarget=30,shaftTolerance=10,elbowTolerance=12)
   row=dict(id="shaft",name="Shaft",value=f"{45-i}.0°",target="30.0° ± 10.0°",confidence=.95,state="good" if i>=5 else "bad",reason="example",action="review")
   data=dict(id=str(i),created=at,videoName=f"fixture{i}.mp4",profile=profile,aspect=16/9,mode="Hybrid",evidencePolicy="frame-matched-v1",
    clipIdentity=dict(size=100,fingerprint=dict(algorithm="sampled-sha256-v1",digest=str(i)*64)),snapshots=[dict(phase="Impact",position="P7",t=1,feedback=[row])])
   archive.merge([dict(kind="review",id=str(i),created=at,payload=data)])
  with socket.socket() as sock:
   sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
  url=f"http://127.0.0.1:{port}"
  proc=subprocess.Popen([sys.executable,"-m","uvicorn","backend.main:app","--port",str(port),"--log-level","error"],cwd=ROOT,env={**os.environ,"SWING_DATA_DIR":tmp})
  try:
   for _ in range(80):
    try:
     with urlopen(url+'/api/status',timeout=1):break
    except OSError:time.sleep(.1)
   browser=pw.chromium.launch(executable_path=exe,headless=True)
   page=browser.new_page(viewport={"width":1280,"height":900});page.set_default_timeout(8000)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(url)
   page.get_by_role('navigation').get_by_role('button',name='Practice archive').click()
   archive=page.locator('.archivePanel')
   archive.locator('select[size]').first.select_option('review:9')
   archive.get_by_role('button',name='Select saved review').click()
   chart=page.locator('.trendChart')
   chart.locator('svg').first.wait_for()
   assert 'Longest run 5' in chart.inner_text()
   chart.locator('select').nth(1).select_option('5')
   chart.locator('select').first.select_option('rate')
   chart.get_by_text('First hit',exact=False).click()
   assert 'fixture5.mp4' in chart.inner_text()
   chart.locator('select').last.select_option('1')
   assert 'fixture1.mp4' in chart.inner_text()
   page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(350)
   assert chart.locator('svg').first.bounding_box()['width']<=390
   chart.get_by_role('button',name='Select this review in history').click()
   assert not errors,errors
   print("Trend chart passed on desktop and narrow Chromium views.")
   browser.close()
  finally:proc.terminate();proc.wait(timeout=10)
 return 0
if __name__=='__main__':raise SystemExit(main())
