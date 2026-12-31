"""Start Swing Coach on loopback, then open the browser after health readiness.

Source execution and future Windows onedir bundles share a fixed origin by
default, preserving browser-local history. No auto-start on other interfaces.
"""
import argparse
import copy
import json
import logging
import os
import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.request import ProxyHandler,build_opener

APP_ID="swing-coach-local"
ROOT=Path(getattr(sys,"_MEIPASS",Path(__file__).resolve().parent))
DEFAULT_PORT=8000

def default_data_dir():
    return Path(os.environ.get("SWING_DATA_DIR") or Path(os.environ.get("LOCALAPPDATA",Path.home()/".local"/"state"))/"SwingCoach")

def read_status(port,timeout=.5):
    try:
        # Explicit loopback bypass of system proxies.
        opener=build_opener(ProxyHandler({}))
        with opener.open(f"http://127.0.0.1:{port}/api/status",timeout=timeout) as r:
            if r.status!=200:return None
            return json.loads(r.read(8192))
    except (OSError,ValueError):return None

def same_app(status,version):
    return isinstance(status,dict) and status.get("app_id")==APP_ID and status.get("version")==version and status.get("local_only") is True

def bind_port(port):
    sock=socket.socket(socket.AF_INET,socket.SOCK_STREAM)
    try:
        if sys.platform=="win32" and hasattr(socket,"SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET,socket.SO_EXCLUSIVEADDRUSE,1)
        elif sys.platform!="win32":sock.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
        sock.bind(("127.0.0.1",port));sock.listen(128)
        return sock
    except OSError:
        sock.close();raise

def prepare_data(directory):
    directory.mkdir(parents=True,exist_ok=True)
    (directory/"models").mkdir(exist_ok=True)
    (directory/"logs").mkdir(exist_ok=True)
    return directory/"logs"/"swing-coach.log"

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=DEFAULT_PORT)
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--data-dir",type=Path,default=default_data_dir(),help="Local archive, logs and optional models")
    args=parser.parse_args(argv)
    if not 1024<=args.port<=65535:parser.error("Choose a port between 1024 and 65535.")
    if not (ROOT/"frontend"/"dist"/"index.html").is_file():
        print("Compiled web application is missing. Build frontend first.",file=sys.stderr);return 1
    try:log_path=prepare_data(args.data_dir)
    except OSError as e:
        print("Cannot prepare local app data: "+str(e),file=sys.stderr);return 1
    os.environ["SWING_DATA_DIR"]=str(args.data_dir.resolve())
    external_model=args.data_dir/"models"/"pose_landmarker_full.task"
    if "SWING_POSE_MODEL" not in os.environ and (getattr(sys,"frozen",False) or external_model.is_file()):
        os.environ["SWING_POSE_MODEL"]=str(external_model)
    try:
        import uvicorn
        from backend.main import VERSION,app
    except ImportError as e:
        print("Missing app dependencies. See README setup instructions: "+str(e),file=sys.stderr);return 1
    url=f"http://127.0.0.1:{args.port}"
    try:sock=bind_port(args.port)
    except OSError:
        status=read_status(args.port)
        if same_app(status,VERSION):
            print("Swing Coach is already running at "+url)
            if not args.no_browser:webbrowser.open(url)
            return 0
        print(f"Port {args.port} is occupied by another service or app version. Stop it or explicitly choose --port (a different browser-storage origin).",file=sys.stderr);return 2
    log_config=copy.deepcopy(uvicorn.config.LOGGING_CONFIG)
    log_config["handlers"]["localfile"]={"class":"logging.handlers.RotatingFileHandler","filename":str(log_path),"maxBytes":2*1024*1024,"backupCount":2,"encoding":"utf-8","formatter":"default"}
    log_config["loggers"]["uvicorn"]["handlers"].append("localfile")
    config=uvicorn.Config(app,host="127.0.0.1",port=args.port,loop="asyncio",http="h11",ws="none",access_log=False,log_config=log_config)
    server=uvicorn.Server(config)
    stopped=threading.Event()
    def ready():
        for _ in range(100):
            if stopped.is_set():return
            if server.started and same_app(read_status(args.port),VERSION):
                print("Swing Coach ready at "+url+" — Ctrl+C to shut down.",flush=True)
                if not args.no_browser:
                    try:webbrowser.open(url)
                    except Exception:logging.getLogger("uvicorn").warning("Browser launch unavailable. Open %s manually.",url)
                return
            stopped.wait(.15)
        logging.getLogger("uvicorn").error("Local startup health check did not complete.")
    waiter=threading.Thread(target=ready,daemon=True);waiter.start()
    try:
        server.run(sockets=[sock])
        return 0 if server.started else 1
    finally:
        stopped.set();sock.close();waiter.join(timeout=1)

if __name__=="__main__":raise SystemExit(main())
