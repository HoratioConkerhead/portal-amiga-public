# Portal on the Amiga

**v0.52 · Public playtest**

What if Portal had come out in 1987? Play from the radio in Chamber 00 to the credits on three double-density floppies. The A500 build fits in 512 KB without a trapdoor expansion. The A1200 build adds more colours, detail and a higher frame rate.

| PAL Amiga | Playtest disks | Showcase on YouTube |
| --- | --- | --- |
| A500 · OCS · 512 KB Chip RAM | [Download A500 v0.52](https://github.com/HoratioConkerhead/portal-amiga-public/releases/download/v0.52/Portal-Amiga-A500-v0.52.zip) | [Watch the A500](https://www.youtube.com/watch?v=BloOuEPbZ2Y) |
| A1200 · AGA · 2 MB Chip RAM | [Download A1200 v0.52](https://github.com/HoratioConkerhead/portal-amiga-public/releases/download/v0.52/Portal-Amiga-A1200-v0.52.zip) | [Watch the A1200](https://www.youtube.com/watch?v=NUX2wzsH-o4) |

Each ZIP contains three ADF disk images. Both films show emulated hardware and include ending spoilers. [View the showcases](https://horatioconkerhead.github.io/portal-amiga-public/) or [check the release notes and SHA-256 checksums](https://github.com/HoratioConkerhead/portal-amiga-public/releases/tag/v0.52).

**What changed in v0.52?** Press **F1** at the title to see all 25 first-person rooms, three side-scrolling stages, the GLaDOS fight, the ending and credits. This build also improves turning in busy rooms, sound, tutorial timing and lift interiors. The title now shows the version. Replace **all three disks** together. Your checkpoint codes still work.

## Browser player

[Start the A500](https://horatioconkerhead.github.io/portal-amiga-public/play/?model=A500) · [Start the A1200](https://horatioconkerhead.github.io/portal-amiga-public/play/?model=A1200)

The browser runs the same three ADFs per model. PUAE uses free AROS firmware with 2 MB Chip and 8 MB Fast RAM in both web profiles. The stock specifications above describe the downloadable builds. No commercial ROM is included.

Choose **Play on A500** or **Play on A1200**. At the title, press **Enter** to start or **F1** to select a level. On touch screens, tap **Keys → F1**. Click the picture to capture the mouse. Esc releases it. Move the pointer to reveal the buttons. Select a disk only when the game asks. Switching machines restarts on Disk 1, so write down a checkpoint code first.

On mobile, tap **Add to Home Screen for full-screen play** for installation steps. On iPhone, [open the player in Safari](https://horatioconkerhead.github.io/portal-amiga-public/play/mobile.html) and choose **Share → Add to Home Screen**. Keep **Open as Web App** on if shown. Tap **Amiga Portal** to play without browser tabs. If your browser still shows the suggestion after installation, tap it and choose **Hide this tip**.

**Esc** sends Escape to the Amiga. In a 3D room, tap it to pause, then tap **Keys** to show the extra keys beside the picture. Tap **Keys** again to return to play controls. **More** includes the remaining shortcuts and a number pad. On a PC, press Esc to release the captured mouse first.

### Saving in the browser

- **Save** from a 3D room with **Esc → Keys → S**. Note the four-digit code, then choose **1**, **2** or **3**. This replaces the slot.
- **Load** at the title with **Keys → L** or in a 3D room with **Esc → Keys → L**. Choose a slot, check the destination and press **Y**. You start at the room entrance.
- **Use a code** by choosing **C** after **L**. On the touch keypad, type or paste all four digits into the phone’s number field and tap **Enter**. Press **Y** in the game to confirm.

**Keep your codes somewhere else too.** The web player remembers the three game slots on this device and shares them between the A500 and A1200 in the same browser or installed app. Choose **Keys → Saves → Copy codes**. Clearing site data, private browsing or removing the app can erase local saves. If a write fails, the new code is marked **Session only**. On the platform stages and in the final battle, write down the code shown when paused and load it from Disk 1.

### Player options

On a phone, turn to landscape. Move with the left stick and swipe anywhere on the **right half of the screen** to aim, including over the Amiga picture. You can swipe across buttons without activating them. Lift your thumb to hold the aim. Tap Blue or Orange to fire a portal. When carrying something, the buttons change to Nudge and Drop.

Use **Options** to adjust Walk and Trackpad sensitivity, view the connected controller and switch on **Emulator FPS**. The touch trackpad starts at 100% and adjusts from 4% to 200%. A paired DualShock 4 or other standard controller uses its right stick to aim. Changes take effect and save on this device as you make them. Tap the picture, press **Back** or use **Esc** to return.

The CRT controls are on the right. Open **Options** before starting the Amiga to see a test card, or adjust the live picture during play. **1084S** has staggered slots and **Grille** has continuous vertical RGB stripes. Try **Mask** at 50% and compare the grey steps. Set it to 0% to remove the pattern while keeping the other picture controls.

If emulation is slow, turn off **Bezel** to keep the CRT effect with less work for the browser. The main **CRT** button switches off both for a full-height 4:3 picture. Emulator FPS measures PAL frames. The game can redraw less often. F3 shows the game frame rate in A1200 3D rooms.

The **Web build** number in Options identifies the player you are running. **Current** means it matches the published player. An amber number indicates a newer build. Reopen the app after you finish playing to pick it up. If the check cannot reach the site, only the running number appears. The game version on the start screen is separate.

[How the site is tested and deployed](PUBLISHING.md) · [Emulator source and credits](PUBLISHING.md#components)

## Playing the game

1. Unzip the set for your Amiga. In an emulator, select PAL and one normal-speed floppy drive. The tested configurations use Kickstart 1.3 on the A500 and 3.0 on the A1200. Supply your own ROM.
2. Boot Disk 1 in DF0: and press **Enter** at the title. The first chamber starts with a countdown.
3. Use **WASD** to move, the **mouse** to look and aim, **Space** to jump and **E** to pick up or drop a cube. Use the mouse buttons to fire portals as you acquire them. Press **Esc** to pause.
4. To save a room checkpoint in 3D, press **Esc** then **S**. Keep the four-digit code if you want to resume after a reboot. On the downloadable disks, the three session slots clear at reboot. At the title, press **L**, then **C**, type the code and press **Enter**, then **Y**. You resume at the room entrance.

<details>
<summary>Jump to a chamber, a 2D stage or the finale</summary>

Press **F1** at the title. On touch screens, tap **Keys** first. Use **W/S** for up and down, **A/D** for left and right, or the arrow keys. **Enter** starts the selected entry. **Esc** returns to the title.

The first-person escape is in rooms **20–24**. All 2D entries are cyan. Each shortcut below starts from **00**. Finish with **Enter**.

| Entry | Keys | Disk prompt |
| --- | --- | --- |
| 20 · 2D Behind the Walls | D, S | 2 |
| 21 · 2D Piston Climb | D, S, S, S | 2 |
| 25 · 2D Turret Ambush | W four times | 2 |
| 2D GLaDOS fight | W three times | 2, then 3 |
| End animation | W twice | 3 |
| End credits | W once | 3 |

To cancel an F1 disk prompt, leave Disk 1 in DF0 or put it back. Wait for the drive to finish reading, then left-click to return to the title. This can take a few seconds in the browser.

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
