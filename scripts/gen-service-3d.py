#!/usr/bin/env python3
"""Render the object at the top of each service page, which acts out its page's promise, and the
ones on the About and Partnerships pages.

  python3 scripts/gen-service-3d.py                    every missing frame of all of them
  python3 scripts/gen-service-3d.py etl training       some of them
  python3 scripts/gen-service-3d.py --draft DIR [name…]   first, middle and last frame, small and quick

Writes images/services/<name>/NN.webp (`about` and `join` go to images/about/ and images/partnerships/) and skips frames that exist, so delete the ones you want
to redo. small/NN.webp is the same film at 480 px, for the services overview page on small
screens; it is made from the big frames and follows them. Budget 1-4 seconds a frame on an M3 Pro. Frame 00 is "before" and the last frame is "after", which is also the still picture.
Same tools and studio as gen-home-3d.py: see its header. Rendered on --bg, like the homepage.

A scene is a function of t, 0 to 1. Lengths are in mm, Y is up. The camera looks from the
right, front and above, so +x runs right and towards you, and +z runs left and towards you.
"""
import importlib.util, json, math, os, random, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("home3d", os.path.join(HERE, "gen-home-3d.py"))
home3d = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(home3d)
ease, ROOT, PRISMA = home3d.ease, home3d.ROOT, home3d.PRISMA
BASE = {**home3d.MATERIALS,
        "silver": {"color": [.50, .52, .56], "metal": .35, "rough": .42, "coat": .3},     # stays light when it faces the dark
        "panel": {"color": [.115, .125, .15], "metal": .35, "rough": .42, "coat": .35}}
WORK = os.path.join(PRISMA, "out", "thinklens-services")
WIDTH, SPP = 760, 56
FRAMES = {"sap": 67, "training": 67, "about": 67, "join": 67}                               # the others have 45. Fast parts need more, or they ghost
SAMPLES = {"about": 96}                                           # the others need 56. Glass shows more grain
QUALITY = {"quality": 48, "about": 68}                                         # WebP; the others are 74. Busy frames weigh more


def span(t, a, b):
    """0 before a, 1 after b, eased in between."""
    return ease((t - a) / (b - a))


def mix(a, b, k):
    return [p + (q - p) * k for p, q in zip(a, b)] if isinstance(a, (list, tuple)) else a + (b - a) * k


class Scene:
    def __init__(self, yaw=0, y=0, fov=20):
        self.materials, self.parts = {}, {"root": {"pos": [0, y, 0], "rot": [0, yaw, 0]}}
        self.camera = {"eye": [380, 250, 460], "target": [0, 0, 0], "fov": fov}

    def group(self, name, pos=(0, 0, 0), rot=(0, 0, 0), parent="root"):
        name = name.replace("-", "m")                              # Prisma allows letters, digits and _
        self.parts[name] = {"parent": parent, "pos": [round(p, 3) for p in pos], "rot": [round(r, 3) for r in rot]}
        return name

    def add(self, name, shape, material, pos=(0, 0, 0), rot=(0, 0, 0), parent="root", **kw):
        """material is a name, or (from, to, amount) for a colour on its way to another."""
        if isinstance(material, tuple):
            a, b, k = material
            k = round(k, 3)
            material = a if k <= 0 else b if k >= 1 else f"{a}_{b}_{round(k * 1000)}"
            if material not in BASE:
                self.materials[material] = {key: mix(BASE[a].get(key, 0), BASE[b].get(key, 0), k) for key in ("color", "metal", "rough", "coat")}
        if material in BASE:
            self.materials[material] = BASE[material]
        self.parts[self.group(name, pos, rot, parent)].update({"shape": shape, "material": material, **kw})

    def box(self, name, size, material, pos=(0, 0, 0), corner=3, bevel=.9, **kw):
        self.add(name, "box", material, pos, size=[round(s, 3) for s in size], corner=corner, bevel=bevel, sides=8, **kw)

    def ball(self, name, radius, material, pos, **kw):
        self.add(name, "sphere", material, pos, radius=radius, sides=96, **kw)

    def tube(self, name, path, radius, material, **kw):
        self.add(name, "sweep", material, path=[[round(c, 3) for c in p] for p in path], radius=radius, sides=40, smooth=True, **kw)


