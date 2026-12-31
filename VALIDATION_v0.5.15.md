# Swing Coach v0.5.15 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for detailed results.

- 164 frontend and 82 backend tests passed alongside the production build, static delivery, numeric round trip and synthetic benchmarks.
- The intermediate detector uses a vertical component noise band of 0.035 relative to line length, a maximum gap of 100 ms between observations and a maximum support window of 200 ms. The chosen sample must have a normalized vertical component at most 0.21 in magnitude. These thresholds are provisional. Sparse footage may require manual marking.
- On Windows check the suggested frame against the decoded timestamp in Edge and Chrome. Test slow motion and variable-rate clips, review skipped positions and verify that manual marks persist. Compare against independently marked left- and right-handed swings. Record missed suggestions separately from incorrect suggestions.
- Chromium and Docker CLI were unavailable. Windows, mobile, browser playback, real footage and scoring validity remain unverified.
