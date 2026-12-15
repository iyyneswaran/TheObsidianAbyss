"""Blender 5 builder for the 3D Dungeon. Run on a fresh factory scene.

Author in Three.js space (Y up, faces -Z). One mesh per pivot keeps the
articulation independent of Blender and gives the game one draw per joint.
"""

import math
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
target = root / "apps/web/public/assets/descent"
source = root / "assets-source/descent"
sys.path.insert(0, str(root / "tools"))


# Store surface response separately from the paint. Blender and the game
# both read metalness and radiance from the same two-channel UV layer.
def alloy(rgb):
    return (rgb, 0.84, 0)


def radiant(rgb, energy=1):
    return (rgb, 0.06, energy)


gold = alloy(0xFFC566)
edge = alloy(0xFFE4A1)
bronze = alloy(0xB26B33)
silver = alloy(0xD6EEFF)
ebony = alloy(0x403343)
hide = 0x491F21
ink = 0x170F20
sides = (-1, 1)


def enamel():
    mat = bpy.data.materials.new("Silk, enamel and witchlight")
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    paint = tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Inlay"
    paint.location = (-740, 260)
    response = tree.nodes.new("ShaderNodeUVMap")
    response.location = (-930, -60)
    channels = tree.nodes.new("ShaderNodeSeparateXYZ")
    channels.location = (-720, -60)
    tree.links.new(response.outputs[0], channels.inputs[0])
    tree.links.new(paint.outputs[0], bsdf.inputs["Base Color"])
    tree.links.new(paint.outputs[0], bsdf.inputs["Emission Color"])
    tree.links.new(channels.outputs[0], bsdf.inputs["Metallic"])
    intensity = tree.nodes.new("ShaderNodeMath")
    intensity.operation = "MULTIPLY_ADD"
    intensity.location = (-470, -220)
    intensity.inputs[1].default_value = -4
    intensity.inputs[2].default_value = 4
    tree.links.new(channels.outputs[1], intensity.inputs[0])
    tree.links.new(intensity.outputs[0], bsdf.inputs["Emission Strength"])
    bsdf.inputs["Roughness"].default_value = 0.43
    return mat


def convert(p):
    return (p[0], -p[2], p[1])


def steps(count):
    return [i / count for i in range(count + 1)]


def bezier(a, b, c, d, count=12):
    a, b, c, d = map(Vector, (a, b, c, d))
    return [
        a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t**3
        for t in steps(count)
    ]


