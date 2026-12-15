"""The bridge sentinel and Shadow Overlord, facing -Z in game space."""

from math import cos, pi, sin, tau

from descent_models import (
    Part,
    alloy,
    arm,
    bezier,
    feet,
    ink,
    radiant,
    sides,
    steps,
)

iron = alloy(0x4E4168)
black = alloy(0x221932)
steel = alloy(0xA68FB6)
royal = alloy(0xE2AE80)
mail = 0x1A1029
velvet = 0x481768
shadow = 0x270F46
amethyst = radiant(0xB92BFF, 0.66)
flare = radiant(0xF076FF)
ivory = radiant(0xFFE3FF)


def armor(body, king):
    rim = royal if king else steel
    span = 0.302 if king else 0.246
    body.lathe(
        mail,
        [
            (0.611, 0.257, 0.19),
            (0.858, 0.255, 0.176),
            (0.997, 0.177, 0.145),
            (1.246, span, 0.186),
            (1.44, span + 0.013, 0.172),
            (1.563, 0.112, 0.109),
        ],
        36,
        0.037,
    )

    # Downturned lames around the waist and ribcage.
    for j in range(5):
        y = 0.908 + j * 0.107

        def lame(a, t, j=j, y=y):
            w = 0.223 + j * 0.022 - 0.041 * t
            return (
                w * cos(a),
                y + 0.148 * t - 0.117 * abs(sin(a)) ** 4,
                (0.19 + j * 0.012 - 0.032 * t) * sin(a),
            )

        body.surface(
            iron if j % 2 else black,
            [[lame(i * tau / 36, t) for i in range(36)] for t in [0, 0.22, 1]],
        )
        body.pipe(rim, [lame(t * tau, 0) for t in steps(40)], 0.01, 5)

    for s in sides:
        body.pipe(
            rim,
            [
                (0, 1.229, -0.244),
                (s * 0.137, 1.305, -0.244),
                (s * 0.257, 1.384, -0.172),
                (s * 0.329, 1.493, -0.123),
            ],
            [0.011, 0.029, 0.019, 0.002],
        )
        body.pipe(
            iron,
            [(s * 0.131, 1.401, 0.039), (s * 0.246, 1.565, 0.016), (s * 0.344, 1.723, 0.109)],
            [0.142, 0.106, 0.001],
            6,
            flat=True,
        )
        for j in range(3):
            # A scalloped, beaked spaulder rising well above the shoulder.
            def plate(u, v, j=j, s=s):
                a = tau * u
                reach = 0.212 + 0.031 * j if king else 0.154 + 0.014 * j
                x = span + 0.019 * j + reach * cos(a) * (1 - v * 0.7)
                y = 1.204 + 0.079 * j + v * 0.154 + 0.024 * cos(a * 5)
                lip = max(0, cos(a)) ** 4 * (0.156 if king else 0.088)
                return (
                    s * (x + lip * 0.86),
                    y + lip + 0.04 * cos(a),
                    (0.174 + 0.039 * j) * sin(a) * (1 - v * 0.67),
                )

            body.surface(
                [iron, black, iron][j],
                [[plate(i / 36, t) for i in range(36)] for t in [0, 0.12, 0.6, 1]],
            )
            for t, r in [(0.01, 0.015), (0.211, 0.005)]:
                body.pipe(rim, [plate(u, t) for u in steps(36)], r)
        if king:
            for j in range(3):
                x = 0.417 + 0.067 * j
                horn = [
                    (s * x, 1.427, 0.063 * j),
                    (s * (x + 0.071), 1.593, 0.082 * j),
                    (s * (x + 0.164), 1.773 - 0.044 * j, 0.16 + 0.106 * j),
                ]
                body.pipe(black, horn, [0.118, 0.072, 0.001], 7, flat=True)
                body.pipe(royal, [(a, b, c - 0.066) for a, b, c in horn], [0.026, 0.016, 0.001])
        body.gem(rim, s * (span + 0.121), 1.384, -0.228, 0.069, 0.126, 0.044)
        body.gem(amethyst, s * (span + 0.121), 1.39, -0.263, 0.039, 0.087, 0.028)
        for j in range(2):
            body.pipe(
                rim,
                [
                    (0, 1.003 + j * 0.261, -0.226),
                    (s * 0.137, 1.132 + j * 0.25, -0.239),
                    (0, 1.248 + j * 0.244, -0.224),
                ],
                [0.012, 0.021, 0.01],
                5,
            )
    body.gem(rim, 0, 1.383, -0.241, 0.11, 0.153, 0.054)
    body.gem(amethyst, 0, 1.381, -0.274, 0.073, 0.112, 0.042)
    body.gem(flare, 0, 1.382, -0.302, 0.027, 0.072, 0.026)
    body.gem(amethyst, 0, 1.123, -0.239, 0.054, 0.074, 0.032)


