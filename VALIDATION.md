# Swing Coach validation

**Application v0.5.25 · December 31, 2026 · Linux x86-64**

This is the current verification record. Update this file in place when the application changes. Put release highlights in the [changelog](CHANGELOG.md). Git history retains earlier reports.

## Results

| Check | Result | Coverage |
| --- | --- | --- |
| Production build and static delivery | Passed | TypeScript, Vite, frontend assets and server status |
| Automated tests | Passed | 212 frontend and 97 backend tests |
| Data round trips | Passed | Numeric measurements and searchable practice history |
| Pose and club evaluation | Passed | Synthetic fixtures exercise the scoring code. Real swing accuracy remains unknown. |
| Chromium smoke test | Passed | Import, themes, navigation, drawings, session restore, exports, archive, simulated camera and recording finalization |
| Video library | Passed | Generated video with simulated inference, real SQLite and server restart. Reopening a saved clip and importing identical bytes under another name avoided a second upload. Forced refresh and deletion were exercised. |
| Chromium charts | Passed | Desktop and narrow layouts, rolling results and review selection |
| Docker Compose configuration | Blocked | Docker CLI unavailable on the verification host |

The v0.5.21 Linux runtime check ran MediaPipe on a generated empty scene. It decoded 15 frames and reported no golfer. That check covered installation only. Real pose inference was not repeated in the current suite.

## Reproduce

Follow the [setup instructions](README.md) and install the development dependencies, FFmpeg and ffprobe. Run from the repository root with the Python environment active.

```powershell
python -m pip install -r requirements-dev.txt
cd frontend
npm ci
cd ..
python scripts/verify.py
```

For browser and Compose checks, install Playwright and Chromium and make the Docker CLI available. The chart check runs separately.

```powershell
python -m pip install playwright
python -m playwright install chromium
python scripts/verify.py --browser --docker-config
python tests/chart_browser.py
```

Use `SWING_CHROMIUM` to select an existing Chromium executable. Run `python scripts/check_pose_runtime.py` separately on a host with the pose model installed.

The verifier exits with 0 when all requested checks pass, 1 when any check fails, or 2 when at least one check is blocked and none fail. Its local JSON report and the two generated benchmark reports are ignored by Git. Keep the synthetic inputs in `tests/fixtures/` tracked.

## Remaining acceptance checks

- **Windows and Docker.** Install on a clean Windows machine. Test native startup, both Compose configurations, model loading and recovery from a backed-up volume. Check Edge and Chrome playback, camera permission denial and recording with physical hardware.
- **Timing and editing.** Compare decoded timestamps against displayed frames on upright, rotated, slow-motion and variable-rate clips. Check seeking, replay speed and loop restoration. Verify undo, saved guides and overlays survive reloads.
- **Checkpoints and coaching.** Compare suggestions with independently labeled swings. Omit an intermediate checkpoint and verify sequence feedback skips the missing pair. Disable targets and confirm neutral measurements. Check exported reviews against the confirmed positions.
- **Measurement quality.** Evaluate body and club tracking across views, shot lengths, lighting, occlusions and absent clubs. Measure abstention as well as error. A single uncalibrated view cannot verify true hip or shoulder rotation. See [coaching evidence](docs/COACHING_REFERENCE.md) and [reference coverage](docs/REFERENCE_COVERAGE.md).
- **Storage and devices.** Exercise near-capacity libraries, interrupted writes, search latency and backup recovery. Confirm deletion boundaries between the library and archive. Test touch navigation, capture and playback on physical iPad and Android devices.
