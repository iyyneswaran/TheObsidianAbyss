"""The seven orders of the court. All dimensions are in metres."""

from math import cos, pi, sin, tau

from descent_models import (
    Part,
    arm,
    bronze,
    ebony,
    edge,
    feet,
    gold,
    hide,
    ink,
    radiant,
    sides,
    silver,
    steps,
)

# Velvet, lining, satin, metalwork, stone, hat bend, hat rise, train length.
orders = {
    "fire": (0xBC1924, 0x500E26, 0xFF4720, gold, 0xFF7515, 1.00, 0.44, 1.24),
    "ice": (0x1249AC, 0x0E1C55, 0x54CAFF, silver, 0x68EAFF, -1.02, 0.36, 1.15),
    "lightning": (0x692399, 0x250F42, 0xCA65FF, gold, 0xCF67FF, 0.72, 0.49, 1.19),
    "earth": (0x485421, 0x24251C, 0x90AA37, bronze, 0x9CFF45, -1.16, 0.34, 1.11),
    "healer": (0xFFEFC1, 0x13634E, 0x47C892, gold, 0x67FF95, -0.68, 0.47, 1.26),
    "wind": (0x107579, 0x16344D, 0x69E8C1, silver, 0x72FFF1, 1.22, 0.36, 1.06),
    "defense": (0x133777, 0x101C3D, 0x3065BB, gold, 0x459DFF, 0.56, 0.40, 1.22),
}


def sage(head, kind):
    length = {"earth": 0.077, "lightning": -0.042, "ice": 0.048, "defense": -0.01}.get(kind, 0)
    skin = 0xE3A076
    head.oval(skin, 0, 1.674, -0.021, 0.137, 0.178, 0.142, 24)
    head.oval(0xACB2CE, 0, 1.689, 0.045, 0.167, 0.165, 0.144, 16)
    head.oval(skin, 0, 1.658, -0.155, 0.034, 0.059, 0.042, 14)
    hair = (0xFFF4DA, 0xE2E1E8, 0xB4B9D6, 0xDDD5CA)
    for s in sides:
        head.oval(0xAA643D, s * 0.054, 1.691, -0.148, 0.048, 0.029, 0.017)
        head.oval(ink, s * 0.053, 1.691, -0.162, 0.029, 0.012, 0.009)
        head.oval(radiant(0xB7EDFF, 0.57), s * 0.051, 1.692, -0.17, 0.009, 0.007, 0.006, 8)
        head.pipe(
            0xFFF1D7,
            [
                (s * 0.017, 1.695, -0.173),
                (s * 0.064, 1.722, -0.155),
                (s * 0.122, 1.737, -0.114),
                (s * 0.155, 1.769, -0.083),
            ],
            [0.011, 0.025, 0.023, 0.001],
            8,
        )
        for j in range(4):
            head.plume(
                hair[j],
                (s * 0.111, 1.754, -0.062 + j * 0.02),
                (s * 0.171, 1.709, -0.093 + j * 0.014),
                (s * 0.128, 1.549, -0.093 + j * 0.032),
                (s * (0.163 + 0.014 * j), 1.466 + 0.026 * j, -0.103 + j * 0.044),
                0.038,
                0.75,
            )
        for j in range(6):
            x = s * (0.011 + 0.019 * j)
            head.plume(
                hair[(j + 1) % 4],
                (x, 1.626, -0.165 + 0.009 * j),
                (x * 1.38, 1.53, -0.2 + 0.009 * j),
                (x * 1.11, 1.431, -0.231 + 0.01 * j),
                (x * 0.44, 1.203 - length + 0.028 * j + 0.017 * sin(j * 5), -0.301 + 0.017 * j),
                0.04,
                0.77,
            )
        head.pipe(
            0xFFF7EA,
            [
                (s * 0.006, 1.632, -0.191),
                (s * 0.037, 1.623, -0.207),
                (s * 0.086, 1.586, -0.202),
                (s * 0.121, 1.577, -0.17),
                (s * 0.147, 1.597, -0.153),
            ],
            [0.018, 0.026, 0.031, 0.017, 0.001],
            9,
        )
    # Two courses of windswept locks, broad roots and tapered highlights.
    for layer in range(2):
        for j in range(15):
            a = 0.04 + (pi - 0.08) * (j + 0.42 * layer) / 15
            x, z = cos(a), sin(a)
            curl = 0.047 * sin(4.7 * j)
            end = 1.407 + 0.044 * cos(a * 7) + layer * 0.106 + 0.056 * cos(j * 1.31)
            head.plume(
                hair[(j + layer * 2) % 4],
                (0.138 * x, 1.785, 0.023 + 0.121 * z),
                (0.223 * x + curl, 1.697, 0.027 + (0.148 + 0.05 * layer) * z),
                (0.127 * x - curl, 1.565, 0.078 + (0.166 + 0.029 * layer) * z),
                (0.198 * x - 0.03, end, 0.124 + (0.181 + 0.021 * layer) * z),
                0.05,
                0.91,
            )
            if layer:
                strand = [
                    (0.163 * x, 1.743, 0.019 + 0.14 * z),
                    (0.201 * x + curl, 1.696, 0.075 + 0.16 * z),
                    (0.153 * x - curl, 1.586, 0.096 + 0.198 * z),
                    (0.188 * x - 0.03, end + 0.019, 0.139 + 0.197 * z),
                ]
                head.plume(0xFFF2CE, *strand, 0.012, 1, 7)


