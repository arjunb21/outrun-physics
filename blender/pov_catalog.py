"""
The POV catalog renderer: builds ANY scene shot of a PovSpec (src/shorts/spec.ts)
from the catalogs (sets, outfits, poses, faces, spots, props, cameras, time of
day) in the low-poly style of blender/pov_shots.py, all from primitives in code
(no downloaded models or textures), and renders vertical 1080x1920 PNG frames
with EEVEE.

    blender -b --python blender/pov_catalog.py -- job.json

job.json: {"outDir": "...", "fps": 30, "preview": false,
           "previewAt": [0.5] (optional, fractions of the shot for preview frames),
           "shots": [{"id": "l01-<hash>", "frames": 96, "shot": {povSceneShot}, "previewAt": 0.7 (optional)}, ...]}
Writes <outDir>/<id>/0001.png ... (skips a shot whose last frame exists).
preview: one low-sample, half-size frame per shot instead, <outDir>/<id>/preview.png
(and preview-<k>.png for further previewAt fractions).

Conventions: the back wall's face is at y = 2.5, the camera looks from -y
towards +y; characters face -y (towards the camera) at rot 0; rot +90 faces +x.
Every object keeps its pivot at its own origin (box/cyl build their mesh around
the origin and are then moved), so rotating or scaling a part never swings it.
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index("--") + 1:]
JOB = json.load(open(argv[0]))
OUT = JOB["outDir"]
FPS = int(JOB.get("fps", 30))
PREVIEW = bool(JOB.get("preview"))
PREVIEW_AT = JOB.get("previewAt") or [0.5]
R = math.radians
WALL_Y = 2.5

# ================================================================ helpers
_mats = {}
_fonts = {}
FONT_FILES = {
    "sans": ["/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
    "black": ["/System/Library/Fonts/Supplemental/Arial Black.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
    "chalk": ["/System/Library/Fonts/Supplemental/Chalkduster.ttf", "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"],
    "hand": ["/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf"],
    "mono": ["/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
}


def rgb(h):
    h = h.lstrip("#")
    return tuple((int(h[i:i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))  # sRGB -> linear


def mat(color, rough=0.8, emit=0.0, metal=0.0, alpha=1.0):
    k = (color, rough, emit, metal, alpha)
    if k in _mats:
        return _mats[k]
    m = bpy.data.materials.new(f"m{len(_mats)}")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    c = rgb(color)
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = "BLENDED"
        except Exception:
            pass
    _mats[k] = m
    return m


def _obj(me, name, loc, parent, rot):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = loc
    o.rotation_euler = rot
    return o


def box(sx, sy, sz, loc, color, parent=None, bevel=0.012, rot=(0, 0, 0), shadow=True, **kw):
    """A box of size (sx, sy, sz) with its pivot at its centre, placed at loc (in the parent's space)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    me = bpy.data.meshes.new("box")
    bm.to_mesh(me)
    bm.free()
    o = _obj(me, "box", loc, parent, rot)
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width = min(bevel, min(sx, sy, sz) * 0.45)
        m.segments = 1
    o.data.materials.append(mat(color, **kw))
    if not shadow:
        o.visible_shadow = False
    return o


def cyl(r, depth, loc, color, verts=12, rot=(0, 0, 0), parent=None, r2=None, **kw):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    me = bpy.data.meshes.new("cyl")
    bm.to_mesh(me)
    bm.free()
    o = _obj(me, "cyl", loc, parent, rot)
    o.data.materials.append(mat(color, **kw))
    return o


def ball(r, loc, color, parent=None, seg=10, **kw):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(4, seg // 2 + 1), radius=r)
    me = bpy.data.meshes.new("ball")
    bm.to_mesh(me)
    bm.free()
    o = _obj(me, "ball", loc, parent, (0, 0, 0))
    o.data.materials.append(mat(color, **kw))
    return o


def multi_box(items, color, shadow=True, **kw):
    """Many boxes in one object (fast): items = [(sx, sy, sz, (x, y, z)), ...]."""
    if not items:
        return None
    bm = bmesh.new()
    for sx, sy, sz, (x, y, z) in items:
        g = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=g["verts"])
        bmesh.ops.translate(bm, vec=(x, y, z), verts=g["verts"])
    me = bpy.data.meshes.new("mb")
    bm.to_mesh(me)
    bm.free()
    o = _obj(me, "mb", (0, 0, 0), None, (0, 0, 0))
    o.data.materials.append(mat(color, **kw))
    if not shadow:
        o.visible_shadow = False
    return o


def empty(loc=(0, 0, 0), parent=None, name="e", rot=(0, 0, 0)):
    return _obj(None, name, loc, parent, rot)


def key(obj, frame, **props):
    for k, v in props.items():
        setattr(obj, k, v)
        obj.keyframe_insert(k, frame=frame)


def font(kind):
    if kind in _fonts:
        return _fonts[kind]
    f = None
    for p in FONT_FILES.get(kind, []):
        if os.path.exists(p):
            try:
                f = bpy.data.fonts.load(p, check_existing=True)
                break
            except Exception:
                f = None
    _fonts[kind] = f
    return f


SANITIZE = {"→": "->", "←": "<-", "−": "-", "–": "-", "—": "-", "×": "x", "≈": "~", "≠": "=/=",
            "≤": "<=", "≥": ">=", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...", "√": "sqrt",
            "π": "pi", "∞": "inf", "↑": "^", "↓": "v"}


def clean(s):
    s = "".join(SANITIZE.get(ch, ch) for ch in (s or ""))
    return "".join(ch for ch in s if ord(ch) < 0x2000 or ch == "€")


def wrap(s, maxc=13):
    """Up to 3 balanced lines."""
    s = clean(s).strip()
    if len(s) <= maxc or " " not in s:
        return s
    words = s.split()
    best = None
    for n in (2, 3):
        target = len(s) / n
        lines, cur = [], ""
        for w in words:
            if cur and len(cur) + 1 + len(w) > target + 3 and len(lines) < n - 1:
                lines.append(cur)
                cur = w
            else:
                cur = (cur + " " + w).strip()
        lines.append(cur)
        if max(len(x) for x in lines) <= maxc + 2 or n == 3:
            best = lines
            break
    return "\n".join(best)


def text(body, loc, size, color, rot=(R(90), 0, 0), kind="sans", emit=0.0, fit=None, parent=None, extrude=0.002, align="CENTER"):
    """Text standing up facing -y by default. fit=(w, h): shrinks to fit that box."""
    cu = bpy.data.curves.new("t", "FONT")
    cu.body = clean(body)
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.space_line = 0.95
    f = font(kind)
    if f:
        cu.font = f
    o = _obj(cu, "t", loc, parent, rot)
    o.data.materials.append(mat(color, rough=0.9, emit=emit))
    if fit:
        bpy.context.view_layer.update()
        dx, dy = max(o.dimensions.x, 1e-4), max(o.dimensions.y, 1e-4)
        s = min(1.0, fit[0] / dx, fit[1] / dy)
        cu.size = size * s
    return o


def light(kind, loc, energy, color=(1, 1, 1), size=None, rot=(0, 0, 0)):
    d = bpy.data.lights.new("L", kind)
    d.energy = energy
    d.color = color
    if size is not None and kind == "AREA":
        d.size = size
    if kind == "POINT":
        d.shadow_soft_size = 0.3
    o = bpy.data.objects.new("L", d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    return o


# ================================================================ time of day
TIMES = {
    "day": dict(world="#f3e6d8", ws=0.45, sky="#a9d6f2", sun=3.2, sunc=(1.0, 0.95, 0.86), sunrot=(52, -8, -38), area=220,
                areac=(1, 0.95, 0.9), lamp=0.25, glass="#bfe1f2", gemit=1.2, city="#7d8fb8", lit=0.0, dark=False),
    "morning": dict(world="#f6dcc0", ws=0.42, sky="#ffd1a1", sun=3.8, sunc=(1.0, 0.78, 0.52), sunrot=(70, -6, -60), area=190,
                    areac=(1, 0.88, 0.75), lamp=0.25, glass="#ffd9a8", gemit=1.4, city="#c08a7a", lit=0.0, dark=False),
    "evening": dict(world="#caa6a0", ws=0.35, sky="#f08a5d", sun=1.7, sunc=(1.0, 0.56, 0.36), sunrot=(78, -6, 40), area=150,
                    areac=(1, 0.78, 0.6), lamp=0.85, glass="#f4a26b", gemit=1.3, city="#6a4f73", lit=0.25, dark=False),
    "night": dict(world="#1b1f3a", ws=0.5, sky="#141836", sun=0.6, sunc=(0.55, 0.6, 1.0), sunrot=(52, -8, -38), area=75,
                  areac=(0.85, 0.85, 1.0), lamp=1.0, glass="#0f1230", gemit=0.25, city="#1f2347", lit=0.55, dark=True),
}


class Ctx:
    pass


CTX = Ctx()


def lights(outdoor=False):
    T = CTX.T
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*rgb(T["sky"] if outdoor else T["world"]), 1)
    bg.inputs["Strength"].default_value = (0.75 if not T["dark"] else 0.6) if outdoor else T["ws"]
    light("SUN", (0, 0, 8), T["sun"] * (1.1 if outdoor else 1.0), T["sunc"], rot=tuple(R(a) for a in T["sunrot"])).data.angle = R(3)
    light("AREA", (-2.5, -5, 3.2), T["area"], T["areac"], size=4, rot=(R(62), 0, R(-28)))
    if T["dark"] or CTX.time == "evening":
        # a soft warm fill from the camera side so faces stay readable at night
        light("AREA", (1.8, -3.5, 2.2), 70 if T["dark"] else 50, (1.0, 0.82, 0.62), size=3, rot=(R(70), 0, R(25)))


def lamp(loc, energy, color=(1, 0.82, 0.58)):
    return light("POINT", loc, energy * (0.3 + 0.7 * CTX.T["lamp"]), color)


# ================================================================ rooms and pieces
WOOD = "#d9a066"


def room(wall="#ece2d0", floor=WOOD, base="#ffffff"):
    box(16, 16, 0.1, (0, 0, -0.05), floor, bevel=0)
    box(16, 0.2, 6, (0, WALL_Y + 0.1, 3), wall, bevel=0)
    box(0.2, 16, 6, (-3.7, 0, 3), wall, bevel=0, shadow=False)
    box(0.2, 16, 6, (3.7, 0, 3), wall, bevel=0, shadow=False)
    box(16, 0.2, 6, (0, -6.2, 3), wall, bevel=0, shadow=False)
    box(16, 0.06, 0.12, (0, WALL_Y - 0.02, 0.06), base, bevel=0)


def window(x, z, w, h, seed=7):
    """A window on the back wall with the city outside (flat silhouettes on the glass), lit at night."""
    T = CTX.T
    fr = [(w + 0.2, 0.1, 0.1, (x, WALL_Y - 0.03, z + h / 2 + 0.05)), (w + 0.2, 0.1, 0.1, (x, WALL_Y - 0.03, z - h / 2 - 0.05)),
          (0.1, 0.1, h, (x - w / 2 - 0.05, WALL_Y - 0.03, z)), (0.1, 0.1, h, (x + w / 2 + 0.05, WALL_Y - 0.03, z))]
    multi_box(fr, "#f7f3ea")
    box(w, 0.02, h, (x, WALL_Y - 0.01, z), T["glass"], emit=T["gemit"], bevel=0)
    random.seed(seed)
    n = max(3, int(w / 0.27))
    bld, lit = [], []
    for i in range(n):
        hgt = h * (0.3 + random.random() * 0.6)
        bx = x - w / 2 + 0.14 + i * (w - 0.28) / max(1, n - 1)
        bld.append((0.24, 0.02, hgt, (bx, WALL_Y - 0.03, z - h / 2 + hgt / 2)))
        for r in range(int(hgt / 0.18)):
            if T["lit"] and random.random() < T["lit"]:
                lit.append((0.05, 0.01, 0.06, (bx - 0.05 + (r % 3) * 0.05, WALL_Y - 0.045, z - h / 2 + 0.08 + r * 0.17)))
    multi_box(bld, T["city"], shadow=False)
    multi_box(lit, "#ffd98a", emit=3, shadow=False)
    multi_box([(0.06, 0.04, h, (x, WALL_Y - 0.07, z)), (w, 0.04, 0.06, (x, WALL_Y - 0.07, z))], "#f7f3ea", shadow=False)


def door(x, color="#8a5a35"):
    box(1.05, 0.08, 2.15, (x, WALL_Y - 0.01, 1.075), "#f2eee6", bevel=0.01)
    box(0.9, 0.06, 2.05, (x, WALL_Y - 0.05, 1.025), color, bevel=0.01)
    box(0.6, 0.02, 0.7, (x, WALL_Y - 0.085, 1.45), color, bevel=0.01, rough=0.6)
    box(0.6, 0.02, 0.6, (x, WALL_Y - 0.085, 0.55), color, bevel=0.01, rough=0.6)
    ball(0.035, (x + 0.34, WALL_Y - 0.11, 1.0), "#d8b55a", metal=0.9, rough=0.3)


def plant(x, y, s=1.0):
    cyl(0.17 * s, 0.32 * s, (x, y, 0.16 * s), "#c8643c", verts=10, r2=0.13 * s)
    random.seed(int(x * 100 + y * 10))
    for i in range(6):
        a = i * 1.05
        ball(0.16 * s, (x + 0.1 * s * math.cos(a), y + 0.1 * s * math.sin(a), (0.5 + 0.12 * (i % 3)) * s), "#3f8f4f" if i % 2 else "#4fa65c", seg=6)
    ball(0.17 * s, (x, y, 0.75 * s), "#46995a", seg=6)


def floor_lamp(x, y):
    cyl(0.16, 0.03, (x, y, 0.015), "#2b2b2b", verts=12)
    cyl(0.018, 1.5, (x, y, 0.75), "#2b2b2b", verts=8)
    cyl(0.2, 0.3, (x, y, 1.55), "#f3e3c3", verts=12, r2=0.13, emit=0.6 * CTX.T["lamp"] + 0.1)
    lamp((x, y, 1.45), 70)


def frame_art(x, z, w, h, colors=("#e07a3f", "#2f5aa8", "#f2c14e")):
    box(w + 0.08, 0.04, h + 0.08, (x, WALL_Y - 0.02, z), "#3a2e24", bevel=0.005)
    box(w, 0.02, h, (x, WALL_Y - 0.04, z), "#f4efe6", bevel=0)
    for i, c in enumerate(colors):
        box(w * 0.28, 0.01, h * (0.3 + 0.2 * i), (x - w * 0.3 + i * w * 0.3, WALL_Y - 0.055, z - h * 0.4 + h * (0.15 + 0.1 * i)), c, bevel=0)


def chair(x, y, rot, seat=0.47, kind="plain", color="#5c3b22"):
    """A chair whose sitter faces rot (back of the chair behind them)."""
    e = empty((x, y, 0), rot=(0, 0, R(rot)))
    if kind == "office":
        box(0.5, 0.5, 0.08, (0, 0, seat - 0.04), "#2b2e36", parent=e, bevel=0.02)
        box(0.48, 0.07, 0.6, (0, 0.24, seat + 0.32), "#2b2e36", parent=e, bevel=0.03)
        cyl(0.03, seat - 0.1, (0, 0, (seat - 0.1) / 2 + 0.05), "#888c94", parent=e, verts=8, metal=0.7)
        for k in range(5):
            a = k * 2 * math.pi / 5
            box(0.3, 0.04, 0.03, (0.15 * math.cos(a), 0.15 * math.sin(a), 0.06), "#2b2e36", parent=e, rot=(0, 0, a), bevel=0)
    elif kind == "stool":
        cyl(0.2, 0.06, (0, 0, seat - 0.03), color, parent=e, verts=14)
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            box(0.035, 0.035, seat - 0.06, (0.13 * math.cos(a), 0.13 * math.sin(a), (seat - 0.06) / 2), "#2b2b2b", parent=e, bevel=0)
        box(0.3, 0.03, 0.03, (0, -0.12, 0.3), "#2b2b2b", parent=e, bevel=0)
    else:
        box(0.48, 0.46, 0.06, (0, 0, seat - 0.03), color, parent=e, bevel=0.01)
        box(0.46, 0.05, 0.5, (0, 0.215, seat + 0.25), color, parent=e, bevel=0.01)
        for sx in (-0.2, 0.2):
            for sy in (-0.19, 0.19):
                box(0.045, 0.045, seat - 0.06, (sx, sy, (seat - 0.06) / 2), color, parent=e, bevel=0.004)
    return e


def table(x, y, w, d, h, top="#c9935c", legs="#8a5a35", round_=False):
    if round_:
        cyl(w / 2, 0.05, (x, y, h - 0.025), top, verts=20)
        cyl(0.04, h - 0.05, (x, y, (h - 0.05) / 2), legs, verts=8)
        cyl(0.22, 0.03, (x, y, 0.015), legs, verts=12)
    else:
        box(w, d, 0.05, (x, y, h - 0.025), top, bevel=0.015)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box(0.06, 0.06, h - 0.05, (x + sx * (w / 2 - 0.08), y + sy * (d / 2 - 0.08), (h - 0.05) / 2), legs, bevel=0.005)


def slots(x, y, z, w, d, nx=3, ny=2):
    out = []
    for iy in range(ny):
        for ix in range(nx):
            out.append((x - w / 2 + w * (ix + 0.5) / nx, y - d / 2 + d * (iy + 0.5) / ny, z))
    return out


def screen_chart(cx, y, cz, w, h, down=False, seed=3, emit=1.6, items=14):
    """A line chart drawn with boxes on a screen that faces -y."""
    random.seed(seed)
    v = 0.0
    pts = []
    for i in range(items):
        step = (random.random() - (0.25 if not down else 0.75)) * h * 0.22
        v += step
        pts.append(v)
    lo, hi = min(pts), max(pts)
    span = max(1e-3, hi - lo)
    col = "#ff5a5f" if down else "#3ddc84"
    segs = []
    for i in range(items - 1):
        x0 = cx - w / 2 + w * i / (items - 1)
        x1 = cx - w / 2 + w * (i + 1) / (items - 1)
        z0 = cz - h / 2 + h * (pts[i] - lo) / span
        z1 = cz - h / 2 + h * (pts[i + 1] - lo) / span
        L = math.hypot(x1 - x0, z1 - z0)
        a = math.atan2(z1 - z0, x1 - x0)
        o = box(L + 0.01, 0.01, max(0.012, h * 0.05), ((x0 + x1) / 2, y, (z0 + z1) / 2), col, emit=emit * 1.5, bevel=0)
        o.rotation_euler = (0, -a, 0)
        segs.append(o)
    return segs


# ================================================================ spots
def sp(stand=None, sit=None, built=False, prefer="stand", type_=None, desk_z=None, chair_="plain", bench=False, keyboard=False):
    """A place for a character. stand=(x,y,rot); sit=(x,y,rot,seat_z) with built=True when the seat exists in the set."""
    return dict(stand=stand, sit=sit, built=built, prefer=prefer, type=type_, desk_z=desk_z, chair=chair_, bench=bench, keyboard=keyboard)


def base_set(**kw):
    S = dict(spots={}, surfaces=[], board=None, wall=(0.0, 2.0, 1.8), clock=(-1.6, WALL_Y - 0.03, 2.75), center=(0, 1.0, 1.1),
             cam_dir=(0.12, -1.0, 0.16), wide=((0.6, -3.8, 1.75), (0, 1.0, 1.0), 26), outdoor=False, bed=None)
    S.update(kw)
    return S


# ================================================================ the 13 sets
def set_living_room():
    room()
    lights()
    window(0.9, 2.05, 2.4, 1.7)
    # couch (seat top 0.45), rug, coffee table
    box(2.4, 0.95, 0.36, (0, 1.42, 0.27), "#e07a3f", bevel=0.05)
    box(2.4, 0.25, 0.7, (0, 1.82, 0.72), "#d9702f", bevel=0.05)
    for sx in (-1, 1):
        box(0.24, 0.95, 0.62, (sx * 1.2, 1.42, 0.4), "#d9702f", bevel=0.05)
    box(0.5, 0.18, 0.4, (0.75, 1.62, 0.68), "#f2efe9", bevel=0.05, rot=(R(-12), 0, R(-8)))
    box(0.46, 0.16, 0.38, (-0.8, 1.62, 0.66), "#5fb3c4", bevel=0.05, rot=(R(-12), 0, R(10)))
    box(3.4, 2.4, 0.02, (0, 0.35, 0.01), "#2f5aa8", bevel=0)
    box(1.4, 0.7, 0.06, (0, -0.05, 0.42), "#c9935c", bevel=0.02)
    for sx in (-0.6, 0.6):
        for sy in (-0.3, 0.2):
            box(0.06, 0.06, 0.4, (sx, sy, 0.2), "#8a5a35", bevel=0.005)
    door(-2.5)
    floor_lamp(-1.75, 1.9)
    plant(2.6, 1.9)
    frame_art(-1.0, 2.25, 0.8, 0.6)
    return base_set(
        spots=dict(
            couch=sp(stand=(-0.45, 0.6, 0), sit=(-0.45, 1.3, 0, 0.45), built=True, prefer="sit", bench=True),
            center=sp(stand=(0.0, 0.62, 0), sit=(0.45, 1.3, 0, 0.45), built=True, bench=True),
            left=sp(stand=(-1.5, 0.55, 15)),
            right=sp(stand=(1.55, 0.5, -15)),
            back=sp(stand=(1.95, 2.0, -10)),
            desk=sp(stand=(0.45, 0.6, 0), sit=(0.45, 1.3, 0, 0.45), built=True, prefer="sit", bench=True),
            door=sp(stand=(-2.5, 1.95, 10)),
        ),
        surfaces=slots(0, -0.05, 0.45, 1.2, 0.5, 3, 2),
        wall=(-1.0, 2.25, 1.1),
        clock=(-1.75, WALL_Y - 0.03, 2.95),
        center=(0, 1.2, 1.0),
        wide=((0.7, -4.2, 1.8), (0, 1.0, 1.0), 26),
    )


def set_kitchen():
    room(wall="#f2ece0", floor="#e8d7bf")
    lights()
    box(3.6, 0.65, 0.92, (0, 2.15, 0.46), "#5aa9a0", bevel=0.02)
    box(3.7, 0.7, 0.06, (0, 2.12, 0.95), WOOD, bevel=0.01)
    box(3.6, 0.4, 0.75, (0, 2.3, 2.15), "#5aa9a0", bevel=0.02)
    for i in range(6):
        box(0.02, 0.01, 0.2, (-1.5 + i * 0.6, 2.095, 2.0), "#d8d2c4", bevel=0)
    box(0.9, 0.75, 2.0, (-2.4, 2.05, 1.0), "#f4f4f2", bevel=0.03, rough=0.3)
    box(0.04, 0.04, 0.5, (-2.05, 1.66, 1.35), "#b9bec7", bevel=0, metal=0.7)
    T = CTX.T
    box(1.2, 0.05, 0.75, (1.0, 2.47, 1.45), T["glass"], emit=T["gemit"] + 0.2, bevel=0.01)
    box(1.3, 0.08, 0.06, (1.0, 2.44, 1.45), "#f7f3ea", bevel=0)
    box(0.28, 0.25, 0.36, (-0.9, 2.15, 1.16), "#1d1f24", bevel=0.02, rough=0.4)
    if CTX.cam != "top-down":
        cyl(0.13, 0.25, (0.3, 0.6, 2.6), "#f7c948", verts=12)
        cyl(0.01, 0.6, (0.3, 0.6, 3.0), "#222222", verts=6)
    lamp((0.3, 0.6, 2.42), 60)
    # island with two bar stools behind it
    box(2.2, 0.8, 0.9, (0, 0.6, 0.45), "#3f7f8c", bevel=0.02)
    box(2.3, 0.9, 0.06, (0, 0.6, 0.93), WOOD, bevel=0.01)
    for x in (-0.45, 0.45):
        chair(x, 1.3, 0, seat=0.7, kind="stool", color="#c9935c")
    plant(2.5, 2.0, 0.8)
    return base_set(
        spots=dict(
            center=sp(stand=(0.3, 1.45, 0)),
            left=sp(stand=(-0.9, 1.45, 10)),
            right=sp(stand=(1.45, 1.4, -10)),
            back=sp(stand=(1.3, 1.85, -5)),
            desk=sp(stand=(-0.45, 1.5, 0), sit=(-0.45, 1.3, 0, 0.7), built=True, prefer="sit", desk_z=0.96, chair_="stool"),
            couch=sp(stand=(0.45, 1.5, 0), sit=(0.45, 1.3, 0, 0.7), built=True, prefer="sit", desk_z=0.96, chair_="stool"),
            door=sp(stand=(-1.55, 1.2, 15)),
        ),
        surfaces=slots(0, 0.55, 0.96, 1.8, 0.55, 4, 2),
        wall=(2.6, 1.9, 1.0),
        clock=(2.6, WALL_Y - 0.03, 2.3),
        center=(0, 1.2, 1.2),
        cam_dir=(0.05, -1.0, 0.2),
        wide=((0.4, -3.6, 1.9), (0, 1.2, 1.0), 26),
    )


def monitors(y=1.9, seed=11):
    box(2.6, 0.8, 0.05, (0, y - 0.2, 0.76), WOOD, bevel=0.01)
    for sx in (-1.1, 1.1):
        box(0.06, 0.7, 0.74, (sx, y - 0.2, 0.37), "#8a5a35", bevel=0.005)
    random.seed(seed)
    pos = [(-0.75, 1.15), (-0.25, 1.15), (0.25, 1.15), (0.75, 1.15)]
    bars = {"#3ddc84": [], "#ff5a5f": []}
    for k, (x, z) in enumerate(pos):
        box(0.5, 0.04, 0.32, (x, y, z), "#15171c", bevel=0.01)
        box(0.46, 0.01, 0.28, (x, y - 0.022, z), "#1b2a44", emit=1.5, bevel=0)
        box(0.04, 0.04, 0.22, (x, y + 0.02, 0.9), "#15171c", bevel=0.005)
        if k == 3:  # just a clock
            cyl(0.1, 0.01, (x, y - 0.03, z), "#f2f2f2", verts=24, rot=(R(90), 0, 0), emit=0.8)
            box(0.008, 0.005, 0.07, (x, y - 0.04, z + 0.03), "#111111", bevel=0)
            box(0.05, 0.005, 0.008, (x + 0.025, y - 0.04, z), "#111111", bevel=0)
            continue
        v = 0.0
        for i in range(14):
            v += (random.random() - 0.48) * 0.04
            up = random.random() > 0.45
            bars["#3ddc84" if up else "#ff5a5f"].append((0.018, 0.005, 0.02 + random.random() * 0.05, (x - 0.19 + i * 0.028, y - 0.03, z + v)))
    for c, items in bars.items():
        multi_box(items, c, emit=2.5, shadow=False)
    box(0.5, 0.16, 0.02, (0, y - 0.45, 0.795), "#22252c", bevel=0.005)  # keyboard
    box(0.07, 0.11, 0.025, (0.4, y - 0.45, 0.795), "#22252c", bevel=0.01)  # mouse


def set_desk():
    room(wall="#d9d4ea" if not CTX.T["dark"] else "#b7b3cc", floor="#9b7a5a")
    lights()
    monitors()
    lamp((-1.0, 1.4, 1.6), 120)
    lamp((0.0, 1.5, 1.2), 30, (0.6, 0.75, 1.0))  # screen glow
    window(2.3, 2.05, 1.6, 1.4, seed=9)
    door(-2.6)
    plant(1.6, 2.1, 0.8)
    frame_art(-1.6, 2.35, 0.7, 0.5, ("#7b61d1", "#3ddc84", "#ffd43b"))
    return base_set(
        spots=dict(
            desk=sp(stand=(0.0, 0.7, 0), sit=(0.0, 0.85, 0, 0.47), prefer="sit", type_=(0.0, 1.02, 180, 0.47), desk_z=0.79, chair_="office", keyboard=True),
            couch=sp(stand=(1.3, 0.8, -10), sit=(1.35, 0.9, -15, 0.47), prefer="sit", chair_="office"),
            center=sp(stand=(0.0, 0.55, 0)),
            left=sp(stand=(-1.3, 0.75, 15)),
            right=sp(stand=(1.35, 0.75, -15)),
            back=sp(stand=(1.65, 1.6, -15)),
            door=sp(stand=(-2.6, 1.95, 10)),
        ),
        surfaces=[(-0.95, 1.6, 0.79), (0.95, 1.6, 0.79), (-0.6, 1.5, 0.79), (0.6, 1.5, 0.79), (1.15, 1.85, 0.79)],
        wall=(-1.6, 2.35, 1.0),
        clock=(1.2, WALL_Y - 0.03, 2.6),
        center=(0, 1.3, 1.1),
        look=(0, 1.9, 1.1),
        cam_dir=(0.1, -1.0, 0.2),
        wide=((0.5, -3.2, 1.8), (0, 1.3, 1.05), 26),
    )


def wall_clock(loc, hour=None, minute=None):
    if hour is None:
        hour, minute = {"day": (12, 10), "morning": (7, 40), "evening": (6, 30), "night": (3, 7)}[CTX.time]
    cyl(0.22, 0.04, loc, "#f4f4f2", verts=28, rot=(R(90), 0, 0), rough=0.5)
    cyl(0.235, 0.03, (loc[0], loc[1] + 0.012, loc[2]), "#22252e", verts=28, rot=(R(90), 0, 0))
    for i in range(12):
        a = R(i * 30)
        box(0.012, 0.01, 0.035, (loc[0] + math.sin(a) * 0.18, loc[1] - 0.025, loc[2] + math.cos(a) * 0.18), "#22252e", bevel=0, rot=(0, a, 0))
    for length, ang in ((0.11, (hour % 12 + minute / 60) * 30), (0.17, minute * 6)):
        a = R(ang)
        box(0.018, 0.01, length, (loc[0] + math.sin(a) * length / 2, loc[1] - 0.035, loc[2] + math.cos(a) * length / 2), "#111111", bevel=0, rot=(0, a, 0))


def set_bank_office():
    room(wall="#cfd3da", floor="#3b4150")
    lights()
    # the big screen with a slide
    box(2.1, 0.06, 1.35, (-1.55, 2.46, 1.95), "#15171c", bevel=0.01)
    box(1.98, 0.02, 1.23, (-1.55, 2.425, 1.95), "#f6f7f9", emit=1.1, bevel=0)
    box(1.98, 0.015, 0.16, (-1.55, 2.41, 2.48), "#0d2a52", emit=0.8, bevel=0)
    window(1.5, 2.05, 1.8, 1.5, seed=13)
    # desk, laptop (facing the sitter), takeaway cups
    box(1.7, 0.8, 0.05, (0, 0.55, 0.76), "#5a4636", bevel=0.01)
    for sx in (-0.78, 0.78):
        box(0.05, 0.7, 0.74, (sx, 0.55, 0.37), "#3a2e24", bevel=0.005)
    box(1.5, 0.03, 0.6, (0, 0.2, 0.45), "#4a392c", bevel=0.005)
    random.seed(5)
    for i in range(5):
        x = -0.7 + (i % 3) * 0.12 + random.random() * 0.03
        y = 0.38 + (i // 3) * 0.16
        cyl(0.04, 0.13, (x, y, 0.85), "#f2efe8", verts=10, rough=0.6)
        cyl(0.042, 0.02, (x, y, 0.925), "#2a2a2a", verts=10)
    lamp((0.05, 0.3, 1.05), 25, (0.75, 0.85, 1.0))
    lamp((0.0, 0.0, 2.6), 60)
    plant(2.7, 2.0)
    door(-3.0)
    return base_set(
        spots=dict(
            desk=sp(stand=(0.05, 1.15, 0), sit=(0.05, 0.98, 0, 0.47), prefer="sit", desk_z=0.79, chair_="office"),
            couch=sp(stand=(1.2, 0.2, -20), sit=(1.25, -0.05, -25, 0.47), prefer="sit", chair_="plain"),
            center=sp(stand=(0.95, 1.05, -10)),
            left=sp(stand=(-1.05, 1.25, 20)),
            right=sp(stand=(1.45, 0.6, -20)),
            back=sp(stand=(1.3, 1.95, -10)),
            door=sp(stand=(-3.0, 1.9, 15)),
        ),
        surfaces=[(0.45, 0.45, 0.785), (-0.4, 0.62, 0.785), (0.65, 0.7, 0.785), (-0.2, 0.4, 0.785), (0.25, 0.75, 0.785)],
        board=dict(kind="screen", x=-1.55, z=1.88, w=1.9, h=0.95, y=2.405, title=True),
        wall=(1.5, 2.1, 1.0),
        clock=(-0.25, WALL_Y - 0.03, 2.8),
        center=(-0.3, 1.0, 1.2),
        cam_dir=(0.25, -1.0, 0.2),
        wide=((1.2, -3.4, 1.9), (-0.4, 1.2, 1.2), 26),
        laptop=dict(x=0.05, y=0.58, rot=0),
    )


def set_cafe():
    room(wall="#e9dcc6", floor="#b98a5c")
    lights()
    box(3.4, 0.7, 1.0, (0, 1.6, 0.5), "#4a3326", bevel=0.02)
    box(3.5, 0.75, 0.06, (0, 1.58, 1.03), "#e8e2d6", bevel=0.01, rough=0.4)
    box(0.5, 0.4, 0.45, (-1.0, 1.75, 1.28), "#b8bcc2", bevel=0.02, metal=0.7, rough=0.3)
    for i in range(3):
        cyl(0.05, 0.11, (-0.35 + i * 0.13, 1.75, 1.115), "#ffffff", verts=12, rough=0.4)
    box(0.6, 0.35, 0.3, (1.15, 1.6, 1.21), "#f4efe6", bevel=0.02, alpha=1.0)  # pastry case
    for i in range(3):
        ball(0.06, (1.0 + i * 0.15, 1.55, 1.13), "#d9a35a", seg=8)
    # the chalkboard menu (the set's board)
    box(2.5, 0.08, 1.35, (0.2, 2.5, 2.25), "#7a5233", bevel=0.02)
    box(2.4, 0.06, 1.25, (0.2, 2.47, 2.25), "#2b2f2c", bevel=0.02, rough=0.95)
    for x in (-1.0, 1.0):
        if CTX.cam != "top-down":
            cyl(0.16, 0.2, (x, 0.6, 2.7), "#2b2b2b", verts=12)
        lamp((x, 0.6, 2.5), 70)
    # two little tables at the front with a chair each
    for tx in (-1.25, 1.3):
        table(tx, -0.3, 0.7, 0.7, 0.74, top="#f0e6d6", legs="#2b2b2b", round_=True)
    plant(-2.7, 2.0)
    door(2.7, "#2f5d50")
    return base_set(
        spots=dict(
            center=sp(stand=(0.55, 0.75, 0)),
            back=sp(stand=(-0.4, 2.05, 5)),
            left=sp(stand=(-0.85, 0.75, 10)),
            right=sp(stand=(1.65, 0.5, -15)),
            desk=sp(stand=(-1.25, 0.25, 0), sit=(-1.25, 0.15, 0, 0.47), prefer="sit", desk_z=0.74),
            couch=sp(stand=(1.3, 0.25, 0), sit=(1.3, 0.15, 0, 0.47), prefer="sit", desk_z=0.74),
            door=sp(stand=(2.7, 1.95, -10)),
        ),
        surfaces=[(-1.25, -0.42, 0.74), (1.3, -0.42, 0.74), (-1.1, -0.25, 0.74), (1.45, -0.25, 0.74), (0.2, 1.4, 1.06), (-0.3, 1.4, 1.06)],
        board=dict(kind="menu", x=0.2, z=2.25, w=2.2, h=1.1, y=2.435),
        wall=(-2.2, 2.2, 0.9),
        clock=(-2.2, WALL_Y - 0.03, 2.6),
        center=(0.2, 1.2, 1.4),
        cam_dir=(-0.12, -1.0, 0.18),
        wide=((-0.6, -3.6, 1.7), (0.2, 1.2, 1.5), 26),
    )


def set_card_table():
    room(wall="#d8c7b0" if not CTX.T["dark"] else "#b9a68e", floor="#7a5a3c")
    lights()
    box(1.6, 1.0, 0.05, (0, 0.5, 0.75), "#2f6b4f", bevel=0.01)
    box(1.66, 1.06, 0.04, (0, 0.5, 0.72), "#5c3b22", bevel=0.01)
    for sx in (-0.7, 0.7):
        for sy in (0.1, 0.9):
            box(0.06, 0.06, 0.72, (sx, sy, 0.36), "#5c3b22", bevel=0.005)
    random.seed(5)
    for i in range(9):  # a fanned hand in the middle and the deck
        a = R(-40 + i * 10)
        box(0.09, 0.13, 0.004, (-0.25 + i * 0.06, 0.32, 0.785), "#fafafa", bevel=0, rough=0.6, rot=(0, 0, a))
        box(0.02, 0.02, 0.002, (-0.25 + i * 0.06, 0.3, 0.789), "#d62828" if i % 2 else "#111111", bevel=0, rot=(0, 0, a))
    box(0.09, 0.13, 0.05, (0.45, 0.65, 0.8), "#c0392b", bevel=0.005)
    for k, c in enumerate(("#d62828", "#2f5aa8", "#111111")):
        for h in range(5 + k * 2):
            cyl(0.035, 0.012, (-0.5 + k * 0.09, 0.72, 0.782 + h * 0.013), c, verts=14)
    if CTX.cam != "top-down":
        cyl(0.22, 0.2, (0, 0.5, 2.3), "#f7c948", verts=12, r2=0.12, emit=0.3)
        cyl(0.01, 0.9, (0, 0.5, 2.85), "#222222", verts=6)
    lamp((0, 0.5, 2.1), 110)
    for x, y, r in ((0, 1.22, 0), (-1.05, 0.5, 90), (1.05, 0.5, -90)):
        chair(x, y, r, 0.47)
    door(-2.3)
    frame_art(1.4, 2.2, 0.9, 0.6, ("#d62828", "#111111", "#f2c14e"))
    return base_set(
        spots=dict(
            center=sp(stand=(0, 1.55, 0), sit=(0, 1.22, 0, 0.47), built=True, prefer="sit", desk_z=0.78),
            desk=sp(stand=(0, 1.55, 0), sit=(0, 1.22, 0, 0.47), built=True, prefer="sit", desk_z=0.78),
            couch=sp(stand=(0, 1.55, 0), sit=(0, 1.22, 0, 0.47), built=True, prefer="sit", desk_z=0.78),
            left=sp(stand=(-1.35, 0.6, 50), sit=(-1.05, 0.5, 70, 0.47), built=True, prefer="sit", desk_z=0.78),
            right=sp(stand=(1.35, 0.6, -50), sit=(1.05, 0.5, -70, 0.47), built=True, prefer="sit", desk_z=0.78),
            back=sp(stand=(0.95, 1.95, -10)),
            door=sp(stand=(-2.3, 1.95, 10)),
        ),
        surfaces=[(0.3, 0.3, 0.78), (-0.4, 0.45, 0.78), (0.35, 0.55, 0.78), (-0.1, 0.62, 0.78), (0.0, 0.25, 0.78)],
        wall=(1.4, 2.2, 1.1),
        clock=(-1.1, WALL_Y - 0.03, 2.5),
        center=(0, 0.8, 1.0),
        cam_dir=(0.0, -1.0, 0.3),
        wide=((0.3, -3.0, 2.1), (0, 0.8, 0.9), 26),
    )


def city_outside(y0=6.0, ground=-14.0, seed=21):
    """A night (or day) city seen from a high window: buildings below and beyond."""
    T = CTX.T
    random.seed(seed)
    bld, lit, roof = [], [], []
    for gx in range(-7, 8):
        for gy in range(0, 6):
            if random.random() < 0.15:
                continue
            h = 8 + random.random() * 24
            x = gx * 3.4 + random.random() * 0.8
            y = y0 + gy * 5.0 + random.random()
            w = 2.2 + random.random() * 0.8
            bld.append((w, 2.8, h, (x, y, ground + h / 2)))
            roof.append((w * 0.4, 0.8, 0.6, (x, y, ground + h + 0.3)))
            if T["lit"]:
                for r in range(int(h / 1.4)):
                    for c in range(3):
                        if random.random() < T["lit"] * 0.6:
                            lit.append((0.45, 0.05, 0.45, (x - w * 0.3 + c * w * 0.3, y - 1.42, ground + 0.9 + r * 1.4)))
    multi_box(bld, "#3a4270" if T["dark"] else T["city"], shadow=False)
    multi_box(roof, "#2a3058" if T["dark"] else "#5d6a8c", shadow=False)
    multi_box(lit, "#ffd98a", emit=4, shadow=False)
    box(200, 200, 0.1, (0, 40, ground), "#2a2d45" if T["dark"] else "#8b93a8", bevel=0, shadow=False)
    box(300, 0.1, 140, (0, 90, ground + 40), T["sky"], emit=1.0 if not T["dark"] else 0.6, bevel=0, shadow=False)
    if T["dark"]:
        light("SUN", (0, 0, 20), 0.8, (0.6, 0.7, 1.0), rot=(R(35), 0, R(20)))


def set_night_window():
    T = CTX.T
    box(16, 16, 0.1, (0, 0, -0.05), "#4a3a30", bevel=0)
    wall = "#c9bfb0" if not T["dark"] else "#8d86a0"
    # back wall with a big window opening x -2.2..2.2, z 0.35..2.95
    box(6, 0.2, 6, (-5.2, WALL_Y + 0.1, 3), wall, bevel=0)
    box(6, 0.2, 6, (5.2, WALL_Y + 0.1, 3), wall, bevel=0)
    box(4.4, 0.2, 0.35, (0, WALL_Y + 0.1, 0.175), wall, bevel=0)
    box(4.4, 0.2, 3.0, (0, WALL_Y + 0.1, 4.45), wall, bevel=0)
    for x in (-2.2, -0.73, 0.73, 2.2):
        box(0.08, 0.14, 2.6, (x, WALL_Y + 0.05, 1.65), "#2b2b30", bevel=0.005)
    box(4.48, 0.14, 0.08, (0, WALL_Y + 0.05, 0.35), "#2b2b30", bevel=0.005)
    box(4.48, 0.14, 0.08, (0, WALL_Y + 0.05, 2.95), "#2b2b30", bevel=0.005)
    box(0.2, 16, 6, (-3.7, 0, 3), wall, bevel=0, shadow=False)
    box(0.2, 16, 6, (3.7, 0, 3), wall, bevel=0, shadow=False)
    box(16, 0.2, 6, (0, -6.2, 3), wall, bevel=0, shadow=False)
    lights()
    city_outside()
    # armchair, side table with a lamp, rug, plant
    box(2.6, 1.8, 0.02, (0, 1.0, 0.01), "#6b4a7a", bevel=0)
    e = empty((-1.5, 0.9, 0), rot=(0, 0, R(20)))
    box(0.85, 0.8, 0.4, (0, 0, 0.2), "#2f5d8a", parent=e, bevel=0.05)
    box(0.85, 0.22, 0.65, (0, 0.33, 0.65), "#2f5d8a", parent=e, bevel=0.05)
    for sx in (-1, 1):
        box(0.16, 0.8, 0.55, (sx * 0.42, 0, 0.42), "#2a5480", parent=e, bevel=0.04)
    table(-2.35, 1.5, 0.5, 0.5, 0.6, top="#3a2e24", legs="#3a2e24")
    cyl(0.12, 0.25, (-2.35, 1.5, 0.95), "#f3e3c3", verts=12, r2=0.08, emit=0.8 * T["lamp"] + 0.1)
    lamp((-2.35, 1.5, 0.95), 90)
    plant(2.6, 1.9)
    return base_set(
        spots=dict(
            center=sp(stand=(0.0, 1.5, 0)),
            back=sp(stand=(0.5, 2.05, 180)),
            left=sp(stand=(-0.9, 1.6, 15)),
            right=sp(stand=(0.95, 1.6, -15)),
            couch=sp(stand=(-1.3, 0.3, 15), sit=(-1.52, 0.86, 20, 0.42), built=True, prefer="sit"),
            desk=sp(stand=(-1.3, 0.3, 15), sit=(-1.52, 0.86, 20, 0.42), built=True, prefer="sit"),
            door=sp(stand=(-2.9, 0.6, 30)),
        ),
        surfaces=[(-2.25, 1.4, 0.6), (-2.45, 1.6, 0.6)],
        wall=(-2.9, 2.1, 1.0),
        clock=(2.95, WALL_Y - 0.03, 2.6),
        center=(0, 2.0, 1.5),
        cam_dir=(0.08, -1.0, 0.08),
        wide=((0.5, -3.4, 1.55), (0, 3.0, 1.6), 26),
    )


def set_boardroom():
    room(wall="#d8d4cc", floor="#4a5263", base="#c9c3b8")
    lights()
    # long table pointing at the screen
    box(1.2, 2.8, 0.06, (0, 0.35, 0.76), "#5a3e2b", bevel=0.015, rough=0.35)
    for y in (-0.8, 0.35, 1.5):
        box(0.5, 0.3, 0.73, (0, y, 0.365), "#3a2a20", bevel=0.01)
    # the big screen on the back wall
    box(2.3, 0.06, 1.35, (0.0, 2.46, 1.95), "#15171c", bevel=0.01)
    box(2.18, 0.02, 1.23, (0.0, 2.425, 1.95), "#101826", emit=1.0, bevel=0)
    for (x, y, r) in ((-0.85, 0.75, 70), (-0.85, -0.15, 70), (0.85, 0.75, -70), (0.85, -0.15, -70), (0, 2.0, 0), (-0.85, -1.0, 70), (0.85, -1.0, -70)):
        chair(x, y, r, 0.47, kind="office")
    for i in range(5):
        box(0.24, 0.3, 0.01, (-0.32 + (i % 2) * 0.64, -0.6 + i * 0.45, 0.795), "#f4f4f2", bevel=0)
    cyl(0.04, 0.16, (0.15, 1.2, 0.87), "#b8d8f0", verts=10, rough=0.1, alpha=0.6)
    lamp((0, 0.3, 2.7), 90)
    plant(2.7, 2.0)
    plant(-2.7, 2.0)
    door(-2.2, "#6b5a4a")
    return base_set(
        spots=dict(
            desk=sp(stand=(0.0, 2.15, 0), sit=(0.0, 2.0, 0, 0.47), built=True, prefer="sit", desk_z=0.79),
            center=sp(stand=(-1.55, 1.9, 15)),
            back=sp(stand=(1.55, 1.9, -15)),
            left=sp(stand=(-1.55, 0.2, 40), sit=(-0.85, -0.15, 70, 0.47), built=True, prefer="sit", desk_z=0.79),
            right=sp(stand=(1.55, 0.6, -40), sit=(0.85, 0.75, -70, 0.47), built=True, prefer="sit", desk_z=0.79),
            couch=sp(stand=(1.55, -0.2, -30), sit=(0.85, -1.0, -70, 0.47), built=True, prefer="sit", desk_z=0.79),
            door=sp(stand=(-2.2, 1.95, 10)),
        ),
        surfaces=[(0, 1.3, 0.79), (-0.3, 0.6, 0.79), (0.3, 0.1, 0.79), (-0.3, -0.4, 0.79), (0.3, -0.9, 0.79), (0.25, 0.9, 0.79)],
        board=dict(kind="screen", x=0.0, z=1.95, w=2.05, h=1.0, y=2.41, title=False),
        wall=(1.9, 2.1, 0.0),
        clock=(1.9, WALL_Y - 0.03, 2.6),
        center=(0, 1.0, 1.3),
        cam_dir=(0.1, -1.0, 0.32),
        wide=((0.5, -3.5, 2.3), (0, 1.0, 1.0), 26),
    )


TICKERS = ["XQT +2.4%", "MNR -1.1%", "BLU +0.8%", "ZEN -3.2%", "OKA +5.1%", "RVA -0.6%", "PLM +1.9%", "TRX -2.2%"]


def trader_desk(x, y, rot=0, seed=1, figure=None):
    """A desk with three screens facing -y (in local space)."""
    e = empty((x, y, 0), rot=(0, 0, R(rot)))
    box(1.6, 0.7, 0.05, (0, 0, 0.75), "#2b2f3a", parent=e, bevel=0.01)
    box(1.6, 0.05, 0.7, (0, 0.33, 0.37), "#23262f", parent=e, bevel=0)
    random.seed(seed)
    for k, sx in enumerate((-0.5, 0, 0.5)):
        s = empty((sx, 0.15, 1.0), parent=e, rot=(0, 0, R((-1 + k) * -12)))
        box(0.48, 0.04, 0.3, (0, 0, 0), "#111318", parent=s, bevel=0.01)
        box(0.44, 0.01, 0.26, (0, -0.022, 0), "#0f1e33", parent=s, emit=1.5, bevel=0)
        v = 0.0
        for i in range(10):
            v += (random.random() - 0.45) * 0.04
            up = random.random() > 0.45
            box(0.02, 0.005, 0.02 + random.random() * 0.05, (-0.18 + i * 0.04, -0.03, v * 0.8), "#3ddc84" if up else "#ff5a5f", parent=s, emit=2.5, bevel=0)
    box(0.04, 0.04, 0.2, (0, 0.15, 0.85), "#111318", parent=e, bevel=0)
    return e


def set_trading_floor():
    room(wall="#2a2f3a", floor="#30343f", base="#20232c")
    lights()
    T = CTX.T
    # ticker strip high on the back wall, scrolling
    box(7.2, 0.06, 0.34, (0, 2.47, 3.05), "#0b0d12", bevel=0)
    tk = "     ".join(TICKERS * 2)
    t = text(tk, (0, 2.43, 3.05), 0.2, "#3ddc84", kind="mono", emit=3.0, align="LEFT")
    frames = CTX.frames
    key(t, 1, location=(-1.5, 2.43, 3.05))
    key(t, max(2, frames), location=(-1.5 - 0.45 * frames / FPS, 2.43, 3.05))
    for fc in (t.animation_data.action.fcurves if t.animation_data and hasattr(t.animation_data.action, "fcurves") else []):
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    # three big wall screens
    for i, x in enumerate((-2.3, 0.0, 2.3)):
        box(2.0, 0.06, 1.15, (x, 2.46, 1.95), "#111318", bevel=0.01)
        box(1.9, 0.02, 1.05, (x, 2.425, 1.95), "#0d1626", emit=1.0, bevel=0)
        if i != 1:
            screen_chart(x, 2.41, 1.95, 1.6, 0.75, down=(i == 2), seed=7 + i)
    # background rows of desks with screens towards us, and a few traders behind them
    for row, y in enumerate((1.45, 0.55)):
        for k, x in enumerate((-2.2, -0.2, 1.8) if row == 0 else (-2.6, 2.4)):
            trader_desk(x, y, 180, seed=row * 10 + k)
    random.seed(4)
    for x, y in ((-2.0, 1.95), (0.1, 1.95), (2.1, 1.95)):
        c = random.choice(["#3a7bd5", "#f4f4f2", "#2e9b62", "#cfe3f7"])
        box(0.46, 0.27, 0.5, (x, y, 1.0), c, bevel=0.02)
        box(0.34, 0.3, 0.36, (x, y, 1.45), random.choice(["#c68a5e", "#f0c39b", "#8a5a3c"]), bevel=0.03)
        box(0.36, 0.32, 0.1, (x, y + 0.01, 1.64), "#2b1d14", bevel=0.02)
    # our desk: two screens angled in at the sides so the face stays clear
    box(1.9, 0.7, 0.05, (0, -0.25, 0.75), "#2b2f3a", bevel=0.01)
    box(1.9, 0.05, 0.6, (0, -0.58, 0.42), "#23262f", bevel=0)
    for sx in (-1, 1):
        s = empty((sx * 0.68, -0.2, 1.02), rot=(0, 0, R(sx * -55 + 180)))
        box(0.55, 0.04, 0.34, (0, 0, 0), "#111318", parent=s, bevel=0.01)
        box(0.51, 0.01, 0.3, (0, -0.022, 0), "#0f1e33", parent=s, emit=1.5, bevel=0)
        box(0.04, 0.04, 0.22, (sx * 0.68, -0.18, 0.86), "#111318", bevel=0)
    box(0.45, 0.15, 0.02, (0, -0.1, 0.785), "#15171c", bevel=0.005)
    lamp((0, 0.2, 2.6), 90, (0.85, 0.9, 1.0))
    lamp((0, -0.1, 1.3), 25, (0.6, 0.8, 1.0))
    return base_set(
        spots=dict(
            desk=sp(stand=(0, 0.35, 0), sit=(0, 0.25, 0, 0.47), prefer="sit", desk_z=0.775, chair_="office", keyboard=True),
            couch=sp(stand=(0, 0.35, 0), sit=(0, 0.25, 0, 0.47), prefer="sit", desk_z=0.775, chair_="office", keyboard=True),
            center=sp(stand=(-0.9, 0.95, 10)),
            left=sp(stand=(-1.45, 0.2, 20)),
            right=sp(stand=(1.45, 0.2, -20)),
            back=sp(stand=(0.85, 0.95, -10)),
            door=sp(stand=(-3.0, 1.0, 25)),
        ),
        surfaces=[(-0.55, -0.35, 0.775), (0.55, -0.35, 0.775), (-0.3, -0.45, 0.775), (0.3, -0.45, 0.775), (0.0, -0.45, 0.775)],
        board=dict(kind="screen", x=0.0, z=2.0, w=1.75, h=0.9, y=2.41, title=False),
        wall=(0.0, 1.95, 0.0),
        clock=(-3.0, WALL_Y - 0.03, 2.3),
        center=(0, 0.9, 1.3),
        cam_dir=(0.1, -1.0, 0.2),
        wide=((0.6, -3.6, 1.9), (0, 1.0, 1.4), 26),
    )


def set_lecture_hall():
    room(wall="#d9cfbf", floor="#8a6b4a")
    lights()
    # the chalkboard
    box(3.9, 0.08, 1.6, (0, 2.5, 1.85), "#7a5233", bevel=0.02)
    box(3.8, 0.06, 1.5, (0, 2.47, 1.85), "#24372e", bevel=0.01, rough=0.95)
    box(3.8, 0.12, 0.04, (0, 2.4, 1.08), "#7a5233", bevel=0.005)
    box(0.12, 0.03, 0.03, (1.2, 2.38, 1.12), "#f2f2ee", bevel=0)
    # lectern
    box(0.7, 0.5, 1.1, (1.75, 1.75, 0.55), "#6b4a2e", bevel=0.02)
    box(0.8, 0.6, 0.06, (1.75, 1.75, 1.13), "#5a3e26", bevel=0.01, rot=(R(-10), 0, 0))
    # student desks, facing the board
    for y in (0.95, -0.25):
        for x in (-1.35, 1.35):
            table(x, y, 1.1, 0.45, 0.72, top="#c9935c", legs="#5c3b22")
    for y in (0.55, -0.65):
        for x in (-1.35, 1.35):
            box(1.1, 0.35, 0.05, (x, y, 0.45), "#a87b4f", bevel=0.01)
            for sx in (-0.45, 0.45):
                box(0.05, 0.3, 0.43, (x + sx, y, 0.215), "#5c3b22", bevel=0)
    lamp((0, 1.0, 2.8), 90)
    door(-2.6)
    return base_set(
        spots=dict(
            center=sp(stand=(-1.35, 2.0, 10)),
            back=sp(stand=(0.95, 2.0, -5)),
            right=sp(stand=(1.75, 2.15, 0)),
            left=sp(stand=(-1.75, 1.95, 10)),
            desk=sp(stand=(1.35, 0.35, 160), sit=(1.35, 0.55, 160, 0.48), built=True, prefer="sit", desk_z=0.72, bench=True),
            couch=sp(stand=(-1.35, 0.35, 200), sit=(-1.35, 0.55, 200, 0.48), built=True, prefer="sit", desk_z=0.72, bench=True),
            door=sp(stand=(-2.6, 1.95, 10)),
        ),
        surfaces=[(1.75, 1.7, 1.17), (-1.35, 0.95, 0.72), (1.35, 0.95, 0.72), (-1.1, 0.9, 0.72), (1.6, 0.9, 0.72), (-1.35, -0.25, 0.72)],
        board=dict(kind="chalk", x=0.0, z=1.9, w=3.4, h=1.25, y=2.43),
        wall=(2.9, 2.1, 0.9),
        clock=(2.85, WALL_Y - 0.03, 2.75),
        center=(0, 1.6, 1.4),
        cam_dir=(0.22, -1.0, 0.22),
        wide=((1.5, -3.4, 2.1), (-0.1, 1.5, 1.3), 26),
    )


def bookshelf(x, y, w=1.4, h=2.2, seed=31):
    box(w, 0.4, h, (x, y, h / 2), "#6b4a2e", bevel=0.01)
    box(w - 0.08, 0.36, h - 0.08, (x, y - 0.03, h / 2), "#3a2a1c", bevel=0)
    random.seed(seed)
    cols = ["#c0392b", "#2f5aa8", "#e0b040", "#3f8f4f", "#7b61d1", "#e07a3f", "#f4efe6"]
    by = {c: [] for c in cols}
    for s in range(4):
        z0 = 0.06 + s * (h - 0.1) / 4
        box(w - 0.08, 0.36, 0.03, (x, y - 0.03, z0), "#6b4a2e", bevel=0)
        cx = x - w / 2 + 0.08
        while cx < x + w / 2 - 0.12:
            bw = 0.04 + random.random() * 0.05
            bh = 0.24 + random.random() * 0.14
            by[random.choice(cols)].append((bw, 0.26, bh, (cx + bw / 2, y - 0.08, z0 + 0.015 + bh / 2)))
            cx += bw + 0.008
    for c, items in by.items():
        multi_box(items, c)


def set_lab():
    room(wall="#e6eaee", floor="#9aa3ad", base="#c4ccd4")
    lights()
    box(2.6, 0.06, 1.45, (-0.2, 2.47, 1.75), "#c4c9cf", bevel=0.02, metal=0.5, rough=0.4)
    box(2.5, 0.04, 1.35, (-0.2, 2.44, 1.75), "#fbfcfd", bevel=0.005, rough=0.25)
    box(2.5, 0.14, 0.04, (-0.2, 2.38, 1.03), "#c4c9cf", bevel=0.005)
    for i, c in enumerate(("#2f5aa8", "#c0392b", "#222222")):
        box(0.12, 0.03, 0.03, (0.4 + i * 0.16, 2.36, 1.07), c, bevel=0.005)
    bookshelf(-2.7, 2.25)
    table(1.85, 0.45, 1.3, 0.65, 0.76, top="#dfe3e8", legs="#7d8794")
    for i, (c, h) in enumerate((("#7ad1c8", 0.18), ("#f2c14e", 0.12), ("#e07a3f", 0.22))):
        x = 1.35 + i * 0.12
        cyl(0.045, h, (x, 0.65, 0.76 + h / 2), "#e8f4f8", verts=10, rough=0.1, alpha=0.7)
        cyl(0.04, h * 0.5, (x, 0.65, 0.76 + h * 0.25), c, verts=10, emit=0.3)
    window(2.2, 2.05, 1.4, 1.4, seed=19)
    lamp((0, 0.8, 2.8), 100, (0.95, 0.97, 1.0))
    plant(0.0 + 1.5, 2.1, 0.7)
    return base_set(
        spots=dict(
            center=sp(stand=(1.25, 1.75, -10)),
            back=sp(stand=(1.55, 2.05, -10)),
            left=sp(stand=(-1.7, 1.55, 15)),
            right=sp(stand=(0.6, 1.1, -15)),
            desk=sp(stand=(1.85, 1.05, 0), sit=(1.85, 0.92, 0, 0.47), prefer="sit", desk_z=0.76, chair_="office"),
            couch=sp(stand=(-1.4, 0.7, 20), sit=(-1.5, 0.75, 20, 0.47), prefer="sit"),
            door=sp(stand=(-3.0, 1.0, 30)),
        ),
        surfaces=[(2.15, 0.35, 0.76), (1.65, 0.3, 0.76), (2.35, 0.55, 0.76), (1.9, 0.25, 0.76)],
        board=dict(kind="white", x=-0.2, z=1.78, w=2.3, h=1.15, y=2.415),
        wall=(2.2, 2.0, 0.0),
        clock=(1.0, WALL_Y - 0.03, 2.85),
        center=(0, 1.5, 1.4),
        cam_dir=(0.12, -1.0, 0.18),
        wide=((0.6, -3.4, 1.9), (-0.1, 1.4, 1.3), 26),
    )


def set_bedroom():
    T = CTX.T
    room(wall="#d7d3ea" if not T["dark"] else "#a9a4c4", floor="#a07850")
    lights()
    # bed: head at the back wall
    bx, by0, by1 = -0.55, 0.45, 2.45
    box(1.6, 0.1, 1.0, (bx, 2.42, 0.5), "#6b4a7a", bevel=0.03)
    box(1.6, by1 - by0, 0.3, (bx, (by0 + by1) / 2, 0.2), "#6b4a7a", bevel=0.03)
    box(1.5, by1 - by0 - 0.1, 0.18, (bx, (by0 + by1) / 2, 0.44), "#f4f1ea", bevel=0.04)
    box(0.9, 0.38, 0.14, (bx, 2.12, 0.6), "#ffffff", bevel=0.05)
    window(1.95, 2.05, 1.3, 1.4, seed=23)
    for sx in (-1, 1):
        box(0.3, 0.06, 1.8, (1.95 + sx * 0.82, 2.4, 1.95), "#e07a3f", bevel=0.02)
    # nightstand with a digital alarm clock
    box(0.5, 0.45, 0.55, (0.6, 2.15, 0.275), "#c9935c", bevel=0.02)
    box(0.34, 0.14, 0.15, (0.6, 2.05, 0.625), "#1d1f24", bevel=0.02)
    hhmm = {"day": "12:10", "morning": "7:40", "evening": "6:30", "night": "3:07"}[CTX.time]
    text(hhmm, (0.6, 1.975, 0.625), 0.08, "#ff3b30", kind="mono", emit=4.0, fit=(0.28, 0.1))
    cyl(0.1, 0.18, (0.72, 2.25, 0.79), "#f3e3c3", verts=12, r2=0.06, emit=0.6 * T["lamp"] + 0.1)
    lamp((0.72, 2.2, 0.85), 70)
    # a small desk on the right
    table(2.0, 0.35, 0.9, 0.55, 0.74, top="#f4efe6", legs="#c9935c")
    box(3.0, 2.0, 0.02, (0.2, 0.3, 0.01), "#e8c5a0", bevel=0)
    CTX.bed = dict(x=bx, y0=by0, y1=by1, top=0.53)
    return base_set(
        spots=dict(
            couch=sp(stand=(-0.55, 0.05, 0), sit=(-0.55, 0.62, 0, 0.53), built=True, prefer="sit", bench=True),
            center=sp(stand=(0.75, 0.9, -5)),
            left=sp(stand=(-1.85, 1.0, 15)),
            right=sp(stand=(1.45, 1.25, -15)),
            back=sp(stand=(1.95, 1.95, -10)),
            desk=sp(stand=(2.0, 0.9, -10), sit=(2.0, 0.82, 0, 0.47), prefer="sit", desk_z=0.74),
            door=sp(stand=(-2.7, 1.95, 15)),
        ),
        surfaces=[(0.48, 2.12, 0.55), (1.75, 0.3, 0.74), (2.25, 0.3, 0.74), (-0.85, 1.1, 0.53), (-0.25, 1.2, 0.53)],
        wall=(-0.55, 2.2, 0.0),
        clock=(-2.0, WALL_Y - 0.03, 2.3),
        center=(0, 1.3, 1.0),
        cam_dir=(0.15, -1.0, 0.28),
        wide=((0.7, -3.4, 2.1), (0, 1.2, 0.9), 26),
        bed=CTX.bed,
    )


def set_street():
    T = CTX.T
    lights(outdoor=True)
    box(60, 40, 0.1, (0, -20, -0.05), "#3a3d45", bevel=0)  # road
    box(60, 3.1, 0.14, (0, 1.05, 0.07), "#b9b4aa", bevel=0)  # pavement
    box(60, 0.2, 0.16, (0, -0.42, 0.08), "#8a857c", bevel=0)  # curb
    multi_box([(0.02, 3.1, 0.005, (x * 0.9, 1.05, 0.142)) for x in range(-20, 21)], "#9c978d", shadow=False)
    multi_box([(1.4, 0.12, 0.005, (x * 3.0, -2.6, 0.003)) for x in range(-10, 11)], "#f2e9c9", shadow=False)
    # shop fronts
    shops = [(-2.6, "#c0392b", "BAKERY"), (0.0, "#2f5d50", "CAFE"), (2.6, "#2f5aa8", "BOOKS")]
    for sx, c, name in shops:
        box(2.6, 0.4, 7.0, (sx, 2.8, 3.5), {"#c0392b": "#e8d9c4", "#2f5d50": "#d9c9b0", "#2f5aa8": "#e3e0da"}[c], bevel=0)
        box(2.4, 0.1, 0.5, (sx, 2.56, 2.85), c, bevel=0.01)
        text(name, (sx, 2.5, 2.85), 0.32, "#ffffff", kind="black", emit=0.6 if T["dark"] else 0.0, fit=(2.1, 0.38))
        box(1.5, 0.06, 1.5, (sx - 0.35, 2.58, 1.4), T["glass"] if not T["dark"] else "#ffcf73", emit=0.6 if not T["dark"] else 2.5, bevel=0.01)
        box(0.75, 0.08, 2.1, (sx + 0.75, 2.57, 1.05), c, bevel=0.01)
        box(1.7, 0.1, 0.1, (sx - 0.35, 2.55, 0.62), "#5a4636", bevel=0)
        for k in range(6):  # striped awning
            box(0.4, 0.9, 0.04, (sx - 1.0 + k * 0.4, 2.2, 2.45), c if k % 2 else "#f4efe6", bevel=0, rot=(R(-18), 0, 0))
        for k in range(3):  # upper windows
            box(0.5, 0.05, 0.8, (sx - 0.8 + k * 0.8, 2.58, 4.2), T["glass"] if not T["dark"] else ("#ffd98a" if (k + int(sx)) % 2 else "#1f2347"), emit=0.5 if not T["dark"] else 2.0, bevel=0)
            box(0.5, 0.05, 0.8, (sx - 0.8 + k * 0.8, 2.58, 5.6), T["glass"], emit=0.4, bevel=0)
    if T["dark"] or CTX.time == "evening":
        for sx, _, _ in shops:
            light("POINT", (sx - 0.35, 2.0, 1.6), 60, (1, 0.82, 0.55))
    # streetlight, bench, tree, bin
    cyl(0.06, 4.0, (-1.4, -0.15, 2.0), "#2b2e36", verts=8)
    box(0.7, 0.08, 0.08, (-1.15, -0.15, 3.95), "#2b2e36", bevel=0)
    box(0.35, 0.22, 0.12, (-0.85, -0.15, 3.88), "#2b2e36", bevel=0.02)
    box(0.28, 0.18, 0.03, (-0.85, -0.15, 3.81), "#fff2c4", emit=4 if T["dark"] or CTX.time == "evening" else 0.3, bevel=0)
    if T["dark"] or CTX.time == "evening":
        light("SPOT", (-0.85, -0.15, 3.75), 400, (1, 0.85, 0.6)).rotation_euler = (0, 0, 0)
    e = empty((1.55, 2.0, 0.14))
    box(1.4, 0.4, 0.06, (0, 0, 0.42), "#8a5a35", parent=e, bevel=0.01)
    box(1.4, 0.06, 0.4, (0, 0.2, 0.72), "#8a5a35", parent=e, bevel=0.01)
    for sx in (-0.6, 0.6):
        box(0.06, 0.4, 0.42, (sx, 0, 0.21), "#2b2e36", parent=e, bevel=0)
    cyl(0.12, 2.4, (3.2, 0.2, 1.2), "#6b4a2e", verts=8)
    for i in range(5):
        a = i * 1.25
        ball(0.6, (3.2 + 0.35 * math.cos(a), 0.2 + 0.35 * math.sin(a), 2.6 + 0.2 * (i % 2)), "#3f8f4f" if i % 2 else "#4fa65c", seg=7)
    cyl(0.2, 0.8, (-3.1, 1.9, 0.54), "#2f5d50", verts=10)
    table(-2.3, 1.0, 0.6, 0.6, 0.86, top="#f0e6d6", legs="#2b2b2b", round_=True)  # a café table outside (on the pavement)
    return base_set(
        spots=dict(
            center=sp(stand=(0.0, 1.0, 0)),
            left=sp(stand=(-1.1, 0.9, 15)),
            right=sp(stand=(1.1, 0.85, -15)),
            back=sp(stand=(-0.35, 2.15, 0)),
            door=sp(stand=(0.75, 2.2, -5)),
            couch=sp(stand=(1.55, 1.3, 0), sit=(1.55, 1.95, 0, 0.61), built=True, prefer="sit", bench=True),
            desk=sp(stand=(-2.3, 1.5, 0), sit=(-2.3, 1.45, 0, 0.6), prefer="sit", desk_z=0.86),
        ),
        surfaces=[(-2.3, 0.92, 0.86), (-2.15, 1.05, 0.86), (1.1, 2.0, 0.61), (2.0, 2.0, 0.61)],
        board=dict(kind="sign", x=0.0, z=2.85, w=2.1, h=0.38, y=2.5),
        wall=(0.0, 4.9, 0.0),
        clock=(-2.6, 2.5, 4.9),
        center=(0, 1.4, 1.5),
        cam_dir=(0.1, -1.0, 0.12),
        wide=((0.5, -4.0, 1.7), (0, 1.5, 1.6), 26),
        outdoor=True,
    )


SETS = {
    "living-room": set_living_room, "kitchen": set_kitchen, "desk": set_desk, "bank-office": set_bank_office, "cafe": set_cafe,
    "card-table": set_card_table, "night-window": set_night_window, "boardroom": set_boardroom, "trading-floor": set_trading_floor,
    "lecture-hall": set_lecture_hall, "lab": set_lab, "bedroom": set_bedroom, "street": set_street,
}

# ================================================================ characters
WHO = {
    "you": dict(skin="#f0c39b", hair="#8a4b2a", brow="#5a2f1a", style="quiff", idx=0, shoe="#f2f2f2"),
    "friend": dict(skin="#b5774c", hair="#17120f", brow="#17120f", style="side", idx=1, shoe="#20232c"),
    "extra1": dict(skin="#f3d3b5", hair="#e0b050", brow="#9a7330", style="bob", idx=2, shoe="#7a3b2a"),
    "extra2": dict(skin="#7a4f36", hair="#2a1c14", brow="#2a1c14", style="buzz", idx=3, shoe="#3a3f52"),
}


def outfit_colors(outfit, i, skin):
    """Colours per outfit, different for each character (i = 0 you, 1 friend, 2/3 extras)."""
    pick = lambda xs: xs[i % len(xs)]
    c = dict(shirt="#f4f4f2", sleeve=None, forearm=None, pants="#3a3f52", vest=None, jacket=None, tie=None, coat=None, hood=None, stripes=None, short=False, collar=None)
    if outfit == "fleece-vest":
        c.update(shirt=pick(["#8ec5e8", "#8ec5e8", "#f4f4f2", "#cfe3f7"]), vest=pick(["#7a2f2f", "#24324f", "#2f5d50", "#555a66"]), pants=pick(["#3a3f52", "#3a3f52", "#c9b48a", "#2b2f3a"]))
    elif outfit == "shirt-tie":
        c.update(shirt=pick(["#f4f4f2", "#cfe3f7", "#f7d9e3", "#e8e2c8"]), tie=pick(["#8b1e2d", "#1e3a8b", "#2d6b3a", "#6b2d8b"]), pants=pick(["#3a3f52", "#2b2f3a", "#4a4a55", "#5a4636"]), collar=True)
    elif outfit == "blazer":
        j = pick(["#1d2a44", "#6b4a2e", "#2f4f4f", "#6b6b6b"])
        c.update(shirt=pick(["#f4f4f2", "#dfe8f5", "#f4f4f2", "#f7e9d0"]), jacket=j, sleeve=j, pants=pick(["#c9b48a", "#2b2f3a", "#3a3f52", "#c9b48a"]))
    elif outfit == "suit":
        j = pick(["#2a2d36", "#1b2a4a", "#3b3b3b", "#2a1f1a"])
        c.update(shirt="#f6f6f4", jacket=j, sleeve=j, pants=j, tie=pick(["#c0392b", "#d9a62a", "#2f5aa8", "#8b1e2d"]), collar=True)
    elif outfit == "hoodie":
        h = pick(["#e4572e", "#3a7bd5", "#7b61d1", "#2e9b62"])
        c.update(shirt=h, sleeve=h, hood=h, pants=pick(["#3d5a80", "#2b2f3a", "#4a4a55", "#5a4636"]))
    elif outfit == "lab-coat":
        c.update(shirt=pick(["#8ec5e8", "#f2c14e", "#cfe3f7", "#e07a3f"]), coat="#f4f6f8", sleeve="#f4f6f8", pants=pick(["#3a3f52", "#2b2f3a", "#5a4636", "#3d5a80"]))
    elif outfit == "tshirt":
        c.update(shirt=pick(["#f4d35e", "#2ec4b6", "#ff6b6b", "#f4f4f2"]), short=True, pants=pick(["#3d5a80", "#2b2f3a", "#c9b48a", "#4a4a55"]))
    elif outfit == "pyjamas":
        p = pick(["#9ec5e8", "#e8a0b4", "#b5e0a8", "#d9c48f"])
        c.update(shirt=p, sleeve=p, pants=p, stripes="#ffffff", collar=True)
    c["sleeve"] = c["sleeve"] or c["shirt"]
    c["forearm"] = skin if c["short"] else c["sleeve"]
    return c


def build_face(j, face, P, extras, sleeping):
    h = j["head"]
    Y = -0.162
    DARK = "#15151a"
    MOUTH = "#6b3a2a"
    eyes = []
    eh = dict(neutral=0.065, smile=0.06, grin=0.035, shocked=0.07, tired=0.03, smug=0.035, sad=0.055, focused=0.04).get(face, 0.06)
    for x in (-0.085, 0.085):
        if sleeping:
            box(0.065, 0.02, 0.014, (x, Y, 0.23), DARK, parent=h, bevel=0.003)
            continue
        if face == "shocked":
            box(0.085, 0.012, 0.1, (x, Y + 0.004, 0.245), "#ffffff", parent=h, bevel=0.004)
            eyes.append(box(0.04, 0.02, eh, (x, Y - 0.004, 0.245), DARK, parent=h, bevel=0.004))
        else:
            eyes.append(box(0.05, 0.02, eh, (x, Y, 0.24 - (0.01 if face in ("tired", "smug") else 0)), DARK, parent=h, bevel=0.004))
        if face == "tired" or "tired-eyes" in extras:
            box(0.065, 0.02, 0.02, (x, Y - 0.001, 0.198), "#8a6a9a", parent=h, bevel=0.003)
    # brows: (angle for the +x brow, z) ; the -x brow mirrors
    bz = 0.305
    for x in (-0.085, 0.085):
        sgn = 1 if x > 0 else -1
        z, a = bz, 0.0
        if face == "shocked":
            z = 0.345
        elif face == "focused":
            z, a = 0.295, -20 * sgn
        elif face == "sad":
            z, a = 0.305, 18 * sgn
        elif face == "tired":
            z, a = 0.292, 10 * sgn
        elif face == "smug":
            z, a = (0.33, -10) if x > 0 else (0.296, 0)
        elif face in ("smile", "grin"):
            z = 0.315
        box(0.09, 0.02, 0.022, (x, Y - 0.002, z), P["brow"], parent=h, bevel=0.004, rot=(0, R(a), 0))
    # mouth
    if face == "smile":
        box(0.12, 0.02, 0.018, (0, Y, 0.1), MOUTH, parent=h, bevel=0.003)
        for x in (-0.068, 0.068):
            box(0.035, 0.02, 0.018, (x, Y, 0.113), MOUTH, parent=h, bevel=0.003, rot=(0, R(-35 if x > 0 else 35), 0))
    elif face == "grin":
        box(0.17, 0.02, 0.075, (0, Y, 0.1), "#4a2018", parent=h, bevel=0.01)
        box(0.15, 0.022, 0.026, (0, Y - 0.002, 0.123), "#ffffff", parent=h, bevel=0.004)
        for x in (-0.09, 0.09):
            box(0.03, 0.02, 0.02, (x, Y, 0.142), "#4a2018", parent=h, bevel=0.003, rot=(0, R(-40 if x > 0 else 40), 0))
    elif face == "shocked":
        box(0.075, 0.02, 0.095, (0, Y, 0.095), "#3a1a12", parent=h, bevel=0.012)
    elif face == "smug":
        box(0.09, 0.02, 0.018, (0.012, Y, 0.1), MOUTH, parent=h, bevel=0.003)
        box(0.04, 0.02, 0.018, (0.068, Y, 0.115), MOUTH, parent=h, bevel=0.003, rot=(0, R(-38), 0))
    elif face == "sad":
        box(0.1, 0.02, 0.018, (0, Y, 0.1), MOUTH, parent=h, bevel=0.003)
        for x in (-0.06, 0.06):
            box(0.035, 0.02, 0.018, (x, Y, 0.088), MOUTH, parent=h, bevel=0.003, rot=(0, R(35 if x > 0 else -35), 0))
    elif face == "tired":
        box(0.08, 0.02, 0.016, (0, Y, 0.095), MOUTH, parent=h, bevel=0.003)
    elif face == "focused":
        box(0.07, 0.02, 0.018, (0, Y, 0.1), MOUTH, parent=h, bevel=0.003)
    else:  # neutral
        box(0.1, 0.02, 0.018, (0, Y, 0.1), MOUTH, parent=h, bevel=0.003)
    j["eyes"] = eyes


def build_hair(head, P):
    H = P["hair"]
    st = P["style"]
    if st == "buzz":
        box(0.37, 0.33, 0.05, (0, 0.005, 0.39), H, parent=head, bevel=0.015)
        box(0.37, 0.06, 0.2, (0, 0.14, 0.29), H, parent=head, bevel=0.01)
        return
    box(0.38, 0.34, 0.1, (0, 0.01, 0.4), H, parent=head, bevel=0.02)
    box(0.38, 0.1, 0.26, (0, 0.13, 0.27), H, parent=head, bevel=0.01)
    if st == "quiff":
        box(0.3, 0.14, 0.1, (0.02, -0.1, 0.45), H, parent=head, bevel=0.03, rot=(R(-18), 0, 0))
        for x in (-0.185, 0.185):
            box(0.03, 0.08, 0.1, (x, 0.0, 0.3), H, parent=head, bevel=0.005)
    elif st == "side":
        box(0.22, 0.3, 0.06, (-0.07, -0.0, 0.465), H, parent=head, bevel=0.02)
        box(0.38, 0.06, 0.06, (0, -0.15, 0.36), H, parent=head, bevel=0.01)
    elif st == "bob":
        for x in (-0.2, 0.2):
            box(0.06, 0.3, 0.3, (x, 0.02, 0.24), H, parent=head, bevel=0.02)
        box(0.36, 0.06, 0.08, (0, -0.15, 0.35), H, parent=head, bevel=0.015)


def build_extras(j, extras, outfit_has_tie, c):
    h = j["head"]
    Y = -0.172
    if "sunglasses" in extras:
        box(0.34, 0.03, 0.085, (0, Y, 0.245), "#0c0c10", parent=h, bevel=0.012, rough=0.15, metal=0.3)
        for x in (-0.18, 0.18):
            box(0.02, 0.2, 0.02, (x, -0.07, 0.26), "#0c0c10", parent=h, bevel=0)
    if "glasses" in extras:
        G = "#1d1f24"
        for x in (-0.085, 0.085):
            box(0.1, 0.015, 0.015, (x, Y, 0.29), G, parent=h, bevel=0)
            box(0.1, 0.015, 0.015, (x, Y, 0.2), G, parent=h, bevel=0)
            box(0.015, 0.015, 0.1, (x - 0.05, Y, 0.245), G, parent=h, bevel=0)
            box(0.015, 0.015, 0.1, (x + 0.05, Y, 0.245), G, parent=h, bevel=0)
            box(0.085, 0.005, 0.085, (x, Y + 0.004, 0.245), "#cfe8ff", parent=h, bevel=0, alpha=0.25, rough=0.05)
        box(0.05, 0.015, 0.015, (0, Y, 0.27), G, parent=h, bevel=0)
        for x in (-0.18, 0.18):
            box(0.015, 0.2, 0.015, (x, -0.07, 0.27), G, parent=h, bevel=0)
    if "headset" in extras:
        K = "#22252c"
        box(0.42, 0.05, 0.04, (0, 0.0, 0.47), K, parent=h, bevel=0.01)
        for x in (-0.205, 0.205):
            box(0.04, 0.05, 0.2, (x, 0.0, 0.37), K, parent=h, bevel=0.01)
            cyl(0.075, 0.05, (x, 0.0, 0.22), K, parent=h, verts=14, rot=(0, R(90), 0))
        b = box(0.02, 0.2, 0.02, (0.19, -0.1, 0.12), K, parent=h, bevel=0, rot=(0, 0, R(30)))
        ball(0.022, (0.14, -0.19, 0.12), "#3a3d45", parent=h, seg=8)
    if "tie" in extras and not outfit_has_tie:
        t = j["torso"]
        box(0.07, 0.012, 0.4, (0, -0.142, 0.36), "#8b1e2d", parent=t, bevel=0.004)
        box(0.09, 0.014, 0.06, (0, -0.143, 0.57), "#8b1e2d", parent=t, bevel=0.004)


def person(who, outfit, extras, face, sleeping=False):
    """The blocky jointed character (as in pov_shots.py), faces -y. Returns its joints."""
    P = WHO.get(who, WHO["extra1"])
    c = outfit_colors(outfit, P["idx"], P["skin"])
    SKIN = P["skin"]
    root = empty(name=who)
    body = empty(parent=root, name="body")
    j = {"root": root, "body": body, "sh_z": 0.56}
    hip_z = 0.86
    for side, x in (("l", -0.11), ("r", 0.11)):
        hip = empty((x, 0, hip_z), parent=body, name=f"hip_{side}")
        box(0.17, 0.19, 0.44, (0, 0, -0.22), c["pants"], parent=hip)
        if c["coat"]:
            box(0.2, 0.22, 0.34, (x * 0.25, 0, -0.16), c["coat"], parent=hip, rough=0.7)
        if c["stripes"]:
            box(0.02, 0.005, 0.42, (0, -0.097, -0.22), c["stripes"], parent=hip, bevel=0)
        knee = empty((0, 0, -0.44), parent=hip, name=f"knee_{side}")
        box(0.15, 0.17, 0.42, (0, 0, -0.21), c["pants"], parent=knee)
        box(0.17, 0.3, 0.09, (0, -0.06, -0.45), P["shoe"], parent=knee)
        j[f"hip_{side}"], j[f"knee_{side}"] = hip, knee
    torso = empty((0, 0, hip_z), parent=body, name="torso")
    j["torso"] = torso
    box(0.48, 0.27, 0.62, (0, 0, 0.31), c["shirt"], parent=torso)
    if c["vest"]:
        box(0.5, 0.29, 0.52, (0, 0, 0.29), c["vest"], parent=torso, rough=0.95)
        box(0.05, 0.012, 0.36, (0.07, -0.15, 0.36), "#d8d8d8", parent=torso, bevel=0)
    if c["jacket"]:
        for x in (-0.165, 0.165):
            box(0.17, 0.29, 0.62, (x, 0, 0.31), c["jacket"], parent=torso, rough=0.7)
        box(0.5, 0.1, 0.62, (0, 0.1, 0.31), c["jacket"], parent=torso, rough=0.7)
        for x in (-0.1, 0.1):
            box(0.05, 0.012, 0.22, (x, -0.148, 0.48), c["jacket"], parent=torso, bevel=0, rot=(0, R(-25 if x > 0 else 25), 0))
    if c["coat"]:
        for x in (-0.16, 0.16):
            box(0.18, 0.29, 0.64, (x, 0, 0.31), c["coat"], parent=torso, rough=0.7)
        box(0.5, 0.1, 0.64, (0, 0.1, 0.31), c["coat"], parent=torso, rough=0.7)
        box(0.06, 0.012, 0.05, (0.17, -0.15, 0.4), "#2f5aa8", parent=torso, bevel=0)  # pen in the pocket
    if c["hood"]:
        box(0.38, 0.14, 0.14, (0, 0.1, 0.62), c["hood"], parent=torso, bevel=0.04)
        box(0.3, 0.012, 0.13, (0, -0.14, 0.13), c["hood"], parent=torso, bevel=0.005, rough=1.0)
        box(0.3, 0.004, 0.006, (0, -0.147, 0.19), _darker(c["hood"], 0.7), parent=torso, bevel=0)
        for x in (-0.05, 0.05):
            box(0.014, 0.012, 0.16, (x, -0.142, 0.5), "#f4f4f2", parent=torso, bevel=0)
    if c["stripes"]:
        for x in (-0.15, -0.05, 0.05, 0.15):
            box(0.025, 0.005, 0.6, (x, -0.137, 0.31), c["stripes"], parent=torso, bevel=0)
        for x in (0.0,):
            for z in (0.15, 0.3, 0.45):
                box(0.025, 0.008, 0.025, (x, -0.14, z), "#ffffff", parent=torso, bevel=0)
    if c["collar"]:
        for x in (-0.07, 0.07):
            box(0.1, 0.02, 0.06, (x, -0.13, 0.6), "#ffffff" if not c["stripes"] else c["shirt"], parent=torso, bevel=0.004, rot=(0, R(30 if x > 0 else -30), 0))
    if c["tie"]:
        box(0.07, 0.012, 0.4, (0, -0.142, 0.36), c["tie"], parent=torso, bevel=0.004)
        box(0.09, 0.014, 0.06, (0, -0.143, 0.57), c["tie"], parent=torso, bevel=0.004)
    for side, x in (("l", -0.31), ("r", 0.31)):
        sh = empty((x, 0, 0.56), parent=torso, name=f"shoulder_{side}")
        if c["short"]:
            box(0.15, 0.16, 0.16, (0, 0, -0.07), c["sleeve"], parent=sh)
            box(0.12, 0.13, 0.2, (0, 0, -0.24), SKIN, parent=sh)
        else:
            box(0.13, 0.14, 0.34, (0, 0, -0.17), c["sleeve"], parent=sh)
        el = empty((0, 0, -0.34), parent=sh, name=f"elbow_{side}")
        box(0.12, 0.13, 0.3, (0, 0, -0.15), c["forearm"], parent=el)
        box(0.11, 0.12, 0.11, (0, 0, -0.35), SKIN, parent=el)
        j[f"shoulder_{side}"], j[f"elbow_{side}"] = sh, el
    neck = empty((0, 0, 0.64), parent=torso, name="neck")
    box(0.11, 0.11, 0.08, (0, 0, 0.03), SKIN, parent=neck)
    head = empty((0, 0, 0.07), parent=neck, name="head")
    box(0.36, 0.32, 0.38, (0, 0, 0.2), SKIN, parent=head, bevel=0.03)
    for x in (-0.19, 0.19):
        box(0.03, 0.07, 0.09, (x, 0.0, 0.22), SKIN, parent=head, bevel=0.01)  # ears
    j["head"], j["neck"] = head, neck
    build_hair(head, P)
    box(0.05, 0.05, 0.07, (0, -0.175, 0.18), _darker(SKIN), parent=head, bevel=0.01)
    build_face(j, face, P, extras or [], sleeping)
    build_extras(j, extras or [], bool(c["tie"]), c)
    return j


def _darker(h, f=0.85):
    h = h.lstrip("#")
    return "#" + "".join(f"{int(int(h[i:i + 2], 16) * f):02x}" for i in (0, 2, 4))


# ---------------------------------------------------------------- arms (two-bone IK in the torso's space)
L1, L2 = 0.34, 0.35


def ik(j, side, target, pole=None):
    sgn = -1 if side == "l" else 1
    S = Vector((0.31 * sgn, 0, j["sh_z"]))
    v = Vector(target) - S
    d = max(0.15, min(v.length, (L1 + L2) * 0.985))
    ci = (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)
    b = math.pi - math.acos(max(-1.0, min(1.0, ci)))
    H0 = Vector((0, -L2 * math.sin(b), -L1 - L2 * math.cos(b)))
    a1 = H0.normalized()
    up = Vector((0, 1, 0))
    a2 = (up - up.dot(a1) * a1).normalized()
    a3 = a1.cross(a2)
    p = Vector(pole or (0.45 * sgn, 0.6, -0.7))
    b1 = v.normalized()
    b2 = p - p.dot(b1) * b1
    if b2.length < 1e-4:
        b2 = Vector((0, 1, 0)) - Vector((0, 1, 0)).dot(b1) * b1
    b2.normalize()
    b3 = b1.cross(b2)
    A = Matrix((a1, a2, a3)).transposed()
    B = Matrix((b1, b2, b3)).transposed()
    Rm = B @ A.transposed()
    return Rm.to_euler("XYZ"), Euler((-b, 0, 0))


def arm(j, side, target, pole=None, frame=None):
    e1, e2 = ik(j, side, target, pole)
    sh, el = j[f"shoulder_{side}"], j[f"elbow_{side}"]
    sh.rotation_euler = e1
    el.rotation_euler = e2
    if frame is not None:
        sh.keyframe_insert("rotation_euler", frame=frame)
        el.keyframe_insert("rotation_euler", frame=frame)


def rest_arms(j, seated):
    if seated:
        arm(j, "l", (-0.18, -0.34, 0.12), (-0.4, 0.6, -0.4))
        arm(j, "r", (0.18, -0.34, 0.12), (0.4, 0.6, -0.4))
    else:
        arm(j, "l", (-0.36, -0.03, -0.1), (-0.3, 1, -0.1))
        arm(j, "r", (0.36, -0.03, -0.1), (0.3, 1, -0.1))


def sit_legs(j, seat_z):
    j["body"].location = (0, 0, seat_z + 0.09 - 0.86)
    for s in ("l", "r"):
        j[f"hip_{s}"].rotation_euler = (R(-90), 0, 0)
        j[f"knee_{s}"].rotation_euler = (R(90), 0, 0)


def to_local(c, world):
    """World point -> the character's torso space (ignores small torso sway)."""
    rot = c["rot"]
    d = Vector(world) - Vector((c["x"], c["y"], 0))
    x = d.x * math.cos(-R(rot)) - d.y * math.sin(-R(rot))
    y = d.x * math.sin(-R(rot)) + d.y * math.cos(-R(rot))
    return Vector((x, y, d.z - c["torso_z"]))


def idle(j, frames, seed=1, look=0.0, pitch=0.0):
    random.seed(seed)
    for f in range(1, frames + 1, 6):
        t = f / FPS
        key(j["torso"], f, rotation_euler=(R(1.2 * math.sin(t * 1.6 + seed)), 0, 0))
        key(j["head"], f, rotation_euler=(R(pitch + 2 * math.sin(t * 0.9)), 0, R(look + 6 * math.sin(t * 0.7 + seed))))


def blinks(j, frames, seed=1):
    eyes = j.get("eyes") or []
    if not eyes:
        return
    random.seed(seed * 7 + 3)
    f = 8 + int(random.random() * 30)
    while f < frames - 4:
        for e in eyes:
            key(e, f - 2, scale=(1, 1, 1))
            key(e, f, scale=(1, 1, 0.12))
            key(e, f + 2, scale=(1, 1, 1))
        f += int(FPS * (2.2 + random.random() * 1.8))


# ================================================================ props
def prop_mug(p, steam=False, color="#ffffff"):
    cyl(0.055, 0.11, (p[0], p[1], p[2] + 0.055), color, verts=12, rough=0.4)
    cyl(0.047, 0.005, (p[0], p[1], p[2] + 0.106), "#4a2c1d", verts=12, rough=0.2)
    box(0.02, 0.05, 0.06, (p[0] + 0.065, p[1], p[2] + 0.06), color, bevel=0.008)
    if steam:
        for i in range(4):
            o = ball(0.022 + i * 0.006, (p[0], p[1], p[2] + 0.16 + i * 0.06), "#ffffff", seg=6, alpha=0.35, emit=0.3)
            for f in range(1, CTX.frames + 1, 10):
                key(o, f, location=(p[0] + 0.02 * math.sin(f * 0.08 + i), p[1], p[2] + 0.16 + ((f * 0.004 + i * 0.07) % 0.3)))


def prop_coffee_bag(p):
    box(0.18, 0.1, 0.28, (p[0], p[1], p[2] + 0.14), "#7b4a2a", bevel=0.03)
    box(0.13, 0.01, 0.1, (p[0], p[1] - 0.051, p[2] + 0.15), "#f2e6c9", bevel=0.003)
    random.seed(3)
    for i in range(14):
        ball(0.014, (p[0] - 0.2 + random.random() * 0.12, p[1] - 0.1 + random.random() * 0.12, p[2] + 0.01), "#4a2a17", seg=6)


def prop_pizza(p):
    box(0.44, 0.44, 0.04, (p[0], p[1], p[2] + 0.02), "#c58b4b", bevel=0.005)
    box(0.44, 0.04, 0.3, (p[0], p[1] + 0.24, p[2] + 0.15), "#c58b4b", bevel=0.005, rot=(R(-15), 0, 0))
    cyl(0.19, 0.02, (p[0], p[1], p[2] + 0.05), "#f2b84b", verts=18)
    cyl(0.17, 0.012, (p[0], p[1], p[2] + 0.06), "#e8823a", verts=18)
    for i in range(7):
        cyl(0.025, 0.012, (p[0] + 0.1 * math.cos(i * 0.9), p[1] + 0.1 * math.sin(i * 0.9), p[2] + 0.068), "#c0392b", verts=8)


def prop_coin_flat(p):
    for i in range(3):
        cyl(0.035, 0.008, (p[0] + i * 0.02, p[1], p[2] + 0.004 + i * 0.008), "#e9c46a", verts=16, metal=1.0, rough=0.25)


def prop_coin_flip(c):
    """A coin flipping up in front of the character."""
    x0, y0 = c["x"] + math.sin(R(c["rot"])) * 0.45 + 0.1, c["y"] - math.cos(R(c["rot"])) * 0.45
    z0 = c["torso_z"] + 0.35
    coin = cyl(0.06, 0.01, (x0, y0, z0), "#e9c46a", verts=24, metal=1.0, rough=0.25)
    N = CTX.frames
    for f in range(1, N + 1, 2):
        u = (f % 40) / 40.0
        key(coin, f, location=(x0, y0, z0 + 0.5 * math.sin(math.pi * u)), rotation_euler=(f * 0.45, 0, 0))


def prop_cards(p):
    for i in range(5):
        box(0.09, 0.13, 0.004, (p[0] - 0.1 + i * 0.05, p[1], p[2] + 0.003 + i * 0.001), "#fafafa", bevel=0, rot=(0, 0, R(-20 + i * 10)))
        box(0.022, 0.022, 0.002, (p[0] - 0.1 + i * 0.05, p[1] - 0.03, p[2] + 0.007 + i * 0.001), "#d62828" if i % 2 else "#111111", bevel=0, rot=(0, 0, R(-20 + i * 10)))


def prop_chips(p):
    for k, c in enumerate(("#d62828", "#2f5aa8", "#111111")):
        for h in range(4 + k * 2):
            cyl(0.035, 0.012, (p[0] - 0.09 + k * 0.09, p[1], p[2] + 0.007 + h * 0.013), c, verts=14)
            if h % 2 == 0:
                cyl(0.036, 0.004, (p[0] - 0.09 + k * 0.09, p[1], p[2] + 0.007 + h * 0.013), "#ffffff", verts=14)


def prop_laptop(p, face_rot=0.0):
    e = empty(p, rot=(0, 0, R(face_rot)))
    box(0.42, 0.3, 0.02, (0, 0, 0.01), "#b9bec7", parent=e, bevel=0.005, metal=0.6, rough=0.3)
    lid = empty((0, 0.15, 0.02), parent=e, rot=(R(-12), 0, 0))
    box(0.42, 0.015, 0.29, (0, 0, 0.145), "#b9bec7", parent=lid, bevel=0.005, metal=0.6, rough=0.3)
    box(0.38, 0.003, 0.25, (0, -0.009, 0.145), "#3a6fb5", parent=lid, emit=1.6, bevel=0)
    box(0.34, 0.16, 0.003, (0, -0.02, 0.021), "#2b2e36", parent=e, bevel=0)
    box(0.08, 0.004, 0.08, (0, 0.009, 0.15), "#dfe3e8", parent=lid, bevel=0)  # a plain round-ish badge on the back, no logo
    return e


def prop_phone_flat(p):
    box(0.08, 0.16, 0.012, (p[0], p[1], p[2] + 0.006), "#22252c", bevel=0.006, rot=(0, 0, R(15)))
    box(0.07, 0.14, 0.002, (p[0], p[1], p[2] + 0.013), "#4a8fe0", emit=1.2, bevel=0, rot=(0, 0, R(15)))


def prop_papers(p):
    random.seed(9)
    for i in range(6):
        box(0.21, 0.29, 0.004, (p[0] + random.random() * 0.03, p[1] + random.random() * 0.03, p[2] + 0.002 + i * 0.005), "#f8f8f4", bevel=0, rot=(0, 0, R(random.random() * 14 - 7)))
    for k in range(3):
        box(0.15, 0.006, 0.004, (p[0], p[1] - 0.08 + k * 0.03, p[2] + 0.036), "#7a7f8a", bevel=0)
    box(0.21, 0.29, 0.004, (p[0] + 0.22, p[1] - 0.05, p[2] + 0.002), "#f8f8f4", bevel=0, rot=(0, 0, R(25)))


def prop_money(p):
    for k in range(3):
        for h in range(3 - (k == 2)):
            box(0.16, 0.07, 0.035, (p[0] - 0.1 + k * 0.1, p[1], p[2] + 0.018 + h * 0.036), "#5fae6a", bevel=0.003)
            box(0.03, 0.072, 0.037, (p[0] - 0.1 + k * 0.1, p[1], p[2] + 0.018 + h * 0.036), "#e9dfb4", bevel=0)


def prop_trophy(p, parent=None):
    G = dict(metal=1.0, rough=0.25)
    e = empty(p, parent=parent)
    box(0.16, 0.16, 0.05, (0, 0, 0.025), "#3a2a20", parent=e, bevel=0.01)
    cyl(0.03, 0.1, (0, 0, 0.1), "#e9c46a", parent=e, verts=10, **G)
    cyl(0.1, 0.16, (0, 0, 0.23), "#e9c46a", parent=e, verts=14, r2=0.06, **G)
    for x in (-0.12, 0.12):
        cyl(0.04, 0.012, (x, 0, 0.26), "#e9c46a", parent=e, verts=10, rot=(R(90), 0, 0), **G)
    return e


def prop_briefcase(p, parent=None, rot=0.0):
    e = empty(p, parent=parent, rot=(0, 0, R(rot)))
    box(0.42, 0.11, 0.3, (0, 0, 0.15), "#5a3a22", parent=e, bevel=0.02)
    box(0.12, 0.03, 0.05, (0, 0, 0.32), "#3a2414", parent=e, bevel=0.005)
    for x in (-0.12, 0.12):
        box(0.04, 0.115, 0.03, (x, 0, 0.27), "#d8b55a", parent=e, bevel=0.003, metal=0.8)
    return e


def prop_calculator(p):
    box(0.12, 0.18, 0.02, (p[0], p[1], p[2] + 0.01), "#3a3d45", bevel=0.006, rot=(0, 0, R(8)))
    box(0.1, 0.04, 0.003, (p[0] - 0.004, p[1] + 0.06, p[2] + 0.021), "#b7d8a0", emit=0.6, bevel=0, rot=(0, 0, R(8)))
    keys = []
    for r in range(4):
        for k in range(4):
            dx, dy = -0.036 + k * 0.024, 0.02 - r * 0.026
            a = R(8)
            keys.append((0.016, 0.016, 0.006, (p[0] + dx * math.cos(a) - dy * math.sin(a), p[1] + dx * math.sin(a) + dy * math.cos(a), p[2] + 0.022)))
    multi_box(keys, "#e8e8e8")


def prop_books(p):
    cols = ["#c0392b", "#2f5aa8", "#e0b040", "#3f8f4f"]
    for i, c in enumerate(cols):
        box(0.24 - i * 0.015, 0.17, 0.045, (p[0], p[1], p[2] + 0.023 + i * 0.046), c, bevel=0.005, rot=(0, 0, R(i * 7 - 10)))
        box(0.22 - i * 0.015, 0.16, 0.038, (p[0] + 0.006, p[1], p[2] + 0.023 + i * 0.046), "#f4efe6", bevel=0, rot=(0, 0, R(i * 7 - 10)))


def prop_pen(p):
    cyl(0.007, 0.15, (p[0], p[1], p[2] + 0.008), "#2f5aa8", verts=8, rot=(0, R(90), R(30)))


def prop_note(p, body, big=True):
    s = 0.26 if big else 0.16
    box(s, s, 0.004, (p[0], p[1], p[2] + 0.002), "#ffe066", bevel=0.001, rot=(0, 0, R(-4)))
    if body:
        text(wrap(body, 10), (p[0], p[1], p[2] + 0.006), 0.04, "#2a1a10", rot=(0, 0, R(-4)), kind="hand", fit=(s * 0.86, s * 0.86))


# ---------------------------------------------------------------- boards
def draw_board(b, body, chart=False, down=False):
    """Writes body (or a default) on the set's board b = {kind, x, z, w, h, y}."""
    kind, x, z, w, h, y = b["kind"], b["x"], b["z"], b["w"], b["h"], b["y"]
    if kind == "screen":
        if b.get("title"):
            text("Q3 REVIEW" if body and not chart else "Q3 REVIEW  |  40", (x - w / 2 + 0.06, y - 0.005, z + h / 2 + 0.03), 0.07, "#ffffff", kind="sans", emit=1.5, align="LEFT", fit=(w * 0.9, 0.1))
        if chart or not body:
            screen_chart(x, y, z - (0.12 if body else 0), w * 0.8, h * (0.55 if body else 0.8), down=down, seed=5)
        if body and not b.get("title"):
            text(wrap(body, 16), (x, y - 0.005, z + h * 0.3 if chart else z + h * 0.12), 0.5, "#ffffff", kind="sans", emit=2.0, fit=(w * 0.9, h * (0.32 if chart else 0.7)))
        elif body and b.get("title") and not chart:
            text(wrap(body, 14), (x, y - 0.005, z - 0.05), 0.5, "#0d2a52", kind="sans", emit=0.6, fit=(w * 0.9, h * 0.7))
    elif kind == "chalk":
        text(wrap(body or "a^2 + b^2 = c^2", 16), (x, y, z + h * 0.1), 0.55, "#f2f2ee", kind="chalk", emit=0.25, fit=(w * 0.9, h * 0.8))
    elif kind == "white":
        text(wrap(body or "P(win) = ?", 16), (x, y, z + h * 0.1), 0.55, "#1d3c8f", kind="hand", emit=0.1, fit=(w * 0.88, h * 0.8))
        if not body:
            pass
    elif kind == "menu":
        text(body or "MENU", (x, y, z + h * 0.26), 0.4, "#ffd43b", kind="chalk", emit=0.3, fit=(w * 0.9, h * 0.34))
        text("LATTE      4\nFLAT WHITE   5\nTEA      3", (x, y, z - h * 0.18), 0.11, "#f2f2ee", kind="chalk", emit=0.2, fit=(w * 0.7, h * 0.5))
    elif kind == "sign":
        pass  # the street's shop signs are drawn by the set


def mount_board(kind, body, chart=False, down=False):
    """A board, screen or sign for a set that has none (or a second one)."""
    S = CTX.set
    if S["outdoor"]:
        if kind in ("white", "chalk"):
            e = empty((-0.95, 0.35, 0.14), rot=(0, 0, R(8)))
            for sgn in (-1, 1):
                box(0.7, 0.04, 1.0, (0, sgn * 0.12, 0.48), "#7a5233", parent=e, bevel=0.01, rot=(R(sgn * 12), 0, 0))
            box(0.62, 0.02, 0.86, (0, -0.15, 0.5), "#24372e" if kind == "chalk" else "#fbfcfd", parent=e, bevel=0, rot=(R(-12), 0, 0))
            text(wrap(body or "OPEN", 8), (0, -0.165, 0.5), 0.12, "#f2f2ee" if kind == "chalk" else "#1d3c8f", parent=e, rot=(R(90 - 12), 0, 0), kind="chalk" if kind == "chalk" else "hand", fit=(0.54, 0.72))
            return dict(kind=kind, x=-0.95, z=0.65, w=0.6, h=0.8, y=0.2)
        box(3.2, 0.12, 1.6, (0, 2.5, 4.9), "#111318", bevel=0.01)
        b = dict(kind="screen", x=0, z=4.9, w=3.0, h=1.4, y=2.43, title=False)
        box(3.0, 0.02, 1.4, (0, 2.445, 4.9), "#0d1626", emit=1.0, bevel=0)
        draw_board(b, body, chart=chart, down=down)
        return b
    x, z, wmax = S["wall"]
    w = max(1.0, min(1.9, wmax or 1.9))
    h = w * 0.58
    if kind == "screen":
        box(w + 0.1, 0.06, h + 0.1, (x, 2.46, z), "#15171c", bevel=0.01)
        box(w, 0.02, h, (x, 2.425, z), "#0d1626", emit=1.0, bevel=0)
        b = dict(kind="screen", x=x, z=z, w=w * 0.95, h=h * 0.9, y=2.41, title=False)
    elif kind == "chalk":
        box(w + 0.1, 0.06, h + 0.1, (x, 2.48, z), "#7a5233", bevel=0.02)
        box(w, 0.05, h, (x, 2.45, z), "#24372e", bevel=0.01, rough=0.95)
        b = dict(kind="chalk", x=x, z=z, w=w * 0.95, h=h * 0.9, y=2.42)
    else:
        box(w + 0.08, 0.05, h + 0.08, (x, 2.48, z), "#c4c9cf", bevel=0.02, metal=0.5, rough=0.4)
        box(w, 0.03, h, (x, 2.45, z), "#fbfcfd", bevel=0.005, rough=0.25)
        b = dict(kind="white", x=x, z=z, w=w * 0.95, h=h * 0.9, y=2.43)
    draw_board(b, body, chart=chart, down=down)
    return b


# ================================================================ placing characters
SEATED_POSES = ("sit", "type")
STANDING_ONLY = ("stand", "walk", "celebrate", "present")


def place(c, occ):
    S = CTX.set
    spot = S["spots"].get(c["at"]) or S["spots"]["center"]
    pose = c["pose"]
    k = occ.get(c["at"], 0)
    occ[c["at"]] = k + 1
    lying = pose == "sleep" and S.get("bed") is not None
    seated = (pose in SEATED_POSES or pose == "sleep" or (spot["prefer"] == "sit" and pose not in STANDING_ONLY)) and not lying
    c["seated"], c["lying"] = seated, lying
    c["desk_z"] = spot.get("desk_z")
    c["keyboard"] = spot.get("keyboard")
    chair_needed = None
    if lying:
        bed = S["bed"]
        c["x"], c["y"], c["rot"] = bed["x"] + (0.35 if k % 2 else -0.0) * (1 if k else 0) - (0.25 if k else 0), (bed["y0"] + bed["y1"]) / 2, 0
        c["seat_z"] = bed["top"]
    elif seated:
        if spot.get("sit"):
            x, y, rot, seat = spot["sit"]
            if pose == "type" and spot.get("type"):
                x, y, rot, seat = spot["type"]
            if not spot["built"]:
                chair_needed = (spot["chair"] or "plain", seat)
        else:
            x, y, rot = spot["stand"]
            seat = 0.47
            chair_needed = ("plain", seat)
            c["desk_z"] = None
        if k:
            off = 0.75 * (1 if k % 2 else -1) * ((k + 1) // 2)
            x += off * math.cos(R(rot))
            y += off * math.sin(R(rot))
            if not spot["bench"]:
                chair_needed = (spot["chair"] or "plain", seat)
                c["desk_z"] = c["desk_z"] if spot["sit"] else None
        c["x"], c["y"], c["rot"], c["seat_z"] = x, y, rot, seat
    else:
        x, y, rot = spot["stand"] if spot.get("stand") else spot["sit"][:3]
        if k:
            off = 0.7 * (1 if k % 2 else -1) * ((k + 1) // 2)
            x += off * math.cos(R(rot))
            y += off * math.sin(R(rot))
        c["x"], c["y"], c["rot"] = x, y, rot
        c["seat_z"] = None
    c["chair"] = chair_needed
    c["torso_z"] = (c["seat_z"] + 0.09) if seated else 0.86


def converse(chars):
    """Standing characters turn a little towards the others."""
    if len(chars) < 2:
        return
    for c in chars:
        if c["seated"] or c["lying"] or c["pose"] == "walk" or abs(((c["rot"] + 180) % 360) - 180) > 60:
            continue
        others = [o for o in chars if o is not c]
        ox = sum(o["x"] for o in others) / len(others)
        dx = ox - c["x"]
        c["rot"] += max(-28, min(28, dx * 22))


def build_character(c, frames, seed):
    pose, face = c["pose"], c["face"]
    j = person(c["who"], c["outfit"], c.get("extras") or [], face, sleeping=(pose == "sleep"))
    c["j"] = j
    root = j["root"]
    root.location = (c["x"], c["y"], 0)
    root.rotation_euler = (0, 0, R(c["rot"]))
    if c["chair"]:
        kind, seat = c["chair"]
        chair(c["x"], c["y"], c["rot"], seat, kind=kind)
    if c["lying"]:
        bed = CTX.set["bed"]
        tilt = -72
        root.rotation_euler = (R(tilt), 0, 0)
        hip = Vector((0, 0.86 * math.sin(R(-tilt)), 0.86 * math.cos(R(-tilt))))
        root.location = (c["x"], bed["y0"] + 1.05 - hip.y, bed["top"] + 0.12 - hip.z)
        arm(j, "l", (-0.33, -0.05, -0.05), (-0.3, 1, 0))
        arm(j, "r", (0.33, -0.05, -0.05), (0.3, 1, 0))
        # blanket over the legs and body
        box(1.25, 1.45, 0.16, (bed["x"], bed["y0"] + 0.72, bed["top"] + 0.2), "#5f8fd6", bevel=0.05)
        box(1.25, 0.18, 0.1, (bed["x"], bed["y0"] + 1.45, bed["top"] + 0.24), "#f4f1ea", bevel=0.04)
        for f in range(1, frames + 1, 8):
            key(j["torso"], f, rotation_euler=(R(1.5 * math.sin(f / FPS * 1.2)), 0, 0))
        zzz(c, frames, head_world=(c["x"] + 0.25, bed["y0"] + 1.9, bed["top"] + 0.6))
        return j
    if c["seated"]:
        sit_legs(j, c["seat_z"])
    look, pitch = 0.0, 0.0
    sgn_side = 1
    if pose in ("stand", "sit"):
        rest_arms(j, c["seated"])
    elif pose == "point":
        tgt = c.get("point_at")
        if tgt is None:
            lt = Vector((0.25, -1.0, 0.25))
        else:
            lt = to_local(c, tgt)
            lt.z -= j["sh_z"]
        d = lt.normalized()
        arm(j, "r", Vector((0.31, 0, j["sh_z"])) + d * 0.67, (0.5, 0.5, -1))
        arm(j, "l", (-0.36, -0.03, -0.1) if not c["seated"] else (-0.18, -0.34, 0.12), (-0.3, 1, -0.1))
    elif pose == "shrug":
        j["sh_z"] = 0.6
        for s, sg in (("l", -1), ("r", 1)):
            j[f"shoulder_{s}"].location.z = 0.6
            arm(j, s, (sg * 0.56, -0.22, 0.2), (sg * 0.2, 0.7, -1))
        look, pitch = 0, -4
        j["neck"].rotation_euler = (0, R(9), 0)
    elif pose == "facepalm":
        j["neck"].rotation_euler = (R(16), 0, 0)
        arm(j, "r", (0.04, -0.3, 0.84), (0.8, 0.1, -0.8))
        if c["seated"]:
            arm(j, "l", (-0.18, -0.34, 0.12), (-0.4, 0.6, -0.4))
        else:
            arm(j, "l", (-0.36, -0.03, -0.1), (-0.3, 1, -0.1))
    elif pose == "celebrate":
        for f in range(1, frames + 1, 4):
            u = math.sin(f / FPS * 2 * math.pi * 1.3)
            arm(j, "l", (-0.5, -0.12, 1.12 + 0.08 * u), (-1, 0.3, -0.3), frame=f)
            arm(j, "r", (0.5, -0.12, 1.12 + 0.08 * u), (1, 0.3, -0.3), frame=f)
            if not c["seated"]:
                key(j["body"], f, location=(0, 0, 0.05 * max(0, u)))
        pitch = -8
        confetti(c, frames)
    elif pose == "type":
        dz = c.get("desk_z")
        if dz:
            kz = dz + 0.03 - c["torso_z"]
            ky = -0.42
        else:
            kz, ky = 0.14, -0.33
        for f in range(1, frames + 1, 3):
            r1 = 0.015 * math.sin(f * 1.7)
            r2 = 0.015 * math.sin(f * 2.3 + 1)
            arm(j, "l", (-0.14, ky + r1, kz + abs(r1)), (-0.5, 0.6, -0.5), frame=f)
            arm(j, "r", (0.14, ky + r2, kz + abs(r2)), (0.5, 0.6, -0.5), frame=f)
        pitch = 8
        if not c.get("keyboard"):
            # a laptop in front of them (on the desk, or on the lap)
            fx, fy = math.sin(R(c["rot"])), -math.cos(R(c["rot"]))
            if dz:
                prop_laptop((c["x"] + fx * 0.5, c["y"] + fy * 0.5, dz), c["rot"] + 180)
            else:
                prop_laptop((c["x"] + fx * 0.38, c["y"] + fy * 0.38, c["torso_z"] + 0.1), c["rot"] + 180)
    elif pose == "think":
        arm(j, "r", (0.05, -0.25, 0.69), (0.6, 0.2, -1))
        arm(j, "l", (0.1, -0.24, 0.3), (-0.6, 0.3, -1))
        j["neck"].rotation_euler = (R(-6), R(-6), 0)
        look = 10
    elif pose == "phone":
        arm(j, "r", (0.07, -0.36, 0.56), (0.6, 0.3, -1))
        arm(j, "l", (-0.03, -0.35, 0.5), (-0.6, 0.3, -1))
        j["neck"].rotation_euler = (R(22), 0, 0)
        c["held"] = c.get("held") or []
        c["held"].append("phone-hand")
    elif pose == "sleep":  # asleep in a chair, slumped forward on the arms
        j["torso"].rotation_euler = (R(34), 0, 0)
        arm(j, "l", (0.12, -0.42, 0.42), (-0.5, 0.2, -1))
        arm(j, "r", (-0.12, -0.42, 0.38), (0.5, 0.2, -1))
        j["neck"].rotation_euler = (R(30), 0, R(25))
        zzz(c, frames)
    elif pose == "walk":
        dirx = 1 if c["x"] <= 0.3 else -1
        root.rotation_euler = (0, 0, R(c["rot"] + dirx * 55))
        for f in range(1, frames + 1, 2):
            t = f / FPS
            ph = t * 2 * math.pi * 0.9
            key(j["hip_l"], f, rotation_euler=(R(25 * math.sin(ph)), 0, 0))
            key(j["hip_r"], f, rotation_euler=(R(-25 * math.sin(ph)), 0, 0))
            key(j["knee_l"], f, rotation_euler=(R(max(0, 30 * math.sin(ph + 1.6))), 0, 0))
            key(j["knee_r"], f, rotation_euler=(R(max(0, -30 * math.sin(ph + 1.6))), 0, 0))
            key(j["shoulder_l"], f, rotation_euler=(R(-22 * math.sin(ph)), R(6), 0))
            key(j["shoulder_r"], f, rotation_euler=(R(22 * math.sin(ph)), R(-6), 0))
            key(j["elbow_l"], f, rotation_euler=(R(-18), 0, 0))
            key(j["elbow_r"], f, rotation_euler=(R(-18), 0, 0))
            u = (f - 1) / max(1, frames - 1)
            key(root, f, location=(c["x"] + dirx * (-0.35 + 0.7 * u) * 0.9, c["y"] - 0.2 * u, 0.025 * abs(math.sin(ph))))
    elif pose == "present":
        b = CTX.board
        side = 1
        if b is not None:
            side = 1 if to_local(c, (b["x"], b["y"], b["z"])).x > 0 else -1
        s = "r" if side > 0 else "l"
        o = "l" if side > 0 else "r"
        for f in range(1, frames + 1, 6):
            u = math.sin(f / FPS * 1.4)
            arm(j, s, (side * 0.66, -0.2 + 0.03 * u, 0.6 + 0.04 * u), (side * 0.4, 0.5, -1), frame=f)
        if c["seated"]:
            arm(j, o, (-side * 0.18, -0.34, 0.12), (-side * 0.4, 0.6, -0.4))
        else:
            arm(j, o, (-side * 0.36, -0.03, -0.1), (-side * 0.3, 1, -0.1))
        look = side * 14
    if pose != "walk":
        idle(j, frames, seed=seed, look=look, pitch=pitch)
    if pose != "sleep":
        blinks(j, frames, seed)
    return j


def zzz(c, frames, head_world=None):
    hx, hy, hz = head_world or (c["x"] + 0.2, c["y"] - 0.2, c["torso_z"] + 0.85)
    for i in range(3):
        t = text("Z", (hx, hy, hz), 0.12 + i * 0.04, "#ffffff", kind="black", emit=1.5)
        for f in range(1, frames + 1, 6):
            u = ((f / FPS) * 0.5 + i / 3.0) % 1.0
            key(t, f, location=(hx + 0.15 * u + 0.05 * math.sin(f * 0.1), hy, hz + 0.1 + 0.6 * u), scale=(0.4 + u, 0.4 + u, 0.4 + u))


def confetti(c, frames):
    random.seed(17)
    cols = ["#ffd43b", "#ff6b6b", "#4dabf7", "#51cf66"]
    for i in range(26):
        o = box(0.04, 0.004, 0.025, (0, 0, 0), cols[i % 4], bevel=0, emit=0.4)
        x0 = c["x"] + (random.random() - 0.5) * 1.4
        y0 = c["y"] - 0.3 - random.random() * 0.6
        sp_ = 0.35 + random.random() * 0.4
        ph = random.random()
        for f in range(1, frames + 1, 3):
            u = ((f / FPS) * sp_ * 0.5 + ph) % 1.0
            key(o, f, location=(x0 + 0.08 * math.sin(f * 0.15 + i), y0, 2.4 - 2.3 * u), rotation_euler=(f * 0.2 + i, f * 0.13, 0))


def hand_world(j, side):
    bpy.context.view_layer.update()
    return j[f"elbow_{side}"].matrix_world @ Vector((0, 0, -0.4))


def attach(o, j, side):
    el = j[f"elbow_{side}"]
    bpy.context.view_layer.update()
    mw = o.matrix_world.copy()
    o.parent = el
    o.matrix_parent_inverse = el.matrix_world.inverted()
    o.matrix_world = mw


def held_phone(c):
    j = c["j"]
    bpy.context.scene.frame_set(1)
    hp = hand_world(j, "r")
    head = j["head"].matrix_world @ Vector((0, -0.1, 0.2))
    q = (head - hp).to_track_quat("Z", "Y")
    e = empty(hp)
    e.rotation_mode = "QUATERNION"
    e.rotation_quaternion = q
    box(0.085, 0.165, 0.014, (0, 0.0, 0.0), "#2a2d35", parent=e, bevel=0.006)
    box(0.075, 0.15, 0.003, (0, 0.0, 0.008), "#6fb3ff", parent=e, emit=2.0, bevel=0)
    attach(e, j, "r")
    light("POINT", (hp.x, hp.y, hp.z + 0.05), 6, (0.6, 0.8, 1.0))


def held_upright(c, side, builder, off=(0, 0, 0)):
    j = c["j"]
    bpy.context.scene.frame_set(1)
    hp = hand_world(j, side)
    o = builder((hp.x + off[0], hp.y + off[1], hp.z + off[2]))
    if o is not None:
        attach(o, j, side)


# ================================================================ the props of a shot
SURFACE_PROPS = ("mug", "coffee-bag", "pizza", "cards", "chips", "laptop", "phone", "papers", "money-stack", "trophy", "calculator", "books", "pen", "note", "coin")
CARRIERS = ("whiteboard-text", "chalkboard-text", "chart-screen", "note")


def is_down(s):
    s = (s or "").lower()
    return any(w in s for w in ("crash", "down", "loss", "lost", "drop", "fall", "-", "−", "↓", "red", "sell"))


def place_props(shot, chars):
    S = CTX.set
    props = list(dict.fromkeys(shot.get("props") or []))
    body = shot.get("propText")
    carrier = next((p for p in props if p in CARRIERS), None)
    main = CTX.main
    free = list(S["surfaces"])
    CTX.board = None
    CTX.note_at = None

    def take(near):
        if not free:
            # a small side table next to the main character (or the set centre)
            if near is None:
                bx, by = S["center"][0] + 0.9, S["center"][1] - 0.6
            else:
                fx, fy = math.sin(R(near["rot"])), -math.cos(R(near["rot"]))
                bx, by = near["x"] + math.cos(R(near["rot"])) * 0.75 + fx * 0.15, near["y"] + math.sin(R(near["rot"])) * 0.75 + fy * 0.15
            table(bx, by, 0.55, 0.5, 0.62, top="#c9935c", legs="#8a5a35")
            free.extend(slots(bx, by, 0.62, 0.42, 0.38, 2, 2))
        if near is None:
            return free.pop(0)
        free.sort(key=lambda p: (p[0] - near["x"]) ** 2 + (p[1] - near["y"]) ** 2)
        return free.pop(0)

    # the set's own board takes the text unless a different carrier is asked for
    sb = S.get("board")
    want_chart = "chart-screen" in props
    if sb:
        set_kind = sb["kind"]
        use_text = body if (carrier is None or (carrier == "chart-screen" and set_kind == "screen") or (carrier == "whiteboard-text" and set_kind == "white")
                            or (carrier == "chalkboard-text" and set_kind in ("chalk", "menu"))) else None
        draw_board(sb, use_text, chart=(want_chart and set_kind == "screen") or (set_kind == "screen" and not use_text), down=is_down(body))
        CTX.board = sb
        if use_text:
            carrier = "board"
            CTX.board_text = True
    for p in props:
        if p == "wall-clock":
            wall_clock(S["clock"])
        elif p == "chart-screen" and not (sb and sb["kind"] == "screen"):
            CTX.board = mount_board("screen", body if carrier == "chart-screen" else None, chart=True, down=is_down(body))
            CTX.board_text = bool(body and carrier == "chart-screen")
        elif p == "whiteboard-text" and not (sb and sb["kind"] == "white"):
            CTX.board = mount_board("white", body if carrier == "whiteboard-text" else None)
            CTX.board_text = bool(body and carrier == "whiteboard-text")
        elif p == "chalkboard-text" and not (sb and sb["kind"] in ("chalk", "menu")):
            CTX.board = mount_board("chalk", body if carrier == "chalkboard-text" else None)
            CTX.board_text = bool(body and carrier == "chalkboard-text")
    # held props first
    for c in chars:
        if "phone-hand" in (c.get("held") or []):
            held_phone(c)
            if "phone" in props:
                props.remove("phone")
    holder = next((c for c in chars if not c["seated"] and not c["lying"] and c["pose"] in ("stand", "shrug", "think", "point", "present", "walk", "celebrate")), None)
    if "trophy" in props:
        cel = next((c for c in chars if c["pose"] == "celebrate"), None)
        if cel:
            props.remove("trophy")
            held_upright(cel, "r", lambda p: prop_trophy((p[0], p[1], p[2] - 0.02)))
    if "briefcase" in props:
        props.remove("briefcase")
        if holder and holder["pose"] in ("stand", "walk", "think", "point", "present"):
            side = "l"
            held_upright(holder, side, lambda p: prop_briefcase((p[0], p[1], p[2] - 0.36), rot=holder["rot"]))
        else:
            n = main or {"x": S["center"][0], "y": S["center"][1] - 0.5, "rot": 0}
            prop_briefcase((n["x"] + 0.5 * math.cos(R(n["rot"])), n["y"] + 0.5 * math.sin(R(n["rot"])) - 0.25, 0.0), rot=n["rot"] + 10)
    if "coin" in props and main and not main["lying"] and main["pose"] != "sleep":
        props.remove("coin")
        prop_coin_flip(main)
    for p in props:
        if p in ("wall-clock", "chart-screen", "whiteboard-text", "chalkboard-text"):
            continue
        if p not in SURFACE_PROPS:
            continue
        pos = take(main)
        if p == "mug":
            prop_mug(pos, steam=(CTX.time == "morning"))
        elif p == "coffee-bag":
            prop_coffee_bag(pos)
        elif p == "pizza":
            prop_pizza(pos)
        elif p == "cards":
            prop_cards(pos)
        elif p == "chips":
            prop_chips(pos)
        elif p == "laptop":
            near = main or {"x": pos[0], "y": pos[1] + 1, "rot": 0}
            ang = math.degrees(math.atan2(near["x"] - pos[0], -(near["y"] - pos[1])))
            prop_laptop(pos, ang + 180)
        elif p == "phone":
            prop_phone_flat(pos)
        elif p == "papers":
            prop_papers(pos)
        elif p == "money-stack":
            prop_money(pos)
        elif p == "trophy":
            prop_trophy(pos)
        elif p == "calculator":
            prop_calculator(pos)
        elif p == "books":
            prop_books(pos)
        elif p == "pen":
            prop_pen(pos)
        elif p == "note":
            prop_note(pos, body if carrier == "note" else None)
            CTX.note_at = pos
        elif p == "coin":
            prop_coin_flat(pos)


# ================================================================ camera
def hfov(lens):
    return 2 * math.atan(10.125 / lens)


def camera(frames, p0, p1, t0, t1, lens=35, dof=None):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cd)
    sc.collection.objects.link(cam)
    cd.lens = lens
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 36
    cd.clip_start = 0.05
    cd.clip_end = 400
    tgt = empty(t0, name="target")
    con = cam.constraints.new("TRACK_TO")
    con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    key(cam, 1, location=p0)
    key(cam, frames, location=p1)
    key(tgt, 1, location=t0)
    key(tgt, frames, location=t1)
    if dof:
        cd.dof.use_dof = True
        cd.dof.focus_object = tgt
        cd.dof.aperture_fstop = dof
    sc.camera = cam
    return cam


def clamp_cam(p):
    S = CTX.set
    x, y, z = p
    if not S["outdoor"]:
        x = max(-3.3, min(3.3, x))
        y = max(-5.6, min(WALL_Y - 0.35, y))
    else:
        y = min(1.9, y)
    z = max(0.35, min(4.2, z))
    return Vector((x, y, z))


def head_pos(c):
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()
    return c["j"]["head"].matrix_world @ Vector((0, 0, 0.2))


def rotz(v, deg):
    a = R(deg)
    return Vector((v.x * math.cos(a) - v.y * math.sin(a), v.x * math.sin(a) + v.y * math.cos(a), v.z))


def set_camera(shot, chars, frames):
    S = CTX.set
    kind = shot["camera"]
    cam_dir = Vector(S["cam_dir"]).normalized()
    heads = [head_pos(c) for c in chars]
    main = CTX.main
    # the subject
    pts = list(heads)
    if chars and CTX.board_text and CTX.board is not None:
        b = CTX.board
        pts += [Vector((b["x"] - b["w"] * 0.38, b["y"], b["z"] + 0.1)), Vector((b["x"] + b["w"] * 0.38, b["y"], b["z"] + 0.1))]
    if chars:
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        focus = (lo + hi) / 2
        focus.z -= 0.32 if len(pts) == len(heads) else 0.2
    elif CTX.note_at is not None and kind in ("close-up", "top-down", "push-in"):
        focus = Vector(CTX.note_at)
    elif CTX.board is not None:
        b = CTX.board
        focus = Vector((b["x"], b["y"], b["z"]))
    else:
        focus = Vector(S["center"])
    right = Vector((-cam_dir.y, cam_dir.x, 0)).normalized()
    lens = 35
    spread = max([abs((h - focus).dot(right)) for h in pts] or [0.0])
    dfit = (spread + 0.5) / math.tan(hfov(lens) / 2)
    if not chars and CTX.board is not None and CTX.note_at is None:
        dfit = (CTX.board["w"] / 2 + 0.35) / math.tan(hfov(lens) / 2)
    d = max(2.5, dfit)
    dof = None
    if kind == "wide":
        p0, t0, ln = S["wide"]
        p0, t0 = Vector(p0), Vector(t0)
        p1 = p0 + right * 0.35 + Vector((0, 0.25, -0.05))
        t1 = t0 + right * 0.15
        lens = ln
    elif kind == "push-in":
        if not chars and CTX.note_at is not None:
            d = 0.9
        p0, p1 = focus + cam_dir * d * 1.3, focus + cam_dir * d * 0.88
        t0, t1 = focus.copy(), focus + Vector((0, 0, 0.04))
    elif kind == "pull-out":
        p0, p1 = focus + cam_dir * d * 0.85, focus + cam_dir * d * 1.3
        t0, t1 = focus.copy(), focus.copy()
    elif kind in ("orbit-left", "orbit-right"):
        s = 1 if kind == "orbit-left" else -1
        dd = cam_dir * d * 1.05
        p0, p1 = focus + rotz(dd, 16 * s), focus + rotz(dd, -16 * s)
        t0, t1 = focus.copy(), focus.copy()
    elif kind in ("pan-left", "pan-right"):
        s = -1 if kind == "pan-left" else 1
        p0 = focus + cam_dir * d - right * 0.45 * s
        p1 = focus + cam_dir * d + right * 0.45 * s
        t0 = focus - right * 0.3 * s
        t1 = focus + right * 0.3 * s
    elif kind == "close-up":
        lens = 50
        if chars:
            c = main
            h = head_pos(c)
            fdir = Vector((math.sin(R(c["rot"])), -math.cos(R(c["rot"])), 0))
            if c["lying"]:
                dirv = Vector((0.15, -0.55, 1.0)).normalized()
                tgt = h + Vector((0, 0.05, 0.05))
                dist = 1.25
            else:
                dirv = fdir * 0.65 + cam_dir * 0.35
                if dirv.length < 0.3 or fdir.dot(cam_dir) < -0.2:
                    dirv = cam_dir + right * 0.5
                dirv = Vector((dirv.x, dirv.y, 0)).normalized()
                dirv.z = 0.08
                tgt = h + Vector((0, 0, -0.16))
                dist = 2.0
            p0 = tgt + dirv.normalized() * dist * 1.12
            p1 = tgt + dirv.normalized() * dist * 0.95
            t0, t1 = tgt.copy(), tgt + Vector((0, 0, 0.02))
            dof = 2.8
        else:
            sub = Vector(CTX.note_at) if CTX.note_at is not None else focus
            if CTX.note_at is not None:
                p0, p1 = sub + Vector((0.0, -0.35, 0.75)), sub + Vector((0.0, -0.28, 0.6))
            else:
                w = CTX.board["w"] if CTX.board else 1.5
                dd = (w * 0.35) / math.tan(hfov(lens) / 2) + 0.4
                p0, p1 = sub + cam_dir * dd * 1.1, sub + cam_dir * dd * 0.92
            t0, t1 = sub.copy(), sub.copy()
    elif kind == "over-shoulder":
        lens = 35
        you = next((c for c in chars if c["who"] == "you"), None)
        others = [c for c in chars if c is not you]
        if you and others:
            F, tgt = you, sum([head_pos(o) for o in others], Vector()) / len(others)
        elif len(chars) >= 2:
            F, tgt = chars[0], sum([head_pos(o) for o in chars[1:]], Vector()) / (len(chars) - 1)
        elif chars:
            only = chars[0]
            fdir = Vector((math.sin(R(only["rot"])), -math.cos(R(only["rot"])), 0))
            if fdir.dot(cam_dir) > 0.3:
                # a "you" in the foreground, seen from behind, looking at them
                h = head_pos(only)
                gx, gy = h.x + cam_dir.x * 1.5 + right.x * 0.3, h.y + cam_dir.y * 1.5 + right.y * 0.3
                ghost = {"who": "you", "outfit": "hoodie", "pose": "stand", "face": "neutral", "extras": [], "x": gx, "y": gy, "rot": 0,
                         "seated": False, "lying": False, "chair": None, "torso_z": 0.86}
                gj = person("you", "hoodie", [], "neutral")
                gj["root"].location = (gx, gy, 0)
                face_to = math.degrees(math.atan2(h.x - gx, -(h.y - gy)))
                gj["root"].rotation_euler = (0, 0, R(face_to))
                rest_arms(gj, False)
                ghost["j"], ghost["rot"] = gj, face_to
                F, tgt = ghost, h
            else:
                F, tgt = only, Vector(S.get("look") or (CTX.board and (CTX.board["x"], CTX.board["y"], CTX.board["z"])) or S["center"])
        else:
            F, tgt = None, focus
        if F is None:
            p0, p1 = focus + cam_dir * d * 1.1, focus + cam_dir * d * 0.95
            t0, t1 = focus.copy(), focus.copy()
        else:
            fh = head_pos(F)
            look = Vector((tgt.x - fh.x, tgt.y - fh.y, 0))
            if look.length < 1e-3:
                look = -cam_dir
            look.normalize()
            if F is not CTX.ghost_dummy and F in chars and not F["seated"] and not F["lying"] and F["pose"] != "walk":
                ang = math.degrees(math.atan2(look.x, -look.y))
                F["j"]["root"].rotation_euler = (0, 0, R(ang))
                bpy.context.view_layer.update()
                fh = head_pos(F)
            side = Vector((-look.y, look.x, 0))
            if side.dot(cam_dir) < 0:  # swing out on the open (camera) side of the set
                side = -side
            far = 1.0 if (F.get("seated") or F is not None and F.get("who") == "you" and F not in chars) else 0.75
            p0 = fh - look * (1.15 + far * 0.45) + side * 0.5 + Vector((0, 0, 0.3))
            p1 = fh - look * (0.98 + far * 0.4) + side * 0.45 + Vector((0, 0, 0.27))
            t0 = tgt + Vector((0, 0, -0.12))
            t1 = tgt + Vector((0, 0, -0.1))
            dof = 3.5
    elif kind == "top-down":
        lens = 30
        sub = Vector(CTX.note_at) if (CTX.note_at is not None and not chars) else None
        if sub is None:
            if S["surfaces"]:
                near = main or {"x": focus.x, "y": focus.y}
                sub = Vector(min(S["surfaces"], key=lambda p: (p[0] - near["x"]) ** 2 + (p[1] - near["y"]) ** 2))
                if chars:
                    sub = (sub + Vector((focus.x, focus.y, sub.z))) / 2
            else:
                sub = Vector((focus.x, focus.y, 0.8))
        hgt = 3.1 if chars else 1.4
        p0 = sub + Vector((0, -0.55, hgt))
        p1 = sub + rotz(Vector((0, -0.5, hgt * 0.92)), 14)
        t0, t1 = sub.copy(), sub.copy()
    else:
        p0, p1 = focus + cam_dir * d, focus + cam_dir * d * 0.95
        t0, t1 = focus.copy(), focus.copy()
    p0, p1 = clamp_cam(p0), clamp_cam(p1)
    print("CAM", kind, tuple(round(v, 2) for v in p0), tuple(round(v, 2) for v in p1), tuple(round(v, 2) for v in t0), lens, flush=True)
    camera(frames, p0, p1, t0, t1, lens=lens, dof=dof)


# ================================================================ a shot
def build_shot(shot, frames):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    _fonts.clear()
    CTX.time = shot.get("time") or "day"
    CTX.T = TIMES.get(CTX.time, TIMES["day"])
    CTX.frames = frames
    CTX.bed = None
    CTX.ghost_dummy = object()
    CTX.board = None
    CTX.board_text = False
    CTX.cam = shot.get("camera")
    CTX.note_at = None
    S = SETS.get(shot["set"], set_living_room)()
    CTX.set = S
    chars = [dict(c) for c in (shot.get("characters") or [])][:3]
    occ = {}
    for c in chars:
        place(c, occ)
    converse(chars)
    CTX.main = next((c for c in chars if c["who"] == "you"), chars[0] if chars else None)
    # point / present targets: the board if there is one, else the other character, else us
    sb = S.get("board")
    for c in chars:
        if c["pose"] == "point":
            if sb is not None and ("whiteboard-text" in (shot.get("props") or []) or "chalkboard-text" in (shot.get("props") or []) or "chart-screen" in (shot.get("props") or []) or shot.get("propText")):
                c["point_at"] = (sb["x"], sb["y"], sb["z"])
            else:
                others = [o for o in chars if o is not c]
                c["point_at"] = (others[0]["x"], others[0]["y"], others[0]["torso_z"] + 0.85) if others else None
            if c["point_at"] is not None and not c["seated"]:
                lt = to_local(c, c["point_at"])
                if lt.y > 0.1:  # behind them: turn three quarters towards it
                    c["rot"] += 50 if lt.x > 0 else -50
    # boards are needed before 'present' looks for them
    CTX.board = sb
    for i, c in enumerate(chars):
        build_character(c, frames, seed=i + 1)
    place_props(shot, chars)
    set_camera(shot, chars, frames)


def render(path_dir, frames, at=None):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    try:
        sc.eevee.taa_render_samples = 8 if PREVIEW else 24
        sc.eevee.use_raytracing = not PREVIEW
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = 1080, 1920
    sc.render.resolution_percentage = 50 if PREVIEW else 100
    sc.render.fps = FPS
    sc.frame_start = 1
    sc.frame_end = frames
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"
    sc.render.image_settings.file_format = "PNG"
    if PREVIEW:
        for k, a in enumerate([at] if at is not None else PREVIEW_AT):
            sc.frame_set(max(1, min(frames, int(round(1 + a * (frames - 1))))))
            sc.render.filepath = os.path.join(path_dir, "preview.png" if k == 0 else f"preview-{k}.png")
            bpy.ops.render.render(write_still=True)
    else:
        sc.render.filepath = os.path.join(path_dir, "####")
        bpy.ops.render.render(animation=True)


for s in JOB["shots"]:
    if JOB.get("only") and s["id"] not in JOB["only"]:
        continue
    d = os.path.join(OUT, s["id"])
    os.makedirs(d, exist_ok=True)
    frames = max(2, int(s["frames"]))
    if not PREVIEW and os.path.exists(os.path.join(d, f"{frames:04d}.png")):
        print("SHOT", s["id"], "cached", flush=True)
        continue
    if PREVIEW and os.path.exists(os.path.join(d, "preview.png")) and not JOB.get("force"):
        print("SHOT", s["id"], "cached preview", flush=True)
        continue
    build_shot(s["shot"], frames)
    render(d, frames, s.get("previewAt"))
    print("SHOT", s["id"], s["shot"].get("set"), flush=True)
