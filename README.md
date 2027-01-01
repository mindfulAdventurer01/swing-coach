# Swing Coach v0.5.25 — Windows-first local prototype

An original, coaching-first golf swing analysis application. No cloud account is required to use the app once dependencies and the optional pose model are installed.

[Release history](CHANGELOG.md) · [Testing and limitations](VALIDATION.md) · [Roadmap](ROADMAP.md) · [Coaching sources](docs/COACHING_REFERENCE.md) · [Reference coverage](docs/REFERENCE_COVERAGE.md)

## Appearance

Choose **Themes** in the header. Try Fairway (the green default), Coastal Links, Heather, Azalea or Clubhouse. Selecting a card changes the interface immediately. **Done** or Escape closes the picker. **Restore green** returns to Fairway. The browser saves the preference locally when storage is available.

The palette leaves your video, drawing colors, grade indicators and exported sessions unchanged. A small surprise awaits on the practice green before you load a video. The putting animation respects reduced-motion settings.

## Video studio

1. Choose the club, shot, camera angle and handedness. Import or record one swing.
2. Open **Swing coach** for a short summary. When tracking suggests a complete sequence, you can preview the results immediately. Use **Use practice targets** to opt in to grading or **Practice targets** to customize the ranges. The summary lists up to two on-target observations and two corrections. Without applicable targets it reports measurements only.
3. Open **Checkpoints** to review estimated positions. Confirm or mark Address, Top and Impact before saving a review. Estimated positions stay out of saved scores and history.
4. Open **Drawing tools** to place landmarks, draw, read frame timestamps or inspect tracking evidence. Switch to Hybrid or Manual for editing.

Collapse the left navigation to give the player more space. On smaller screens swipe the top navigation horizontally. **Full review** contains coaching detail, history and review saving. **Compare** opens side-by-side playback. **Practice archive** holds trends, backups and practice sets. **Session & export** restores a session or creates a movie. **Diagnostics** contains local setup and multi-video benchmarking.

## Tracking a new swing

**Track new videos automatically** is on by default. Hybrid and Automatic modes check the local library before starting a new analysis. Identical bytes reuse compatible results, even with a new filename. Turning tracking off still allows cache reuse. Manual mode skips both. Use an original, upright clip up to 150 MiB and 45 seconds long.

## Video library

1. Import a swing. A successful analysis stores the filename, full-file SHA-256 fingerprint, pose samples, quality and timing metadata, engine revision and model identity. The browser computes the fingerprint before sending any video for analysis. A match fetches the observations directly. A trimmed or re-encoded clip has a different fingerprint.
2. To reopen without selecting the source file again, enable **Keep originals on new analyses** before analyzing. This optional preference persists in this browser. A new run can store the original, including audio, using the same local request. For a previously analyzed clip, use **Video library → Save original to library**. Then choose **Open video** whenever you want to replay it. Keep your own originals and save unfinished edits before switching clips.
3. Use **Reanalyze** to bypass the cache and replace the result. A different engine revision or installed model prompts you to reanalyze. A missing model does not prevent replay of compatible stored results. The library keeps one latest result per exact file. Videos analyzed before v0.5.25 need one new analysis to populate this library.
4. **Video library → Manage** deletes the stored video, its analysis, or both. Deletion leaves your external files and separate archive records intact. The open tab can still hold the loaded clip until you switch clips or reload. Turning retention off leaves existing originals untouched.
5. Manual edits, club tracking, confirmed checkpoints and target settings belong to **Practice archive → Save current session**. Save reviews separately for history. The automatic cache covers the body analysis used to recompute measurements. It does not restore a previous editing session.

The library uses a separate, unencrypted `library.sqlite3` under the app data directory (Docker volume `swing-data`). It shows disk usage and limits video plus analysis payloads to 5 GiB, with a 32 MiB limit per analysis. It never evicts your originals automatically. If a save fails, review the warning, free space and try again. Practice archive JSON backups exclude the library. Stop the app and back up the whole data directory or Docker volume before removing it. Protect this directory as you would your original footage.

Watch progress above the video or cancel there. If setup is incomplete, follow the model or package guidance in **Coaching review**. After fixing setup, use **Recheck pose setup** and **Analyze this clip**. A failed or cancelled job waits for an explicit retry.

Follow **Review suggestions** to inspect candidate checkpoints. Confirm Address or mark your setup frame to establish the baseline. Expand **Unavailable measurements** for missing landmarks and camera restrictions. Practice targets remain opt-in. Tracking does not establish true 3D rotation or automatically locate the clubhead.

## Explore measurement history

Open **Practice archive → Matched practice trend** and select a saved review to set the context. The chart appears with three distinct fingerprinted clips for the same measurement, checkpoint and target. Use the save-date filters to choose a period. Select full archive history to include older reviews.

Points are shown in save order, equally spaced. The green region uses rounded target labels when recognized. Saved grades use the original measurement precision. A gray point is measurement-only. Use the slider to zoom, then select a point or use Inspect swing. Selecting its review opens saved metadata in history. Original video remains on your device.

Choose a window of 3, 5 or 10 observations. The mean includes measured observations. Rolling hit rates require a fully graded window. First hit, longest streak and best window refer to the current selection only. Ties use the earliest occurrence. The practice cue compares two non-overlapping windows when there is enough data. These figures describe saved practice records and cannot establish that a drill caused improvement.

The frontend loads Apache ECharts 6.1.0 from the bundled assets on demand. Charting does not require a CDN. See licenses/ for ECharts, zrender and tslib notices.

## Save, search and recover your practice history