def hat(head, kind):
    cloth, lining, satin, trim, jewel, bend, height, _ = orders[kind]

    def brim(a, r, h):
        wave = 0.051 * sin(a * 2 + 0.81) + 0.026 * sin(3 * a - 1) + 0.009 * sin(5 * a)
        return (r * cos(a), h + wave * (r / 0.44) ** 2, r * 0.855 * sin(a) + 0.028)

    layers = [
        (0.114, 1.774),
        (0.26, 1.761),
        (0.39, 1.753),
        (0.444, 1.763),
        (0.463, 1.775),
        (0.449, 1.792),
        (0.344, 1.798),
        (0.253, 1.822),
        (0.19, 1.857),
    ]
    head.surface(
        lambda u, v: (lining if v < 0.46 else cloth, 0.79 + 0.2 * v + 0.06 * sin(19 * u)),
        [[brim(tau * i / 72, r, y) for i in range(72)] for r, y in layers],
    )
    for r, y, width in [(0.46, 1.779, 0.009), (0.423, 1.796, 0.004), (0.338, 1.803, 0.004)]:
        head.pipe(trim, [brim(tau * t, r, y) for t in steps(72)], width)
    # Uneven folds compress into the downturned tip of the cone.
    crown = [
        (0, 0.248, 0),
        (0.146, 0.227, 0),
        (0.235, 0.211, 0.005),
        (0.318, 0.199, 0.012),
        (0.377, 0.182, 0.012),
        (0.401, 0.201, 0.016),
        (0.444, 0.174, 0.019),
        (0.59, 0.151, 0.043),
        (0.656, 0.143, 0.055),
        (0.67, 0.154, 0.049),
        (0.735, 0.138, 0.069),
        (0.876, 0.12, 0.111),
        (0.957, 0.085, 0.177),
        (1, 0.059, 0.236),
        (0.947, 0.055, 0.285),
        (0.825, 0.04, 0.327),
        (0.678, 0.025, 0.353),
        (0.588, 0.002, 0.393),
    ]

    def peak(a, t, r, off):
        kink = sin(a * 5 + t * 3) * 0.047 + cos(9 * a - t) * 0.032
        return (
            bend * off + r * cos(a) * (1 + kink),
            1.785 + height * t + r * 0.066 * sin(3 * a + 2 * t),
            0.028 + off * 0.239 + 0.927 * r * sin(a) * (1 + kink),
        )

    head.surface(
        lambda u, v: (cloth, 0.87 + 0.185 * sin(pi * v) + 0.07 * cos(26 * u + v * 6)),
        [[peak(i * tau / 46, t, r, x) for i in range(46)] for t, r, x in crown],
    )
    for j in range(6):
        a = tau * j / 6
        head.pipe(satin, [peak(a + 0.24 * t, t, r + 0.002, x) for t, r, x in crown[4:13]], 0.003)
    tx, ty, tz = peak(0, 0.59, 0, 0.39)
    head.pipe(trim, [(tx, ty + 0.01, tz), (tx, ty - 0.046, tz)], [0.016, 0.005])
    head.gem(radiant(jewel, 0.43), tx, ty - 0.076, tz, 0.021, 0.045, 0.021)

    def diadem(a, t):
        r = 0.242 - t * 0.03 + 0.007 * cos(a * 6)
        return (r * cos(a), 1.821 + 0.087 * t + 0.014 * sin(2 * a), 0.028 + 0.963 * r * sin(a))

    head.surface(lining, [[diadem(i * tau / 54, t) for i in range(54)] for t in [0, 0.56, 1]])
    for t in [0, 0.19, 0.95]:
        head.pipe(trim, [diadem(a * tau, t) for a in steps(54)], 0.007)
    for i in range(12):
        a = i * tau / 12
        head.pipe(
            trim,
            [diadem(a - 0.235, 0.24), diadem(a, 0.99), diadem(a + 0.235, 0.24)],
            [0.004, 0.011, 0.004],
        )
        head.oval(trim, *diadem(a, 0.516), 0.012, 0.012, 0.012, 6)
    for s in sides:

        def set_stone(x, y, d=0, s=s):
            return (x, 1.87 + y, 0.028 + s * (0.248 - 0.58 * y - 1.55 * x * x + d))

        for k in sides:
            head.pipe(
                trim,
                [set_stone(0, -0.06), set_stone(0.07 * k, 0.019), set_stone(0, 0.147)],
                [0.009, 0.019, 0.001],
            )
            head.pipe(
                trim,
                [
                    set_stone(0.047 * k, 0.004),
                    set_stone(0.143 * k, 0.057),
                    set_stone(0.188 * k, 0.116),
                ],
                [0.019, 0.017, 0.001],
            )
        head.gem(radiant(jewel, 0.28), *set_stone(0, 0.022, 0.015), 0.04, 0.069, 0.043)

    if kind in ("earth", "wind", "healer", "lightning"):
        for j in range(3):
            x = -0.19 if bend > 0 else 0.19
            end = x * (1.41 + 0.38 * j)
            y = 2.157 - 0.077 * j
            head.pipe(trim, [(x, 1.844, 0.087), (end, y, 0.196)], [0.007, 0.002])
            for s in sides:
                head.pipe(
                    [satin, edge, lining][j],
                    [
                        (x, 1.867, 0.084),
                        (x * 0.67 + end * 0.33 + 0.023 * s, 1.946, 0.094),
                        (end + 0.02 * s, y - 0.051, 0.126),
                        (end * 1.07, y, 0.196),
                    ],
                    [0.008, 0.028, 0.021, 0.001],
                    6,
                )
    if kind in ("ice", "defense"):
        for j in range(10):
            a = tau * (j + 0.5) / 10
            head.pipe(
                trim,
                [diadem(a, 0.38), diadem(a, 1.02), diadem(a, 1.84 + 0.5 * cos(3 * a))],
                [0.022, 0.03, 0.001],
                5,
                flat=True,
            )


