# Swing Coach v0.5.12 engineering verification

- M07-01/02/04 now store the calculated values and explicit units for ten projected measurements alongside their display text. The consistency engine and CSV use the numeric values when available. Older records remain immutable and retain labeled rounded values. Unknown measurements and anatomical turn estimates have no numeric field.
- New reviews save displayed dimensions, annotation clock, optional indexed file FPS and variable-rate status, plus optional device category, camera height, distance and user-entered capture FPS. Users can copy the selected review's physical setup. Matching separates known setup differences and annotation clocks. Legacy camera data is unknown and can join reviews with unspecified setup and a presentation clock.
- A SQLite view named review_measurements_v1 exposes checkpoint values, grade, target, confidence and camera context. Backups preserve review records without rewriting schema 2. SQL includes duplicate saves and ungraded rows. App trend filters apply separately.
- M07-08 passed 141 frontend and 82 backend tests (223 total), production build, static delivery, both synthetic benchmarks and a generated frontend-to-SQLite backup and restore check covering 28 numeric observations across ten metrics. Chrome interaction and Docker checks remain blocked by unavailable executables.
- Full numeric precision describes storage. Camera calibration, anatomical rotation accuracy, golfer identity and real-world coaching accuracy still require independent validation. Next priorities include paired camera synchronization with recorded clock offsets, camera setup QA, labeled swing benchmarks and Windows deployment checks.


## Reproduction

Run python scripts/verify.py --browser --docker-config with dependencies installed. The verifier distinguishes blocked checks from failures. The browser launch lacked Chromium and the Docker CLI was unavailable. Windows, physical device behavior and real golf footage remain unverified.

The generated review test creates observed screen landmarks for three positions, passes the actual frontend review through SQLite, exports JSON, restores to another database, and compares every numeric value in the SQL view with the original. Other tests cover display rounding, mixed legacy backup data, contradictory units and values, clock matching, camera geometry, setup conflicts and CSV precision.
