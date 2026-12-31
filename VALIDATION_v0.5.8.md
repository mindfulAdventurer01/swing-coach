# v0.5.8 engineering verification — M07 revisioned practice sets and comparisons

**Result:** 120 frontend + 67 backend = **187 automated tests passed**, no skips. Production build, static delivery and both synthetic pose/club evaluators passed. These are engineering results, not real-golf accuracy or device acceptance.

## New verification

- Archive schema 2 migrates an existing schema 1 database without discarding records and imports schema 1 backups. New schema 2 backups include practice revisions. Unknown future schema remains refused.
- Revisioned practice sets retain roots, parent links, immutable note history and alternative branch heads. Transactional imports accept out-of-order revisions and reject cycles, cross-root references, missing parents, malformed days/tags/camera values, duplicate links and invalid baselines. Deletion protects parent revisions; removed review links remain unavailable rather than rewritten. Full archive review API and practice API verified.
- A concurrency regression revealed a first-open race during SQLite WAL mode selection. Bounded lock/busy retry now applies only to journal mode initialization, not record writes. Repeated concurrent first-open test passed along with idempotence and rollback tests.
- Frontend validates practice metadata and review links, filters current revision heads by tags/text/status/favorite, preserves historical branches, reuses camera setup descriptions, and calculates matched baseline transitions only for later distinct sampled clip identities. Previously saved clips cannot be counted as later retests; unknown, mismatched evidence/targets and true rotation metrics are excluded. Exact checkpoint comparison and Markdown report tested on synthetic inputs.
- Complete bounded archive review option, review-save date window, and target-grade distribution counts/coverage tested. The sampled digest does not prove a different physical swing or entire-file identity. User-entered practice outcomes remain subjective, not causal results. Camera descriptions are not calibration.
- Browser smoke harness extended for practice editor, revision save and full-history load; Python syntax checked. Browser smoke **not run** because Chromium is missing. Docker Compose check **blocked** because Docker CLI is missing. Large-history UI responsiveness remains unmeasured.
- Windows executable and Docker device acceptance, MediaPipe/PyAV/model inference, real golfer/club accuracy, calibrated anatomical rotations, coach-approved ideal targets, iPad and Android acceptance remain pending. The archive remains capped at 500 records/60 MiB, is local and unencrypted, and stores no source video bytes.

**Next:** visual comparison improvements, linked/independent playback, annotated checkpoint contact sheets, more complete repeatability analysis with validated units, real-world coaching/field validation, clean-machine packaging and performance gates.