def regalia(body, kind):
    velvet, lining, satin, trim, stone, *_ = orders[kind]
    body.lathe(
        lining,
        [
            (0.58, 0.226, 0.174),
            (0.87, 0.202, 0.156),
            (0.966, 0.167, 0.135),
            (1.159, 0.179, 0.136),
            (1.308, 0.227, 0.176),
            (1.452, 0.25, 0.14),
            (1.538, 0.118, 0.097),
        ],
        44,
        0.054,
    )
    body.lathe(hide, [(0.876, 0.207, 0.169), (0.982, 0.198, 0.165), (1.04, 0.191, 0.15)])
    for h, w in [(0.88, 0.207), (0.989, 0.201), (1.026, 0.194)]:
        body.band(trim, 0, h, 0, w, w - 0.036, 0.008)
    body.gem(trim, 0, 0.957, -0.178, 0.074, 0.095, 0.03)
    body.gem(radiant(stone, 0.46), 0, 0.957, -0.203, 0.043, 0.059, 0.025)
    # Long front stole, over the divided walking skirts.
    for s in sides:

        def tabard(u, v, s=s):
            a = 0.053 + u * 1.764 + 0.233 * v
            fold = (0.009 + 0.022 * v) * sin(u * 15 + v * 2)
            r = 0.209 + 0.17 * v + fold
            return (
                s * sin(a) * r,
                0.89 - v * (0.65 + 0.105 * cos(3 * u)),
                -(0.182 + 0.217 * v + fold) * cos(a) + v * v * 0.06,
            )

        body.grid(velvet, tabard, 22, 11)
        for u in [0.01, 0.115, 0.93]:
            body.pipe(trim, [tabard(u, t) for t in steps(14)], 0.006)
        for v in (0.912, 0.99):
            body.pipe(trim, [tabard(t, v) for t in steps(22)], 0.006)
        for j in range(5):
            v = 0.155 + j * 0.141
            x, y, z = tabard(0.073, v)
            body.gem(trim, x, y, z - 0.008, 0.014, 0.031, 0.009)
        for j in range(3):
            body.pipe(
                trim,
                [
                    (0, 1.029 + 0.086 * j, -0.154),
                    (0.13 * s, 1.103 + 0.094 * j, -0.14),
                    (0.221 * s, 1.242 + 0.091 * j, -0.076),
                ],
                [0.007, 0.015, 0.002],
            )

    # Raised shoulder yoke. Its layered points hang free of the moving sleeves.
    armor = kind == "defense"
    fur = kind in ("ice", "wind")
    for s in sides:
        for j in range(3 if armor else 2):

            def pauldron(a, t, j=j, s=s):
                w = (0.17 + 0.025 * j) * (1 - t * t)
                return (
                    s * (0.239 + w * cos(a)),
                    1.214 + j * 0.069 + 0.225 * t + (0.066 * cos(a) + 0.019 * cos(4 * a)) * (1 - t),
                    0.009 + (w + 0.027 * (1 - t)) * sin(a),
                )

            body.surface(
                trim if armor and j == 2 else lining if j == 0 else velvet,
                [[pauldron(tau * i / 32, t) for i in range(32)] for t in steps(5)],
            )
            body.pipe(trim, [pauldron(t * tau, 0.03) for t in steps(32)], 0.012)
            body.pipe(edge, [pauldron(t * tau, 0.166) for t in steps(32)], 0.004)
        for direction in sides:
            yoke = [
                (s * 0.155, 1.339, 0.204 * direction),
                (s * 0.252, 1.418, 0.196 * direction),
                (s * 0.363, 1.445, 0.151 * direction),
                (s * 0.426, 1.394, 0.046 * direction),
            ]
            body.pipe(trim, yoke, [0.004, 0.018, 0.012, 0.002])
            body.gem(trim, s * 0.296, 1.376, 0.207 * direction, 0.041, 0.076, 0.029)
            body.gem(radiant(stone, 0.51), s * 0.296, 1.376, 0.227 * direction, 0.022, 0.042, 0.019)
        if armor:
            body.gem(trim, s * 0.418, 1.419, 0.033, 0.053, 0.159, 0.083)
            body.gem(radiant(stone, 0.32), s * 0.44, 1.446, 0.078, 0.038, 0.09, 0.046)
        if fur or kind == "earth":
            for i in range(14):
                a = tau * i / 14
                x, z = s * 0.163 * cos(a), 0.216 * sin(a)
                feather = [0xFBEEDD, 0xE0EFFF, 0xACC0E0] if fur else [satin, 0x778039, 0xB1AB51]
                body.plume(
                    feather[i % 3],
                    (s * 0.195 + x * 0.5, 1.52, z * 0.3),
                    (s * 0.254 + x, 1.535, z * 0.65),
                    (s * 0.245 + x, 1.411, z),
                    (s * 0.271 + x * 1.36, 1.263 + 0.06 * cos(i * 4), z * 1.26),
                    0.061,
                    0.91,
                    6,
                )
    for j in range(3):

        def collar(a, j=j):
            r = 0.327 - 0.045 * j
            return (
                r * cos(a),
                1.407 + 0.055 * j - 0.096 * abs(sin(a)) + 0.014 * sin(a * 3 + j),
                0.018 + (0.25 - 0.034 * j) * sin(a),
            )

        body.pipe(lining if j == 0 else velvet, [collar(t * tau) for t in steps(42)], 0.049, 9)
        if j == 0:
            body.pipe(
                trim,
                [
                    (x * 1.11, y - 0.031, z * 1.142)
                    for x, y, z in [collar(t * tau) for t in steps(42)]
                ],
                0.011,
            )