def partway(path, k):
    """The first k of a path, by length."""
    lengths = [math.dist(a, b) for a, b in zip(path, path[1:])]
    left, out = max(.02, k) * sum(lengths), [path[0]]
    for a, b, n in zip(path, path[1:], lengths):
        if left <= n:
            return out + [mix(a, b, left / n)] if left > 1e-3 else out
        out.append(b)
        left -= n
    return out


def curve(a, b, c, d, n=28):
    """A Bezier curve through two end points and their handles."""
    return [[(1 - u) ** 3 * p + 3 * (1 - u) ** 2 * u * q + 3 * (1 - u) * u * u * r + u ** 3 * s for p, q, r, s in zip(a, b, c, d)]
            for u in (i / n for i in range(n + 1))]


def bi(t):
    """One bench, three tools: three kinds of chart rise from the same base."""
    s = Scene(yaw=20, y=-38, fov=20)
    s.box("bench", [214, 10, 86], "black", corner=20, bevel=1.4)
    s.box("trim", [214.6, 1.6, 86.6], "blue", (0, -2.6, 0), corner=20.3, bevel=.3)
    for i, x in enumerate((-70, 0, 70)):
        s.box(f"pad{i}", [60, 2.4, 66], "cell", (x, 6, 0), corner=12, bevel=.6)
    for i, h in enumerate((28, 50, 38, 78)):
        h = 3 + (h - 3) * span(t, .04 + .06 * i, .34 + .06 * i)
        s.box(f"bar{i}", [10.5, h, 15], "blue" if i == 3 else "silver" if i % 2 else "slate", (-70 + (i - 1.5) * 13.5, 7.2 + h / 2, 0), corner=2.6, bevel=1)
    up = span(t, .28, .5)
    ring = s.group("ring", (0, 7 + 44 * up, 0), (0, 0, 0))
    s.add("foot", "cylinder", "cell", (0, 8.6, 0), radius=11, height=4, bevel=1, sides=80)
    s.add("track", "torus", "slate", rot=(90, 0, 0), parent=ring, radius=31, tube=4.8, sides=180, steps=36)
    sweep = 285 * span(t, .4, .82)
    if up > 0 and sweep > 4:
        s.tube("arc", [[31 * math.sin(math.radians(a)), 31 * math.cos(math.radians(a)), 0] for a in [sweep * i / 60 for i in range(61)]], 6.2, "blue", parent=ring)
    line = [(-24, 18), (-12, 38), (0, 30), (12, 56), (24, 74)]
    grow = [span(t, .5 + .07 * i, .74 + .065 * i) for i in range(5)]
    tops = [[70 + x, 8 + 3 + (h - 3) * g, 0] for (x, h), g in zip(line, grow)]
    for i, p in enumerate(tops):
        s.add(f"stem{i}", "cylinder", "slate", (p[0], (7 + p[1]) / 2, 0), radius=1.3, height=max(.5, p[1] - 7), sides=32)
        s.ball(f"dot{i}", 5.4, "blue" if i == 4 else "steel", p)
    s.tube("line", tops, 2, "blue")
    return s


def governance(t):
    """Scattered sources, one governed record, one report: the lineage fills in from the bottom."""
    s = Scene(y=5, fov=21.6)
    corners = [(-1, -1), (1, -1), (-1, 1), (1, 1)]
    for i, (a, b) in enumerate(corners):
        size, material = [(36, 16, 36), (30, 22, 30), (34, 12, 34), (32, 18, 32)][i], ["steel", "slate", "slate", "cell"][i]
        s.box(f"src{i}", size, material, (a * 50, -80 + size[1] / 2, b * 50), corner=5, bevel=1.2)
        path = curve((a * 50, -80 + size[1], b * 50), (a * 50, -34, b * 50), (a * 10, -56, b * 10), (a * 10, -24, b * 10))
        s.tube(f"pipe{i}", path, 2.3, "slate")
        k = span(t, .02 + .05 * i, .38 + .05 * i)
        if k > 0:
            s.tube(f"flow{i}", partway(path, k), 3, "blue")
    seat = span(t, .3, .62)
    s.box("shell", [58, 58, 58], "glass", (0, 4, 0), corner=11, bevel=2.4)
    s.box("core", [mix(14, 30, seat)] * 3, ("slate", "blue", seat), (0, 4, 0), rot=(0, 45 * (1 - seat), 0), corner=5, bevel=1.3)
    lift = span(t, .56, .88)
    top = mix(40, 76, lift)
    s.add("post", "cylinder", "blue", (0, (33 + top) / 2, 0), radius=3, height=top - 33, sides=48)
    s.box("report", [104, 7, 104], "black", (0, top, 0), corner=15, bevel=1.4)
    for a in range(4):
        for b in range(4):
            on = (a, b) in ((3, 0), (2, 1), (3, 3))
            rise = 2.4 + (6 if on else 0) * span(t, .74 + .02 * (a + b), .94 + .01 * (a + b))
            s.box(f"tile{a}{b}", [20, rise, 20], ("cell", "blue", span(t, .7, .9)) if on else "cell", ((a - 1.5) * 23.5, top + 3.4 + rise / 2, (b - 1.5) * 23.5), corner=3, bevel=.7)
    return s


