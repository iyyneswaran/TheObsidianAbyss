"""Veyra, the Eclipse Wyrm. Run with Blender in a fresh factory session.

All measurements use game axes (+Y up, +Z towards the muzzle). Build continuous
lofted surfaces, then follow those same surfaces for the overlapping scales.
The GLB uses the same vertex colours and material masks as the Blender studio.
"""

import sys
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector as V

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
import descent_models as mesh
from descent_models import Part, bezier, convert, radiant, sides, steps

rng = Random(1927)
skin, oxblood, scarlet, ruby = 0x761012, 0x410D14, 0xBE2516, 0x9C1711
scales = (0xAF2419, 0x8A1816, 0x9B1611, 0x81130F, 0xB62616)
dark, coal, horn, flint = 0x250F15, 0x211B21, 0x443131, 0x72534A
belly, amber, sand, bone = 0xF5C586, 0xD4773C, 0xE39F5E, 0xFFF0CF


def mix(a, b, t):
    t = min(1, max(0, t))
    return sum(round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k for k in (0, 8, 16))


def spline(points, t):
    """Catmull-Rom interpolation of the cross section centres and radii."""
    w = min(1, max(0, t)) * (len(points) - 1)
    i = min(len(points) - 2, int(w))
    f = w - i
    a, b, c, d = (points[max(0, min(len(points) - 1, i + j))] for j in (-1, 0, 1, 2))
    return [
        y + 0.5 * f * ((z - x) + f * ((2 * x - 5 * y + 4 * z - q) + f * (3 * y - 3 * z + q - x)))
        for x, y, z, q in zip(a, b, c, d)
    ]


def sweep(obj, color, knots, count=6, n=14, flat=False):
    data = [spline(knots, t) for t in steps(count * (len(knots) - 1))]
    obj.pipe(color, [v[:3] for v in data], [max(0.001, v[3]) for v in data], n, flat=flat)


def thorn(obj, a, b, c, d, r, start=oxblood, tip=coal, rings=0, n=12):
    curve = bezier(a, b, c, d, max(9, rings * 4))
    sizes = []
    for t in steps(len(curve) - 1):
        relief = 1 + (0.068 * cos((t + 0.024 * sin(12 * t)) * rings * tau) if rings else 0)
        sizes.append(r * (0.004 + (1 - t) ** 0.83 * relief))

    def paint(u, v):
        return mix(start, tip, v**0.82), (
            0.62 + 0.31 * sin(v * pi) + 0.112 * sin(u * tau * 5) + 0.087 * cos(v * rings * tau)
        )

    obj.pipe(paint, curve, sizes, n)


def loft(profile, lateral=False):
    """Cross section at each point. The tail can turn sideways, the neck can rear up."""

    def frame(t):
        row = spline(profile, t)
        tangent = (
            V(spline(profile, t + 0.0002)[:3]) - V(spline(profile, t - 0.0002)[:3])
        ).normalized()
        side = V((0, 1, 0)).cross(tangent).normalized() if lateral else V((1, 0, 0))
        return V(row[:3]), side, tangent.cross(side).normalized(), row[3], row[4]

    def point(t, angle, lift=0):
        p, side, up, rx, ry = frame(t)
        return p + side * (sin(angle) * (rx + lift)) + up * (cos(angle) * (ry + lift))

    return point


def scale_field(obj, section, rows, around, span, base=skin, boost=1):
    """Keel-shaped overlapping shields, each with a lifted tip and dark recessed root."""
    for j in range(rows):
        t = (j + 0.5) / rows
        for i in range(-around, around + 1):
            a = (i + 0.5 * (j % 2)) * span / around
            if abs(a) > span:
                continue
            c = mix(base, rng.choice(scales), 0.67)
            light = rng.uniform(0.89, 1.07) * boost
            h = light * (0.037 + 0.047 * sin(pi * t))
            pts = []
            for x, w, height in (
                (0.57, 0.24, 0.001),
                (0.22, 0.56, 0.46),
                (-0.27, 0.5, 0.91),
                (-0.57, 0.29, 1.0),
                (-0.89, 0.009, 0.773),
            ):
                pts.append(
                    [
                        section(
                            t + x / rows,
                            a + u * w * span / around,
                            h * height * (1 - 0.88 * abs(u) ** 1.4) + 0.002,
                        )
                        for u in (-1, -0.42, 0, 0.42, 1)
                    ]
                )
            obj.surface(
                lambda u, v, c=c, light=light: (
                    c,
                    light * (0.53 + 0.48 * v + 0.29 * sin(pi * u) - 0.121 * sin(5 * pi * u) ** 2),
                ),
                list(reversed(pts)),
                False,
            )


def scutes(obj, section, rows, width):
    """Overlapping ventral plates. Keep their midlines continuous over the S curve."""
    for j in range(rows):
        p = []
        for t, lift in [(-0.63, 0.005), (-0.48, 0.066), (-0.23, 0.087), (0.56, 0.003)]:
            p.append(
                [
                    section(
                        (j + 0.53 + t + 0.38 * abs(s) ** 1.45) / rows,
                        pi + width * s,
                        lift * (1 - 0.59 * abs(s)),
                    )
                    for s in [u * 2 - 1 for u in steps(12)]
                ]
            )
        obj.surface(
            lambda u, v: (
                mix(belly, amber, abs(2 * u - 1) ** 1.57),
                0.61 + 0.46 * sin(v * pi) + 0.12 * v,
            ),
            p,
            False,
        )


