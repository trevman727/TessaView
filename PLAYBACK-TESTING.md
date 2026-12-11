# TessaView v1.2 — playback reliability candidate 1

Based on the v1.1 source archive. This is not the full v1.2 release. The HUD, minimum dimensions, visibility pause, Play Ready, and legal/API work are intentionally deferred. Existing layout and queue storage keys are retained. The first restored YouTube entry in each panel can migrate its old timestamp; new entries use individual queue-entry keys. Already lost timestamps cannot be reconstructed.

## Validation
- `node --test tests/youtubeSession.test.js` (mock-player tests; no npm dependencies required).
- `npm ci` then `npm run build` and `npm run dev` in the TessaView Codespace.
- Real YouTube/Twitch playback and browser storage must be tested in the browser. Codespaces preview has a different storage origin from production; use disposable test queues.

## Browser tests
1. Add a short YouTube clip and a second one to a panel. Neither should start automatically. Start the first using native Play; at the end the second should cue without playing. Start it manually.
2. Leave a single video in a panel and add a few links to the global queue. The next global entry should cue when the current one finishes, without replacing the iframe if both are YouTube. Test more than one panel ending at roughly the same time.
3. Play several panels, seek a minute or two in each, and allow a few seconds to save. Refresh. All should remain paused. Play All should resume near the recorded timestamps. Close/reopen the same preview URL and repeat.
4. Reorder a queue while a non-first entry is playing; refresh and check that the same entry and progress return. Test a repeated video as two separate entries.
5. Click Retry on a playing panel; the others should keep playing. After it cues, manually play it and verify its timestamp. Try an unavailable YouTube video; the panel should expose Retry/Skip rather than stay blank indefinitely.
6. Test Play All and Pause All with fully ready players, plus Twitch playback and manual Skip. Commands issued before a player is ready are intentionally not replayed later.

No changes to production have been made. Do not deploy until the real-browser tests pass. Playback is explicitly manual in this candidate, but that does not constitute platform compliance approval.
