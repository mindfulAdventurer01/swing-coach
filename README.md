# Swing Coach v0.6.0

Choose or drop a video of a swing or a series of practice swings. Swing Coach analyzes it locally, saves the observations automatically and shows a short list beside the player. No setup questions or separate analysis button.

Use a steady, upright recording with one golfer. Pause briefly at setup and keep your hands, shoulders and hips visible through the finish. An H.264 MP4 is a good choice. The limits are 45 seconds and 150 MiB.

## Windows with Docker Desktop

Start Docker Desktop in Linux container mode. From the repository root in PowerShell, run the following to install the pose packages and download the MediaPipe model during the build.

```powershell
docker compose -f compose.yaml -f compose.pose.yaml up -d --build
docker compose -f compose.yaml -f compose.pose.yaml exec swing-coach python scripts/check_pose_runtime.py
```

Open [Swing Coach](http://127.0.0.1:8000) in Edge or Chrome. The second command checks the decoder and model using a generated scene. If you already have `models/pose_landmarker_full.task`, you can use `docker compose up -d --build` with the mounted model instead. Keep the same Compose project name when upgrading to reuse your data. Use the same Compose files with `down` when stopping. Adding `-v` deletes the data volume.

## Native Windows setup

Install Python 3.11 x64, Node.js 22 and FFmpeg with ffprobe on PATH. From PowerShell in the repository root, run these commands. Skip the model download if you already have it.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm ci
npm run build
cd ..
.\.venv\Scripts\python.exe download_model.py
.\.venv\Scripts\python.exe scripts/check_pose_runtime.py
.\.venv\Scripts\python.exe launcher.py
```

Use `launch-windows.bat` for subsequent starts. Rebuild the frontend after pulling changes. These are source instructions. Windows packaging is still experimental.

## Ask Coach

Open **Ask Coach** under the feedback for a new or saved swing. Ask a question such as “How can I check my posture on replay?” Press Enter or choose Send. Opening chat pauses playback. The chat stays available when collapsed and clears when you switch swings, change clips or reload.

The local text model receives your question, the selected swing’s measurements and findings, and up to three earlier exchanges. Swing Coach excludes the video, filename and rest of your library. It does not save the chat. The model cannot inspect frames and its suggestions can be wrong. Analysis and History work without Ollama.

### Docker Desktop

Start the app with the optional chat service from the repository root. The second command downloads the text model once into a persistent Docker volume.

```powershell
docker compose -f compose.yaml -f compose.pose.yaml -f compose.coach.yaml up -d --build
docker compose -f compose.yaml -f compose.pose.yaml -f compose.coach.yaml exec ollama ollama pull qwen2.5:3b
```

If you already mount the pose model through the base configuration, omit `-f compose.pose.yaml` from both commands. Keep the same project name and files for future starts. The chat service disables Ollama cloud features and has no published port. After the first download, start the existing containers offline with the same Compose files and `up -d`. If the coach reports a missing model, rerun the second command while online.

### Native Windows

Install [Ollama](https://ollama.com/download/windows) on the same computer as the native server. Set the user environment variable `OLLAMA_NO_CLOUD` to `1`, restart Ollama and run `ollama pull qwen2.5:3b` once. Leave Ollama running on its default loopback port 11434. No cloud account or API key is required.

## Themes

Use the three color dots in the header to switch palettes. Your browser remembers the choice. For a little surprise, try a putt on the welcome screen.

## Reviewing practice swings

When the app detects multiple repetitions, a single selector appears beside the feedback. Choose a swing to jump to it, or scrub the video to update the measurements. History can also show each repetition without the original video.

If one wrist is hidden, the app can follow the other. It looks for hands rising from near hip height to shoulder level and returning. The tiles show elapsed video time for that motion, time with hands high and projected torso tilt while the hands are high. These are approximate windows. A follow-through can resemble a rehearsal, and short swings that stay below shoulder height can be missed. The app does not infer ball contact from these movements.

## Reading the measurements

For a single swing with reliable setup and return estimates, the first two tiles measure elapsed video time from setup to the top and from the top until the hands return near setup height. Slow-motion exports can stretch those times. Head shift measures the change in nose position from setup to the top as a percentage of your torso length at setup. Torso tilt shows the angle from vertical at setup and again when the hands return. The app skips values it cannot estimate.

## What the bullets mean

**Posture** compares torso tilt from vertical. **Hips** compares the midpoint of your hips in the image. The hip shift tile expresses the distance between positions as a percentage of the starting torso length. Keep the camera still.

For a single swing with a clear setup, the comparison runs from setup to hand return. For rehearsals, it compares the two times your hands pass near hip height. The separate torso tile for rehearsals describes the high-hand position.

**What went well** lists positions you repeated closely. **What to improve** highlights larger changes to review. **Worth checking** covers borderline measurements or missing evidence. **Next swing** gives one practice cue, prioritizing posture, then hips, then head movement before general timing comparisons. These estimates cannot establish a swing fault, weight transfer, ball contact, or true hip and shoulder rotation.

An unclear recording gets a short filming tip. The app does not assign a score or assume a club. See [testing and limitations](VALIDATION.md).

## Local history and privacy

**History** appears after the first saved result. It reopens the notes without requiring the video. Choose the original file to watch it again. Identical bytes reuse compatible observations, even under another filename. Changing the recording, engine or model can require a new analysis.

The local server stores a filename, file fingerprint, pose samples, timing, quality and model information in `library.sqlite3`. The app generates the bullets from that entry. New imports do not retain the original video. Keep your source files. Existing saved originals and archive records are preserved.

The unencrypted library lives in the Docker volume `swing-data` or the native data folder (normally `%LOCALAPPDATA%\SwingCoach` on Windows). Stop the app before backing up the whole volume or folder. The library has a 5 GiB limit. If a save fails, the app warns you. Use trusted files and keep the server on loopback. It has no account login.

[Changelog](CHANGELOG.md) · [Development roadmap](ROADMAP.md) · [Coaching sources](docs/COACHING_REFERENCE.md) · [Reference coverage](docs/REFERENCE_COVERAGE.md)
