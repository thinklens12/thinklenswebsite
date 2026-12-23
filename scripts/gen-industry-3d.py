#!/usr/bin/env python3
"""Render the solid objects that appear over the wireframes on the industry cards.

  python3 scripts/gen-industry-3d.py                 every missing frame of all four
  python3 scripts/gen-industry-3d.py pharma          one object
  python3 scripts/gen-industry-3d.py --draft DIR     first and last frame of each, small and quick

Writes images/industries/<name>/NN.webp (transparent, 960x600). Frames that exist are skipped,
so delete the ones you want to redo. Same tools as gen-home-3d.py: see its header.

Every object uses the pose (rotation, scale, screen centre) and dimensions of its wireframe in
gen-case-study-art.js, seen through a 1 degree lens, which is as good as no perspective. So frame
00 lands exactly on the mesh. **Change a shape in one script and you must change the other.**
One millimetre here is one pixel of the 640x400 drawing.

Keep the objects generic to the industry, as in the wireframes: the case studies are anonymized.
"""
import importlib.util, json, math, os, random, subprocess, sys
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("home3d", os.path.join(HERE, "gen-home-3d.py"))
home3d = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(home3d)
ease, ROOT, PRISMA = home3d.ease, home3d.ROOT, home3d.PRISMA
WORK = os.path.join(PRISMA, "out", "thinklens-industries")
TAU, cos, sin = math.tau, math.cos, math.sin

CAMERA = {"eye": [0, 0, round(320 / math.tan(math.radians(.5)), 2)], "target": [0, 0, 0], "fov": 1}
MATERIALS = {
    "white": {"color": [.66, .66, .67], "metal": 0, "rough": .36, "coat": .4},
    "pearl": {"color": [.74, .74, .75], "metal": 0, "rough": .3, "coat": .6},
    "steel": {"color": [.66, .68, .72], "metal": 1, "rough": .24},
    "blade": {"color": [.52, .55, .61], "metal": 1, "rough": .3},
    "slate": {"color": [.13, .14, .165], "metal": .6, "rough": .38, "coat": .3},
    "black": {"color": [.014, .015, .019], "metal": 0, "rough": .3, "coat": 1},
    "blue": {"color": [0, .19, .78], "metal": .1, "rough": .36, "coat": .5},
}


SOFTBOXES = [                      # like the homepage light, but whiter from the front: these are pale objects
    ((60, 520, 260), 190, 34, (7.6, 7.9, 8.5), .7),        # long overhead strip
    ((-420, 330, 620), 74, 64, (2.9, 2.9, 2.95), .9),       # broad white key, front left
    ((-640, 40, -200), 20, 90, (.0, 1.4, 5.6), .8),       # blue rim, left
    ((560, 20, -320), 20, 90, (.0, 1.5, 6.2), .8),        # blue rim, right
    ((-60, -430, -120), 140, 24, (.0, .4, 1.7), .8),      # blue under-glow
    ((700, 170, 120), 12, 80, (5.0, 5.3, 6.0), .6),        # slim white edge light
]


