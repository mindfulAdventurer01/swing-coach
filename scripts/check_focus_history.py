"""Exercise the same session objects consumed by the browser and SQLite archive."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from backend.archive import Archive

def node(code,data=None):
    return subprocess.check_output(["node","--input-type=module","-e",code],
                                   cwd=ROOT/"frontend",input=json.dumps(data).encode())

def main():
    record=json.loads(node("""
import {defaultProfile} from './.test/coaching.js';
import {checkpointsReviewed} from './.test/review.js';
import {validArchiveRecord} from './.test/archive.js';
import {createPracticeFocus,rehearseFocus,completeFocus} from './.test/practiceFocus.js';
const profile={...defaultProfile(),enabled:true,headMax:.12};
const p=(x,y)=>({x,y,confidence:.93});
const clip=name=>({name,size:2345});
const review=x=>({profile,evidencePolicy:'frame-matched-v1',mode:'Manual',aspect:1,snapshots:checkpointsReviewed({Address:0,Top:.5,Impact:1},t=>({
 nose:p(t?x:.5,.1),left_shoulder:p(.3,.3),right_shoulder:p(.7,.3),left_hip:p(.4,.6),right_hip:p(.6,.6)
}),profile,1,{})});
const created='2026-12-31T12:00:00Z';
let f=createPracticeFocus(review(.65),clip('original.mp4'),'Top','P4','head','test',created);
f=rehearseFocus(f,'quiet takeaway');
f=completeFocus(f,review(.58),clip('second.mp4'),'thin strike',created,{strike:'Thin',carry:82,goal:100});
f=completeFocus(f,review(.51),clip('third.mp4'),'clean contact',created,{strike:'Solid',carry:98,goal:100});
const record={kind:'workspace',id:'demo',created,payload:{schema:1,focus:f,references:{schema:2,profiles:{}}}};
if(!f||!validArchiveRecord(record))throw Error('Invalid workspace');
console.log(JSON.stringify(record));
"""))
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'source.db'
        Archive(path).merge([record])
        src=Archive(path)
        backup=json.loads(json.dumps(src.backup()))
        opts=dict(scope="all",phrase=False,aliases=True,kind="workspace",query="7i takeaway clean")
        assert len(src.search(opts)["results"])==1
        assert src.delete("workspace","demo") and not src.search(opts)["results"]
        restored=Archive(Path(tmp)/'restored.db')
        restored.restore(backup)
        result=restored.search(opts)
        assert result["results"][0]["id"]=="demo"
        node("""
import fs from 'node:fs';
import {readFocusHistory,focusTrend} from './.test/focusHistory.js';
import {progressText} from './.test/practiceFocus.js';
const rows=readFocusHistory(JSON.parse(fs.readFileSync(0,'utf8')));
const f=rows[0].focus,stats=focusTrend(rows,f).totals;
if(stats.count!==2||stats.hits!==1||stats.solid!==1||!progressText(f).includes('10 yd mean'))throw Error('History changed');
""",restored.focuses())
        print(result["engine"],"matched the saved and restored two-retest practice history.")
if __name__=="__main__":main()
