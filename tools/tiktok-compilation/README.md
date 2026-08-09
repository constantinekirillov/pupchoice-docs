# TikTok review compilation builder

Stitches saved TikTok review clips into a branded Pup Choice compilation:

```
clip → gold wipe → clip → gold wipe → clip → BRAND CARD → clip → …
```

- Clips are **interleaved** so the same product never lands twice in a row.
- Every cut is a **diagonal wipe** with the brochure's gold band riding the edge.
- A **brand still card** lands after every 3 clips (`--every`) and closes the film:
  crest + PUP CHOICE, *"If you don't tell them, they'll think it's a treat."*,
  **MADE IN THE USA**, and *"Palatability is the #1 thing owners mention in our reviews."*

Output is 1080×1920 (9:16), 30 fps, H.264/AAC.

## Requirements

```
apt-get install -y ffmpeg     # ffmpeg 6.x, needs the xfade filter
pip install Pillow
```

Montserrat (brochure headline face) and Poppins are vendored in `fonts/`.

## Brand assets

Drop the gold crest badge at `brand/badge.png` (transparent PNG, ≥512 px).
Without it the card falls back to a drawn gold paw ring — fine for layout
checks, not for anything anyone sees.

## Usage

Build a manifest grouping clip paths by product — the grouping is what drives
the interleave, so it needs to be right:

```json
{
  "24-in-1 Multivitamin":  ["/clips/multi/a.mp4", "/clips/multi/b.mp4"],
  "Hip & Joint Mobility":  ["/clips/hip/a.mp4"],
  "Omega Skin & Coat":     ["/clips/omega/a.mp4"]
}
```

Then:

```bash
python3 build.py manifest.json -o pupchoice_compilation.mp4 -w work
```

| flag | default | meaning |
|---|---|---|
| `--every N` | 3 | brand card after every N clips |
| `--seed N` | 7 | shuffle seed; change it for a different order |
| `--limit N` | all | use only the first N clips (quick previews) |

`brandkit.py` renders the card and wipe frames and can be run alone to preview
them: `python3 brandkit.py` writes `out/card.jpg` and `out/band/`.

## How it holds up at scale

Each segment contributes its **body**, and each boundary contributes a
**transition** built from the 0.44 s the two neighbours give up — so nothing is
lost and every piece is encoded to identical parameters. The final assembly is
therefore a stream copy, which keeps the build linear rather than quadratic as
clip counts grow. Budget roughly 3–4 s of build time per clip.

Clips shorter than 1.6 s and clips ffmpeg cannot decode are dropped and listed
at the end of the run.

Non-vertical clips are fitted whole and matted onto a blurred blow-up of
themselves, so a stray landscape clip keeps its content instead of being
cropped to a sliver.
