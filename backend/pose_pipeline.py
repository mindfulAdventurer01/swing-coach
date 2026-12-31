"""Testable presentation sampling and MediaPipe observation guards.

No ML import in this module. All outputs are normalized image-space estimates.
"""
import math

JOINTS={"nose":0,"left_shoulder":11,"right_shoulder":12,"left_elbow":13,"right_elbow":14,"left_wrist":15,"right_wrist":16,"left_hip":23,"right_hip":24,"left_knee":25,"right_knee":26,"left_ankle":27,"right_ankle":28}
MAX_DURATION=45.0
MAX_FRAMES=18000

def finite(value):
    return isinstance(value,(int,float)) and not isinstance(value,bool) and math.isfinite(value)

class PresentationSampler:
    """Container-relative time; approximate fallback is always labeled.

    Samples at roughly 30/s or less, preserving selected original presentation
    times. Nonmonotonic frames are excluded rather than silently reordered.
    """
    def __init__(self, fps, origin=None, sample_hz=30):
        self.fps=float(fps) if finite(fps) and fps>0 else 30.0
        self.origin=float(origin) if finite(origin) else None
        self.approximate=self.origin is None
        self.last_seen=None
        self.last_sample=None
        self.last_ms=-1
        self.interval=1/float(sample_hz)
        self.decoded=0
        self.skipped_nonmonotonic=0
        self.sampled=0
        self.clip_time=0.0

    def consider(self, raw_time):
        i=self.decoded
        self.decoded+=1
        if self.decoded>MAX_FRAMES:
            raise ValueError("Video exceeds the supported 18,000 decoded frames.")
        if not finite(raw_time):
            self.approximate=True
            if self.origin is None:self.origin=0.0
            t=(self.last_seen+1/self.fps) if self.last_seen is not None else i/self.fps
        else:
            raw_time=float(raw_time)
            if self.origin is None:self.origin=raw_time
            t=raw_time-self.origin
        if t < -0.001 or (self.last_seen is not None and t<=self.last_seen):
            self.skipped_nonmonotonic+=1
            return None
        t=max(0.0,t)
        if t>MAX_DURATION:
            raise ValueError("Trim the swing clip to 45 seconds or less before analysis.")
        self.last_seen=t
        self.clip_time=t
        # Sub-millisecond tolerance accounts for VP timestamp rounding, not
        # missing frames. Preserve actual timestamps for downstream playback.
        if self.last_sample is not None and t-self.last_sample<self.interval-.0005:
            return None
        ms=round(t*1000)
        if ms<=self.last_ms:
            return None
        self.last_ms=ms
        self.last_sample=t
        self.sampled+=1
        return t,ms


def extract_joints(landmarks):
    if landmarks is None or len(landmarks)<=max(JOINTS.values()):
        return {}
    result={}
    for name,i in JOINTS.items():
        lm=landmarks[i]
        x,y=getattr(lm,"x",None),getattr(lm,"y",None)
        visibility,presence=getattr(lm,"visibility",None),getattr(lm,"presence",None)
        if not finite(x) or not finite(y) or not -4<=x<=5 or not -4<=y<=5:
            continue
        confidence=min(visibility,presence) if all(finite(v) and 0<=v<=1 for v in (visibility,presence)) else 0.0
        result[name]={"x":float(x),"y":float(y),"confidence":float(confidence)}
    return result


class SubjectGuard:
    """Abstain on ambiguous subjects. No attempt to identify a person.

    Once multiple poses are observed, the remainder of this clip is withheld
    unless the user re-films/crops to one person. This is deliberately more
    conservative than automatic identity reacquisition.
    """
    def __init__(self):
        self.ambiguous=False
        self.multi_frames=0
        self.withheld_frames=0
        self.empty_frames=0
        self.identity_uncertain=False
        self.identity_reason=None
        self.last_torso=None

    def observe(self, poses, t=None, aspect=1.0):
        if len(poses)>1:
            self.ambiguous=True
            self.multi_frames+=1
        if self.ambiguous or self.identity_uncertain:
            self.withheld_frames+=1
            return {}
        if not poses:
            self.empty_frames+=1
            # A prolonged loss can lead to reacquisition of another person.
            if finite(t) and self.last_torso and t-self.last_torso[0]>.35:
                self.identity_uncertain=True
                self.identity_reason="prolonged torso loss"
                self.withheld_frames+=1
            return {}
        joints=extract_joints(poses[0])
        # Only high-score, in-frame bilateral torso points can support continuity.
        keys=("left_shoulder","right_shoulder","left_hip","right_hip")
        torso=[joints.get(k) for k in keys]
        reliable=all(p and p["confidence"]>=.65 and 0<=p["x"]<=1 and 0<=p["y"]<=1 for p in torso)
        if finite(t) and finite(aspect) and aspect>0:
            if reliable:
                cx=sum(p["x"] for p in torso)/4*aspect
                cy=sum(p["y"] for p in torso)/4
                scale=math.hypot((torso[0]["x"]+torso[1]["x"]-torso[2]["x"]-torso[3]["x"])*aspect/2,(torso[0]["y"]+torso[1]["y"]-torso[2]["y"]-torso[3]["y"])/2)
                if scale>.035:
                    if self.last_torso:
                        last_t,x,y,last_scale=self.last_torso
                        if t-last_t>.35:
                            self.identity_uncertain=True
                            self.identity_reason="prolonged torso loss"
                        elif math.hypot(cx-x,cy-y)>max(.20,1.5*last_scale):
                            self.identity_uncertain=True
                            self.identity_reason="large torso position discontinuity"
                    if not self.identity_uncertain:
                        self.last_torso=(t,cx,cy,scale)
            elif self.last_torso and t-self.last_torso[0]>.35:
                self.identity_uncertain=True
                self.identity_reason="prolonged torso loss"
        if self.identity_uncertain:
            self.withheld_frames+=1
            return {}
        return joints
