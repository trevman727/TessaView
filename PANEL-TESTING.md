# v1.2 candidate 3 — panel controls and minimum size

- Individual panel controls are in a dedicated drawer, opened from the Panel selector in the expanded global toolbar. Empty panels also have an Add button.
- Hide HUD closes the drawer and removes the top toolbar. H or right-click a divider to restore it.
- Players have a minimum 400 × 300 CSS pixel layout; four-pixel gutters contain resize handles. Scroll the grid when the available viewport is too small.
- Tests: npm test (15 automated tests). Browser and production build verification are still required.
- Verify opening/switching/closing panel drawers does not replace or restart players. Verify Add, Skip, Retry, individual queue selection and reordering, global queue, timestamps, Play Ready, all layouts, narrow browser viewport, and resize limits. Visibility-based pausing is a future change; offscreen panels can still play.