1. Save the last retest, including any optional strike, carry and feel notes. **Archive and finish** writes a snapshot of your active focus, saved retests and reference library to SQLite before it clears the active copy. Unsaved form entries are excluded. Use **Discard focus** only to abandon the current copy. Existing archived snapshots remain.
2. Under **Practice archive → Search notes and coaching history**, try `7i takeaway`, `DTL posture` or `thin`. Use **All indexed text** to combine a club or view with notes. Choose **Notes and shot logs** for your own practice text and strike labels, or **Coaching and grades** for checkpoint feedback. Session search covers metadata only. Unarchived browser notes stay out of results.
3. All search terms must occur in the same record. Words of three or more characters match prefixes. Exact phrase uses consecutive words in order and disables abbreviations. The abbreviation option expands DTL, FO, 3i–9i, PW, GW, SW and LW. Search uses words and phrases, so similar diagnoses are not merged. Search accepts up to 16 words and 160 characters.
4. Select a result to select its archive record. A focus match opens a read-only progress preview. **Load focus history** also works without searching. Select a saved snapshot to see matching sets. Use **Export selected progress** for a readable text summary. The chart groups by snapshot date, uses the newest saved copy per matching focus, and counts each identified retest clip once. A sampled fingerprint can miss re-encoded duplicates. Older records fall back to filename and size.
5. Check the on-target counts alongside solid strikes. The next practice cue uses your newest comparable set. A highlight indicates that the selected band was met. It cannot establish what caused a change or whether contact improved.

### Privacy, troubleshooting and recovery

- Active work is saved in this browser. Archive the focus before clearing browser data. A local archive backup includes notes and saved references. Keep exported files private. The original video is separate.
- On Windows the default database is `%LOCALAPPDATA%/SwingCoach/archive.sqlite3`. Docker Compose stores it on the swing-data volume. An explicit SWING_DATA_DIR overrides the normal location. Export a backup before removing a volume, changing installations or deleting archive records.
- If archiving fails, keep the active focus open. Check archive capacity, disk space and permissions. Export progress, then retry after resolving the issue. If the active copy changed while saving, the snapshot is retained and the edited focus remains active.
- To recover, use **Merge backup**. Identical records are skipped and conflicting IDs abort the merge. Inspect a snapshot before selecting **Restore focus & references**, which replaces both active items. Saving a separate workspace copy first preserves current work.
- **Clear displayed history** clears the search results and preview. To remove stored data, use the archive's **Delete record** action. Other snapshots, earlier practice revisions, downloaded backups and browser copies remain separate. Deletion is logical and does not promise forensic erasure.
- No external search server is required. Search builds an in-memory SQLite FTS5 index on demand from the bounded archive and closes it after each request. A basic word search is available when FTS5 is missing. Search latency at maximum capacity still needs measurement. There is no automatic export to Grafana or Elasticsearch.

## Find a recurring practice priority

1. Select your club, shot, view and practice bands. Keep camera setup and tracking mode consistent. Confirm the checkpoints and save a review of each recording.
2. On another recording, check **Patterns across swings**. The app looks at the current clip and up to five recent comparable recordings. It uses sampled fingerprints when both clips have them and falls back to filenames otherwise. Only graded numeric observations with the same target and checkpoint count toward a pattern. Missing measurements stay out of the denominator.
3. **Top practice priorities** shows up to two different metrics. Repeated misses on one side rank first, isolated flags next and mixed directions last. Within a group, stronger flags precede milder ones, then repeat count and earlier checkpoint break ties. This is a practice order, not an estimate of impact on ball flight. An on-target checkpoint after two same-side misses earns a positive note.
4. Choose one focus. Repeated misses get a transfer rehearsal. Alternating misses prompt a setup and consistency check. The saved focus retains its drill when another clip loads. Mark the rehearsal complete, then load a different recording and confirm the same checkpoint. Save up to 20 retests in one focus.

Above and below refer to the projected measurement relative to your selected band. They do not reveal the physical cause of a miss. A sampled fingerprint cannot identify re-encoded copies, and two unrelated older files with the same name can be grouped together. Use distinct recordings and consistent framing.

## Track a practice set

Keep your club, shot, handedness, camera, tracking mode and targets consistent. Each retest compares to the original baseline. A sampled clip fingerprint helps detect renamed duplicates. When a fingerprint is unavailable, matching filename and size indicate a possible repeat.

For example, suppose the target is 35°–45°. An original value of 60° is 15° outside the band. A retest at 52° is 7° outside, so the display shows 8° closer even if the flag stays red. Values inside the band count as zero distance. Movement and width expressed as percentages use percentage points. Older focuses can compare flags but may lack an exact distance.

Enter strike quality, target carry, measured carry in yards and notes if available. Blank values are excluded. Mean absolute carry error averages the size of the difference only when both distances are supplied. A zero is a recorded value. These entries are self-reported.

Use **Review all retests** to inspect a result. **Export progress** creates a plain-text summary including notes, timestamps, measurements and logged outcomes. Your active focus stays in this browser and is included in practice workspace backups. Export before clearing. The text export is for reading and does not restore a focus.

## Compare multiple videos

Open **Diagnostics → Multi-video benchmark**. You can try it before loading a video. Select the three synthetic JSON files under examples/benchmark together. With one frame allowed, expect 7 hits out of 9 labels, one late prediction, one miss and 12.5 ms mean absolute error over 8 pairs. Set tolerance to zero to see the hit count drop to 6. These examples illustrate scoring only and cannot be mixed with recorded results.

For your own swings, follow the manual session procedure below and export one benchmark JSON per clip. Select up to 100 reports together (512 KB maximum per report). Every selection replaces the current set. Older v0.5.16 reports lack clip identity and frame timing. Re-export them from the original sessions. New reports include a sampled fingerprint and decoded frame index. The app rejects repeated fingerprints. Re-encoded copies may have a different fingerprint, so use each swing once.

Choose a grouping and tolerance. Each row pools checkpoint counts across clips. For example, a clip with eight labels contributes twice as many observations as one with four. Mean absolute error covers paired events only. Missing predictions reduce the hit rate. False suggestions are counted separately for explicitly absent events. A dash indicates no applicable observations. Compare frame rates and tracking inputs before interpreting group differences.