class Scene:
    """Parts in drawing units, placed by the same pose() as the wireframe script."""

    def __init__(self):
        self.parts, self.verts, self.faces = {}, [], []

    def pose(self, name, rot, scale, cx, cy):
        ax, ay, az = (round(math.degrees(a), 4) for a in rot)
        self.parts[name + "_o"] = {"pos": [cx - 320, 200 - cy, 0], "rot": [ax, 0, az]}
        self.parts[name] = {"parent": name + "_o", "pos": [0, 0, 0], "rot": [0, ay, 0]}
        scene = self

        class Pose:
            def add(self, part, shape, material, pos=(0, 0, 0), rot=(0, 0, 0), **kw):
                k = {"shape": shape, "material": material, "parent": name,
                     "pos": [round(p * scale, 3) for p in pos], "rot": list(rot)}
                for key, v in kw.items():
                    if key in ("size", "radius", "height", "tube", "corner", "bevel"):
                        v = [round(q * scale, 3) for q in v] if isinstance(v, (list, tuple)) else round(v * scale, 3)
                    elif key == "profile":                        # [axial, radius], as in the wireframe
                        v = [[round(r * scale, 3), round(h * scale, 3)] for h, r in v]
                    k[key] = v
                scene.parts[name + "_" + part] = k

            def mesh(self, f, nu, nv, material, wrap_u=False, wrap_v=True):
                """A surface f(u, v), closed around v, with smooth normals."""
                x0 = [cos(rot[1]), sin(rot[1]), cos(rot[0]), sin(rot[0]), cos(rot[2]), sin(rot[2])]

                def at(u, v):
                    x, y, z = f(u, v)
                    x, z = x * x0[0] + z * x0[1], -x * x0[1] + z * x0[0]
                    y, z = y * x0[2] - z * x0[3], y * x0[3] + z * x0[2]
                    x, y = x * x0[4] - y * x0[5], x * x0[5] + y * x0[4]
                    return (cx - 320 + x * scale, 200 - cy + y * scale, z * scale)
                e, base, rows = 1e-3, len(scene.verts), nu if wrap_u else nu + 1
                for i in range(rows):
                    for j in range(nv):
                        u, v = i / nu, j / nv
                        a, b, c, d = at(u - e, v), at(u + e, v), at(u, v - e), at(u, v + e)
                        p, q = [b[k] - a[k] for k in range(3)], [d[k] - c[k] for k in range(3)]
                        n = [q[1] * p[2] - q[2] * p[1], q[2] * p[0] - q[0] * p[2], q[0] * p[1] - q[1] * p[0]]
                        m = math.sqrt(sum(t * t for t in n)) or 1
                        scene.verts.append((at(u, v), [t / m for t in n]))
                for i in range(nu):
                    for j in range(nv):
                        a, b = base + i * nv + j, base + i * nv + (j + 1) % nv
                        c, d = base + (i + 1) % rows * nv + (j + 1) % nv, base + (i + 1) % rows * nv + j
                        scene.faces.append((material, (a, b, c, d)))
        return Pose()

    def write(self, base):
        doc = {"version": 1, "camera": CAMERA, "parts": self.parts, "materials": MATERIALS}
        if self.faces:
            with open(base + ".mtl", "w") as f:
                f.writelines(f"newmtl {n}\nKd .5 .5 .5\n" for n in MATERIALS)
            with open(base + ".obj", "w") as f:
                f.write(f"mtllib {os.path.basename(base)}.mtl\n")
                f.writelines("v %.6f %.6f %.6f\n" % tuple(c / 1000 for c in p) for p, _ in self.verts)
                f.writelines("vn %.5f %.5f %.5f\n" % tuple(n) for _, n in self.verts)
                last = None
                for material, q in self.faces:
                    if material != last:
                        f.write(f"o {material}\nusemtl {material}\n")
                        last = material
                    f.write("f " + " ".join(f"{i + 1}//{i + 1}" for i in q) + "\n")
            doc["import"] = os.path.basename(base) + ".obj"
        with open(base + ".json", "w") as f:
            json.dump(doc, f)
        return base + ".json"


def arc(cx, cy, r, a0, a1, n=10):
    return [[cx + r * cos(a0 + (a1 - a0) * i / n), cy + r * sin(a0 + (a1 - a0) * i / n)] for i in range(n + 1)]


def wall(h0, h1, r, n=14):
    """A straight side in short steps. One long step makes sliver triangles, which shade badly."""
    return [[h0 + (h1 - h0) * i / n, r] for i in range(n + 1)]


ALONG_Z = (90, 0, 0)               # turns a lathe's axis from Y to Z


def aerospace(t):
    """A turbofan. t runs over one blade gap, so the frames loop into an endless spin."""
    s, n = Scene(), 22
    p = s.pose("eng", [0.22, -0.62, 0], 142, 318, 200)
    p.add("cowl", "lathe", "white", rot=ALONG_Z, smooth=True, closed=True, sides=220,
          profile=[[-1.5, .78], [-.9, .98], [-.2, 1.1], [.02, 1.106], [.02, .95], [-.3, .92], [-1.45, .7]])
    p.add("lip", "lathe", "steel", rot=ALONG_Z, smooth=True, closed=True, sides=220,
          profile=[[.03, 1.08], [.03, 1.105], [.12, 1.1], [.26, 1.05], [.3, 1.0], [.24, .95], [.0, .92], [-.3, .915], [-.3, .93], [.0, .94]])
    p.add("seam", "torus", "black", pos=(0, 0, -.62), rot=ALONG_Z, radius=1.041, tube=.008, sides=200)
    p.add("band", "torus", "blue", pos=(0, 0, .3), rot=ALONG_Z, radius=1.0, tube=.013, sides=220, steps=20)
    p.add("back", "lathe", "black", rot=ALONG_Z, sides=160, profile=[[-.46, .001], [-.46, .93]] + [[-.4, max(.001, .93 * (1 - i / 14))] for i in range(15)])
    p.add("hub", "cylinder", "slate", pos=(0, 0, -.24), rot=ALONG_Z, radius=.245, height=.26, sides=96)
    p.add("spin", "lathe", "blue", rot=ALONG_Z, smooth=True, sides=128,
          profile=[[-.14, .001], [-.14, .24], [-.12, .24], [.02, .18], [.14, .1], [.2, .04], [.22, .001]])
    for k in range(n):
        def blade(u, v, k=k):                                      # u: root to tip, v: around the section
            q = min(max(u, 0), 1)
            side, thick = cos(v * TAU), sin(v * TAU)
            r, twist = .2 + .715 * q, .55 * q * q
            a = (k + t) / n * TAU + twist + side * (.1 + .02 * q) * (1.35 - .45 * q)
            z = -.12 + side * .07 * (1 - .4 * q) + .02 * (1 - side * side) + .013 * thick * (1.2 - .7 * q)
            return (r * cos(a), r * sin(a), z)
        p.mesh(blade, 24, 28, "blade")
    return s