def helm(head, king):
    rim = royal if king else steel
    head.lathe(
        shadow if king else black,
        [
            (1.443, 0.199, 0.177),
            (1.662, 0.192, 0.176),
            (1.824, 0.166, 0.152),
            (1.915, 0.121, 0.126),
            (2.01, 0.001, 0.001, 0, 0.059),
        ],
        36,
        0.045,
    )
    head.oval(0x060312, 0, 1.699, -0.108, 0.151, 0.201, 0.104, 20)
    for s in sides:
        head.pipe(
            rim,
            [
                (s * 0.207, 1.484, -0.137),
                (s * 0.166, 1.628, -0.18),
                (s * 0.135, 1.796, -0.174),
                (0, 1.955, -0.162),
            ],
            [0.007, 0.032, 0.017, 0.021],
        )
        head.pipe(
            iron,
            [(0, 1.914, -0.163), (s * 0.093, 1.845, -0.181), (s * 0.181, 1.782, -0.206)],
            [0.016, 0.043, 0.004],
            5,
            flat=True,
        )
        head.pipe(
            flare,
            [(s * 0.023, 1.717, -0.212), (s * 0.068, 1.737, -0.211), (s * 0.122, 1.766, -0.184)],
            [0.009, 0.023, 0.001],
        )
        head.pipe(
            ivory,
            [(s * 0.024, 1.717, -0.216), (s * 0.078, 1.74, -0.226), (s * 0.103, 1.753, -0.206)],
            [0.002, 0.011, 0.001],
        )
        for j in range(3):
            x = s * (0.019 + 0.031 * j)
            head.pipe(
                iron,
                [
                    (x, 1.66 + 0.014 * j, -0.212),
                    (x * 0.89, 1.585, -0.221),
                    (x * 0.43, 1.468 + 0.029 * j, -0.256),
                ],
                [0.006, 0.019, 0.001],
                5,
                flat=True,
            )
        if king:
            antler = [
                (s * 0.106, 1.833, 0.022),
                (s * 0.258, 1.902, 0.019),
                (s * 0.373, 1.986, 0.008),
                (s * 0.392, 2.096, 0.04),
                (s * 0.327, 2.188, 0.058),
                (s * 0.366, 2.311, 0.09),
            ]
            head.pipe(black, antler, [0.079, 0.064, 0.056, 0.036, 0.021, 0.001], 8, flat=True)
            head.pipe(
                rim,
                [
                    (x, y, z - d)
                    for (x, y, z), d in zip(antler, [0.074, 0.063, 0.05, 0.035, 0.021, 0])
                ],
                [0.018, 0.017, 0.02, 0.014, 0.012, 0.001],
                5,
            )
            head.pipe(
                rim,
                [(s * 0.366, 1.961, 0.01), (s * 0.48, 1.989, -0.047), (s * 0.566, 2.086, -0.093)],
                [0.046, 0.025, 0.001],
                5,
                flat=True,
            )
            head.gem(amethyst, s * 0.389, 2.008, -0.052, 0.032, 0.064, 0.025)
            for j in range(2):
                head.pipe(
                    rim,
                    [
                        (s * 0.082, 1.844, -0.191),
                        (s * (0.196 + 0.056 * j), 1.954, -0.153),
                        (s * (0.159 + 0.137 * j), 2.163 - 0.101 * j, -0.09),
                    ],
                    [0.021, 0.036, 0.001],
                    5,
                    flat=True,
                )
        else:
            head.pipe(
                iron,
                [(s * 0.086, 1.773, -0.032), (s * 0.222, 1.849, 0.017), (s * 0.301, 2.091, 0.084)],
                [0.089, 0.069, 0.001],
                6,
                flat=True,
            )
            head.pipe(
                steel,
                [(s * 0.159, 1.799, -0.119), (s * 0.247, 1.866, -0.039), (s * 0.301, 2.091, 0.084)],
                [0.027, 0.018, 0.001],
            )
    head.gem(rim, 0, 1.926, -0.181, 0.078, 0.185, 0.054)
    head.gem(amethyst, 0, 1.921, -0.222, 0.043, 0.108, 0.027)
    if king:
        head.gem(flare, 0, 2.173, -0.104, 0.038, 0.092, 0.043)


