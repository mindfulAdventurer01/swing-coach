"""Repeatable local verification; explicit blocked vs failed vs not requested."""
import argparse
import importlib.metadata
import json
import platform
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def check(name,args,folder=ROOT,blocked_codes=(),timeout=180):
    start=time.monotonic()
    try:
        run=subprocess.run(args,cwd=folder,capture_output=True,text=True,timeout=timeout)
        output=run.stdout+"\n"+run.stderr
        status="passed" if run.returncode==0 else "blocked" if run.returncode in blocked_codes else "failed"
        result={"name":name,"status":status,"exit_code":run.returncode,"seconds":round(time.monotonic()-start,2)}
        if name=="frontend tests":
            count=re.search(r"^(?:#|ℹ) pass\s+(\d+)",output,re.M)
            if count:result["passed_tests"]=int(count[1])
        if name=="backend tests":
            count=re.search(r"Ran (\d+) tests?",output)
            skipped=re.search(r"skipped=(\d+)",output)
            if count:result["executed_tests"]=int(count[1]);result["skipped_tests"]=int(skipped[1]) if skipped else 0
        if status!="passed":print(output[-2500:])
        print(name+": "+status,flush=True)
        return result
    except (OSError,subprocess.TimeoutExpired) as error:
        print(name+": "+str(error),flush=True)
        return {"name":name,"status":"blocked" if isinstance(error,OSError) else "failed","reason":type(error).__name__}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--browser",action="store_true");parser.add_argument("--docker-config",action="store_true",help="Check compose configuration only; does not build or run the image");parser.add_argument("--output",type=Path,default=ROOT/"verification_report.json");args=parser.parse_args()
    npm=shutil.which("npm.cmd" if platform.system()=="Windows" else "npm") or "npm"
    results=[check("frontend build",[npm,"run","build"],ROOT/"frontend"),check("frontend tests",[npm,"test"],ROOT/"frontend"),check("backend tests",[sys.executable,"-m","unittest","discover","-s","tests","-v"])]
    results.append(check("numeric measurement round trip",[sys.executable,"scripts/check_measurements.py"]))
    results.append(check("searchable practice history round trip",[sys.executable,"scripts/check_focus_history.py"]))
    static="from fastapi.testclient import TestClient; from backend.main import app; from pathlib import Path; c=TestClient(app,base_url='http://127.0.0.1'); assert c.get('/').status_code==200; assets=list(Path('frontend/dist/assets').glob('*')); assert assets; assert all(c.get('/assets/'+p.name).status_code==200 for p in assets); assert c.get('/api/status').status_code==200"
    results.append(check("static delivery",[sys.executable,"-c",static]))
    results.append(check("synthetic benchmark",[sys.executable,"-m","backend.pose_benchmark","tests/fixtures/pose_benchmark_synthetic.json","--output","tests/fixtures/pose_benchmark_report.json"]))
    results.append(check("synthetic club benchmark",[sys.executable,"-m","backend.club_benchmark","tests/fixtures/club_benchmark_synthetic.json","--output","tests/fixtures/club_benchmark_report.json"]))
    results.append(check("browser smoke",[sys.executable,"tests/browser_smoke.py"],blocked_codes=(2,)) if args.browser else {"name":"browser smoke","status":"not_requested"})
    if args.docker_config:
        results.append(check("Docker compose config",["docker","compose","config","--quiet"]) if shutil.which("docker") else {"name":"Docker compose config","status":"blocked","reason":"Docker CLI not installed"})
    else:results.append({"name":"Docker compose config","status":"not_requested"})
    versions={}
    for pkg in ("fastapi","uvicorn","python-multipart","httpx","mediapipe","av","numpy","playwright"):
        try:versions[pkg]=importlib.metadata.version(pkg)
        except importlib.metadata.PackageNotFoundError:versions[pkg]=None
    report={"schema":1,"system":platform.system(),"architecture":platform.machine(),"python":platform.python_version(),"packages":versions,"checks":results,"not_verified":["Real golf video inference","Windows native runtime","Docker image build/runtime","iPad and Android devices","Reference validity"]}
    args.output.write_text(json.dumps(report,indent=2)+"\n")
    return 1 if any(r["status"]=="failed" for r in results) else 2 if any(r["status"]=="blocked" for r in results) else 0

if __name__=="__main__":sys.exit(main())
