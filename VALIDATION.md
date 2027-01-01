# Swing Coach validation

**Application v0.6.0 · January 1, 2027 · Linux x86-64**

This is the current verification record. Update this file in place when the application changes. Put release highlights in the [changelog](CHANGELOG.md). Git history retains earlier reports.

## Results

| Check | Result | Coverage |
| --- | --- | --- |
| Production build and static delivery | Passed | TypeScript, Vite, frontend assets and server status |
| Automated tests | Passed | 230 frontend and 109 backend tests |
| Data round trips | Passed | Numeric measurements and searchable practice history |
| Pose and club evaluation | Passed | Synthetic fixtures exercise the scoring code. Real swing accuracy remains unknown. |
| Chromium smoke test | Passed | Upload, playback and automatic findings using generated video and simulated pose data. Checked themes, the putting bonus, reduced motion, keyboard controls and measurement tiles at widths from 320 to 1280 pixels and after reopening history. |
| Temporary drawings | Passed in Chromium | Drawing and moving, projected angles, styling, undo and redo, swing and frame visibility, variable-rate stepping, zoom, fullscreen, narrow layout and clearing on file selection. Physical touchscreens remain untested. |
| Ask Coach | Passed with simulated replies | Browser chat, follow-up context, failed question recovery, request validation and local-only routing. Live model quality and Docker startup remain unverified. |
| ChatGPT import | Passed with generated reports | Folder monitoring, browser file import, matching by SHA-256, revisions, multiple swings, invalid files, quota and duplicate handling |
| Paid analysis | Simulated service only | Tested FFmpeg frame extraction, key and confirmation requirements, response parsing and cache reuse. No live API call or billing test. |
| Local history | Passed | Real SQLite storage, no new original saved, feedback after page reload and one analysis request across a renamed reimport |
| Docker Compose configuration | Blocked | Docker CLI unavailable on the verification host |

The v0.5.21 Linux runtime check ran MediaPipe on a generated empty scene. It decoded 15 frames and reported no golfer. That check covered installation only. The automated browser suite still uses simulated inference. A separate manual check replayed previously extracted MediaPipe observations with a real practice clip. The repetition count matched visual inspection, including a longer hold. This single example does not establish general detection accuracy.

## Reproduce

Follow the [setup instructions](README.md) and install the development dependencies, FFmpeg and ffprobe. Run from the repository root with the Python environment active.

```powershell
python -m pip install -r requirements-dev.txt
cd frontend
npm ci
cd ..
python scripts/verify.py
```

For browser and Compose checks, install Playwright and Chromium and make the Docker CLI available.

```powershell
python -m pip install playwright
python -m playwright install chromium
python scripts/verify.py --browser --docker-config
```

Use `SWING_CHROMIUM` to select an existing Chromium executable. Run `python scripts/check_pose_runtime.py` separately on a host with the pose model installed.

The verifier exits with 0 when all requested checks pass, 1 when any check fails, or 2 when at least one check is blocked and none fail. Its local JSON report and the two generated benchmark reports are ignored by Git. Keep the synthetic inputs in `tests/fixtures/` tracked.

## Remaining acceptance checks

- On Windows and Docker, run the model with real clips and reopen saved results after an app restart. Verify both the mounted model and the Compose model download.
- Compare estimated positions with independently labeled full swings across camera angles, frame rates, occlusions and lighting. Check incorrect observations and missed swings. Test phone rotation and variable-rate recordings.
- The provisional review rules use at least three samples near each relevant position. Head displacement up to 15% of setup torso length and projected torso tilt changes up to 10 degrees produce positive cues. Changes above 20% or 15 degrees prompt review. For projected hip center displacement, the steady and review cutoffs are 15% or less and above 20% of the starting torso length, using the rounded value. Intermediate changes are left ungraded. These cutoffs have no clinical or coaching validation.
- Verify storage limits, interrupted writes and backup recovery. Test touch playback on physical iPad and Android devices.