def shroud(train, king):
    # Radial strips of varying length flare outward into separate torn points.
    count = 17 if king else 11
    for i in range(count):
        a = i * tau / count
        length = (0.816 if king else 0.657) + 0.1 * sin(i * 13.71)

        def skirt(u, t, a=a, length=length):
            theta = a + (u - 0.5) * (0.48 if king else 0.671) + 0.201 * t
            w = (0.232 + 0.174 * t + 0.051 * t * t + 0.02 * sin(u * 6 + t * 4)) * (
                1 + 0.124 * cos(a * 3)
            )
            v = t * t * (0.165 * abs(u - 0.42) + 0.042 * cos(8 * u))
            return (
                w * cos(theta) - 0.106 * t * t,
                0.966 - length * t + v,
                w * 0.889 * sin(theta) + 0.086 * t * t,
            )

        train.grid([velvet, mail, shadow][i % 3], skirt, 7, 10)
        train.pipe(
            royal if king else steel,
            [skirt(0.07, t) for t in steps(11)],
            [0.013 * (1 - t) + 0.001 for t in steps(11)],
            5,
        )
        if king:
            train.pipe(
                amethyst,
                [skirt(0.74, t) for t in steps(11)],
                [0.008 * t + 0.001 for t in steps(11)],
                4,
            )
    for s in sides:
        for k in range(5 if king else 3):

            def fold(u, v, k=k, s=s):
                spread = (k + u) * 0.229
                r = v * v * (0.316 + 0.041 * k)
                return (
                    s * ((0.32 + 0.239 * v) * spread + r),
                    1.445 - v * (1.331 - 0.084 * k) + v * v * (0.061 * cos(6 * u) + 0.039 * sin(k)),
                    0.18 + 0.263 * v + 0.14 * sin(4 * v + 2 * u) + 0.121 * v * k,
                )

            train.grid(shadow if k % 2 else mail, fold, 9, 13)
            train.pipe(velvet, [fold(0.893, t) for t in steps(15)], 0.019)
            if not king:
                continue
            # Swept spectre trails, dark at the neck with an emissive edge.
            # Endpoints follow two opposing arcs instead of a rigid radial fan.
            mid = (s * (0.29 + 0.04 * k), 1.381 - 0.094 * k, 0.213)
            path = bezier(
                mid,
                (s * (0.69 + k * 0.088), 1.843 - 0.363 * k, 0.43),
                (s * (1.456 + k * 0.062), 1.176 - 0.248 * k, 0.37),
                (s * (0.927 + 0.111 * k), 2.029 - 0.442 * k + 0.061 * cos(k * 8), 0.637),
                24,
            )

            def wing(u, v, path=path, k=k, s=s):
                p = path[round(v * 24)]
                w = sin(pi * v) ** 0.76 * (0.137 + 0.046 * cos(v * 17 + k))
                barb = 0.186 * max(0, sin(24 * v + k)) ** 2
                return (
                    p.x + s * w * (u - 0.5),
                    p.y + w * (u - 0.5) * 1.54 - barb * (1 - u),
                    p.z - 0.128 * sin(u * pi) * sin(v * pi),
                )

            train.grid(
                lambda u, v: (
                    velvet if u < 0.21 else shadow if u < 0.38 else mail,
                    0.681 + 0.7 * v,
                ),
                wing,
                8,
                24,
            )
            train.pipe(
                amethyst,
                [wing(0.07, t) for t in steps(24)],
                [0.002 + 0.015 * sin(t * pi) ** 2 for t in steps(24)],
                5,
            )
            for j in range(2):
                path_tip = path[18 + j * 3]
                train.gem(
                    amethyst,
                    path_tip.x + s * 0.142,
                    path_tip.y + 0.067 * j,
                    path_tip.z,
                    0.022,
                    0.071 - 0.016 * j,
                    0.024,
                )
        for k in range(3):

            def sash(t, s=s, k=k):
                return (
                    s * (0.172 + 0.152 * t + 0.122 * k * t),
                    0.96 - 0.719 * t + 0.146 * k * t,
                    0.006 - 0.166 * t - 0.059 * sin(9 * t + k),
                )

            train.pipe(
                royal if king else steel,
                [sash(t) for t in steps(14)],
                [0.031 * (1 - t) + 0.002 for t in steps(14)],
                6,
            )


