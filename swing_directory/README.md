# Swing Coach inbox

Save your downloaded ChatGPT report here as a UTF-8 file ending in `.json`. The filename is up to you. The server reads this folder at startup and every five seconds. Leave reports at the top level. The scanner ignores hidden files, subfolders and symbolic links. The browser polls every five seconds, so allow about ten seconds for updates.

The simplest way to get the right format is to select **Choose video → Copy prompt** in Swing Coach. Attach that original clip in ChatGPT, paste the prompt and include your swing context. For example, “Right-handed, pitching wedge, three-quarter practice swings.” Save the JSON here or use **Import ChatGPT JSON** to have the app place it here for you. If the app cannot write to this folder, save the file directly using your file manager.

## Asking ChatGPT without opening the app first

Attach the clip and the example below with this request.

> Analyze each visible golf swing in this clip. Return a downloadable JSON file matching the example and the rules below. Replace the example values with the actual original filename, SHA-256 of the original video bytes, current UTC timestamp and observations. If you cannot calculate that hash or inspect the video, tell me and stop. Look at posture, hips, timing and club position. Distinguish visible strengths, improvements and uncertainties. Avoid guessing impact, 3D angles or measurements.

This fictional example shows the required keys. Its placeholder hash will never match your clip. Use the app's prompt if ChatGPT cannot access the original bytes.

```json
{
  "schema_version": 1,
  "video_name": "practice.mp4",
  "video_sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "generated_at": "2026-12-31T15:00:00Z",
  "swings": [
    {
      "start_seconds": 1.25,
      "strengths": ["You held your finish without taking a step."],
      "improvements": [],
      "uncertain": ["Your hips were partly hidden at the top."],
      "next_step": "Keep the same balance on your next rehearsal.",
      "measurements": [
        {"label": "Finish hold", "value": 1.5, "unit": "s", "detail": "Visible hold in clip time"}
      ]
    }
  ]
}
```

- One file per video, up to 512 KiB. Use a lowercase 64-character SHA-256 and ISO date with time zone. Keep all fields and omit extra keys.
- Include 1–30 swings in chronological order with distinct start times from 0 to under 45 seconds. Use the playback timeline of the original file.
- Include at least one observation across strengths, improvements and uncertain. Each list takes up to four strings of 240 characters each. Use null for an unavailable next step.
- Use up to 12 measurements with distinct labels, numeric values and text fields of at most 48 characters. Use an empty list if none are supported.

## Storage

The database groups reports by original video hash and analysis mode. Identical swing content is stored once even if the filename, timestamp or formatting changes. Different findings create a revision. History shows the most recent distinct report by generated_at, breaking ties by insertion order. Give a corrected analysis a newer timestamp. A renamed copy of the same video will match. Re-encoding changes its hash.

Invalid files are listed in the app and retried. Removing a file after import leaves the database entry intact. Keep a backup of your JSON and your database. Only this README belongs in Git. Local files are unencrypted and may also be synced by your operating system or backup software.