def mantle(cape, kind):
    cloth, lining, _, trim, stone, _, _, length = orders[kind]

    # A continuous velvet back. The folded fabric spreads from the shoulders
    # to a scalloped, asymmetric train. Embroidery samples that same surface.
    def drape(u, v, d=0):
        fold = (0.018 + 0.041 * v) * cos(12.2 * u - 0.9 * v) + (0.007 + 0.019 * v) * sin(
            23 * u + 3 * v
        )
        width = 0.315 + 0.101 * v + 0.182 * v * v - 0.061 * sin(5 * v)
        hem = 0.058 * sin(6 * u + 0.6) + 0.023 * cos(14 * u) - 0.076 * u * u - 0.074 * u
        return (
            u * width - 0.161 * v * v + 0.022 * sin(8 * v + u),
            1.48 - v * (length - 0.079) - v**3 * hem - 0.057 * cos(2 * u) * (1 - v),
            0.271 + 0.099 * v + 0.198 * v * v - 0.135 * u * u + fold + d,
        )

    def dye(u, v):
        u = u * 2 - 1
        shade = 0.864 + 0.134 * cos(12.2 * u - 0.9 * v) + 0.063 * sin(u * 23 + 3 * v)
        return (lining if abs(u) > 0.826 or v > 0.905 else cloth, shade * (1.15 - 0.24 * v))

    cape.grid(dye, lambda u, v: drape(u * 2 - 1, v), 56, 23)
    for side in sides:
        for j in range(3):
            u = side * (0.561 - 0.173 * j)
            t = 0.677 + 0.064 * j
            for dx, dy in [(0.048, 0), (0, 0.029)]:
                cape.pipe(
                    trim,
                    [
                        drape(u - dx, t - dy, 0.014),
                        drape(u, t, 0.017),
                        drape(u + dx, t + dy, 0.014),
                    ],
                    [0.001, 0.008, 0.001],
                    4,
                )
        for u, w in [(0.988, 0.009), (0.932, 0.004), (0.829, 0.011), (0.777, 0.004)]:
            cape.pipe(trim, [drape(side * u, v, 0.007) for v in steps(24)], w, 5)
        for k in range(8):
            t = 0.105 * k + 0.087
            cape.pipe(
                trim,
                [
                    drape(side * u, t + v, 0.008)
                    for u, v in [
                        (0.879, -0.037),
                        (0.929, 0),
                        (0.879, 0.037),
                        (0.836, 0),
                        (0.879, -0.037),
                    ]
                ],
                0.003,
                4,
            )
        for k in range(3):
            # Long, curved barbs either side of the class seal.
            def wing(t, side=side, k=k):
                return drape(
                    side * (0.063 + 0.62 * t + 0.042 * sin(pi * t)),
                    0.533 + 0.085 * k - 0.086 * t - 0.136 * t * t,
                    0.021,
                )

            cape.pipe(
                trim,
                [wing(t) for t in steps(14)],
                [0.002 + 0.016 * sin(pi * t) ** 0.62 for t in steps(14)],
                5,
            )

        # Side pleats curl around the hip, revealing the lining as they swing.
        def panel(u, v, side=side):
            a = u * 1.92
            r = 0.227 + 0.202 * v + 0.031 * v * sin(u * 13 + 3 * v)
            return (
                side * r * cos(a) - v * v * 0.093,
                1.024 - v * (0.788 + 0.074 * sin(7 * u)),
                0.023 + r * sin(a) + 0.106 * v * v,
            )

        cape.grid(lining, panel, 21, 14)
        for u in [0.02, 0.164]:
            cape.pipe(trim, [panel(u, t) for t in steps(15)], 0.008)

    for v, w in [(0.891, 0.004), (0.91, 0.01), (0.974, 0.005), (0.993, 0.009)]:
        cape.pipe(trim, [drape(2 * t - 1, v, 0.008) for t in steps(60)], w, 5)
    for k in range(23):
        u = -0.88 + 0.08 * k
        cape.pipe(
            trim,
            [
                drape(u - 0.031, 0.923, 0.009),
                drape(u, 0.963, 0.012),
                drape(u + 0.031, 0.923, 0.009),
            ],
            [0.003, 0.008, 0.003],
            4,
        )

    def point(x, y):
        return drape(0.452 * x, 0.371 - 0.151 * y, 0.029)

    def polar(t, r):
        return point(cos(t) * r, sin(t) * r)

    for radius, w in [(0.84, 0.009), (0.99, 0.004)]:
        cape.pipe(trim, [polar(t * tau, radius) for t in steps(44)], w, 6)
    for j in range(8):
        a = j * pi / 4
        cape.pipe(
            trim,
            [polar(a - 0.19, 0.98), polar(a, 1.31 if j % 2 else 1.52), polar(a + 0.19, 0.98)],
            [0.01, 0.004, 0.01],
            5,
        )
        cape.pipe(trim, [polar(a, 0.83), polar(a, 1.23)], [0.015, 0.001], 6)

    def stroke(points, w=0.011):
        cape.pipe(trim, [point(x, y) for x, y in points], w)

    if kind == "fire":
        for s in sides:
            stroke(
                [
                    (0, -0.65),
                    (0.43 * s, -0.374),
                    (0.49 * s, 0.16),
                    (0.19 * s, -0.04),
                    (0.26 * s, 0.321),
                    (0, 0.7),
                ],
                [0.005, 0.025, 0.004, 0.015, 0.02, 0.002],
            )
    elif kind == "wind":
        stroke([(t * 0.737 * cos(10 * t), t * 0.737 * sin(10 * t)) for t in steps(36)])
    elif kind == "lightning":
        stroke(
            [(0.32, 0.69), (-0.29, -0.06), (0.26, 0.085), (-0.382, -0.64)],
            [0.003, 0.039, 0.034, 0.002],
        )
    elif kind == "defense":
        stroke(
            [
                (0, -0.68),
                (-0.46, -0.17),
                (-0.5, 0.42),
                (0, 0.61),
                (0.5, 0.42),
                (0.46, -0.17),
                (0, -0.68),
            ]
        )
    elif kind == "healer":
        for j in range(4):
            cape.pipe(trim, [polar(j * pi / 2, 0), polar(j * pi / 2, 0.65)], [0.027, 0.016])
    elif kind == "ice":
        for j in range(6):
            a = j * pi / 3
            cape.pipe(trim, [polar(a, 0), polar(a, 0.73)], [0.014, 0.006])
            cape.pipe(trim, [polar(a - 0.32, 0.523), polar(a, 0.33), polar(a + 0.32, 0.523)], 0.006)
    else:
        for s in sides:
            stroke(
                [(0, -0.61), (0.4 * s, 0.04), (0.26 * s, 0.34), (0, 0.68)],
                [0.006, 0.024, 0.019, 0.004],
            )
    cape.gem(radiant(stone, 0.6), *point(0, 0), 0.028, 0.054, 0.029)


