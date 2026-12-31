"""Optional review extensions. Older archive records remain immutable."""
import math
from decimal import Decimal, ROUND_HALF_UP

def positive(v,maximum):
    return type(v) in (int,float) and 0<v<=maximum

def valid_capture(c,aspect):
    if not isinstance(c,dict) or set(c)!={"schema","device","heightCm","distanceCm","captureFps","width","height","clock","indexedFps","variableRate"}:
        return False
    if type(c["schema"]) is not int or c["schema"]!=1 or c["device"] not in ("unspecified","phone","gopro","webcam","other") or c["clock"] not in ("presentation","nominal"):
        return False
    if not all(type(c[k]) is int and 0<c[k]<=16384 for k in ("width","height")) or abs(c["width"]/c["height"]-aspect)>=1e-6:
        return False
    if c["variableRate"] is not None and type(c["variableRate"]) is not bool:return False
    if c["indexedFps"] is not None and c["variableRate"] is None:return False
    return all(c[k] is None or positive(c[k],limit) for k,limit in (("heightCm",1000),("distanceCm",10000),("captureFps",1000),("indexedFps",1000000)))

def valid_measurement(f):
    m=f["measurement"]
    if not isinstance(m,dict) or set(m)!={"value","unit"} or f["state"]=="unknown":return False
    x=m["value"]
    if type(x) not in (int,float) or not 0<=x<=60000:return False
    if f["id"] in ("head","hipdrift","stance"):
        return m["unit"]=="percent_address_torso" and f["value"]==str(math.floor(x)+int(x-math.floor(x)>=.5))+"%"
    if f["id"] not in ("shaft","arm","torso","elbow","hinge","posture","shouldertilt"):return False
    if m["unit"]!="degrees" or x>(180 if f["id"] in ("elbow","hinge") else 90):return False
    rounded=Decimal.from_float(float(x)).quantize(Decimal("0.1"),rounding=ROUND_HALF_UP)
    return f["value"]==str(rounded)+"°"

# The JSON is stored as UTF-8 bytes. Cast explicitly for SQLite JSON support.
VIEW="""
CREATE VIEW IF NOT EXISTS review_measurements_v1 AS
SELECT r.id AS review_id,r.created AS saved_utc,r.club,r.shot,
 json_extract(r.doc,'$.payload.profile.view') AS camera_view,
 json_extract(r.doc,'$.payload.profile.handed') AS handed,
 json_extract(r.doc,'$.payload.mode') AS analysis_mode,
 json_extract(r.doc,'$.payload.evidencePolicy') AS evidence_policy,
 json_extract(r.doc,'$.payload.capture.device') AS device,
 json_extract(r.doc,'$.payload.capture.heightCm') AS height_cm,
 json_extract(r.doc,'$.payload.capture.distanceCm') AS distance_cm,
 json_extract(r.doc,'$.payload.capture.captureFps') AS capture_fps,
 json_extract(r.doc,'$.payload.capture.indexedFps') AS indexed_fps,
 json_extract(r.doc,'$.payload.capture.variableRate') AS variable_rate,
 json_extract(r.doc,'$.payload.capture.width') AS width_px,
 json_extract(r.doc,'$.payload.capture.height') AS height_px,
 json_extract(r.doc,'$.payload.capture.clock') AS annotation_clock,
 json_extract(s.value,'$.position') AS position,json_extract(s.value,'$.t') AS time_s,
 json_extract(f.value,'$.id') AS metric,json_extract(f.value,'$.measurement.value') AS numeric_value,
 json_extract(f.value,'$.measurement.unit') AS unit,json_extract(f.value,'$.value') AS displayed_value,
 json_extract(f.value,'$.state') AS grade,json_extract(f.value,'$.target') AS target,
 json_extract(f.value,'$.confidence') AS confidence
FROM (SELECT id,created,club,shot,CAST(record AS TEXT) AS doc FROM records WHERE kind='review') r,
 json_each(r.doc,'$.payload.snapshots') s,json_each(s.value,'$.feedback') f
"""
