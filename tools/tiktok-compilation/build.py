"""Assemble TikTok review clips into a branded Pup Choice compilation.

Every cut is a diagonal wipe with the brochure's gold band riding the edge, and
a brand still card lands after every N clips. Clips are interleaved so the same
product never appears twice in a row.

Structure: each segment contributes its body, and each boundary contributes a
transition built from the D seconds the two neighbours give up. Nothing is lost
and every piece is encoded to identical parameters, so the final concat is a
stream copy — which is what keeps this linear as clip counts grow.
"""
import argparse, json, os, random, shutil, subprocess
import brandkit as bk

W, H, FPS = bk.W, bk.H, 30
D        = 0.44          # transition length, seconds
CARD_SEC = 3.0
MIN_CLIP = 1.6           # clips shorter than this are dropped


def run(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(f"{' '.join(cmd[:8])}... failed:\n{p.stderr[-1200:]}")
    return p.stdout


def probe(path, entries, stream=None):
    cmd = ["ffprobe", "-v", "error"]
    if stream:
        cmd += ["-select_streams", stream]
    cmd += ["-show_entries", entries, "-of", "csv=p=0", path]
    return run(cmd).strip()


def duration(path):
    try:
        return float(probe(path, "format=duration"))
    except ValueError:
        return 0.0


def has_audio(path):
    return bool(probe(path, "stream=index", "a"))


def aspect(path):
    w, h = (int(x) for x in probe(path, "stream=width,height", "v:0").split(",")[:2])
    return w / h


ENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
       "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2",
       "-video_track_timescale", "90000"]


def normalize(src, dst):
    """Identical geometry/rate/codec for every segment, so concat is a copy.

    Vertical-ish clips fill the frame. Anything wider than 9:16 is fitted whole
    and matted onto a blurred blow-up of itself, so a landscape clip keeps its
    content instead of losing most of the frame.
    """
    if aspect(src) <= (W / H) * 1.05:
        vf = (f"scale={W}:{H}:force_original_aspect_ratio=increase,"
              f"crop={W}:{H},setsar=1,fps={FPS},format=yuv420p")
    else:
        vf = (f"split[bg][fg];"
              f"[bg]scale={W}:{H}:force_original_aspect_ratio=increase,"
              f"crop={W}:{H},gblur=sigma=28,eq=brightness=-0.10[bgb];"
              f"[fg]scale={W}:{H}:force_original_aspect_ratio=decrease[fgs];"
              f"[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1,fps={FPS},format=yuv420p")

    cmd = ["ffmpeg", "-y", "-v", "error", "-i", src]
    if has_audio(src):
        cmd += ["-filter_complex",
                f"[0:v]{vf}[v];[0:a]aformat=sample_fmts=fltp:sample_rates=48000:"
                f"channel_layouts=stereo[a]", "-map", "[v]", "-map", "[a]"]
    else:
        cmd += ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
                "-filter_complex", f"[0:v]{vf}[v]",
                "-map", "[v]", "-map", "1:a", "-shortest"]
    run(cmd + ENC + [dst])
    return dst


def card_segment(dst, cardimg):
    """Brand still card, held with a slow push-in so it doesn't feel frozen."""
    run(["ffmpeg", "-y", "-v", "error", "-loop", "1", "-i", cardimg,
         "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
         "-vf", (f"scale={int(W*1.1)}:-2,"
                 f"zoompan=z='min(zoom+0.00055,1.10)':d={int(CARD_SEC*FPS)}:"
                 f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{H}:fps={FPS},"
                 f"setsar=1,format=yuv420p"),
         "-map", "0:v", "-map", "1:a", "-t", str(CARD_SEC)] + ENC + [dst])
    return dst


def body(src, dst, head, tail):
    """The part of a segment not consumed by its neighbouring transitions."""
    dur = duration(src) - head - tail
    run(["ffmpeg", "-y", "-v", "error", "-ss", f"{head:.3f}", "-t", f"{dur:.3f}",
         "-i", src, "-map", "0:v", "-map", "0:a"] + ENC + [dst])
    return dst


