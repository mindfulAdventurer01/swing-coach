"""Run after npm test. Pass actual frontend review JSON through the SQLite store."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from backend.archive import Archive

def main():
    script="""
import {defaultProfile} from './.test/coaching.js';
import {checkpointsReviewed,validReview} from './.test/review.js';
import {reviewRecord} from './.test/archive.js';
const p=(x,y)=>({x,y,confidence:.94});
const pose=t=>({nose:p(.4+t*.010123,.1),left_shoulder:p(.28,.24),right_shoulder:p(.6,.225),left_hip:p(.31+t*.02,.55),right_hip:p(.57,.56),left_ankle:p(.26,.9),right_ankle:p(.65,.91),left_elbow:p(.39,.37),left_wrist:p(.445,.485),grip:p(.46,.51),clubhead:p(.72,.859)});
const profile=defaultProfile('7-iron','Full swing','Face-on','Right');
const capture={schema:1,device:'gopro',width:1920,height:1080,heightCm:110,distanceCm:320,captureFps:120,indexedFps:29.97,variableRate:true,clock:'presentation'};
const r={id:'synthetic',created:'2026-12-31T12:00:00Z',profile,videoName:'generated.mp4',aspect:16/9,mode:'Manual',evidencePolicy:'frame-matched-v1',capture,snapshots:checkpointsReviewed({Address:0,Top:.75,Impact:1},pose,profile,16/9,{})};
if(!validReview(r))throw Error('Review rejected by frontend');
console.log(JSON.stringify(reviewRecord(r)));
"""
    record=json.loads(subprocess.check_output(["node","--input-type=module","-e",script],cwd=ROOT/"frontend"))
    expected={(s["position"],f["id"]):f["measurement"]["value"] for s in record["payload"]["snapshots"] for f in s["feedback"] if "measurement" in f}
    assert len({metric for _,metric in expected})==10
    with tempfile.TemporaryDirectory() as tmp:
        src=Archive(Path(tmp)/'source.db')
        src.merge([record])
        restored=Archive(Path(tmp)/'restored.db')
        restored.restore(json.loads(json.dumps(src.backup())))
        with restored.connect() as db:
            rows=db.execute("SELECT position,metric,numeric_value FROM review_measurements_v1 WHERE numeric_value IS NOT NULL AND device='gopro' AND indexed_fps=29.97 AND capture_fps=120").fetchall()
        assert {(p,m):v for p,m,v in rows}==expected
        assert restored.get("review","synthetic")==record
        print(len(rows),"measurements across 10 metrics survived the frontend, SQLite and backup round trip.")
if __name__=="__main__":main()
