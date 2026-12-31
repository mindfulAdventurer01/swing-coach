# v0.5.7 engineering verification — M07 durable practice archive

**Result:** 112 frontend + 61 backend = **173 automated tests passed**, no skips. Production build and static asset delivery passed; both independent synthetic evaluators passed. These are engineering results, not real-golf or device acceptance.

## New verification

- SQLite schema 1: database reopen across independent instances, review/session/workspace separation, WAL and bounded transactional merge, concurrent duplicate insertion, exact-content retry idempotence, conflict rollback, record/byte limit rollback, schema refusal and foreign database protection.
- Backup round trip into a new database, repeat merge, remove/recover, malformed record atomic rejection, validation of hostile fields, duplicate keys and unsupported content type; local request Origin restrictions retained.
- Frontend: older structurally valid summaries remain readable; malformed/duplicate checkpoints rejected; semantic session and workspace validation; backup validation before merge; recent review ID merging; exact-context evidence and target grouping; distinct sampled fingerprints, first observation retained, unknown/ungraded and true-rotation metrics excluded.
- Browser smoke harness includes generated CFR/VFR/annotation workflow and archive save, select, restore, backup export, delete and merge, with isolated temporary application data. It was **not run** (Chromium unavailable). Its Python syntax was checked.
- The server validates JSON structure and bounds; full profile/session validation is done by the client prior to import/restore. Actual video identity is checked again with the selected local file. Sampled fingerprints cannot verify all file bytes or establish distinct physical swings. Archive is capped at 500 records/60 MiB and stores no video bytes; data is not encrypted.
- Existing source-launcher tests passed on Linux. Windows executable and Docker container/volume behavior are not verified; Docker CLI unavailable. MediaPipe/PyAV/model and real golfer footage remain unavailable. Actual automatic pose and club field accuracy, quantitative ideal targets, calibrated hip/shoulder rotation, iPad and Android acceptance remain open.

**Next:** richer practice-set metadata and tagging, revision lineage, longer-history analytics, comparative export workflow; expand real-world validation whenever suitable environments and footage are available.
