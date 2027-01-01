# Portal on the Amiga

**v0.51 · Public playtest**

What if Portal had come out in 1987? Play from the radio in Chamber 00 to the credits on three double-density floppies. The A500 build fits in 512 KB without a trapdoor expansion. The A1200 build adds more colours, detail and a higher frame rate.

| PAL Amiga | Playtest disks | Showcase on YouTube |
| --- | --- | --- |
| A500 · OCS · 512 KB Chip RAM | [Download A500 v0.51](https://github.com/HoratioConkerhead/portal-amiga-public/releases/download/v0.51/Portal-Amiga-A500-v0.51.zip) | [Watch the A500](https://www.youtube.com/watch?v=BloOuEPbZ2Y) |
| A1200 · AGA · 2 MB Chip RAM | [Download A1200 v0.51](https://github.com/HoratioConkerhead/portal-amiga-public/releases/download/v0.51/Portal-Amiga-A1200-v0.51.zip) | [Watch the A1200](https://www.youtube.com/watch?v=NUX2wzsH-o4) |

Each ZIP contains three ADF disk images. Both films show emulated hardware and include ending spoilers. [View the showcases](https://horatioconkerhead.github.io/portal-amiga-public/) or [check the release notes and SHA-256 checksums](https://github.com/HoratioConkerhead/portal-amiga-public/releases/tag/v0.51).

**What changed in v0.51?** The title now shows **Enter** to start and **L** to load. Moving the walk stick can no longer launch a chamber by accident. If you already have v0.5, you only need to replace Disk 1 for your machine.

## Browser player

[Start the A500](https://horatioconkerhead.github.io/portal-amiga-public/play/?model=A500) · [Start the A1200](https://horatioconkerhead.github.io/portal-amiga-public/play/?model=A1200)

The browser runs the same three ADFs per model. PUAE uses free AROS firmware with 2 MB Chip and 8 MB Fast RAM in both web profiles. The stock specifications above describe the downloadable builds. No commercial ROM is included.

Choose **Start Amiga**, wait for the title, then press **Enter**. Click the picture to capture the mouse. Esc releases it. Move the pointer to reveal the buttons. Select a disk only when the game asks. Switching machines restarts on Disk 1, so write down a checkpoint code first.

On iPhone, [open the player in Safari](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html) and choose **Share → Add to Home Screen**. Keep **Open as Web App** on if shown. Tap **Amiga Portal** to play without browser tabs.

Open **Esc** on a phone or **Options** on desktop to see the **Web build** number. **Current** means it matches the published player. An amber number shows a newer build you can pick up by reopening the app after you finish playing. If the check cannot reach the site, only the running number appears. The game version on the start screen is separate.

On a phone, turn to landscape. Move with the left stick and swipe anywhere on the **right half of the screen** to aim, including over the Amiga picture. You can swipe across buttons without activating them. Lift your thumb to hold the aim. Tap Blue or Orange to fire a portal. When carrying something, the buttons change to Nudge and Drop. To release all controls without restarting the Amiga, tap **Esc → Resume**.

Tap **Esc → Aim with** to choose **Trackpad** or **Stick**. Trackpad starts at 100% and adjusts from 4% to 200%. The new 100% feels like the old 250%. Saved settings keep their previous speed. Each mode remembers its own sensitivity when you tap **Save and resume**. Esc also has a keypad for loading codes. A paired DualShock 4 or other standard controller always uses its right stick to aim.

**Options → FPS** shows the emulator’s PAL frame rate. The game can draw fewer frames even at full emulation speed. On the A1200, F3 shows the game’s own frame rate in 3D chambers. If the emulator struggles, open Display and turn off **Bezel** to keep the CRT effect. The main **CRT** button switches off both for a full-height 4:3 picture.

[How the site is tested and deployed](PUBLISHING.md) · [Emulator source and credits](PUBLISHING.md#components)

## Playing the game

1. Unzip the set for your Amiga. In an emulator, select PAL and one normal-speed floppy drive. The tested configurations use Kickstart 1.3 on the A500 and 3.0 on the A1200. Supply your own ROM.
2. Boot Disk 1 in DF0: and press **Enter** at the title. The first chamber starts with a countdown.
3. Use **WASD** to move, the **mouse** to look and aim, **Space** to jump and **E** to pick up or drop a cube. Use the mouse buttons to fire portals as you acquire them. Press **Esc** to pause.
4. To save a room checkpoint in 3D, press **Esc** then **S**. Keep the four-digit code if you want to resume after a reboot. The three session slots clear at reboot. At the title, press **L**, then **C**, type the code and press **Enter**, then **Y**. You resume at the room entrance.

<details>
<summary>Jump to a chamber for testing</summary>

At the title, press **F1**, type a number from **00** to **24** and press **Enter**. **Backspace** corrects a digit and **Esc** cancels. Chambers 20–24 are the first-person escape.

</details>

## Choosing your escape

At the first disk prompt after Chamber 19, choose how to get past the machinery.

- **Side-scrolling** — insert Disk 2 for the parallax ride and platform stages. Use **A** and **D** to run, **Space** to jump and the mouse to aim and place portals. Press **R** to retry a checkpoint.
- **First-person** — leave Disk 1 in the drive, wait a second and click. When the next disk prompt appears, insert Disk 2 for the turret stage.

Both routes lead to the same ambush and boss fight. Change disks in the same drive. Use **Disk 3** when prompted and leave it in through the ending. On a 512 KB A500 the credits take about 13 seconds to load after the candle goes out.

## What needs testing

Manual playtesting has reached Chamber 11. Automated runs have reached the credits on both machines. We'd especially like reports on later puzzles, disk swaps, performance and real Amiga hardware.

[Report an issue](https://github.com/HoratioConkerhead/portal-amiga-public/issues/new) with the model, memory, emulator or hardware, chamber, and the steps that led to the problem. A screenshot or short clip helps.

## Credits

This is a free, unofficial fan project developed with help from Claude and ChatGPT. The original Portal is by Valve. The closing song, “Still Alive”, is by Jonathan Coulton. The Amiga arrangement is based on sacio’s tracker cover. The showcase CRT surround is by cnterr, based on TreyM’s Classic CRT Collection.
