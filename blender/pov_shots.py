"""
Low-poly 3D shots for the POV Shorts, built entirely in code (no downloaded
models): a blocky jointed character, rooms and props, an animated camera per
shot. Renders vertical 1080x1920 PNG frames with EEVEE.

    blender -b --python blender/pov_shots.py -- job.json

job.json: {"outDir": "...", "fps": 30, "shots": [{"id": "p01", "shot": "couch", "frames": 96}, ...],
           "only": ["p01"] (optional), "preview": false (optional: render one middle frame per shot)}
Writes <outDir>/<id>/0001.png ... (skips a shot whose last frame exists).
"""
import bpy, json, math, os, random, sys

argv = sys.argv[sys.argv.index("--") + 1:]
JOB = json.load(open(argv[0]))
OUT = JOB["outDir"]
FPS = int(JOB.get("fps", 30))
PREVIEW = bool(JOB.get("preview"))

# ---------------------------------------------------------------- helpers
_mats = {}


def rgb(h):
    h = h.lstrip("#")
    return tuple((int(h[i:i + 2], 16) / 255.0) ** 2.2 for i in (0, 2, 4))  # sRGB -> linear


def mat(color, rough=0.8, emit=0.0, metal=0.0, alpha=1.0):
    key = (color, rough, emit, metal, alpha)
    if key in _mats:
        return _mats[key]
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
    _mats[key] = m
    return m


