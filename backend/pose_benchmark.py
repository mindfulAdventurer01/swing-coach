"""Evaluate labeled 2D pose samples; no ML or external data required.

Distances are fractions of image height, with x scaled by width/height.
Synthetic fixtures exercise measurement logic only, not tracking accuracy.
"""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path
from statistics import median, mean
from .pose_pipeline import JOINTS, finite

def require(condition, message):
    if not condition: raise ValueError(message)

def ordered(rows):
    require(isinstance(rows,list) and len(rows)<=18000,"Expected bounded frame list")
    last=-1
    for row in rows:
        require(isinstance(row,dict) and finite(row.get("t")) and row["t"]>last and 0<=row["t"]<=45,"Frame times must be finite, ascending, unique and within 45 s")
        last=row["t"]

def validate_points(points, labels=False):
    require(isinstance(points,dict) and set(points)<=set(JOINTS),"Unknown joint or invalid point mapping")
    for p in points.values():
        require(isinstance(p,dict),"Invalid point")
        if labels:
            require(isinstance(p.get("visible"),bool),"Labels must state visibility")
            if not p["visible"]:continue
        require(all(finite(p.get(k)) and (-4<=p[k]<=5) for k in ("x","y")),"Invalid point coordinate")
        if not labels:require(finite(p.get("confidence")) and 0<=p["confidence"]<=1,"Invalid prediction confidence")

def pair_times(labels,predictions,tolerance):
    """Monotonic one-to-one nearest eligible match, not interpolation."""
    j=0
    for label in labels:
        t=label["t"]
        while j<len(predictions) and predictions[j]["t"]<t-tolerance:j+=1
        if j>=len(predictions) or predictions[j]["t"]>t+tolerance:
            yield label,None;continue
        while j+1<len(predictions) and predictions[j+1]["t"]<=t+tolerance and abs(predictions[j+1]["t"]-t)<abs(predictions[j]["t"]-t):j+=1
        yield label,predictions[j]
        j+=1

def stats():
    return {"visible":0,"measured":0,"invisible":0,"false_confident":0,"errors":[]}

def report(s,threshold):
    errors=sorted(s["errors"]);v=s["visible"];m=s["measured"];i=s["invisible"]
    return {"visible_labels":v,"measured_visible":m,"abstained_visible":v-m,"coverage":m/v if v else None,
           "invisible_labels":i,"false_confident_invisible":s["false_confident"],"false_confident_rate":s["false_confident"]/i if i else None,
           "mean_error_height":mean(errors) if errors else None,"median_error_height":median(errors) if errors else None,
           "p90_error_height":errors[math.ceil(.9*len(errors))-1] if errors else None,
           "within_threshold_of_visible":sum(x<=threshold for x in errors)/v if v else None}

def evaluate(manifest,confidence=.5,tolerance_ms=20,threshold=.05):
    require(isinstance(manifest,dict) and manifest.get("schema")==1 and manifest.get("source") in ("synthetic","authorized_labeled"),"Unknown manifest/provenance")
    require(finite(confidence) and 0<=confidence<=1 and finite(tolerance_ms) and 0<=tolerance_ms<=1000 and finite(threshold) and 0<threshold<=1,"Invalid benchmark parameters")
    cases=manifest.get("cases");require(isinstance(cases,list) and 0<len(cases)<=100,"Expected 1–100 cases")
    groups=defaultdict(stats);total=stats();timings=[];label_frames=0;matched=0
    for case in cases:
        require(isinstance(case,dict),"Invalid case")
        view,shot,aspect=case.get("view"),case.get("shot"),case.get("aspect")
        require(view in ("face-on","down-the-line") and shot in ("full","three-quarter","half","pitch","chip","putt") and finite(aspect) and .1<=aspect<=10,"Invalid context")
        labels,predictions=case.get("labels"),case.get("predictions")
        ordered(labels);ordered(predictions)
        for row in labels:validate_points(row.get("joints"),True)
        for row in predictions:validate_points(row.get("pose"))
        for label,pred in pair_times(labels,predictions,tolerance_ms/1000):
            label_frames+=1
            if pred is not None:
                matched+=1;timings.append(abs(label["t"]-pred["t"])*1000)
            for joint,point in label["joints"].items():
                candidate=(pred or {}).get("pose",{}).get(joint)
                good=candidate is not None and candidate["confidence"]>=confidence
                for s in (total,groups[(view,shot,joint)]):
                    if point["visible"]:
                        s["visible"]+=1
                        if good:
                            s["measured"]+=1
                            s["errors"].append(math.hypot((candidate["x"]-point["x"])*aspect,candidate["y"]-point["y"]))
                    else:
                        s["invisible"]+=1
                        if good:s["false_confident"]+=1
    return {"schema":1,"source":manifest["source"],"case_count":len(cases),"confidence_cutoff":confidence,"timestamp_tolerance_ms":tolerance_ms,"error_threshold_height":threshold,
            "labeled_frames":label_frames,"matched_frames":matched,"mean_match_delta_ms":mean(timings) if timings else None,
            "overall":report(total,threshold),"groups":[{"view":k[0],"shot":k[1],"joint":k[2],**report(v,threshold)} for k,v in sorted(groups.items())],
            "limitations":["2D label agreement, not 3D rotation or coaching validity.","Synthetic data tests evaluator behavior only.","Greedy one-to-one timestamp association; unmatched visible labels count as abstentions."]}

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("manifest",type=Path);parser.add_argument("--output",type=Path);parser.add_argument("--confidence",type=float,default=.5);parser.add_argument("--tolerance-ms",type=float,default=20);parser.add_argument("--threshold",type=float,default=.05)
    args=parser.parse_args()
    if args.manifest.stat().st_size>32*1024*1024:parser.error("Manifest exceeds 32 MiB")
    data= evaluate(json.loads(args.manifest.read_text()),args.confidence,args.tolerance_ms,args.threshold)
    result=json.dumps(data,indent=2,allow_nan=False)+"\n"
    if args.output:args.output.write_text(result)
    else:print(result,end="")
if __name__=="__main__":main()
