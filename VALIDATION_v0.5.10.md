# Swing Coach v0.5.10 engineering verification

- M07-06 now exports a single local swing as a silent H.264 MP4 at normal, half or quarter speed. Users select the drawing, guide and joint layers. Matched P1–P10 positions can carry the highest priority enabled practice result for that frame. Reference ghosts and tentative poses stay out of exports.
- The local service independently indexes input and output, checks every timestamp at the selected speed, validates overlay coordinates and limits the output to 45 seconds and 3,600 frames. The encoder preserves the final frame duration during slow motion. Dense annotations and nonzero starting offsets can prevent export.
- M07-08 verification passed 127 frontend and 78 backend tests (205 total). Synthetic MP4 tests check marked and neighboring pixels, persistent guides, variable frame intervals, high-rate input, slow motion and output duration. Build, static serving and synthetic body and club benchmarks passed. Interactive downloads and Windows/Docker acceptance remain open.
- Next priorities include matched repeatability statistics, real-world coaching and tracking validation, and clean Windows deployment. A two-video composite export remains a possible extension.


## Test scope

The test suite encodes generated black recordings with a single-frame horizontal annotation and a persistent guide, decodes RGB pixels, and checks both adjacent frames for unwanted marks. Tests include 30 fps at normal and quarter speed, 120 fps at half speed, and variable-rate footage through the multipart API. The encoded file duration must agree within 3 ms in these tests. The service checks individual timestamps within 0.5 ms or a smaller fraction of the local frame interval. The browser suite now includes an MP4 download check.

The browser smoke test was blocked. The available Chromium launcher lacks its executable. The Docker CLI was unavailable. Windows native packaging, mobile devices, camera operation, real golfer inference, reference validity and calibrated rotation remain unverified. The optional model and private footage are excluded. See verification_report.json for environment details.