def medtech(t):
    """An imaging scanner. The bed slides into the ring."""
    s = Scene()
    p = s.pose("scan", [0.24, -0.66, 0], 100, 352, 178)
    sq = lambda c: math.copysign(abs(c) ** .55, c)

    def gantry(u, v):
        a = u * TAU
        r = 1 + .36 * sq(cos(a))
        return (r * cos(v * TAU) * 1.04, r * sin(v * TAU), .42 * sq(sin(a)))

    def ring(radius, z, tube):
        def f(u, v):
            r = radius + tube * cos(u * TAU)
            return (r * cos(v * TAU) * 1.04, r * sin(v * TAU), z + tube * sin(u * TAU))
        return f
    p.mesh(gantry, 120, 200, "white", wrap_u=True)
    p.mesh(ring(.665, .33, .03), 16, 180, "blue", wrap_u=True)
    p.mesh(ring(1.2, .408, .012), 12, 180, "slate", wrap_u=True)
    slide = -1.0 * ease(t)
    p.add("bed", "box", "white", pos=(0, -.305, 1.275 + slide), size=[.68, .07, 2.55], corner=.09, bevel=.015, sides=10)
    for i in range(5):                                             # cushions
        p.add(f"pad{i}", "box", "slate", pos=(0, -.25, .72 + .4 * i + slide), size=[.58, .06, .385], corner=.05, bevel=.02, sides=8)
    p.add("head", "box", "blue", pos=(0, -.235, .28 + slide), size=[.46, .08, .4], corner=.08, bevel=.02, sides=10)
    p.add("rail", "box", "steel", pos=(0, -.36, 1.5), size=[.4, .06, 1.7], corner=.03, bevel=.01)
    p.add("ped", "box", "white", pos=(0, -.94, 1.85), size=[.44, 1.12, .7], corner=.07, bevel=.02, sides=10)
    p.add("foot", "box", "slate", pos=(0, -1.42, 0), size=[1.9, .16, .8], corner=.06, bevel=.02, sides=10)
    return s