def quality(t):
    """A heap of mixed blocks, some of them duplicates, sorts itself into clean layers."""
    s, rnd, kinds = Scene(y=-2, fov=20), random.Random(23), ["slate", "silver", "blue", "glass"]
    cells = [(a, b, c) for b in range(4) for a in range(4) for c in range(4)]
    extra = [cells[i] for i in (3, 14, 21, 26, 37, 42, 50, 60)]
    placed = []
    for i, (a, b, c) in enumerate(cells + extra):
        twin, best = i >= len(cells), None
        for _ in range(200):                                       # a loose heap, not a tangle
            d, u, v = 98 * rnd.random() ** .45, rnd.uniform(0, math.tau), rnd.uniform(-1, 1)
            p = [d * math.sqrt(1 - v * v) * math.cos(u), d * v * .82, d * math.sqrt(1 - v * v) * math.sin(u)]
            gap = min((math.dist(p, q) for q in placed), default=99)
            if best is None or gap > best[0]:
                best = (gap, p)
            if gap > 27:
                break
        start = best[1]
        placed.append(start)
        turn, big = [rnd.uniform(-170, 170) for _ in range(3)], rnd.uniform(.62, 1.12)
        wait = .05 * b + rnd.uniform(0, .26)
        k = span(t, wait, wait + .5)
        end = [(a - 1.5) * 28, (b - 1.5) * 28, (c - 1.5) * 28]
        bow = math.sin(k * math.pi) * 14
        size = 24 * mix(big, .9 if twin else 1, k)                 # a duplicate ends inside its twin
        if twin and kinds[b] == "glass" and k >= 1:
            continue
        s.box(f"b{i}", [size] * 3, kinds[b], [p + (q - p) * k + (bow if j == 1 else 0) for j, (p, q) in enumerate(zip(start, end))],
              rot=[r * (1 - k) for r in turn], corner=3.4, bevel=1)
    return s


def etl(t):
    """Records pass through a check. Good ones come out uniform, the bad one is set aside."""
    s, rnd = Scene(yaw=19, y=-6, fov=22.6), random.Random(5)
    s.box("belt", [244, 8, 50], "panel", (0, -4, 0), corner=16, bevel=1.4)
    s.box("belttop", [236, 1.4, 38], "black", (0, .4, 0), corner=12, bevel=.4)
    s.box("trim", [244.6, 1.6, 50.6], "blue", (0, -6, 0), corner=16.3, bevel=.3)
    on = span(t, .06, .2)
    for z in (-31, 31):
        s.box(f"side{z}", [44, 48, 10], "panel", (-8, 20, z), corner=4.5, bevel=1.2)
    s.box("top", [44, 13, 72], "panel", (-8, 50, 0), corner=6, bevel=1.6)
    s.box("band", [44.8, 3.6, 72.8], ("slate", "blue", on), (-8, 45, 0), corner=6.4, bevel=.4)
    s.add("lamp", "cylinder", ("slate", "blue", on), (-8, 59, 0), radius=8, height=5, bevel=1.6, sides=96)
    s.box("tray", [52, 6, 46], "panel", (64, -21, 58), corner=10, bevel=1.4)
    s.box("trayrim", [52.6, 1.6, 46.6], "steel", (64, -22.4, 58), corner=10.3, bevel=.3)
    bad, n = 2, 5
    for i in range(n):
        x0, x1 = -42 - 18.5 * i, 64 if i == bad else 107 - 24 * (i - (i > bad))
        k = span(t, .05 + .075 * i, .58 + .08 * i)
        x, big, yaw = mix(x0, x1, k), rnd.uniform(13, 18), rnd.uniform(-40, 40)
        tall, side = big * rnd.uniform(.7, 1.15), rnd.uniform(-7, 7)
        if i == bad:
            off = span(t, .62, .9)
            s.box(f"r{i}", [16, 18, 16], "silver", (x, mix(10, -9, off) + 22 * math.sin(math.pi * off), mix(side, 58, off)), rot=(0, yaw + 100 * off, 0), corner=2, bevel=.8)
        elif x > -8:                                               # swapped out of sight, inside the gate
            s.box(f"r{i}", [18, 18, 18], "blue", (x, 10, 0), corner=3.4, bevel=1)
        else:
            s.box(f"r{i}", [big, tall, big], ["slate", "silver", "", "slate", "silver"][i], (x, 1 + tall / 2, side), rot=(0, yaw, 0), corner=2, bevel=.8)
    return s