Export summary JSON saves the current breakdown without individual clip fingerprints. Keep the original per-clip reports if you want to regroup later.

## Check detector timing against a manual session

1. Start with a fresh clip in Manual mode. Use decoded frame indexing and presentation timestamps. Before running tracking or viewing any suggestions, have a reviewer mark visible checkpoints, leaving uncertain or absent positions blank. Export the session JSON.
2. Reopen the same original video. Check the profile, build the frame index and run body tracking in Automatic or Hybrid mode. For shaft events use verified assisted tracking in Hybrid. A body-only run lacks shaft observations.
3. Open **Swing checkpoints → Checkpoint accuracy benchmark**. Import the manual JSON here, keeping your current tracking session open. The app checks the sampled clip fingerprint, name, size, timing, index and session mode. These checks cannot establish reviewer independence.
4. Mark Absent only when the swing never reached that position. Leave hidden or uncertain positions unscored. Select an allowed error of zero to five frames before comparing runs. One frame is the initial setting. Use the buttons to inspect either frame and export the result as JSON.

The benchmark reruns the detector with no confirmed marks or manual body corrections. Intermediate positions use predicted phase boundaries. A missed boundary can cause several misses. Assisted shaft observations depend on a manual seed. A miss counts against the labeled total even if the required tracking stream is unavailable. Timing statistics use only pairs with both frames. Milliseconds use decoded video time, which may differ from real swing time on a slowed recording. Frame numbering starts at zero. Each report covers one clip. Keep the same profile, tracking inputs and tolerance across comparable runs.

## Review suggested checkpoints

Confirm the start and end of a swing phase, then open the detailed positions under Swing checkpoints. For full, three-quarter and half swings, the app checks the lead arm (P3, P5, P9) and shaft (P2, P6, P8) for near-horizontal crossings. Shaft suggestions require grip and clubhead observations. Body tracking alone cannot supply them.

Select Review to inspect the frame, then confirm it only if it matches the intended checkpoint. A smaller angle means the line looks closer to horizontal in this camera view. The lowest point score describes the observed landmarks. A manual mark can score 1.00 even if it was misplaced. Expand the skipped positions list to see where the evidence fell short. You can always mark a visible position yourself.

## Review a swing from Address to Finish

1. Load a swing and confirm Address, Top and Impact. Mark the visible intermediate frames. Use P2 for takeaway, P3 for the backswing, P5 and P6 for the downswing and P8 and P9 for follow-through. Confirm Finish to compare P9 with P10. Skip any position your shot does not reach.
2. For a forearm–shaft comparison, mark the lead elbow, wrist, grip and clubhead at P6 and Impact. Check the points at both frames.
3. In Swing review, select a phase and a comparison. Only phases with eligible pairs appear. Select either frame or replay the interval at ¼ speed. With applicable targets enabled, check how far each value is inside or outside the selected band using the displayed measurements and limits.
4. For a missed target, open the rehearsal, select the practice focus and repeat the shot with the same camera setup. Keep the same club, shot length and targets.

These are two views of a projected angle. They cannot establish flipping, the exact moment of release or anatomical rotation. A missing comparison may mean a checkpoint or landmark needs confirmation.

## Fastest route: Docker Desktop on Windows

1. Open PowerShell in the repository root, alongside `compose.yaml`.
2. Make sure Docker Desktop is running in Linux container mode.
3. Run:

```powershell
docker compose up --build
```

4. Open http://127.0.0.1:8000 in Edge or Chrome.
5. Stop with Ctrl+C or `docker compose down`.

The default Docker build installs MediaPipe, PyAV and NumPy and verifies imports during the build. The first build needs internet access. If an older shell or .env file sets INSTALL_POSE=0, remove the override or set it to 1 to install the full requirements. The lightweight build remains available with INSTALL_POSE=0.

### Automatic tracking including the model

To install the packages and fetch the official pose model during the Docker build, run this from the extracted swing-coach folder in PowerShell. No host Python installation is required.

```powershell
docker compose -f compose.yaml -f compose.pose.yaml up -d --build
docker compose -f compose.yaml -f compose.pose.yaml exec swing-coach python scripts/check_pose_runtime.py
```

The second command runs a generated empty-scene clip through the decoder and pose pipeline. The model image places the file under /opt/swing/models to keep it separate from your read-only host models folder. Use the same two compose files on subsequent upgrades and shutdown. Reuse your existing Compose project name to keep its data volume. Export an archive backup before updating. Do not delete the data volume during an upgrade.

If you already have models/pose_landmarker_full.task, keep it in place and use the standard compose.yaml alone. Model weights are downloaded separately. The standard image installs the packages and reads the mounted model. For manual work the model can be absent. Rebuild to update dependencies in an older container.

## Native local Windows setup (no Docker)