def cpg(t):
    """A carton, a pump dispenser and a jar. The pump presses down and the jar opens."""
    s, tilt = Scene(), .2
    c = s.pose("box", [tilt, -.62, 0], 100, 178, 214)
    c.add("body", "box", "white", size=[1.24, 2.3, .84], corner=.025, bevel=.012, sides=5)
    c.add("band", "box", "blue", pos=(0, -.5, 0), size=[1.246, .62, .846], corner=.027, bevel=.002, sides=5)
    c.add("line", "box", "slate", pos=(0, .86, 0), size=[1.244, .012, .844], corner=.026, bevel=.001, sides=5)

    b = s.pose("pump", [tilt, .35, 0], 100, 330, 214)
    press = .13 * ease(t * 2.2)
    b.add("body", "lathe", "blue", smooth=True, sides=160,
          profile=[[-1.15, .001], [-1.15, .45], [-1.1, .5]] + wall(-1.0, .22, .5) + arc(.22, .17, .33, math.pi / 2, 0, 6)[1:] + [[.56, .001]])
    b.add("label", "lathe", "pearl", sides=160, profile=[[-.72, .001]] + wall(-.72, -.12, .503) + [[-.12, .001]])
    b.add("neck", "cylinder", "white", pos=(0, .6, 0), radius=.17, height=.2, bevel=.01, sides=80)
    b.add("collar", "cylinder", "steel", pos=(0, .77, 0), radius=.22, height=.18, bevel=.02, sides=96)
    b.add("stem", "cylinder", "steel", pos=(0, .98 - press / 2, 0), radius=.06, height=.4 - press, sides=48)
    b.add("head", "box", "white", pos=(.205, 1.235 - press, 0), size=[.75, .13, .24], corner=.11, bevel=.03, sides=10)
    b.add("spout", "cylinder", "white", pos=(.53, 1.15 - press, 0), radius=.045, height=.16, bevel=.012, sides=40)

    j = s.pose("jar", [tilt, 0, 0], 100, 478, 262)
    lift = .62 * ease((t - .25) / .75)
    j.add("body", "lathe", "black", smooth=True, closed=True, sides=160,
          profile=[[-.67, .02], [-.67, .6], [-.6, .66]] + wall(-.55, .18, .66) + [[.25, .59], [.29, .57], [.34, .57], [.34, .52], [.28, .52], [-.55, .5], [-.55, .02]])
    j.add("cream", "lathe", "blue", smooth=True, sides=128,
          profile=[[-.3, .001], [-.3, .51], [.3, .515], [.37, .49], [.42, .4], [.41, .33], [.47, .25], [.47, .17], [.53, .07], [.54, .001]])
    j.add("lid", "lathe", "steel", pos=(0, lift, 0), smooth=True, closed=True, sides=160,
          profile=[[.28, .59], [.28, .63], [.56, .63], [.62, .58], [.625, .3], [.625, .004], [.57, .004], [.57, .55], [.5, .58]])
    return s


def pharma(t):
    """A capsule and two tablets. The capsule opens on the granules inside."""
    s, r, length = Scene(), .62, .95
    outer = r + .05
    c = s.pose("cap", [.5, 0, -.92], 112, 292, 196)
    gap = .95 * ease(t)
    lower = [[-length + y, x] for x, y in arc(0, 0, r, -math.pi / 2, 0, 9)]
    inner = [[-length + y, x] for x, y in arc(0, 0, r - .04, 0, -math.pi / 2, 9)]
    lower[0][1] = inner[-1][1] = .004
    c.add("low", "lathe", "pearl", smooth=True, closed=True, sides=180, profile=lower + wall(-length + .06, .3, r) + wall(.3, -length + .06, r - .04) + inner)
    top = [[length + y, x] for x, y in arc(0, 0, outer, 0, math.pi / 2, 9)]
    under = [[length + y, x] for x, y in arc(0, 0, outer - .04, math.pi / 2, 0, 9)]
    top[-1][1] = under[0][1] = .004
    c.add("up", "lathe", "blue", pos=(0, gap, 0), smooth=True, closed=True, sides=180,
          profile=wall(-.12, length - .06, outer) + top + under + wall(length - .06, -.12, outer - .04))
    rnd, beads = random.Random(4), []
    while len(beads) < 90:                                         # a heap level with the lower half's rim
        q, a, d = rnd.uniform(.062, .095), rnd.uniform(0, TAU), .56 * math.sqrt(rnd.random())
        if d + q > .57:
            continue
        x, z = d * cos(a), d * sin(a)
        y = .36 - .5 * d * d + rnd.uniform(-.16, .03)
        if any(math.dist((x, y, z), b[:3]) < (q + b[3]) * .8 for b in beads):
            if rnd.random() < .985:
                continue
        beads.append((x, y, z, q))
    for i, (x, y, z, q) in enumerate(beads):
        rise = gap * (.35 + .5 * ((i * 7) % 10) / 10) if i % 9 == 0 else 0     # a few follow the cap up
        c.add(f"g{i}", "sphere", "steel" if i % 5 == 0 else "blue" if i % 2 else "pearl", pos=(x * (1 - .3 * (rise > 0)), y + rise, z * (1 - .3 * (rise > 0))), radius=q, sides=24)
    face = [[.186 - .022 * (i / 9) ** 2, max(.001, .5 * i / 9)] for i in range(10)] + [[.135, .565], [.09, .6]]
    tablet = [[-h, w] for h, w in face] + [[0, .6]] + face[::-1]
    for name, material, cx, cy, scale, rx, rz in [("t1", "pearl", 486, 270, 92, .75, -.2), ("t2", "blue", 150, 108, 70, 1.0, .35)]:
        p = s.pose(name, [rx, 0, rz], scale, cx, cy)
        p.add("body", "lathe", material, smooth=True, sides=120, profile=tablet)
        p.add("score", "box", "slate", pos=(0, .175, 0), size=[.94, .03, .03], corner=.01, bevel=.002)
    return s