def sap(t):
    """Records move, one at a time, from the old system to the new one."""
    s, n = Scene(yaw=24, y=-32, fov=20.8), 5
    s.add("old", "cylinder", "slate", (-56, -5, 0), radius=52, height=9, bevel=1.6, sides=180)
    s.add("new", "cylinder", "glass", (56, -5, 0), radius=52, height=9, bevel=1.6, sides=180)
    s.add("rim", "torus", "blue", (56, -9, 0), radius=49, tube=1.7, sides=200, steps=20)
    for i in range(n):                                             # i = 0 is the top of the old stack
        k = span(t, .18 * i, .28 + .18 * i)
        a, b = 7.5 + 17.5 * (n - 1 - i), 7.5 + 17.5 * i
        x, y = mix(-56, 56, k), mix(a, b, k) + (58 + 5 * i) * math.sin(math.pi * k)
        g = s.group(f"d{i}", (x, y, 0), (0, 0, -14 * math.sin(math.tau * k)))
        to = "blue" if i % 2 == 0 else "silver"
        s.add(f"disc{i}", "cylinder", ("slate", to, k), radius=43, height=15, bevel=2.6, sides=180, parent=g)
        s.add(f"line{i}", "torus", "black", radius=42.9, tube=.7, sides=180, steps=12, parent=g)
        s.ball(f"led{i}", 2.6, ("black", "steel" if to == "blue" else "blue", k), (24, 3.6, 35.4), parent=g)
    return s


def project(t):
    """The work is tipping for want of one column. It arrives, and everything levels."""
    s, lean = Scene(y=0, fov=23), 9
    s.box("floor", [158, 9, 158], "slate", (0, -72, 0), corner=20, bevel=1.4)
    high, reach = 104, 50
    push = span(t, .46, .86)
    tilt = lean * (1 - push)
    for a, b in ((-1, -1), (-1, 1), (1, -1)):
        s.add(f"col{a}{b}", "cylinder", "steel", (a * reach, -67.5 + high / 2, b * reach), radius=9.5, height=high, bevel=1.4, sides=110)
        s.add(f"foot{a}{b}", "cylinder", "cell", (a * reach, -65.5, b * reach), radius=14, height=4, bevel=1, sides=110)
    drop = math.sin(math.radians(tilt)) * reach * math.sqrt(2)
    rise = mix(3, high - 13, span(t, .06, .46)) if push <= 0 else high - drop - 1.2 * (1 - push)
    s.add("help", "cylinder", "blue", (reach, -67.5 + rise / 2, reach), radius=9.5, height=rise, bevel=1.4, sides=110)
    s.add("helpfoot", "cylinder", "blue", (reach, -65.5, reach), radius=14, height=4, bevel=1, sides=110)
    turn = s.group("turn", (0, -67.5 + high, 0), (0, 45, 0))       # tips over the diagonal between two columns
    tip = s.group("tip", (0, 0, 0), (tilt, 0, 0), parent=turn)
    deck = s.group("deck", (0, 5.2, 0), (0, -45, 0), parent=tip)
    s.box("slab", [158, 10, 158], "glass", (0, 0, 0), corner=20, bevel=1.4, parent=deck)
    for i, (x, z, w, h, material) in enumerate([(34, 30, 40, 40, "cell"), (-22, 38, 34, 24, "slate"), (40, -24, 34, 28, "silver"), (-26, -28, 44, 14, "cell"), (34, 30, 24, 16, "slate")]):
        s.box(f"load{i}", [w, h, w], material, (x, 5 + h / 2 + (40 if i == 4 else 0), z), corner=5, bevel=1.2, parent=deck)
    return s