def box(sx, sy, sz, loc, color, parent=None, bevel=0.012, **kw):
    """A box of size (sx, sy, sz) centred at loc (relative to parent if given)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = o.modifiers.new("b", "BEVEL")
        mod.width = bevel
        mod.segments = 1
    o.data.materials.append(mat(color, **kw))
    if parent:
        o.parent = parent
    return o


def cyl(r, depth, loc, color, verts=10, rot=(0, 0, 0), parent=None, **kw):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.data.materials.append(mat(color, **kw))
    if parent:
        o.parent = parent
    return o


def empty(loc, parent=None, name="e"):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=loc)
    e = bpy.context.object
    e.name = name
    if parent:
        e.parent = parent
    return e


def text(body, loc, size, color, rot=(math.radians(90), 0, 0), extrude=0.002):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    t = bpy.context.object
    t.data.body = body
    t.data.size = size
    t.data.extrude = extrude
    t.data.align_x = "CENTER"
    t.data.align_y = "CENTER"
    t.data.materials.append(mat(color, rough=0.9))
    return t


def key(obj, frame, **props):
    for k, v in props.items():
        setattr(obj, k, v)
        obj.keyframe_insert(k, frame=frame)


# ---------------------------------------------------------------- the friend
SKIN = "#c68a5e"
HAIR = "#2b1d14"
SHIRT = "#8ec5e8"
VEST = "#24324f"
PANTS = "#3a3f52"
SHOE = "#20232c"


def person(loc=(0, 0, 0), rot_z=0.0, sitting=False, shirt=None, vest="fleece", sleeve=None, tie=None,
           pants=None, hair=None, skin=None, shades=False, eyebags=False):
    """A blocky character. Faces -Y. Returns its joints for posing.
    Default: the quant friend in a fleece vest. vest: "fleece", a colour (a blazer), or None.
    sleeve: arm colour (a blazer's), tie: tie colour, shades: sunglasses, eyebags: tired eyes."""
    SHIRT_, PANTS_, HAIR_, SKIN_ = shirt or SHIRT, pants or PANTS, hair or HAIR, skin or SKIN
    SLEEVE_ = sleeve or SHIRT_
    root = empty(loc, name="root")
    root.rotation_euler = (0, 0, rot_z)
    hip_z = 0.86
    body = empty((0, 0, 0), parent=root, name="body")
    j = {"root": root, "body": body}
    for side, x in (("l", -0.11), ("r", 0.11)):
        hip = empty((x, 0, hip_z), parent=body, name=f"hip_{side}")
        box(0.17, 0.19, 0.44, (0, 0, -0.22), PANTS_, parent=hip)
        knee = empty((0, 0, -0.44), parent=hip, name=f"knee_{side}")
        box(0.15, 0.17, 0.42, (0, 0, -0.21), PANTS_, parent=knee)
        box(0.17, 0.3, 0.09, (0, -0.06, -0.45), SHOE, parent=knee)
        j[f"hip_{side}"], j[f"knee_{side}"] = hip, knee
    torso = empty((0, 0, hip_z), parent=body, name="torso")
    box(0.48, 0.27, 0.62, (0, 0, 0.31), SHIRT_, parent=torso)
    if vest == "fleece":
        box(0.5, 0.29, 0.52, (0, 0, 0.29), VEST, parent=torso, rough=0.95)
        box(0.06, 0.012, 0.36, (0.07, -0.15, 0.36), "#3d4c72", parent=torso)  # vest zip line
    elif vest:  # an open blazer: two front panels and a back
        for x in (-0.16, 0.16):
            box(0.17, 0.29, 0.6, (x, 0, 0.3), vest, parent=torso, rough=0.7)
        box(0.5, 0.1, 0.6, (0, 0.1, 0.3), vest, parent=torso, rough=0.7)
    if tie:
        box(0.07, 0.012, 0.4, (0, -0.142, 0.36), tie, parent=torso, bevel=0.004)
        box(0.09, 0.014, 0.06, (0, -0.143, 0.57), tie, parent=torso, bevel=0.004)
    j["torso"] = torso
    for side, x in (("l", -0.31), ("r", 0.31)):
        sh = empty((x, 0, 0.56), parent=torso, name=f"shoulder_{side}")
        box(0.13, 0.14, 0.34, (0, 0, -0.17), SLEEVE_, parent=sh)
        el = empty((0, 0, -0.34), parent=sh, name=f"elbow_{side}")
        box(0.12, 0.13, 0.3, (0, 0, -0.15), SLEEVE_, parent=el)
        box(0.11, 0.12, 0.11, (0, 0, -0.35), SKIN_, parent=el)
        j[f"shoulder_{side}"], j[f"elbow_{side}"] = sh, el
    neck = empty((0, 0, 0.64), parent=torso, name="neck")
    box(0.11, 0.11, 0.08, (0, 0, 0.03), SKIN_, parent=neck)
    head = empty((0, 0, 0.07), parent=neck, name="head")
    box(0.36, 0.32, 0.38, (0, 0, 0.2), SKIN_, parent=head, bevel=0.03)
    box(0.38, 0.34, 0.1, (0, 0.01, 0.4), HAIR_, parent=head, bevel=0.02)
    box(0.38, 0.1, 0.26, (0, 0.13, 0.27), HAIR_, parent=head, bevel=0.01)
    for x in (-0.085, 0.085):
        box(0.045, 0.02, 0.06 if not eyebags else 0.035, (x, -0.162, 0.24 if not eyebags else 0.235), "#15151a", parent=head, bevel=0.004)
        box(0.08, 0.02, 0.018, (x, -0.163, 0.3), HAIR_, parent=head, bevel=0.003)
        if eyebags:
            box(0.06, 0.02, 0.02, (x, -0.163, 0.205), "#7a5a8a", parent=head, bevel=0.003)
    if shades:
        box(0.34, 0.03, 0.08, (0, -0.172, 0.245), "#0c0c10", parent=head, bevel=0.01, rough=0.15, metal=0.3)
    box(0.05, 0.05, 0.07, (0, -0.175, 0.18), "#b37650", parent=head, bevel=0.01)
    mouth = box(0.1, 0.02, 0.016, (0, -0.162, 0.1), "#6b3a2a", parent=head, bevel=0.003)
    corners = [box(0.03, 0.02, 0.04, (x, -0.162, 0.118), "#6b3a2a", parent=head, bevel=0.003) for x in (-0.062, 0.062)]
    for c in corners:
        c.scale = (0.001, 0.001, 0.001)
    j["head"], j["neck"], j["mouth"], j["corners"] = head, neck, mouth, corners
    if sitting:
        body.location = (0, 0, -0.42)
        for s in ("l", "r"):
            j[f"hip_{s}"].rotation_euler = (math.radians(-90), 0, 0)
            j[f"knee_{s}"].rotation_euler = (math.radians(90), 0, 0)
    for s, sgn in (("l", -1), ("r", 1)):
        j[f"shoulder_{s}"].rotation_euler = (0, 0, 0)
        j[f"shoulder_{s}"].rotation_euler.y = math.radians(-6 * sgn)
    return j


def idle(j, frames, look=0.0, seed=1):
    """Breathing and a slow head turn."""
    random.seed(seed)
    for f in range(1, frames + 1, 6):
        t = f / FPS
        key(j["torso"], f, rotation_euler=(math.radians(1.2 * math.sin(t * 1.6)), 0, 0))
        key(j["head"], f, rotation_euler=(math.radians(2 * math.sin(t * 0.9)), 0, math.radians(look + 6 * math.sin(t * 0.7 + seed))))


def smile(j, amount, frame=None):
    """A smile: the mouth widens and its corners rise. With frame, keys it for animation."""
    j["mouth"].scale = (1 + 0.25 * amount, 1, 1)
    a = max(0.001, amount)
    for c in j["corners"]:
        c.scale = (a, a, a)
    if frame is not None:
        for o in [j["mouth"], *j["corners"]]:
            o.keyframe_insert("scale", frame=frame)


# ---------------------------------------------------------------- sets
WOOD = "#d9a066"


def lights(warm=1.0, night=False):
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*rgb("#1b1f3a" if night else "#f3e6d8"), 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5 if night else 0.45
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 8))
    s = bpy.context.object
    s.data.energy = 0.6 if night else 3.2
    s.data.color = (0.55, 0.6, 1.0) if night else (1.0, 0.86 * warm + 0.1, 0.7 * warm + 0.2)
    s.data.angle = math.radians(3)
    s.rotation_euler = (math.radians(52), math.radians(-8), math.radians(-38))
    bpy.ops.object.light_add(type="AREA", location=(-2.5, -5, 3.2))
    a = bpy.context.object
    a.data.energy = 220 if not night else 60
    a.data.size = 4
    a.rotation_euler = (math.radians(62), 0, math.radians(-28))


