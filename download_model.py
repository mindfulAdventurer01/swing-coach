"""Optional setup; downloads from Google's public MediaPipe model distribution."""
from pathlib import Path
from urllib.request import urlretrieve
target=Path(__file__).resolve().parent/'models'/'pose_landmarker_full.task'
url='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task'
target.parent.mkdir(exist_ok=True)
tmp=target.with_suffix('.part')
try:
    urlretrieve(url,tmp)
    if tmp.stat().st_size<100000: raise RuntimeError("Downloaded file is unexpectedly small.")
    tmp.replace(target)
    print("Model saved:",target)
finally:
    tmp.unlink(missing_ok=True)
