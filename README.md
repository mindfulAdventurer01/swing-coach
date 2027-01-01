# Swing Coach v0.6.0

Swing Coach opens in **ChatGPT import** mode. Select **Choose video** to match saved feedback or generate a prompt for a new review. Choosing a clip in manual mode computes its fingerprint in your browser. Opening Draw uses the local server for frame timing.

1. Click **Copy prompt**. Attach the original video in ChatGPT and paste the prompt with any details about your club, handedness and swing length.
2. Save the returned JSON to [swing_directory](swing_directory/README.md) at the project root, or click **Import ChatGPT JSON** to copy it there. ChatGPT downloads need this one manual step. No API key is required.
3. The app scans on startup and every five seconds. Allow about ten seconds for the page to update. Matching feedback opens beside the video. Other reports appear under **History**, even without a video. Select a swing to see its feedback and measurements.

The folder is mounted by Compose and excluded from Git and Docker builds except for the tracked instructions in Git. Native servers can override the folder with `SWING_DIRECTORY`. Back up your reports separately. The [inbox instructions](swing_directory/README.md) cover the JSON format, corrections and deduplication.

## Draw on a video

Choose a video and click **Draw** beneath it. No report or pose model is required. To check head movement, pause at setup, choose **Circle**, drag from the center of your head to the edge, and press **Play**. The circle stays fixed as you move.

- Use **Entire video** for a reference throughout playback. **Current frame** isolates a single position. **Current swing** appears for multi-swing reviews and uses the swing boundaries available when you draw.
- Drag to draw a line, arrow, box, circle or freehand stroke. Tap for a horizontal or vertical guide or a text note. For parallel lines, tap both ends of the first line, then the start of the second. For an angle, tap an endpoint, the vertex, then the other endpoint. Angles describe the camera image and cannot establish true 3D rotation.
- Choose **Select / move** to drag a shape, adjust its handles or change its color, width or visibility. Delete removes the selection. Undo also restores a cleared drawing layer. Press Escape to cancel an unfinished shape.
- Use the frame buttons or the left and right arrow keys while the drawing area has focus. The first time Draw opens, the app sends the clip to its local FFprobe endpoint for temporary frame indexing. Until indexing succeeds, steps and single-frame visibility use an approximate 30 fps clock. No paid service is involved.
- Zoom in and drag with **Pan**, then choose a drawing tool. Use **Full screen** inside Draw to keep the overlay visible. A browser's video-only fullscreen control can hide overlays.
- **Done** closes the tools and leaves your guides visible. **Hide drawings** temporarily hides them. Drawings live only in the open player. Selecting a file again, opening a History entry or reloading clears them. They are never added to the video, JSON report or database.

## Other analysis modes

**Offline** runs pose analysis automatically when you choose a video. It needs the pose model. Results are stored separately from imported reports.

**OpenAI API · paid** requires a server-side `OPENAI_API_KEY` and an explicit **Send frames** click for each new clip. Set the key in the server environment outside the repo. With Docker, add `-f compose.online.yaml` after your other Compose files before `up`. Keep the server on loopback. Anyone with local API access could initiate a charge. The default Compose configuration excludes the key.

The paid option sends timestamped stills to GPT-5.4 mini at roughly four frames per second, omitting audio and the filename. It may miss fast motion or entire swings. A cached result for the same bytes is reused. An unsuccessful response can still incur charges. The app never automatically switches to paid analysis.

Use a steady, upright recording with one golfer. Pause briefly at setup and keep your hands, shoulders and hips visible through the finish. An H.264 MP4 is a good choice. The limits are 45 seconds and 150 MiB.

## Windows with Docker Desktop

Start Docker Desktop in Linux container mode. For manual import alone, run `docker compose up -d --build` from the repository root in PowerShell and open [Swing Coach](http://127.0.0.1:8000). Manual reports work without a pose model.

To include offline pose detection, use the following commands to download the MediaPipe model during the build and check the runtime.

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

## Reviewing offline practice swings

When the app detects multiple repetitions, a single selector appears beside the feedback. Choose a swing to jump to it, or scrub the video to update the measurements. History can also show each repetition without the original video.

If one wrist is hidden, the app can follow the other. It looks for hands rising from near hip height to shoulder level and returning. The tiles show elapsed video time for that motion, time with hands high and projected torso tilt while the hands are high. These are approximate windows. A follow-through can resemble a rehearsal, and short swings that stay below shoulder height can be missed. The app does not infer ball contact from these movements.

## Reading offline measurements

For a single swing with reliable setup and return estimates, the first two tiles measure elapsed video time from setup to the top and from the top until the hands return near setup height. Slow-motion exports can stretch those times. Head shift measures the change in nose position from setup to the top as a percentage of your torso length at setup. Torso tilt shows the angle from vertical at setup and again when the hands return. The app skips values it cannot estimate.

## What the offline bullets mean

**Posture** compares torso tilt from vertical. **Hips** compares the midpoint of your hips in the image. The hip shift tile expresses the distance between positions as a percentage of the starting torso length. Keep the camera still.

For a single swing with a clear setup, the comparison runs from setup to hand return. For rehearsals, it compares the two times your hands pass near hip height. The separate torso tile for rehearsals describes the high-hand position.

**What went well** lists positions you repeated closely. **What to improve** highlights larger changes to review. **Worth checking** covers borderline measurements or missing evidence. **Next swing** gives one practice cue, prioritizing posture, then hips, then head movement before general timing comparisons. These estimates cannot establish a swing fault, weight transfer, ball contact, or true hip and shoulder rotation.

An unclear recording gets a short filming tip. The app does not assign a score or assume a club. See [testing and limitations](VALIDATION.md).

## Local history and privacy

**History** appears after the first saved result. It reopens the notes without requiring the video. Choose the original file to watch it again. Identical bytes reuse compatible observations, even under another filename. Changing the recording, engine or model can require a new analysis.

Imported and online reviews are stored as structured reports in the same SQLite database. For offline analysis, the local server stores a filename, file fingerprint, pose samples, timing, quality and model information in `library.sqlite3`. The app generates the bullets from that entry. New imports do not retain the original video. Keep your source files. Existing saved originals and archive records are preserved.

The unencrypted library lives in the Docker volume `swing-data` or the native data folder (normally `%LOCALAPPDATA%\SwingCoach` on Windows). Stop the app before backing up the whole volume or folder. The library has a 5 GiB limit. If a save fails, the app warns you. Use trusted files and keep the server on loopback. It has no account login.

[Changelog](CHANGELOG.md) · [Development roadmap](ROADMAP.md) · [Coaching sources](docs/COACHING_REFERENCE.md) · [Reference coverage](docs/REFERENCE_COVERAGE.md)