def room(wall="#ece2d0", floor=WOOD, window=True, night=False):
    box(14, 14, 0.1, (0, 0, -0.05), floor, bevel=0)
    box(14, 0.2, 6, (0, 2.6, 3), wall, bevel=0)
    box(0.2, 14, 6, (-3.6, 0, 3), wall, bevel=0)
    box(14, 0.06, 0.12, (0, 2.48, 0.06), "#ffffff", bevel=0)
    if window:
        # a big window with the city outside
        box(2.6, 0.12, 1.9, (0.9, 2.5, 2.05), "#f7f3ea", bevel=0.01)
        box(2.4, 0.05, 1.7, (0.9, 2.47, 2.05), "#0f1230" if night else "#bfe1f2", emit=0.25 if night else 1.2, bevel=0)
        random.seed(7)
        for i in range(9):
            hgt = 0.6 + random.random() * 1.3
            x = -0.2 + i * 0.27
            box(0.24, 0.05, hgt, (x, 2.46, 1.2 + hgt / 2), "#6b7aa6" if not night else "#1f2347", bevel=0)
            for r in range(int(hgt / 0.18)):
                if random.random() < (0.55 if night else 0.25):
                    box(0.05, 0.02, 0.06, (x - 0.05 + (r % 3) * 0.05, 2.43, 1.28 + r * 0.17), "#ffd98a", emit=3 if night else 0.4, bevel=0)
        box(0.06, 0.1, 1.9, (0.9, 2.42, 2.05), "#f7f3ea", bevel=0)
        box(2.6, 0.1, 0.06, (0.9, 2.42, 2.05), "#f7f3ea", bevel=0)


def couch(x=0.0, y=1.4):
    box(2.3, 0.95, 0.42, (x, y, 0.33), "#e07a3f", bevel=0.05)
    box(2.3, 0.25, 0.65, (x, y + 0.38, 0.75), "#d9702f", bevel=0.05)
    for sx in (-1, 1):
        box(0.24, 0.95, 0.6, (x + sx * 1.15, y, 0.45), "#d9702f", bevel=0.05)
    box(0.5, 0.18, 0.4, (x + 0.7, y + 0.2, 0.75), "#f2efe9", bevel=0.05)
    box(0.48, 0.16, 0.38, (x + 0.35, y + 0.22, 0.74), "#5fb3c4", bevel=0.05)


def rug_table():
    box(3.2, 2.2, 0.02, (0, 0.1, 0.01), "#2f5aa8", bevel=0)
    box(1.3, 0.7, 0.06, (0, -0.1, 0.42), "#c9935c", bevel=0.02)
    for sx in (-0.55, 0.55):
        for sy in (-0.35, 0.15):
            box(0.06, 0.06, 0.4, (sx, sy, 0.2), "#8a5a35", bevel=0.005)


def kitchen(morning=False):
    room(wall="#f2ece0", floor="#e8d7bf", window=False)
    box(3.6, 0.65, 0.92, (0, 2.15, 0.46), "#5aa9a0", bevel=0.02)          # lower cabinets
    box(3.7, 0.7, 0.06, (0, 2.12, 0.95), WOOD, bevel=0.01)                 # counter top
    box(3.6, 0.4, 0.75, (0, 2.3, 2.15), "#5aa9a0", bevel=0.02)            # upper cabinets
    box(0.9, 0.75, 2.0, (-2.4, 2.05, 1.0), "#f4f4f2", bevel=0.03, rough=0.3)  # fridge
    box(1.2, 0.05, 0.75, (1.0, 2.47, 1.45), "#ffe2b8" if morning else "#bfe1f2", emit=1.4, bevel=0.01)  # window over the sink
    box(0.28, 0.25, 0.36, (-0.9, 2.15, 1.16), "#1d1f24", bevel=0.02, rough=0.4)  # coffee machine
    cyl(0.13, 0.25, (0.6, -0.0, 2.6), "#f7c948", verts=12)                      # pendant shade
    cyl(0.01, 0.6, (0.6, 0.0, 3.0), "#222222", verts=6)
    bpy.ops.object.light_add(type="POINT", location=(0.6, 0.0, 2.45))
    p = bpy.context.object
    p.data.energy = 60
    p.data.color = (1, 0.85, 0.6)