# name: scene, value of each frame
FILMS = {
    "aerospace": (aerospace, [i / 10 for i in range(10)]),
    "medtech": (medtech, [i / 15 for i in range(16)]),
    "cpg": (cpg, [i / 15 for i in range(16)]),
    "pharma": (pharma, [i / 15 for i in range(16)]),
}


def run(*args, **kw):
    r = subprocess.run(args, capture_output=True, text=True, **kw)
    if r.returncode:
        sys.exit(args[0] + ": " + (r.stdout + r.stderr).strip()[-600:])


def cutout(path, width):
    """How much of each pixel the object covers, as a PGM: 16 samples a pixel, by nudging the camera."""
    sys.path.insert(0, os.path.join(PRISMA, "studio"))
    from cli import Session, document                              # Prisma's own Python front end
    shift, ez, hits = 640 / width, CAMERA["eye"][2], []
    with subprocess.Popen([os.path.join(PRISMA, "build", "studio")], stdin=subprocess.PIPE, stdout=subprocess.PIPE) as worker:
        live = Session(worker, Path(path).parent)
        live.update(document(path))
        cell = "H" if len(live.model.names()) < 65536 else "I"
        for i in range(16):
            x, y = ((i % 4 - 1.5) / 4) * shift, ((i // 4 - 1.5) / 4) * shift
            raw = live.request(f"coverage {width} {x} {y} {ez} {x} {y} 0 {CAMERA['fov']}")
            hits.append(bytes(map(bool, memoryview(raw).cast(cell))))
        worker.stdin.close()
    with open(path[:-5] + ".pgm", "wb") as f:
        f.write(b"P5\n%d %d\n255\n" % (width, width) + bytes(n * 255 // 16 for n in map(sum, zip(*hits))))
    return path[:-5] + ".pgm"


def frame(name, value, out, width=960, spp=96):
    """Render one frame, cut it out, and crop the square to the card's 8:5."""
    tag = f"{name}-{width}-{value:.3f}"
    base = os.path.join(WORK, tag)
    if os.path.exists(base + ".png"):
        os.remove(base + ".png")                                   # Prisma never overwrites
    path = FILMS[name][0](value).write(base)
    run("nice", "-n", "8", "./prisma", "render", path, "--photo", os.path.join(WORK, "photo.json"), "--width", str(width),
        "--spp", str(spp), "--workers", str(max(1, (os.cpu_count() or 4) - 2)), "--out", base + ".png", cwd=PRISMA)
    h = width * 5 // 8
    run("ffmpeg", "-loglevel", "error", "-y", "-i", base + ".png", "-i", cutout(path, width), "-filter_complex",
        f"[1]format=gray[m];[0]format=rgb24[c];[c][m]alphamerge,crop={width}:{h}:0:{(width - h) // 2}",
        "-frames:v", "1", base + ".cut.png")
    run("cwebp", "-quiet", "-q", "80", "-alpha_q", "90", "-m", "6", base + ".cut.png", "-o", out)


def main(args):
    os.makedirs(WORK, exist_ok=True)
    hdr = os.path.join(WORK, "studio.hdr")
    home3d.write_panorama(hdr, SOFTBOXES)
    with open(os.path.join(WORK, "photo.json"), "w") as f:
        json.dump({"hdri": hdr, "rotation": 0, "gain": 1, "lights": [], "floor_radius": 0, "bounces": 12,
                   "denoise": True, "detail": True, "blue_noise": True, "tonemap": "neutral", "ev": .35}, f)
    if args[:1] == ["--draft"]:
        os.makedirs(args[1], exist_ok=True)
        for name in args[2:] or FILMS:
            for value in (0, FILMS[name][1][-1]):
                frame(name, value, os.path.join(args[1], f"{name}-{'open' if value else 'rest'}.webp"), 640, 48)
        return
    for name in args or FILMS:
        dest = os.path.join(ROOT, "images", "industries", name)
        os.makedirs(dest, exist_ok=True)
        for i, value in enumerate(FILMS[name][1]):
            out = os.path.join(dest, f"{i:02d}.webp")
            if not os.path.exists(out):
                frame(name, value, out)
                print("rendered", os.path.relpath(out, ROOT), flush=True)


if __name__ == "__main__":
    if any(a not in FILMS for a in sys.argv[1:] if sys.argv[1] != "--draft"):
        sys.exit(__doc__)
    main(sys.argv[1:])