def eclipse(item, origin):
    x, y, z = origin

    def wheel(a, r, d=0):
        return (x + cos(a) * r, y + 0.906 + sin(a) * r, z + d)

    item.pipe(
        black,
        [(x, y + h, z) for h in [-1.267, -1.087, 0.515, 0.622]],
        [0.006, 0.039, 0.032, 0.067],
        12,
        flat=True,
    )
    for h in [-1.083, -0.24, 0.12, 0.413, 0.481, 0.57]:
        item.band(royal, x, y + h, z, 0.048, 0.048, 0.008)
    for i in range(8):
        a = tau * i / 8
        item.pipe(
            royal,
            [wheel(a, 0.211), wheel(a, 0.299), wheel(a, 0.421 if i % 2 == 0 else 0.349)],
            [0.036, 0.044, 0.001],
            6,
            flat=True,
        )
        item.pipe(
            iron,
            [wheel(a - 0.418, 0.305), wheel(a, 0.233), wheel(a + 0.418, 0.305)],
            [0.002, 0.052, 0.002],
        )
    for r, color, w in [(0.282, royal, 0.014), (0.222, amethyst, 0.012), (0.196, black, 0.023)]:
        item.pipe(color, [wheel(t * tau, r) for t in steps(48)], w)
    item.oval(ink, x, y + 0.906, z, 0.18, 0.18, 0.132, 16)
    for i in range(3):
        item.pipe(
            flare,
            [wheel(t * 5.7 + i * tau / 3, t * 0.145, -0.149 + 0.058 * t) for t in steps(28)],
            [0.001 + 0.015 * sin(pi * t) for t in steps(28)],
        )
    item.oval(ivory, x, y + 0.906, z - 0.153, 0.043, 0.043, 0.051)


def shield(item, origin):
    x, y, z = origin

    def point(a, r, d=0):
        u = cos(a)
        v = sin(a)
        w = 0.319 * (1 + 0.34 * v)
        return (
            x + w * u * r,
            y + (0.509 * v - 0.089 + 0.078 * cos(4 * a)) * r,
            z - 0.139 - 0.182 * (1 - r * r) - d,
        )

    item.surface(
        black, [[point(tau * i / 44, r) for i in range(44)] for r in [0.001, 0.41, 0.63, 0.91, 1]]
    )
    for r in [0.71, 0.933, 1]:
        item.pipe(steel, [point(tau * t, r, 0.006) for t in steps(44)], 0.011)
    for i in range(8):
        a = tau * i / 8
        item.pipe(amethyst, [point(a, r, 0.013) for r in [0.18, 0.51, 0.74]], [0.006, 0.014, 0.001])
    item.gem(steel, x, y, z - 0.344, 0.107, 0.222, 0.041)
    item.gem(amethyst, x, y, z - 0.387, 0.071, 0.166, 0.036)


def sentinel():
    body = Part("Mantle", (0, 1, 0))
    armor(body, False)
    body.finish()
    head = Part("Cowl", (0, 1.52, 0), body)
    helm(head, False)
    head.finish()
    train = Part("Train", (0, 1.45, 0.2), body)
    shroud(train, False)
    train.finish()
    feet(iron, steel)
    for side in ("L", "R"):
        hand, origin = arm(side, body, mail, steel, iron)
        item = Part("Focus" + side, origin, hand)
        if side == "L":
            shield(item, origin)
        else:
            x, y, z = origin
            item.pipe(iron, [(x, y - 0.221, z), (x, y + 0.129, z)], 0.026)
            item.pipe(
                steel,
                [(x - 0.201, y + 0.241, z), (x, y + 0.126, z), (x + 0.201, y + 0.241, z)],
                [0.002, 0.059, 0.002],
                6,
                flat=True,
            )
            item.pipe(
                amethyst,
                [(x, y + 0.144, z), (x, y + 0.359, z), (x, y + 1.168, z)],
                [0.037, 0.089, 0.002],
                5,
                flat=True,
            )
        item.finish()


def overlord():
    body = Part("Mantle", (0, 1, 0))
    armor(body, True)
    body.finish()
    head = Part("Cowl", (0, 1.52, 0), body)
    helm(head, True)
    head.finish()
    train = Part("Train", (0, 1.45, 0.2), body)
    shroud(train, True)
    train.finish()
    hand, origin = arm("L", body, shadow, royal, iron, boss=True)
    staff = Part("FocusL", origin, hand)
    eclipse(staff, origin)
    staff.finish()
    hand, origin = arm("R", body, shadow, royal, iron, boss=True)
    spell = Part("FocusR", origin, hand)
    x, y, z = origin
    spell.oval(black, x, y - 0.244, z, 0.116, 0.116, 0.116, 16)
    for j in range(3):

        def curl(t, j=j):
            a = tau * t
            return (
                x + 0.139 * cos(a),
                y - 0.244 + 0.147 * sin(a) * cos(j * 1.9),
                z + 0.145 * sin(a) * sin(j * 1.9),
            )

        spell.pipe(flare, [curl(t) for t in steps(28)], 0.009)
    spell.finish()