def crest(obj, section, n, h):
    for i in range(n):
        t = (i + 0.6) / n
        r = section(t, 0)
        forward = (section(t + 0.011, 0) - section(t - 0.011, 0)).normalized()
        up = (section(t, 0, 0.1) - r).normalized()
        k = h * (0.31 + 0.69 * t**0.71) * (1 if i % 2 else 0.76)
        thorn(
            obj,
            r - up * 0.12,
            r + up * k * 0.71 - forward * 0.14,
            r + up * k * 0.85 - forward * k * 0.47,
            r + up * k - forward * k * 0.96,
            k * 0.23,
            ruby,
            coal,
            3,
        )
        for s in sides:
            base = section(t, 0.37 * s)
            thorn(
                obj,
                base - up * 0.035,
                base + up * k * 0.23,
                base + up * k * 0.38 - forward * k * 0.24,
                base + up * k * 0.47 - forward * k * 0.8 + V((s * k * 0.23, 0, 0)),
                k * 0.118,
                scarlet,
                oxblood,
            )


def trunk():
    body = Part("Trunk", (0, 2.76, -0.1))
    section = loft(
        [
            (0, 2.63, -4.94, 0.51, 0.56),
            (0, 2.72, -4.14, 1.07, 1.07),
            (0, 2.76, -2.93, 1.49, 1.45),
            (0, 2.81, -1.8, 1.44, 1.37),
            (0, 2.96, -0.33, 1.68, 1.65),
            (0, 3.16, 0.87, 1.74, 1.94),
            (0, 3.44, 1.57, 1.43, 1.67),
            (0, 3.71, 1.99, 1.03, 1.05),
            (0, 3.87, 2.2, 0.12, 0.16),
        ]
    )
    body.surface(
        lambda u, v: (mix(oxblood, skin, 0.76 + 0.22 * cos(tau * u)), 0.86 + 0.14 * sin(v * pi)),
        [[section(t, tau * i / 48) for i in range(48)] for t in steps(50)],
    )
    scale_field(body, section, 20, 8, 2.41)
    scutes(body, section, 16, 0.8)
    crest(body, section, 12, 0.63)
    body.finish()
    neck = Part("Neck", (0, 3.25, 1.24), body)
    collar = loft(
        [
            (0, 2.58, 0.63, 1.19, 1.04),
            (0, 3.02, 1.36, 1.39, 1.48),
            (0, 3.77, 1.93, 1.31, 1.39),
            (0, 4.67, 2.02, 1.04, 1.15),
            (0, 5.64, 1.71, 0.841, 0.94),
            (0, 6.59, 1.52, 0.74, 0.813),
            (0, 7.28, 1.78, 0.743, 0.8),
            (0, 7.56, 2.44, 0.767, 0.83),
            (0, 7.53, 3.08, 0.615, 0.65),
        ]
    )
    neck.surface(
        lambda u, v: (mix(oxblood, amber, max(0, -cos(u * tau)) ** 3), 0.88 + 0.11 * cos(v * 13)),
        [[collar(t, tau * i / 44) for i in range(44)] for t in steps(50)],
    )
    scale_field(neck, collar, 22, 8, 2.36, ruby)
    scutes(neck, collar, 18, 0.855)
    crest(neck, collar, 13, 1.01)
    for s in sides:
        for i in range(7):
            t = 0.39 + i * 0.068
            a = collar(t, s * 0.81)
            reach = 0.33 + 0.105 * i
            thorn(
                neck,
                a,
                a + V((s * 0.42, 0.08, -0.34)),
                a + V((s * 0.63, 0.15, -0.73)),
                a + V((s * reach, 0.47 - i * 0.04, -0.86)),
                0.173,
                ruby,
                coal,
            )
    neck.finish()
    return body, neck


def tail(body):
    section = loft(
        [
            (6.208, 3.072, -4.642, 0.017, 0.017),
            (7.113, 2.65, -5.013, 0.16, 0.201),
            (7.25, 1.715, -5.963, 0.23, 0.283),
            (5.86, 1.25, -6.68, 0.31, 0.36),
            (4.66, 0.94, -6.51, 0.4, 0.43),
            (3.2, 0.81, -6.5, 0.523, 0.55),
            (1.58, 1.09, -6.37, 0.668, 0.65),
            (0.55, 1.72, -5.54, 0.79, 0.77),
            (0.08, 2.33, -4.62, 0.98, 0.97),
            (0, 2.72, -3.6, 1.13, 1.14),
        ],
        True,
    )
    fin = Part("Tail", (0, 2.6, -3.67), body)
    fin.surface(
        lambda u, v: (
            mix(skin, amber, max(0, -cos(tau * u)) ** 1.6),
            0.86 + 0.14 * cos(tau * u * 5),
        ),
        [[section(t, tau * i / 32) for i in range(32)] for t in steps(74)],
    )
    scale_field(fin, section, 32, 5, 2.26, skin, 0.83)
    scutes(fin, section, 27, 0.871)
    crest(fin, section, 23, 0.76)
    for s in sides:
        thorn(
            fin,
            (7.113, 2.65, -5.013),
            (6.956, 2.959, -4.911 + s * 0.364),
            (6.46, 3.061, -4.857 + s * 0.343),
            (5.92, 3.245, -4.57),
            0.149,
            ruby,
            coal,
            4,
        )
    fin.finish()


