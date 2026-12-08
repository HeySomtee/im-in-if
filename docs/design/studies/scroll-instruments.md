# Scroll instruments and two-tone identity

December 8, 2026. The owner requested designed global and internal scrollbars, especially the horizontal Fits pad, plus a contrasting word in the logo. Preserve the approved app layout, density, opening and Fit cue.

Mode: Operate. A person inspecting an exchange needs to reach offscreen offers without losing their position or accidentally changing terms. The memorable detail is a drafting instrument: etched divisions beneath a proportional glass handle, with a readout showing the actual visible percentage of the board. This is navigation, not transaction progress.

- Global/native scrollbars: a 12px recessed graphite channel, sand/ice metal thumb and small center grip. The light archived theme receives bronze/paper colors. Platform implementations using standard scrollbar colors retain native geometry; OS overlay visibility remains platform controlled.
- Horizontal Fits pad: `ScrollSurface` retains native overflow, touch, trackpad, wheel and keyboard behavior. It adds a proportional range control, page-step arrows and actual visible-window percentages only when content overflows. Dragging the handle moves the real scroll position; native scrolling updates the control. Resize/content replacement are observed. No vertical-wheel remapping or page-scroll interception.
- Keyboard: focus the region for native scrolling or the range for arrows/Home/End. Accessible labels and visible focus remain. Touch controls are 44px. Reduced motion uses immediate button steps; forced colors restores the native scrollbar instead of the decorative rail.
- The stacked I’m In remains warm sand; italic If uses glacier blue `#9ed8ec`, consistently in the header, opening and valid-Fit cue. Forced colors uses CanvasText.

Validation: `npm.cmd run check` passes typecheck, 11 existing domain/policy tests and production build. Browser checks cover range dragging, arrows/Home/End, page-step buttons, native-scroll synchronization, resize, overflow/no-overflow, partial/full bids and forced-colors fallback. At 1366, 1024, 880 and 390px there are no page errors, document overflow or axe A/AA violations. Native-bar material was inspected with headless scrollbar hiding disabled and a viewport capture (a full-page capture can remove the need for a page scrollbar).

The original screenshot and the preceding approved app captures supplied the baseline. No image assets or dependencies are added for the control: the track, divisions, thumb, grip and arrows are CSS/vector geometry. Local render/check artifacts are reproducible with the recorded browser procedure and remain outside Git.

Independent source/render/interaction review returned **ship**. Separate checks verified native keyboard scrolling, smooth page-step completion, vertical-wheel propagation, real touch swiping and forced-colors native fallback. No material defects remained.
