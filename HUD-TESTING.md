# v1.2 — Candidate 2: global toolbar and Play Ready

Based on the v1.2 playback candidate plus the tested `playerVars.start` timestamp patch. No dependency versions changed. `npm test` now runs the Node regression tests.

Changes:
- Global toolbar and global queue are in document flow, not layered on players. A 22px collapsed strip reserves space for the toggle. Collapsing closes the global queue and restores the previous grid proportions.
- Play Ready counts initialized, newly cued entries that have not played in the current player session. It snapshots their entry IDs at click time; later queue replacements cannot inherit the click. A restored video or explicit Retry is considered freshly cued. Previously played/paused entries are not counted.
- Play All and Pause All remain separate. Neither queue advancement nor page startup initiates playback. Twitch remains manually advanced; Ready/Play events track fresh entries.
- The initial timestamp parameter and existing per-entry persistence remain intact.

Browser checks:
1. Run `npm test` (10 tests), `npm run build`, `npm run dev`.
2. Use a 3x3 layout. Expand/collapse the toolbar and global queue while playing; check that positions and relative grid sizes persist and no player restarts. Check that top-middle native controls remain clickable.
3. With two videos newly cued, one already playing and one manually paused, click Play Ready. Only the two fresh entries should start. Check counter decreases; newly queued replacements stay paused and increase counter once cued.
4. Confirm Play All/Pause All, natural end, skip, queue reorder and refresh timestamps still work. Test Twitch if available.
5. Resize dividers while toolbar is open/closed; collapse should restore previous proportions.

Limitations: simulated YouTube session tests and source syntax checks passed; actual browser/UI integration and production build need verification in Codespaces. Minimum 400x300 player dimensions, individual HUD redesign, visibility-based pausing, and formal platform policy review remain outstanding. No deployment is included.
