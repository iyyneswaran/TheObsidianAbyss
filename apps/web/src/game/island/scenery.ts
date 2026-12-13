import * as T from "three";
import {
  groundMesh,
  height,
  onRoad,
  randomStream,
  scenery,
} from "@obsidian/game-core";

// World-space texels keep the broken edges of the paths at a consistent scale.
function turf() {
  const n = 1536,
    bytes = new Uint8Array(n * n * 4),
    rng = randomStream(476);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / n) * 188 - 94,
        z = (j / n) * 188 - 94,
        r = Math.hypot(x, z);
      const brush =
        Math.sin(x * 0.56 + z * 0.46) +
        Math.sin(z * 1.21 - x * 0.21) +
        0.57 * Math.sin(z * 2.7 + x * 1.9);
      const sand = r > 78 + 3 * Math.sin(x * 0.14) + 2 * Math.cos(z * 0.24);
      const path = onRoad(
        x + brush * 0.24 + rng() * 0.33,
        z + brush * 0.17 + rng() * 0.36,
      );
      const row = Math.floor(j / 6),
        col = Math.floor((i + (row % 2) * 5) / 11);
      let color = sand
        ? 0xd69c7e
        : path
          ? 0xc8ae8b
          : brush > 1.35
            ? 0xa1bf59
            : brush > 0.2
              ? 0x73aa53
              : brush > -0.9
                ? 0x599a58
                : 0x478761;
      if (r < 8.5)
        color =
          Math.abs(r - 7.7) < 0.14 ||
          Math.abs(r - 4.4) < 0.1 ||
          Math.abs(Math.sin(Math.atan2(x, z) * 8) * r) < 0.07
            ? 0xffce6d
            : 0x87869a;
      const edge = path && ((i + (row % 2) * 5) % 11 === 0 || j % 6 === 0);
      const k =
        (path
          ? Math.sin(row * 176 + col * 55) * 10 +
            (edge ? -33 : j % 6 === 1 ? 13 : 0)
          : brush * 6) +
        rng() * 15 -
        7;
      const off = (j * n + i) * 4;
      for (let b = 0; b < 3; b++)
        bytes[off + b] = Math.min(
          255,
          Math.max(0, ((color >> (16 - b * 8)) & 255) + k),
        );
      bytes[off + 3] = 255;
    }
  const tex = new T.DataTexture(bytes, n, n);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
