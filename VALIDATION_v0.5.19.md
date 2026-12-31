# Swing Coach v0.5.19 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for results.

- 197 frontend and 82 backend tests passed alongside production build, static delivery, numeric round trip and synthetic benchmarks.
- Nine added tests cover repeated saves, duplicate detection, capacity, target distance and units, actual projected offsets, legacy focus loading, shot denominators, invalid inputs and rendered controls.
- For browser acceptance, start a practice focus and rehearse. Load three matching clips, enter strike and carry on two, and reload the browser. Compare the saved progress with the text export. Confirm a renamed copy of an existing recording cannot add an attempt when both fingerprints are available.
- Chromium and Docker CLI were unavailable. Browser interaction, Windows, Docker, mobile and real-world coaching outcomes remain unverified.
