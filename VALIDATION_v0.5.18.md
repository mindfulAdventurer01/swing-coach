# Swing Coach v0.5.18 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for results.

- 188 frontend and 82 backend tests passed alongside production build, static delivery, numeric round trip and synthetic benchmarks.
- Nine added tests cover history matching, renamed and repeated saves, recency, opposite-direction misses, recovery, practice ranking, disabled grading, drill selection and focus persistence.
- For browser acceptance, save two matching swings with the same checkpoint above target. Check the next swing inside the band, then below it. Inspect the recovery and mixed-direction guidance in the panel and Markdown. Reload a saved focus and verify that the same rehearsal survives.
- Chromium and Docker CLI were unavailable. Browser interaction, Windows, Docker, mobile and coaching effectiveness remain unverified.
