"""Evaluate timestamp-aligned projected club endpoints against independent labels.

Synthetic fixtures test the evaluator, not club perception accuracy.
A shaft ridge candidate is not a clubhead prediction and must not be submitted
as one. Use independently labeled, consented footage for field evaluation.
"""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path
from statistics import mean, median
from .club_capture import match_timestamp

ENDPOINTS=("grip","clubhead")
METHODS=("seeded-patch","independent-detector","manual")
def finite(x):
    return not isinstance(x,bool) and isinstance(x,(float,int)) and math.isfinite(x)
def require(ok,reason):
    if not ok:raise ValueError(reason)
def time_rows(rows):
    require(isinstance(rows,list) and 0<=len(rows)<=18000,"Invalid frame list")
    times=[]
    for r in rows:
        require(isinstance(r,dict) and finite(r.get("t")) and 0<=r["t"]<=45 and (not times or r["t"]>times[-1]),"Frame timestamps must be unique and ascending")
        times.append(r["t"])
    return times
def point(p,label):
    require(isinstance(p,dict),"Invalid endpoint")
    if label:
        require(p.get("visibility") in ("visible","occluded","absent"),"Label visibility required")
        if p["visibility"]!="visible":return
    require(all(finite(p.get(k)) and 0<=p[k]<=1 for k in ("x","y")),"Visible endpoint coordinates must lie in the image")
    if not label:require(finite(p.get("confidence")) and 0<=p["confidence"]<=1,"Prediction score required")
def init():
    return {"frames":0,"matched":0,"pair_visible":0,"pair_measured":0,"negative":0,"false_on_negative":0,"occluded":0,"false_on_occluded":0,
            "endpoints":{j:{"visible":0,"measured":0,"errors":[]} for j in ENDPOINTS},"angles":[],"reversals":0}
def angle(a,b,aspect):
    dx=(b["x"]-a["x"])*aspect;dy=b["y"]-a["y"]
    return math.degrees(math.atan2(dy,dx)) if math.hypot(dx,dy)>.01 else None
def errstats(x):
    s=sorted(x)
    return {"count":len(s),"mean":mean(s) if s else None,"median":median(s) if s else None,"p90":s[math.ceil(.9*len(s))-1] if s else None}
def report(s):
    endpoint={}
    for j,m in s["endpoints"].items():
        endpoint[j]={"visible":m["visible"],"measured":m["measured"],"abstained":m["visible"]-m["measured"],"coverage":m["measured"]/m["visible"] if m["visible"] else None,"error_image_height":errstats(m["errors"])}
    return {"frames":s["frames"],"timestamp_matched":s["matched"],"both_visible":s["pair_visible"],"both_measured_on_visible_pairs":s["pair_measured"],
            "pair_coverage":s["pair_measured"]/s["pair_visible"] if s["pair_visible"] else None,"endpoints":endpoint,
            "directed_shaft_angle_error_degrees":errstats(s["angles"]),"endpoint_direction_reversals_over_90_degrees":s["reversals"],
            "no_club_frames":s["negative"],"no_club_false_detections":s["false_on_negative"],"no_club_false_rate":s["false_on_negative"]/s["negative"] if s["negative"] else None,
            "occluded_endpoints":s["occluded"],"predicted_occluded_endpoints":s["false_on_occluded"]}