def support(t):
    """One unit has gone dark. It slides out, gets fixed, and every light is on again."""
    s, n, fault = Scene(yaw=10, y=1, fov=24), 5, 2
    out = 66 * span(t, .06, .34) * (1 - span(t, .66, .94))
    fixed, lit = span(t, .4, .6), span(t, .84, .98)
    s.box("left", [6, 140, 100], "panel", (-79, 0, -2), corner=2.8, bevel=.9)
    s.box("right", [5, 140, 100], "glass", (79, 0, -2), corner=2.4, bevel=.8)          # so you can see inside
    s.box("floor", [168, 8, 108], "panel", (0, -74, 0), corner=12, bevel=1.6)
    s.box("roof", [168, 8, 108], "panel", (0, 74, 0), corner=12, bevel=1.6)
    s.box("rooftrim", [168.6, 1.6, 108.6], "blue", (0, 72, 0), corner=12.3, bevel=.3)
    for i in range(n):
        g = s.group(f"u{i}", (0, (i - 2) * 27.6, out if i == fault else 0))
        s.box(f"tray{i}", [148, 3.4, 92], "slate", (0, -10.6, 0), corner=2, bevel=.8, parent=g)
        s.box(f"face{i}", [149, 24, 6], "panel", (0, 0, 47), corner=2.8, bevel=1.1, parent=g)
        for j in range(3):                                         # the modules inside
            broken = i == fault and j == 2
            off = 1 - fixed if broken else 0
            s.box(f"mod{i}{j}", [40, 16, 60], ("slate", "blue", fixed) if broken else "blue", ((j - 1) * 47, 5 * off, 6), rot=(0, 13 * off, 6 * off), corner=4, bevel=1.1, parent=g)
        for j in range(5):
            s.add(f"led{i}{j}", "cylinder", ("black", "blue", lit) if i == fault else "blue", (-60 + 14 * j, 0, 50.6), (90, 0, 0), radius=4.2, height=3, bevel=1, sides=48, parent=g)
        s.box(f"pull{i}", [40, 5, 5], "silver", (44, 0, 53), corner=2.2, bevel=1, parent=g)
    return s


def training(t):
    """A team climbs: each step rises as the first of them reaches it."""
    s, n = Scene(yaw=62, y=-50, fov=21.4), 5
    width, final = 41, [14, 36, 58, 80, 102]
    x = lambda i: (i - 2.2) * width
    rise = [final[0]] + [mix(10, final[i], span(t, .06 + .155 * (i - 1), .3 + .155 * (i - 1))) for i in range(1, n)]
    for i in range(n):
        s.box(f"step{i}", [width - 2.4, rise[i], 92], ["slate", "cell", "slate", "cell", "slate"][i], (x(i), rise[i] / 2, 0), corner=5, bevel=1.4)
        s.box(f"tread{i}", [width - 9, 1.6, 84], "blue" if i == n - 1 else "black", (x(i), rise[i] + .6, 0), corner=4, bevel=.5)
    for j, (material, goal, z) in enumerate([("blue", 4, 0), ("steel", 3, 27), ("glass", 2, -27)]):
        r, at, y = 11.5, x(0) if j == 0 else x(0), rise[0]
        y = rise[0]
        for i in range(1, goal + 1):
            a = .1 + .155 * (i - 1) + .05 * j
            k = min(1, max(0, (t - a) / .19))
            if k > 0:
                k = k * k * (3 - 2 * k)
                at, y = mix(x(i - 1), x(i), k), mix(rise[i - 1], rise[i], k) + 24 * math.sin(math.pi * k)
        s.ball(f"p{j}", r, material, (at, y + r + 1.4, z))
    return s


