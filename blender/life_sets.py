"""
The LIFE series' places as real 3D sets, rendered by Blender (Cycles) as one
still per scene. The stickmen, bubbles, boards and captions are drawn on top
by the video code (src/life/LifeVideo.tsx), so the sets line up with it:

  camera at (0, -D, H) looking along +Y at the back wall (Y = 0), focal length
  chosen so 1 screen pixel = 1 cm on the back wall; the wall meets the floor
  at screen y = 860 (FLOOR_Y - 40), where the 2D figures stand.

    blender -b --python blender/life_sets.py -- job.json

job.json: {"outDir": "...", "samples": 48,
           "plates": [{"id": "s00", "setting": "classroom", "clock": "8:30 AM"}, ...]}
Writes <outDir>/<id>.png (1920x1080). A plate whose png exists is skipped.
Everything is built from primitives in code: no downloaded models or textures.
"""
import bpy, json, math, os, sys

argv = sys.argv[sys.argv.index("--") + 1:]
JOB = json.load(open(argv[0]))
OUT = JOB["outDir"]
os.makedirs(OUT, exist_ok=True)

D = 12.0          # camera distance from the back wall (m)
H = 3.2           # camera height (m): puts the wall/floor line at y = 860 px
F_PX = 1200.0     # focal length in pixels (1920 px wide sensor)
SENSOR = 36.0
FOCAL = F_PX * SENSOR / 1920.0


def to_world(px, py, yw=0.0):
    """Screen pixel at depth yw (0 = back wall, negative = closer) -> world X, Z."""
    s = (yw + D) / F_PX
    return (px - 960.0) * s, H - (py - 540.0) * s


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