def skull(neck):
    head = Part("Skull", (0, 7.52, 2.65), neck)
    # Flared cheeks narrowing into a long, hooked upper muzzle. Each ring carries
    # separate roof, jawline and side dimensions, so the lips meet the teeth.
    rings = [
        (1.79, 7.61, 0.16, 7.36, 7.94),
        (2.27, 7.74, 0.91, 6.86, 8.58),
        (2.94, 7.64, 1.12, 6.84, 8.72),
        (3.53, 7.64, 1.05, 6.98, 8.54),
        (3.99, 7.65, 0.814, 7.07, 8.27),
        (4.65, 7.46, 0.681, 6.99, 8.02),
        (5.16, 7.37, 0.739, 6.83, 7.94),
        (5.58, 7.24, 0.547, 6.71, 7.84),
        (5.844, 7.02, 0.196, 6.51, 7.51),
        (5.937, 6.84, 0.033, 6.58, 6.97),
    ]

    def cross(t, a, lift=0):
        z, y, w, low, top = spline(rings, t)
        c = cos(a)
        return V(((w + lift) * sin(a), y + ((top - y if c > 0 else y - low) + lift) * c, z))

    head.surface(
        lambda u, v: (
            mix(skin, scarlet, 0.45 + 0.42 * cos(u * tau)),
            0.82 + 0.189 * cos(7 * tau * u) + 0.056 * sin(v * 49),
        ),
        [[cross(t, i * tau / 44) for i in range(44)] for t in steps(47)],
    )
    scale_field(head, cross, 18, 6, 1.06, ruby, 0.85)
    head.oval(dark, 0, 7.091, 4.36, 0.69, 0.16, 1.255, 24)
    head.oval(0x672023, 0, 6.906, 3.23, 0.705, 0.67, 0.72, 24)
    chin = Part("Mandible", (0, 6.89, 3.049), head)
    chin_section = loft(
        [
            (0, 6.976, 2.88, 0.639, 0.3),
            (0, 6.825, 3.33, 0.904, 0.369),
            (0, 6.537, 3.96, 0.79, 0.243),
            (0, 6.358, 4.73, 0.588, 0.247),
            (0, 6.24, 5.317, 0.54, 0.288),
            (0, 6.36, 5.665, 0.354, 0.231),
            (0, 6.477, 5.791, 0.027, 0.032),
        ]
    )
    chin.surface(
        lambda u, v: (mix(0x3D0C16, skin, 0.52 - 0.54 * cos(u * tau)), 0.91 + 0.09 * sin(22 * v)),
        [[chin_section(t, i * tau / 32) for i in range(32)] for t in steps(26)],
    )
    tongue = loft(
        [
            (0, 6.83, 3.39, 0.443, 0.207),
            (0, 6.738, 3.89, 0.458, 0.176),
            (0, 6.617, 4.36, 0.377, 0.134),
            (0, 6.553, 4.89, 0.253, 0.108),
            (0, 6.534, 5.215, 0.15, 0.069),
            (0, 6.576, 5.441, 0.005, 0.008),
        ]
    )
    chin.surface(
        lambda u, v: (mix(0x731C26, 0xCF443A, v), 0.81 + 0.14 * sin(2 * tau * u) ** 2),
        [[tongue(t, i * tau / 20) for i in range(20)] for t in steps(23)],
    )
    thorn(
        chin,
        (0, 6.24, 5.265),
        (0, 5.977, 5.26),
        (0, 5.949, 4.88),
        (0, 5.827, 4.62),
        0.23,
        scarlet,
        coal,
        3,
    )
    # A high nasal horn and smaller, receding forehead scales.
    thorn(
        head,
        (0, 7.434, 5.49),
        (0, 7.86, 5.74),
        (0, 8.2, 5.8),
        (0, 8.724, 5.55),
        0.392,
        ruby,
        0xF3753D,
        4,
        18,
    )
    for i in range(7):
        a = cross(0.102 + i * 0.097, 0, -0.073)
        h = 0.572 - 0.047 * i
        thorn(
            head,
            a,
            a + V((0, h, 0)),
            a + V((0, h, -0.22)),
            a + V((0, h + 0.103, -0.712)),
            0.216,
            ruby,
            0xEC6639,
            0,
        )

    def facial_detail(s):
        def face(x, y, z):
            return V((s * x, y, z))

        # The recessed eye socket, amber iris, slit pupil and highlight sit
        # on a slanted plane facing both outwards and forwards.
        eye = face(0.91, 7.849, 3.899)
        outward = face(0.832, 0.193, 0.518).normalized()
        along = face(-0.545, -0.231, 0.837).normalized()
        up = outward.cross(along).normalized() * -s

        def lens(c, offset, w, h, d, shear=0):
            p = eye + outward * offset + up * shear
            head.surface(
                c,
                [
                    [
                        p + cos(t) * (w * cos(a) * along + h * sin(a) * up) + outward * d * sin(t)
                        for a in [tau * i / 24 for i in range(24)]
                    ]
                    for t in [pi * (i / 10 - 0.5) for i in range(11)]
                ][::s],
            )

        lens(0x240812, 0.004, 0.439, 0.181, 0.126)
        lens(radiant(0xFF4203, 0.57), 0.092, 0.29, 0.126, 0.09)
        lens(radiant(0xFFB321, 0.78), 0.116, 0.16, 0.114, 0.081)
        lens(0x160612, 0.195, 0.037, 0.111, 0.018)
        head.oval(
            radiant(0xFFFAAE),
            *(eye + outward * 0.208 + along * 0.061 + up * 0.052),
            0.039,
            0.034,
            0.04,
        )
        sweep(
            head,
            ruby,
            [
                (s * 0.45, 7.838, 4.531, 0.04),
                (s * 0.867, 8.039, 4.067, 0.131),
                (s * 1.133, 8.282, 3.464, 0.205),
                (s * 1.241, 8.484, 2.849, 0.166),
                (s * 1.284, 8.931, 2.176, 0.002),
            ],
        )
        sweep(
            head,
            oxblood,
            [
                (s * 0.51, 7.569, 4.443, 0.041),
                (s * 0.954, 7.649, 3.997, 0.081),
                (s * 1.102, 7.737, 3.441, 0.124),
                (s * 1.291, 7.96, 2.714, 0.005),
            ],
        )
        sweep(
            head,
            scarlet,
            [
                (s * 0.55, 7.604, 4.311, 0.02),
                (s * 0.984, 7.579, 3.802, 0.084),
                (s * 1.21, 7.712, 3.032, 0.206),
                (s * 1.388, 7.868, 2.318, 0.022),
            ],
        )
        head.oval(skin, s * 0.957, 7.466, 3.026, 0.316, 0.517, 0.672, 22)
        for j in range(3):
            y = 7.778 - j * 0.279
            thorn(
                head,
                face(0.82, y, 3.327),
                face(1.478, y - 0.06, 3.162),
                face(1.49, y + 0.23, 2.64),
                face(1.84 - j * 0.063, y + 0.5 - 0.27 * j, 1.27 - 0.14 * j),
                0.232,
                scarlet,
                oxblood,
                3,
            )
        for j in range(6):
            z = 4.069 + 0.183 * j
            x = 0.766 - 0.029 * j
            a = face(x - 0.169, 7.269 - 0.034 * j, z + 0.21)
            thorn(
                head,
                a,
                face(x + 0.094, a.y + 0.133, z + 0.11),
                face(x + 0.092, a.y + 0.226, z - 0.06),
                face(x + 0.084, a.y + 0.226, z - 0.27),
                0.136,
                ruby,
                skin,
                n=9,
            )
        # Long ridged horns, brow spurs and a fan of cartilage below each ear.
        thorn(
            head,
            face(0.641, 8.139, 3.014),
            face(1.13, 8.896, 2.447),
            face(1.536, 8.724, 0.948),
            face(1.77, 9.897, -0.504),
            0.418,
            horn,
            0x1B171C,
            13,
            19,
        )
        thorn(
            head,
            face(0.444, 8.289, 3.57),
            face(0.54, 8.73, 3.25),
            face(0.81, 8.65, 2.54),
            face(0.776, 9.254, 1.351),
            0.255,
            skin,
            coal,
            7,
            14,
        )
        for j in range(4):
            a = face(0.55 + 0.13 * j, 8.19 + 0.126 * j, 3.41 - 0.313 * j)
            thorn(
                head,
                a,
                a + face(0.207, 0.363, -0.102),
                a + face(0.23, 0.417, -0.309),
                a + face(0.194, 0.51, -0.819),
                0.199,
                scarlet,
                oxblood,
            )
        ear = face(1.017, 7.635, 2.991)
        rays = [
            face(2.256, 8.669, 0.965),
            face(2.149, 7.842, 0.619),
            face(2.241, 7.009, 0.74),
            face(1.805, 6.191, 1.207),
            face(1.369, 5.84, 1.895),
        ]
        webbing(head, ear, rays, 0.114, 0.48, False)
        head.oval(0x4E100E, s * 0.488, 7.624, 5.413, 0.174, 0.1, 0.247, 18)
        head.oval(0x1E0B0B, s * 0.539, 7.67, 5.454, 0.126, 0.078, 0.154, 16)
        sweep(
            head,
            scarlet,
            [
                (s * 0.328, 7.61, 5.704, 0.026),
                (s * 0.482, 7.758, 5.516, 0.06),
                (s * 0.555, 7.828, 5.206, 0.073),
                (s * 0.601, 7.77, 4.741, 0.005),
            ],
        )
        # The inner gums follow the teeth as the mandible moves.
        sweep(
            chin,
            0x7F2421,
            [
                (s * 0.413, 6.682, 3.136, 0.287),
                (s * 0.57, 6.566, 3.769, 0.222),
                (s * 0.44, 6.399, 4.74, 0.218),
                (s * 0.323, 6.367, 5.417, 0.172),
                (s * 0.039, 6.399, 5.621, 0.114),
            ],
        )
        sweep(
            head,
            0x691619,
            [
                (s * 0.502, 7.073, 3.177, 0.219),
                (s * 0.714, 7.185, 3.926, 0.203),
                (s * 0.545, 7.066, 4.81, 0.172),
                (s * 0.327, 6.914, 5.535, 0.162),
                (s * 0.088, 6.792, 5.73, 0.021),
            ],
        )
        # Two irregular arcs of recurved teeth, with long interlocking canines.
        for i in range(12):
            t = i / 11
            x = 0.84 - 0.37 * t**1.61
            z = 3.57 + 1.956 * t
            y = 7.212 - 0.277 * t * t - 0.049 * sin(t * 8)
            fang = (0.321 + 0.11 * sin(i * 2.144)) * (1 if i not in [3, 9] else 1.62)
            thorn(
                head,
                face(x, y, z),
                face(x + 0.014, y - fang * 0.4, z + 0.084),
                face(x - 0.05, y - fang * 0.93, z - 0.031),
                face(x - 0.094, y - fang, z - 0.154),
                0.094 if i not in [3, 9] else 0.123,
                0xBD7841,
                bone,
                0,
                9,
            )
            lo = 6.778 - 0.255 * t - 0.129 * sin(t * pi)
            fang = 0.206 + 0.102 * sin(1.5 * i) + (0.13 if i in [4, 10] else 0)
            lower = x - 0.179 - 0.081 * t**4
            thorn(
                chin,
                face(lower, lo - 0.177, z + 0.024),
                face(lower + 0.055, lo + 0.061, z + 0.121),
                face(lower + 0.045, lo + fang, z + 0.11),
                face(lower + 0.017, lo + fang, z - 0.012),
                0.091,
                amber,
                bone,
                0,
                9,
            )
        sweep(
            head,
            skin,
            [
                (s * 0.765, 7.138, 3.159, 0.186),
                (s * 0.876, 7.173, 3.654, 0.123),
                (s * 0.72, 7.177, 4.509, 0.118),
                (s * 0.634, 7.024, 5.052, 0.136),
                (s * 0.327, 6.874, 5.701, 0.128),
                (s * 0.091, 6.601, 5.875, 0.027),
            ],
        )
        sweep(
            chin,
            ruby,
            [
                (s * 0.723, 6.923, 3.088, 0.228),
                (s * 0.805, 6.722, 3.749, 0.166),
                (s * 0.637, 6.485, 4.477, 0.157),
                (s * 0.446, 6.422, 5.227, 0.167),
                (s * 0.211, 6.517, 5.67, 0.053),
            ],
        )
        for i in range(4):
            a = face(0.712 - i * 0.074, 6.624 - i * 0.093, 3.457 + i * 0.475)
            thorn(
                chin,
                a,
                a + face(0.12, -0.191, -0.16),
                a + face(0.143, -0.226, -0.265),
                a + face(0.149, -0.226, -0.539),
                0.117,
                ruby,
                coal,
            )

    for sign in sides:
        facial_detail(sign)
    head.finish()
    chin.finish()