def transition(a, b, dst, banddir):
    """Diagonal wipe from the tail of `a` into the head of `b`, gold band on the edge."""
    n    = len([f for f in os.listdir(banddir) if f.endswith(".png")])
    tail = max(duration(a) - D, 0)
    run(["ffmpeg", "-y", "-v", "error",
         "-ss", f"{tail:.3f}", "-t", f"{D:.3f}", "-i", a,
         "-t", f"{D:.3f}", "-i", b,
         "-framerate", f"{n / D:.4f}", "-i", os.path.join(banddir, "b%03d.png"),
         "-filter_complex",
         (f"[0:v]fps={FPS},setsar=1[va];[1:v]fps={FPS},setsar=1[vb];"
          f"[va][vb]xfade=transition=diagtl:duration={D}:offset=0[x];"
          f"[2:v]fps={FPS},scale={W}:{H}[bd];"
          f"[x][bd]overlay=0:0:shortest=1,format=yuv420p[v];"
          f"[0:a][1:a]acrossfade=d={D}[a]"),
         "-map", "[v]", "-map", "[a]", "-t", f"{D:.3f}"] + ENC + [dst])
    return dst


def interleave(groups, seed=7):
    """Round-robin across products, always drawing from the largest remaining
    pool that isn't the product just used. Prevents same-product runs."""
    rnd   = random.Random(seed)
    pools = {k: rnd.sample(v, len(v)) for k, v in groups.items() if v}
    order, prev = [], None
    while any(pools.values()):
        cand = [k for k, v in pools.items() if v and k != prev]
        if not cand:                                     # only the previous left
            cand = [k for k, v in pools.items() if v]
        best = max(len(pools[k]) for k in cand)
        pick = rnd.choice([k for k in cand if len(pools[k]) == best])
        order.append((pick, pools[pick].pop()))
        prev = pick
    return order


def build(manifest, outfile, work, every=3, seed=7, limit=None):
    os.makedirs(work, exist_ok=True)
    segs = os.path.join(work, "seg")
    shutil.rmtree(segs, ignore_errors=True)
    os.makedirs(segs)

    order = interleave(json.load(open(manifest)), seed)
    if limit:
        order = order[:limit]

    card = bk.still_card(os.path.join(work, "card.jpg"))
    band = os.path.join(work, "band")
    bk.band_frames(band)
    cardv = card_segment(os.path.join(work, "card.mp4"), card)

    # Normalize clips, then interleave brand cards into the segment sequence.
    seq, dropped = [], []
    for i, (product, path) in enumerate(order):
        seg = os.path.join(segs, f"c{i:04d}.mp4")
        try:
            normalize(path, seg)
            if duration(seg) < MIN_CLIP:
                dropped.append((os.path.basename(path), "too short"))
                continue
        except RuntimeError as e:
            dropped.append((os.path.basename(path), str(e)[:80]))
            continue
        seq.append(seg)
        print(f"  [{len(seq)}/{len(order)}] {product}  {os.path.basename(path)}")

    clips = list(seq)
    seq = []
    for n, c in enumerate(clips, 1):
        seq.append(c)
        if n % every == 0:
            seq.append(cardv)
    if seq[-1] != cardv:
        seq.append(cardv)                                 # always end on brand

    # Bodies + transitions.
    parts = []
    for i, s in enumerate(seq):
        head = D if i > 0 else 0.0
        tail = D if i < len(seq) - 1 else 0.0
        b = os.path.join(segs, f"b{i:04d}.mp4")
        parts.append(body(s, b, head, tail))
        if i < len(seq) - 1:
            t = os.path.join(segs, f"t{i:04d}.mp4")
            parts.append(transition(s, seq[i + 1], t, band))

    lst = os.path.join(work, "concat.txt")
    with open(lst, "w") as fh:
        for p in parts:
            fh.write(f"file '{os.path.abspath(p)}'\n")
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0",
         "-i", lst, "-c", "copy", "-movflags", "+faststart", outfile])

    print(f"\n{len(clips)} clips + {sum(1 for s in seq if s is cardv)} cards")
    for name, why in dropped:
        print(f"  ! dropped {name}: {why}")
    print(f"{outfile}  {duration(outfile):.1f}s  {os.path.getsize(outfile)/1e6:.1f} MB")
    return outfile


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest")
    ap.add_argument("-o", "--out", default="pupchoice_compilation.mp4")
    ap.add_argument("-w", "--work", default="work")
    ap.add_argument("--every", type=int, default=3)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--limit", type=int, default=None)
    a = ap.parse_args()
    build(a.manifest, a.out, a.work, a.every, a.seed, a.limit)
