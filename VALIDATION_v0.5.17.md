# Swing Coach v0.5.17 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for results.

- 179 frontend and 82 backend tests passed alongside production build, static delivery, numeric round trip and synthetic benchmarks.
- Eight new tests cover shared tolerance, pooled error denominators, checkpoint labels, context groups, duplicate and legacy reports, malformed input, negative-only sets and synthetic isolation.
- For browser acceptance, use the README example. Verify the expected totals and check the summary JSON. Try a duplicate report under another filename. Check narrow-screen table scrolling, then clear the set.
- Chromium and Docker CLI were unavailable. Browser interaction, Windows, Docker, mobile and real-world accuracy remain unverified.
