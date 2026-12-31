# v0.4 engineering verification

- TypeScript type checking and Vite production build: passed (non-blocking warning: main JS chunk exceeds 500 kB minified).
- Pure logic tests: **32 passed**, covering original measurement, phase, practice and reference tests plus P1–P10 chronology, conservative intermediate suggestions, detailed targets, alignment, positive/recurring review, contextual practice cues, recorded timing and address metrics.
- FastAPI tests: **4 passed** (status, unavailable pose response, empty upload, mocked analysis endpoint).
- Static serving: main HTML and generated JS/CSS assets returned HTTP 200 through FastAPI TestClient.
- Candidate tests use generated wrist and club trajectories, not actual golf footage. Club patch matching tests use generated grayscale pixel patterns, not actual video. Phase suggestions need user confirmation and do not establish ball-contact timing. Assisted club tracking is not an automatic club detector.
- Browser interactive smoke test: not run (required Chromium executable absent in development environment). Video playback, synchronization, canvas frame decoding, drag behavior, storage, controls and browser layout require interactive testing.
- Docker: Docker is not installed in the development environment. Dockerfile and compose configuration supplied; image not built here.
- Optional MediaPipe/PyAV pose packages and model: not installed; real automatic tracking not exercised on a clip.
- No actual golf footage, coach-validated ideal profiles or biomechanics ground truth available. User-selected targets, positional cues and practice plans remain provisional.
- Windows, Linux, iPad and Android-device execution: not verified. Windows is the first target. Native launcher and Docker instructions supplied.

Next: test the browser workflow and compare real footage against coach-approved reference clips. Improve independent club detection and body tracking; validate numeric targets before enabling them by default. No assertion of accurate 3D hip or shoulder rotation.