def legs(body):
    """The front elbow folds back. The rear knee points ahead of the hock."""
    for s in sides:
        for front in (True, False):
            side = "L" if s < 0 else "R"
            step = (0.27 if front else -0.24) * s
            if front:
                x, z = 1.98, 1.68 + step
                shape = [
                    (x, 0.24, z + 0.12, 0.48, 0.48),
                    (x, 0.51, z, 0.376, 0.41),
                    (2.12, 1.15, 0.94 + step, 0.481, 0.62),
                    (2.1, 1.67, 0.455, 0.524, 0.586),
                    (1.95, 2.05, 0.692, 0.571, 0.767),
                    (1.74, 2.77, 1.233, 0.704, 0.836),
                    (1.49, 3.48, 1.128, 0.852, 0.95),
                    (1.313, 3.962, 0.876, 0.634, 0.769),
                    (1.21, 4.244, 0.74, 0.25, 0.326),
                    (1.15, 4.317, 0.622, 0.012, 0.014),
                ]
            else:
                x, z = 1.77, -3.26 + step
                shape = [
                    (x, 0.237, z + 0.21, 0.456, 0.466),
                    (x, 0.601, z - 0.14, 0.334, 0.342),
                    (1.783, 0.995, z - 0.74, 0.28, 0.336),
                    (1.817, 1.262, z - 0.816, 0.352, 0.424),
                    (1.878, 1.461, z + 0.035, 0.533, 0.548),
                    (1.886, 1.951, z + 0.923, 0.581, 0.665),
                    (1.642, 2.437, -2.315, 0.769, 0.951),
                    (1.37, 2.857, -2.953, 0.925, 1.163),
                    (1.156, 3.508, -3.126, 0.646, 0.945),
                    (0.902, 3.881, -3.176, 0.213, 0.333),
                    (0.894, 3.919, -3.188, 0.02, 0.031),
                ]
            shape = [(s * side_x, y, depth, w, d) for side_x, y, depth, w, d in shape]
            leg = Part(("Foreleg" if front else "Hindleg") + side, shape[-3][:3], body)
            section = loft(shape)
            leg.surface(
                lambda u, v: (
                    mix(oxblood, skin, 0.25 + 0.65 * v),
                    0.892 + 0.122 * sin(7 * tau * u + 2 * v),
                ),
                [[section(t, tau * i / 24) for i in range(24)] for t in steps(41)],
            )
            scale_field(leg, section, 16, 7, 3.075, oxblood, 0.88)
            # Tapered overlapping plates protecting the shins.
            for j in range(8):
                t = 0.059 + j * 0.045
                leg.grid(
                    lambda u, v: (mix(oxblood, ruby, sin(u * pi)), 0.68 + 0.45 * v),
                    lambda u, v, t=t, section=section: section(
                        t + 0.067 * v + 0.02 * (2 * u - 1) ** 2,
                        pi + 0.76 * (2 * u - 1),
                        0.009 + 0.087 * (1 - v) ** 0.71 * sin(u * pi),
                    ),
                    8,
                    3,
                )
            for j in range(4):
                t = 0.81 - j * 0.073
                r = section(t, 1.02 * s)
                l = (1 - 0.137 * j) * (0.973 if front else 0.7)
                thorn(
                    leg,
                    r - V((s * 0.083, 0, 0)),
                    r + V((s * l * 0.38, l * 0.14, -0.139)),
                    r + V((s * l * 0.46, l * 0.277, -l * 0.73)),
                    r + V((s * l * 0.468, l * 0.48, -l * 1.16)),
                    l * 0.228,
                    scarlet,
                    coal,
                    4,
                )
            a = section(0.356, 0)
            thorn(
                leg,
                a,
                a + V((0.1 * s, 0.07, -0.426)),
                a + V((0.194 * s, 0.16, -0.603)),
                a + V((0.176 * s, 0.382, -0.839)),
                0.171,
                ruby,
                coal,
                3,
            )
            leg.oval(oxblood, s * x, 0.314, z + 0.259, 0.548, 0.299, 0.62, 24)
            # Four weight-bearing toes with separate knuckles, nail beds and curved talons.
            for j in range(4):
                u = j - 1.5
                reach = (1.19 - 0.192 * abs(u)) * (1 if front else 0.928)
                tip = V((s * (x + 0.352 * u + 0.072), 0.237, z + reach))
                base = V((s * (x + 0.196 * u), 0.313, z + 0.199))
                joint = base.lerp(tip, 0.64) + V((0, 0.066, 0.019))
                sweep(leg, skin, [(*base, 0.209), (*joint, 0.194), (*tip, 0.14)], 4, 11)
                leg.oval(ruby, *joint, 0.181, 0.194, 0.213, 14)
                leg.oval(oxblood, *tip, 0.151, 0.143, 0.146, 12)
                thorn(
                    leg,
                    tip,
                    tip + V((s * 0.041 * u, 0.072, 0.184)),
                    tip + V((s * 0.061 * u, -0.116, 0.337)),
                    tip + V((s * 0.146 * u, -0.227, 0.447)),
                    0.136,
                    flint,
                    0x190F18,
                    2,
                    12,
                )
            leg.finish()


