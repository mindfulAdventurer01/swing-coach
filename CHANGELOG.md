# Swing Coach changelog

See [Validation](VALIDATION.md) for the current test results and [Roadmap](ROADMAP.md) for detailed engineering history.

## Unreleased

- Draw temporary guides and angles over the video, edit their appearance and limit them to a frame or swing. Closing the toolbar keeps the marks visible during playback.
- Step through indexed frames, slow playback to 0.1×, zoom, pan and use fullscreen drawing. No changes to saved reviews.

## 0.6.0 — Simplified swing review

- Default to manual ChatGPT JSON import. Watch the project’s swing_directory, reuse existing reports by video hash and show the latest findings for each swing.
- Keep automatic offline analysis and offer separately configured paid analysis of sampled frames with explicit confirmation.
- Follow practice swings with one visible wrist and switch between repetitions during playback or from History.
- Show available timing, head shift and torso tilt measurements below the video and in saved reviews.
- Show separate posture and hip feedback for each swing, with projected hip shift and a filming tip when the comparison is unreliable.
- Separate strengths, improvement opportunities and uncertain observations. Give one practice cue for the highest-priority change.
- Add optional Ask Coach chat using local Ollama, the selected swing’s measurements and recent follow-up questions.
- Reopen feedback from History. New imports store analysis metadata only. Existing library data remains intact.
- Retire the old studio screens, alternate build, chart and drawing packages. Keep the measurement engine and saved data formats.
- Keep the palette picker, putting green and unlockable 19th Hole palette on the simplified screen.
- Consolidated validation notes, moved coaching references into `docs/`, and excluded generated verification reports from Git and Docker builds. No application or data migration is required.

## 0.5.25 — Local video library

- Reuse pose analysis for matching video content, even after a rename. Reanalyze explicitly when the model or engine changes.
- Optionally retain original clips, monitor disk usage and delete stored copies or analyses independently.
- Earlier clips need one fresh analysis to populate the cache. Practice archive backups exclude the video library. Back up the entire data directory before removing a Docker volume.

## 0.5.24 — Appearance

- Added browser-specific palettes, a practice green and a bonus palette. Feedback colors stay consistent across themes.

## 0.5.23 — Video studio

- Added collapsible navigation and separate workspaces for editing, coaching and history.
- Introduced short swing summaries with clearly labeled estimated checkpoints.

## 0.5.22 — Import workflow

- Added automatic tracking for new Hybrid and Automatic imports, progress and cancellation above the player, and setup and measurement guidance.

## 0.5.21 — Trends and pose setup

- Added interactive charts and rolling practice results. Standard Python requirements now include pose dependencies. The optional Compose overlay installs the model.

## Earlier milestones

| Versions | Highlights |
| --- | --- |
| 0.5.18–0.5.20 | Cross-swing coaching, practice follow-up and searchable local history |
| 0.5.13–0.5.17 | Sequence feedback, intermediate checkpoint suggestions and multi-clip benchmarking |
| 0.5.9–0.5.12 | Side-by-side playback, annotated exports, consistency metrics and camera metadata |
| 0.5.6–0.5.8 | Camera recording, local launch, durable archive and practice sets |
| 0.5–0.5.5 | Frame timing, editing history, landmark evidence, assisted club tracking and contextual references |
| 0.4 | Early checkpoint review and coaching prototype |
