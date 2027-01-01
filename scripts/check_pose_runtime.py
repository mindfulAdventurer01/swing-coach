"""Check the installed runtime with the actual application code and a generated clip."""
from pathlib import Path
import sys
import tempfile
import subprocess
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.main import MODEL, analyze

def main():
    import av
    import mediapipe
    import numpy
    from mediapipe.tasks.python import vision
    print("MediaPipe",mediapipe.__version__,"PyAV",av.__version__,"NumPy",numpy.__version__,vision.PoseLandmarker.__name__)
    if not MODEL.is_file():
        print("Missing pose model. Run download_model.py or use the Docker model build.")
        return 2
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'no-person.mp4'
        subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','color=c=gray:s=320x240:r=15:d=1',
                        '-c:v','mpeg4','-pix_fmt','yuv420p',str(path)],check=True,timeout=30)
        result=analyze(path)
        if result['quality']['decoded_frames']!=15 or not result['frames'] or any(f['pose'] for f in result['frames']):
            raise RuntimeError("Unexpected output on the empty-scene control.")
        print("PASS: 15 frames decoded, model inference ran, no golfer detected.")
    return 0

if __name__=='__main__':
    sys.exit(main())