def webbing(obj, origin, rays, radius, curve, wing):
    """A fan with bowed fingers, concave free edges and billowing skin between them."""

    def bone_at(i, t):
        along = rays[i] - origin
        return origin + along * t + V((0, curve * (0.88 - 0.185 * i), -curve * 0.65)) * sin(pi * t)

    for j in range(len(rays) - 1):

        def panel(u, t, j=j):
            bow = sin(u * pi)
            depth = t * (1 - (0.214 if wing else 0.19) * bow * t * t)
            p = bone_at(j, depth).lerp(bone_at(j + 1, depth), u)
            p.y += curve * bow * depth * (0.36 + 0.49 * depth)
            p.z -= curve * bow * (0.81 * sin(pi * depth) + 0.053 * depth * cos(19 * u))
            return p

        def tissue(u, v):
            # Concentrate the darkest wine colours around the radial bones.
            light = (
                (sin(u * pi) ** 0.56)
                * (0.47 + 0.53 * sin(v * pi * 0.89))
                * (0.886 + 0.114 * sin(41 * u + 1.74 * v))
            )
            hue = mix(oxblood, 0xFFAB5B if wing else 0xF54D24, light)
            return hue, 0.78 + 0.18 * v + 0.17 * cos(pi * 2 * u) + 0.051 * sin(u * 87 + v * 2.2)

        obj.grid(
            tissue, lambda u, t: panel(u, 0.012 + 0.988 * t), 24 if wing else 8, 26 if wing else 9
        )
        line = [panel(u, 1) for u in steps(24)]
        obj.pipe(oxblood, line, radius * 0.19, 7)
        if wing:
            # Fine, branching veins follow the curvature of the actual membrane.
            for k in range(7):
                u0 = 0.127 + k * 0.122
                path = [
                    panel(u0 + 0.031 * sin(t * pi * 1.82 + k) * t, 0.13 + 0.85 * t)
                    for t in steps(18)
                ]
                obj.pipe(0x9B341D, path, [0.022 * (1 - 0.965 * t) for t in steps(18)], 5)
    for i in range(len(rays)):
        f = 1.62 if i == 0 and wing else 1
        line = [bone_at(i, t) for t in steps(31 if wing else 12)]
        radii = [
            radius * f * ((1 - t) ** 0.896 + 0.062 + 0.081 * sin(3 * t * pi) ** 8)
            for t in steps(len(line) - 1)
        ]
        obj.pipe(
            lambda u, v: (
                mix(scarlet, oxblood, v),
                0.73 + 0.33 * cos(tau * u) + 0.07 * sin(34 * v),
            ),
            line,
            radii,
            14 if wing else 9,
        )
        a = line[-1]
        d = (a - line[-2]).normalized() * radius * f
        thorn(
            obj,
            a - d * 0.78,
            a + d * 0.14,
            a + d * 0.64,
            a + d * 1.47 + V((0, -radius * 1.33, 0)),
            radius * f * 0.165,
            ruby,
            coal,
        )