export function buildIsland(scene: T.Scene, raid = false) {
  const rng = randomStream(123),
    mesh = groundMesh();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(mesh.vertices, 3));
  geometry.setIndex(new T.BufferAttribute(mesh.indices, 1));
  const uv: number[] = [];
  for (let i = 0; i < mesh.vertices.length; i += 3)
    uv.push(mesh.vertices[i]! / 188 + 0.5, mesh.vertices[i + 2]! / 188 + 0.5);
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const floor = new T.Mesh(
    geometry,
    new T.MeshLambertMaterial({ map: turf() }),
  );
  floor.receiveShadow = true;
  scene.add(floor);
  const ocean = new T.Mesh(
    new T.PlaneGeometry(350, 350),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float t;void main(){
 vec2 a=floor(p*7.)/7.;
 float w=sin(a.y*3.+t+sin(a.x*.75))+sin(a.x*1.2+t*.6+sin(a.y));
 float m=smoothstep(79.,96.,length(a));
 vec3 c=mix(vec3(.1,.68,.71),vec3(.04,.14,.33),m);
 gl_FragColor=vec4(c+w*.035+step(1.85,w)*.37,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  ocean.rotation.x = -Math.PI / 2;
  scene.add(ocean);
  const geos = {
    leaf: new T.IcosahedronGeometry(1, 0),
    beam: new T.BoxGeometry(),
    pole: new T.CylinderGeometry(0.72, 1, 1, 7),
    roof: new T.CylinderGeometry(0.23, 1, 1, 4),
    spire: new T.OctahedronGeometry(1),
    needle: new T.ConeGeometry(1, 1, 7),
  };
  type Shape = keyof typeof geos;
  const batches = new Map<
    string,
    { shape: Shape; lit: boolean; matrices: T.Matrix4[]; colors: T.Color[] }
  >();
  const tmp = new T.Object3D();
  function add(
    shape: Shape,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    tilt = 0,
    lit = false,
  ) {
    const key =
      shape + ":" + Math.floor(x / 21) + ":" + Math.floor(z / 21) + ":" + lit;
    let batch = batches.get(key);
    if (!batch) {
      batch = { shape, lit, matrices: [], colors: [] };
      batches.set(key, batch);
    }
    tmp.position.set(x, y, z);
    tmp.scale.set(w, h, d);
    tmp.rotation.set(0, angle, tilt);
    tmp.updateMatrix();
    batch.matrices.push(tmp.matrix.clone());
    batch.colors.push(new T.Color(c).multiplyScalar(0.85 + rng() * 0.29));
  }
  const flecks = randomStream(8357);
  const dark = 0x35213e,
    gold = 0xeaa65e,
    wood = 0x692f32;
  for (const l of scenery) {
    if (raid && Math.hypot(l.x, l.z) < 19) continue;
    const { x, z, size: s, kind } = l,
      y = height(x, z);
    if (kind === "tree") {
      const pink = (x > 8 && z > -28 && z < 32) || rng() < 0.18;
      add(
        "pole",
        0x543242,
        x,
        y + s * 1.65,
        z,
        0.43 * s,
        4.5 * s,
        0.42 * s,
        0,
        0.06,
      );
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.1;
        add(
          "pole",
          0x673942,
          x + 0.44 * s * Math.cos(a),
          y + 2.55 * s,
          z - 0.44 * s * Math.sin(a),
          0.2 * s,
          1.95 * s,
          0.21 * s,
          a,
          -0.71,
        );
        add(
          "pole",
          0x563340,
          x + 0.4 * s * Math.cos(a),
          y + 0.16 * s,
          z - 0.4 * s * Math.sin(a),
          0.21 * s,
          1.16 * s,
          0.25 * s,
          a,
          1,
        );
      }
      if (!pink && rng() < 0.46) {
        for (let i = 0; i < 4; i++) {
          const r = (1.78 - i * 0.3) * s;
          add(
            "needle",
            [0x144956, 0x18695e, 0x368662, 0x6eaf62][i]!,
            x,
            y + (2.45 + i * 1.08) * s,
            z,
            r,
            3.6 * s,
            r,
            i * 0.46,
          );
        }
      } else {
        const hues = pink
          ? [0x8f365f, 0xc84870, 0xf3788a, 0xffacac, 0xffd7c4]
          : x < 0
            ? [0x154954, 0x187165, 0x358c67, 0x73ad60, 0xadc95b]
            : [0x293953, 0x265b68, 0x337e75, 0x5da66a, 0xacc55a];
        for (let i = 0; i < 19; i++) {
          const a = i * 2.39,
            k = i / 19,
            r = s * (1 - k) * 1.75;
          const cx = x + Math.sin(a) * r,
            cz = z + Math.cos(a) * r,
            cy = y + s * (3.2 + 1.65 * k + rng() * 0.64);
          const b = s * (0.84 + rng() * 0.8);
          add(
            "leaf",
            hues[Math.floor(k * 4)]!,
            cx,
            cy,
            cz,
            b,
            b * 0.76,
            b * 0.88,
            a,
            k * 0.3,
          );
          if (i % 3 === 0) {
            for (let j = 0; j < 10; j++) {
              const t = j * 2.39,
                v = flecks() * 0.76;
              const a = b * Math.sqrt(1 - v * v);
              const tone =
                hues[Math.min(4, Math.floor(k * 4) + (j % 2 ? 1 : 0))]!;
              add(
                "leaf",
                tone,
                cx + a * Math.sin(t) * 0.93,
                cy + b * v * 0.69,
                cz + a * Math.cos(t) * 0.81,
                0.28 * b,
                0.19 * b,
                0.25 * b,
                t,
                0.35,
              );
            }
          }
          if (i % 2 === 0)
            add(
              "leaf",
              hues[Math.floor(k * 4) + 1]!,
              cx - 0.18,
              cy + b * 0.58,
              cz,
              b * 0.75,
              b * 0.35,
              b * 0.77,
              a,
            );
        }
      }
    } else if (kind === "pagoda") {
      const box = (c: number, dy: number, w: number, h: number) =>
        add("beam", c, x, y + dy, z, w, h, w);
      box(0x554366, 0.06, 4.8, 1.2);
      box(0xbba591, 0.7, 4.65, 0.35);
      box(wood, 2.05, 3.62, 2.5);
      for (const d of [-1, 1]) {
        for (const e of [-1, 1])
          add(
            "pole",
            0xb94438,
            x + d * 1.88,
            y + 2.1,
            z + e * 1.88,
            0.24,
            2.95,
            0.24,
          );
        for (let j = -1; j <= 1; j++) {
          add(
            "beam",
            0xffba50,
            x + j * 0.74,
            y + 2,
            z + d * 1.84,
            0.56,
            1.12,
            0.08,
            0,
            0,
            true,
          );
          add(
            "beam",
            0xffdd81,
            x + d * 1.84,
            y + 2,
            z + j * 0.74,
            0.08,
            1.12,
            0.56,
            0,
            0,
            true,
          );
        }
      }
      for (let i = 0; i < 3; i++) {
        const w = 4.2 - i * 0.77,
          h = 3.4 + i * 1.43;
        add("roof", gold, x, y + h + 0.42, z, w, 1.26, w, Math.PI / 4);
        add("roof", 0x263053, x, y + h + 0.56, z, w, 1.27, w, Math.PI / 4);
        add(
          "roof",
          0x395075,
          x,
          y + h + 0.8,
          z,
          w * 0.8,
          1.1,
          w * 0.8,
          Math.PI / 4,
        );
        box(wood, h + 1.3, w * 0.57, 1);
        for (let j = 0; j < 4; j++) {
          const a = (j * Math.PI) / 2;
          for (let k = 0; k <= 5; k++) {
            const offset = w * (0.69 - 0.094 * k);
            const v = y + h + 0.02 + k * 0.27;
            const span = 2 * offset;
            add(
              "beam",
              k === 0 ? 0xffbf6d : k % 2 ? 0x354663 : 0x526887,
              x + Math.sin(a) * offset,
              v,
              z + Math.cos(a) * offset,
              span,
              0.09,
              0.11,
              a,
            );
          }
          for (let k = -3; k <= 3; k++) {
            const u = k * w * 0.16;
            add(
              "beam",
              0x653733,
              x + Math.sin(a) * w * 0.57 + Math.cos(a) * u,
              y + h - 0.22,
              z + Math.cos(a) * w * 0.57 - Math.sin(a) * u,
              0.14,
              0.42,
              0.12,
              a,
            );
          }
        }
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            add(
              "spire",
              gold,
              x + a * w * 0.67,
              y + h + 0.16,
              z + b * w * 0.67,
              0.16,
              0.44,
              0.16,
            );
      }
      add("spire", gold, x, y + 8.35, z, 0.31, 1.52, 0.31);
    } else if (kind === "pillar") {
      const column = (
        color: number,
        dy: number,
        r: number,
        h: number,
        lit = false,
      ) => add("beam", color, x, y + dy * s, z, r * s, h * s, r * s, 0, 0, lit);
      column(0x594865, 0, 1.8, 1.3);
      column(0xbb9177, 0.72, 1.65, 0.3);
      column(dark, 1.84, 1.04, 2);
      column(gold, 2.8, 1.46, 0.18);
      column(0xffcb67, 3.33, 1.05, 0.92, true);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          add(
            "beam",
            wood,
            x + a * s * 0.53,
            y + 2.28 * s,
            z + b * s * 0.53,
            0.13 * s,
            3.08 * s,
            0.13 * s,
          );
      add(
        "roof",
        0x30243e,
        x,
        y + 4.16 * s,
        z,
        1.65 * s,
        0.85 * s,
        1.65 * s,
        Math.PI / 4,
      );
      column(gold, 4.72, 0.26, 0.38);
    } else {
      for (let j = 0; j < 5; j++) {
        const r = (1 - j * 0.15) * s;
        add(
          "leaf",
          j % 2 ? 0x797382 : 0x505574,
          x + Math.sin(j) * s * 0.9,
          y + 0.32,
          z + Math.cos(j) * s * 0.61,
          r,
          r * 0.84,
          r * 1.14,
          j,
        );
        if (kind === "crystal")
          add(
            "spire",
            [0x53edef, 0xb55dfd, 0x86caff][j % 3]!,
            x + Math.cos(j) * s * 0.6,
            y + r * 1.4,
            z + Math.sin(j) * s * 0.6,
            r * 0.52,
            r * 1.9,
            r * 0.52,
            j,
            j * 0.21,
          );
      }
    }
  }
  for (let i = 0; i < 11500; i++) {
    const x = (rng() - 0.5) * 164,
      z = (rng() - 0.5) * 164,
      y = height(x, z);
    if ((raid && Math.hypot(x, z) < 17) || y < 0.52 || onRoad(x, z)) continue;
    const s = 0.16 + rng() * 0.32;
    for (let j = -1; j <= 1; j++)
      add(
        "needle",
        j ? 0x548947 : 0xa3c14a,
        x + j * 0.13,
        y + 0.12,
        z,
        0.089,
        s,
        0.09,
        j,
        -j * 0.43,
      );
    if (i % 3 === 0)
      add(
        "leaf",
        [0xffcb3a, 0xffeac4, 0xf58984, 0x9dddff][i % 4]!,
        x,
        y + s * 0.5 + 0.15,
        z,
        0.13,
        0.1,
        0.13,
      );
  }
  const paint = new T.MeshLambertMaterial({ flatShading: true });
  // World-aligned pigment clusters break up smooth facets at the terrain texel scale.
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 pigment;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npigment=(instanceMatrix*vec4(position,1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 pigment;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
 #include <color_fragment>
 vec3 cell=floor(pigment*7.5);
 float grain=fract(sin(dot(cell,vec3(17.3,42.9,11.7)))*2981.39);
 float fleck=fract(sin(dot(floor(cell*.43),vec3(8.1,19.1,7.7)))*1433.29);
 diffuseColor.rgb *= .88+.21*fleck+.09*grain;
 if(grain>.86 && fleck>.61)diffuseColor.rgb+=vec3(.09,.055,.025);
 `,
      );
  };
  const light = new T.MeshBasicMaterial();
  for (const batch of batches.values()) {
    const obj = new T.InstancedMesh(
      geos[batch.shape],
      batch.lit ? light : paint,
      batch.matrices.length,
    );
    batch.matrices.forEach((m, i) => {
      obj.setMatrixAt(i, m);
      obj.setColorAt(i, batch.colors[i]!);
    });
    obj.castShadow = batch.shape !== "needle" || batch.matrices.length < 100;
    obj.receiveShadow = true;
    obj.computeBoundingSphere();
    scene.add(obj);
  }
  return { floor, ocean };
}
