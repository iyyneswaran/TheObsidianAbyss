import { sanctum, amethyst } from "./sanctum.js";
import { gorge } from "./gorge.js";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { randomStream, elevation, pillars } from "@obsidian/game-core";

import { masonry, noise, flagstones } from "./surfaces.js";

export function halo(color: number, size: number, intensity = 0.58) {
  const disc = new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.ShaderMaterial({
      uniforms: {
        tint: { value: new T.Color(color) },
        power: { value: intensity },
      },
      vertexShader: `varying vec2 line;
  void main(){line=uv-.5;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 line; uniform vec3 tint;uniform float power;
    void main(){float r=max(0.,1.-length(line)*2.);gl_FragColor=vec4(tint,power*r*r*r);}
  `,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  disc.frustumCulled = false;
  return disc;
}
export function citadel(scene: T.Scene, fail: () => void) {
  const rnd = randomStream(247);
  const dark = 0x211b31,
    slate = 0x52455d,
    light = 0x85748a,
    metal = 0x352e40,
    brass = 0xc18646;
  scene.background = new T.Color(0x3e345d);
  scene.fog = new T.FogExp2(0x544f81, 0.0186);
  const types = {
    block: new T.BoxGeometry(),
    brick: new RoundedBoxGeometry(1, 1, 1, 1, 0.058),
    post: new T.CylinderGeometry(1, 1, 1, 10),
    spire: new T.ConeGeometry(1, 1, 9),
    gem: new T.OctahedronGeometry(),
    shard: new T.LatheGeometry(
      [
        new T.Vector2(0.87, 0),
        new T.Vector2(1, 0.69),
        new T.Vector2(0.16, 0.97),
        new T.Vector2(0, 1),
      ],
      6,
    ),
    link: new T.TorusGeometry(0.106, 0.027, 7, 14).scale(1, 1.62, 1),
    rubble: new T.DodecahedronGeometry(1, 0),
    spindle: new T.LatheGeometry(
      [
        [0.21, 0],
        [0.21, 0.105],
        [0.148, 0.128],
        [0.148, 0.19],
        [0.111, 0.207],
        [0.084, 0.36],
        [0.099, 0.548],
        [0.145, 0.59],
        [0.153, 0.65],
        [0.178, 0.69],
        [0.178, 0.75],
      ].map(([x, y]) => new T.Vector2(x, y)),
      9,
    ),
    bowl: new T.LatheGeometry(
      [
        [0.025, 0],
        [0.301, 0.05],
        [0.343, 0.14],
        [0.39, 0.144],
        [0.398, 0.184],
        [0.372, 0.209],
        [0.27, 0.217],
        [0.149, 0.392],
        [0.141, 0.431],
        [0.211, 0.46],
        [0.226, 0.52],
        [0.287, 0.542],
        [0.387, 0.606],
        [0.441, 0.67],
        [0.457, 0.71],
        [0.412, 0.73],
        [0.07, 0.635],
      ].map(([x, y]) => new T.Vector2(x, y)),
      16,
    ),
    rim: new T.TorusGeometry(0.46, 0.034, 6, 32).rotateX(Math.PI / 2),
  };
  type Shape = keyof typeof types;
  const batches = new Map<
    string,
    { g: Shape; lit: boolean; parts: [T.Matrix4, T.Color][] }
  >();
  const stone = masonry(fail);
  scene.add(flagstones(stone.floor));
  const rock = stone.wall,
    glow = new T.MeshBasicMaterial({ color: new T.Color(2, 2, 2) });
  function piece(
    g: Shape,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tilt = 0,
    yaw = 0,
    lit = false,
    lean = 0,
    k = 1,
  ) {
    const key = g + lit;
    if (!batches.has(key)) batches.set(key, { g, lit, parts: [] });
    const m = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(lean, yaw, tilt))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    batches.get(key)!.parts.push([m, new T.Color(c).multiplyScalar(k)]);
  }
  function lamp(x: number, y: number, z: number, color: number, size: number) {
    const a = halo(color, size);
    a.position.set(x, y, z);
    scene.add(a);
  }
  const flames: T.Vector3[] = [];
  function brazier(x: number, y: number, z: number) {
    piece("bowl", 0x84685b, x, y, z, 1, 1, 1);
    piece("rim", metal, x, y + 0.68, z, 1, 1, 1);
    piece("rim", 0x975727, x, y + 0.94, z, 1.128, 1, 1.128);
    for (let i = 0; i < 14; i++) {
      const a = (i * tau) / 14,
        c = Math.cos(a),
        s = Math.sin(a);
      piece(
        "post",
        0x533437,
        x + 0.432 * c,
        y + 0.826,
        z + 0.432 * s,
        0.025,
        0.492,
        0.025,
        -0.36 * c,
        0,
        false,
        0.36 * s,
      );
      if (i % 2 === 0)
        piece(
          "spire",
          brass,
          x + 0.529 * c,
          y + 1.082,
          z + 0.529 * s,
          0.05,
          0.152,
          0.05,
        );
    }
    flames.push(new T.Vector3(x, y + 0.684, z));
    lamp(x, y + 1.075, z, 0xff611c, 4.09);
  }
  for (let i = 0; i <= 20; i++) {
    const z = -18 - i * 0.4;
    for (let j = -3; j <= 3; j++)
      piece(
        "brick",
        light,
        j * 1.53,
        elevation(z) - 0.157,
        z,
        1.525,
        0.32,
        0.45,
      );
  }
  piece("block", dark, 0, -4.15, -6.25, 12.69, 7.89, 24.42);
  piece("block", dark, 0, -2.58, -43, 18.25, 11.75, 34);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 49; j++) {
      const z = 5 - j * 0.49,
        x = s * 5.94;
      if (
        (j >= 15 && j <= 21) ||
        j === 26 ||
        j === 34 ||
        (s < 0 && j > 25 && j < 31)
      )
        continue;
      piece("spindle", slate, x, 0.12, z, 1, 1, 1);
      piece("brick", slate, x, 0.102, z, 0.581, 0.237, 0.496);
      if (j % 2) {
        piece("brick", slate, x, 0.907, z + 0.245, 0.524, 0.147, 0.962);
        piece("brick", light, x, 0.983, z + 0.245, 0.56, 0.07, 0.965);
      }
    }
    for (let j = 0; j < 5; j++) {
      const x = s * 5.93,
        z = 4 - j * 5.35;
      piece("brick", slate, x, 0.605, z, 0.935, 1.28, 0.91);
      for (const y of [0.15, 1.18, 1.32])
        piece("brick", y === 1.18 ? light : metal, x, y, z, 1.12, 0.155, 1.12);
      if (j % 2 === 0 || (j === 1 && s > 0)) brazier(x, 1.42, z);
    }
    for (let j = 0; j < 14; j++) {
      const z = -18 - j * 0.62;
      piece("brick", slate, s * 5.12, elevation(z) - 1, z, 0.81, 3, 0.62);
      piece("brick", light, s * 5.12, elevation(z) + 0.56, z, 0.87, 0.14, 0.62);
    }
    for (let i = 0; i < 465; i++) {
      const x = s * (2.69 + 3.14 * Math.sqrt(rnd())),
        z = 4 - rnd() * 21,
        r = 0.02 + rnd() ** 4 * 0.164;
      piece(
        "rubble",
        slate,
        x,
        0.022,
        z,
        r,
        0.72 * r,
        r * 1.67,
        rnd(),
        rnd() * 6,
      );
    }
  }
  function crystal(x: number, y: number, z: number, h: number) {
    for (let j = 0; j < 11; j++) {
      const a = rnd() * 6.28,
        r = j === 0 ? 0 : rnd() * 0.97,
        b = h * (1.05 - r) * (0.6 + rnd() * 0.49);
      const px = x + Math.sin(a) * r,
        pz = z + Math.cos(a) * r;
      piece(
        "shard",
        0xffffff,
        px,
        y - 0.07,
        pz,
        b * 0.154,
        b,
        b * 0.163,
        -r * 0.92 * Math.sin(a),
        a * 0.13,
        false,
        r * 0.9 * Math.cos(a),
      );
    }
    lamp(x, y + 0.68, z, 0xaf3bff, 3.26);
  }
  crystal(5.02, 0, -3.6, 1.67);
  crystal(5.48, 0, -5.12, 2.26);
  crystal(4.74, 0, -2.19, 0.915);
  crystal(-5.15, 0, -13.8, 1.8);
  crystal(5.27, 0, -14.2, 1.63);
  function tower(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    near = false,
  ) {
    piece("post", slate, x, y + h * 0.5, z, r, h, r);
    for (const p of [0, 0.051, 0.61, 0.91, 0.967, 0.99]) {
      const w = r * (p === 0.99 ? 1.19 : 1.097);
      piece(
        "post",
        p === 0.967 ? light : metal,
        x,
        y + p * h,
        z,
        w,
        0.144 * r + 0.085,
        w,
      );
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        c = Math.cos(a),
        s = Math.sin(a),
        u = x + s * r,
        v = z + c * r;
      piece(
        "block",
        dark,
        u,
        y + h * 0.54,
        v,
        0.29 * r,
        h * 0.92,
        0.227 * r,
        0,
        a,
      );
      piece(
        "spire",
        metal,
        u,
        y + h * 1.07,
        v,
        0.234 * r,
        0.203 * h,
        0.234 * r,
      );
      if (i % 2 === 0 || near)
        piece(
          "block",
          i % 2 ? 0xc050ff : 0xff9144,
          u + s * 0.125 * r,
          y + h * 0.835,
          v + c * 0.125 * r,
          0.082 * r,
          h * 0.089,
          0.07 * r,
          0,
          a,
          true,
        );
      if (near) {
        piece(
          "block",
          light,
          u + s * 0.13 * r,
          y + h * 0.419,
          v + c * 0.13 * r,
          0.12 * r,
          h * 0.82,
          0.084 * r,
          0,
          a,
        );
        piece(
          "spire",
          slate,
          u + s * 0.25 * r,
          y + 0.16 * h,
          v + c * 0.25 * r,
          r * 0.25,
          0.45 * h,
          r * 0.25,
        );
      }
    }
    piece("spire", dark, x, y + h * 1.18, z, 1.11 * r, h * 0.41, 1.11 * r);
    piece(
      "gem",
      0xd472ff,
      x,
      y + h * 1.395,
      z,
      0.14 * r,
      0.44 * r,
      0.14 * r,
      0,
      0,
      true,
    );
  }
  function arch(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    c: number,
    thick: number,
    depth: number,
  ) {
    for (const s of [-1, 1]) {
      piece("block", c, x + w * s, y + h / 2, z, thick, h, depth);
      let a = w,
        b = h;
      for (let i = 1; i <= 12; i++) {
        const t = i / 12,
          px = w * (2 * Math.cos((t * Math.PI) / 3) - 1),
          py = h + w * 1.88 * Math.sin((t * Math.PI) / 3);
        piece(
          "block",
          c,
          x + (s * (a + px)) / 2,
          y + (b + py) / 2,
          z,
          thick,
          Math.hypot(px - a, py - b) + 0.03,
          depth,
          Math.atan2(s * (a - px), py - b),
        );
        a = px;
        b = py;
      }
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const z = 12 - rnd() * 88;
      tower(
        s * (33 + rnd() * 30),
        -13,
        z - 21,
        0.85 + rnd() * 1.9,
        18 + rnd() * 32,
      );
    }
    for (let i = 0; i < 18; i++) {
      const a = s * (9 + rnd() * 27),
        z = -32 - rnd() * 9;
      tower(a, -7, z, 0.41 + rnd() * 0.6, 9 + rnd() * 15);
    }
    for (let i = 0; i < 5; i++) {
      const x = s * (9.8 + i * 7.25);
      arch(x, -14, -24, 3.625, 17, slate, 0.83, 2);
      piece("block", slate, x, 9, -24, 7.3, 0.85, 2.12);
      tower(x + s * 3.6, -14, -24, 0.78, 24 + rnd() * 3.7);
      for (let j = 0; j < 17; j++)
        piece(
          "post",
          metal,
          x - 3.42 + 0.42 * j,
          9.69,
          -23.23,
          0.071,
          0.92,
          0.071,
        );
      piece("brick", metal, x, 10.14, -23.2, 7.31, 0.132, 0.19);
      for (let j = 0; j < 2; j++) {
        arch(x - 1.812 + j * 3.624, -12, -25, 1.807, 12.6, slate, 0.59, 1.78);
        piece(
          "brick",
          slate,
          x - 1.812 + j * 3.624,
          3.66,
          -25,
          3.624,
          0.57,
          1.96,
        );
      }
      if (s === -1) lamp(x - 3.45, 10.31, -22.86, 0xff692b, 5);
    }
    for (const z of [-14, -29, -40, -52]) {
      if (z === -14 && s < 0) continue;
      tower(s * (z === -14 ? 9.5 : 9), -8, z, 1.75, 24 + rnd() * 6, true);
      if (z < -30) piece("block", slate, s * 10, 5, z, 1.88, 28, 13);
    }
    for (const z of [-30, -54]) {
      piece("block", slate, s * 7, 9, z, 7.8, 18, 2);
      tower(s * 4, 3.42, z + 1.72, 1.37, 16, true);
      tower(s * 7.3, 3.3, z + 0.75, 1.2, 18.4, true);
      for (const h of [4.18, 5.3, 14.3, 15.2, 16.7])
        piece("block", metal, s * 6.2, h, z + 1.25, 6.5, 0.41, 1.65);
      brazier(s * 3.47, 3.64, z + 3.64);
      crystal(s * 5.63, 3.51, z + 4.1, 3);
    }
    // Alternating links spaced by arc length along each suspended cable.
    for (const k of [0, 1]) {
      const path = new T.CatmullRomCurve3([
        new T.Vector3(s * 2, 14.4, -3 - 9 * k),
        new T.Vector3(s * 5.2, 6.34, -5.55 - 9 * k),
        new T.Vector3(s * 9, 3.27, -9.22 - 9 * k),
        new T.Vector3(s * 13, 5.45, -13 - 9 * k),
        new T.Vector3(s * 16.25, 11.47, -16 - 9 * k),
      ]);
      const count = Math.ceil(path.getLength() / 0.284);
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const rotation = new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          path.getTangentAt(t),
        );
        rotation.multiply(
          new T.Quaternion().setFromAxisAngle(
            new T.Vector3(0, 1, 0),
            i % 2 ? 0.49 : 2.061,
          ),
        );
        const m = new T.Matrix4()
          .makeRotationFromQuaternion(rotation)
          .setPosition(path.getPointAt(t));
        if (!batches.has("link"))
          batches.set("link", { g: "link", lit: false, parts: [] });
        batches.get("link")!.parts.push([m, new T.Color(0.24, 0.18, 0.145)]);
      }
    }
    for (let j = 0; j < 4; j++) {
      const z = -33.4 - j * 5.52;
      tower(s * 8.74, 3.51, z, 0.827, 13, true);
      brazier(s * 7.95, 3.64, z + 1.42);
    }
  }
  for (const z of [-30, -54]) {
    for (let i = 0; i < 6; i++)
      arch(
        0,
        3.6,
        z + 1.71 - i * 0.29,
        3.65 - i * 0.152,
        6.02,
        i === 3 ? brass : i % 2 ? metal : light,
        0.266,
        0.45,
      );
    for (let j = 0; j < 4; j++)
      tower((j - 1.5) * 3.34, 14, z - 3.86, 1.65, 6 + rnd() * 12);
  }
  for (const z of [-39, -50])
    for (const s of [-1, 1]) tower(s * 6, 3.47, z, 1.06, 10, true);
  for (const z of [-35, -40, -46, -51])
    arch(0, 3.53, z, 8.82, 7, metal, 0.76, 1.45);
  piece("block", dark, 0, 11, -55.2, 16, 16, 1);
  // Throne with fan of seven carved spires.
  for (let i = -3; i <= 3; i++)
    piece(
      "gem",
      brass,
      i * 0.56,
      5.86,
      -52.41,
      0.42,
      5 - Math.abs(i) * 0.65,
      0.62,
      -0.116 * i,
    );
  piece("brick", metal, 0, 4, -52, 3.7, 1.08, 1.74);
  for (const [x, z] of pillars) if (z === -4) crystal(x, 0, z, 1.6);
  // Warm altar stations light the approach to the throne at ground level.
  for (const s of [-1, 1]) {
    for (const z of [-36, -43, -48]) {
      crystal(s * 7.69, 3.58, z, 1.86);
      piece("brick", slate, s * 7.72, 3.97, z - 0.96, 1.05, 0.84, 1.1);
      brazier(s * 7.72, 4.44, z - 0.96);
    }
    for (let i = 0; i < 82; i++) {
      const r = rnd() ** 3 * 0.193 + 0.033;
      piece(
        "rubble",
        slate,
        s * (6.98 + 1.78 * rnd()),
        3.64,
        -33 - rnd() * 19,
        r,
        r * 0.85,
        r * 1.36,
        rnd(),
        6 * rnd(),
      );
    }
  }
  const gate = new T.Group();
  scene.add(gate);
  const pulse = { value: 0 };
  sanctum(gate, -30.17, pulse);
  sanctum(scene, -53.91, pulse);
  for (const z of [-26.67, -51.85])
    for (const s of [-1, 1]) {
      for (const [y, w, h] of [
        [4.45, 1.42, 2.25],
        [5.38, 1.56, 0.29],
        [5.6, 1.46, 0.21],
      ] as const)
        piece("post", slate, 5.7 * s, y, z, w, h, w);
      for (let i = 0; i < 9; i++) {
        const a = (i * Math.PI) / 8;
        piece(
          "post",
          light,
          5.7 * s + 1.38 * Math.cos(a),
          4.47,
          z + 1.38 * Math.sin(a),
          0.068,
          1.46,
          0.07,
        );
      }
    }
  // Folded standards on bronze poles. The heraldry is raised off the cloth.
  function standard(x: number, y: number, z: number) {
    const w = 1.79,
      h = 5.09;
    const g = new T.PlaneGeometry(w, h, 32, 22),
      p = g.getAttribute("position");
    const fold = (x: number, y: number) =>
      0.078 * Math.sin(x * 11 + y * 0.49) + 0.046 * Math.cos(5 * x - y * 0.68);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i);
      p.setXYZ(
        i,
        u,
        v +
          Math.max(0, -v - 1.84) *
            (Math.abs(u) * 0.73 +
              0.34 * Math.cos(11 * u) +
              0.15 * Math.sin(58 * u)),
        fold(u, v),
      );
    }
    g.computeVertexNormals();
    const cloth = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        color: 0x45204c,
        side: T.DoubleSide,
        roughness: 0.87,
      }),
    );
    cloth.castShadow = true;
    cloth.receiveShadow = true;
    cloth.position.set(x, y, z);
    scene.add(cloth);
    piece("post", brass, x, y + h / 2, z, 0.053, w + 0.66, 0.053, Math.PI / 2);
    for (const s of [-1, 1]) {
      piece(
        "gem",
        brass,
        x + s * (w / 2 + 0.33),
        y + h / 2,
        z,
        0.16,
        0.111,
        0.13,
      );
      piece(
        "block",
        brass,
        x + s * 0.824,
        y + 0.21,
        z + 0.116,
        0.032,
        h - 0.48,
        0.032,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      piece(
        "gem",
        0xbe853f,
        x + 0.453 * Math.sin(a),
        y + 0.34 + 0.62 * Math.cos(a),
        z + 0.154,
        0.055,
        i % 2 ? 0.178 : 0.357,
        0.031,
        -a,
        0,
        true,
      );
    }
    piece(
      "gem",
      0xb68646,
      x,
      y + 0.34,
      z + 0.17,
      0.268,
      0.48,
      0.048,
      0,
      0,
      true,
    );
    piece("gem", 0x491947, x, y + 0.34, z + 0.197, 0.19, 0.37, 0.057);
  }
  for (const side of [-1, 1]) {
    if (side > 0) {
      standard(6.63 * side, 5.12, -12.4);
      standard(7.39, 5.78, -9.65);
    }
    standard(7.91 * side, 9.11, -25.78);
    standard(4.06 * side, 9, -52);
    for (let i = 0; i < 8; i++) {
      const z = -18 - i * 0.93;
      piece(
        "block",
        brass,
        side * 4.61,
        elevation(z) + 0.22,
        z,
        0.06,
        0.084,
        1.05,
        0,
        0,
        false,
        0.423,
      );
    }
    // Pinnacles and slim ribs break up the silhouette of the gatehouse.
    for (let i = 0; i < 9; i++) {
      const x = side * (3.41 + i * 0.37);
      piece(
        "spire",
        i % 2 ? metal : light,
        x,
        11.98,
        -26.91,
        0.165,
        4.15 + (i % 3),
        0.17,
      );
      piece("post", slate, x, 7.5, -26.92, 0.127, 7.4, 0.127);
      for (const y of [5, 9.5, 10.2])
        piece("post", brass, x, y, -26.87, 0.166, 0.148, 0.166);
    }
    for (let i = 0; i < 5; i++)
      arch(
        side * 6.74,
        4.9,
        -27.28 + i * 0.04,
        1.2 - i * 0.104,
        5.42,
        light,
        0.118,
        0.12,
      );
  }
  piece("block", dark, 0, 15.26, -30.2, 6.47, 4.14, 1.1);
  for (let i = 0; i < 5; i++)
    arch(
      0,
      3.6,
      -27.98 - i * 0.12,
      3.21 + i * 0.112,
      5.81,
      i % 2 ? 0x412944 : metal,
      0.083,
      0.16,
    );
  // Animated tongues of fire on volumes with a hot central core.
  const flamePaint = new T.ShaderMaterial({
    uniforms: { pulse },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `uniform float pulse;varying vec3 q;
    void main(){
    q=position; vec3 a=position;
    a.x+=sin(a.y*6.+pulse*6.)*.12*(a.y+.5);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(a,1.);}`,
    fragmentShader:
      noise +
      `uniform float pulse;varying vec3 q;
     void main(){
      float v=q.y+.5;
      float fire=rock(q*vec3(4.,1.7,4.)-vec3(0.,pulse*3.,0.));
      float core=.63-v+1.31*(fire-.444)+.53*rock(q*vec3(19.,6.,18.)-vec3(0.,pulse*8.,0.))-.18;
      core-=length(q.xz)*v*.51;
      gl_FragColor=vec4(mix(vec3(1.31,.036,.002),vec3(3.8,1.21,.196),smoothstep(.14,.79,core)),smoothstep(-.04,.34,core));
     }`,
  });
  const tongues = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 12, 14),
    flamePaint,
    flames.length * 4,
  );

  tongues.frustumCulled = false;
  scene.add(tongues);
  gorge(scene, stone.basalt, pulse, lamp);
  const lavaLight = new T.PointLight(0xff7227, 74, 14);
  lavaLight.position.set(-6, 2.7, -5);
  const violet = new T.PointLight(0xc236ff, 144, 21);
  violet.position.set(1, 5, -26);
  const blue = new T.PointLight(0x8c4bff, 98, 16);
  blue.position.set(0, 7, -43);
  const shards = new T.PointLight(0xc267ff, 15, 10);
  shards.position.set(4.89, 1.63, -3.2);
  scene.add(lavaLight, violet, blue, shards);
  const gems = amethyst(pulse);
  const iron = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.68 });
  for (const { g, lit, parts } of batches.values()) {
    const mesh = new T.InstancedMesh(
      types[g],
      lit
        ? glow
        : g === "shard"
          ? gems
          : g === "link" || g === "rim" || g === "bowl"
            ? iron
            : g === "rubble"
              ? stone.basalt
              : rock,
      parts.length,
    );
    parts.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c);
    });
    mesh.receiveShadow = !lit;
    mesh.castShadow = !lit && g !== "link" && g !== "rubble" && g !== "spire";
    scene.add(mesh);
  }
  const motes = new T.InstancedMesh(
    types.gem,
    new T.MeshBasicMaterial({ color: 0xffad36 }),
    flames.length * 8 + 440,
  );
  motes.frustumCulled = false;
  scene.add(motes);
  const m = new T.Matrix4();
  return {
    ready: stone.ready,
    dispose: stone.dispose,
    update(time: number, open: boolean) {
      pulse.value = time;
      gate.visible = !open;
      violet.intensity = (!open ? 101 : 33) + Math.sin(time * 3) * 7;
      lavaLight.intensity =
        52 + 6 * Math.sin(time * 5) + 4 * Math.cos(time * 9);
      for (let i = 0; i < tongues.count; i++) {
        const f = flames[Math.floor(i / 4)]!,
          h = 1.22 + Math.sin(i * 7 + time * 6) * 0.36;
        m.makeScale(0.337, h, 0.32).setPosition(
          f.x + 0.226 * Math.sin(i * 5),
          f.y + h * 0.504,
          f.z + 0.215 * Math.cos(i * 5),
        );
        tongues.setMatrixAt(i, m);
      }
      tongues.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < motes.count; i++) {
        const f = flames[Math.floor(i / 8)],
          n = Math.sin(i * 54.76),
          k = Math.sin(i * 46.69);
        if (f) {
          const a = 0.78 + 0.245 * Math.sin(i + time * 13);
          m.makeScale(0.017, 0.044, 0.013).setPosition(
            f.x + n * 0.33,
            f.y + 0.12 + ((a + k + time * 1.57) % 1.4),
            f.z + k * 0.3,
          );
        } else
          m.makeScale(0.0053, 0.011, 0.0065).setPosition(
            n * 10,
            ((time * 0.83 + Math.abs(k) * 20) % 6) - 0.25,
            k * 18 - 20,
          );
        motes.setMatrixAt(i, m);
      }
      motes.instanceMatrix.needsUpdate = true;
    },
  };
}
const tau = 2 * Math.PI;
