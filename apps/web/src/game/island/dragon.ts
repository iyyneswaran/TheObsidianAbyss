import * as T from "three";
import type { WorldBoss } from "@obsidian/game-core";

// All bones use local coordinates. The dragon faces the gameplay camera.
export function eclipseDragon(scene: T.Scene, terrain: T.BufferGeometry) {
  const root = new T.Group(),
    body = new T.Group(),
    head = new T.Group();
  root.position.set(0, 2.7, 0);
  root.rotation.y = Math.atan2(0.6, 0.8);
  scene.add(root);
  root.add(body);
  body.add(head);
  const armor = 0x322250,
    scale = 0x634486,
    edge = 0xb583ed,
    black = 0x171028,
    gold = 0xffb656,
    ivory = 0xffe8be,
    fire = 0xff49dd;
  const plates = new T.IcosahedronGeometry(1, 0),
    point = new T.ConeGeometry(1, 1, 6),
    spike = new T.OctahedronGeometry();
  const paints = new Map<number, T.Material>();
  function material(c: number) {
    if (!paints.has(c))
      paints.set(
        c,
        c === fire || c === ivory
          ? new T.MeshBasicMaterial({ color: c })
          : new T.MeshStandardMaterial({
              color: c,
              flatShading: true,
              roughness: 0.59,
              metalness: 0.14,
            }),
      );
    return paints.get(c)!;
  }
  function piece(
    parent: T.Object3D,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geo: T.BufferGeometry = plates,
  ) {
    const mesh = new T.Mesh(geo, material(c));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  type V = [number, number, number];
  function horn(parent: T.Object3D, c: number, a: V, b: V, width: number) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b),
      mid = start.clone().lerp(end, 0.5);
    const m = piece(
      parent,
      c,
      mid.x,
      mid.y,
      mid.z,
      width,
      start.distanceTo(end),
      width,
      point,
    );
    m.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      end.sub(start).normalize(),
    );
    return m;
  }
  piece(body, armor, 0, 2.8, 0, 2.72, 2.84, 2.15);
  for (let i = 0; i < 5; i++) {
    const w = 1.54 - 0.12 * i;
    piece(
      body,
      i % 2 ? scale : armor,
      0,
      3.98 - i * 0.55,
      1.54,
      w,
      0.78,
      0.85,
      spike,
    );
    piece(body, gold, 0, 3.91 - i * 0.55, 1.7, w, 0.74, 0.74, spike);
  }
  const heart = piece(body, fire, 0, 3.55, 2.43, 0.52, 0.91, 0.4, spike);
  piece(body, scale, 0, 4.95, -0.19, 1.4, 2, 1.35);
  head.position.set(0, 5.94, 0.82);
  piece(head, armor, 0, 0, 0, 1.76, 1.67, 1.5);
  piece(head, black, 0, -0.56, 1.33, 1.3, 0.77, 1.23);
  piece(head, fire, 0, -0.77, 1.76, 1, 0.26, 0.88);
  piece(head, scale, 0, -0.27, 1.7, 1.12, 0.57, 1.04);
  const jaw = piece(head, armor, 0, -1.02, 1.49, 1.14, 0.39, 1.16);
  piece(head, gold, 0, 0.97, 0.97, 0.57, 1.24, 0.49, spike);
  piece(head, fire, 0, 1, 1.16, 0.38, 0.82, 0.48, spike);
  const wings: T.Group[] = [];
  for (const s of [-1, 1]) {
    horn(head, gold, [s * 0.95, 0.75, -0.3], [s * 2.3, 2.9, -1.36], 0.65);
    horn(head, ivory, [s * 1.71, 1.94, -0.91], [s * 2.16, 3.52, -1.49], 0.33);
    for (let j = 0; j < 3; j++)
      horn(
        head,
        j === 0 ? edge : scale,
        [s * 0.96, 0.48 - j * 0.43, 0.16],
        [s * (2.75 - 0.21 * j), 1.48 - j * 0.83, -0.85],
        0.52,
      );
    piece(head, fire, s * 0.73, 0.17, 1.21, 0.6, 0.25, 0.32, spike).rotation.z =
      s * 0.43;
    piece(
      head,
      ivory,
      s * 0.73,
      0.18,
      1.4,
      0.27,
      0.12,
      0.22,
      spike,
    ).rotation.z = s * 0.43;
    piece(
      head,
      scale,
      s * 0.78,
      0.55,
      1.04,
      0.97,
      0.38,
      0.56,
      spike,
    ).rotation.z = s * 0.43;
    piece(head, black, s * 0.43, -0.12, 2.43, 0.18, 0.13, 0.18);
    for (let j = 0; j < 3; j++)
      horn(
        head,
        ivory,
        [s * (0.77 - j * 0.23), -0.55, 2.05 + j * 0.15],
        [s * (0.77 - j * 0.23), -1.14 + j * 0.12, 2.16 + j * 0.15],
        0.12,
      );
    piece(body, armor, s * 1.98, 2.54, -0.17, 1.37, 1.86, 1.41);
    piece(body, scale, s * 2.26, 3.56, 0.62, 1.39, 1.21, 1.29);
    for (let j = 0; j < 3; j++)
      horn(
        body,
        j === 1 ? gold : edge,
        [s * 2.16, 3.36, 0.57 - j * 0.41],
        [s * (3.95 - j * 0.31), 4.11 + j * 0.44, -j * 0.49],
        0.45,
      );
    piece(body, armor, s * 2.69, 2.05, 1.23, 0.92, 1.77, 0.98).rotation.x =
      -0.42;
    piece(body, gold, s * 2.74, 1.12, 1.84, 1.05, 0.55, 0.99);
    piece(body, black, s * 2.79, 0.69, 2.07, 1.16, 0.69, 1.09);
    for (let j = -1; j <= 1; j++)
      horn(
        body,
        ivory,
        [s * (2.72 + j * 0.48), 0.69, 2.38],
        [s * (2.74 + j * 0.61), 0.13, 3.46 - 0.35 * Math.abs(j)],
        0.29,
      );

    const wing = new T.Group();
    wing.position.set(s * 1.2, 4.25, -0.73);
    body.add(wing);
    wings.push(wing);
    const elbow: V = [s * 3.5, 3.96, -1.62];
    const tips: V[] = [
      [s * 8.3, 2.5, -2.5],
      [s * 7.6, -1, -2.28],
      [s * 5.83, -2.34, -1.2],
      [s * 3.8, -2.83, -0.68],
      [s * 1.12, -2, -0.12],
    ];
    horn(wing, scale, [0, -1, 0], elbow, 0.71);
    horn(wing, gold, elbow, [s * 3.7, 5.25, -1.85], 0.35);
    for (let i = 0; i < tips.length; i++) {
      const tip = tips[i]!;
      horn(wing, i === 0 ? edge : scale, elbow, tip, i === 0 ? 0.49 : 0.27);
      if (!i) continue;
      const prev = tips[i - 1]!;
      const fold: V = [
        (tip[0] + prev[0]) * 0.4,
        (tip[1] + prev[1]) * 0.5 + 0.85,
        (tip[2] + prev[2]) * 0.5 - 0.42,
      ];
      for (const [a, b] of [
        [prev, fold],
        [fold, tip],
      ] as const) {
        const geo = new T.BufferGeometry();
        geo.setAttribute(
          "position",
          new T.Float32BufferAttribute([...elbow, ...a, ...b], 3),
        );
        const membrane = new T.Mesh(
          geo,
          new T.MeshBasicMaterial({
            color: a === fold ? 0x792591 : 0x561574,
            side: T.DoubleSide,
          }),
        );
        wing.add(membrane);
      }
      horn(wing, fire, elbow, fold, 0.056);
    }
  }
  const tail = Array.from({ length: 18 }, (_, i) => {
    const s = 1.13 - i * 0.055;
    return piece(body, i % 3 ? armor : scale, 0, 0, 0, s, s, s * 1.22);
  });
  const glow = new T.PointLight(0xef59ff, 60, 15);
  glow.position.set(0, 5, 5);
  root.add(glow);
  const floor = new T.Mesh(
    terrain,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float t;
 void main(){
 float r=length(p),a=atan(p.y,p.x);
 if(r>17.)discard;
 float line=min(abs(r-8.),min(abs(r-6.3),min(abs(r-11.9),abs(r-16.7))));
 float spokes=abs(sin(8.*a+t*.15))*r;
 float runes=step(abs(r-5.35),.44)*step(abs(sin(a*32.+r*3.+t)),.4);
 float energy=exp(-line*9.)+exp(-spokes*8.)*.5+runes;
 gl_FragColor=vec4(vec3(.09,.04,.2)+energy*vec3(.63,.32,.97),min(.94,.53+energy*.8));
 }`,
    }),
  );
  floor.position.y = 0.06;
  scene.add(floor);
  const circle = new T.RingGeometry(0.94, 1, 64),
    disc = new T.CircleGeometry(1, 64),
    annulus = new T.RingGeometry(8 / 18, 1, 96);
  const rim = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const wash = rim.clone();
  const marks = Array.from({ length: 20 }, () => {
    const m = new T.Group();
    scene.add(m);
    m.rotation.x = -Math.PI / 2;
    const fill = new T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>(disc, wash),
      border = new T.Mesh(circle, rim);
    fill.renderOrder = 9;
    border.renderOrder = 10;
    m.add(border, fill);
    const meteor = new T.Group();
    scene.add(meteor);
    piece(meteor, 0xff602a, 0, 0, 0, 0.55, 0.86, 0.55, spike);
    piece(meteor, ivory, 0, 0.8, 0, 0.36, 1.25, 0.36, spike);
    return { m, fill, meteor };
  });
  return {
    draw(b: WorldBoss | undefined, time: number, clock: number) {
      const swing = Math.sin(time * 2);
      body.position.y = 0.16 * swing;
      body.rotation.y = Math.sin(time * 0.94) * 0.14;
      const charging = !!b?.targets.length;
      head.rotation.x = charging ? -0.26 : 0.12 + swing * 0.08;
      jaw.position.y = charging ? -1.4 : -1.02;
      wings.forEach((w, i) => {
        w.rotation.y = (i ? 1 : -1) * (0.11 + 0.15 * swing);
        w.rotation.z = (i ? 1 : -1) * (0.09 * swing + (charging ? 0.23 : 0));
      });
      tail.forEach((m, i) =>
        m.position.set(
          Math.sin(i * 0.39 + time * 0.83) * i * 0.22,
          1.34 + Math.cos(i * 0.4) * 0.43,
          -i * 0.49,
        ),
      );
      glow.intensity = (charging ? 145 : 55) + swing * 14;
      heart.scale.y = 0.89 + swing * 0.17;
      floor.material.uniforms.t!.value = time;
      body.visible = b?.hp !== 0;
      rim.color.set(b?.attack === "nova" ? 0xffc43a : 0xff3055);
      wash.color.copy(rim.color);
      wash.opacity = 0.17 + 0.12 * Math.sin(time * 14);
      rim.opacity = 0.9;
      marks.forEach(({ m, fill, meteor }, i) => {
        const point = b?.targets[i];
        m.visible = !!point;
        meteor.visible = false;
        if (!point || !b) return;
        m.position.set(point.x, 3, point.z);
        if (b.attack === "meteors" && b.castAt - clock < 1000) {
          meteor.visible = true;
          meteor.position.set(
            point.x,
            3.1 + ((b.castAt - clock) / 1000) ** 1.35 * 13,
            point.z,
          );
          meteor.rotation.y = time * 4;
        }
        m.scale.setScalar(b.radius);
        fill.geometry = b.attack === "eclipse" ? annulus : disc;
        m.children[0]!.scale.setScalar(
          Math.max(0.04, Math.min(1, (b.castAt - clock) / 1500)),
        );
      });
    },
    dispose() {
      annulus.dispose();
      disc.dispose();
    },
  };
}
