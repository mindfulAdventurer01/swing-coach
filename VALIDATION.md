# Swing Coach v0.5.20 engineering verification

Run `python scripts/verify.py --browser --docker-config` with dependencies installed. See verification_report.json for individual results.

- 202 frontend and 89 backend tests passed. The build, numeric round trip, static delivery, searchable focus round trip and synthetic evaluators passed.
- Five new frontend tests cover save failure, concurrent changes, deduplication, comparison isolation and contact-aware follow-up. Seven new backend tests cover scoped queries, abbreviations, exact phrases, invalid queries, privacy, local API boundaries, fallback and backup recovery.
- The new scripts/check_focus_history.py test creates an actual frontend workspace with two synthetic retests, saves and reopens it, searches, deletes, verifies absence and restores a backup to another file. It checks the recovered measurements and strike summary in frontend code.
- On Windows, test the README workflow using Edge and Chrome. Check long notes, search selection, archive capacity errors and backup merge. Verify that restoring a workspace requires confirmation and previewing it does not change the active focus.
- Chromium and Docker CLI were unavailable. Browser interaction, Windows, Docker, mobile, maximum-capacity latency and coaching effectiveness remain unverified.
