"""Pup Choice brand kit: still cards + transition frames, matching the SuperZoo brochure."""
import math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1080, 1920           # 9:16, TikTok-native
GOLD      = (242, 196, 60)
GOLD_DEEP = (198, 152, 30)
BG        = (27, 18, 13)
BG2       = (16, 10, 7)
WHITE     = (255, 255, 255)
PAW       = (44, 30, 21)

HERE  = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
BRAND = os.path.join(HERE, "brand")


def font(size, weight="Bold"):
    """Montserrat variable font at a named weight; Poppins-Bold as fallback."""
    try:
        f = ImageFont.truetype(os.path.join(FONTS, "Montserrat[wght].ttf"), size)
        f.set_variation_by_name(weight)
        return f
    except Exception:
        return ImageFont.truetype(os.path.join(FONTS, "Poppins-Bold.ttf"), size)


def paw(d, cx, cy, s, fill):
    """One paw print: main pad + four toes."""
    d.ellipse([cx - s * .58, cy - s * .30, cx + s * .58, cy + s * .62], fill=fill)
    for ang, r in ((-148, .34), (-108, .38), (-72, .38), (-32, .34)):
        a = math.radians(ang)
        tx, ty = cx + math.cos(a) * s * .78, cy + math.sin(a) * s * .78
        d.ellipse([tx - s * r * .62, ty - s * r * .78,
                   tx + s * r * .62, ty + s * r * .78], fill=fill)


def background(w=W, h=H):
    """Dark vignette ground scattered with faint paw prints, as on the brochure."""
    im = Image.new("RGB", (w, h), BG)
    d  = ImageDraw.Draw(im)
    for i in range(h):                                   # subtle vertical falloff
        t = abs(i - h / 2) / (h / 2)
        c = tuple(int(BG[k] + (BG2[k] - BG[k]) * t ** 1.6) for k in range(3))
        d.line([(0, i), (w, i)], fill=c)

    pw = Image.new("RGB", (w, h), (0, 0, 0))
    pd = ImageDraw.Draw(pw)
    rnd = 12345
    for _ in range(54):                                  # deterministic scatter
        rnd = (rnd * 1103515245 + 12345) % (1 << 31)
        x = rnd % w
        rnd = (rnd * 1103515245 + 12345) % (1 << 31)
        y = rnd % h
        rnd = (rnd * 1103515245 + 12345) % (1 << 31)
        s = 16 + rnd % 18
        paw(pd, x, y, s, PAW)
    pw = pw.filter(ImageFilter.GaussianBlur(0.6))
    return Image.blend(im, Image.blend(im, pw, 0.55), 0.5)


def logo(size):
    """Crest badge, if present. Returns None when the asset is missing."""
    for name in ("badge.png", "badge_rgba.png", "logo.png"):
        p = os.path.join(BRAND, name)
        if os.path.exists(p):
            im = Image.open(p).convert("RGBA")
            im.thumbnail((size, size), Image.LANCZOS)
            return im
    return None


def wrap(d, text, f, maxw):
    lines, cur = [], ""
    for word in text.split():
        t = (cur + " " + word).strip()
        if d.textlength(t, font=f) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def rich_line(d, x, y, parts, f, anchor="lt"):
    """Draw [(text, colour), ...] as one line; returns its width."""
    total = sum(d.textlength(t, font=f) for t, _ in parts)
    cx = x - total / 2 if anchor == "mt" else x
    for t, c in parts:
        d.text((cx, y), t, font=f, fill=c)
        cx += d.textlength(t, font=f)
    return total


def still_card(path, w=W, h=H):
    """The every-3-clips brand card: logo, headline, Made in USA, palatability line."""
    im = background(w, h)
    d  = ImageDraw.Draw(im)
    S  = w / 1080.0

    y = int(h * 0.235)
    lg = logo(int(280 * S))
    if lg:
        im.paste(lg, (int(w / 2 - lg.width / 2), y), lg)
        y += lg.height + int(38 * S)
    else:                                                # placeholder ring
        r = int(120 * S)
        d.ellipse([w / 2 - r, y, w / 2 + r, y + 2 * r], outline=GOLD, width=int(7 * S))
        pf = font(int(60 * S), "Bold")
        paw(d, w / 2, y + r, int(58 * S), GOLD)
        y += 2 * r + int(38 * S)

    f = font(int(62 * S), "ExtraBold")
    tw = rich_line(d, w / 2, y, [("PUP", WHITE), (" CHOICE", GOLD)], f, "mt")
    y += int(86 * S)
    d.line([(w / 2 - tw / 2, y), (w / 2 + tw / 2, y)], fill=GOLD, width=int(4 * S))
    y += int(76 * S)

    # Headline — brochure line-breaks kept verbatim, "treat." in gold.
    fh = font(int(78 * S), "ExtraBold")
    rich_line(d, w / 2, y, [("If you don’t tell them,", WHITE)], fh, "mt")
    y += int(96 * S)
    rich_line(d, w / 2, y,
              [("they’ll think it’s a ", WHITE), ("treat.", GOLD)], fh, "mt")
    y += int(158 * S)

    # Two hammered messages.
    fb = font(int(54 * S), "ExtraBold")
    bh = int(112 * S)
    d.rounded_rectangle([int(80 * S), y, w - int(80 * S), y + bh],
                        radius=int(18 * S), fill=(38, 26, 18), outline=GOLD, width=int(3 * S))
    d.text((w / 2, y + bh / 2), "MADE IN THE USA", font=fb, fill=GOLD, anchor="mm")
    y += bh + int(46 * S)

    fp = font(int(40 * S), "SemiBold")
    for ln in wrap(d, "Palatability is the #1 thing owners mention in our reviews.",
                   fp, w - int(180 * S)):
        d.text((w / 2, y), ln, font=fp, fill=(232, 226, 218), anchor="mt")
        y += int(56 * S)

    im.save(path, quality=95)
    return path


def band_frames(outdir, n=14, w=W, h=H):
    """Transparent PNGs of a gold diagonal band travelling left→right.

    Overlaid on a diagonal xfade so the brochure's gold edge rides the wipe.
    The band tracks the same `diagtl` sweep ffmpeg uses, hence the matching lean.
    """
    os.makedirs(outdir, exist_ok=True)
    S     = w / 1080.0
    lean  = h * .55                       # horizontal run over the frame height
    paths = []
    for i in range(n):
        t  = i / (n - 1)
        im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d  = ImageDraw.Draw(im, "RGBA")
        # Leading edge travels from off-left to off-right across the whole sweep.
        cx = -lean - 260 * S + t * (w + lean + 520 * S)

        def slab(x0, wid, col):
            d.polygon([(x0, h), (x0 + wid, h),
                       (x0 + wid + lean, 0), (x0 + lean, 0)], fill=col)

        slab(cx - 250 * S,  90 * S, (*GOLD_DEEP, 165))     # trailing accents
        slab(cx - 130 * S,  46 * S, (*GOLD, 205))
        slab(cx,           170 * S, (*GOLD, 255))          # main gold bar
        slab(cx + 190 * S,  30 * S, (*GOLD_DEEP, 190))

        px, py = cx + 85 * S + lean * .5, h / 2            # paw riding the bar
        if -220 < px < w + 220:
            paw(d, px, py, int(74 * S), (27, 18, 13, 255))

        p = os.path.join(outdir, f"b{i:03d}.png")
        im.save(p)
        paths.append(p)
    return paths


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
    print(still_card(os.path.join(HERE, "out", "card.jpg")))
    fr = band_frames(os.path.join(HERE, "out", "band"))
    print(len(fr), "band frames")