_mats = {}
def mat(color, rough=0.75, emit=0.0, metal=0.0):
    key = (color, rough, emit, metal)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(f"m{len(_mats)}")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    r, g, bl = hex_rgb(color) if isinstance(color, str) else color
    b.inputs["Base Color"].default_value = (r, g, bl, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (r, g, bl, 1)
        b.inputs["Emission Strength"].default_value = emit
    _mats[key] = m
    return m


def box(x0, x1, z0, z1, y0, y1, color, bevel=0.03, **kw):
    """An axis-aligned box from world coordinates, softly bevelled (toy-like)."""
    bpy.ops.mesh.primitive_cube_add(location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    o = bpy.context.object
    o.scale = (max(0.005, abs(x1 - x0)) / 2, max(0.005, abs(y1 - y0)) / 2, max(0.005, abs(z1 - z0)) / 2)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = o.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 3
    o.data.materials.append(mat(color, **kw))
    return o


def wall_item(px0, py0, px1, py1, color, depth=0.06, out=0.0, **kw):
    """A flat thing on the back wall (board, window, poster), matching a screen rectangle."""
    x0, z1 = to_world(px0, py0)
    x1, z0 = to_world(px1, py1)
    return box(x0, x1, z0, z1, -out - depth, -out, color, bevel=0.01, **kw)


def floor_item(px0, px1, py_top, py_bottom, yw_front, depth, color, **kw):
    """A thing standing on the floor whose front face appears at the given screen box."""
    x0, z1 = to_world(px0, py_top, yw_front)
    x1, _ = to_world(px1, py_top, yw_front)
    return box(x0, x1, 0.0, max(0.05, z1), yw_front, yw_front + depth, color, **kw)


def sky_colors(hour):
    if hour < 5.5 or hour >= 20.5:
        return "#0b132b", "#1d3557", True
    if hour < 8:
        return "#ffb4a2", "#ffe5b4", False
    if hour < 17:
        return "#74c0fc", "#d0ebff", False
    return "#f08c5a", "#ffd6a5", False


def hour_of(clock):
    try:
        hm, ap = clock.split(" ")
        h, m = hm.split(":")
        return int(h) % 12 + (12 if ap == "PM" else 0) + int(m) / 60
    except Exception:
        return 12.0


def window(px0, py0, px1, py1, hour):
    top, bottom, night = sky_colors(hour)
    wall_item(px0 - 14, py0 - 14, px1 + 14, py1 + 14, "#f4f1ea", depth=0.08, out=0.0)
    wall_item(px0, py0, px1, py1, bottom, depth=0.02, out=0.081, emit=0.9 if not night else 0.5, rough=1)
    xm = (px0 + px1) / 2
    ym = (py0 + py1) / 2
    wall_item(xm - 6, py0, xm + 6, py1, "#f4f1ea", depth=0.05, out=0.1)
    wall_item(px0, ym - 6, px1, ym + 6, "#f4f1ea", depth=0.05, out=0.1)


def room(wall, floor, side=None):
    # back wall, floor, side walls and ceiling (all big boxes)
    box(-14, 14, -0.2, 12, 0, 0.3, wall, bevel=0)
    box(-14, 14, -0.3, 0, -14, 0.3, floor, bevel=0, rough=0.6)
    sw = side or wall
    box(-12.2, -11.9, 0, 12, -14, 0.3, sw, bevel=0)
    box(11.9, 12.2, 0, 12, -14, 0.3, sw, bevel=0)
    # skirting board along the wall/floor line
    box(-12, 12, 0, 0.12, -0.05, 0, "#ffffff", bevel=0.01)


def desk(px, width_px, yw=-2.0, color="#c08552"):
    x0, z = to_world(px, 760, yw)
    x1, _ = to_world(px + width_px, 760, yw)
    box(x0, x1, 0.74, 0.8, yw, yw + 0.7, color)
    for xx in (x0 + 0.06, x1 - 0.12):
        box(xx, xx + 0.06, 0, 0.74, yw + 0.05, yw + 0.11, "#5c4033", bevel=0.005)
        box(xx, xx + 0.06, 0, 0.74, yw + 0.59, yw + 0.65, "#5c4033", bevel=0.005)


def shelf_books(px0, px1, py, seed):
    x0, z = to_world(px0, py)
    x1, _ = to_world(px1, py)
    box(x0 - 0.1, x1 + 0.1, z - 0.04, z, -0.35, 0, "#8d6e63", bevel=0.01)
    cols = ["#e63946", "#457b9d", "#2a9d8f", "#f4a261", "#8338ec", "#ffbe0b"]
    x = x0
    i = seed
    while x < x1 - 0.12:
        w = 0.1 + (i * 7 % 5) * 0.012
        hgt = 0.55 + (i * 37 % 40) / 100
        box(x, x + w, z, z + hgt, -0.3, -0.05, cols[i % 6], bevel=0.008)
        x += w + 0.015
        i += 1


def lights(hour, warm_lamp=False):
    top, bottom, night = sky_colors(hour)
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*hex_rgb(bottom), 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.2 if night else 0.35
    # a big soft key light from the camera side, a fill, and a sun through the windows
    bpy.ops.object.light_add(type="AREA", location=(-5, -9, 7))
    k = bpy.context.object
    k.data.energy = 1500 if not night else 700
    k.data.size = 8
    k.data.color = (1.0, 0.95, 0.88) if not night else (1.0, 0.78, 0.55)
    k.rotation_euler = (math.radians(55), 0, math.radians(-25))
    bpy.ops.object.light_add(type="AREA", location=(6, -8, 4))
    f = bpy.context.object
    f.data.energy = 450
    f.data.size = 10
    f.data.color = (0.85, 0.9, 1.0)
    f.rotation_euler = (math.radians(65), 0, math.radians(35))
    if not night:
        bpy.ops.object.light_add(type="SUN", location=(0, 0, 10))
        s = bpy.context.object
        s.data.energy = 0.8 if 8 <= hour < 17 else 0.5
        s.data.color = (1, 0.96, 0.9) if 8 <= hour < 17 else (1, 0.75, 0.55)
        s.data.angle = math.radians(8)
        s.rotation_euler = (math.radians(50), 0, math.radians(-30))


def outdoor(hour, park):
    top, bottom, night = sky_colors(hour)
    box(-60, 60, -0.3, 0, -40, 40, "#80b918" if park else "#adb5bd", bevel=0, rough=0.9)
    if not park:
        box(-60, 60, -0.29, 0.01, -9, -3, "#495057", bevel=0, rough=0.8)
    # sky dome colour through the world
    trees = [-6.5, 1.5, 7.5] if park else [6.0, 8.0, 10.0]
    for i, tx in enumerate(trees):
        box(tx - 0.15, tx + 0.15, 0, 2.6, 2 + i, 2.3 + i, "#7f5539", bevel=0.02)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1.4, location=(tx, 2.15 + i, 3.6))
        bpy.context.object.data.materials.append(mat("#55a630"))
        bpy.ops.object.shade_smooth()
    if not park:
        cols = ["#ffadad", "#ffd6a5", "#caffbf", "#bdb2ff"]
        for i in range(4):
            x0 = -11 + i * 3.6
            box(x0, x0 + 3.0, 0, 4.2 + (i % 2) * 0.6, 3, 6, cols[i], bevel=0.05)
            bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=2.4, depth=1.4, location=(x0 + 1.5, 4.5, 4.9 + (i % 2) * 0.6), rotation=(0, 0, math.radians(45)))
            bpy.context.object.data.materials.append(mat("#9d0208"))
    else:
        bpy.ops.mesh.primitive_cylinder_add(radius=3.2, depth=0.05, location=(5.5, -2.5, 0.01))
        bpy.context.object.data.materials.append(mat("#4cc9f0", rough=0.15))
        box(-2.2, 0.2, 0.42, 0.5, -1.2, -0.7, "#9c6644")
    sc = bpy.context.scene
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    grad = nt.nodes.new("ShaderNodeTexGradient")
    grad.gradient_type = "LINEAR"
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, math.radians(90), 0)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (*hex_rgb(bottom), 1)
    ramp.color_ramp.elements[1].color = (*hex_rgb(top), 1)
    nt.links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], grad.inputs["Vector"])
    nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], nt.nodes["Background"].inputs["Color"])
    nt.nodes["Background"].inputs["Strength"].default_value = 0.35 if night else 1.0
    bpy.ops.object.light_add(type="SUN", location=(0, 0, 10))
    s = bpy.context.object
    s.data.energy = 0.3 if night else 3.0
    s.rotation_euler = (math.radians(45), 0, math.radians(-35))


