# Publishing the web player

Publish a GitHub release or prerelease with the two ZIPs and SHA256SUMS.txt attached. Prepare all assets on a draft before publishing. Tags follow the form `v0.52`. The A500 ZIP is named `Portal-Amiga-A500-v0.52.zip` and contains exactly `Portal-A500-v0.52-Disk-1.adf` through `Portal-A500-v0.52-Disk-3.adf` at its root. Use A1200 in both names for the other set. Generate SHA256SUMS.txt with `sha256sum Portal-Amiga-*.zip > SHA256SUMS.txt` in the release folder.

The release workflow dispatches the Pages workflow on main with that tag. A push to main uses the most recently published set, including prereleases. Pull requests run the checks only. If another workflow creates a release using GITHUB_TOKEN, dispatch pages.yml on main explicitly from that workflow, as GitHub suppresses recursive release events.

To retry or roll back the live disks, run **Test and publish the Amiga player** on main and supply a published tag. An omitted tag selects the newest publication. A later push to main selects the newest publication again. Leave the Pages source set to GitHub Actions.

## Checks

The [web player](https://horatioconkerhead.github.io/portal-amiga-public/play/) and the existing [Home Screen URL](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html) use the same HTML, scripts, controller support and settings. Touch devices show a walk stick and trackpad in landscape. PCs show the decorated room and hide the buttons when idle or when the mouse is captured. Move the pointer to reveal them. Override automatic detection with `?controls=touch` or `?controls=desktop`.

The landing page and both player URLs use the **Amiga Portal** install name. Keep the manifest start URL at `./mobile.html` for existing installations. The browser tests check the names and decode the 32 and 48 px favicons, 180 px Apple touch icon and both 192 and 512 px app icons. To verify the Home Screen label and icon on a device, use Safari’s Share menu and choose Add to Home Screen.

**Web build** in Options uses the [Pages workflow](https://github.com/HoratioConkerhead/portal-amiga-public/actions/workflows/pages.yml) run number. A second attempt at run 14 is labelled `#14.2`. Local builds show **Local build**. The build script stamps the player module and its URL independently of the disk tag. Opening Options compares the running module with [the published number](https://horatioconkerhead.github.io/portal-amiga-public/play/build.txt) without reloading the Amiga. A page URL with `?build=` has no effect on the label.

The desktop URL defaults to A500. Touch and the Home Screen URL default to A1200. Use `?model=A500` or `?model=A1200` to choose explicitly. The model switch asks before restarting on Disk 1. Tap Enter once the title appears.

On v0.52 the desktop tests also start the credits on the A500 and Behind the Walls on the A1200 using F1. They check that the Amiga has read the requested disk and accepted the selected entry. A highlighted disk button alone can hide a stalled drive.

On v0.51 and v0.52 the mobile test holds the walk stick diagonally at the title on both machines. It checks for W and A input and the centred Enter prompt before starting Chamber 00. On v0.52 it also checks that the mobile WASD keys navigate between the columns, 2D entries and finale, and Escape restores the title. Use all three matched disks, including the new entry points on Disk 3. When testing a rollback to v0.5 the prompt is on the left and movement keys were still chamber shortcuts.

**Esc** sends the Amiga key in both layouts. **Keys** swaps the side controls for a keyboard without resizing the game. W, S, Enter and slots 1–3 are always on the first panel. The **More** panel includes an alternate keypad. After **L**, the on-screen **C** opens a numeric field. The player pauses the emulator while editing, sends the four digits with separate press and release intervals measured in PAL frames and leaves confirmation to the game.

**Options** uses a PAL test card before boot and the live Amiga picture during play. Both use the same CRT shader and settings. The test card draws only on changes and releases its WebGL context before the emulator starts. Walk adjusts the stick threshold for WASD movement. A touch swipe can start anywhere on the right half of the viewport except on buttons. The original touch target keeps the gesture until release, including across the centre line and over other controls. Lifting stops input immediately.

Default sensitivities are 50% Walk, 100% Trackpad and 40% controller right stick. Trackpad accepts 4–200% in 1% steps. At 100% it sends 2.5 relative mouse counts per CSS pixel. Older saved percentages are divided by 2.5 so each swipe produces the same movement. Reset affects the two visible sliders only. Controls write to local storage as they change. Tapping the picture, using **Back** and pressing **Esc** all keep the changes. If storage is blocked the player warns once and keeps the settings for the current session.

The browser checks sample the grey centre step of the test card at 0%, 24% and 100% Mask. They compare the rendered pixels against the clear picture to check for staggered 1084S slots, continuous grille stripes and stable mean brightness. The game checks also read the shader settings on the running A500 and A1200 after tapping outside Options.

On touch screens the preview and running Amiga size each mask stripe to roughly one CSS pixel. They use the same pixel measurements as PUAE, since a high-density phone can still have a 1× drawing buffer. The game resolution and scanlines stay independent of mask size. The 3× phone check averages each 3 × 3 block before comparing patterns. Checking individual display pixels alone can miss a grille that disappears at normal viewing size.

To check touch input on a phone, walk while aiming, then hold Crouch while moving the trackpad. Lift either thumb first. The other control should keep working. Switching apps and returning should centre the stick, stop turning and release held buttons. The browser tests suppress release events for the stick, trackpad and all six action buttons. They also check that a quick second press fires again.

The optional FPS indicator measures PUAE frames per second against the PAL target of 50. The game can redraw more slowly even at full emulation speed. Use F3 in the A1200’s 3D chambers for the in-game reading.

Pair a standard controller and press a button. Use the left stick or D-pad to move and the right stick to aim. On a DualShock 4, cross jumps, circle crouches, square uses, triangle sends Enter, L1 sends game Esc and Options opens or closes player settings. L2 fires blue or nudges, R2 fires orange or drops.

For v0.5, v0.51 and v0.52, `play/status.js` reads the active Disk 1 module signature, equipment flags and 3D frame counter from PUAE Chip RAM. Locks are visual so prompts can still accept clicks. For another release, verify both builds’ addresses, signatures, frame counters, pickup states and cube handling before enabling these features. Unknown builds retain ordinary mouse controls.

### Browser checkpoint storage

The disk program holds three session slots. The browser saves one four-digit code per slot in localStorage under `amiga.portal.checkpoint.v1.1` through `.3`. Both machines use the same codes. Only the browser or installed app that made the save can retrieve it. **Keys → Saves** displays the codes for backup. If browser storage is unavailable, copy temporary codes before closing the player.

On a fresh title screen, `play/checkpoints.js` checks the resident CP1 pointer, three menu entry points, linked allocation and unique 37-code table within the 4,608-byte menu before seeding only the three empty slot bytes. It never patches instructions or writes to the disk images. Subsequent checks only read memory. They ignore empty slots and values that differ from the current 3D room. The browser stores the code so that a later release can map it back through its own table. An unrecognised menu layout gets no writes. Recheck this interface against both published Disk 1 images if the game’s pause or save routines change.

The browser tests exercise a real save from an A1200 and load it at the A500 title. They also exercise unrecognised memory, invalid stored values, blocked writes, copying a temporary code, cancelling entry and sending consecutive equal digits. For manual testing, write down the code, close the app, reopen it, then use **Keys → L**, the slot number and **Y**. Check both Safari and the Home Screen app independently. The two can have different storage.

### Input and browser tests

The Amiga game reads mouse movement as signed 8-bit deltas. To avoid reversing a fast flick, the trackpad limits each axis to 120 counts between samples. Two completed 3D pictures since a movement allow that movement to leave the limit because one picture may already be queued. Slow frames and unrecognised modules use a 350 ms limit in emulated time. Excess input is discarded immediately so the camera stays put on release.

After a build, `node smoke.js --mobile` runs touch checks and `node smoke.js --desktop` exercises desktop fullscreen, pointer lock and settings. Both include the WebAssembly callback tests, menu checks and simulated controller checks. The complete suite boots both models in both layouts through Chamber 00. It checks simultaneous walking and aiming, stopping aim, disk selection, in-game pause, checkpoint loading, shader uniforms and a confirmed model switch. These tests simulate touch in desktop Chrome. Check performance and input feel on a phone separately.

The job verifies ZIP hashes, ADF names, sizes and boot checksums and builds a static site in a fresh runner. It checks for the turquoise Enter prompt and chamber heading in the display, switches to disks 2, 3 and 1 in DF0 and exercises the CRT controls and checks the original audio gain. Inspect the browser-checks artifact for screenshots. This is a smoke test. It does not play through the escape routes or verify later loads at their in-game prompts.

To reproduce from the project root, use Node 22, Chrome and 7z on Linux or Windows bsdtar on Windows. Put the two ZIPs and checksum file in a separate folder.

```sh
npm ci --ignore-scripts
npm run build -- /path/to/release-v0.52 v0.52
npm test
```

Serve `dist/site` over HTTP for manual play. A fresh build directory keeps previous versions out of the deployment. Only the static player and the six released floppy images are needed. The private game build, ROM files and media projects stay outside this workflow.

## Performance checks

The build keeps the original `puae_libretro.wasm` and generates `puae-native.wasm` from the same pinned download. [patch-core.js](patch-core.js) runs Binaryen on the build machine. It links all 14 Emscripten `invoke_*` callbacks and the longjmp throw into PUAE. A private Wasm tag identifies longjmps. Each callback restores the saved stack on a jump or host exception. Only a longjmp sets Emscripten’s thrown flag. The code checks the input hash, bindings and resulting WebAssembly interface. [The browser tests](test-dispatch.js) exercise argument order, return values, both exception paths and fallback behaviour.

The player uses a 36-byte `WebAssembly.validate` probe to check Wasm exception support before downloading a core. A normal boot fetches a single core. If the native build cannot load, the player retries with the original one before starting the Amiga.

The mobile Chrome tests hide `WebAssembly.JSTag` before the first script runs. Both machines must still download only the native core and reach Chamber 00. Separate loader tests reject the probe and simulate a failed native download with and without the helper available.

| Phone test | What runs |
| --- | --- |
| [Native](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html?model=A1200&engine=native&fps=1) | Default on supported browsers. The callbacks run inside PUAE. |
| [Helper](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html?model=A1200&engine=accelerated&fps=1) | Previous player. Two instances of [dispatch.wat](play/dispatch.wat) replace only `invoke_ii` and `invoke_vi` when `WebAssembly.JSTag` is available. |
| [Standard](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html?model=A1200&engine=standard&fps=1) | Original PUAE WebAssembly binary and JavaScript callbacks. |

Open one link at a time. Use the same CRT settings and compare movement in Chamber 00 after waking up. The `fps=1` parameter shows the implementation actually running, including any fallback. It leaves the saved FPS preference alone. Each link starts a fresh machine.

The build adapts two lines of the generated JavaScript loader to route the RWebAudio buffers through a player-specific GainNode. The player uses the associated audio context to resume playback after interruptions. The desktop smoke test checks the destination of the audio buffers at unity gain. PUAE measures mechanical drive noise in attenuation units, so `puae_floppy_sound = "90"` sets drive volume to 10%. This leaves the Amiga’s audio levels and drive timing alone.

After building, run `node benchmark.js A1200` or `node benchmark.js A500`. Each starts six fresh Chrome sessions in standard, accelerated, native, native, accelerated, standard order. Desktop tests use 3440 × 1440 fullscreen with CRT on. For a shorter comparison, list the engines after the model in the desired order.

Run `node benchmark.js A1200 --half-speed` for an 844 × 390 touch layout, CRT off, and a 2× CPU slowdown during play. This simulates a slower Chrome renderer. Check Safari separately on a real phone. Both tests turn in Chamber 00 using the same deltas per PAL frame. The phone test also walks forwards and backwards. Each run warms up for 240 frames and measures 720. The v0.51 check waits for the wake-up sequence and verifies the actual camera angle changes. Compare main-thread CPU milliseconds per emulated frame as well as FPS. Small variations around 50 FPS are normal. The benchmark is optional and does not gate releases.

PUAE’s automatic low-resolution mode avoids uploading duplicate pixel pairs in the 320-pixel game area. It can still change modes. The shader applies curvature, scanlines, mask, colour and white point in one pass. A small generated wood texture replaces live SVG noise. Switch off Bezel in Options to keep CRT shading with less browser compositing, or use CRT to disable both. These settings leave PAL timing and normal disk speed in effect after startup.

## Components

- The unmodified [EmulatorJS PUAE archive](https://cdn.emulatorjs.org/nightly/data/cores/puae-wasm.data) is pinned in vendor by SHA-256. The upstream nightly URL changes. This copy reports core build 2.0.3, 25 July 2026. See [PUAE source](https://github.com/EmulatorJS/libretro-uae/tree/063af5822129135c51b42c50522b71c8a01797dc), [RetroArch source](https://github.com/EmulatorJS/RetroArch/tree/d907a125ee76e02a21d89003c140fd0b72886e90), [build tools](https://github.com/EmulatorJS/build), [AROS](https://aros.sourceforge.io/) and the [included licence](https://horatioconkerhead.github.io/portal-amiga-public/play/license.txt). Retest both disk changes and keyboard input before updating. PUAE in EmulatorJS 4.2.3 trapped on eject during testing.
- The [Amiga bezel](https://emumovies.com/files/file/4530-commodore-amiga-realistic-bezel-for-winuae/) is by cnterr, based on [TreyM’s Classic CRT Collection](https://github.com/TreyM/classic-crt-collection). The player uses the showcase’s no-glare overlay in WebP and adapts the showcase renderer’s curvature, mask and scanlines to the live PAL picture.