def island(y=0.6):
    box(2.2, 0.8, 0.9, (0, y, 0.45), "#3f7f8c", bevel=0.02)
    box(2.3, 0.9, 0.06, (0, y, 0.93), WOOD, bevel=0.01)


def mug(loc, color="#ffffff", steam=False):
    cyl(0.06, 0.12, (loc[0], loc[1], loc[2] + 0.06), color, verts=12, rough=0.4)
    cyl(0.052, 0.005, (loc[0], loc[1], loc[2] + 0.115), "#4a2c1d", verts=12, rough=0.2)
    if steam:
        for i in range(4):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.025 + i * 0.006, location=(loc[0] + 0.01 * i, loc[1], loc[2] + 0.18 + i * 0.07))
            o = bpy.context.object
            o.data.materials.append(mat("#ffffff", alpha=0.35, emit=0.3))
            for f in range(1, 600, 10):
                key(o, f, location=(loc[0] + 0.02 * math.sin(f * 0.08 + i), loc[1], loc[2] + 0.18 + ((f * 0.004 + i * 0.07) % 0.3)))


def bean_bag(loc):
    box(0.26, 0.14, 0.36, (loc[0], loc[1], loc[2] + 0.18), "#7b4a2a", bevel=0.03)
    box(0.18, 0.01, 0.12, (loc[0], loc[1] - 0.071, loc[2] + 0.2), "#f2e6c9", bevel=0.003)
    random.seed(3)
    for i in range(40):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=6, ring_count=4, radius=0.016, location=(loc[0] - 0.3 + random.random() * 0.45, loc[1] - 0.25 + random.random() * 0.2, loc[2] + 0.012))
        o = bpy.context.object
        o.scale = (1.3, 0.9, 0.7)
        o.rotation_euler = (0, 0, random.random() * 3)
        o.data.materials.append(mat("#4a2a17", rough=0.5))


def monitors(y=1.9):
    box(2.6, 0.8, 0.05, (0, y - 0.2, 0.76), WOOD, bevel=0.01)
    for sx in (-1.1, 1.1):
        box(0.06, 0.7, 0.74, (sx, y - 0.2, 0.37), "#8a5a35", bevel=0.005)
    random.seed(11)
    pos = [(-0.75, 1.15), (-0.25, 1.15), (0.25, 1.15), (0.75, 1.15)]
    for k, (x, z) in enumerate(pos):
        box(0.5, 0.04, 0.32, (x, y, z), "#15171c", bevel=0.01)
        box(0.46, 0.01, 0.28, (x, y - 0.022, z), "#1b2a44", emit=1.5, bevel=0)
        box(0.04, 0.04, 0.22, (x, y + 0.02, 0.9), "#15171c", bevel=0.005)
        if k == 3:  # just a clock
            cyl(0.1, 0.01, (x, y - 0.03, z), "#f2f2f2", verts=24, rot=(math.radians(90), 0, 0), emit=0.8)
            box(0.008, 0.005, 0.07, (x, y - 0.04, z + 0.03), "#111111", bevel=0)
            box(0.05, 0.005, 0.008, (x + 0.025, y - 0.04, z), "#111111", bevel=0)
            continue
        v = 0.0
        for i in range(14):
            v += (random.random() - 0.48) * 0.04
            up = random.random() > 0.45
            box(0.018, 0.005, 0.02 + random.random() * 0.05, (x - 0.19 + i * 0.028, y - 0.03, z + v), "#3ddc84" if up else "#ff5a5f", emit=2.5, bevel=0)


