import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  elevation,
  shoulderCamera,
  widthAt,
  type DescentView,
  type Walker,
} from "@obsidian/game-core";
import { audio } from "../../audio/sound";
import { citadel, halo } from "./citadel";

import { noise } from "./surfaces";
import { optics } from "./optics";
import { figure, palette } from "./actors";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

function circle(color: number, r: number, w: number, opacity = 1) {
  const m = new T.Mesh(
    new T.RingGeometry(r - w, r, 56),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
function wisp() {
  const root = new T.Group();
  const mask = new T.Mesh(
    new T.SphereGeometry(0.212, 24, 16),
    new T.MeshStandardMaterial({
      color: 0x231036,
      emissive: 0x250638,
      roughness: 0.27,
    }),
  );
  mask.scale.set(0.91, 1.14, 0.94);
  root.add(mask, halo(0xc824ff, 1.87, 1.7));
  for (const s of [-1, 1]) {
    const eye = new T.Mesh(
      new T.SphereGeometry(0.042, 12, 8),
      new T.MeshBasicMaterial({ color: new T.Color(4, 1.2, 4.1) }),
    );
    eye.position.set(s * 0.08, 0.033, -0.183);
    eye.scale.set(1.47, 0.69, 0.62);
    eye.rotation.z = s * 0.42;
    root.add(eye);
  }
  const trails = new T.Group();
  root.add(trails);
  const path = new T.CubicBezierCurve3(
    new T.Vector3(0.046, -0.41, 0.04),
    new T.Vector3(0.091, -0.27, 0.33),
    new T.Vector3(0.547, 0.17, 0.019),
    new T.Vector3(0.103, 0.438, -0.124),
  );
  const ribbon = new T.TubeGeometry(path, 20, 0.04, 6);
  const points = ribbon.getAttribute("position");
  const center = new T.Vector3(),
    point = new T.Vector3();
  for (let j = 0; j < points.count; j++) {
    const u = ribbon.getAttribute("uv").getX(j);
    path.getPointAt(u, center);
    point
      .fromBufferAttribute(points, j)
      .lerp(center, 1 - Math.sin(u * Math.PI));
    points.setXYZ(j, point.x, point.y, point.z);
  }
  for (let i = 0; i < 5; i++) {
    const strand = new T.Mesh(
      ribbon,
      new T.MeshBasicMaterial({ color: i % 2 ? 0xd75fff : 0x8b29f4 }),
    );
    strand.rotation.y = (i * Math.PI * 2) / 5;
    trails.add(strand);
  }
  return {
    root,
    animate(p: Walker, t: number) {
      root.visible = p.hp > 0;
      root.position.set(p.x, p.y + 1.32 + Math.sin(2 * t + p.x) * 0.14, p.z);
      root.rotation.set(0.09 * Math.sin(t), -p.yaw, 0.13 * Math.sin(2 * t));
      trails.rotation.y = t * 2.5;
      mask.material.emissiveIntensity = 1 + p.hit * 22;
    },
  };
}
function teardown(root: T.Object3D) {
  root.removeFromParent();
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose();
    if (o instanceof T.Mesh) {
      o.customDepthMaterial?.dispose();
      o.geometry.dispose();
      o.material.dispose();
    }
  });
}
function comet(color: number) {
  const root = new T.Group(),
    tint = new T.Color(color);
  const heart = new T.Mesh(
    new T.IcosahedronGeometry(0.128, 2),
    new T.MeshBasicMaterial({
      color: tint.clone().multiplyScalar(3).addScalar(1.44),
    }),
  );
  // The tail runs along positive Z, opposite the authoritative velocity.
  const flare = new T.Mesh(
    new T.SphereGeometry(1, 22, 28),
    new T.ShaderMaterial({
      uniforms: { tint: { value: tint } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader: `varying vec3 point;
    void main(){
      float t=.5+.5*position.y;
      vec2 axis=position.xz*(.33-.14*t);
      point=vec3(axis,t);
      vec3 p=vec3(axis*(1.-.61*t),2.28*t*t-.163);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
      fragmentShader:
        noise +
        `
       varying vec3 point;uniform vec3 tint;
       void main(){
         float n=rock(point*10.)+.539*rock(point*22.);
         float w=atan(point.y,point.x)*4.+point.z*13.+3.*n;
         float spark=pow(abs(cos(w)),4.);
         vec3 heat=tint*(1.2+spark)+vec3(.498,.153,.031)*(1.-point.z);
         gl_FragColor=vec4(heat,(1.-point.z)*smoothstep(.28,1.,spark+n-point.z*.27));
       }`,
    }),
  );
  root.add(halo(color, 2.11, 1.26), halo(color, 0.81, 2.12), heart, flare);
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.012),
    new T.MeshBasicMaterial({ color: tint.multiplyScalar(3.67) }),
    41,
  );
  for (let i = 0; i < sparks.count; i++) {
    const d = Math.sin(i * 81.35) * 0.179;
    sparks.setMatrixAt(
      i,
      new T.Matrix4()
        .makeScale(1, 1, 1.44 + i * 0.107)
        .setPosition(d * Math.sin(i), d * Math.cos(i), 0.05 * i),
    );
  }
  root.add(sparks);
  return root;
}
export function dungeonView(
  element: HTMLDivElement,
  fail: () => void,
  ready: () => void,
) {
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-label", "3D dungeon");
  element.prepend(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(58, 1, 0.055, 126);
  const key = new T.DirectionalLight(0xffd3c6, 2.28);
  key.position.set(-5, 9, 5);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -11,
    right: 11,
    bottom: -12,
    top: 12,
    near: 0.1,
    far: 49,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00045;
  key.shadow.normalBias = 0.019;
  scene.add(key.target);
  const rim = new T.DirectionalLight(0xb3abff, 1.34);
  rim.position.set(-3.7, 5, -8);
  const firelight = new T.PointLight(0xff6825, 0, 7.2);
  scene.add(firelight);
  const flash = new T.PointLight(0xff8125, 0, 5.2);
  scene.add(new T.HemisphereLight(0xe5daff, 0x976ca0, 1.07), key, rim, flash);
  const world = citadel(scene, fail),
    post = optics(renderer, scene, camera);

  function resize() {
    const w = element.clientWidth,
      h = element.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2133 / w, 1200 / h));
    renderer.setSize(w, h, false);
    post.resize();
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 73 : 58;
    camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(element);
  resize();
  const lens = new T.Vector3(),
    aim = new T.Vector3();
  const actors = new Map<
    number,
    { model: ReturnType<typeof figure> | ReturnType<typeof wisp>; type: string }
  >();
  const projectiles = new Map<number, T.Group>();
  let live = true,
    models: T.Group[] | null = null,
    last = 0,
    state: DescentView | undefined,
    yaw = 0,
    pitch = 0,
    previous: DescentView | undefined;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  void Promise.all(
    ["arcanist", "sentinel", "vigil", "overlord"].map(
      async (name) =>
        (await loader.loadAsync("/assets/descent/" + name + ".glb")).scene,
    ),
  )
    .then((loaded) => {
      if (live) {
        models = loaded;
        const marble = new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.79,
        });
        marble.onBeforeCompile = (shader) => {
          shader.fragmentShader =
            noise +
            shader.fragmentShader.replace(
              "#include <color_fragment>",
              `
            #include <color_fragment>
            vec3 p=(vec4(-vViewPosition,1.)*viewMatrix).xyz+cameraPosition;
            diffuseColor.rgb*=.44+.636*rock(p*3.)+.664*rock(p*27.);
          `,
            );
        };
        for (const side of [-1, 1]) {
          for (const z of [-26.67, -51.85]) {
            const monk = loaded[2]!.clone();
            monk.position.set(side * 5.7, 5.59, z);
            monk.scale.setScalar(2.8);
            monk.rotation.y = -side * 0.184;
            monk.traverse((o) => {
              if (o instanceof T.Mesh) {
                o.material = marble;
                o.castShadow = o.receiveShadow = true;
              }
            });
            scene.add(monk);
          }
        }
      } else loaded.forEach(teardown);
    })
    .catch(() => {
      if (live) fail();
    });
  const markers = Array.from({ length: 8 }, () => {
    const band = circle(0xff275e, 1, 0.052),
      pool = circle(0xff275e, 1, 1, 0.27),
      column = new T.Mesh(
        new T.CylinderGeometry(0.066, 0.963, 13, 36, 1, true),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          uniforms: { tint: { value: new T.Color() }, phase: { value: 0 } },
          vertexShader: `varying vec2 coords;void main(){coords=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader:
            noise +
            `varying vec2 coords;uniform vec3 tint; uniform float phase;
          void main(){
            float arc=rock(vec3(coords.x*28.,coords.y*3.-phase*7.,.29));
            float v=pow(1.-coords.y,6.)*(.17+1.46*smoothstep(.59,.824,arc));
            gl_FragColor=vec4(tint,v*(1.-smoothstep(.03,.38,phase)));
          }`,
        }),
      );
    const root = new T.Group();
    column.position.y = 6.5;
    root.add(band, pool, column);
    scene.add(root);
    return { root, band, pool, column };
  });
  function render(ms: number) {
    if (!live || !state || !models || !world.ready()) return;
    const time = ms / 1000,
      dt = Math.min(0.1, time - last);
    last = time;
    const { world: w, slot } = state,
      p = w.party[slot]!;
    world.update(time, w.gate);
    [...w.party, ...w.foes].forEach((b, i) => {
      const type = "wizard" in b ? b.wizard : b.kind;
      let obj = actors.get(i);
      if (!obj || obj.type !== type) {
        if (obj) teardown(obj.model.root);
        const model =
          type === "wisp"
            ? wisp()
            : figure(
                "wizard" in b
                  ? models![0]!.getObjectByName(type)!
                  : models![type === "guard" ? 1 : 3]!,
                type,
              );
        obj = { model, type };
        actors.set(i, obj);
        scene.add(model.root);
      }
      obj.model.animate(b, time, dt, "ward" in b && b.ward > 0);
    });
    const focus = actors.get(slot)!.model.root;
    focus.rotation.y = -yaw;
    const co = Math.cos(yaw),
      si = Math.sin(yaw);
    const distance = camera.aspect < 1 ? 4.4 : shoulderCamera.distance,
      offset = Math.min(shoulderCamera.offset, camera.aspect * 0.815);
    lens.copy(focus.position);
    lens.y += shoulderCamera.height;
    aim.set(
      offset * co - distance * si,
      -distance * Math.sin(pitch),
      offset * si + distance * co,
    );
    for (let j = 1; j <= 20; j++) {
      const z = lens.z + (aim.z * j) / 20,
        x = lens.x + (aim.x * j) / 20;
      if (
        z < -53 ||
        (!w.gate && z < -29.6) ||
        (z < -27 && z > -33 && Math.abs(x) > widthAt(z) - 0.12) ||
        (z <= -33 && Math.abs(x) > 8.95)
      ) {
        aim.multiplyScalar((j - 1) / 20);
        break;
      }
    }
    camera.position.copy(lens).add(aim);
    camera.position.y = Math.max(
      camera.position.y,
      elevation(camera.position.z) + 0.29,
    );
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    camera.updateMatrixWorld();
    // Allies trailing the party should never fill the shoulder camera.
    for (let i = 0; i < w.party.length; i++) {
      if (i === slot) continue;
      const ally = actors.get(i)!.model.root;
      const z = new T.Vector3()
        .copy(ally.position)
        .applyMatrix4(camera.matrixWorldInverse).z;
      if (z > -2.43) ally.visible = false;
    }
    focus.visible = p.hp > 0 && aim.length() > 1.25;
    key.target.position.set(0, focus.position.y, focus.position.z - 4);
    key.position.copy(key.target.position).add(new T.Vector3(-10, 14, -5));
    flash.position.copy(lens);
    flash.position.y += 0.42;
    flash.intensity = 0.19 + p.cast * 5;
    flash.color.set(palette[p.wizard]);
    for (const [id, o] of projectiles)
      if (!w.bolts.some((b) => b.id === id)) {
        teardown(o);
        projectiles.delete(id);
      }
    firelight.intensity = 0;
    for (const b of w.bolts) {
      let o = projectiles.get(b.id);
      if (!o) {
        o = comet(b.owner < 0 ? 0xa51cff : palette[w.party[b.owner]!.wizard]);
        scene.add(o);
        projectiles.set(b.id, o);
      }
      o.position.set(b.x, b.y, b.z);
      if (b.owner === slot) {
        firelight.position.copy(o.position);
        firelight.color.set(palette[p.wizard]);
        firelight.intensity = 10.4;
      }
      o.lookAt(b.x - b.vx, b.y - b.vy, b.z - b.vz);
      o.rotateZ(time * 8);
    }
    markers.forEach(({ root, band, pool, column }, i) => {
      const m = w.marks[i];
      root.visible = !!m;
      if (!m) return;
      root.position.set(m.x, elevation(m.z) + 0.071, m.z);
      root.scale.set(m.radius, 1, m.radius);
      const c = m.owner < 0 ? 0xff1852 : 0xffac34;
      band.material.color.set(c);
      pool.material.color.set(c);
      column.material.uniforms.tint!.value.set(c);
      column.material.uniforms.phase!.value = -m.delay;
      pool.scale.setScalar(1 - Math.max(0, m.delay * 0.76));
      column.visible = m.delay <= 0;
    });
    w.foes.forEach((b, i) => {
      const el = element.querySelector<HTMLElement>('[data-foe="' + i + '"]');
      if (!el) return;
      lens
        .set(
          b.x,
          b.y +
            (b.kind === "overlord" ? 5.23 : b.kind === "guard" ? 2.87 : 1.95),
          b.z,
        )
        .project(camera);
      el.hidden =
        !b.hp || lens.z > 1 || lens.z < 0 || (b.kind === "overlord" && !w.gate);
      el.style.left = (0.5 + lens.x * 0.5) * 100 + "%";
      el.style.top = (0.5 - lens.y * 0.5) * 100 + "%";
    });
    post.render();

    if (!canvas.dataset.ready) {
      canvas.dataset.ready = "true";
      ready();
    }
  }
  renderer.setAnimationLoop(render);
  return {
    set(v: DescentView) {
      previous = state;
      state = v;
      const p = v.world.party[v.slot]!,
        old = previous?.world.party[v.slot];
      if (!old || v.code !== previous?.code) return;
      if (v.world.result && v.world.result !== previous.world.result)
        audio.cue("isle:" + v.world.result);
      if (p.cast > old.cast)
        audio.cue(
          "isle:" +
            (p.ward > old.ward
              ? "ward"
              : p.wizard === "ice"
                ? "frost"
                : "flare"),
        );
      if (p.hp < old.hp) audio.cue("isle:hit");
      if (p.vy > old.vy && p.vy > 3) audio.cue("isle:jump");
      if (v.world.gate && !previous.world.gate) audio.cue("isle:relic");
      if (
        v.world.foes.some((b, i) => b.hit > (previous?.world.foes[i]?.hit ?? 0))
      )
        audio.cue("isle:crash", "sfx", 4);
      if (
        p.moving &&
        Math.floor(v.world.time * 3) !== Math.floor(previous.world.time * 3)
      )
        audio.cue("isle:step");
    },
    camera(a: number, b: number) {
      yaw = a;
      pitch = b;
    },
    dispose() {
      live = false;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      post.dispose();
      world.dispose();
      key.shadow.dispose();
      teardown(scene);
      models?.forEach(teardown);
      renderer.dispose();
      canvas.remove();
    },
  };
}
