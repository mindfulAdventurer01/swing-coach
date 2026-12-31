import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from launcher import bind_port,read_status,same_app,prepare_data
from backend.main import VERSION
ROOT=Path(__file__).resolve().parents[1]
class LauncherTests(unittest.TestCase):
    def test_exclusive_loopback_port_and_status_identity(self):
        with bind_port(0) as sock:
            self.assertEqual(sock.getsockname()[0],"127.0.0.1")
            with self.assertRaises(OSError):bind_port(sock.getsockname()[1])
        self.assertFalse(same_app({"app_id":"different","version":VERSION,"local_only":True},VERSION))
        self.assertTrue(same_app({"app_id":"swing-coach-local","version":VERSION,"local_only":True},VERSION))
    def test_prepares_dirs(self):
        with tempfile.TemporaryDirectory() as d:
            log=prepare_data(Path(d))
            self.assertEqual(log.name,"swing-coach.log")
            self.assertTrue(log.parent.is_dir());self.assertTrue((Path(d)/"models").is_dir())
    def test_actual_launcher_loopback_health_duplicate_and_conflict(self):
        with tempfile.TemporaryDirectory() as d:
            with bind_port(0) as sock:
                port=sock.getsockname()[1]
                conflict=subprocess.run([sys.executable,"launcher.py","--port",str(port),"--no-browser","--data-dir",d],cwd=ROOT,capture_output=True,text=True,timeout=10)
                self.assertEqual(conflict.returncode,2,conflict.stdout+conflict.stderr)
            proc=subprocess.Popen([sys.executable,"launcher.py","--port",str(port),"--no-browser","--data-dir",d],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            try:
                for i in range(60):
                    if same_app(read_status(port),VERSION):break
                    if proc.poll() is not None:break
                    time.sleep(.1)
                self.assertTrue(same_app(read_status(port),VERSION),"Launcher failed to serve local status")
                duplicate=subprocess.run([sys.executable,"launcher.py","--port",str(port),"--no-browser","--data-dir",d],cwd=ROOT,capture_output=True,text=True,timeout=10)
                self.assertEqual(duplicate.returncode,0,duplicate.stdout+duplicate.stderr)
                self.assertIn("already running",duplicate.stdout)
                self.assertTrue((Path(d)/"logs"/"swing-coach.log").is_file())
            finally:
                proc.terminate()
                try:proc.wait(timeout=8)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