def night_city():
    lights(night=True)
    box(80, 80, 0.1, (0, 20, -0.05), "#2a2d45", bevel=0)
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 20))
    mo = bpy.context.object
    mo.data.energy = 1.2
    mo.data.color = (0.6, 0.7, 1.0)
    mo.rotation_euler = (math.radians(35), 0, math.radians(20))
    random.seed(21)
    for gx in range(-6, 7):
        for gy in range(1, 9):
            if gx == 0:
                continue  # the street
            h = 4 + random.random() * 16
            x = gx * 3.2
            y = gy * 4.0
            box(2.6, 2.8, h, (x, y, h / 2), "#3a4270", bevel=0)
            for r in range(int(h / 1.1)):
                for c in range(3):
                    if random.random() < 0.28:
                        box(0.5, 0.05, 0.5, (x - 0.8 + c * 0.8, y - 1.42, 0.8 + r * 1.1), "#ffd98a", emit=4, bevel=0)
    # his window, lit, with a figure at a desk
    box(1.3, 0.05, 1.0, (3.2, 2.57, 5.2), "#ffcf73", emit=9, bevel=0)
    box(0.22, 0.06, 0.42, (3.3, 2.54, 5.0), "#2b2b38", bevel=0)  # his silhouette
    box(0.36, 0.06, 0.06, (3.05, 2.54, 4.82), "#2b2b38", bevel=0)  # desk edge
    bpy.ops.object.light_add(type="POINT", location=(3.2, 1.6, 5.2))
    glow = bpy.context.object
    glow.data.energy = 250
    glow.data.color = (1.0, 0.75, 0.4)
    for i in range(10):
        box(0.2, 0.4, 0.1, (0.2 * (i % 2) - 0.1, -2 + i * 3, 0.06), "#f7d046", emit=0.6, bevel=0)


def card_table():
    box(1.6, 1.0, 0.05, (0, 0.5, 0.75), "#2f6b4f", bevel=0.01)
    for sx in (-0.7, 0.7):
        box(0.06, 0.06, 0.74, (sx, 0.5, 0.37), "#5c3b22", bevel=0.005)
    random.seed(5)
    for i in range(9):
        a = math.radians(-40 + i * 10)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.25 + i * 0.06, 0.25, 0.79))
        c = bpy.context.object
        c.scale = (0.09, 0.13, 0.004)
        c.rotation_euler = (0, 0, a)
        c.data.materials.append(mat("#fafafa", rough=0.6))
        box(0.02, 0.02, 0.002, (-0.25 + i * 0.06, 0.22, 0.794), "#d62828" if i % 2 else "#111111", bevel=0)


# ---------------------------------------------------------------- camera
def wall_clock(loc, hour, minute, face="#f4f4f2"):
    """A round clock on the back wall (facing -Y) showing hour:minute."""
    cyl(0.22, 0.04, loc, face, verts=28, rot=(math.radians(90), 0, 0), rough=0.5)
    cyl(0.235, 0.03, (loc[0], loc[1] + 0.012, loc[2]), "#22252e", verts=28, rot=(math.radians(90), 0, 0))
    for hand, length, ang in (("h", 0.11, (hour % 12 + minute / 60) * 30), ("m", 0.17, minute * 6)):
        a = math.radians(ang)
        box(0.016, 0.01, length, (loc[0] + math.sin(a) * length / 2, loc[1] - 0.03, loc[2] + math.cos(a) * length / 2), "#111111", bevel=0).rotation_euler = (0, a, 0)