def wings(body):
    def build_wing(s):

        def pt(x, y, z):
            return V((s * x, y, z))

        shoulder = pt(1.041, 4.146, 0.44)
        elbow = pt(3.262, 5.362, -2.058)
        wrist = pt(5.073, 9.188, 0.093)
        wing = Part("Wing" + ("L" if s < 0 else "R"), shoulder, body)
        sweep(
            wing,
            skin,
            [
                (*shoulder, 0.614),
                (*pt(2.098, 4.944, -0.702), 0.58),
                (*elbow, 0.391),
                (*pt(3.93, 6.856, -1.438), 0.316),
                (*pt(4.627, 8.509, -0.248), 0.24),
                (*wrist, 0.299),
            ],
            8,
            24,
        )
        sweep(
            wing,
            scarlet,
            [
                (*pt(1.21, 4.518, 0.464), 0.109),
                (*pt(2.17, 5.35, -0.427), 0.19),
                (*pt(3.266, 5.658, -1.873), 0.093),
                (*pt(3.94, 6.998, -1.16), 0.124),
                (*pt(4.572, 8.485, 0.008), 0.071),
                (*wrist, 0.126),
            ],
            6,
            12,
        )
        for i in range(7):
            t = i / 8
            a = shoulder.lerp(elbow, t)
            # Layers of upward-flaring armour tie the wing into the shoulder.
            thorn(
                wing,
                a + pt(-0.15, 0.084, 0.09),
                a + pt(0.213, 0.444, 0.034),
                a + pt(0.439, 0.668, -0.068),
                a + pt(0.571, 0.839 - 0.16 * t, -0.406),
                0.276 - 0.113 * t,
                skin,
                scarlet,
                2,
            )
        wing.oval(ruby, *wrist, 0.421, 0.457, 0.419, 22)
        thorn(
            wing,
            wrist,
            wrist + pt(-0.139, 0.387, 0.414),
            wrist + pt(-0.415, 0.628, 0.33),
            wrist + pt(-0.691, 0.729, 0.671),
            0.246,
            horn,
            bone,
            6,
            16,
        )
        for i in range(5):
            a = elbow.lerp(wrist, 0.87 - 0.127 * i)
            thorn(
                wing,
                a - pt(0.086, 0, 0.167),
                a + pt(-0.161, 0.178, 0.076),
                a + pt(-0.373, 0.327, 0.123),
                a + pt(-0.587, 0.559, 0.205),
                0.166,
                ruby,
                coal,
            )
        for t in steps(9):
            a = elbow.lerp(wrist, t)
            thorn(
                wing,
                a - pt(0.141, -0.036, 0.101),
                a + pt(0.193, 0.095, 0.172),
                a + pt(0.278, 0.316, 0.171),
                a + pt(0.315, 0.576, 0.213),
                0.149,
                skin,
                scarlet,
            )
        tips = [
            pt(12.371, 6.591, -4.03),
            pt(11.087, 3.166, -5.59),
            pt(8.36, 3.364, -6.23),
            pt(5.449, 3.229, -5.24),
            pt(3.124, 2.541, -4.703),
            pt(1.177, 3.197, -2.93),
        ]
        webbing(wing, wrist, tips, 0.207, 0.907, True)
        # Inner patagium between the elbow and flank.
        wing.grid(
            lambda u, v: (mix(oxblood, 0xE36935, 0.64 * sin(pi * u)), 0.72 + 0.17 * v),
            lambda u, v: (
                shoulder.lerp(elbow, v).lerp(tips[-1].lerp(wrist, v), u)
                - pt(0, 0.24, 0.36) * sin(pi * u) * sin(pi * v)
            ),
            18,
            14,
        )
        wing.finish()

    for sign in sides:
        build_wing(sign)


