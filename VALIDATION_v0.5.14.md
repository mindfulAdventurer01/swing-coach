# Swing Coach v0.5.14 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for results.

- 157 frontend and 82 backend tests passed alongside production build, static delivery, numeric round trip and synthetic benchmarks. Five new checks cover nine intervals, independent phases, invalid order, drill selection and phase labels in the rendered controls and report.
- Replay uses simulated media in the tests. Chromium and Docker CLI were unavailable. Windows, mobile devices, real footage, target validity and coaching outcomes remain unverified.
- On Windows, follow the README and compare all phases with the exported report. Check P1 to P2 and P9 to P10 in Edge and Chrome. Verify replay pauses at the selected endpoint and restores speed and loop settings. Repeat with early cancellation and variable-rate video.
- Remove P8 and confirm that Impact never pairs directly with P9. Confirm that P9 to Finish remains available with matching evidence. Disable targets and verify that only measurements appear.
