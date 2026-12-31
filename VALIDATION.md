# Swing Coach v0.5.21 engineering verification

The main suite ran on Linux with SWING_CHROMIUM set to an available headless Chromium executable. Run `python scripts/verify.py --browser --docker-config`. The Docker CLI was missing, so the verifier returned its blocked-check status.

- 208 frontend and 89 backend tests passed. The production build, synthetic evaluators, browser smoke test, static delivery, measurement round trip and searchable history round trip passed.
- Run `python tests/chart_browser.py` with Playwright and Chromium. Ten synthetic reviews exercised the rolling hit-rate view, window selection, first milestone, saved review selection and a 390-pixel viewport. This separate browser check passed.
- The package inventory in verification_report.json covers the main test environment. Separate fresh Linux Python 3.12 environment verification installed requirements.txt with binary wheels. After installation finished, pip check and the Docker model initialization command passed using a temporary copy of the official model. MediaPipe 0.10.21, PyAV 15.1.0 and NumPy 1.26.4 ran scripts/check_pose_runtime.py on CPU. It decoded all 15 frames without reporting a golfer. An earlier premature run during package installation failed and was repeated after installation.
- The Compose overlay parsed as YAML. Docker image construction, Windows Python 3.11, real cameras, real swing accuracy and physical mobile devices remain unverified. No model weights, package wheels or private videos are in this ZIP.