Install Python 3.11 x64 and Node.js 22 or newer. From the project directory:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend
npm ci
npm run build
cd ..
.\.venv\Scripts\python.exe launcher.py
```

The launcher waits for local health readiness before opening http://127.0.0.1:8000. After setup, launch-windows.bat is the convenience launcher. It checks for an existing matching version, refuses a conflicting port, and writes rotating local logs under LOCALAPPDATA/SwingCoach/logs. Ctrl+C stops the server. Use --no-browser for a headless launch. A different --port creates a separate browser storage origin, but the SQLite archive follows the local data folder. Use the same port/address for legacy browser-only history.
For pose tracking, run .\.venv\Scripts\python.exe download_model.py once if the model is missing. Run .\.venv\Scripts\python.exe scripts/check_pose_runtime.py to verify. The standard requirements.txt includes the packages. The older requirements-pose.txt command remains compatible. Restart the server. No verified Windows EXE is included yet. A Windows-only build-windows.ps1 packaging experiment produces a PyInstaller onedir executable candidate (optional -WithPose collects optional vision libraries when installed), not a signed installer. Keep the whole windows-dist/SwingCoach directory together. Install FFmpeg/ffprobe on PATH separately; bundled executable model defaults to LOCALAPPDATA/SwingCoach/models/pose_landmarker_full.task or an explicit SWING_POSE_MODEL. Actual packaging and clean-machine acceptance are still pending.

For optional decoded frame indexing on native Windows, install FFmpeg from a trusted distribution, put ffprobe on PATH, and restart the app. Docker configuration includes FFmpeg but has not been built in this environment. Indexing does not require MediaPipe. If FFmpeg is unavailable, ordinary import, playback and approximate stepping remain available.

Build the frontend after cloning or pulling changes for native use. Docker builds it inside the image. Browser codecs vary; prefer an upright H.264 MP4.
Use only locally trusted videos and session JSON files. The server is intended for loopback use, not public hosting. Local HTTP host checks reject other hostnames, cross-origin writes are refused, and an outer request-size guard supplements per-file limits. These are local-use safeguards, not authentication or a comprehensive security audit. LAN/mobile network access is intentionally not yet supported.

## Durable practice archive (v0.5.8)

- **Save Review** writes an immutable checkpoint summary to SQLite and keeps a browser cache. A database failure is clearly reported; a browser-only save can be migrated later with **Archive recent reviews**. Old browser records are not erased on migration.
- **Practice archive → Save current session** saves annotations, observations, club evidence, checkpoint marks and the selected profile/reference data as a revision. Restore by opening the original clip first, selecting the archived session, then choosing **Restore to loaded original video**. The existing session validation and sampled SHA-256 identity checks still apply.
- **Save focus & references** takes an explicit snapshot of the active practice focus and saved reference library. Restore is an explicit confirmed replacement of those browser values. Save the current workspace before replacing it.
- Search records by video, club, shot or type; select an older review for comparison, download its JSON, or delete it after confirmation. Export a portable JSON backup and merge it into another compatible instance. Identical IDs/content are skipped; a conflicting ID rejects the entire import. Deletion is permanent from the active archive; an older backup can restore a deleted record. Backups do not include original video files.
- The matched practice trend uses recent reviews by default and the chosen practice context (selected previous review, or current profile). Choose **Load full archive history** to opt into all locally archived reviews (subject to the archive cap); filter by local review-save date. The distribution shows counts of on-target, near-limit and outside-target observations and graded coverage, not a composite score. The first matching reviewed observation of each distinct sampled clip fingerprint within the date window is retained. Only matching evidence, camera, hand, club, shot, mode, exact targets and checkpoint/metric groups contribute; missing or ungraded data never count as improvement. A sampled fingerprint is not a full-file or unique-swing proof; re-encoding the same motion can produce a different digest. Flags describe target proximity, not physical swing quality, causation, or performance improvement.
- Windows data: `%LOCALAPPDATA%/SwingCoach/archive.sqlite3`; Linux source: `~/.local/state/SwingCoach/archive.sqlite3`. Use the launcher `--data-dir` or `SWING_DATA_DIR` for an explicit local data folder. Docker Compose uses the named `swing-data` volume; ordinary `docker compose down` retains it, while `docker compose down -v` deletes the volume. Use the app backup before destructive volume changes. Do not copy an active SQLite main file alone (WAL may contain committed changes).
- Initial limits: 500 records, 60 MiB aggregate serialized records, 32 MiB per session, 64 MiB backup import. This is a single-user local archive, not encrypted storage, automatic source-video management, multi-user sync, or a field-validated trend model. Preserve your original clips and backup files separately.

## Practice sets and baseline retests (v0.5.8)

1. Save checkpoint **Reviews** for your original and subsequent swings. Under **Practice archive → Practice sets → New set**, enter a title, practice day, golfer (optional), club, shot, view and hand.
2. Record your goal, one correction or drill, expected result, ball-strike/actual result and notes. Use up to twelve tags, favorites and planned/active/completed status to filter sets. Camera setup stores a reusable named description (height, distance, recorded FPS, notes); it does not calibrate the footage or change the camera automatically.
3. Link up to 100 archived reviews and pick a baseline. Select **Compare linked reviews** to see later distinct fingerprinted recordings in matching practice context and evidence policy. Inspect exact same-target checkpoint values, target-state transitions and missing/unavailable links. A re-review of a clip already reviewed before baseline is not a later retest. A user-entered practice date is separate from the review-save timestamp; neither proves capture time.
4. Use **Save new revision** to keep the original and new result. Revision history is immutable; editing an older revision creates a visible branch, not an overwrite. Delete leaf revisions through the archive; parents with descendants cannot be deleted. A deleted linked review is shown as unavailable. Download a saved revision or export the baseline comparison as Markdown. The JSON archive backup carries all practice revisions and linked review records.
5. Archive schema 2 migrates existing schema 1 databases without discarding records, and imports schema 1 backups; export schema 2 backups before upgrading or moving data. Older app versions cannot open a schema 2 database. Practice revision ancestry is checked transactionally, even when imported out of order; orphans, cycles and cross-set parents are rejected.

**Limits:** This is local, single-user organization, not a calibrated coaching score or real-world evaluation. The app still cannot claim that a drill caused better ball striking. A sampled digest can miss changes outside its sampled regions and cannot identify a re-encoded copy of a swing. Full-history queries may load the entire bounded archive of reviews; large-archive browser performance remains unmeasured.

## Local setup diagnostics and tracking progress

Open **Local setup & diagnostics** to check the local server, package/model presence, FFmpeg/ffprobe, and advertised browser capabilities. Export a local JSON report for troubleshooting; it contains no clip, filename, path, or identifiers. A detected pose setup does not mean inference has been verified. The optional auto-analysis job reports decoded/sampled frames and examined clip time, not a guessed percentage. Cancel requests are sent to the local worker; an in-flight native decode or model operation may need to finish before stopping. Cancelled or stale results cannot replace the current analysis.

## Repeatable engineering checks

From the source directory after installing Python and frontend dependencies:

```powershell
python -m pip install -r requirements-dev.txt
cd frontend
npm ci
cd ..
python scripts/verify.py
```

To request optional browser and Docker Compose configuration checks (install Playwright/Chromium and Docker separately):

```powershell
python scripts/verify.py --browser --docker-config
```

Exit 0 = requested checks passed; 1 = failed; 2 = one or more blocked, none failed. The verifier writes test counts and dependency versions to the ignored local file `verification_report.json`. Compose configuration is only syntax/config validation, not image runtime. See [Validation](VALIDATION.md) for the remaining checks.

Evaluate independently labeled 2D landmark predictions:

```powershell
python -m backend.pose_benchmark tests/fixtures/pose_benchmark_synthetic.json --output benchmark.json
```

The fixture tests evaluator arithmetic only. The CLI reports coverage, abstention, error normalized to image height, confidence on explicitly invisible labels, and per-view/shot/joint results. Use only authorized footage and independently created labels for real validation; a single-camera image does not validate true rotation.

## Tracking evidence and feedback eligibility

Use **Drawing tools → Tracking evidence** after automatic tracking. Solid body points are matched to the displayed/presentation frame time and pass the initial in-image and 0.65 score checks; yellow is manual placement. If an independent decoded index is available, all pose samples must align uniquely without a guessed time offset. An untracked high-frame-rate frame is intentionally not graded using its nearest neighbor. Navigate to previous/next tracked frame or manually place the necessary points. Expand the landmark table to see missing or low-score observations, and clip-wide sample coverage.

Enable **Show ungraded points** and/or **Interpolate short gaps** to view hollow orange review-only points. Interpolation between adjacent reliable samples is bounded and disabled near confirmed impact; interpolated points never drive coaching grades. The metric cards list the contributing model/manual evidence or missing address/current landmarks. Lower model scores are not calibrated probabilities. Actual subject identity, tracking accuracy and view-dependent physical suitability require real footage validation.

Schema 4 introduced pose timebase and geometry metadata; schema 5 added verified club provenance and schema 6 added pinned personal reference profiles. Older sessions retain their raw observations, but automatic observations from unknown timebases are not graded until reanalysis. Saved reviews from older evidence policies are not silently compared with new frame-matched reviews. Live side-by-side measurements require actual presented frame timestamps from both videos and agreement within 50 ms of the phase map. Visual comparison remains available without numeric comparison.

## Record directly in the app

- Choose Record swing, then Enable camera and grant video-only access. This requires a browser with camera and MediaRecorder support in a secure local context. The app does not request audio. Select a camera and requested 720p/30, 1080p/30 or 1080p/60 quality; Apply camera settings restarts preview. Actual camera-reported settings are displayed and may differ.
- Frame your full body and club. Start and stop recording, or allow the approximate 40-second limit. A compressed size limit of 120 MiB discards oversized recordings rather than creating a truncated file. Device disconnect/recorder failures require another recording. Save original to retain the raw video. Use Finalize & review recording to locally remux MP4/WebM without re-encoding; FFmpeg/ffprobe checks finite duration and decoded timestamps. A rejected raw file stays available. Without FFmpeg, original recording review is offered only if browser metadata and seekable range are usable. Save video in the workspace to keep the exact finalized clip for a later session restore.
- Actual browser/camera hardware behavior has not yet been verified; import existing videos as a fallback.

## Analyze your first swing

- Import a short, single-person clip filmed on a tripod in a consistent face-on or down-the-line position. Select club, shot, perspective, handedness and camera frame rate. Frame stepping defaults to approximate nominal FPS. If local FFmpeg/ffprobe is available, select **Read frame timestamps** to obtain a bounded decoded frame index for clips up to 45 seconds. Actual decoded intervals (including variable-rate video) then determine indexed step targets. Browser seek accuracy remains unverified; the display labels presented frames vs indexed/nominal estimates.
- Pause at address, top, impact and finish; mark each checkpoint. Mark in chronological order. Once automatic pose tracking is available, the app proposes tentative Address, Top, Impact and Finish candidates for full, three-quarter and half swings from continuous visible wrist/torso movement. Review each suggestion and confirm it, or manually mark the actual event. The impact suggestion is only a hand-height return proxy, not ball contact. Chips, pitches and punch shots require manual marking. No candidate is auto-confirmed. After confirming available main anchors, use the detailed P1–P10 markers to mark additional shaft-parallel and lead-arm-parallel positions. For full, three-quarter and half swings, the app can suggest a unique projected horizontal crossing if sufficiently reliable samples exist. These are proposed screen-space events, not confirmed three-dimensional swing positions; omit any checkpoints the shot never reaches.
- In manual/hybrid mode, pause, select a landmark, click the spot, and drag to correct. Place nose, both shoulders and both hips at address and relevant swing frames to evaluate screen-space measurements. Hybrid adds editable automatic joints when available. Use grip/clubhead landmark placements to measure projected shaft angle at impact. New sessions use presentation timestamps where browser support is available; fallback and older sessions use nominal frame buckets. The index and annotation clock are preserved in schema 6 exports; older schema 1–5 exports retain their original clock identities and raw data, but legacy body-pose timestamps are unverified until reanalysis. New exports also preserve persistent guides and include a local first/middle/last sampled SHA-256 video fingerprint where supported (not a whole-file integrity check). Manual body annotations do not extrapolate automatically. In Hybrid mode, mark Grip and Clubhead manually on one paused frame, select a short range and use Track marked club. This seed-based patch tracker follows visible nearby image patches forward/backward, stops on ambiguous or low-texture matches, and retains only high-matching endpoint pairs. It does not detect a club from scratch and may fail on fast, blurred or occluded motion. Review each retained sample. Choose Decoded frames (FFmpeg) for timestamp-matched tracking. Frame capture checks independent decoded timestamps and retains provisional measurements only when both endpoint matches and the original manual seed remain eligible; editing the seed invalidates dependent samples. Browser seeks are explicitly visual-only, as are legacy samples. Find possible shaft searches a verified frame from a grip or eligible wrist midpoint; the cyan ridge candidate is not a detected clubhead, is not persisted, and cannot activate feedback. Manually place the true endpoints when the image is ambiguous. No genuine club-detection accuracy is established.
- For drawing, use line, circle, three-point angle, horizontal or vertical. Choose **This frame** or **All frames (guide)** for the drawing scope. Guides are screen-fixed across time, not attached to your body. Click a shape or its list item to select, drag handles, delete the selected item, or Undo/Redo (up to 100 edits). Clear frame preserves guides; clear guides preserves frame drawings. Manual edits remain saved when switching to Automatic mode and reappear in Manual/Hybrid. Focus the review area for SPACE play/pause, arrows step, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo, Delete selected, Esc cancel. The browser smoke harness includes these flows but has not run here.
- Open Practice reference. The built-in qualitative catalog covers 336 combinations of individual clubs, shots, views and handedness ([coverage table](docs/REFERENCE_COVERAGE.md)); no validated numeric ranges are bundled. Defaults are illustrative, not evidence-based ideal values. Adjust targets separately for the selected club and shot, then explicitly enable flags. Optional top/impact overrides are available for head movement, torso inclination change and hip center movement. Detailed position-specific targets can also be set for P1–P10, including projected lead-arm angle, forearm-to-shaft angle, elbow angle and shaft angle. Address supports projected posture and face-on stance width, while address-relative displacement is not graded at address. Save profile persists your selected target settings and reference notes locally by club, shot, camera and handedness; import/export a library as JSON. Imported targets remain user-selected, never validated ideals. To derive a personal reference, import a matching annotated local reference clip/session in Side-by-side comparison and choose Preview bands from this reference. Review then Apply draft reference; flags remain off. Only measured marked-position angle/stance bands are copied, with editable illustrative widths; no global grade or cross-context substitution. Exact club, shot, view, handedness, aspect and presentation-clock data required. A personal exemplar is one sample, not a population or coach-approved baseline. Reference pins persist in schema 6 sessions and schema 2 reference libraries. Green = within chosen target, amber = up to 25% over, red = further beyond, gray = unavailable. Toggle Live feedback flags to see active status during playback. The checkpoint feedback timeline provides flag filters, click-to-review, metric values, targets and missing observations. Export coaching report writes a local Markdown report with timestamps and practice/retest cues. Matched retests count only comparable graded metric/checkpoint state transitions. Choose practice focus on a flagged priority, perform the rehearsal and mark it complete, then import/record a matching retest; save the target-state comparison and optional strike/carry/feel notes. The active focus survives importing another clip via this browser’s local storage. File-name/size checks do not prove unique swings. Clear the focus to choose another correction. The flag does not establish a golf swing fault or ball-flight cause.
- Play, slow down, scrub, step, or review individual checkpoints; measurements refresh with video time. Automatic temporal sampling is up to 30 Hz. New optional user-selected targets include projected hip center movement and lead elbow angle at the top or impact. The visible shoulder line tilt is an informational metric, not shoulder turn.
- For synchronized comparison, import a second local clip in Side-by-side swing comparison. Mark Address, Top and Impact in the reference using independent controls, or import its matching exported session. Enable Align by checkpoints, play together, scrub, or jump to shared checkpoints. Finish is optional. Shared detailed checkpoints in imported sessions provide additional sync anchors. The reference time is piecewise interpolated between corresponding checkpoints, not a claim of identical mechanics. Original segment timing is displayed separately; slow-motion footage without known capture rates cannot provide physical swing tempo. Matching reference sessions can display corresponding projected measurements during aligned playback, with unavailable values left blank.
- Review all confirmed checkpoints, including provisional corrective priorities grouped across checkpoints, positive feedback and recurring flags across distinct matching saved clip filenames. The practice plan includes a shot-specific cue, one correction at a time, slow rehearsals and a repeat-filming test. Timing shows recorded address-to-top and top-to-impact intervals and their ratio, not a universal swing tempo; an address pause or slow-motion recording can distort it. Save Review explicitly to retain measurement summaries (not videos) in the local SQLite archive and a recent browser cache (up to 50); choose a previous review with matching configuration to compare checkpoint measurements. Export a JSON session to preserve annotations, tracking, settings and marks; retain the original video separately. To restore, select the original video and matching exported JSON. Import only trusted JSON. Session imports (up to 32 MB) validate compatible clip metadata, checkpoint chronology, observation/drawing geometry, reference profiles and schema before replacing existing data. Schema 3 checks the sampled fingerprint when present; v1/v2 lack that additional validation. Editing history itself is not exported.

## What works / scope boundaries

- Browser-based Windows-first interface with responsive layout, local file playback, adjustable speed, timeline, nominal frame steps, looping and independently configurable overlays.
- Konva line, circle and three-point angle drawing; draggable endpoints; manual body and club landmark editing.
- React/TypeScript pure coaching engine; direction-independent projected head displacement / address torso length, change in projected torso inclination, unsigned projected shaft angle, projected hip center displacement, lead elbow angle, shoulder line tilt, projected lead-arm and forearm-to-shaft angles, projected posture and face-on stance width. Aspect ratio is accounted for. Three-dimensional rotation remains unsupported.
- Adjustable experimental target profiles per club, shot, view and handedness. Starter numeric defaults vary only by full vs other swing lengths; qualitative per-context catalog and pinned personal exemplar drafting added. No club-specific validated ideal model yet. Positive, near-target, negative and uncertain states, plus tentative practice prompts.
- FastAPI optional local MediaPipe + PyAV analysis path with confidence thresholds and bounded uploads. The standard requirements install the pose packages. Install the model separately or use the pose Compose overlay. Verify detection and orientation on real footage. The MediaPipe endpoint itself does not track the golf club. The separate Hybrid-mode tracker follows manually seeded endpoints across a short local image sequence.
- No 3D hip/shoulder turn numbers, no unsupported clubface/angle-of-attack measurement, no authoritative coaching diagnosis. A landmark confidence score is not a guarantee of measurement accuracy.
- Sessions can be exported/imported, and user-saved checkpoint summaries can be compared to prior local reviews with matching club/shot/view/handedness/targets/aspect/analysis mode. Synchronized side-by-side video playback and live matching-session measurement comparisons are coded, as is a user-managed persistent reference profile library. A conservative local manually seeded club endpoint patch tracker is coded. Browser behavior, actual club tracking accuracy and automatic pose tracking still need real clip tests. Full practice-set management and calibrated longitudinal analysis, reliable fully automatic P1–P10 detection, calibrated rotation, standalone automatic club detection, scientifically/coach-validated reference profiles and Windows executable packaging remain future milestones. Linux/iPad/Android compatibility is an architectural objective, not a tested deliverable.

## Code layout

- frontend/src/videoTime.ts + videoGeometry.ts — presentation/nominal identity, variable-rate index lookup, and contained video geometry
- backend/video_index.py — bounded local ffprobe timestamp inspection
- tests/test_video_index.py — generated-video and index/API tests
- tests/browser_smoke.py — optional browser smoke harness (not yet verified)
- frontend/src/annotations.ts — immutable undo/redo state, persistent guides, mode-aware observation provenance and shortcuts
- frontend/src/session.ts — schema 1–6 validation and migration, sampled clip fingerprint
- frontend/annotations.test.mjs — deterministic editing/history, mode and session tests
- frontend/src/App.tsx — interface, video and annotation state
- frontend/src/coaching.ts — pure measurement, checkpoint and flag logic (independent of UI)
- frontend/src/checkpoints.ts — conservative ordered checkpoint candidate engine with abstention
- frontend/src/positions.ts — ordered P1–P10 marks, conservative intermediate suggestions and per-position reference targets
- frontend/src/coachCues.ts — context-specific coaching cues, rehearsal/retest guidance and recorded timing
- frontend/src/review.ts — checkpoint summary, practice priorities, recurring issues and matching-condition comparisons
- frontend/src/alignment.ts — piecewise time alignment and original segment timing
- frontend/src/ComparePanel.tsx — side-by-side video player and matching session measurements
- frontend/src/clubTrack.ts + clubVideo.ts + clubEvidence.ts + clubDetect.ts — seed-based patch tracking, verified capture provenance, browser visual fallback and experimental shaft-line candidates
- backend/club_capture.py — independent FFmpeg/ffprobe frame capture validation
- frontend/src/referenceProfiles.ts — validated import/export of user-selected reference targets
- backend/main.py — file handling and optional automatic landmark pipeline
- frontend/coaching.test.mjs — deterministic coaching tests
- tests/test_api.py — basic API/unit tests, including mocked pose flow
- Dockerfile + compose.yaml — local deployment design

## Tests

```powershell
cd frontend
npm ci
npm test
npm run build
cd ..
.\.venv\Scripts\python.exe -m pip install httpx
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