def build(setting, hour):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    night = sky_colors(hour)[2]
    if setting in ("street", "park"):
        outdoor(hour, setting == "park")
        return
    if setting == "bedroom":
        room("#cdb4db", "#d4a373")
        window(760, 170, 1140, 470, hour)
        floor_item(160, 680, 620, 770, -1.0, 2.1, "#4361ee")       # bed
        floor_item(140, 700, 760, 830, -1.05, 2.2, "#8d6e63")      # bed base
        floor_item(1680, 1760, 540, 860, -0.6, 0.4, "#8d6e63")     # lamp stand
        wall_item(1240, 250, 1540, 440, "#fffdf4", out=0.0)        # note board
    elif setting == "bathroom":
        room("#a8dadc", "#f1faee")
        wall_item(740, 150, 1180, 490, "#e3f2fd", rough=0.05, metal=0.3)
        floor_item(820, 1100, 600, 860, -0.5, 0.5, "#ffffff")
    elif setting == "kitchen":
        room("#ffe8d6", "#b5838d")
        window(180, 160, 540, 440, hour)
        floor_item(0, 760, 600, 860, -0.6, 0.6, "#ddbea9")
        floor_item(1460, 1700, 240, 860, -0.5, 0.7, "#e9ecef", rough=0.3)
        desk(980, 360, yw=-2.2)
        wall_item(1450, 270, 1720, 470, "#fffdf4", out=0.75)
    elif setting == "classroom":
        room("#e9edc9", "#ccd5ae")
        wall_item(460, 100, 1460, 560, "#8d6e63")
        wall_item(480, 120, 1440, 540, "#ffffff", out=0.06, rough=0.25)
        window(90, 180, 370, 480, hour)
        desk(140, 240)
        desk(1560, 240)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.48, depth=0.06, location=(to_world(1640, 190)[0], -0.05, to_world(1640, 190)[1]), rotation=(math.radians(90), 0, 0))
        bpy.context.object.data.materials.append(mat("#ffffff"))
    elif setting == "hallway":
        room("#f1f3f5", "#ced4da")
        for i in range(7):
            wall_item(60 + i * 150, 300, 200 + i * 150, 860, "#4dabf7" if i % 2 else "#339af0", depth=0.5, metal=0.4, rough=0.35)
        wall_item(1200, 190, 1620, 480, "#d4a373")
    elif setting == "cafeteria":
        room("#fff3bf", "#e9c46a")
        wall_item(640, 90, 1280, 360, "#2b2d42")
        floor_item(0, 420, 560, 860, -0.7, 0.7, "#adb5bd", metal=0.5, rough=0.3)
        desk(1300, 520, yw=-2.0, color="#e07a5f")
    elif setting == "lab":
        room("#dee2e6", "#adb5bd")
        wall_item(540, 90, 1380, 490, "#8d6e63")
        wall_item(560, 110, 1360, 470, "#264653", out=0.06)
        shelf_books(80, 420, 460, 3)
        floor_item(1440, 1920, 620, 860, -0.8, 0.8, "#495057")
    elif setting == "gym":
        room("#ffe066", "#e9a35a")
        wall_item(700, 50, 1220, 260, "#212529")
        wall_item(1640, 260, 1820, 380, "#ffffff")
        for i in range(3):
            wall_item(120 + i * 160, 120, 240 + i * 160, 240, ["#e63946", "#457b9d", "#2a9d8f"][i])
    elif setting == "library":
        room("#e3d5ca", "#a98467")
        for r in range(3):
            shelf_books(60, 620, 330 + r * 190, r)
            shelf_books(1300, 1860, 330 + r * 190, r + 4)
        wall_item(740, 80, 1180, 220, "#2a9d8f")
        desk(760, 400, yw=-2.2)
    elif setting == "office":
        room("#cad2c5", "#52796f")
        window(140, 160, 500, 480, hour)
        wall_item(700, 200, 870, 330, "#ffffff")
        wall_item(920, 230, 1090, 360, "#ffffff")
        wall_item(1280, 200, 1660, 470, "#fff9db")
        desk(1120, 700, yw=-1.8, color="#6f4518")
    elif setting == "stage":
        room("#2b2d42", "#7f5539")
        wall_item(540, 70, 1380, 490, "#111111")
        wall_item(560, 90, 1360, 470, "#1d3557", out=0.06, emit=0.4)
        for side in (-1, 1):
            box(side * 12 - side * 4.5, side * 12, 0, 12, -1.0, -0.5, "#9d0208", bevel=0.1, rough=0.95)
        floor_item(1360, 1480, 640, 860, -0.8, 0.5, "#6f4518")
        bpy.ops.object.light_add(type="SPOT", location=(0, -6, 9))
        sp = bpy.context.object
        sp.data.energy = 4000
        sp.data.spot_size = math.radians(40)
        sp.rotation_euler = (math.radians(35), 0, 0)
    elif setting == "newsroom":
        room("#1d3557", "#0b132b")
        wall_item(1040, 110, 1800, 550, "#111111")
        wall_item(1060, 130, 1780, 530, "#457b9d", out=0.06, emit=0.6)
        floor_item(200, 960, 700, 860, -0.9, 0.9, "#e63946")
    elif setting == "lecture":
        room("#b08968", "#7f5539")
        wall_item(270, 130, 1650, 470, "#5e3b23")
        wall_item(300, 150, 1620, 450, "#2f3e46", out=0.06)
        for r in range(3):
            yw = -1.5 - r * 1.6
            x0, z = to_world(0, 600 + r * 90, yw)
            box(-12, 12, z - 0.2, z, yw, yw + 0.5, "#6f4518")
        wall_item(60, 120, 220, 300, "#7b2cbf")
    elif setting == "bus":
        room("#ffd166", "#6c757d")
        window(40, 190, 1880, 490, hour)
        for i in range(4):
            x0, _ = to_world(120 + i * 480, 700, -1.2)
            box(x0, x0 + 0.6, 0.45, 1.6, -1.2, -0.7, "#1971c2")
            box(x0, x0 + 2.0, 0.4, 0.62, -1.4, -0.7, "#1971c2")
    else:
        room("#e9ecef", "#ced4da")
    lights(hour)


def render(path, samples):
    sc = bpy.context.scene
    bpy.ops.object.camera_add(location=(0, -D, H), rotation=(math.radians(90), 0, 0))
    cam = bpy.context.object
    cam.data.lens = FOCAL
    cam.data.sensor_width = SENSOR
    cam.data.sensor_fit = "HORIZONTAL"
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception:
        sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"
    sc.view_settings.exposure = -0.05
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = path
    try:
        bpy.ops.render.render(write_still=True)
    except RuntimeError as e:
        # the GPU can be busy (another render running): fall back to the processor
        print("GPU render failed, retrying on the CPU:", str(e).splitlines()[0], flush=True)
        sc.cycles.device = "CPU"
        bpy.ops.render.render(write_still=True)


for p in JOB["plates"]:
    path = os.path.join(OUT, f"{p['id']}.png")
    if os.path.exists(path):
        continue
    build(p["setting"], hour_of(p.get("clock") or "12:00 PM"))
    render(path, int(JOB.get("samples", 48)))
    print("PLATE", p["id"], p["setting"], flush=True)
