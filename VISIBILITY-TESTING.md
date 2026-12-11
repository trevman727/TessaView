# v1.2 final feature candidate: visibility safeguards

Baseline: panel-sizing candidate + HUD focus patch + panel drawer heading shortened to `Panel N`.

- Keep visible unfocused windows playing. No `blur` or focus-based pausing.
- When the browser reports a hidden tab/window, pause playing/buffering YouTube and Twitch players. Save YouTube progress before pausing.
- Use IntersectionObserver to pause any video stage with at most half of its area visible; visible panels continue independently. Fullscreen a single embed: pause other panels where the browser exposes fullscreen state.
- Play All and Play Ready act only on eligible visible panels; Pause All still addresses every panel. Play Ready counts visible ready entries only.
- Returning to visibility never triggers play. The user must start/resume manually. Queue transitions still cue the next entry without playing.
- Browser-reported visibility does not reliably detect every kind of window occlusion. Cross-origin media player pause commands are asynchronous; verify real embeds in Firefox.

## Run

`npm test` (24 tests, including simulated visibility and playback cases)

`npm run build`

`npm run dev -- --host 0.0.0.0`

## Browser acceptance tests

1. Start multiple videos, click another application on a different monitor; playback continues.
2. Switch to another browser tab for ten seconds and return; all players remain paused at the expected positions. Repeat with minimize/restore.
3. Shrink the viewport enough to scroll the grid; scroll a playing panel more than halfway out of view; it pauses and other visible panels continue. Scroll back; no automatic resume. Play All starts only visible panels.
4. Newly cued offscreen panels do not count toward Play Ready until visible. Previously played panels paused by visibility are not Play Ready entries.
5. Fullscreen one native player; other panels pause. Exit fullscreen; no automatic restart. App-wide fullscreen should retain visible playing panels.
6. Repeat tab/minimize/scroll checks with Twitch live and VOD embeds; no automatic advance on Twitch completion.
7. Recheck queue advancement, simultaneous completions, independent timestamps on refresh, Retry, all HUD states and minimum panel dimensions.

No public compliance approval is implied. Actual provider integrations need browser validation.
