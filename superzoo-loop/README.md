# SuperZoo 2026 booth loop

A build system that turns Pup Choice UGC into the vertical video loop for the booth
screen at **SuperZoo 2026, booth #3706** — in the same visual language as the printed
brochure.

It renders every brand card through headless Chromium (so the type, gold and paw
texture match the print piece exactly), normalises whatever footage you give it, joins
everything with one signature transition, and writes a vertical MP4 that **loops
seamlessly** — the final scene wipes back into the first, so a looping player shows no
seam at the wrap.

```bash
npm install
npm run build          # the 12-minute loop, 1080x1920
npm run reel           # 70s style reel — brand cards only, no placeholders
npm run plan           # print the running order without encoding anything
npm run 4k             # 12-minute loop at 2160x3840
```

Output lands in `out/`, along with `<name>-runsheet.json` — the full scene-by-scene
edit list.

`plan.js` is the fast way to work: it prints every scene, its timecode and the exact
overlay line that lands on it, in about a second, so you can settle the copy and the
timings before spending ten minutes on a render.

```
    0:00  slogan   slogan
    0:05  product  multivitamin-beef
    0:09  slate    multivitamin-beef clip 1     "One chew. Twenty-four actives."
    0:16  slate    multivitamin-beef clip 2     "The jar that replaced five others."
```

`RUNSHEET.md` in this folder is that output for the default 12-minute build,
committed so it can be reviewed without running anything.

---

## What you have to supply

The build runs today and produces a complete, correctly-timed loop, but three things
are placeholders until you drop the real assets in:

| What | Where it goes | What happens without it |
|---|---|---|
| **UGC clips** | `media/ugc/<product-id>/*.mp4`, or `media/ugc/*.mp4` for a shared pool | Each UGC slot renders a labelled slate showing which clip belongs there and which line burns over it |
| **Jar renders** (transparent PNG) | `media/products/<product-id>.png` | The gold spotlight panel renders empty with the expected filename printed on it |
| **The real logo** | `assets/logo.svg` | A rebuilt laurel mark is used — close, but it is not your artwork |

Product IDs are the `id` fields in `content/copy.js`:
`multivitamin-beef`, `multivitamin-bacon`, `hip-joint`, `skin-coat`, `probiotics`,
`urinary`, `wild-catch`, `turkey-day`.

### How much footage a 12-minute loop actually needs

At three clips per SKU card and seven seconds a clip, a **fully unique** 12-minute cut
needs roughly **78 clips — about 10 per SKU**. That is a lot, and it is the single
thing most likely to be short.

You do not need all 78 to ship. The builder degrades gracefully: when it runs out it
re-uses clips on later passes but pairs them with a **different overlay line** and a
**different SKU order**, so nobody standing at the booth sees the same frame twice in a
row. The build prints exactly how many slots re-used footage.

If footage is tight, the better move is `--target 8` with everything unique rather than
`--target 15` with everything three times over.

---

## Flags

```
--target <min>            target loop length in minutes        (default 12)
--preset <1080|1440|4k>   master resolution, vertical          (default 1080)
--clips-per-product <n>   UGC clips per SKU card               (default 3)
--wrap <none|cw|ccw>      also emit a landscape-wrapped file   (default none)
--audio <file>            music bed, looped and faded
--concurrency <n>         parallel ffmpeg jobs                 (default 3)
--name <stem>             output filename stem
--cards-only              brand spine only, no UGC slots
--keep-work               keep intermediate segments in .work/
```

`--cards-only` builds just the brand spine — opening slogan, the eight SKU cards, the
stat/trust/wholesale beats, the closing booth card. No UGC slots, so **nothing in it is
a placeholder**: it is finished output, and it is the reel to show for sign-off on the
look before any footage exists. It is also roughly 40% of the final loop's screen time,
so none of it is throwaway work.

---

## Playing it on the booth screen

This is the part that goes wrong on the show floor, so it is worth deciding before you
travel.

**A 70" TV turned on its side does not rotate its own signal.** The panel still wants a
landscape signal. Which file you need depends on the player:

