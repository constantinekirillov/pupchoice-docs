# The Traceable Gallery of Babel

Every possible image of a chosen size and color depth, each at one exact address.

Jonathan Basile's Gallery of Babel holds every image too, but shelves them at random. Almost every image is static, so static is all you find. This gallery holds the same images in a different order. Images with visible structure sit together, next to others like them. Static is still here, at the addresses full of large digits.

## Open it

Open `index.html` in a browser. You need no build step, no install, and no network.

## Look around

- **Walk.** Press **Jump** for a random address, **Nudge** for a small change, or **Drift** to keep moving.
- **Turn the dials.** Each scale has a budget for how far it may leave its prediction. Lower the **Detail ceiling** to see compositions only. Choose **Chaos** to open everything.
- **Branch.** Pick one of nine or sixteen children of the image on screen.
- **Bring your own.** Drop a photo, paint, or stamp a word. The app shows its address at once.
- **Hold pixels still.** Everything you hold stays, and the rest of the image walks around it.
- **Hunt.** A background worker scores images as fast as your computer allows and shows the best. The page reports the real rate.
- **Switch worlds.** See the address of the same image in the classic, shuffled gallery.
- **Keep finds.** The Atlas stores addresses, not pictures.

## Why every image is there

An image is a list of `3 × N × N` numbers from `0` to `C - 1`. An address is a list of the same length and range. Its numbers are called digits.

1. **Every pixel is visited once.** Scale `L0` is one pixel. Each later scale splits every cell into four. The top-left pixel is already known, and the other three are new. That makes `1 + 3 × (1 + 4 + 16 + …) = N × N` pixels.
2. **Every guess can be repeated.** The guess for a pixel uses only pixels that are already drawn. The encoder and the decoder run the same line of code.
3. **Every digit is one value.** The digit counts outward from the guess: same, one up, one down, two up, two down. When one side runs out, the other side takes the rest. For any guess, the `C` digits and the `C` values pair up exactly.

Two different addresses have a first digit where they differ. Everything before it is equal, so the guess is equal, so the pixel differs. No two addresses share an image. Both lists have `C^(3 × N × N)` members, so none is missing.

The map uses small integers only. It has no floating point, no hash, and no lookup of stored images. Read it in `src/core.js`.

### Predictors

The guess decides what a scale of zeros looks like. Each predictor is a complete archive of its own.

| Predictor | Guess | A scale of zeros gives |
| --- | --- | --- |
| Mosaic | The parent, then the rounded mean of three corners | Flat squares |
| Smooth | A four-point cubic through the neighbors | Gradients |
| Facet | The neighbor closest to the local mean | Hard-edged shapes |

### Classic chaos

The classic world shelves the same images with a six-round Feistel network. Each round replaces `(L, R)` with `(R, L xor F(R))`, which you can always undo because `R` is still there. Neighboring addresses open unrelated images.

## Addresses

| Spelling | Example | Length |
| --- | --- | --- |
| Canonical | `64x64.4bit.mosaic \| L0:xY \| L1:P9P9mp \| … \| ~cc` | Always the same for one archive |
| Compressed Address View | `64x64.4bit.mosaic \| Z:… \| ~cc` | Short for calm images |
| Classic | `64x64.4bit.classic \| C:… \| ~cc` | Always the same for one archive |
| Link | `#s-64-4-m-…` | Short for calm images |

- The text is Base64URL. One node of the tree is exactly 2 characters at 4 bits per channel, or 4 at 8 bits.
- There is no padding, so every string of the right length is an address.
- The two characters after `~` catch typing mistakes. You can leave them off.
- The compressed form is a second spelling of the same address, written by an arithmetic coder in integers.

## Check it yourself

- In the app, press **Verify bijection**. It sends random static, a flat color, a gradient, a checkerboard, and the image on screen through both worlds and counts wrong pixels. It also opens all 65,536 images of a tiny archive and checks that none is missing.
- In a terminal, run `npm test`. You need Node 20 or later, and nothing else to install.
- If you have TypeScript, run `tsc -p jsconfig.json` to check the types. The sources are JavaScript with typed comments.

## Change it

Edit the files in `src/`, then run `npm run build` to put them back into `index.html`. Run `npm run check` to see whether `index.html` is current. Nothing is minified, so you can also read the finished page.

| File | Job |
| --- | --- |
| `core.js` | The bijection, address text, and the classic Feistel network |
| `walk.js` | Jump, nudge, step, and children |
| `coder.js` | The Compressed Address View |
| `address.js` | Reading addresses in every spelling |
| `metrics.js` | Smoothness, edges, symmetry, color harmony, shape match, and entropy |
| `scanner.js` | The signal hunter, in a worker or in slices on the page |
| `verify.js` | The self-test |
| `glyphs.js` | The pixel letters |
| `studio.js` | Painting, image fitting, and colors |
| `store.js` | The Atlas |
| `desk.js` | The state of the app |
| `ui.js`, `stage.js`, `panels.js`, `finds.js`, `app.js` | The page |

The files are plain scripts that share one scope. That lets the page build its worker from its own text, so the gallery stays a single file.

## Know the limits

- Almost all images are static. Reordering them cannot change that. Short addresses are rare by simple counting, and the **Inspector** shows the bound for the image on screen.
- A link holds up to 8,000 characters. On claude.ai it holds 128, which fits calm images and most discoveries. When an image needs more, **Copy link** copies its compressed address instead. Open that with **Jump to address**.
- The Atlas and your last session stay in this browser. Use **Export JSON** to move them.
- The page is tested in Chromium. Current versions of Firefox and Safari have the features it uses, but it has not been tested there.

## Fonts

The page embeds IBM Plex Mono and IBM Plex Sans Condensed under the SIL Open Font License. See `src/fonts/LICENSE.txt`.
