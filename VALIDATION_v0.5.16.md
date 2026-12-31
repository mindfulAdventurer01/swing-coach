# Swing Coach v0.5.16 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for results.

- 171 frontend and 82 backend tests passed alongside the production build, static delivery, numeric round trip and synthetic benchmarks.
- Seven new tests cover prediction without confirmed marks, irregular timing, missing and absent labels, empty timing samples, invalid inputs, manual session requirements and exact-frame grading.
- On Windows try the manual reference workflow in README.md. Verify a mismatched clip is rejected, the current session remains unchanged and the two frame buttons seek correctly. Check an exported report against independently counted frame differences.
- Chromium and Docker CLI were unavailable. Browser interaction, Windows, Docker, mobile and real-world detector accuracy remain unverified.