def banker_office():
    """A bank's late-night office: a big screen showing slide 40, takeaway cups, 3 AM on the clock."""
    room(wall="#cfd3da", floor="#3b4150", night=True)
    # the big screen on the back wall with the pitch-book slide
    box(2.1, 0.06, 1.35, (-1.55, 2.46, 1.95), "#15171c", bevel=0.01)
    box(1.98, 0.02, 1.23, (-1.55, 2.425, 1.95), "#f6f7f9", emit=1.1, bevel=0)
    box(1.98, 0.015, 0.16, (-1.55, 2.41, 2.48), "#0d2a52", emit=0.8, bevel=0)  # title bar
    text("PROJECT FALCON  |  40", (-1.9, 2.4, 2.48), 0.07, "#ffffff")
    for i in range(4):
        box(0.95 - i * 0.12, 0.012, 0.035, (-2.05 + (0.95 - i * 0.12) / 2 - 0.45, 2.405, 2.2 - i * 0.12), "#9aa3b2", emit=0.6, bevel=0)
    for i, h in enumerate((0.2, 0.32, 0.27, 0.45)):
        box(0.1, 0.012, h, (-2.2 + i * 0.16, 2.405, 1.45 + h / 2), "#2f6fb5", emit=0.7, bevel=0)
    # the logo, a hair off its guide box, and the red circle around it
    box(0.22, 0.012, 0.22, (-0.92, 2.405, 1.66), "#2f6fb5", emit=0.8, bevel=0)
    box(0.22, 0.008, 0.012, (-0.95, 2.402, 1.54), "#c0c4cc", emit=0.6, bevel=0)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.2, minor_radius=0.012, location=(-0.92, 2.39, 1.66), rotation=(math.radians(90), 0, 0))
    bpy.context.object.data.materials.append(mat("#e02a2a", emit=2.5))
    wall_clock((-0.3, 2.45, 2.75), 3, 7)
    # desk, laptop (facing him), cups
    box(1.7, 0.8, 0.05, (0, 0.55, 0.76), "#5a4636", bevel=0.01)
    for sx in (-0.78, 0.78):
        box(0.05, 0.7, 0.74, (sx, 0.55, 0.37), "#3a2e24", bevel=0.005)
    box(0.5, 0.34, 0.02, (0.05, 0.6, 0.79), "#b9bec7", bevel=0.005, metal=0.6, rough=0.3)
    lid = box(0.5, 0.02, 0.34, (0.05, 0.44, 0.96), "#b9bec7", bevel=0.005, metal=0.6, rough=0.3)
    lid.rotation_euler = (math.radians(-12), 0, 0)
    random.seed(5)
    for i in range(7):
        x = -0.65 + (i % 4) * 0.12 + random.random() * 0.03
        y = 0.35 + (i // 4) * 0.16
        cyl(0.04, 0.13, (x, y, 0.85), "#f2efe8", verts=10, rough=0.6)
        cyl(0.042, 0.02, (x, y, 0.925), "#2a2a2a", verts=10)
    bpy.ops.object.light_add(type="POINT", location=(0.05, 0.3, 1.05))
    g = bpy.context.object
    g.data.energy = 25
    g.data.color = (0.75, 0.85, 1.0)  # laptop glow on his face


def cafe():
    """A café that just got bought: chalkboard menu with the old price crossed out."""
    room(wall="#e9dcc6", floor="#b98a5c", window=False)
    box(3.4, 0.7, 1.0, (0, 1.6, 0.5), "#4a3326", bevel=0.02)       # counter
    box(3.5, 0.75, 0.06, (0, 1.58, 1.03), "#e8e2d6", bevel=0.01, rough=0.4)
    box(0.5, 0.4, 0.45, (-1.0, 1.7, 1.28), "#b8bcc2", bevel=0.02, metal=0.7, rough=0.3)  # espresso machine
    for i in range(3):
        cyl(0.05, 0.11, (-0.3 + i * 0.13, 1.5, 1.115), "#ffffff", verts=12, rough=0.4)
    # chalkboard menu
    box(2.4, 0.06, 1.25, (0.2, 2.47, 2.25), "#2b2f2c", bevel=0.02, rough=0.95)
    box(2.5, 0.08, 1.35, (0.2, 2.5, 2.25), "#7a5233", bevel=0.02)
    text("LATTE", (-0.45, 2.42, 2.6), 0.2, "#f2f2ee")
    text("$4", (0.55, 2.42, 2.6), 0.2, "#f2f2ee")
    box(0.36, 0.012, 0.035, (0.55, 2.41, 2.6), "#e04a3a", emit=1.2, bevel=0).rotation_euler = (0, math.radians(-18), 0)
    text("$11", (0.95, 2.42, 2.6), 0.24, "#ffd43b")
    text("FLAT WHITE   $12", (0.2, 2.42, 2.22), 0.12, "#f2f2ee")
    text("WATER   $6", (0.2, 2.42, 1.95), 0.12, "#f2f2ee")
    # banner
    box(0.95, 0.03, 0.26, (-0.2, 1.23, 0.62), "#c0392b", emit=0.4, bevel=0.005)  # sign on the counter front
    text("NEW OWNERS", (-0.2, 1.21, 0.62), 0.1, "#ffffff")
    for x in (-1.0, 1.0):
        cyl(0.16, 0.2, (x, 0.6, 2.7), "#2b2b2b", verts=12)
        bpy.ops.object.light_add(type="POINT", location=(x, 0.6, 2.5))
        l = bpy.context.object
        l.data.energy = 70
        l.data.color = (1, 0.8, 0.55)


def camera(frames, start, end, look_start, look_end, lens=40):
    sc = bpy.context.scene
    bpy.ops.object.camera_add(location=start)
    cam = bpy.context.object
    cam.data.lens = lens
    cam.data.sensor_fit = "VERTICAL"
    cam.data.sensor_height = 36
    tgt = empty(look_start, name="target")
    con = cam.constraints.new("TRACK_TO")
    con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    key(cam, 1, location=start)
    key(cam, frames, location=end)
    key(tgt, 1, location=look_start)
    key(tgt, frames, location=look_end)
    sc.camera = cam
    return cam


# ---------------------------------------------------------------- shots
def shot(name, frames):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    if name == "couch":
        room(); lights(); couch(); rug_table()
        j = person((0, 1.2, 0.0), sitting=True)
        idle(j, frames, look=-4)
        camera(frames, (0.4, -3.6, 1.35), (0.2, -2.6, 1.3), (0, 1.2, 1.0), (0, 1.2, 1.1), lens=38)
    elif name == "kitchen-ask":
        kitchen(); lights(); island()
        j = person((0.3, 1.45, 0))
        j["shoulder_r"].rotation_euler = (math.radians(-70), 0, math.radians(-10))
        j["elbow_r"].rotation_euler = (math.radians(-20), 0, 0)
        idle(j, frames, look=-6)
        # your hand, holding the coffee pot (POV)
        box(0.12, 0.5, 0.12, (-0.35, -0.6, 1.05), SKIN)
        cyl(0.11, 0.2, (-0.35, -0.35, 1.0), "#1d1f24", verts=12, rough=0.3)
        camera(frames, (-0.2, -1.8, 1.55), (-0.1, -1.4, 1.5), (0.2, 1.3, 1.2), (0.25, 1.3, 1.25), lens=32)
    elif name == "beans":
        kitchen(); lights(); island()
        bean_bag((0.1, 0.55, 0.96))
        j = person((0.9, 1.4, 0))
        j["shoulder_l"].rotation_euler = (math.radians(-60), 0, math.radians(20))
        idle(j, frames)
        camera(frames, (-0.2, -0.6, 1.45), (-0.05, -0.35, 1.35), (0.05, 0.55, 1.05), (0.1, 0.55, 1.05), lens=45)
    elif name in ("pizza", "coin"):
        room(); lights(); couch(); rug_table()
        box(0.42, 0.42, 0.04, (0.1, -0.1, 0.47), "#c58b4b", bevel=0.005)  # pizza box
        cyl(0.19, 0.02, (0.1, -0.1, 0.5), "#f2b84b", verts=16)
        for i in range(6):
            cyl(0.02, 0.012, (0.1 + 0.1 * math.cos(i), -0.1 + 0.1 * math.sin(i), 0.512), "#c0392b", verts=8)
        j = person((0, 1.2, 0), sitting=True)
        j["shoulder_r"].rotation_euler = (math.radians(-80), 0, 0)
        idle(j, frames, look=-3)
        if name == "pizza":
            camera(frames, (-1.4, -2.6, 1.6), (-1.1, -2.2, 1.5), (0, 0.6, 0.8), (0.05, 0.6, 0.85), lens=36)
        else:
            coin = cyl(0.07, 0.01, (0.3, 0.7, 1.0), "#e9c46a", verts=24, metal=1.0, rough=0.25)
            for f in range(1, frames + 1, 2):
                u = f / frames
                key(coin, f, location=(0.3, 0.65, 1.0 + 0.55 * math.sin(math.pi * min(1, u * 1.15))), rotation_euler=(f * 0.45, 0, 0))
            camera(frames, (0.45, -0.9, 1.35), (0.4, -0.7, 1.4), (0.3, 0.7, 1.25), (0.3, 0.7, 1.2), lens=42)
    elif name == "cards":
        room(night=True); lights(warm=0.8); card_table()
        j = person((0, 1.25, 0), sitting=True)
        smile(j, 1.0)
        j["shoulder_l"].rotation_euler = (math.radians(-35), 0, math.radians(15))
        j["shoulder_r"].rotation_euler = (math.radians(-35), 0, math.radians(-15))
        idle(j, frames, look=0)
        camera(frames, (0, -1.3, 1.5), (0, -1.0, 1.45), (0, 0.6, 0.95), (0, 0.8, 1.05), lens=38)
    elif name == "banker":
        banker_office(); lights(warm=0.6, night=True)
        j = person((0.05, 0.95, 0), sitting=True, shirt="#f4f4f2", vest=None, tie="#8b1e2d", pants="#1f2433",
                   hair="#3b2a1e", skin="#d9a27a", eyebags=True)
        j["shoulder_l"].rotation_euler = (math.radians(-55), 0, math.radians(12))
        j["shoulder_r"].rotation_euler = (math.radians(-55), 0, math.radians(-12))
        j["elbow_l"].rotation_euler = (math.radians(-30), 0, 0)
        j["elbow_r"].rotation_euler = (math.radians(-30), 0, 0)
        j["neck"].rotation_euler = (math.radians(14), 0, math.radians(6))
        idle(j, frames, look=0, seed=4)
        camera(frames, (1.0, -2.0, 1.8), (0.7, -1.45, 1.65), (-0.55, 1.3, 1.6), (-0.45, 1.3, 1.5), lens=28)
    elif name == "cafe":
        cafe(); lights(warm=1.1)
        j = person((0.55, 0.75, 0), shirt="#dfe8f5", vest="#1d2a44", sleeve="#1d2a44", pants="#c9b48a",
                   hair="#c9a35a", skin="#e0b08c", shades=True)
        j["shoulder_r"].rotation_euler = (math.radians(-75), 0, math.radians(-15))
        j["elbow_r"].rotation_euler = (math.radians(-40), 0, 0)
        cup = cyl(0.05, 0.12, (0, 0, -0.42), "#ffffff", verts=12, rough=0.4, parent=j["elbow_r"])
        smile(j, 0.8)
        idle(j, frames, look=-4, seed=6)
        camera(frames, (-0.6, -2.4, 1.25), (-0.35, -1.8, 1.35), (0.35, 1.2, 1.75), (0.4, 1.2, 1.85), lens=28)
    elif name == "desk":
        room(night=True); lights(warm=0.7, night=True); monitors()
        bpy.ops.object.light_add(type="POINT", location=(-1.0, 1.4, 1.6))
        dl = bpy.context.object
        dl.data.energy = 120
        dl.data.color = (1, 0.8, 0.55)
        j = person((0.0, 1.0, 0), rot_z=math.radians(180), sitting=True)
        idle(j, frames)
        camera(frames, (-0.45, -1.0, 1.75), (-0.3, -0.7, 1.7), (0.05, 1.9, 1.1), (0.0, 1.9, 1.12), lens=26)
    elif name == "night-window":
        night_city()
        camera(frames, (-2.5, -16, 4.0), (1.6, -5.0, 5.2), (1.5, 6, 6), (3.2, 2.6, 5.2), lens=30)
    elif name == "kitchen-morning":
        kitchen(morning=True); lights(warm=1.3); island()
        mug((0.0, 0.5, 0.96), steam=True)
        box(0.12, 0.12, 0.004, (0.25, 0.42, 0.962), "#ffe066", bevel=0.002)
        camera(frames, (0.0, -1.6, 1.7), (0.05, -0.9, 1.45), (0.05, 0.5, 1.0), (0.1, 0.45, 1.0), lens=40)
    elif name == "note":
        kitchen(morning=True); lights(warm=1.3); island()
        mug((-0.15, 0.55, 0.96), steam=True)
        box(0.24, 0.24, 0.004, (0.12, 0.42, 0.962), "#ffe066", bevel=0.002)
        text("est. you wake: 7:40\ncoffee done: 7:38\n:)", (0.12, 0.42, 0.966), 0.026, "#3a2a1a", rot=(0, 0, 0))
        camera(frames, (0.12, 0.05, 1.45), (0.12, 0.15, 1.3), (0.12, 0.42, 0.96), (0.12, 0.42, 0.96), lens=50)
    elif name == "smile":
        room(); lights(warm=1.2); couch()
        j = person((0, 1.2, 0), sitting=True)
        for f in (1, int(frames * 0.3), int(frames * 0.45), frames):
            smile(j, 0 if f <= int(frames * 0.3) else 1, frame=f)
        idle(j, frames, look=-2)
        camera(frames, (0.1, -0.9, 1.45), (0.05, -0.55, 1.42), (0, 1.15, 1.25), (0, 1.15, 1.27), lens=50)
    else:
        room(); lights()
        camera(frames, (0, -3, 1.5), (0, -2.8, 1.5), (0, 1, 1), (0, 1, 1))


def render(path_dir, frames):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    try:
        sc.eevee.taa_render_samples = 24
        sc.eevee.use_raytracing = True
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = 1080, 1920
    sc.render.fps = FPS
    sc.frame_start = 1
    sc.frame_end = frames
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = os.path.join(path_dir, "####")
    if PREVIEW:
        sc.frame_set(max(1, frames // 2))
        sc.render.filepath = os.path.join(path_dir, "preview.png")
        bpy.ops.render.render(write_still=True)
    else:
        bpy.ops.render.render(animation=True)


for s in JOB["shots"]:
    if JOB.get("only") and s["id"] not in JOB["only"]:
        continue
    d = os.path.join(OUT, s["id"])
    os.makedirs(d, exist_ok=True)
    if not PREVIEW and os.path.exists(os.path.join(d, f"{s['frames']:04d}.png")):
        continue
    shot(s["shot"], s["frames"])
    render(d, s["frames"])
    print("SHOT", s["id"], s["shot"], flush=True)
