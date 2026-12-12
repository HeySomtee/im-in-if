# Opening film

Place the opening at the start of the demo timeline and cut to the first app frame at **00:22.000**. The master is 1920 × 1080, 30 fps, with H.264 video, a 48 kHz AAC narration track and selectable English captions. The WebVTT sidecar carries the same seven cues for players that load captions separately. [Opening MP4](opening.mp4) · [English captions](voiceover.vtt)

| Film time | What the viewer sees |
| --- | --- |
| 0.00–3.75 s | A notebook is offered for a pen. The IF label joins the stated condition. |
| 3.75–6.55 s | A return arrow completes the two compatible offers. The Fit label appears. |
| 6.55–12.80 s | Sam, Maya, Ari and Jules leave a cash shortfall. A repair shop offers CKB for Maya’s spare dock. |
| 12.80–14.71 s | The fifth offer closes the gap. A single glint marks a Fit ready for review. |
| 14.71–16.96 s | A separate currency example shows the requester and provider each approving their terms. The payer-authorization line appears at 16.14 seconds and holds through both payments. |
| 16.96–22.00 s | CKB travels into the provider’s inventory. A second Fiber payment carries the selected test cWBTC from inventory to the requester. |

The picture is an original animated concept illustration. The prepared laptop participants come from the application. The currency sequence uses the demonstration asset pair and labels test cWBTC’s lack of monetary value. The app walkthrough supplies genuine receipts and their observed order. [Prepared laptop offers](../../src/server/examples.ts) · [Testnet payment evidence](../../docs/evidence/CWBTC_REHEARSAL.md)

## Edit and preview

The artwork, type, copy, motion and cuts are drawn in Canvas 2D. The master uses the project’s local DM Sans and Spectral fonts. With the project dependencies installed, run this command from the repository root and open the loopback address it prints. The native audio controls play and scrub the illustrated sequence. [Animation source](animation.js) · [Preview page](animation.html)

```sh
node recordings/opening/render.mjs --preview
```

The separate narration master contains the timed local Microsoft Hazel Desktop voice. To replace the voice, keep the cue boundaries aligned and supply a 22-second WAV. On Windows, the included script can regenerate the master from the single-line VTT cues using .NET System.Speech, a full FFmpeg build and an installed English voice. [Narration master](narration.wav) · [Voice generator](narrate.ps1)

```powershell
.\recordings\opening\narrate.ps1 -Encoder 'ffmpeg' -Voice 'Microsoft Hazel Desktop'
```

## Render

Use a full FFmpeg build with MJPEG input, libx264, AAC, WebVTT and mov_text, plus Playwright and Chromium. The exporter accepts `OPENING_FFMPEG` for the encoder path, `OPENING_PLAYWRIGHT` for an existing Playwright package, and `OPENING_CHROME` for an installed Chromium executable. It uses the system FFmpeg and the Playwright browser by default. Run from the repository root. [Renderer](render.mjs)

```sh
node recordings/opening/render.mjs
node recordings/opening/render.mjs --stills scratch/film-opening/master-frames
```

The final MP4 decoded end to end. FFprobe reported 660 frames and 22.000 seconds of video and audio. Edge played it through the last frame with all seven sidecar captions available. Every embedded caption matched the sidecar’s text and timing. The decoded voice peaked at −2.0 dBFS. Fourteen sampled frames, including the authorization message before the first pulse, matched the source artwork within a mean channel difference of 3.03 on a 255-point scale.

The 3,504,604-byte master has SHA-256 `0b5c3ee897cb242d85448a1ec60b1fe4359e1f2a5ea3e48212f08e33fc7fcbd8`.