def about(t):
    """The About page: the parts of the hero mark come together. The slices close up first, then the
    ring moves over them from behind, then the dots land on it. It ends on the hero's resting pose."""
    s = Scene()
    turn = 34 * (1 - span(t, 0, .92))
    parts, camera = home3d.mark(0)
    s.camera = {**camera, "fov": round(20 - 3.2 * span(t, .3, 1), 3)}   # room for the loose parts, then in
    parts["root"]["rot"] = [0, round(turn, 3), 0]
    parts["core"]["rot"] = [0, round(-14 - .35 * turn, 3), 0]
    for i in range(6):
        apart = 1 - span(t, .04 + .035 * abs(i - 2.5), .5 + .035 * abs(i - 2.5))
        parts[f"q{i}"]["pos"] = [0, round((i - 2.5) * 12.5 * apart, 3), 0]
    back = 1 - span(t, .36, .82)
    parts["g"].update(pos=[round(14 * back, 3), 0, round(-84 * back, 3)], rot=[round(90 - 26 * back, 3), 0, 0])
    for name, (dx, dy), start in (("d1", (-32, 18), .5), ("d2", (4, -14), .56)):
        k = 1 - span(t, start, start + .4)
        px, py, _ = parts[name]["pos"]
        parts[name]["pos"] = [round(px + dx * k, 3), round(py + dy * k, 3), round(50 * k, 3)]
    s.parts, s.materials = parts, {m: BASE[m] for m in {q["material"] for q in parts.values() if "material" in q}}
    return s


def lit(part):
    """The same mark with one part lit and the rest dark: a still for each of the three strengths."""
    s = Scene()
    s.parts, s.camera = home3d.mark(0)
    on = {"ring": ["ring", "rim"], "dots": ["d1", "d2"], "lens": [f"q{i}" for i in range(6)]}[part]
    for name, q in s.parts.items():
        if "material" in q and name not in on:
            q["material"] = "slate" if name == "rim" else "black"
        elif name == "ring":
            q["material"] = "blue"
    s.materials = {m: BASE[m] for m in {q["material"] for q in s.parts.values() if "material" in q}}
    return s


def join(t):
    """The Partnerships page: two halves of a joint slide together. Only then is the track on top
    complete, and the ball rolls across it from one to the other."""
    s = Scene(yaw=20)
    s.camera = {"eye": [330, 430, 430], "target": [0, 2, 0], "fov": round(24.4 - 6.6 * span(t, .1, .62), 3)}   # high enough to see the fingers mesh
    apart, twist = 46 * (1 - span(t, .02, .54)), 9 * (1 - span(t, 0, .26))
    height, lane, depth = 46, 13, 91                               # seven lanes: four fingers one way, three the other
    for side, name, material, lanes in ((-1, "left", "slate", (0, 2, 4, 6)), (1, "right", "blue", (1, 3, 5))):
        half = s.group(name, (side * apart, 0, 0), (0, side * twist, 0))
        s.box(f"{name}_body", [50, height, depth], material, (side * 48, 0, 0), corner=5, bevel=1.6, parent=half)
        for i in lanes:
            s.box(f"{name}_f{i}", [48, height, lane - .5], material, (0, 0, (i - 3) * lane), corner=1.6, bevel=.9, parent=half)
        long, middle = (89, -21.5) if side < 0 else (41, 45.5)       # the left half's fingers carry its rails across the joint
        for k, z in enumerate((-9, 9)):
            s.box(f"{name}_rail{k}", [long, 3.4, 3], "steel", (middle, height / 2 + 1.7, z), corner=1.2, bevel=.6, parent=half)
    roll = span(t, .56, .97)
    x = -58 + 116 * roll
    s.ball("ball", 11.5, "silver", (x - apart * (1 if roll == 0 else 0), height / 2 + 11.2, 0))
    return s


def link(kind):
    """Who is connected to whom in each kind of engagement: silver is you, blue is us, dark is your
    client. Seen from straight ahead, so the page can put a label under each block."""
    s = Scene(y=0)
    s.camera = {"eye": [0, 190, 640], "target": [0, 6, 0], "fov": 20}
    blocks = {"direct": [(-78, "silver"), (78, "blue")], "partner": [(-78, "slate"), (0, "silver"), (78, "blue")],
              "offshore": [(-78, "silver"), (78, "blue")]}[kind]
    for i, (x, material) in enumerate(blocks):
        s.box(f"block{i}", [38, 38, 38], material, (x * (.94 if kind == "offshore" else 1), 0, 0), corner=6, bevel=1.8)
        if kind == "offshore":
            s.box(f"land{i}", [56, 5, 56], "cell", (x * .94, -22, 0), corner=12, bevel=1.2)
    if kind == "offshore":
        s.tube("arc", curve((-73.3, 19, 0), (-56, 72, 0), (56, 72, 0), (73.3, 19, 0), 60), 2.6, "blue")
    else:
        for i, (a, b) in enumerate(zip(blocks, blocks[1:])):
            s.tube(f"tie{i}", [[a[0] + 19, 0, 0], [b[0] - 19, 0, 0]], 3.4, "blue" if b[1] == "blue" else "steel")
    return s


