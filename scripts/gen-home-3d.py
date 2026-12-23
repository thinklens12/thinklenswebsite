#!/usr/bin/env python3
"""Render the homepage's 3D frames: the hero mark and the services stack.

  python3 scripts/gen-home-3d.py mark      41 frames, the logo turning -16 to +16 degrees
  python3 scripts/gen-home-3d.py stack     41 frames, the six layers opening
  python3 scripts/gen-home-3d.py scene stack 1.0 out.json    write one scene, render nothing

Writes images/home/<mark|stack>/NN.webp and skips frames that exist, so delete the ones
you want to redo. Budget 6-15 seconds a frame on an M3 Pro.

Needs cwebp (brew install webp) and Prisma, an Apache 2.0 path tracer that runs on the CPU:
  https://github.com/Mdx2025/prisma-render  (commit 0120ca4, `make build/studio`)
Set PRISMA_DIR if it isn't in ~/prisma.

Lengths are in mm, Y is up. main.js draws lines over the stack, so CLOSED, OPEN, the reveal
timing, STACK_CAM and CROP must match the numbers there. The background renders as exactly
#0a0a0b (--bg); if --bg changes, change AMBIENT too.
"""
import json, math, os, random, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRISMA = os.path.expanduser(os.environ.get("PRISMA_DIR", "~/prisma"))
WORK = os.path.join(PRISMA, "out", "thinklens-home")

MATERIALS = {
    "glass": {"color": [.975, .98, 1.0], "metal": 0, "rough": 0, "ior": 1.5},
    "bglass": {"color": [.10, .45, 1.0], "metal": 0, "rough": 0, "ior": 1.48},
    "cell": {"color": [.07, .075, .085], "metal": 1, "rough": .27},
    "slate": {"color": [.20, .215, .24], "metal": 1, "rough": .34},
    "black": {"color": [.012, .013, .016], "metal": 0, "rough": .32, "coat": 1},
    "steel": {"color": [.62, .64, .68], "metal": 1, "rough": .2},
    "blue": {"color": [0, .16, .62], "metal": .1, "rough": .42, "coat": .25},
}


