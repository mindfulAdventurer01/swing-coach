# v0.5 engineering verification — M01 increment 1

- TypeScript type checking and Vite production build: passed (non-blocking main JS chunk size warning).
- Frontend deterministic tests: **40 passed**, including 32 existing coaching tests plus 8 new frame-time/geometry/legacy-identity tests.
- Backend tests: **12 passed**, including 4 existing API tests, 4 index contracts/API readiness tests and 4 actual decoder tests with locally generated original video patterns (constant rate, variable rate, portrait/rotation metadata, malformed file). FFmpeg and ffprobe ran successfully. No real golf clip used.
- Static delivery: main HTML, generated JS/CSS and status endpoint returned 200.
- Browser smoke harness: added `tests/browser_smoke.py`; attempted, reported NOT RUN (working Chromium executable missing). This is an unverified test harness, not a passing interactive test. Actual frame presentation, playback sync, annotation drag/touch, visual alignment and browser session round-trip still need a real browser.
- Optional ffprobe index is independent of pose inference; timestamp stepping uses container-relative decoded frame times with browser-duration and current-frame consistency checks when available. Browser seeking remains approximate if actual presented frame metadata is unavailable. Rotation metadata is identified, not fully transformed for automatic pose.
- Schema 2 retains frame timestamps for annotations and optional decoded frame index. Legacy schema 1 nominal annotation identities are preserved on import; pure identity tests pass; complete migration/round-trip browser verification pending.
- New geometry tests verify contained video rectangle and normalized positions across portrait and landscape, not actual DOM rendering. Mirror transform, calibrated geometry, persistent guides and comprehensive undo/redo remain open.
- Dockerfile now requests FFmpeg; Docker is absent here, so image build/run unverified. Windows native ffprobe must be installed/available on PATH separately.
- Optional MediaPipe/PyAV pose runtime/model absent. Model inference, container timestamps and real golf accuracy remain untested. No verified ideal profile or 3D rotation.
- Windows, Linux, iPad and Android-device execution not verified.

**Roadmap:** M01-01, M01-02 and M01-03 engineering increment implemented/tested; empirical/browser/platform gates open. M01-06 initial harness authored, M01-07 readiness partially added, M01-08 schema step partially added; M01 not yet accepted. Next: verify browser playback/annotation lifecycle and complete manual/hybrid state, undo/redo, and session validation.