def evaluate(manifest,cutoff=.8):
    require(isinstance(manifest,dict) and manifest.get("schema")==1 and manifest.get("source") in ("synthetic","authorized_labeled"),"Unknown manifest provenance")
    require(finite(cutoff) and 0<=cutoff<=1,"Invalid score cutoff")
    cases=manifest.get("cases");require(isinstance(cases,list) and 0<len(cases)<=100,"Expected 1–100 cases")
    groups=defaultdict(init);unmatched=0;duplicate_predictions=0
    for case in cases:
        require(isinstance(case,dict),"Invalid case")
        method,view,shot,aspect=case.get("method"),case.get("view"),case.get("shot"),case.get("aspect")
        require(method in METHODS and view in ("face-on","down-the-line") and shot in ("full","three-quarter","half","pitch","chip","punch") and finite(aspect) and .05<=aspect<=20,"Invalid benchmark context")
        labels,preds=case.get("labels"),case.get("predictions")
        times=time_rows(labels);time_rows(preds)
        require(len(times)>0,"Labels required")
        for row in labels:
            require(isinstance(row.get("club_present"),bool) and isinstance(row.get("points"),dict) and set(row["points"])==set(ENDPOINTS),"Both endpoint visibility labels and club presence required")
            for p in row["points"].values():point(p,True)
            require(row["club_present"]==any(p["visibility"]!="absent" for p in row["points"].values()),"Club presence conflicts with endpoint labels")
        mapped={};ambiguous=set()
        for row in preds:
            require(isinstance(row.get("points"),dict) and set(row["points"])<=set(ENDPOINTS),"Invalid predicted endpoints")
            for p in row["points"].values():point(p,False)
            i=match_timestamp(times,row["t"])
            if i is None:unmatched+=1;continue
            if i in mapped or i in ambiguous:
                duplicate_predictions+=1;ambiguous.add(i);mapped.pop(i,None);continue
            mapped[i]=row
        s=groups[(method,view,shot)]
        for i,label in enumerate(labels):
            pred=mapped.get(i);s["frames"]+=1;s["matched"]+=int(pred is not None)
            l=label["points"];p={j:v for j,v in (pred or {}).get("points",{}).items() if v["confidence"]>=cutoff}
            if not label["club_present"]:
                s["negative"]+=1;s["false_on_negative"]+=int(bool(p))
            both=all(l[j]["visibility"]=="visible" for j in ENDPOINTS)
            s["pair_visible"]+=int(both)
            for j in ENDPOINTS:
                lp=l[j];ep=s["endpoints"][j]
                if lp["visibility"]=="occluded":
                    s["occluded"]+=1;s["false_on_occluded"]+=int(j in p)
                if lp["visibility"]!="visible":continue
                ep["visible"]+=1
                if j in p:
                    ep["measured"]+=1;ep["errors"].append(math.hypot((p[j]["x"]-lp["x"])*aspect,p[j]["y"]-lp["y"]))
            if both and all(j in p for j in ENDPOINTS):
                a=angle(l["grip"],l["clubhead"],aspect);b=angle(p["grip"],p["clubhead"],aspect)
                if a is not None and b is not None:
                    error=abs((b-a+180)%360-180);s["pair_measured"]+=1;s["angles"].append(error);s["reversals"]+=int(error>90)
    return {"schema":1,"source":manifest["source"],"score_cutoff":cutoff,"case_count":len(cases),"unmatched_predictions_unscored":unmatched,"ambiguous_duplicate_predictions":duplicate_predictions,
            "groups":[{"method":k[0],"view":k[1],"shot":k[2],**report(v)} for k,v in sorted(groups.items())],
            "limitations":["Synthetic input is an evaluator check, not accuracy evidence.","Label times must be actual decoded times; matches use 0.5 ms or tighter adjacent label spacing.","Unmatched predictions outside labeled timestamps are unscored; use explicit no-club negative labels.","Ridge candidates cannot be used as detected clubheads. This evaluates 2D endpoints, not clubface or 3D rotation."]}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("manifest",type=Path);p.add_argument("--output",type=Path);p.add_argument("--cutoff",type=float,default=.8);a=p.parse_args()
    if a.manifest.stat().st_size>32*1024*1024:p.error("Manifest exceeds 32 MiB")
    result=json.dumps(evaluate(json.loads(a.manifest.read_text()),a.cutoff),indent=2,allow_nan=False)+"\n"
    if a.output:a.output.write_text(result)
    else:print(result,end="")
if __name__=="__main__":main()