- **Player that can output portrait** (a laptop, a Mac mini, most BrightSign/media
  players, some Android sticks): use the portrait master, `…-1080x1920.mp4`. This is
  the better-looking option — no rotation, no rescaling.
- **TV's own USB media player, or anything that only outputs landscape**: use
  `--wrap cw` (or `ccw`) to also emit `…-landscape-cw.mp4`. That file is the portrait
  content rotated 90° inside a normal landscape frame, so once the TV is physically
  rotated it plays upright. Pick `cw` or `ccw` to match which way the screen was turned
  — build both if you are not sure, they are cheap.

Other things that have ruined trade-show loops:

- Set the player to **repeat/loop all**, not "play once".
- Turn off the screensaver, sleep timer and any "eco / auto power down" setting. Retail
  or Store Demo mode, if the TV has one, disables most of these at once.
- The master has a **silent audio track** by default. That is deliberate — a booth
  screen is normally muted, and licensed music is a rights question. Add one with
  `--audio track.mp3` if you have cleared it.
- Take the file on a **FAT32 or exFAT USB stick**; some TVs will not read NTFS.
- The `1080` preset is H.264 High profile, which is the most compatible option. If you
  are running off a real media player, `--preset 4k` gives a much crisper master —
  worth it here, because the loop is mostly typography, and type is what shows softness
  on a 70" panel.

---

## The transition

There is exactly one, used at every cut — a gold panel with a curved leading edge
sweeps up the frame, covers it completely, and continues off the top to reveal the next
scene. It carries the brochure's paw texture, and it fully covers the frame at its
midpoint, which is what lets the same 22-frame asset sit between any two scenes in any
order.

To retime or reshape it, edit `lib/transition.js`. Two constraints:

- `FRAMES` **must stay even**. The builder splits the transition in half and
  concatenates a tail and a head; an odd count puts the split on a half-frame and
  ffmpeg's concat filter mangles the joined timeline.
- The shape must reach **full frame coverage** around `t = 0.5`, otherwise the hard cut
  underneath becomes visible.

---

## Copy notes

All on-screen copy lives in `content/copy.js`. Two things to look at before you sign
this off:

1. **`doce` → `dose`.** The brochure proof reads *"A multivitamin with a real joint
   doce built in."* That is a typo for *dose*; the loop uses the corrected line. It is
   worth fixing on the printed piece too.

2. **Endorsement claims — worth a compliance check.** `brand.mdx` in this repo states
   that *"Pup Choice makes no formulation-credential claims (no veterinarian or
   doctoral endorsement is asserted anywhere in brand copy)."* But the jar artwork in
   the brochure carries a **"PH.D. ENDORSED"** flag, and the Cranberry Urinary product
   page describes a *"veterinarian-inspired blend"*. Those three statements cannot all
   be right.

   **No endorsement claim appears anywhere in this video's copy** — the deck sticks to
   the brochure's approved one-liners and to verifiable facts (140-count jars, 4.6 from
   1,800+ reviews, GMP/NASC facility, Made in USA, 90-day guarantee, Editor's Choice
   from Dog Food Advisor). If the P.h.D. flag is substantiated and you want it on
   screen, add it deliberately. If it is not, the jar artwork is the bigger problem,
   because that is what NASC and the show floor will see.

Everything else — the slogan, the per-SKU one-liners, the stat cards — is lifted
verbatim from the brochure.

---

## How it fits together

```
build.js              orchestrator: show -> stills -> segments -> wipes -> concat
content/copy.js       every word on screen, per SKU and per brand beat
lib/brand.js          palette, Poppins, paw texture, laurel mark
lib/cards.js          HTML template per card type
lib/transition.js     the gold swoosh wipe, as SVG frames
lib/show.js           running order + how much footage a target length needs
lib/render.js         Chromium screenshot layer, memoised on content hash
```

The build is deterministic and cached: identical cards are only rendered once, and
re-running with the same flags reproduces the same file.

### Requirements

Node 18+, and a Chromium that Playwright can drive. The build looks for
`$CHROME_PATH`, then `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`, then falls
back to Playwright's own managed browser (`npx playwright install chromium`).
`ffmpeg` and `ffprobe` come from npm — nothing to install system-wide.