def ease(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


# ── Services stack ──────────────────────────────────────────────────────────
SIZE = 150
CLOSED = [16.5, 8.6, 8.2, 8.8, 11]
OPEN = [36, 34, 34, 35, 36]
STACK_CAM = {"eye": [380, 250, 460], "target": [0, 17, 0], "fov": 27.4}
CROP = (135, 0, 630, 900)          # x, y, w, h of the 900 px render: the middle 70%


def layers(u):
    """Height of each layer, and how far the report's bars have grown, at progress u."""
    y = [0]
    for k in range(5):
        y.append(y[-1] + CLOSED[k] + (OPEN[k] - CLOSED[k]) * ease((u - .15 * k) / .22))
    mid = (y[0] + y[-1]) / 2
    return [v - mid for v in y], ease((u - .74) / .26)


def stack(u):
    rnd, r = random.Random(11), lambda v: round(v, 3)
    y, bars = layers(u)
    parts = {}

    def slab(h, material, thick=7):
        return {"shape": "box", "size": [SIZE, thick, SIZE], "corner": 20, "bevel": 1.2,
                "sides": 16, "pos": [0, r(h), 0], "material": material}

    parts["l0"] = slab(y[0], "slate")                              # raw data: loose blocks
    placed = []
    while len(placed) < 44:
        q = rnd.uniform(4.5, 8.6)
        x, z = rnd.uniform(-63, 63), rnd.uniform(-63, 63)
        if any(math.hypot(x - a, z - b) < (q + s) * .75 for a, b, s in placed):
            continue
        placed.append((x, z, q))
        parts[f"r{len(placed)}"] = {
            "shape": "box", "size": [r(q)] * 3, "corner": .9, "bevel": .5, "sides": 3,
            "pos": [r(x), r(y[0] + 3.4 + q / 2), r(z)], "rot": [0, r(rnd.uniform(0, 90)), 0],
            "material": rnd.choice(["blue", "blue", "steel", "slate", "slate"])}
    parts["l1"] = {"shape": "plate", "columns": 10, "rows": 10, "pitch": 15, "height": 6,
                   "radius": 4.6, "sides": 32, "pos": [0, r(y[1]), 0], "material": "slate"}  # sieve
    parts["l2"] = slab(y[2], "glass")
    parts["l3"] = slab(y[3], "blue", 5)
    parts["l4"] = slab(y[4], "cell")                               # ordered tiles
    for a in range(7):
        for b in range(7):
            parts[f"o{a}{b}"] = {
                "shape": "box", "size": [12, 3, 12], "corner": 2, "bevel": .6, "sides": 4,
                "pos": [(a - 3) * 18, r(y[4] + 4.6), (b - 3) * 18],
                "material": "blue" if (a * 3 + b * 5) % 7 == 0 else "black"}
    parts["l5"] = slab(y[5], "glass", 6)                           # report: bars grow last
    for a, full in enumerate([14, 22, 19, 31, 38, 52]):
        h = 3 + (full - 3) * ease(bars * 1.6 - a * .12)
        parts[f"c{a}"] = {
            "shape": "box", "size": [13, r(h), 13], "corner": 2.2, "bevel": .9, "sides": 5,
            "pos": [r((a - 2.5) * 21), r(y[5] + 3.2 + h / 2), 0],
            "material": "blue" if a == 5 else "steel" if a % 2 else "cell"}
    return parts, STACK_CAM


# ── Hero mark ───────────────────────────────────────────────────────────────
def mark(yaw):
    """The logo: a ring, two dots, and a glass sphere cut into six slices."""
    radius, n = 40, 6
    cuts = [-radius + 2 * radius * i / n for i in range(n + 1)]
    parts = {
        "root": {"pos": [0, 0, 0], "rot": [0, yaw, 0]},
        "g": {"parent": "root", "pos": [0, 0, 0], "rot": [90, 0, 0]},
        "ring": {"parent": "g", "shape": "torus", "radius": 66, "tube": 4.6, "sides": 240, "steps": 48, "material": "cell"},
        "rim": {"parent": "g", "shape": "torus", "radius": 70.4, "tube": .9, "sides": 240, "steps": 16, "material": "blue"},
    }
    for name, pos in [("d1", [-44.5, 51.5, 0]), ("d2", [40.5, -52.5, 0])]:
        parts[name] = {"parent": "root", "shape": "sphere", "radius": 13.5, "sides": 128, "material": "blue", "pos": pos}
    # Brightest side forward. The core turns 65% as far as the ring, so the two slide past each other.
    parts["core"] = {"parent": "root", "pos": [0, 0, 0], "rot": [0, round(-14 - .35 * yaw, 3), 0]}
    parts["ax"] = {"parent": "core", "pos": [0, 0, 0], "rot": [0, 0, -62]}
    for i in range(n):
        lo, hi = cuts[i] + .35 * (i > 0), cuts[i + 1] - .35 * (i < n - 1)
        steps, a0, b0 = 36, math.asin(lo / radius), math.asin(hi / radius)
        pts = [[radius * math.cos(a0 + (b0 - a0) * q / steps), radius * math.sin(a0 + (b0 - a0) * q / steps)]
               for q in range(steps + 1)]
        if i == 0:
            pts[0] = [0, -radius]
        if i == n - 1:
            pts[-1] = [0, radius]
        profile = ([[0, lo]] if i > 0 else []) + [[round(x, 4), round(y, 4)] for x, y in pts] + ([[0, hi]] if i < n - 1 else [])
        parts[f"q{i}"] = {"parent": "ax", "shape": "lathe", "smooth": True, "sides": 320,
                          "material": "bglass" if i % 2 else "glass", "pos": [0, 0, 0], "profile": profile}
    return parts, {"eye": [60, 70, 640], "target": [0, 0, 0], "fov": 16.4}


def scene(kind, value):
    parts, camera = (stack if kind == "stack" else mark)(value)
    used = {p.get("material") for p in parts.values()}
    return {"version": 1, "camera": camera, "materials": {n: m for n, m in MATERIALS.items() if n in used}, "parts": parts}


# ── Light: a soft studio panorama in the brand colours ──────────────────────
AMBIENT = [.01729, .01729, .01753]
SOFTBOXES = [                      # direction, width and height in degrees, colour, edge softness
    ((60, 520, 260), 190, 34, (8.2, 8.5, 9.2), .7),        # long overhead strip
    ((-640, 60, 60), 34, 90, (.0, 1.55, 6.0), .8),         # blue wash
    ((330, 40, -560), 30, 90, (.0, 1.5, 5.8), .8),         # blue rim, far side
    ((-60, -430, -120), 140, 30, (.0, .45, 2.2), .8),      # blue under-glow
    ((700, 170, 60), 12, 80, (5.0, 5.3, 6.0), .6),         # slim white key
    ((120, 120, 640), 9, 70, (2.6, 2.8, 3.2), .6),
]


def write_panorama(path, softboxes=SOFTBOXES, width=1024, height=512):
    boxes = []
    for d, wide, tall, rgb, soft in softboxes:
        n = math.sqrt(sum(c * c for c in d))
        x, y, z = (c / n for c in d)
        boxes.append((math.atan2(x, z), math.asin(y), math.radians(wide) / 2, math.radians(tall) / 2, rgb, soft))

    def pixel(az, el):
        c = AMBIENT
        for a, e, w, h, rgb, s in boxes:
            da = abs((az - a + math.pi) % (2 * math.pi) - math.pi) * max(.12, math.cos(e))
            k = ease((w - da) / (w * s)) * ease((h - abs(el - e)) / (h * s))
            if k > 0:
                c = [p + k * q for p, q in zip(c, rgb)]
        top = max(c)
        frac, exp = math.frexp(top)
        return [min(255, int(p * (frac * 256 / top))) for p in c] + [exp + 128]

    out = bytearray(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n" % (height, width))
    for row in range(height):
        el = math.pi / 2 - (row + .5) / height * math.pi
        px = [pixel((x + .5) / width * 2 * math.pi - math.pi, el) for x in range(width)]
        out += bytes([2, 2, width >> 8, width & 255])
        for ch in range(4):
            line = [p[ch] for p in px]
            for i in range(0, width, 128):
                out += bytes([len(line[i:i + 128])]) + bytes(line[i:i + 128])
    with open(path, "wb") as f:
        f.write(out)


# ── Render ──────────────────────────────────────────────────────────────────
JOBS = {   # value of each frame, render width, samples per pixel, WebP quality, crop
    "mark": ([round(-16 + i * .8, 3) for i in range(41)], 1000, 128, 74, None),
    "stack": ([round(i / 40, 4) for i in range(41)], 900, 96, 78, CROP),
}


def render(kind):
    values, width, spp, quality, crop = JOBS[kind]
    dest = os.path.join(ROOT, "images", "home", kind)
    os.makedirs(dest, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    hdr, photo = os.path.join(WORK, "studio.hdr"), os.path.join(WORK, "photo.json")
    write_panorama(hdr)
    with open(photo, "w") as f:
        json.dump({"hdri": os.path.relpath(hdr, PRISMA), "rotation": 0, "gain": 1, "lights": [], "floor_radius": 0,
                   "bounces": 24, "denoise": True, "detail": True, "blue_noise": True, "tonemap": "neutral", "ev": .35}, f)
    workers = str(max(1, (os.cpu_count() or 4) - 2))
    for i, value in enumerate(values):
        webp = os.path.join(dest, f"{i:02d}.webp")
        if os.path.exists(webp):
            continue
        base = os.path.join(WORK, f"{kind}-{i:02d}")
        with open(base + ".json", "w") as f:
            json.dump(scene(kind, value), f)
        if os.path.exists(base + ".png"):
            os.remove(base + ".png")                               # Prisma never overwrites
        rel = os.path.relpath(base, PRISMA)
        subprocess.run(["nice", "-n", "8", "./prisma", "render", rel + ".json", "--photo", os.path.relpath(photo, PRISMA),
                        "--width", str(width), "--spp", str(spp), "--workers", workers, "--out", rel + ".png"],
                       cwd=PRISMA, check=True, stdout=subprocess.DEVNULL)
        cut = ["-crop", *map(str, crop)] if crop else []
        subprocess.run(["cwebp", "-quiet", "-q", str(quality), "-m", "6", *cut, base + ".png", "-o", webp], check=True)
        print("rendered", os.path.relpath(webp, ROOT), flush=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 4 and args[0] == "scene" and args[1] in JOBS:
        with open(args[3], "w") as f:
            json.dump(scene(args[1], float(args[2])), f)
    elif len(args) == 1 and args[0] in JOBS:
        render(args[0])
    else:
        sys.exit(__doc__)