def hide():
    mat = mesh.enamel()
    mat.name = "Vermilion hide, old horn and ember"
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.491
    coord = nodes.new("ShaderNodeTexCoord")
    coord.location = (-973, -606)
    scales = nodes.new("ShaderNodeTexVoronoi")
    scales.location = (-763, -603)
    scales.feature = "DISTANCE_TO_EDGE"
    scales.inputs["Scale"].default_value = 13
    links.new(coord.outputs["Object"], scales.inputs["Vector"])
    crinkle = nodes.new("ShaderNodeBump")
    crinkle.location = (-380, -562)
    crinkle.inputs["Strength"].default_value = 0.291
    crinkle.inputs["Distance"].default_value = 0.014
    links.new(scales.outputs["Distance"], crinkle.inputs["Height"])
    links.new(crinkle.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def studio():
    """Lighting and cameras live outside the export collection."""
    scene = bpy.context.scene
    stage = bpy.data.collections.new("Portrait studio")
    scene.collection.children.link(stage)
    scene.eevee.taa_render_samples = 24
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = 2048
    scene.render.resolution_y = 1280
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = "//veyra.png"
    bg = next(n for n in scene.world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.083, 0.112, 0.154, 1)
    bg.inputs[1].default_value = 0.52

    def place(name, data, at, look):
        o = bpy.data.objects.new(name, data)
        stage.objects.link(o)
        o.location = convert(at)
        o.rotation_euler = (V(convert(look)) - o.location).to_track_quat("-Z", "Y").to_euler()
        return o

    for name, at, aim, tint, power, size in [
        ("Sunset", (8, 17, 9), (0, 4, 1), (1, 0.785, 0.591), 5770, 8.5),
        ("Cold sky", (-10, 13, 1), (0, 5, 0), (0.6, 0.82, 1), 4420, 8),
        ("Rim", (-1, 14, -9), (0, 6, 0), (1, 0.54, 0.34), 6390, 7),
        ("Face", (3, 10, 11), (0, 7, 4), (1, 0.89, 0.77), 1310, 4),
        ("Bounce", (-6, 4, 6), (0, 3, 1), (0.78, 0.75, 1), 673, 3.6),
        ("Spine", (9, 6, -9), (0, 3, -4), (0.64, 0.75, 1), 1730, 6),
    ]:
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = power
        lamp.color = tint
        lamp.size = size
        lamp.shape = "DISK"
        place(name, lamp, at, aim)
    floor = bpy.data.meshes.new("Matte slate")
    profile = (
        [(0.001, 0), (25, 0)]
        + [(25 + 22 * sin(pi * t / 2), 22 - 22 * cos(pi * t / 2)) for t in steps(32)[1:]]
        + [(47, 60)]
    )
    floor.from_pydata(
        [(r * cos(tau * i / 96), r * sin(tau * i / 96), z) for r, z in profile for i in range(96)],
        [],
        [
            (j * 96 + i, j * 96 + (i + 1) % 96, (j + 1) * 96 + (i + 1) % 96, (j + 1) * 96 + i)
            for j in range(len(profile) - 1)
            for i in range(96)
        ],
    )
    floor.update()
    for poly in floor.polygons:
        poly.use_smooth = True
    slate = bpy.data.materials.new("Storm grey")
    slate.use_nodes = True
    paint = next(n for n in slate.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    paint.inputs["Base Color"].default_value = (0.04, 0.053, 0.078, 1)
    paint.inputs["Roughness"].default_value = 0.85
    paint.inputs["Emission Color"].default_value = (0.028, 0.034, 0.051, 1)
    paint.inputs["Emission Strength"].default_value = 0.79
    floor.materials.append(slate)
    stage.objects.link(bpy.data.objects.new("Display floor", floor))

    def camera(name, at, aim, lens):
        cam = bpy.data.cameras.new(name)
        cam.lens = lens
        return place(name, cam, at, aim)

    scene.camera = camera("The Eclipse Wyrm", (30.4, 10.26, 17.73), (1.17, 4.872, -3.084), 55)
    camera("The red crown", (-12.06, 8.595, 7.36), (0, 7.667, 2.81), 52)
    camera("The wingspan", (0, 9, 36), (0, 5, -0.3), 48)
    camera("The challenge", (11, 10.82, 30), (1.54, 5.278, -2.08), 43)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.shading.color_type = "VERTEX"
                view.overlay.show_overlays = False
                view.region_3d.view_perspective = "CAMERA"
                view.region_3d.view_camera_zoom = 7


def display_action():
    """A five-second loop for inspecting the editable joints in Blender."""
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = 120
    joints = {o["joint"]: o for o in mesh.collection.objects if "joint" in o}
    for frame in range(1, 122, 5):
        t = tau * (frame - 1) / 120
        call = (0.5 - 0.5 * cos(t)) ** 6

        def rotate(name, x=0, y=0, z=0, frame=frame):
            obj = joints[name]
            obj.rotation_euler = (x, -z, y)
            obj.keyframe_insert(data_path="rotation_euler", frame=frame)

        rotate("Neck", 0.023 * sin(t) - 0.108 * call, 0.051 * sin(t))
        rotate("Skull", 0.073 * sin(t * 2) - 0.142 * call, 0.113 * sin(t), 0.03 * sin(t))
        rotate("Mandible", 0.165 + 0.054 * sin(t * 2) + 0.339 * call)
        rotate("Tail", 0.046 * sin(t * 2), 0.138 * sin(t))
        for side, sign in (("L", -1), ("R", 1)):
            rotate(
                "Wing" + side,
                0.048 * sin(t),
                sign * 0.086 * sin(t),
                sign * (0.061 * sin(2 * t) + 0.151 * call),
            )
    scene.timeline_markers.new("Breath", frame=1)
    scene.timeline_markers.new("Roar", frame=61)
    scene.frame_set(61)


def build(save=True):
    if bpy.data.filepath or set(bpy.data.objects.keys()) - {"Cube", "Light", "Camera"}:
        raise RuntimeError("Start a fresh Blender process with --factory-startup.")
    for ob in list(bpy.context.scene.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.context.scene.name = "Veyra, the Eclipse Wyrm"
    rng.seed(1927)
    mesh.mat = hide()
    mesh.start("Veyra")
    body, neck = trunk()
    legs(body)
    tail(body)
    skull(neck)
    wings(body)
    if save:
        mesh.target = root / "apps/web/public/assets/raid"
        mesh.target.mkdir(exist_ok=True, parents=True)
        mesh.export("veyra", ["Veyra"])
    studio()
    display_action()
    if save:
        source = root / "assets-source/raid/Veyra.blend"
        source.parent.mkdir(exist_ok=True, parents=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True, copy=True)


if __name__ == "__main__":
    build()