class Part:
    def __init__(self, name, center, parent=None):
        self.name = name
        self.center = Vector(center)
        self.parent = parent
        self.v, self.f = [], []
        self.colors, self.response = [], []

    def vertex(self, p, paint, shade):
        self.v.append(convert(Vector(p) - self.center))
        col, metal, glow = paint if isinstance(paint, tuple) else (paint, 0, 0)
        self.colors.append(
            tuple(min(1, ((col >> k) & 255) * shade / 255) for k in (16, 8, 0)) + (1,)
        )
        self.response.append((metal, 1 - glow))

    def surface(self, color, lines, wrap=True, flat=False):
        start = len(self.v)
        n = len(lines[0])
        for j, line in enumerate(lines):
            for i, point in enumerate(line):
                shade = 1 + 0.033 * sin(j * 35 + i * 7)
                if callable(color):
                    paint, shade = color(i / (n if wrap else n - 1), j / (len(lines) - 1))
                else:
                    paint = color
                self.vertex(point, paint, shade)
                if j and (i or wrap):
                    b = start + j * n + i
                    a = b - 1 if i else b + n - 1
                    self.f.append((a - n, a, b, b - n, flat))

    def grid(self, color, point, cols, rows):
        self.surface(color, [[point(u, v) for u in steps(cols)] for v in steps(rows)], False)

    def lathe(self, color, profile, n=24, fold=0):
        lines = []
        for y, rx, rz, *offset in profile:
            x, z = offset or (0, 0)
            line = []
            for i in range(n):
                a = tau * i / n
                f = 1 + fold * (sin(7 * a + y * 3) + 0.48 * sin(11 * a))
                line.append((x + rx * cos(a) * f, y, z + rz * sin(a) * f))
            lines.append(line)
        self.surface(color, lines)

    def oval(self, color, x, y, z, w, h, d, n=10):
        profile = [
            (y + h * sin(t), w * cos(t), d * cos(t), x, z)
            for t in [pi * (i / max(5, n // 2) - 0.5) for i in range(max(5, n // 2) + 1)]
        ]
        self.lathe(color, profile, n)

    def pipe(self, color, path, radius, n=6, *, flat=False):
        lines = []
        direction = None
        path = list(map(Vector, path))
        for i, p in enumerate(path):
            tangent = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if direction is None:
                direction = tangent.orthogonal()
            b = direction.cross(tangent).normalized()
            direction = tangent.cross(b).normalized()
            rad = radius[i] if isinstance(radius, (tuple, list)) else radius
            lines.append(
                [p + rad * (direction * cos(tau * k / n) + b * sin(tau * k / n)) for k in range(n)]
            )
        self.surface(color, lines, flat=flat)

    def band(self, color, x, y, z, w, d, r):
        self.pipe(color, [(x + w * cos(t * tau), y, z + d * sin(t * tau)) for t in steps(26)], r, 5)

    def gem(self, color, x, y, z, w, h, d):
        self.surface(
            color,
            [
                [
                    (x + w * r * cos(a), y + h * t, z + d * r * sin(a))
                    for a in [pi * i / 3 for i in range(6)]
                ]
                for t, r in [(-1, 0.01), (-0.08, 1), (0.29, 0.82), (1, 0.01)]
            ],
            flat=True,
        )

    def plume(self, color, a, b, c, d, width, depth=0.48, count=8):
        # A lifted, tapering lock. The highlights follow the curved ridge.
        path = bezier(a, b, c, d, count)
        rings = []
        for i, p in enumerate(path):
            t = i / count
            w = width * (0.02 + 0.52 * (1 - t) + 0.56 * sin(t * pi))
            rings.append(
                [
                    p + Vector((w * cos(k * pi / 4), 0, w * depth * sin(k * pi / 4)))
                    for k in range(8)
                ]
            )
        self.surface(
            lambda u, v: (color, 0.76 + 0.27 * sin(v * 3.5) + 0.065 * cos(u * 4 * pi)), rings
        )

    def finish(self):
        name = collection.name + " " + self.name
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v, [], [f[:4] for f in self.f])
        mesh.update()
        mesh.polygons.foreach_set("use_smooth", [not f[4] for f in self.f])
        paint = mesh.color_attributes.new(name="Inlay", type="BYTE_COLOR", domain="POINT")
        paint.data.foreach_set("color_srgb", [v for c in self.colors for v in c])
        uv = mesh.uv_layers.new(name="Alloy and radiance")
        uv.data.foreach_set("uv", [v for f in self.f for i in f[:4] for v in self.response[i]])
        ob = bpy.data.objects.new(name, mesh)
        ob["joint"] = self.name
        collection.objects.link(ob)
        ob.data.materials.append(mat)
        ob.parent = self.parent.ob if self.parent else pivot
        ob.location = convert(self.center - (self.parent.center if self.parent else Vector()))
        self.ob = ob
        return self


def feet(armor, trim):
    for s in sides:
        side = "L" if s < 0 else "R"
        x = s * 0.127
        thigh = Part("Hip" + side, (x, 0.927, 0))
        thigh.lathe(
            ink,
            [
                (0.42, 0.072, 0.074, x, 0),
                (0.56, 0.083, 0.091, x, -0.006),
                (0.83, 0.109, 0.115, x, 0),
                (0.96, 0.097, 0.104, x, 0),
            ],
            16,
            0.041,
        )
        thigh.finish()
        leg = Part("Knee" + side, (x, 0.462, 0), thigh)
        leg.lathe(
            hide,
            [
                (0.054, 0.069, 0.089, x, 0.012),
                (0.16, 0.059, 0.068, x, 0.007),
                (0.326, 0.084, 0.093, x, 0.014),
                (0.418, 0.08, 0.094, x, 0),
                (0.488, 0.083, 0.088, x, 0),
            ],
            16,
            0.036,
        )
        leg.oval(ink, x, 0.037, -0.05, 0.085, 0.034, 0.165, 14)
        leg.oval(hide, x, 0.083, -0.047, 0.083, 0.064, 0.159, 14)
        leg.oval(armor, x, 0.082, -0.146, 0.082, 0.054, 0.094)
        leg.oval(armor, x, 0.452, -0.065, 0.08, 0.095, 0.056)
        for h, r in [(0.143, 0.068), (0.18, 0.071), (0.397, 0.09), (0.428, 0.092)]:
            leg.band(trim, x, h, 0, r, r + 0.012, 0.006)
        leg.finish()


def arm(side, body, paint, trim, armor, *, boss=False):
    s = 1 if side == "R" else -1
    x = (0.306 if boss else 0.231) * s
    shoulder = Part("Shoulder" + side, (x, 1.402, 0), body)
    shoulder.lathe(
        paint,
        [
            (0.991, 0.066, 0.071, x, 0),
            (1.095, 0.098, 0.091, x, 0),
            (1.158, 0.084, 0.092, x, 0),
            (1.245, 0.101, 0.097, x, 0),
            (1.336, 0.127, 0.127, x, 0),
            (1.429, 0.106, 0.113, x, 0),
            (1.483, 0.045, 0.06, x, 0),
        ],
        28,
        0.075,
    )
    shoulder.band(trim, x, 1.113, 0, 0.096, 0.101, 0.009)
    shoulder.finish()
    sleeve = Part("Elbow" + side, (x, 1.075, 0), shoulder)
    sleeve.lathe(
        paint,
        [
            (0.787, 0.104, 0.11, x, 0),
            (0.81, 0.128, 0.129, x, 0),
            (0.868, 0.12, 0.117, x, 0),
            (0.998, 0.086, 0.098, x, 0),
            (1.071, 0.091, 0.093, x, 0),
            (1.133, 0.043, 0.045, x, 0),
        ],
        32,
        0.073,
    )
    sleeve.lathe(
        armor,
        [
            (0.733, 0.056, 0.064, x, 0),
            (0.799, 0.096, 0.099, x, 0),
            (0.808, 0.139, 0.135, x, 0),
            (0.864, 0.13, 0.13, x, 0),
            (0.91, 0.114, 0.124, x, 0),
            (0.956, 0.109, 0.111, x, 0),
        ],
        22,
    )
    for y, r in [(0.75, 0.07), (0.808, 0.139), (0.839, 0.135), (0.946, 0.113)]:
        sleeve.band(trim, x, y, 0, r, r, 0.007)
    for i in range(8):
        a = i * pi / 4
        sleeve.pipe(
            trim,
            [
                (x + 0.136 * cos(a - 0.33), 0.842, 0.137 * sin(a - 0.33)),
                (x + 0.117 * cos(a), 0.943, 0.117 * sin(a)),
                (x + 0.136 * cos(a + 0.33), 0.842, 0.137 * sin(a + 0.33)),
            ],
            [0.004, 0.011, 0.004],
            5,
        )
    sleeve.oval(armor, x, 0.691, 0, 0.058, 0.091, 0.07)
    grip = side == "L"
    for i in range(4):
        z = (i - 1.5) * 0.029
        if grip:
            path = [
                (x + s * 0.028, 0.687, z),
                (x + s * 0.041, 0.638, z),
                (x, 0.609, z),
                (x - s * 0.042, 0.63, z),
            ]
        else:
            tip = 0.442 if boss else 0.543
            path = [
                (x + 0.021, 0.675, z),
                (x + 0.016, 0.602, z * 1.34),
                (x - 0.011, tip + 0.034 + 0.012 * abs(1 - i), z * 2.03),
                (x - 0.055, tip + 0.013 * abs(1 - i), z * 2.24),
            ]
        sleeve.pipe(armor, path, [0.022, 0.021, 0.016, 0.002 if boss else 0.011])
        sleeve.oval(trim, *path[1], 0.018, 0.018, 0.019, 6)
    sleeve.pipe(
        armor,
        [
            (x - s * 0.029, 0.721, -0.041),
            (x - s * 0.072, 0.671, -0.078),
            (x - s * 0.069, 0.616, -0.071),
        ],
        [0.028, 0.024, 0.012],
    )
    sleeve.finish()
    return sleeve, (x, 0.651, 0)


def reliquary():
    # Carved in a single mesh. Robe flutes pool at the foot of the plinth.
    stone = 0x777084
    edge = 0xA49CAC
    recess = 0x413950
    monk = Part("Vigil", (0, 0, 0))
    monk.lathe(
        stone,
        [
            (0, 0.41, 0.33),
            (0.07, 0.451, 0.37),
            (0.28, 0.373, 0.27),
            (0.74, 0.301, 0.231),
            (1.08, 0.247, 0.195),
            (1.33, 0.29, 0.215),
            (1.449, 0.342, 0.23),
            (1.53, 0.209, 0.168),
        ],
        69,
        0.091,
    )
    monk.lathe(
        recess,
        [
            (1.399, 0.27, 0.19),
            (1.716, 0.199, 0.207),
            (1.89, 0.143, 0.157, 0, -0.04),
            (2.04, 0.01, 0.008, 0, -0.12),
        ],
        48,
        0.039,
    )
    monk.oval(0x171323, 0, 1.68, 0.168, 0.157, 0.213, 0.09)
    for s in [-1, 1]:

        def fold(u, v, s=s):
            angle = 2.34 * u - 0.329
            radius = 0.165 + 0.083 * math.sin(2.86 * v) + 0.148 * v + 0.019 * sin(13 * u - v * 4)
            return (
                s * radius * cos(angle),
                1.492 - v * 1.461 + 0.062 * sin(8 * u) * v,
                0.015 + radius * sin(angle) * 0.84,
            )

        monk.surface(stone, [[fold(i / 39, j / 18) for i in range(40)] for j in range(19)], False)
        monk.pipe(edge, [fold(0.58, j / 27) for j in range(28)], 0.021)
        monk.pipe(
            stone,
            [
                (s * 0.23, 1.437, 0.013),
                (s * 0.38, 1.236, 0.127),
                (s * 0.216, 1.233, 0.29),
                (s * 0.085, 1.295, 0.338),
            ],
            [0.136, 0.156, 0.099, 0.077],
            18,
        )
        monk.oval(edge, s * 0.065, 1.281 - 0.04 * s, 0.342, 0.089, 0.054, 0.063)
        for j in range(4):
            monk.pipe(
                edge,
                [(s * 0.104, 1.313 - j * 0.019, 0.376), (-s * 0.018, 1.314 - j * 0.019, 0.386)],
                0.012,
            )
        monk.pipe(
            stone,
            [
                (0, 1.928, 0.161),
                (s * 0.137, 1.831, 0.191),
                (s * 0.194, 1.627, 0.184),
                (s * 0.302, 1.491, 0.105),
                (s * 0.401, 1.389, 0.027),
            ],
            [0.031, 0.042, 0.05, 0.078, 0.05],
            12,
        )
        for j in range(3):
            monk.pipe(
                edge,
                [
                    (s * 0.131, 1.564, 0.193 - j * 0.025),
                    (s * 0.37, 1.428 - j * 0.041, 0.183),
                    (s * 0.457, 1.348 - j * 0.035, 0.061),
                ],
                0.021,
            )
    monk.pipe(
        edge,
        [(0, 0.1, 0.341), (0, 0.95, 0.341), (0, 1.166, 0.339), (0, 1.458, 0.339)],
        [0.015, 0.088, 0.054, 0.027],
        6,
    )
    monk.pipe(
        edge, [(-0.262, 1.127, 0.34), (0, 1.19, 0.34), (0.262, 1.127, 0.34)], [0.016, 0.055, 0.016]
    )
    monk.oval(edge, 0, 1.446, 0.341, 0.056, 0.058, 0.056)
    monk.finish()


def start(name):
    global collection, pivot
    collection = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(collection)
    pivot = bpy.data.objects.new(name, None)
    collection.objects.link(pivot)


def export(name, groups):
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    for group in groups:
        for ob in bpy.data.collections[group].objects:
            ob.select_set(True)
    path = target / (name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        use_selection=True,
        export_yup=True,
        export_vertex_color="ACTIVE",
        export_extras=True,
        export_materials="NONE",
        export_animations=False,
        export_meshopt_compression_enable=True,
    )
    print(path.name, path.stat().st_size, "bytes")


def build():
    from descent_shadows import overlord, sentinel
    from descent_wizards import orders, wizard

    global mat
    scene = bpy.context.scene
    if bpy.data.filepath or set(bpy.data.objects.keys()) - {"Cube", "Camera", "Light"}:
        raise RuntimeError("Start a separate Blender process with --factory-startup.")
    scene.name = "The Obsidian Abyss"
    for ob in list(scene.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    target.mkdir(parents=True, exist_ok=True)
    source.mkdir(parents=True, exist_ok=True)
    mat = enamel()
    for kind in orders:
        start(kind)
        wizard(kind)
    export("arcanist", orders)
    for kind, sculpt in [("sentinel", sentinel), ("overlord", overlord)]:
        start(kind)
        sculpt()
        export(kind, [kind])
    if not (target / "vigil.glb").exists():
        start("reliquary")
        reliquary()
        export("vigil", ["reliquary"])
        collection.hide_render = True
        collection.hide_viewport = True
    arrange(list(orders) + ["sentinel", "overlord"])
    studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(source / "Court.blend"), compress=True, copy=True)


def arrange(names):
    # Pose editable joint objects for the source file after exporting neutral rigs.
    from mathutils import Quaternion

    for i, name in enumerate(names):
        actor = bpy.data.objects[name]
        enemy = name in ("sentinel", "overlord")
        actor.location = ((3 - i) * 1.87, 0, 0)
        if enemy:
            actor.location = (-16.1, 0, 0) if name == "sentinel" else (-11.7, 0, 0.37)
        actor.rotation_euler.z = -0.21 if enemy else (i - 3) * 0.12
        height = {"sentinel": 1.45, "overlord": 2.04}.get(name, 1)
        actor.scale = (height,) * 3
        joints = {o["joint"]: o for o in actor.children_recursive}
        joints["Cowl"].rotation_euler.z = -0.71 * actor.rotation_euler.z
        joints["Cowl"].rotation_euler.x = 0.046
        joints["Mantle"].rotation_euler.z = 0.09 if enemy else -0.086
        for sign in sides:
            side = "L" if sign < 0 else "R"
            spread = 1.09 if name == "overlord" else 0.697 if sign < 0 else 0.412
            lift = -0.064 if sign < 0 else 0.269 + 0.249 * cos(3 * i)
            joints["Shoulder" + side].rotation_euler = (lift, -sign * spread, 0)
            bend = 1.542 if sign < 0 or name == "overlord" else 0.82 + 0.46 * cos(4 * i)
            joints["Elbow" + side].rotation_euler.x = bend
            if name != "overlord":
                joints["Hip" + side].rotation_euler.y = -0.111 * sign
                joints["Hip" + side].rotation_euler.x = 0.081 * sign
        bpy.context.view_layer.update()
        staff = joints["FocusL"]
        upright = Quaternion((0, 1, 0), 0 if name == "sentinel" else -0.118)
        staff.rotation_euler = (
            staff.parent.matrix_world.to_quaternion().inverted() @ upright
        ).to_euler()
        if name == "sentinel":
            joints["FocusR"].rotation_euler.x = 1.91
    for ob in bpy.context.selected_objects:
        ob.select_set(False)
    bpy.context.view_layer.update()


def studio():
    """A separate display set for the editable Blender source and the two cast plates."""
    scene = bpy.context.scene
    stage = bpy.data.collections.new("Studio")
    scene.collection.children.link(stage)
    scene.eevee.taa_render_samples = 32
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = 2600
    scene.render.resolution_y = 680
    scene.render.film_transparent = False
    bg = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.065, 0.057, 0.14, 1)
    bg.inputs[1].default_value = 0.41

    def place(name, data, at, look):
        obj = bpy.data.objects.new(name, data)
        stage.objects.link(obj)
        obj.location = at
        obj.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        return obj

    def lamp(name, at, look, tint, power, width):
        light = bpy.data.lights.new(name, "AREA")
        light.color = tint
        light.energy = power
        light.shape = "DISK"
        light.size = width
        place(name, light, at, look)

    floor = bpy.data.meshes.new("Cyclorama")
    path = (
        [(9, -0.012), (-2, -0.012)]
        + [(-2 - 2 * sin(t * pi / 2), 1.988 - 2 * cos(t * pi / 2)) for t in steps(16)[1:]]
        + [(-4, 15)]
    )
    floor.from_pydata(
        [(x, y, z) for y, z in path for x in [-26, 19]],
        [],
        [(i, i + 2, i + 3, i + 1) for i in range(0, len(path) * 2 - 2, 2)],
    )
    floor.update()
    for poly in floor.polygons:
        poly.use_smooth = True
    velvet = bpy.data.materials.new("Indigo stage")
    velvet.use_nodes = True
    node = next(n for n in velvet.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    node.inputs["Base Color"].default_value = (0.008, 0.009, 0.024, 1)
    node.inputs["Roughness"].default_value = 0.76
    node.inputs["Specular IOR Level"].default_value = 0.09
    floor.materials.append(velvet)
    stage.objects.link(bpy.data.objects.new("Display floor", floor))
    for x in [-16, -11, -5, 0, 5]:
        lamp("Amber silk", (x + 1.9, 3.3, 4.8), (x, 0, 1), (1, 0.76, 0.53), 257, 2.5)
        lamp("Moonlight", (x - 1.5, -1, 4.1), (x, 0.15, 1.1), (0.46, 0.64, 1), 384, 2.5)
        lamp("Softbox", (x, 3, 1.25), (x - 0.31, 0, 1.37), (0.72, 0.78, 1), 52, 1.94)
        lamp("Violet wash", (x, -1, 1.1), (x, -4, 2.2), (0.43, 0.2, 1), 122, 3)

    def camera(name, x, z, width):
        lens = bpy.data.cameras.new(name)
        lens.type = "ORTHO"
        lens.ortho_scale = width
        return place(name, lens, (x, 17, z + 2.1), (x, 0, z))

    sentinel_view = camera("The sentinels", -13.02, 2.55, 10.95)
    scene.camera = camera("The seven orders", -0.217, 1.2, 13.68)
    scene.name = "The seven orders"
    scene.render.filepath = "//wizards.png"
    enemies = scene.copy()
    # Keep this second scene when saving before any window has displayed it.
    enemies.use_fake_user = True
    enemies.name = "The Shadow Court"
    enemies.camera = sentinel_view
    enemies.render.resolution_x = 1980
    enemies.render.resolution_y = 1100
    enemies.render.filepath = "//overlord.png"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.shading.color_type = "VERTEX"
                view.overlay.show_overlays = False
                view.region_3d.view_perspective = "CAMERA"
                view.region_3d.view_camera_zoom = 12


if __name__ == "__main__":
    import descent_models

    descent_models.build()