## Next validation milestone

Gather upright face-on and down-the-line swing clips for wedges, irons and driver, with coach-approved checkpoint annotations and reference ranges. Test repeatability under different lighting, viewpoints, body types, clothing, frame rates and occlusions. Validate target rules before enabling by default. Prioritize feedback accuracy over the number of metrics. See [Coaching reference](docs/COACHING_REFERENCE.md) for the coaching sources and the distinction between descriptive measurements and validated targets.

## Development tracker

Follow the [Swing Coach Development Tracker](https://chatgpt.com/space/page_4bd5a55b8f4c8191a12a58e57f4a2374) for current milestones and validation status.

## Roadmap

See ROADMAP.md for the full 15-milestone plan and progress record. M01 is an active milestone, not complete.

Run optional browser smoke test after building the frontend and installing Playwright/Chromium plus FFmpeg: `python tests/browser_smoke.py`. It requires a real browser; failure to launch does not mean the UI passed. For a specific installed Chromium executable set SWING_CHROMIUM.

### Club benchmark

Run python -m backend.club_benchmark tests/fixtures/club_benchmark_synthetic.json for the synthetic evaluator example. Provide independently labeled authorized clips with actual decoded timestamps, explicit visible/occluded/absent endpoint labels and no-club negatives; compare by method, view and shot. Synthetic evaluator success is not detector accuracy.


## Visual comparisons and checkpoint PNGs (v0.5.9)

Open Side-by-side swing comparison, choose a local reference video, and optionally import its matching session. Choose **Phase aligned** to compare corresponding confirmed events, **Real elapsed from address** to preserve each recording's relative timing, or **Independent** to move each video separately. Mark Address, Top and Impact for phase alignment; only Address is needed for elapsed synchronization. Independent frame stepping uses the available index, otherwise selected FPS (reference fallback 30 FPS). Choose the reference video ghost and opacity for a simple transparent screen-space overlay; it is not registration or calibrated biomechanical comparison.

After marking checkpoints, select **Export my checkpoints** or **Export paired checkpoints**. The local service decodes bounded color images and verifies their timestamps using FFmpeg/ffprobe. Each sheet labels marked and decoded times; approximate matches or nominal-clock data do not get saved annotations. Paired sheets include only shared marks. Upright square-pixel source required; unsupported input is refused rather than silently rescaled into a misleading comparison. Your original clips remain on-device; no bundled reference footage. See [Validation](VALIDATION.md) for browser coverage and remaining device checks.


## Exporting a practice video in v0.5.10

1. Import an upright square-pixel clip and select **Read frame timestamps**. Use presentation-clock annotations. The first decoded frame must start at zero.
2. Add a guide or draw on a paused frame. Choose the joints, drawings and persistent guides you want visible. Confirm positions P1–P10 as needed. Live flags and enabled practice targets add a short checkpoint verdict using the highest priority graded observation. An ungraded position shows only its checkpoint label.
3. Choose **Annotated swing video** and select 1×, 0.5× or 0.25×. Select **Export annotated MP4**. The browser downloads a silent H.264 file after the local service compares each output timestamp with the original index at the selected speed.
4. Pause the exported video to see a checkpoint label or individual drawing. They last one source frame. Guides stay fixed for the full clip. Only measured, eligible joints are included. Review overlays before sharing a file since the export contains the actual video.

The app exports one primary swing per file. It omits audio, tentative marks, unmatched checkpoint times, interpolated poses and the comparison ghost. The app still requires FFmpeg with libass, setts, libx264, ffprobe and a usable font. The basic availability check detects FFmpeg and ffprobe only. Cancel stops the download, while an active local encode may finish before temporary files are removed.

Limits include 2–3,600 source frames at least 1 ms apart, a 45-second output, a maximum 1,280-pixel long side, 80 MiB encoded output, 950 KB overlay description, 128 vectors per layer per frame and 60,000 line segments overall. Long or densely annotated footage may need a shorter clip or fewer layers. Reindex the edited original before annotating it. Keep original recordings and session files for future edits.

## Reviewing consistency in v0.5.11

Save reviews for at least three distinct clips with the same club, shot length, view, handedness, analysis mode and target settings. Mark Address, Top and Impact on each swing. In Practice archive, choose a date range and open Shot consistency. The recent list is the default. Load full archive history for older results, or link reviews to a practice set and select a baseline to restrict the comparison to that set.

Choose a checkpoint and measurement. For example, select the projected shaft angle at impact. The median shows the middle value. Typical spread shows the median absolute distance from that value. If the readings are 10°, 12° and 14°, the median is 12° and typical spread is 2°. Check the range for unusual values. A zero spread can coexist with outliers. For head movement, hip center movement and stance width the values are percentages of address torso length. Their spread is measured in percentage points.

With six or more observations the app compares equal-sized earlier and later groups by review save time. It leaves the middle measurement out of the split for an odd count. Target counts include graded observations only. A narrower group can still miss the target more often. Inspect individual measurements to select their saved reviews. CSV includes every qualifying series in the current scope, using UTC save timestamps and omitting filenames, fingerprints and notes.

Tempo is the ratio of Address-to-Top time to Top-to-Impact time. A 0.75-second backswing and a 0.25-second downswing give 3:1. Mark the actual swing start consistently. Waiting at address inflates the ratio. Uniform slow motion preserves it, while changing playback speed within a clip can distort it. The ratio has no built-in ideal.

The first eligible review of each sampled clip identity in the chosen window counts. Use one golfer and a stable camera setup. The app cannot verify those conditions or detect every edit of the same recording. Historical screen measurements are rounded. The summaries describe saved observations and cannot establish true 3D rotation, physical accuracy, or what caused a change.

## Numeric review archive and camera setup (v0.5.12)

In **Checkpoint review**, expand **Camera setup** before saving a review. Choose the camera type and enter known lens height, distance to the golfer and capture FPS. These fields are optional. A fresh clip clears them. If your setup stayed fixed, select an earlier review and use **Copy setup from selected review**. This copies only the four user-entered settings. Camera settings here belong to saved reviews. Session files and the notes in practice sets are separate.

The app reads displayed pixel dimensions and records the annotation clock. Use **Read frame timestamps** before saving to include the file's indexed average FPS and variable-rate flag. A phone or GoPro recording at 120 fps may play at 30 fps. Enter 120 only if that was the actual capture setting. Leave unknown settings blank. The app does not read camera model, EXIF or GPS data.

Reviews preserve the calculated number alongside the display label. A projected shaft angle is the angle measured from vertical. A target error is calculated separately. The two measurement units are degrees and percent of address torso length, where 12.5 means 12.5%. The database retains ordinary floating-point precision. Measurement uncertainty still depends on the source video, landmarks and camera geometry. No 3D turn is inferred.

Saved review comparisons require matching device category, entered height, distance, capture FPS and annotation clock in addition to previous context checks. Matching displayed aspect ratios are subject to the existing tolerance. Different encoded playback FPS alone does not prevent comparison. A legacy review lacks camera data. It can match another legacy review or a presentation-clock review with all manual setup fields unspecified. That fallback does not establish camera compatibility. Legacy numeric text contributes only where recognized and is labeled rounded. Choose a matching practice set to control for golfer and setup.

The SQLite archive retains schema 2 and creates a read-only view called review_measurements_v1 when opened. It requires SQLite JSON functions to query. The view expands every feedback row, including unavailable and historical records with a NULL numeric_value. It includes repeated saves. The in-app consistency analysis applies additional matching, coverage and duplicate checks. This example retrieves projected shaft readings at impact.

```sql
SELECT review_id, saved_utc, club, shot, camera_view, device,
       height_cm, distance_cm, capture_fps, indexed_fps,
       numeric_value, unit, displayed_value, grade
FROM review_measurements_v1
WHERE position = 'P7' AND metric = 'shaft' AND numeric_value IS NOT NULL
ORDER BY saved_utc;
```

The consistency CSV includes source, device, camera dimensions, height, distance, FPS fields, variable-rate flag and annotation clock. Filenames and free text are omitted. Back up the local archive before moving computers. To reproduce the cross-language precision check, run the frontend tests and then run `python scripts/check_measurements.py` in the project root.