STILLS = {"lit": lit, "link": link}                                # pictures of one state, named instead of timed
# Objects that aren't a service: their folder under images/, and the stills that go beside it
PAGES = {"about": ("about", "mark", "lit", ("ring", "dots", "lens")),
         "join": ("partnerships", "join", "link", ("direct", "partner", "offshore"))}
SCENES = {"about": about, "join": join, "bi": bi, "governance": governance, "quality": quality, "etl": etl, "sap": sap,
          "project": project, "support": support, "training": training}


def frame(name, t, out, width=WIDTH, spp=SPP):
    s = (STILLS.get(name) or SCENES[name])(t)
    base = os.path.join(WORK, f"{name}-{width}-{t if name in STILLS else format(t, '.3f')}")
    with open(base + ".json", "w") as f:
        json.dump({"version": 1, "camera": s.camera, "materials": s.materials, "parts": s.parts}, f)
    if os.path.exists(base + ".png"):
        os.remove(base + ".png")                                   # Prisma never overwrites
    rel = os.path.relpath(base, PRISMA)
    r = subprocess.run(["nice", "-n", "8", "./prisma", "render", rel + ".json", "--photo", os.path.relpath(os.path.join(WORK, "photo.json"), PRISMA),
                        "--width", str(width), "--spp", str(spp), "--workers", str(max(1, (os.cpu_count() or 4) - 2)), "--out", rel + ".png"],
                       cwd=PRISMA, capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{name} {t}: " + (r.stdout + r.stderr).strip()[-700:])
    subprocess.run(["cwebp", "-quiet", "-q", str(QUALITY.get(name, 74)), "-m", "6", base + ".png", "-o", out], check=True)


def shrink(folder):
    """Copy a film into small/ at 480 px, wherever the copy is missing or older than its frame."""
    os.makedirs(os.path.join(folder, "small"), exist_ok=True)
    pairs = [(os.path.join(folder, f), os.path.join(folder, "small", f)) for f in sorted(os.listdir(folder)) if f.endswith(".webp")]
    stale = [(a, b) for a, b in pairs if not os.path.exists(b) or os.path.getmtime(b) < os.path.getmtime(a)]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda p: subprocess.run(["cwebp", "-quiet", "-q", "66", "-m", "6", "-resize", "480", "480", p[0], "-o", p[1]], check=True), stale))
    if stale:
        print("shrunk", len(stale), "frames into", os.path.relpath(os.path.join(folder, "small"), ROOT), flush=True)


def main(args):
    os.makedirs(WORK, exist_ok=True)
    hdr = os.path.join(WORK, "studio.hdr")
    home3d.write_panorama(hdr)
    with open(os.path.join(WORK, "photo.json"), "w") as f:
        json.dump({"hdri": os.path.relpath(hdr, PRISMA), "rotation": 0, "gain": 1, "lights": [], "floor_radius": 0, "bounces": 16,
                   "denoise": True, "detail": True, "blue_noise": True, "tonemap": "neutral", "ev": .35}, f)
    if args[:1] == ["--draft"]:
        os.makedirs(args[1], exist_ok=True)
        for name in args[2:] or SCENES:
            for t in (0, .5, 1):
                frame(name, t, os.path.join(args[1], f"{name}-{int(t * 100):03d}.webp"), 420, 32)
        return
    for name in args or SCENES:
        folder, film, still, parts = PAGES.get(name, ("services", name, None, ()))
        dest = os.path.join(ROOT, "images", folder, film)
        os.makedirs(dest, exist_ok=True)
        last = FRAMES.get(name, 45) - 1
        for i in [last, *range(last)]:                             # the still picture first
            out = os.path.join(dest, f"{i:02d}.webp")
            if not os.path.exists(out):
                frame(name, i / last, out, spp=SAMPLES.get(name, SPP))
                print("rendered", os.path.relpath(out, ROOT), flush=True)
        if not still:
            shrink(dest)
        for part in parts:
            out = os.path.join(ROOT, "images", folder, part + ".webp")
            if not os.path.exists(out):
                frame(still, part, out, 480 if still == "lit" else 760, 160)
                print("rendered", os.path.relpath(out, ROOT), flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
