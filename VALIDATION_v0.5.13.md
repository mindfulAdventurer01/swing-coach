# Swing Coach v0.5.13 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for individual results.

- 152 frontend and 82 backend tests passed. The production build, static delivery and both synthetic benchmarks passed. The numeric round trip covered 28 observations across ten metrics.
- The replay tests simulate the media element. Chromium and Docker CLI were unavailable. Windows, mobile devices, real footage, target accuracy and coaching outcomes remain unverified.
- On Windows, repeat the README example in Edge and Chrome. Check that both frame buttons reach the intended points. Test replay with loop enabled at a different speed, verify that playback pauses on the second frame and that the original controls are restored. Repeat with early cancellation and an indexed variable-rate clip.
- Remove P6 and check that P5 does not pair with Impact. Disable targets and check that no corrective conclusion appears. Restore the original marks and compare the exported report against the displayed measurements before a matched retest.