def focus(item, origin, kind):
    _, _, satin, trim, stone, *_ = orders[kind]
    light = radiant(stone, 0.85)
    x, y, z = origin

    def local(u, t, d=0):
        return (x + u, y + t, z + d)

    def arc(u, t, r, a):
        return local(u + r * cos(a), t + r * sin(a))

    item.pipe(
        hide,
        [local(0, h) for h in [-1.06, -0.908, -0.11, 0.14, 0.66, 0.91, 1]],
        [0.009, 0.024, 0.027, 0.026, 0.034, 0.051, 0.027],
        12,
    )
    for j in range(3):

        def braid(t, j=j):
            a = tau * (2 * t + j / 3)
            r = 0.024 + 0.021 * t * t
            return local(r * cos(a), -0.946 + 1.825 * t, r * sin(a))

        item.pipe(trim if j == 0 else bronze, [braid(t) for t in steps(48)], 0.007, 5)
    for h, r in [
        (-0.957, 0.034),
        (-0.15, 0.039),
        (0.125, 0.039),
        (0.659, 0.047),
        (0.709, 0.052),
        (0.813, 0.061),
        (0.899, 0.066),
    ]:
        item.band(trim, x, y + h, z, r, r, 0.009)
    item.gem(trim, *local(0, -0.98), 0.048, 0.118, 0.048)
    item.gem(trim, *local(0, 0.83), 0.081, 0.142, 0.078)

    if kind == "fire":
        for j in range(5):

            def talon(t, j=j):
                a = j * tau / 5 + 1.99 * t
                r = 0.04 + 0.117 * sin(pi * 0.774 * t)
                return local(r * cos(a), 0.782 + t * 0.473, r * sin(a))

            item.pipe(
                trim,
                [talon(t) for t in steps(13)],
                [0.009 + 0.021 * sin(pi * t) if t < 1 else 0.001 for t in steps(13)],
                7,
            )
        for i in range(7):
            u = 0.061 * cos(i * 2.399)
            d = 0.062 * sin(i * 2.399)
            item.plume(
                radiant((0xFF3006, 0xFF8207, 0xFFCD38)[i % 3], 0.92),
                local(u, 0.993, d),
                local(u * 2, 1.128, d * 2),
                local(-0.084 + u, 1.23, d),
                local(0.066 + u, 1.413 - 0.017 * i + 0.046 * sin(i * 2), d),
                0.06,
                0.89,
            )
    elif kind == "ice":
        for j in range(-2, 3):
            item.pipe(
                radiant(0x47ACFF if j % 2 else 0xABFAFF, 0.55),
                [
                    local(0.02 * j, 0.929),
                    local(0.063 * j, 1.094),
                    local(0.122 * j, 1.439 - 0.116 * abs(j)),
                ],
                [0.02, 0.079, 0.002],
                5,
                flat=True,
            )
            item.pipe(
                trim,
                [local(0, 0.836), local(0.069 * j, 0.982, 0.037), local(0.097 * j, 1.087, 0.07)],
                [0.016, 0.026, 0.002],
                5,
            )
    elif kind == "lightning":
        for s in sides:
            item.pipe(
                trim,
                [
                    local(0, 0.836),
                    local(s * 0.135, 0.962),
                    local(s * 0.167, 1.124),
                    local(s * 0.091, 1.279),
                    local(0, 1.378),
                ],
                [0.015, 0.033, 0.018, 0.023, 0.002],
            )
        item.pipe(
            light,
            [local(0.097, 1.457), local(-0.094, 1.057), local(0.099, 1.168), local(-0.094, 0.853)],
            [0.002, 0.052, 0.059, 0.002],
            5,
            flat=True,
        )
    elif kind == "earth":
        for s in sides:
            item.pipe(
                hide,
                [
                    local(0, 0.798),
                    local(0.152 * s, 1.011),
                    local(0.227 * s, 1.205),
                    local(0.121 * s, 1.338),
                ],
                [0.077, 0.055, 0.024, 0.002],
                8,
            )
            for j in range(4):
                h = 0.922 + 0.079 * j
                item.pipe(
                    satin,
                    [
                        local(0.105 * s, h),
                        local(0.242 * s, h + 0.035),
                        local((0.31 - 0.017 * j) * s, h + 0.12),
                    ],
                    [0.007, 0.05, 0.002],
                    5,
                    flat=True,
                )
        item.gem(light, *local(0, 1.168), 0.122, 0.267, 0.122)
    elif kind == "wind":
        item.pipe(
            silver,
            [arc(0, 1.163, 0.024 + 0.186 * t, t * 11) for t in steps(44)],
            [0.018 + 0.021 * t for t in steps(44)],
        )
        for i in range(4):
            item.pipe(
                radiant(satin, 0.48),
                [
                    local(0.065, 1.066 - i * 0.033),
                    local(0.194, 1.19 - i * 0.062),
                    local(0.389 - i * 0.045, 1.379 - i * 0.124),
                ],
                [0.024, 0.047, 0.002],
                6,
            )
        item.oval(light, *local(0, 1.163), 0.081, 0.081, 0.081, 14)
    else:
        ornament = kind == "healer"
        for i in range(2):
            item.pipe(
                trim,
                [arc(0, 1.139, 0.168 + 0.028 * i, t * tau) for t in steps(36 if ornament else 6)],
                0.012,
            )
        for j in range(8 if ornament else 6):
            a = j * tau / (8 if ornament else 6)
            item.pipe(
                trim,
                [
                    arc(0, 1.139, 0.165, a),
                    arc(0, 1.139, 0.226, a),
                    arc(0, 1.139, 0.295 if j % 2 == 0 else 0.241, a),
                ],
                [0.016, 0.034, 0.001],
                5,
                flat=True,
            )
        if ornament:
            item.oval(light, *local(0, 1.139), 0.094, 0.094, 0.094, 16)
            for s in sides:
                item.pipe(
                    edge,
                    [local(0.162 * s, 1.073), local(0.242 * s, 1.133), local(0.321 * s, 1.286)],
                    [0.024, 0.049, 0.002],
                )
        else:
            item.gem(light, *local(0, 1.139), 0.112, 0.162, 0.097)
            item.pipe(trim, [local(0, 1.39), local(0, 1.538)], [0.053, 0.002], 6)


def wizard(kind):
    cloth, lining, _, trim, *_ = orders[kind]
    body = Part("Mantle", (0, 1, 0))
    regalia(body, kind)
    body.finish()
    head = Part("Cowl", (0, 1.52, 0), body)
    sage(head, kind)
    hat(head, kind)
    head.finish()
    train = Part("Train", (0, 1.45, 0.2), body)
    mantle(train, kind)
    train.finish()
    feet(lining, trim)
    for side in ["L", "R"]:
        hand, origin = arm(side, body, cloth, trim, lining if kind != "defense" else ebony)
        if side == "L":
            staff = Part("FocusL", origin, hand)
            focus(staff, origin, kind)
            staff.finish()
