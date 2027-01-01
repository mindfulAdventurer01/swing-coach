# Swing Coach — Complete Development Roadmap

**Roadmap revision:** 2.17 | **Prepared:** December 31, 2026 | **Current software baseline:** v0.6.0 simplified review<br>
**Product owner:** User | **Engineering approach:** Windows-first, local-first, coaching-first  
**Live status:** [Swing Coach Development Tracker](https://chatgpt.com/space/page_4bd5a55b8f4c8191a12a58e57f4a2374)  
**Purpose:** The long-term implementation plan, beyond v1.0, for every agreed objective. This is a proposed sequence and acceptance plan, not a statement that future features are complete.

---

## 1. Product vision and definition of success

Build an original personal golf swing coach that records or imports a golfer's swing, automatically identifies body and club positions, measures meaningful movement, compares it against an appropriate reference, and gives immediate visual and practical feedback. It must teach the user how to improve, not simply draw lines or assign a score.

The user should be able to choose a wedge, 9-iron, 8-iron, 7-iron, other iron, hybrid, fairway wood or driver; specify a chip, pitch, half, three-quarter, full or other supported shot; and compare like with like. The app should work for right- and left-handed golfers, face-on and down-the-line views, and different swing lengths.

The ideal experience is: **record or import → select context → analyze → see what is right and wrong → understand why it matters → rehearse a specific correction → record again → verify improvement.**

### Non-negotiable product principles

1. **Feedback first.** Every graded observation must be understandable and actionable, with supportive positive feedback and a small number of high-value corrections. Avoid overwhelming a golfer with ten unrelated swing thoughts.
2. **Meaningful reference, not one universal ideal.** Default reference families are conditioned on club, shot, view and applicable physical context. Allow coach-approved and personal baselines. Distinguish verified ranges from illustrative presets. A single professional's shape is not a universal optimum.
3. **Automatic and manual control.** One toggle switches between automatic, manual and hybrid approaches. The golfer can inspect, correct, pin, hide, or undo automatically generated marks and drawings. No need to accept an automatic result.
4. **Playback at any speed.** Normal, slow motion, scrub, frame stepping, loop, checkpoint navigation and synchronized comparisons. Feedback follows the actual selected frame and is available during playback.
5. **Honest measurement.** Distinguish screen-space projection, calibrated 3D estimation, direct measurements, user-entered values and unavailable values. Never pass off projected hip/shoulder line angles as true axial rotation.
6. **Local by default.** No cloud account required for native or Docker installations. The user's swing footage is private; no automatic upload or telemetry. Optional external services would require explicit user authorization.
7. **Portable architecture.** Windows is the initial supported deployment. Linux, iPad and Android are eventual supported targets; native Android is an explicit goal.
8. **Incremental deliverables.** Keep the development tracker current, package tested releases, retain source and documentation, and make validation status visible.

### What the product will not infer without sufficient evidence

- Ball flight, carry, impact strike quality, face angle, face-to-path, attack angle, dynamic loft or pressure/ground forces from arbitrary uncalibrated single-camera video.
- An anatomical 3D hip turn, shoulder turn, spine angle or wrist hinge as an exact number from an ambiguous 2D projection.
- The medical safety or suitability of a swing, or a guarantee that a visual correction will improve performance.
- A confirmed contact instant from a wrist-height proxy alone. A candidate can be proposed, but ball contact requires visible evidence or confirmation.

Where evidence is missing, say so and offer a way to correct, re-film or enter the missing information.

---

## 2. Requirements traceability — the user's original objectives

The IDs below remain stable across milestones. Acceptance of an objective requires the evidence specified in the relevant milestone, not merely implementation.

| Req ID | User objective | Planned delivery path | Baseline status |
|---|---|---|---|
| R01 | Record and import swing video | M01 import reliability; M06 recording; M10/M11 mobile capture | Local import coded; camera recording pending |
| R02 | Manually draw lines, circles and angles | M01 geometry/undo/interaction QA; M06 workflow hardening | Coded; interactive validation pending |
| R03 | Automatically draw appropriate body/club overlays | M02 body; M03 club; M05 contextual visual feedback | Pose evidence pipeline coded, inference unverified; club seeded visual-only |
| R04 | Toggle automatic, manual and hybrid analysis | M01 state tests; M02/M03 correction provenance | Coded, unverified UI |
| R05 | Measure hip turn, shoulder turn and other positions | M02 descriptive 2D; M08 single-view calibrated estimates; M12 multi-view 3D | 2D measurements only; turn unavailable |
| R06 | Slow motion and normal playback with continuous feedback | M01 playback; M05 synchronized flags; M06 end-to-end QA | Coded, unverified UI |
| R07 | Automatically identify good and poor club/body positions | M02/M03 tracking; M04 references; M05 validated scoring | Provisional user-target grading with frame-evidence gate; validated targets pending |
| R08 | Ideal/reference swing already built in and scenario-dependent | M04 versioned starter references; M07 expansion; M12 calibrated reference families | No validated built-in ideal yet |
| R09 | Support different clubs and shot lengths | M04 taxonomy; M05 conditional cues; M07 broader scenario coverage | Configuration and preliminary cues; unvalidated |
| R10 | Actionable coaching to make the golfer better | M05 coaching/retest; M07 longitudinal progress; M13 personalized coaching | Provisional priorities, drills, positive feedback |
| R11 | Comparison of own swing to baseline or previous swing | M01 playback; M04 matched reference; M07 history; M12 calibrated compare | Side-by-side phase alignment coded |
| R12 | Standalone Windows executable and local web interface | M06 packaging and Windows release | Native Python launcher, no executable |
| R13 | Docker container | M01 image reproducibility; M06 Windows Docker validation | Dockerfile and compose supplied, untested |
| R14 | Linux support | M09 Linux packaged and Docker support | Future |
| R15 | iPad support | M10 browser/PWA first, standalone feasibility decision | Future |
| R16 | Android application | M10 mobile web foundation; M11 native Android | Future |
| R17 | Track engineering development progress | M00 onward tracker, roadmap, validation reports and archives | Live tracker, versioned release archives and validation reports saved |
| R18 | Local practice history and repeat-swing progress | M05 retest workflow; M07 database and trends | Local archive, revisioned practice sets and matched baseline/full-history trends engineering-tested; UI and field acceptance open |
| R19 | Reliable, interpretable measurements and results | All milestones, especially M01, M02, M03, M04, M05, M08, M12 | Engineering tests only so far |

## 3. Implementation audit — v0.4 starting baseline

This is the code baseline, not the first production release.

| Workstream | Implemented to date | Important limitation |
|---|---|---|
| UI | React/TypeScript/Vite, Konva drawing, video controls, manual landmarks, on-frame overlays | Real interactive browser workflow untested |
| Analysis server | FastAPI; optional MediaPipe/PyAV pipeline; bounded local uploads | Model/runtime absent in development environment; mocked endpoint tests only |
| Body | Projected head/hip displacement, torso inclination, elbow, shoulder line tilt, lead arm, setup stance/posture | Cannot establish true 3D rotation; pose accuracy unmeasured |
| Club | Manual grip/head placement and short-range seeded image-patch tracker | No independent automatic club detector; not tested on real club footage |
| Phases | P1/P4/P7/P10 candidates and intermediate P2/P3/P5/P6/P8/P9 heuristics, user confirmation | Synthetic trajectories, not reliable automated events |
| Coaching | User-enabled configurable targets, positive/amber/red/unknown, per-position controls, provisional drills and recurring flags | No validated numeric ideals; coaching efficacy unknown |
| Comparison | Two independent local clips, phase-aligned playback, shared anchors and matching-session metrics | UI synchronization and timebase unverified |
| History | Browser-local summaries, import/export session JSON, saved reference library | Not durable database; original clips stored separately |
| Deployment | Docker configuration, native Python instructions/launcher, compiled web frontend | Docker not run; Windows executable absent; devices untested |
| Validation | Production build, static delivery, 32 frontend + 4 API tests pass | No real footage, approved baseline, Windows, Docker or browser end-to-end test |

The first major investment should be in trustworthy timing, measurement and test infrastructure. Additional polished labels are not a substitute for reliable observations.

---

## 3.1 Active execution record — December 30, 2026 (v0.5, M01 increment 1)

| Task | Stage | Evidence / remaining gate |
|---|---|---|
| M00-08 | Engineering completed | Roadmap retained in source, linked in tracker and packaged in v0.5. |
| M01-01 | Engineering tested, partial | Presented-frame callback uses video metadata mediaTime; coarse events no longer override it, pending seeks block annotation; optional ffprobe index with actual variable-rate timestamps. Browser clock and exact seeking acceptance remain open. |
| M01-02 | Engineering tested, partial | Real generated constant/variable-rate, portrait and rotated MP4, malformed file, time/size limits and optional ffprobe API. More codecs, real phone clips and browser compatibility pending. |
| M01-03 | Engineering tested, partial | Normalized contained-video rect, landscape/portrait/resize/clamp tests; canvas attached to visible content. Mirror/calibrated transform and actual DOM/rotation testing pending. |
| M01-05 | In progress | Clip generation guards, async index cancellation, pending-seek annotation lock; comprehensive mode/reset/manual override tests pending. |
| M01-06 | Implemented, unverified | Initial Playwright/FFmpeg browser smoke harness written and attempted; no working Chromium executable, so NOT RUN. |
| M01-07 | In progress | ffprobe availability/status and local index diagnostics added; full diagnostics, cancellation of server inference and hardware/codec handling pending. |
| M01-08 | In progress | Schema 2 presentation annotation identity and optional index; schema 1 nominal identities retained; pure logic tests pass. Complete validation and migration/round-trip browser checks pending. |
| M01-09 / M01-10 | In progress | Decoder fixtures and reproducible test commands, Docker includes ffmpeg (image not built); validation report added. CI/Docker and full benchmark matrix pending. |

**Verification:** 40 frontend tests and 12 backend tests passed; production build and static asset/status delivery passed. Four backend tests decode original generated clips rather than mocks. No live browser, actual golf footage, pose model, Windows or Docker runtime validation. M01 remains active, not accepted. Next: M01-04/05/06 manual editing history, mode/state cleanup, real browser smoke tests and session validation; proceed with independent code where browser tools remain unavailable.

## 3.2 Active execution record — December 30, 2026 (v0.5.1, M01 increment 2)

| Task | Stage | Evidence / remaining gate |
|---|---|---|
| M01-03 | Engineering tested, partial | Suppress raw body overlays when decoded rotation/aspect or known non-square pixels conflict with displayed geometry; original portrait/containment tests retained. Actual browser and calibrated transforms pending. |
| M01-04 | Engineering tested, interactive unverified | Implemented line/circle/angle/horizontal/vertical, frame or persistent screen-fixed guides, selection, drag/delete, atomic clear, bounded undo/redo, keyboard mappings and schema 3 guide persistence. Pure logic tests pass. Browser/touch/drag and accessibility verification pending. |
| M01-05 | Engineering tested, partial | Shared mode-aware resolver keeps manual/automatic/assisted observations distinct; manual overrides win in Hybrid, Automatic read-only, invalid out-of-frame observations suppressed; stale requests invalidated on session import and FPS identity protected. Browser lifecycle validation pending. |
| M01-06 | Implemented, unverified | Expanded Playwright smoke harness to VFR, two drawing frames, guides, edit history, modes, successful restore and invalid restore. Attempted; NOT RUN due to missing working Chromium. |
| M01-07 | In progress | Explicit local request cancellation and data validation messages; client cancels/discards response but does not guarantee server compute stops. Full diagnostics and benchmark UI pending. |
| M01-08 | Engineering tested, interactive unverified | Schema 3 session validation and migration of schemas 1/2, strict point/shape/time/profile/order checks, optional sampled video fingerprint, validation before commit for primary/reference. 32 MB JSON limit. Actual browser round-trip pending. |

**Verification:** 57 frontend tests and 12 backend tests passed; production build and static assets passed. No interactive browser, real golf footage, pose model, Windows or Docker tests. M01 remains active, not accepted. Next: diagnostics and reproducible test/benchmark runner (M01-07/09/10), then M02 pose groundwork when ready, while preserving open browser gates.

## 3.3 Active execution record — December 30, 2026 (v0.5.2, M01 increment 3 / M02 groundwork)

| Task | Stage | Evidence / remaining gate |
|---|---|---|
| M01-07 | Engineering verified, UI/runtime unverified | Local setup diagnostics and safe export, bounded job registry, progress counts and cooperative cancellation (including before registration); controlled-worker tests passed. Actual pose-runtime cancellation, interactive browser and hardware/codec capability tests pending. |
| M01-09 | Engineering tested, partial | One-command build, test, static delivery, synthetic benchmark, optional browser and Compose config; structured version/status report. npm lock; complete Python dependency lock and clean Windows/Docker image runtime gates remain open. |
| M01-10 | Engineering tested, partial | Independent 2D evaluator with per-view/shot/joint coverage, error, abstention and false-confident invisible-joint observations; generated synthetic fixtures, no real accuracy claim. Real footage matrix and performance/uncertainty validation pending. |
| M02-02 / M02-03 | Groundwork implemented, inference unverified | Bounded presentation-time sampling, explicit approximate fallback, monotonic guard, invalid-point/confidence checks, and conservative multiple-pose withholding. Real inference, orientation, occlusion, handedness, subject identity and calibration unverified. |
| M02-07 | Groundwork implemented | Independent labeled benchmark CLI and synthetic fixture passed. Authorized real, diverse and held-out labeled footage still required; no measured golf accuracy. |

**Verification:** 59 frontend + 29 backend = 88 tests passed, production build, static delivery and synthetic benchmark passed. Browser harness blocked (Chromium missing), Compose config blocked (Docker missing); no real pose inference, Windows or Docker execution. M01 remains active until gates are accepted. Next: M02 pose quality/provenance and timeline alignment while interactive and field validation remain open.

## 3.4 Active execution record — December 30, 2026 (v0.5.3, M02 evidence increment)

| Task | Stage | Evidence / remaining gate |
|---|---|---|
| M01-01 / M01-08 | Engineering tested, partial | Strict per-sample index association, fail-closed time/geometry conflict, schema 4 validated metadata and schema 1/2/3 migration preserving raw points and manual clock. Interactive/browser acceptance pending. |
| M02-02 | Engineering tested, inference unverified | Conservative detected multi-person and torso continuity guard, low/outside/invalid-point distinction, strict timing/geometry gates. Initial thresholds not tuned against real labeled swings; not person identification. |
| M02-03 | Engineering tested, partial | Optional short-gap two-sided display interpolation only between reliable adjacent points; no extrapolation or near confirmed impact; never used for grades. Raw data retained. Causal/validated smoother and real VFR/occlusion benchmark pending. |
| M02-04 / M02-06 | Engineering tested, UI unverified | Per-frame and per-joint evidence, clip coverage, exact-sample navigation, distinct visual-only points, manual correction, current/address missing-joint explanation in feedback. Existing projected body axes retained. Actual UI/overlay geometry pending. |
| M02-05 | Engineering tested, provisional | Candidate inputs exclude invalid timing and low/offscreen observations; multiple plausible swing sequences abstain; exact-frame checkpoint grades, tentative wrist-return impact proxy only. Broader labeled event validation pending. |
| M02-08 / M02-09 | Engineering tested, partial | Frozen synthetic fixtures and deterministic evidence-policy tests; confidence/continuity thresholds remain engineering settings. Real runtime and held-out shot/view accuracy pending. |
| M03 prerequisite | Engineering guard | Seeded club patches have requested seek timestamps only; visual-only until manually placed or future verified presentation capture. Prevent unverified club points from triggering flags. |
| M05 / M07 groundwork | Engineering tested, partial | Metric evidence lists required current/address joints and sources, live side-by-side measurements use presented timestamps, older history comparisons separated by evidence policy. UI/coaching validation pending. |

**Verification:** 78 frontend + 31 backend = 109 tests passed; production build, static delivery and synthetic benchmark passed. Browser and Compose configuration checks were blocked by missing Chromium and Docker. No actual pose inference or platform acceptance. M01 acceptance remains open while M02 engineering proceeds. Next: real-runtime smoke when possible, stronger pose/phase reliability and measurement overlays, then club frame-proof/capture and contextual reference library. No true 3D turns or validated ideal profiles.

## 3.5 Active execution record — December 30, 2026 (v0.5.4, M03 capture and candidate increment)

- M03-01/03/04/05/09: independent FFmpeg/ffprobe decoded-frame capture, bounded bidirectional tracking, orientation/length/round-trip/gap checks, actual indexed timing and seed-provenance gates. Provisional shaft and forearm–shaft angle eligibility restored for matching valid tracked observations; manual precedence and visual-only browser fallback preserved. Schema 5 persists verified capture provenance; 1–4 migrate without inventing it.
- M03-02: independent local grayscale ridge candidate from grip/eligible wrist midpoint on a single decoded frame; contrasting bright/dark line search with abstention for weak or competing candidates. Cyan preview only; distal extent is not a detected head, does not affect grading, and is not persisted. No field accuracy or fully automatic club detection claimed.
- 125 tests passed (88 frontend, 37 backend), production build, static delivery and synthetic body benchmark passed. New actual generated CFR/VFR/portrait video capture checks and synthetic shaft fixtures. No test skips. Browser blocked by missing Chromium, Docker CLI absent. MediaPipe/PyAV/model and real golf dataset still unavailable. No M03 exit/field acceptance yet.
- Next: independent club endpoint benchmark (M03-08), M04 contextual reference coverage/provenance, M05 coaching feedback workflow. Continue engineering without requiring owner installation; real footage and coach validation remain separately gated.

## 3.6 Active execution record — December 30, 2026 (v0.5.5, M03 benchmark / M04–M05 increment)

- M03-08/09: independent 2D endpoint and directed shaft evaluator with strict actual-time matching, absence/occlusion labels, endpoint reversal and abstention accounting; synthetic evaluator fixture passes. Needs authorized labels and measured tracker predictions for field validation.
- M04-01/02/03/05/06/09: catalog v1.0.0 covers all 336 exact club/shot/view/hand contexts; 296 qualitative templates, 40 specialty-review contexts, no invented ideal numeric ranges. Short-shot actual turnaround and optional positions; no context fallback. User-selected matching local reference clip/session can preview and apply draft position-specific angle/stance bands using observed data only, with flags off, illustrative tolerances, immutable source ID/version, one-sample provenance and explicit edits. No global defaults for personal bands, no grading at unmarked frames or conflicting aspect. Schema 6 session and schema 2 library; old schema migrations tested. [Reference coverage](docs/REFERENCE_COVERAGE.md).
- M05-01/02/03/04/05/07/08/10: toggleable live frame flags and named metric highlight; filterable confirmed-position review timeline with measured values, targets, missing inputs, positive/negative status and click-to-seek; matched graded target-state changes, report export with timestamps, source details, corrective rehearsal and retest guidance. Persistent practice task workflow and real coaching review still open.
- 138 tests passed (98 frontend, 40 backend); build, static delivery, synthetic body and club evaluators passed. Browser and Docker config blocked by absent tools; actual inference and real golf video/club accuracy, reference validity, Windows and devices remain unverified. No milestone field/platform acceptance asserted.
- Next: M05 practice action persistence and M06 camera capture / Windows launcher / packaging work; keep field/coach gates independent.

## 3.7 Active execution record — December 30, 2026 (v0.5.6, M05–M06 increment)

- M05-07 / M07-07 groundwork: persistent one-correction practice focus, selected baseline grade/checkpoint/context, rehearsal completion, matching retest guards and optional user-entered strike/carry/feel notes. No causal claim; local browser persistence only. Different clip name/size is not proof of unique swings.
- M06-01/02: video-only camera permission, preview/device and requested quality, stop/limit/disconnect handling, original download; local FFmpeg/ffprobe lossless finalization and direct review import, exact finalized video download. Actual generated streamed WebM and fragmented MP4 tested for remux and index; overlong clips rejected. Browser fake camera harness implemented but not run; physical device validation remains open.
- M06-03: source launcher verified in Linux subprocess for loopback health, fixed default origin, duplicate/conflicting port handling, shutdown and local log creation. Windows batch invokes launcher; candidate packaging PowerShell script for PyInstaller onedir and optional pose, not yet built on Windows. No native EXE acceptance.
- M06-04/05: loopback Host/origin write restrictions and request-size guards tested; non-root Docker account and health check, read-only model mount and no-new-privileges defined. Docker config/image/runtime blocked by missing CLI. No security audit or LAN/public-hosting claim.
- M06-07/10: README recording, fallback, launch, package, model/log paths and local data caveats; validation report and versioned release archive. 153 automated tests (104 frontend + 49 backend), production build, static delivery and both synthetic evaluators passed. Browser, real pose/club inference, coach validation, Windows/Docker and mobile device acceptance remain open.
- Next: packaging and browser/camera device validation when environments appear, M06 performance and release checklist, M07 durable practice/session history and backups. Keep real swing and calibrated rotation acceptance separate.

## 3.8 Active execution record — December 30, 2026 (v0.5.7, M07 durable practice archive)

- M07-01/03: local SQLite archive schema 1 with immutable typed records for session revisions, measurement reviews and explicit practice focus/reference snapshots. Stable sampled clip identity on new reviews; original video is not copied. Archive opens at configurable app-data location, not browser origin. WAL, bounded transactions, ID/content conflict rejection, schema refusal, backup integrity check and portable merge backup. Legacy browser review migration is explicit and idempotent; server automatically archives new reviews. Older session files retain original restore/identity validation.
- M07-02: searchable archive by type, video, club and shot; select saved historical review, original-video session restore, record download and confirmed deletion. Practice focus/reference snapshots can be explicitly restored into browser storage; full golfer profiles, tags, favorites, camera presets and practice sets remain open.
- M07-04: longitudinal target-state trend using distinct sampled-content IDs and first recorded review for each clip, matched context/evidence/geometry/target and same checkpoint/metric. Unknown/measurement-only states and true hip/shoulder rotation do not contribute. Recent-history window only; no composite swing score or causal improvement claim. Sampled fingerprint cannot identify a re-encoded duplicate or validate recording quality.
- M07-07/08: preserve practice focus and reference snapshots in the same backup, with explicit restore confirmation. Tests cover archive reopening, concurrent idempotency, atomic conflict/limit rollback, validation, future-schema refusal, delete/recovery, local-only API boundary and trend qualification. Browser smoke harness expanded with archive round trip.
- Verification: 112 frontend + 61 backend = 173 automated tests; build, static delivery and synthetic body/club evaluators passed. Browser harness and Compose config blocked by absent Chromium and Docker CLI. Windows/Docker device execution, actual MediaPipe/club field validation, calibrated rotations and coach-validated ideal references remain open. See [current validation](VALIDATION.md).
- Next: M07-02 richer searchable practice sets/tags and camera presets; M07-03 stronger revision lineage, backup/device recovery; M07-04 distribution/repeatability and complete archive trends; M07-06 linked/independent comparison and annotated-contact-sheet exports. Maintain M06/M01 acceptance gates.

## 3.9 Active execution record — December 30, 2026 (v0.5.8, M07 practice sets and longitudinal comparison)

- M07-01/02/03: SQLite archive schema 2 migrates schema 1 in place and accepts legacy portable backups. Practice sets carry practice day, optional golfer, exact scenario, goal/correction, expected/actual result, notes, tags, status, favorite and reusable camera-setup descriptions. Link up to 100 archived review IDs and select a baseline. Immutable rooted parent revisions support explicit alternative branches; atomic import validates lineage (no missing parents, cross-set ancestry or cycles), and deletion protects parents with children. Missing review links remain visible rather than rewriting historical practice records.
- M07-04/07: opt-in full archive trend with local review-save date filters and per-checkpoint grade distribution and graded clip coverage; first matching observed review per sampled clip within selected date window. Practice baseline compare requires matching context/evidence/geometry/mode/target and later review-save timestamp; duplicates previously reviewed before baseline, unknown/measurement-only data and unverified true rotation grades do not contribute. Show per-checkpoint baseline/retest values and target-state changes; export Markdown report with goals, notes and caveats. No causal claim, calibrated rotation, true repeatability in physical units or aggregate improvement score.
- M07-08: validate migration, backup, immutable branching, deletion guards, cycle/orphan/cross-root rejection, distinct retest qualification, date windows, coverage counts and report export. Fixed a concurrent first-open WAL switching race and added repeated concurrency regression. Full-history data stays local and bounded by existing archive caps. Browser harness expanded for practice revision and full-history UI; actual interactive validation remains gated.
- Verification: 120 frontend + 67 backend = 187 automated tests passed; build, static delivery, both synthetic evaluators passed. Browser smoke and Compose checks blocked by absent Chromium/Docker CLI. Real footage, calibrated rotations, reference validity and platform acceptance remain open. See [current validation](VALIDATION.md).
- Next: M07-06 linked/independent side-by-side playback and exportable checkpoint contact sheets; M07-04 numeric distribution/repeatability when unit/measurement evidence supports it; M04/M05 scenario-specific coaching and realistic footage tests; M06 platform packaging/performance/acceptance when runtime access permits.

## 3.10 Active execution record — December 30, 2026 (v0.5.9, M07 visual comparison)

- M07-06: Phase alignment, equal real elapsed time from both confirmed Address marks, and separate independent playback controls. Independent stepping uses each available decoded frame index; otherwise stepping is approximate. Original timing is preserved in a distinct table.
- Optional transparent raw reference ghost uses actual presented times, phase drift ≤50 ms, similar displayed aspect ratios and no known context conflict. This is visual screen-space alignment only; no automatic registration, physical calibration or ideal-swing claim. Live measurement comparison additionally requires presentation-clock annotations and matched reference scenario.
- Solo and paired checkpoint PNG contact sheets support confirmed P1–P10 positions. New local FFmpeg color capture independently validates selected decoded timestamps; it deduplicates images, labels displayed-frame approximations separately, and does not attach saved annotations to approximate matches or nominal-clock projects. Eligible landmarks/drawings and persistent guides can be included at exact matches. No new grades are inferred by the export. Annotated moving-video export remains open.
- M07-08: 125 frontend + 72 backend = 197 automated tests passed, including synthetic real CFR/VFR color decode and API bounds; production build, static delivery and both synthetic evaluators passed. Browser harness extended; execution blocked by missing Chromium, Compose by missing Docker CLI. Real golfer accuracy, calibrations, target validity and all platform device gates remain open.
- Next: M07-06 annotated moving-video export; M07-04 matched numeric distribution/repeatability; M04/M05 reference and coaching validation; M06 clean-machine/device/performance gates when runtime access permits.

## 3.11 Active execution record — December 30, 2026 (v0.5.10, M07 annotated video)

- M07-06 now exports a single local swing as a silent H.264 MP4 at normal, half or quarter speed. Users select the drawing, guide and joint layers. Matched P1–P10 positions can carry the highest priority enabled practice result for that frame. Reference ghosts and tentative poses stay out of exports.
- The local service independently indexes input and output, checks every timestamp at the selected speed, validates overlay coordinates and limits the output to 45 seconds and 3,600 frames. The encoder preserves the final frame duration during slow motion. Dense annotations and nonzero starting offsets can prevent export.
- M07-08 verification passed 127 frontend and 78 backend tests (205 total). Synthetic MP4 tests check marked and neighboring pixels, persistent guides, variable frame intervals, high-rate input, slow motion and output duration. Build, static serving and synthetic body and club benchmarks passed. Interactive downloads and Windows/Docker acceptance remain open.
- Next priorities include matched repeatability statistics, real-world coaching and tracking validation, and clean Windows deployment. A two-video composite export remains a possible extension.

## 3.12 Active execution record — December 31, 2026 (v0.5.11, M07 consistency and timing)

- M07-04 now reports matched measurements in recent history, date-filtered full archive and linked practice sets with a baseline. Each series needs three measured clips. It reports the median, median absolute deviation, range, coverage and graded target counts. Six measured clips enable two equal groups by review save time, with a warning when a tighter fully graded group meets its target less often.
- Ten projected metrics are eligible where applicable. A separate ungraded tempo ratio uses confirmed Address, Top and Impact timestamps. Uniform slow motion preserves the ratio. Mark placement and changes of speed within a recording affect it.
- M07-08 tests cover measurement units, unsupported rotations, missing or duplicate identities, mismatched contexts, ungraded observations, ties, outliers, CSV content, server-rendered comparison text and reviews produced by the app's checkpoint engine. The production build, static delivery, both synthetic benchmarks and 214 automated tests passed (136 frontend and 78 backend).
- Limitations include rounded historical values, sampled clip identity, unverified golfer and camera consistency and review save order. Results describe the selected history. Browser interaction, Windows and Docker deployment, real golfer accuracy and coach approval remain open.
- Next work includes retaining raw numeric observations with units and camera metadata, checking compatibility on migration, and validating automatic detection and coaching against labeled footage.

## 3.13 Active execution record — December 31, 2026 (v0.5.12, numeric measurements and camera metadata)

- M07-01/02/04 now store the calculated values and explicit units for ten projected measurements alongside their display text. The consistency engine and CSV use the numeric values when available. Older records remain immutable and retain labeled rounded values. Unknown measurements and anatomical turn estimates have no numeric field.
- New reviews save displayed dimensions, annotation clock, optional indexed file FPS and variable-rate status, plus optional device category, camera height, distance and user-entered capture FPS. Users can copy the selected review's physical setup. Matching separates known setup differences and annotation clocks. Legacy camera data is unknown and can join reviews with unspecified setup and a presentation clock.
- A SQLite view named review_measurements_v1 exposes checkpoint values, grade, target, confidence and camera context. Backups preserve review records without rewriting schema 2. SQL includes duplicate saves and ungraded rows. App trend filters apply separately.
- M07-08 passed 141 frontend and 82 backend tests (223 total), production build, static delivery, both synthetic benchmarks and a generated frontend-to-SQLite backup and restore check covering 28 numeric observations across ten metrics. Chrome interaction and Docker checks remain blocked by unavailable executables.
- Full numeric precision describes storage. Camera calibration, anatomical rotation accuracy, golfer identity and real-world coaching accuracy still require independent validation. Next priorities include paired camera synchronization with recorded clock offsets, camera setup QA, labeled swing benchmarks and Windows deployment checks.

## 3.14 Active execution record — December 31, 2026 (v0.5.13, M05 downswing coaching)

- Compare adjacent confirmed downswing positions from Top through Impact. Each endpoint uses its own target. Feedback distinguishes a new miss, a repeated miss, recovery and two on-target positions. The report includes the measured change and the distance above or below graded limits.
- Jump to either frame or replay the selected interval at quarter speed. Turn a missed target into a rehearsal and a matched retest. Low-confidence observations and missing neighbors cannot establish a sequence. Without targets, eligible measurements remain available for inspection.
- M05 remains partial. These projected measurements cannot establish the cause or exact onset of a fault. The next coaching work covers takeaway and finish, review by a coach and comparison against labeled footage. Windows acceptance stays open. Paired camera timing remains on the roadmap and can proceed independently.
- All 234 automated tests passed, including simulated replay. Browser, Windows, Docker, device and real swing checks remain open.

## 3.15 Active execution record — December 31, 2026 (v0.5.14, M05 full swing review)

- The phase selector covers takeaway (P1–P2), backswing (P2–P4), downswing (P4–P7) and follow-through (P7–P10). All nine adjacent comparisons support frame inspection, quarter-speed replay and phase labels in the exported report.
- Each phase can appear independently once Address, Top and Impact are confirmed. Intermediate marks require confirmation. Missing or weak evidence excludes the affected pairs. The review skips gaps even if a shorter shot omits a position.
- Rehearsals now distinguish setup and takeaway, backswing to the top, release and balanced finish. A practice target remains provisional. A projected angle cannot validate anatomical rotation.
- M05 remains partial. Next priorities include validating checkpoints on labeled clips, reviewing targets with a coach and testing playback on Windows. Dual-camera timing remains deferred.
- All 239 automated tests passed. Browser, Docker, Windows, mobile and real footage validation remain open.

## 3.16 Active execution record — December 31, 2026 (v0.5.15, M02 intermediate checkpoint suggestions)

- M02-05 and M02-08 remain provisional. P2, P3, P5, P6, P8 and P9 now require a supported crossing with consistent landmark orientation. Rapid recrossings, interrupted observations across the crossing and overlapping timestamps can withhold a suggestion.
- The review shows angular offset, observation count, time span and minimum input score. A disclosure lists skipped positions and reasons. Review and confirmation use indexed frame seeking when available.
- 246 automated tests passed. The new fixtures check irregular timing, handedness, missing observations, rapid reversals, near-horizontal noise, timing conflicts and reversed endpoints. They do not establish accuracy on real footage.
- Next steps include comparing suggested frames with independent labels, reporting timing error and abstention by view and shot, and validating playback on Windows. Camera synchronization remains deferred.

## 3.17 Active execution record — December 31, 2026 (v0.5.16, checkpoint benchmarking)

- M02-07 and M02-08 remain partial. A separate manual session supplies P1–P10 reference frames. The detector runs without confirmed marks and uses its own proposed phase boundaries. Shaft observations are assisted.
- Compare decoded frames, inspect signed video-time errors and export per-clip JSON. Missing predictions, out-of-tolerance predictions, explicitly absent events and unscored labels have separate counts.
- 253 automated tests passed. Synthetic cases verify scoring and detector wiring. No real swing accuracy claim follows from these checks.
- Next steps include collecting independent annotations, checking agreement between reviewers and aggregating held-out clips by view, shot and tracking method. Windows and browser acceptance remain open.

## 3.18 Active execution record — December 31, 2026 (v0.5.17, multi-video benchmarking)

- M02-07 and M02-08 remain partial. Aggregate up to 100 per-clip reports by club, shot, view, handedness, tracking inputs, checkpoint or combined club, shot and view. Export the selected summary.
- Version 2 reports carry decoded timestamps and a sampled clip fingerprint. The app recomputes results under a common tolerance and rejects duplicate fingerprints and mixed synthetic and recorded sets. Earlier reports need re-export from their source sessions.
- 261 automated tests passed. Three synthetic examples exercise the summary. Real-world accuracy remains unknown.
- Next work includes inter-reviewer agreement, held-out validation on independent footage and Windows browser acceptance. Dual-camera timing remains deferred.

## 3.19 Active execution record — December 31, 2026 (v0.5.18, coaching across swings)

- Recurrence now checks measurement, checkpoint, target and side of the band across the current swing and five recent comparable clips. A current recovery after two same-side misses receives positive feedback.
- The practice list ranks repeated same-side flags first, then isolated flags and mixed directions. The UI and Markdown report explain the selected evidence. At most two different metrics appear.
- Pattern-specific drills carry into saved practice focus and retest guidance. Mixed directions trigger consistency checks. The guided focus still records one retest at a time.
- 270 automated tests passed. Practice ordering and drill outcomes require validation with a coach and independently labeled swings. Windows, Docker and browser acceptance remain open.

## 3.20 Active execution record — December 31, 2026 (v0.5.19, practice follow-up)

1. M05-07 supports up to 20 matched retests in a saved focus. Each compares to the original recording. The app checks for duplicates and accepts older single-retest saves.
2. M05-01 and M05-07 report change in distance to the selected target band, including progress within the same flag. Older measurements without the raw distance retain grade comparisons.
3. M07-07 adds optional strike quality, target and actual carry in yards and notes for each attempt. Carry error excludes incomplete pairs.
4. M05-08 and M07-04 summarize hits, current streak, strike quality and mean absolute carry error with a per-attempt log and plain-text export.

279 automated tests passed. This increment does not establish drill effectiveness. Open work includes independent coaching review, real swing validation, browser and platform acceptance, and longer-term comparisons across completed focuses.

## 3.21 Active execution record — December 31, 2026 (v0.5.20, local coaching history)

Ten existing roadmap items advanced in the approved history and search workstream. Each line records the scope shipped in this build. Broader milestone acceptance remains open.

| Task | Increment | Remaining acceptance |
|---|---|---|
| M07-01 | Archive a focus, retests and references together in local SQLite | Windows restart and upgrade |
| M07-02 | Full-text archive search, source filters, exact phrases and golf abbreviations | Larger archive usability |
| M07-03 | Open immutable snapshots read-only and recover records through backup merge | Cross-version device restore |
| M07-04 | Compare target hits and strike counts across matched archived focuses with duplicate suppression | Longitudinal field data |
| M07-07 | Suggest a next step from the newest comparable set, including inconsistent contact | Coach review |
| M07-08 | Regression tests for search, deletion, merge and duplicate handling | Real browser backup workflow |
| M05-07 | Finish a practice focus only after the database save succeeds, preserving concurrent edits | Windows interaction tests |
| M05-08 | Preview and export archived practice summaries without replacing the current focus | Owner review |
| M06-05 | Local-only search with scoped results and transient FTS5 storage | Broader security and dependency review |
| M06-07 | Updated Windows and Docker data, search, deletion and recovery guide | Clean-machine walkthrough |

291 automated tests passed. A generated frontend focus containing two retests survived reopening, search, deletion, backup restoration and frontend trend evaluation. Windows, Docker, browser interaction, real footage and coaching effectiveness remain open. Grafana and Elasticsearch remain optional future integrations. Keep SQLite as the source of record.

## 3.22 Active execution record — December 31, 2026 (v0.5.21, analytics and pose setup)

M07-04, M07-07 and M05-08 now cover ten analytics features for matching saved reviews.

1. Local on-demand ECharts rendering.
2. Individual measurements colored by saved grade.
3. Displayed practice target bands when the format is recognized.
4. Three-, five- and ten-observation rolling means.
5. Rolling success rates for fully graded windows.
6. Range zoom and point selection with a keyboard-accessible selector.
7. Source review selection from the trend chart.
8. First hit and current and longest on-target streaks.
9. Best rolling window and non-overlapping recent versus prior counts.
10. Follow-up coaching cues based on recent results.

M02-01 and M06-04 now include the pose packages by default. A second Compose file fetches the model during image build. The lightweight package set remains available. A clean Linux Python installation loaded the official model and ran CPU inference on an empty-scene control. This confirms pipeline operation only.

297 automated tests passed. Headless Chromium passed the synthetic application smoke test and desktop and narrow chart checks. Docker and Windows execution, mobile device acceptance and golf accuracy require separate validation.

## 3.23 Active execution record — December 31, 2026 (v0.5.22, import and coaching)

- New Hybrid and Automatic imports can initiate local analysis once per clip. The browser saves the preference. Manual mode stays manual.
- Tracking progress and cancellation are above the video. Coaching review identifies missing setup components, links to tentative checkpoint suggestions and groups unavailable measurements with specific guidance.
- Checkpoint confirmation and practice targets remain user decisions. The browser test uses simulated model output to verify the workflow. Windows Docker testing with real swings and measurement validation remain open.

## 3.24 Active execution record — December 31, 2026 (v0.5.23, video studio)

The collapsible desktop sidebar and compact touch navigation separate coaching, checkpoints, editing, targets, review, comparison, archive, exports and diagnostics. Only the selected workspace is visible. The initial screen has three setup steps. Switching studio tools keeps the player mounted.

The swing summary uses projected measurements and opt-in practice targets. Estimated checkpoints can generate a labeled preview. Only confirmed positions feed saved results. Real swing accuracy and usability on native Windows and tablet hardware remain open.

## 3.25 Active execution record — December 31, 2026 (v0.5.24, appearance)

Five palettes are available from the header with a bonus palette on the practice green. Selection is local to the browser and independent of practice targets, session exports and tracking. Keyboard navigation, responsive layouts and reduced motion are covered by the browser smoke test. Native tablet and Windows checks remain open.

## 3.26 Active execution record — December 31, 2026 (v0.5.25, local video library)

M02 and M07 now include local caching by exact video content, model and engine compatibility checks, opt-in original retention, storage usage, independent deletion and explicit reanalysis. Manual session snapshots and graded reviews stay separate. A generated clip and simulated pose worker exercised the real browser, local server restart, SQLite persistence and renamed video reuse without another upload. Native Windows and Docker volume recovery still need hardware validation.

## 3.27 Current scope — December 31, 2026 (v0.6.0)

The production flow is now one upload, automatic local analysis, a saved metadata entry and brief feedback alongside playback. A compact history menu restores previous findings. The earlier studio interface has been removed. The small theme picker and putting green remain. Longer-term items below are deferred until the core experience is reliable.

Next, compare the head and posture observations against independently reviewed recordings, measure how often the app abstains, and check persistence after Windows and Docker restarts. Keep the interface simple during validation.

## 4. Release roadmap at a glance

Versions are planning labels and may change as the work is completed. The work is dependency-driven, not date-driven. No fixed completion date or automatic background development is assumed.

| Milestone | Target | Purpose and release outcome | Gate |
|---|---|---|---|
| M00 | v0.1–v0.4 | Working local prototype and project foundation | Completed engineering prototype; limitations retained |
| M01 | v0.5.x (active) | Verified playback, frame geometry, annotation tools and test harness | 109 cumulative tests passed; interactive/browser and runtime gates pending |
| M02 | v0.6 | Trustworthy automatic body tracking and detailed checkpoints | Real annotated pose footage review; confidence/abstention |
| M03 | v0.7 | Automatic club detection and hybrid correction | Localized club on labeled footage; uncertainty surfaced |
| M04 | v0.8 | Contextual baseline library and matched measurement comparison | Valid provenance, supported contexts, approved ranges before grading |
| M05 | v0.9 | Coaching-first review and learning loop | Transparent positives/flags/drill/retest; coaching review |
| M06 | v1.0 | Windows local application + Docker + recording, installer and acceptance | Clean Windows and Docker end-to-end acceptance, documentation |
| M07 | v1.x | Durable practice library, expanded references and improvement trends | Recovery, migrations, matched-condition practice evidence |
| M08 | v1.x | Calibrated single-view measurements and rotation estimates where defensible | Error against independent measurements; unsupported views abstain |
| M09 | v2.0 | Linux deployment and performance parity | Native and Docker Linux acceptance |
| M10 | v2.x | Tablet/mobile web experience (iPad + Android) | Real device recording/import, touch, privacy and installability tests |
| M11 | v3.0 | Standalone Android application | APK/application release acceptance, offline analysis strategy |
| M12 | v3.x | True calibrated multi-view 3D body and club analysis | Synchronized multi-view system and validated geometric accuracy |
| M13 | v4+ | Personalized coaching, long-term learning, optional integrations | Evidence of benefit, opt-in, repeatable validation |
| M14 | Ongoing | Maintainability, releases, security, model monitoring, regression and documentation | Every release has passing appropriate gates |

Parallel dependencies: M01 must establish a trustworthy shared video/data foundation. Body and club work (M02/M03) can overlap, but reference comparisons and coaching must consume explicitly versioned observations. M04 starts with manual measurements before automatic detection is validated. M05 can implement and test its rule engine using synthetic fixtures without implying field accuracy. M06 packages supported functionality, not future promises. M07–M13 are deliberately beyond initial Windows release; they can begin when prerequisites are ready.

---

## 5. Development milestones and task backlog

**Status key:** [x] implemented in the current baseline to the specific scope stated; [ ] open; completion of a milestone additionally requires its exit gate.  
**Priority:** P0 = required foundation/reliability; P1 = core coaching and Windows product; P2 = later platform or capabilities; P3 = optional enhancements.  
**Dependency flags:** E = engineering work can proceed independently on available tools; F = real authorized footage/labels required for empirical verification; C = qualified coaching/biomechanics review; D = actual operating system/device required. A task may have multiple flags. Flags describe dependencies, not an instruction to stop all work.

### M00 — Foundation and scope (v0.4)

- [x] M00-01 Define Windows-first local browser architecture, Docker path and portable analysis boundary.
- [x] M00-02 Implement initial playback/manual drawing, configurable analysis modes and session serialization.
- [x] M00-03 Implement provisional geometric measurements and user-selected scoring profiles.
- [x] M00-04 Implement tentative core and intermediate P1–P10 candidates and user confirmation.
- [x] M00-05 Implement side-by-side comparison, provisional practice plan and local history.
- [x] M00-06 Establish initial deterministic tests; v0.4 has 32 frontend logic and 4 API tests plus production build/static delivery.
- [x] M00-07 Establish persistent project tracker and versioned release packages.
- [x] M00-08 **P0 · E:** Add this roadmap to source, release archives and tracker; retain stable IDs and validation evidence (included starting with v0.5).

**Exit:** Prototype scope complete; no field or platform certification. M00-08: roadmap retained in source, linked from tracker and included in the v0.5 archive.

### M01 — Reliable video, state and engineering infrastructure (v0.5)
**Priority:** P0 | **Prerequisites:** M00 | **Requirements:** R01, R02, R04, R06, R11, R13, R19

- [ ] M01-01 **E:** Audit playback clock, state transitions and asynchronous analysis. Separate clip time, analysis sample time, presentation frame and capture time. Use actual decoded timestamps rather than nominal FPS where available; explicitly label frame-approximate fallback.
- [ ] M01-02 **E/F:** Define video input contract: MP4/H.264 first, rotation metadata, aspect ratios, frame rates, dropped/variable frames, file-size/duration limits, unsupported codec errors; fixture clips must be original or authorized.
- [ ] M01-03 **E:** Coordinate transform layer (video intrinsic → normalized pose → canvas → viewport), including aspect, letterboxing, mirror, portrait, rotation and responsive resizing. Test drawing alignment, pointer-to-image conversions and persistence.
- [ ] M01-04 **E:** Annotation tools: line, angle, circle, horizontal/vertical guide, skeleton/shaft visibility, drag, delete, undo/redo, per-frame vs persistent guide, export/import, keyboard controls and touch-safe handles.
- [ ] M01-05 **E:** Unify automatic/manual/hybrid state; manual override takes precedence for an edited observation; reset and reanalyze independently. No stale overlay when video, reference or analysis mode changes.
- [ ] M01-06 **E:** Deterministic end-to-end browser harness with synthetic video and fixture observations. Test import, seek, normal/slow rates, frame navigation, loop, side-by-side alignment, drawing, export/import, keyboard and mobile viewport. Use automation or actual browser when available; do not mark passing until it runs.
- [ ] M01-07 **E:** Add environment diagnostics (browser support, optional model availability, codecs, server, hardware), clear recovery instructions, cancellation/progress, and safe local error handling.
- [ ] M01-08 **E:** Modularize UI state and contracts, version session schema, introduce migrations and regression fixtures for v0.1–v0.4 data. Separate measurement logic from rendering. Strengthen type and validation checks across API.
- [ ] M01-09 **E/D:** Make reproducible dev/build/test commands; pin dependencies, fixture manifest, artifact checks and Docker smoke-test target. Enable CI or local equivalent; require actual Docker runtime before certification.
- [ ] M01-10 **E:** Add independent test matrix, benchmark scripts, structured diagnostic logs without video content, and per-release known limitations.

**Exit / acceptance:** Synthetic fixtures demonstrate frame/time alignment and undistorted drawing geometry; all deterministic and API tests pass; end-to-end suite passes in a supported browser for core flows; data round-trip/migrations pass; no known data-loss or stale-overlay defect. Docker runtime test is separately recorded if unavailable. Actual footage is not required to implement most work; camera and real video compatibility still need trials.

### M02 — Automatic body tracking and phase detection (v0.6)
**Priority:** P0/P1 | **Prerequisites:** M01 data/time contract | **Requirements:** R03–R07, R19

- [ ] M02-01 **E/D:** Integrate and run optional local pose model and decoder on supported Windows development environment; document model download, version/hash, acceptable license, resource requirements and CPU fallback.
- [ ] M02-02 **E:** Account for video orientation, body visibility, isolated main golfer, handedness, partial occlusion, confidence, depth ambiguity, invalid joints and multiple people. Do not silently switch subject.
- [ ] M02-03 **E:** Temporal tracker with smoothing, missing-data handling and confidence. Compare causal playback and offline smoothing; preserve original observations and avoid interpolating across excessive gaps/impact. No hidden changes to manual edits.
- [ ] M02-04 **E:** Automatic skeleton, head/shoulder/hip centerlines, projected spine/arm segments, body alignment guides, posture and projected stance measurements. Add signed directional measures only when view and coordinate axes make the sign meaningful.
- [ ] M02-05 **E/F:** Refine phase proposals P1–P10 using timestamped continuous body motion and later club evidence, shot context and chronological constraints. Distinguish address from takeaway, top/transition from ambiguous wrist extrema; keep impact candidate separate from confirmed contact. Omit unreached stages in shorter shots.
- [ ] M02-06 **E:** Landmark editor supports confidence visualization, frame-level corrections, undo, reanalysis and provenance; optional user-assisted capture validation (whole body, frame, view, stable camera).
- [ ] M02-07 **F/C:** Build an authorized, diverse annotated benchmark; independent labels for joints and checkpoint intervals, per-view/shot breakdown, held-out swings and uncertainty. Measure error, coverage and repeatability. Record exclusions.
- [ ] M02-08 **E/F:** Tune confidence thresholds against held-out data; fail closed (unknown / review needed), not fabricated movement. Benchmark performance and clipping under occlusion, blur, lighting and wardrobe variation.
- [ ] M02-09 **E/F:** Add automated pose regression tests with frozen fixture outputs and actual inference integration tests when packages/model can run.

**Exit / acceptance:** Real model inference works on authorized footage; benchmark report shows per-view and per-phase errors, coverage and abstention; user can correct frames; no confirmed false event is automatically accepted when evidence is weak. If the model or footage is absent, code can be delivered but tracking remains unverified. This milestone does not claim anatomical turn measurements.

### M03 — Automatic club detection and tracking (v0.7)
**Priority:** P1 | **Prerequisites:** M01; M02 landmark contracts | **Requirements:** R03, R04, R07, R11, R19

- [ ] M03-01 **E:** Define club observation schema: grip, shaft line, distal head point, confidence and provenance (manual/detected/tracked/interpolated), optional club head identity and uncertainty. Retain separate body confidence.
- [ ] M03-02 **E/F:** Evaluate independent detection methods using authorized clips: geometric/line candidates near hands, local image features, and a suitable lightweight learned detector if warranted. Assess accuracy, compute, licensing and failure modes; avoid dependency on existing proprietary app assets.
- [ ] M03-03 **E:** Combine candidate detector with temporal association and opt-in short-range seeded tracker. Use consistency checks (length/position plausibility within perspective), detect shaft/head swaps, motion blur and occlusion; reacquire independently, never extrapolate indefinitely.
- [ ] M03-04 **E:** Keep the fully manual path; permit user to mark grip/head once, repair tracking segments, lock corrections and inspect confidence. Automatic/hybrid/manual remains selectable.
- [ ] M03-05 **E/F:** Draw club shaft line, grip/head, trails and optional address shaft guide. Calculate signed or unsigned projected shaft orientation/forearm-to-shaft geometry; no shaft-plane or clubface claim without calibration. Club angles update on video time.
- [ ] M03-06 **E/F:** Combine club/body motion for P2/P6/P8 horizontal candidates and possible impact; separate visible ball/contact confirmation from geometric proxy. Support blurred frames and confidence suppression.
- [ ] M03-07 **F:** Build labeled club endpoint and contact dataset covering club types, views, grip/head occlusion, low light, frame rates, fast swing and no-club negatives; held-out test footage, annotation protocol and privacy restrictions.
- [ ] M03-08 **E/F:** Measure endpoint error, angular error, frame coverage, false detections, tracking discontinuities, reacquisition and impact candidate timing; tune and validate confidence; benchmark CPU and optional acceleration.
- [ ] M03-09 **E:** Add unit/integration tests for missing clubs, overlapping shafts/body, low confidence, manual overrides and rapid motion; stable exported observations for comparisons.

**Exit / acceptance:** Independent local detector demonstrated on unseen real clips or explicitly retained as experimental; confidence-gated overlays are usable; manual and hybrid fallbacks work; tested metrics identify failure cases. If independent detection is not sufficiently accurate, package a clearly labeled assisted mode rather than claim fully automatic detection.

### M04 — Built-in, conditional reference swing library (v0.8)
**Priority:** P1 | **Prerequisites:** M01; M02/M03 observations (manual observations can start) | **Requirements:** R07–R11, R19

- [ ] M04-01 **E:** Build scenario taxonomy: driver, fairway wood, hybrid, numbered irons individually including 9/8/7 and wedges including pitching/gap/sand/lob; full, three-quarter, half, pitch, chip, punch; face-on/DTL, handedness and capture/calibration category. Mark incompatible/unsupported combinations. Short-swing phases may be absent.
- [ ] M04-02 **E:** Define baseline data contract: reference ID, immutable version, origin/provenance, license/consent, scenario applicability, phase, metric definition, coordinate/calibration requirements, units, range/tolerance, uncertainty, sample count, verification status and review date. Differentiate coach-approved, personal, experimental and unavailable.
- [ ] M04-03 **E/C:** Create original reference templates for supported scenarios, with explicit desired characteristics and allowed variation. Populate numeric ranges only when supported by approved evidence; use illustrative opt-in profiles while awaiting labels. Build in useful reference *families*, not a universal exact sequence or perfect swing.
- [ ] M04-04 **F/C:** Obtain rights-cleared or user-provided exemplars for driver, representative irons and short wedges first; subject consent and appropriate coaching review; mark checkpoints and metrics. Expand individual club/shot combinations only where information is sufficient. Avoid copying protected app assets or downloading unlicensed coaching videos.
- [ ] M04-05 **E:** Reference selection and compatibility engine: exact context, explicit comparable fallback, official supported label, user custom baseline, no confident flags for mismatched camera/shot or incompatible metric units. Support left/right normalization only where valid.
- [ ] M04-06 **E:** Versioned editable profile library, import/export, session references pinned to baseline version, select coach/personal best/custom default. Users can override targets without altering built-in evidence.
- [ ] M04-07 **E/F:** Reference visualization: side-by-side synchronized videos (when available), separate original timing and normalized checkpoint alignment; optional line/pose ghost using matched viewpoint and coordinates. No optical overlay across incompatible views; clear calibration guides.
- [ ] M04-08 **E/C:** Estimate allowed ranges rather than a single value, distinguish measurement uncertainty and reference tolerance. Evaluate different golfers and shot intentions without assuming one exact physical shape.
- [ ] M04-09 **E:** Write reference coverage matrix, profile import/version regression tests, comparison compatibility tests and empty-state UX. User can see which clubs and shot lengths have verified vs provisional coverage.

**Exit / acceptance:** Every scored threshold identifies its source and applies to a compatible scenario. At least an approved starter set is required before claiming validated built-in references; any other club/shot combination is clearly provisional/unavailable. Comparison is usable even without a built-in video, with matched user data or manual markers. Baseline version preserved in history.

### M05 — Coaching intelligence and real-time review (v0.9)
**Priority:** P1 (highest customer value) | **Prerequisites:** M01/M04; M02/M03 for automatic observations | **Requirements:** R06–R11, R18, R19

- [ ] M05-01 **E:** Define coaching rule and evidence model: ID, scenario, checkpoint/window, metric/reliability requirements, target band/source, observed value and difference, priority, positive phrasing, corrective cue/drill, cautions and retest metric. Deterministic core; optional language layer cannot invent measurements.
- [ ] M05-02 **E:** Feedback evaluation state: green within range, amber near/moderate deviation, red clear deviation supported by evidence, gray unknown/ungraded, neutral measurement or suggestion. Color is paired with text/icon. Account for uncertainty near cutoffs; avoid red flags from a single noisy frame.
- [ ] M05-03 **E:** Frame-synchronized feedback timeline and overlays (body, club, target ghost/guide), hover/tap explanation, issue marker, checkpoint navigation, filtering, toggles, manual vs automatic display and slow/normal review. No alert flicker: confidence/temporal persistence, deduplicate related issues, hysteresis.
- [ ] M05-04 **E/C:** Build position-specific coaching matrix P1 through P10 for setup, takeaway, top, transition, downswing, impact, release and finish, conditioned on club/shot/view. Explain what was observed, why it may matter, what is known vs uncertain, and how to verify. Avoid causal ball-flight diagnosis without evidence.
- [ ] M05-05 **E/C:** Rank meaningful patterns across checkpoints and prioritize one primary change and one secondary optionally, versus unrelated positional variation. Positive findings appear alongside issues. Allow user/coach to pin or dismiss a recommendation and record their rationale.
- [ ] M05-06 **E/C:** Original drill catalog: setup checks, takeaway checkpoints, slow-motion rehearsal, pump drill (where appropriate), controlled half swings, wedge distance calibration, and transition/finish drills. Each drill has objective, prerequisites, instructions, reps as appropriate, one swing thought, desired feedback and re-record test. Drills are provisional until reviewed; no guaranteed fix.
- [ ] M05-07 **E:** Practice loop: select correction → store target/checkpoint → perform rehearsal → import/record retest → match context → compare observation and flag → evaluate improvement or request more data. Optional user-entered shot outcome, carry/contact, or external measurements.
- [ ] M05-08 **E:** Summarize swing by checkpoint, positive milestones, important flags, unknowns, confidence, comparison and next practice action. Export plain-language report with timestamped or image references, metric/reference versions and scope.
- [ ] M05-09 **E/F/C:** Rule tests and coaching review on representative examples including acceptable but unconventional swings, shortened shots and misleading camera views. Review helpfulness, false warnings, explanation clarity and drill suitability. Capture feedback from golfer/coach and revise rules without changing historical reports silently.
- [ ] M05-10 **E:** Generate feedback efficiently during normal/slow scrubbing; analysis can run prior to playback. Distinguish recorded-clip analysis from live camera coaching; real-time capture inference is a later gated feature.

**Exit / acceptance:** Synthetic and real approved examples verify that feedback matches evidence, is view/shot-compatible, and distinguishes good, questionable, bad and unknown. Actual Windows beta golfer workflow produces a concise practice plan with one correction and a meaningful matched retest. Red/green states cannot be described as scientifically validated absent M04 evidence and coaching review.

### M06 — Windows beta, camera recording, standalone executable and Docker (v1.0)
**Priority:** P1 | **Prerequisites:** M01–M05 supported subset | **Requirements:** R01–R04, R06–R13, R17, R19

- [ ] M06-01 **E/D:** Build local recording UX: permission-aware webcam/camera selection, preview, start/stop, framing/orientation, capture quality options, replay, import route if recording unsupported. Store original securely; handle permission denial and device disconnect.
- [ ] M06-02 **E:** Finalize integrated workspace: new swing → capture/import → scenario → analyze → inspect/correct → compare → coaching/retest → save/export. First-run explanation, optional model installation wizard, error and recovery states.
- [ ] M06-03 **E/D:** Local Windows native packaging evaluation (e.g., PyInstaller or equivalent launcher bundling backend+frontend; selected after clean-machine tests). Stable application storage, launch local loopback server, open browser, single instance/port handling, shutdown, logs, offline startup, uninstall/data retention.
- [ ] M06-04 **E/D:** Provide Windows Docker image and compose with reproducible dependency layers, health check, non-root where supported, loopback bind, persistent data/model mounts and offline-use guidance after dependencies fetched. Validate optional vision image path and graceful missing model fallback.
- [ ] M06-05 **E:** Operational security/privacy: loopback default, explicit LAN opt-in only, upload validation and limits, arbitrary-path protection, safe JSON imports, dependency/license inventory, local deletion, no unauthorized telemetry, documented data paths.
- [ ] M06-06 **E/D:** Performance on representative Windows CPU, typical clips and optional acceleration; progress, cancellation, UI responsiveness, memory/temporary file cleanup. Optimize decoding/inference and code splitting based on measurements rather than promised speeds.
- [ ] M06-07 **E/D:** User-facing release docs: setup, recording guide, supported formats, camera positioning/framing, automatic/manual/hybrid toggle, interpretation of flags, reference selection, privacy, troubleshooting, data export, update and recovery.
- [ ] M06-08 **D/F:** Clean Windows 11 machine test: standalone executable first-run, local UI, camera, import, analysis, overlays, comparison, review, export, relaunch and uninstall. Test with/without optional model and no network after setup. Test Docker path independently with Docker Desktop.
- [ ] M06-09 **D/F/C:** Owner beta acceptance: real face-on and DTL driver, iron and shorter wedge clips; complete the improvement workflow. Collect anonymized defect reports with permission, confirm core usability and coaching interpretation. Do not require the owner to repeatedly test unfinished components.
- [ ] M06-10 **E:** Release candidate checklist and signed/unsigned distribution decision, versioned ZIP/installer/image instructions, source and tests, changelog, validation report, known issues, dependency notices and rollback path. Fix critical defects before v1.0.

**Windows v1.0 release gate:** supported Windows workflow runs on a clean Windows machine; Docker path verified; documented standalone launcher/executable available; at least import/capture, manual/assisted/automatic supported modes, playback, reference, positive/corrective feedback, saved review and export demonstrated. Show clearly which automated or ideal-profile claims remain experimental. A missing coach-validated ideal or fully independent club detector must not be disguised as complete—either delay the validated claim or release a limited beta with the user informed. True 3D is not a v1.0 requirement but remains an explicit later goal.

### M07 — Practice management and broader coaching coverage (v1.x)
**Priority:** P1/P2 | **Prerequisites:** M06; M04/M05 | **Requirements:** R08–R11, R18, R19

- [ ] M07-01 **E:** Durable local SQLite or equivalent database for sessions, clips, observations, manual overrides, reference versions, coaching findings and practice sets. Migrate local browser histories, keep original videos in user-controlled storage, assign stable clip IDs/content checks rather than filename alone.
- [ ] M07-02 **E:** Track golfer profile, camera setup presets, club, shot, practice goal, timestamps, selected correction, expected/actual result, and notes. Search/filter/tag sessions; manage favorites, baseline recordings and comparison groups.
- [ ] M07-03 **E:** Versioned evidence/history. Preserve old grades/references; when reprocessing, store a new analysis revision and explain changed logic. Backup, restore, db migrations, optional portable export of clips/session/refs, deletion and recovery testing.
- [ ] M07-04 **E/F:** Longitudinal dashboard: comparable samples, repeatability, distribution of measurements, recurring verified faults, improvement since baseline, practice frequency, positive trends. Separate same-clip duplicate saves; no misleading comparisons across views, shots or calibrations.
- [ ] M07-05 **F/C:** Expand coach-approved reference and drill coverage from starter categories to individual numbered irons, fairway woods, hybrids, wedge lengths and common specialty shots. Publish a coverage matrix and reference pack versioning. Allow user/coach-created packs with distinction from validated packs.
- [ ] M07-06 **E:** Side-by-side/ghost comparison refinements, linked/independent playback, phase alignment alternatives, transparent overlays, normalized and original speeds, exportable checkpoint contact sheet and annotated clips (user-owned footage only).
- [ ] M07-07 **E/C:** Practice plan tracking, follow-up review of priority changes and positive reinforcement. Optional shot outcomes, target carry, strike notes, target selection; don't attribute changes to one drill without evidence.
- [ ] M07-08 **E:** Add database and comparison regression tests, privacy controls, consistency and backup QA.

**Exit:** History survives restarts/upgrades; comparable clips and reference revisions are correctly matched; trends are reproducible and not fabricated; broader reference coverage is explicitly evidenced.

### M08 — Calibrated single-view measurement and rotation estimation (v1.x)
**Priority:** P2, important explicit requirement | **Prerequisites:** M02/M03/M04; trustworthy image geometry | **Requirements:** R05, R07, R11, R19

- [ ] M08-01 **E/F:** Camera calibration workflow: lens/camera metadata when available, distortion correction, dimensions, position, orientation, scale using known object or calibration target; detect unsuitable oblique setup. Save calibration per view/device, show quality.
- [ ] M08-02 **E/F:** Robust 2D measurements with signed projected movements where appropriate (sway/slide in observed plane, head motion, torso inclination, lead arm/elbow and shaft). Normalize with explicit body/scene units. Quantify uncertainty and camera repeatability.
- [ ] M08-03 **E/F/C:** Evaluate single-view pose 3D model outputs versus independent calibrated reference. Document ambiguity in axial rotation, perspective, occlusion, model assumptions and individual variation. Clearly distinguish estimated model-space angles from measured 3D rotations.
- [ ] M08-04 **E/C:** Define hip/shoulder turn (pelvis/thorax rotation relative to address/target frame, sign convention, axial rotation vs lateral tilt), X-factor only if compatible, projected hip/shoulder line tilt distinct. For unsupported footage, return unavailable, not a falsely precise angle.
- [ ] M08-05 **F/C:** Assess error and repeatability against independent ground truth for relevant phases and cameras; report MAE, bias, percentiles and coverage. Set defensible uncertainty and abstention; no fixed scoring target before validation.
- [ ] M08-06 **E:** Add calibration/metric version in UI/reference matching/history; show calibration instructions and quality (estimated vs measured vs unavailable), and side-by-side comparisons only for compatible metric definitions.
- [ ] M08-07 **E/F:** Test camera perturbation, lens geometry, handedness and occlusion; document the path to multi-view true 3D in M12.

**Exit:** Calibrated projected measures demonstrated with documented error. Single-view rotational estimates may be exposed as estimates only when independent evidence supports them; if unreliable, leave those numbers unavailable and prioritize M12. Do not declare true 3D achieved solely because a pose model outputs 3D coordinates.

### M09 — Linux (v2.0)
**Priority:** P2 | **Prerequisites:** M06 portability, M07 storage | **Requirements:** R14, R19

- [ ] M09-01 **E/D:** Validate Linux dependency versions, native install/launch/package path and Docker image on representative supported distro (start with Ubuntu LTS; broaden based on evidence).
- [ ] M09-02 **E/D:** Handle platform paths, permissions, local storage, browser/media compatibility, camera access, CPU/accelerator availability and model caches. Avoid Windows-only APIs in analysis core.
- [ ] M09-03 **E/D:** Test real clips, capture, comparison, feedback, annotation and export; parity matrix for Windows and Linux; test upgrades and portable session exchange.
- [ ] M09-04 **E:** Publish Linux setup/installation and release support boundaries, reproducible Docker and native instructions.

**Exit:** Linux native and Docker supported configurations pass end-to-end workflow; unsupported distro/accelerator combinations documented.

### M10 — iPad and Android mobile web / tablet experience (v2.x)
**Priority:** P2 | **Prerequisites:** M06 responsive UI, portable API and privacy design | **Requirements:** R15, R16, R19

- [ ] M10-01 **E:** Responsive touch-first analysis interface: landscape/portrait, large drawing handles and controls, full-screen playback, gesture conflicts, stylus/finger, rotation and accessibility. Preserve desktop power features.
- [ ] M10-02 **E/D:** Test iPad browser and Android browser media import, recording permissions, camera selection/orientation, codec handling, video timebar, drawing and memory pressure. Test actual devices, not only emulated viewport.
- [ ] M10-03 **E/D:** PWA feasibility and optional installable shell, offline UI/data cache and recovery; verify platform-specific restrictions. A cached UI is not proof of offline model inference.
- [ ] M10-04 **E:** Design explicit local-network host mode where tablet/phone accesses user's Windows/Linux host for analysis. Require opt-in, secure transport/authentication where appropriate, no open public binding, storage scope and user-controlled connection. Distinguish this from native standalone execution.
- [ ] M10-05 **E/D:** Evaluate on-device browser inference versus host-assisted analysis; benchmark supported devices, model/codec availability, storage and battery constraints. Choose based on results, not assume parity.
- [ ] M10-06 **E/D:** If standalone iPad operation is feasible via supported local browser APIs, implement/test; otherwise plan a native iPad/iOS app feasibility study, required native runtime/camera/storage, release/distribution constraints and whether the user wants it. Browser host-assisted iPad support and true offline standalone iPad are separate acceptance gates.
- [ ] M10-07 **E/D:** Add mobile transfer/import/export workflow, access controls, device-specific docs and playback/annotation tests.

**Exit:** iPad and Android browser workflows actually operate on supported devices; user understands if analysis uses a local host or runs offline on device. Standalone iPad remains open until independently validated, not counted complete by responsive desktop UI.

### M11 — Standalone native Android app (v3.0)
**Priority:** P2, explicit future requirement | **Prerequisites:** M10 UX and model feasibility; core portable contracts | **Requirements:** R01–R11, R16, R18, R19

- [ ] M11-01 **E/D:** Choose packaging approach based on measured needs: native shell (e.g., Kotlin/Android camera and ML runtime) plus shared UI/core, or suitable hybrid approach with native bridges. Do not assume Python/FastAPI runs unchanged on a phone.
- [ ] M11-02 **E/D:** Native video camera capture/import, permissions, orientation, local files, high-frame-rate availability, native video decoder/player and touch annotations; graceful fallback by codec/device.
- [ ] M11-03 **E/D:** Local inference runtime/model packaging; translate or share measurement/scoring logic and test it against desktop fixtures. Offline analysis, background/cancel patterns, memory/thermal/battery constraints; optional explicit host-assisted path.
- [ ] M11-04 **E:** Shared versioned session/reference/coaching schemas, database migration/export, privacy, Android app lifecycle/recovery and local storage; no required cloud account.
- [ ] M11-05 **E/D:** Integrate workflow and feature parity (manual/auto/hybrid, comparison, good/bad feedback, practice drills, history), clearly label differences from desktop if platform limitations apply.
- [ ] M11-06 **E/D:** Real-device matrix including a modern Samsung Galaxy-class phone, Android versions selected by actual testing, low-memory and permission scenarios, performance and regression.
- [ ] M11-07 **E/D:** Package APK or appropriate signed distribution, user-controlled installation/update instructions, backup/restore, optional store release only if requested and requirements met.
- [ ] M11-08 **D/F:** Owner Android acceptance with captured and imported clips; validate that standalone mode works with no desktop and no network after model/setup downloads.

**Exit:** Standalone Android package operates locally on agreed devices with supported analysis, recording, feedback and review; host-assisted fallback is separate. Mobile limits, signing and supported versions documented.

### M12 — Calibrated multi-view biomechanics / true 3D (v3.x)
**Priority:** P2; strongest route to rotation requirement | **Prerequisites:** M08, M02/M03, independent validation; synchronized cameras | **Requirements:** R05, R07, R08, R10, R11, R19

- [ ] M12-01 **E/F:** Multi-view capture design: face-on and down-the-line or other useful geometry, intrinsic and extrinsic calibration, scale, stable camera mounts, timestamp synchronization, overlapping visible landmarks. Define recommended minimum footage quality and achievable accuracy after tests.
- [ ] M12-02 **E/F:** Synchronize streams using known markers/timestamps and measurable offsets; handle camera drift, rolling shutter and variable frame rate; confidence and interpolation boundaries. Reject inadequate synchronization.
- [ ] M12-03 **E/F:** Triangulate compatible landmark observations, propagate uncertainty, reconstruct pelvis and thorax coordinate systems, wrist/arm/shaft geometry when sufficiently visible, address-relative and target-frame sign conventions. Anatomical segment estimation is not equivalent to motion-capture truth.
- [ ] M12-04 **F/C:** Validate hip and shoulder turns, separation, torso inclination, wrist/club estimates and phase timing against independent motion capture or appropriately calibrated ground truth. Report per-segment errors, calibration sensitivity, coverage, bias and repeatability. Do not infer inaccessible forces or clubface.
- [ ] M12-05 **E:** Visualize synchronized multi-view overlays, optional original 3D stick/segment visualization, measured/calibration confidence, comparison to compatible 3D references, re-calibration UX.
- [ ] M12-06 **F/C:** Develop calibrated 3D reference ranges for supported scenarios using approved footage/measurements; avoid transferring 2D thresholds to 3D.
- [ ] M12-07 **E/F:** Test multi-view synchronization, missing observations, adverse geometry and rapid club motion; benchmark offline computation and possible host/device processing.
- [ ] M12-08 **E:** Merge validated rotation findings into coaching rules, retaining single-camera fallback and manual workflows.

**Exit:** True 3D labels only for independently validated metrics, calibration setups and supported contexts with defensible error bounds. If multi-view hardware/data is not available, deliver the calibration/reconstruction infrastructure as experimental and keep the true-rotation objective open.

### M13 — Personalized coaching and advanced product improvements (v4+)
**Priority:** P2/P3 | **Prerequisites:** M07, verified M04/M05, applicable M08/M12 | **Requirements:** R07–R11, R18, R19

- [ ] M13-01 **E/C:** Personalized baseline from repeated good strikes or coach-approved personal swings; compare to reference family and own repeatability; adapt preferences only with evidence and explicit approval. Retain baseline versions and reset options.
- [ ] M13-02 **E/F/C:** Coaching effectiveness review: which drill/retest patterns correlate with improvement and shot outcomes; separate correlation from causation, avoid automatic escalation based on unreliable history. Evaluate across sessions and conditions.
- [ ] M13-03 **E:** Practice planning across sessions, club-by-club/wedge distance logs, focused reminders only when requested, progressive drills, user annotations and reference notes. Make the learning workflow easy to resume.
- [ ] M13-04 **E/F:** Optional near-real-time post-capture analysis using measured performance; live on-camera overlays only if latency, accuracy and safety/usability are appropriate. Recording remains possible without analysis.
- [ ] M13-05 **E:** Optional report sharing with a coach via user-exported clips/analysis PDF/JSON; user chooses what to share. Do not automatically upload personal videos.
- [ ] M13-06 **E/F:** Optional launch monitor/shot-result integration through documented, authorized data import. Only use actual recorded outcomes, clearly identify external source and measurement units. No promise of a specific proprietary integration without access/licensing.
- [ ] M13-07 **E/D:** Assess native iPad standalone app if M10 browser route cannot satisfy offline needs; choose native runtime, camera, touch, storage and release based on user priority/device feasibility. Keep iPad standalone objective open until user acceptance.
- [ ] M13-08 **E/C:** Optional conversational AI coach constrained to measured evidence, rule IDs and reference sources; must state unknowns, avoid fabrication and never override confidence gates. Any remote AI option explicitly opt-in; local coaching remains functional without it.

**Exit:** Personalization benefits are separately evaluated; privacy, baseline provenance and old session reproducibility maintained; new claims based on evidence, not merely a more confident narrative.

### M14 — Continuous engineering and maintenance (every release)
**Priority:** P0 | **Requirements:** R17, R19

- [ ] M14-01 **E:** Maintain stable task IDs, tracker, source changelog, release version, acceptance evidence and known issues. Package incremental releases with source and instructions.
- [ ] M14-02 **E:** Run automated unit, API, integration, schema, reference compatibility, end-to-end and regression tests appropriate to changed areas; keep test counts and failures honest.
- [ ] M14-03 **E/D:** Maintain clean-platform test matrix; verify installer/image upgrades, storage backups, model updates, rollback, no data loss and offline operation.
- [ ] M14-04 **E:** Review dependency vulnerabilities, open-source licenses and model/fixture permissions; pin and test updates. Avoid collecting sensitive data by default.
- [ ] M14-05 **E/F/C:** Maintain benchmark and reference versions, test drift/error and change thresholds only after documented evaluation. Every changed model/rule/reference must be identifiable.
- [ ] M14-06 **E:** Maintain accessibility, keyboard/touch controls, understandable errors and documentation; promote quality-of-life work based on owner feedback.
- [ ] M14-07 **E:** Keep risk register and architecture decisions updated; if a target is unsupported, preserve that requirement as open rather than silently redefine completion.

---

## 6. Coaching and measurement specification

### 6.1 Checkpoint convention and feedback matrix

P1–P10 organize review by positions; an intermediate projected crossing is a proposal, not proof of a true 3D event. Full-swing positions may not exist in a chip or pitch. All examples below are candidate review subjects, not universal target values.

| Position | Review subject | Potential positive feedback or correction | Key caveat |
|---|---|---|---|
| P1 — Address | Stance, posture, ball/club relation, alignment | Compare stable setup to matched club/shot reference | View and calibration determine what is measurable |
| P2 — Shaft parallel back | Shaft orientation, hand/club relationship, takeaway | Rehearse the visible takeaway against reference | Projected crossing only; perspective matters |
| P3 — Lead arm parallel back | Arm line, torso/pelvis movement, forearm-shaft relation | Compare arm/club relationship and sequence | Not true anatomical wrist hinge from 2D |
| P4 — Top | Swing length, arm/elbow, observed turn/setup displacement | Positive intended length; flag supported deviations | Short shots may end earlier; no universal top |
| P5 — Lead arm parallel down | Transition/arm/club relationship, observed weight-related movement proxies | Review sequence; avoid inferring pressure | Ground pressure not measured by ordinary video |
| P6 — Shaft parallel down | Club/grip relation, projected body angles | Pause/rehearse if matched evidence warrants | Shaft plane/clubface require more than 2D |
| P7 — Impact | Confirmed contact, visible hand/shaft/body relationship | Compare matched strike context; note good position | Contact can be occluded; driver differs from irons |
| P8 — Shaft parallel through | Release, arm/club relation, visible motion | Compare continuous release | Not ball-flight diagnosis |
| P9 — Lead arm parallel through | Finish sequence, projected arm/body relation | Review rhythm and follow-through | Short shots may never reach P9 |
| P10 — Finish | Balance/posture proxy, finish shape, completion | Highlight controlled finish where observable | Do not infer force or clinical stability |

### 6.2 Measurement tiers

| Tier | Examples | Policy |
|---|---|---|
| A — 2D observation | Projected head/hip displacement, elbow angle, shoulder line tilt, torso inclination, club shaft orientation | Label projection, normalization, view, confidence; can compare matched references |
| B — Calibrated plane | Distance/angle within calibrated plane, signed movement with known axes | Show calibration quality; no out-of-plane guarantee |
| C — Single-view model estimate | Possible pelvis/thorax rotation estimates based on a suitable model | Mark explicitly estimated; require independent error evidence; abstain if uncertain |
| D — Calibrated multi-view | Validated 3D pelvis/thorax rotation, segment/club geometry | Show error/uncertainty and compatible reference frames; no unsupported clubface claims |
| E — External/manual | Ball carry, strike outcome, launch monitor, coach label | Identify external source, units and user input; never present as inferred when not |

### 6.3 Feedback event contract

Every flag or positive observation should carry: session/analysis revision, frame/timestamp, checkpoint, club/shot/view/handedness, metric ID and version, observed value and units, uncertainty/confidence, reference ID/version and allowed range, state, explanatory text, evidence/limitations, priority, suggested action and retest condition. Where no compatible target exists, display observation or unknown rather than red or green.

### 6.4 Reference coverage and control

Start with a manageable validation matrix: conventional driver full swing, representative middle/short iron full and half swings, pitching wedge full/half/pitch, and wedge chip where suitable. Add 9-, 8-, 7-irons individually and other clubs, swung lengths and capture views as evidence allows. Use scenario-level families only when coaching review supports the family; do not fabricate per-club numbers to fill missing cells. Support personal and coach-supplied approved baselines alongside the built-in library; reference libraries should be expandable without rewriting the UI.

### 6.5 Golden user workflow

1. User records a 7-iron full swing or imports it, selects face-on camera, handedness and shot.
2. Application checks framing and analyzes; shows confidence, manual/hybrid correction and candidate checkpoints. User confirms impact if unclear.
3. User picks validated compatible baseline or personal reference, toggles automatic drawing and plays at 1× or slow motion.
4. Red/amber/green/gray indicators follow video time. Pausing on a marker explains observed value, reference, uncertainty and meaning. Positive positions are as visible as deviations.
5. The review selects a principal improvement, explains it, suggests a specific drill, and provides a concrete retest.
6. User rehearses, records again and compares matching frames/measurements and contact outcome. Progress history shows reliable improvement or says evidence is not sufficient.

---

## 7. Architecture plan and data contracts

### Current stack and desired boundaries

- **UI and drawing:** React + TypeScript + Vite + Konva currently. Keep a responsive single UI where feasible; refactor core logic into tested modules independent of UI and browser APIs.
- **Desktop backend:** Python + FastAPI on loopback, optional PyAV and MediaPipe pose analysis. Choose future CV/ML components after benchmark/license evaluation. Desktop packages include compiled frontend.
- **Video/timebase adapter:** ingest/capture/decode, presentation timestamps, rotation/aspect, frame seeking, local storage and proxy handling isolated from measurements.
- **Analysis pipeline:** pose observations, club observations, temporally tracked confidence, phase candidates/confirmed marks, measurement engine and calibrations. Store raw/derived data separately.
- **Reference and coaching engine:** validated versioned schemas and deterministic rules; independent of UI, platform, video container and inference model. Future mobile runtime shares tests/data schemas even if implementation differs.
- **Persistence:** SQLite archive schema 2 (immutable session/review/workspace/practice revisions, explicit browser migration and JSON merge backup); compatible schema 1 upgrade; browser cache/focus/reference snapshots; original clips user-managed; further practice/analysis revision expansion planned.
- **Platform adapters:** Windows launcher/installer, Docker, Linux, browser/PWA wrapper, native Android camera/decoder/inference, eventual standalone iPad determination.
- **Optional integrations:** local-only by default, a distinct permission-controlled boundary for LAN host, exports or later external services.

### Suggested repository layout (evolve incrementally, not a rewrite)

```text
swing-coach/
  frontend/              React UI and shared TypeScript logic
  backend/               FastAPI and local processing adapters
  tests/                 API, integration, fixture and acceptance tests
  fixtures/              synthetic or authorized non-private test assets, manifests
  models/                model manifests and download instructions
  references/            versioned baseline metadata/approved packs
  docs/                  architecture decisions, capture and user guides
  platform/              packaging scripts and native adapters as needed
  ROADMAP.md             long-term development plan
  VALIDATION.md          current verification and limitations
  CHANGELOG.md           changes and migration guidance
```

### Core records / schema migration strategy

| Record | Minimum fields |
|---|---|
| Clip | Stable ID/hash, local path/import reference, duration/timebase, dimensions, orientation/capture info, metadata provenance |
| Session | ID, clip ID, golfer/context, camera/calibration, analysis revision, reference version, created/updated times, privacy state |
| Observation | Time/frame, joint/club endpoint, coordinate system, confidence, provenance, visibility, model version |
| Annotation | Geometry, coordinate system, visibility/time scope, manual/auto origin, edit revision |
| Phase | P-code, candidate or confirmed time/window, evidence, confidence, correction history |
| Measurement | Metric definition/version, value/units, calibration/view, uncertainty, validity and missing reason |
| Reference | ID/version, scenario restrictions, target ranges, confidence and provenance, validation status |
| Coaching finding | Evidence/metric IDs, reference version, severity/status, explanation, action, priority and retest |
| Practice/retest | Goal, selected correction, comparable session IDs, user outcomes, validated improvement evidence |
| Calibration | Camera/device/setup, transforms, scale, synchronization, quality, date/version |

Version records, preserve original sources and use migrations rather than silently modifying historical interpretations. Provide portable export with optional user-controlled video inclusion.

---

## 8. Validation strategy and acceptance metrics

Engineering tests prove implementation behavior, not golf accuracy. Every milestone result must distinguish coded, synthetic-tested, empirically validated and platform-tested.

### 8.1 Test layers

- Unit tests: geometry, normalization, confidence/missing data, phase order, reference compatibility, scoring boundaries, data migrations, coaching rules, retest logic.
- API/integration: local upload limits, optional model missing, actual inference, canceled work, media decode, storage/export, versioning, permission and error behavior.
- End-to-end: complete browser workflow from clip import/recording to saved review; controls/overlays, alignment, mode toggle, user correction, playback rate/scrub/step, persistence, keyboard/touch.
- Real footage benchmark: separate held-out clips, clear annotation protocol and independent reviews where feasible. Record camera, club, shot, handedness, FPS, quality, occlusion and whether ground truth is available.
- Device verification: actual Windows first, Docker separately, then Linux, iPad browser, Android browser and standalone Android. Native iPad separate if pursued.
- Coaching review: benchmark whether findings follow evidence, whether instructions are useful, whether acceptable alternative swings are over-flagged, and whether retests are matched.
- Security and recovery: local-only exposure, malformed/untrusted files, data deletion, backup/restore, migrations, crashes and upgrade rollback.

### 8.2 Preliminary engineering acceptance targets (proposals, not measured achievements)

Exact quantitative targets must be ratified after pilot data. They are starting gates for development and must not be marketed as proven accuracy.

| Measure | Proposed evaluation / starting criterion |
|---|---|
| Build/logic regression | Required suites pass; no P0/P1 regression or critical data-loss issue |
| Frame timing | For controlled constant-rate fixtures, checkpoint seek/render within one decoded frame; for variable-rate fixtures, use timestamps and document uncertainty |
| Overlay geometry | Pixel/normalized coordinate reintegration tested across portrait, landscape, letterbox, resize, mirror and rotation; no material visible drift in controlled fixtures |
| Playback sync | Compare shared checkpoint times on controlled clips within a decoded-frame tolerance where decoder permits; record seek latency separately |
| Pose confidence/quality | Measure normalized joint error, visible-joint coverage, abstention and false confidence by view/phase; require pilot baseline before setting production threshold |
| Phase detection | Measure distance from independently labeled event/window in frames and milliseconds, precision/recall and skipped-phase handling; provisional aspiration within a few frames on good footage, not a universal guarantee |
| Club tracker | Report endpoint error normalized to frame/club scale, shaft angle error, coverage and false detections; aspiration median projected shaft-angle error ≤5° on high-quality labeled frames, to be revised based on pilot/coach needs |
| Rotation | Independently measure bias, MAE, percentile error and repeatability; no claimed degree accuracy until ground truth and acceptable uncertainty are agreed |
| Coaching | Evaluate agreement on a labeled set, false-positive flags, uncertain cases, explanation quality and correct reference matching; target zero confident scores for knowingly unsupported/uncalibrated metrics |
| Performance | Record clip duration, analysis runtime, peak memory, mode, device and inference model. Aim initially for smooth playback after offline analysis; analysis latency must be visible and cancellable |
| Portability/privacy | Core workflow passes on listed platform; first-run/setup and offline behavior verified; no unexpected external transfer; backups/restores pass |

### 8.3 Benchmark plan

**Pilot:** 30–60 authorized clips as an initial planning target, not a sufficient final statistical sample; aim for driver, representative irons and wedges, full/short shots, both camera perspectives, varying frame rates and known labels. Include ambiguous/no-club footage, left-handed golfers where available, varied body shapes/lighting/clothing. Keep same golfer/recording series together when creating train/tune vs held-out splits, so testing is not inflated by near-duplicates. Expand based on coverage gaps and error variance. Coach-labeled ranges and independent 3D ground truth are different data requirements; neither substitutes for the other.

Create synthetic pose/club/timestamp fixtures independently now. Real videos must be user-provided, original, or explicitly authorized for the intended use. Keep a data manifest with source, consent/license, allowed uses, quality, annotation and retention. Do not publish private footage with source releases.

### 8.4 Required release evidence

Release checklist: software version, milestone IDs addressed, source package, dependency/model versions, tests run and counts, platform/device, fixture dataset version, empirical results when available, unresolved defects, supported scenarios/reference coverage, installation instructions, security/privacy notes, migration guidance and user-visible limitations. Separate proposed targets from actual benchmark results.

---

## 9. Dependencies, risk and mitigation

| Risk | Consequence | Plan |
|---|---|---|
| Single camera and perspective | Misleading rotation and position flags | Explicit projection, calibration, confidence and multi-view roadmap; no fabricated 3D degrees |
| Club blur/occlusion and high speed | False shaft/clubhead detections | Detector + temporal tracker, manual overrides, high-quality capture, abstain/review and labeled datasets |
| Universal ideal assumption | Good golfer variation could be falsely flagged | Scenario-conditioned ranges, personal baselines, provenance, coach validation and compatible views |
| Inconsistent clips/tempo | Misaligned checkpoints or false comparisons; slow-motion timestamps not physical | Actual timebase/capture metadata, confirmation, original vs normalized timing, quality/compatibility gates |
| Incorrect feedback causes poor practice | User chases meaningless change | Evidence-linked flags, coaching review, one cue, actual shot quality and matched retest |
| Too much data/no prioritization | Confusing coaching experience | Summary, one prioritized correction, positive reinforcement, expandable detail |
| Model runtime or CPU too slow | Long analysis or unstable playback | Analyze offline, progress/cancel, performance benchmark, cache, model adapters and CPU fallback |
| Windows packaging/model distribution | Difficult setup; dependency or permission failure | Reproducible builds, clean-machine test, native executable plus Docker, diagnostics/rollback |
| Mobile platform limits | Video/codecs/inference/storage differ | Separate mobile host-assisted/standalone gates, actual device test, native adapter feasibility |
| Private video and model rights | Privacy or licensing problems | Local-first, no unauthorized upload, authorized dataset/model provenance, clear deletion/export |
| Storage upgrades/reference drift | History changes or loss | Stable data IDs, schema/metric/reference/model versions, migrations, backups, immutable prior results |
| Unavailable footage/device/test tools | False confidence in completion | Continue E work independently, label unverified work, later gated validation and report blockers |
| Excess scope | Delayed usable feedback | Windows-first release; layer functionality, preserve later goals; no forced rewrite |

---

## 10. Development execution and progress tracking

### 10.1 Next work queue before the owner installs

Work in this order; switch to other engineering tasks if a live validation dependency is unavailable.

1. **M01-01/02/03:** Accurate timebase, media compatibility and drawing coordinate geometry; deterministic video fixtures and timestamp tests.
2. **M01-04/05/06:** Regression-test annotation and playback mode controls through end-to-end browser harness; fix any discovered defects.
3. **M01-07/08/09/10:** Diagnostics, data schema, migrations, repeatable commands and fixture/benchmark framework.
4. **M02-01–06:** Actual local pose pipeline where available, confidence/temporal tracking, body overlays, candidate checkpoint evidence and manual correction.
5. **M03-01–06:** Club detection/tracker architecture, independent candidate detection methods, fail-closed behavior and manual fallback.
6. **M04-01–03/05–09:** Reference profiles, compatibility/provenance, configuration coverage and comparison/refinement. Begin with explicit experimental presets unless reviewed baseline data exists.
7. **M05-01–08/10:** Feedback and drills rules, positive/red/amber/unknown timeline, clear explanation and practice/retest workflow using deterministic fixtures.
8. **M06-01–07:** Windows packaging readiness, camera flow, storage/security and documentation; run validation where Windows/device/model tools are accessible.

Continue synthetic test/engineering work in parallel with designing the real-footage/coach benchmark. When a dependency is unavailable, record it in tracker rather than pretending it passed. Keep M07+ interfaces in mind while developing the core. Do not postpone feedback mechanics until all tracking is perfect: manual or fixture observations are sufficient to develop/test the coaching engine, while automatic accuracy remains gated.

### 10.2 Tracker statuses

Each stable task ID or workstream has one of: Not started; Ready; In progress; Implemented (unverified); Engineering tested; Field validated; Platform verified; Accepted; Blocked; Deferred. “Implemented” and “accepted” are different. Use dependencies and acceptance gates to decide status. No estimated percentage should be invented from heterogeneous tasks; report milestone gates and verified task counts instead.

For each development batch:

1. Select a ready task and its acceptance evidence.
2. Read latest source and roadmap; avoid repeating already completed work.
3. Implement and test; add regression coverage.
4. Record what passed, what failed, and real validation gaps.
5. Update current milestone/task status and roadmap if scope/decision changes; retain stable IDs.
6. Save versioned build/archive and validation report when appropriate. Update the [live development tracker](https://chatgpt.com/space/page_4bd5a55b8f4c8191a12a58e57f4a2374) with latest release and next active task.
7. Do not claim ongoing unattended work or precise dates absent an actually scheduled execution mechanism.

### 10.3 Owner involvement and decision gates

No need to install v0.4 merely to enable the development work above.

| When | Owner input / external resource | Why it matters |
|---|---|---|
| First pilot dataset (M02/M03/M04) | Authorized example clips, preferably face-on and down-the-line driver, iron and wedge; normal capture metadata and intended shot | Empirical accuracy and reference calibration; other authorized footage can support early validation |
| Reference validation (M04/M05) | Coach-approved examples/ranges or qualified review | Establish meaningful targets and drill guidance; provisional presets cannot serve as authoritative ideals |
| Windows beta (M06) | Windows machine, recording/import workflow, usability and actual practice feedback | Confirm install, device compatibility and user experience |
| Longitudinal practice (M07/M13) | Comparable swings over time and optionally shot outcomes | Test usefulness of progress tracking, avoid false improvement |
| Rotation research (M08/M12) | Calibrated synchronized cameras and independent measurements/biomechanics review | Meaningful true hip/shoulder rotation accuracy |
| Linux/iPad/Android (M09–M11) | Real target devices/environments when ready | Platform acceptance, not just a responsive layout |

Decisions proposed, not yet final: exact packaging technology, database persistence migration details, supported minimum device versions, club detection model, calibrated rotation validation thresholds, native iPad strategy, and optional coach sharing/launch monitor integration. Choose autonomously when the decision is reversible and supported by evidence; seek input if it changes users' privacy, requires new hardware, licensing, cost or intended workflow.

---

## 11. Final product acceptance — beyond v1.0

The full roadmap is successful when the user can record/import on supported desktop and mobile platforms, locally analyze a range of golf shots, choose auto/manual/hybrid drawing, and see trustworthy time-synchronized feedback and matched reference comparisons. The interface must provide specific positive observations, prioritize high-value deviations, guide a practice rehearsal and objectively compare a suitable retest. The user can save, revisit, export and compare sessions safely, and understand evidence, uncertainty, camera requirements and versioned reference provenance. Calibrated hip/shoulder turn is separately accepted only after defensible measurement validation; if more hardware is necessary, that need is explicit.

**Windows v1.0 is a checkpoint, not the endpoint.** Real progress means both software capability and demonstrable coaching utility. Keep working toward Linux, iPad, Android standalone, calibrated multi-view biomechanics, richer reference coverage and personalized improvement until the corresponding acceptance criteria are met.
