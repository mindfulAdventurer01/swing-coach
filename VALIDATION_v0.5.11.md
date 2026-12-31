# Swing Coach v0.5.11 engineering verification

- M07-04 now reports matched measurements in recent history, date-filtered full archive and linked practice sets with a baseline. Each series needs three measured clips. It reports the median, median absolute deviation, range, coverage and graded target counts. Six measured clips enable two equal groups by review save time, with a warning when a tighter fully graded group meets its target less often.
- Ten projected metrics are eligible where applicable. A separate ungraded tempo ratio uses confirmed Address, Top and Impact timestamps. Uniform slow motion preserves the ratio. Mark placement and changes of speed within a recording affect it.
- M07-08 tests cover measurement units, unsupported rotations, missing or duplicate identities, mismatched contexts, ungraded observations, ties, outliers, CSV content, server-rendered comparison text and reviews produced by the app's checkpoint engine. The production build, static delivery, both synthetic benchmarks and 214 automated tests passed (136 frontend and 78 backend).
- Limitations include rounded historical values, sampled clip identity, unverified golfer and camera consistency and review save order. Results describe the selected history. Browser interaction, Windows and Docker deployment, real golfer accuracy and coach approval remain open.
- Next work includes retaining raw numeric observations with units and camera metadata, checking compatibility on migration, and validating automatic detection and coaching against labeled footage.


## Reproduction

Run python scripts/verify.py --browser --docker-config after installing dependencies. This run returned the blocked-check exit code 2. Chromium had no working executable and the Docker CLI was unavailable. The React component test renders static markup in Node. It checks comparison messages and counts. File download behavior, interactive review selection and mobile layout still need a browser. See verification_report.json for the test environment.
