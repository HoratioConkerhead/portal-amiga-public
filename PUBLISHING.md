# Publishing the web player

Publish a GitHub release or prerelease with the two ZIPs and SHA256SUMS.txt attached. Prepare all assets on a draft before publishing. Tags follow the form `v0.5`. The A500 ZIP is named `Portal-Amiga-A500-v0.5.zip` and contains exactly `Portal-A500-v0.5-Disk-1.adf` through `Portal-A500-v0.5-Disk-3.adf` at its root. Use A1200 in both names for the other set. Generate SHA256SUMS.txt with `sha256sum Portal-Amiga-*.zip > SHA256SUMS.txt` in the release folder.

The release workflow dispatches the Pages workflow on main with that tag. A push to main uses the most recently published set, including prereleases. Pull requests run the checks only. If another workflow creates a release using GITHUB_TOKEN, dispatch pages.yml on main explicitly from that workflow, as GitHub suppresses recursive release events.

To retry or roll back the live disks, run **Test and publish the Amiga player** on main and supply a published tag. An omitted tag selects the newest publication. A later push to main selects the newest publication again. Leave the Pages source set to GitHub Actions.

## Checks

The separate [mobile test page](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html) defaults to A1200. Use the model switch to restart on Disk 1 or append `?model=A500`. Tap Enter once the title appears. The live display uses the player’s lightweight shader and adjustable screen filters. For iPhone use Safari’s Add to Home Screen and open the new icon.

Esc opens the browser options. Walk adjusts the threshold for WASD movement and Aim adjusts relative mouse speed. Reset sticks restores 50% Walk and 40% Aim. Save and resume applies the controls and FPS setting. Tap outside to cancel. The optional FPS indicator measures PUAE frames per second against the PAL target of 50. The game can redraw more slowly even at full emulation speed.

Pair a standard controller and press a button. Use the left stick or D-pad to move and the right stick to aim. On a DualShock 4, cross jumps, circle crouches, square uses, triangle sends Enter, L1 sends game Esc and Options pauses or resumes. L2 fires blue or nudges, R2 fires orange or drops.

For v0.5, `play/status.js` reads the active Disk 1 module signature and its big-endian equipment flags from PUAE Chip RAM. It never writes to that memory. Locks are visual so prompts can still accept clicks. For another release, verify both builds’ addresses, signatures, pickup states and cube handling before enabling this feature. Unknown builds retain ordinary mouse controls.

After a build, `node smoke.js --mobile` runs the mobile checks alone. They exercise the portrait prompt, both boots through Chamber 00, simultaneous stick input, stopping aim, disk selection, pause, display controls and a confirmed model switch. These tests simulate touch in desktop Chrome. Check performance and input feel on a phone separately.

The job verifies ZIP hashes, ADF names, sizes and boot checksums and builds a static site in a fresh runner. Chrome boots A500 with keyboard input and A1200 with touch input. It checks for the turquoise Enter prompt and the turquoise chamber heading in the display, switches to disks 2, 3 and 1 in DF0 and exercises the CRT and sound buttons. Inspect the browser-checks artifact for screenshots. This is a smoke test. It does not play through the escape routes or verify later loads at their in-game prompts.

To reproduce from the project root, use Node 22, Chrome and 7z on Linux or Windows bsdtar on Windows. Put the two ZIPs and checksum file in a separate folder.

```sh
npm ci --ignore-scripts
npm run build -- /path/to/release-v0.5 v0.5
npm test
```

Serve `dist/site` over HTTP for manual play. A fresh build directory keeps previous versions out of the deployment. Only the static player and the six released floppy images are needed. The private game build, ROM files and media projects stay outside this workflow.

## Components

- The unmodified [EmulatorJS PUAE archive](https://cdn.emulatorjs.org/nightly/data/cores/puae-wasm.data) is pinned in vendor by SHA-256. The upstream nightly URL changes. This copy reports core build 2.0.3, 25 July 2026. See [PUAE source](https://github.com/EmulatorJS/libretro-uae/tree/063af5822129135c51b42c50522b71c8a01797dc), [RetroArch source](https://github.com/EmulatorJS/RetroArch/tree/d907a125ee76e02a21d89003c140fd0b72886e90), [build tools](https://github.com/EmulatorJS/build), [AROS](https://aros.sourceforge.io/) and the [included licence](https://horatioconkerhead.github.io/portal-amiga-public/play/license.txt). Retest both disk changes and keyboard input before updating. PUAE in EmulatorJS 4.2.3 trapped on eject during testing.
- The [Amiga bezel](https://emumovies.com/files/file/4530-commodore-amiga-realistic-bezel-for-winuae/) is by cnterr, based on [TreyM’s Classic CRT Collection](https://github.com/TreyM/classic-crt-collection). The player uses the showcase’s no-glare overlay in WebP and adapts the showcase renderer’s curvature, mask and scanlines to the live PAL picture.
