import { eclipseDragon } from "./dragon";
import * as T from "three";
import {
  wizards,
  wizardDirections,
  wizardWalkFrames,
  type WizardDirection,
} from "@obsidian/game-assets";
import {
  height,
  islandInput,
  type Drop,
  type SkyFrame,
  type Wanderer,
  type Companion,
  type Point,
} from "@obsidian/game-core";
import { familiarImage, firstPose, poses } from "../characters/familiarAtlas";
import { buildIsland } from "./scenery";
import { preferences } from "../../settings/preferences";

function dispose(root: T.Object3D) {
  const textures = new Set<T.Texture>(),
    paints = new Set<T.Material>(),
    geometries = new Set<T.BufferGeometry>();
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) geometries.add(o.geometry);
      if (o instanceof T.InstancedMesh) o.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        paints.add(m);
        if (m.map) textures.add(m.map);
      }
    }
  });
  textures.forEach((t) => t.dispose());
  paints.forEach((m) => m.dispose());
  geometries.forEach((g) => g.dispose());
}
function label(text: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 52;
  const ctx = c.getContext("2d")!;
  ctx.font = "bold 25px Georgia";
  ctx.textAlign = "center";
  ctx.strokeStyle = "#130e20";
  ctx.lineWidth = 6;
  ctx.strokeText(text, 128, 32, 246);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32, 246);
  const m = new T.SpriteMaterial({
    map: new T.CanvasTexture(c),
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new T.Sprite(m);
  sprite.renderOrder = 21;
  sprite.scale.set(5.3, 1.08, 1);
  return sprite;
}
function sprite(map: T.Texture) {
  const mat = new T.SpriteMaterial({
    map,
    depthTest: false,
    depthWrite: false,
  });
  const actor = new T.Sprite(mat);
  actor.center.set(0.5, 0.04);
  actor.renderOrder = 20;
  return actor;
}
function ring(radius: number, c: number) {
  const m = new T.Mesh(
    new T.RingGeometry(radius * 0.89, radius, 40),
    new T.MeshBasicMaterial({
      color: c,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 16;
  return m;
}
function wizard(
  p: Wanderer,
  atlas: T.Texture,
  pets: T.Texture,
  ally: boolean,
  local: boolean,
) {
  const group = new T.Group();
  const t = atlas.clone();
  t.needsUpdate = true;
  t.repeat.set(1 / 12, 1 / 4);
  const actor = sprite(t);
  actor.scale.set(2.65, 3.31, 1);
  const c = local ? 0xffdf65 : ally ? 0x60f5d9 : 0xff7063;
  const caption = label(
    local ? "You" : p.name.slice(0, 14),
    new T.Color(c).getStyle(),
  );
  caption.position.y = 3.92;
  const base = ring(0.88, c);
  const shade = new T.Mesh(
    new T.CircleGeometry(0.84, 22),
    new T.MeshBasicMaterial({
      color: 0x170e29,
      transparent: true,
      opacity: 0.44,
      depthTest: false,
      depthWrite: false,
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.renderOrder = 15;
  const life = new T.Sprite(
    new T.SpriteMaterial({ color: c, depthTest: false, depthWrite: false }),
  );
  life.renderOrder = 22;
  life.position.y = 3.27;
  const pet: Companion | null = p.companion ? JSON.parse(p.companion) : null;
  const friend = pet ? sprite(pets.clone()) : null;
  if (friend) {
    friend.material.map!.needsUpdate = true;
    group.add(friend);
  }
  if (p.crowned) {
    const crown = new T.Group();
    crown.position.y = 4.93;
    const metal = new T.MeshBasicMaterial({ color: 0xffda55 });
    const cut = new T.OctahedronGeometry(0.21);
    for (let i = -2; i <= 2; i++) {
      const shard = new T.Mesh(cut, metal);
      shard.position.set(0.21 * i, 0.06 * Math.abs(i), -0.157 * i);
      shard.scale.y = i % 2 ? 0.74 : 1.43;
      crown.add(shard);
    }
    group.add(crown);
  }
  group.add(shade, base, actor, caption, life);
  group.position.set(p.x, p.y, p.z);
  let facing: WizardDirection = "down";
  return {
    group,
    render(w: Wanderer, time: number, k: number) {
      group.visible = w.hp > 0;
      if (!group.visible) return;
      group.position.lerp(new T.Vector3(w.x, w.y, w.z), k);
      shade.position.y = base.position.y = height(w.x, w.z) - w.y + 0.09;
      const moving = Math.hypot(w.vx, w.vz) > 0.8;
      const casting = (w.cool > 400 && w.cool < 580) || w.special > 3960;
      if (moving || casting) {
        const dx = casting ? w.aimX : w.vx,
          dz = casting ? w.aimZ : w.vz;
        const h = 0.8 * dx - 0.6 * dz,
          v = 0.6 * dx + 0.8 * dz;
        facing =
          Math.abs(h) > Math.abs(v)
            ? h > 0
              ? "right"
              : "left"
            : v > 0
              ? "down"
              : "up";
      }
      const col = w.flash
        ? 10
        : casting
          ? 7
          : moving
            ? wizardWalkFrames(w.wizard, facing)[Math.floor(time * 8) % 4]!
            : Math.floor(time * 2) % 2;
      // The adjacent extended-staff pose spills into the cast cell's outer gutter.
      const inset = col === 7 && facing === "left" ? 14 / 1536 : 0;
      actor.scale.x = 2.65 * (1 - 24 * inset);
      t.repeat.x = 1 / 12 - 2 * inset;
      t.offset.set(
        col / 12 + inset,
        (3 - wizardDirections.indexOf(facing)) / 4,
      );
      actor.material.color.set(w.flash ? 0xff7878 : 0xffffff);
      life.scale.set(w.hp * 0.023, 0.112, 1);
      if (friend && pet) {
        const [x, y, a, b] =
          poses[firstPose(pet.kind, pet.evolved) + (Math.floor(time * 4) % 2)]!;
        const map = friend.material.map!;
        map.repeat.set(a / 1254, b / 1254);
        map.offset.set(x / 1254, 1 - (y + b) / 1254);
        const width = pet.evolved ? 1.65 : 1.25;
        friend.scale.set(width, (width * b) / a, 1);
        friend.position.set(-1.1, 0.18, 0.85);
      }
    },
  };
}
export function renderIsland(
  root: HTMLDivElement,
  read: () => SkyFrame | null,
  identity: () => string,
  ready: () => void,
  fail: () => void,
  raid = false,
) {
  const gl = new T.WebGLRenderer({
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
  });
  const canvas = gl.domElement;
  root.append(canvas);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-22, 22, 14, -14, 0.1, 250);
  scene.background = new T.Color(0x96c5ce);
  const reduced = preferences().reducedMotion;
  const light = new T.DirectionalLight(0xffe6bd, 2.35);
  light.castShadow = true;
  Object.assign(light.shadow.camera, {
    left: -98,
    right: 98,
    top: 98,
    bottom: -98,
    near: 1,
    far: 345,
  });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.1;
  light.shadow.bias = -0.0003;
  light.position.set(-97, 153, 43);
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
  scene.add(light, new T.HemisphereLight(0xd0e5ff, 0x9183bb, 1.68));
  const { ocean, floor } = buildIsland(scene, raid);
  const dragon = raid ? eclipseDragon(scene, floor.geometry) : null;
  if (raid) {
    light.color.set(0xaa92ff);
    light.intensity = 1.6;
  }
  const storm = new T.Mesh(
    new T.CylinderGeometry(1, 1, 21, 132, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float t;void main(){float i=pow(abs(sin(v.x*490.+sin(v.y*9.+t)*.5)),19.);gl_FragColor=vec4(.45+i*.55,.19+i*.6,.96,.15+i*.4+pow(1.-v.y,4.)*.64);}`,
    }),
  );
  storm.scale.set(82, 1, 82);
  storm.position.y = 8;
  storm.visible = !raid;
  scene.add(storm);
  let alive = true,
    loaded = false,
    dist = raid ? 34 : 24;
  const resize = () => {
    const w = Math.max(1, root.clientWidth),
      h = Math.max(1, root.clientHeight);
    gl.setSize(
      Math.min(1600, w),
      Math.round((Math.min(1600, w) * h) / w),
      false,
    );
    const hh = dist / 2,
      hw = (hh * w) / h;
    Object.assign(camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();
  const loader = new T.TextureLoader(),
    sheets = new Map<string, T.Texture>();
  const textures = [
    ...Object.values(wizards).map((w) => [w.id, "/" + w.spritePath] as const),
    ["pet", familiarImage] as const,
    ["sigils", "/assets/raid/abilities.webp"] as const,
  ];
  void Promise.all([
    dragon?.ready,
    ...textures.map(async ([id, path]) => {
      const tex = await loader.loadAsync(path);
      if (!alive) {
        tex.dispose();
        return;
      }
      tex.colorSpace = T.SRGBColorSpace;
      tex.minFilter = tex.magFilter = T.NearestFilter;
      tex.generateMipmaps = false;
      sheets.set(id, tex);
    }),
  ])
    .then(() => {
      loaded = true;
    })
    .catch(() => {
      if (alive) fail();
    });
  const people = new Map<string, ReturnType<typeof wizard>>();
  const gifts = new Map<number, T.Group>();
  const bolts = new Map<number, T.Group>();
  const colors = {
    flare: 0xff7737,
    frost: 0x66eaff,
    boots: 0x8dff78,
    robe: 0xb583ff,
    potion: 0xff4983,
    star: 0xffdb41,
    moon: 0xffdb41,
    bolt: 0xffd85b,
  };

  const orb = new T.OctahedronGeometry(0.25);
  const radiance = new Map<number, T.MeshBasicMaterial>();
  function comet(color: number) {
    const group = new T.Group();
    if (!radiance.has(color))
      radiance.set(
        color,
        new T.MeshBasicMaterial({
          color,
          blending: T.AdditiveBlending,
          transparent: true,
          opacity: 0.54,
          depthWrite: false,
        }),
      );
    const shell = new T.Mesh(orb, radiance.get(color)!);
    shell.scale.set(1.7, 1.7, 3.6);
    const core = new T.Mesh(orb, paint(0xfffbea));
    core.scale.set(0.79, 0.79, 2.4);
    group.add(shell, core);
    for (let i = 0; i < 10; i++) {
      const spark = new T.Mesh(orb, paint(i % 3 ? color : 0xffffff));
      const r = 0.15 + 0.02 * i;
      spark.position.set(
        Math.sin(i * 2.4) * r,
        Math.cos(i * 2.4) * r,
        -0.09 - i * 0.18,
      );
      spark.scale.set(0.48 - i * 0.04, 0.48 - i * 0.04, 1.54 - i * 0.15);
      group.add(spark);
    }
    return group;
  }

  const lootBase = new T.CylinderGeometry(0.56, 0.69, 0.28, 8);
  const sigils = new Map<Drop, T.SpriteMaterial>();
  const cells = {
    flare: [1, 4],
    frost: [6, 100],
    boots: [18, 281],
    potion: [21, 373],
    robe: [23, 373],
    moon: [22, 373],
    star: [4, 4],
  } as const;
  function treasure(kind: Drop) {
    if (!sigils.has(kind)) {
      const c = document.createElement("canvas");
      c.width = c.height = 96;
      const ctx = c.getContext("2d")!;
      ctx.beginPath();
      ctx.arc(48, 48, 45, 0, 2 * Math.PI);
      ctx.clip();
      const [cell, top] = cells[kind];
      ctx.drawImage(
        sheets.get("sigils")!.image,
        (cell % 5) * 96 + 5,
        top,
        86,
        86,
        0,
        0,
        96,
        96,
      );
      ctx.strokeStyle = new T.Color(colors[kind]).getStyle();
      ctx.lineWidth = 6;
      ctx.stroke();
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      sigils.set(kind, new T.SpriteMaterial({ map: tex, depthWrite: false }));
    }
    const seal = new T.Sprite(sigils.get(kind));
    seal.scale.setScalar(1.22);
    const g = new T.Group();
    const plinth = new T.Mesh(lootBase, gold);
    const rune = new T.Mesh(lootBase, paint(colors[kind]));
    rune.scale.set(0.87, 0.22, 0.87);
    rune.position.y = 0.15;
    g.add(seal, plinth, rune);
    return g;
  }
  const gold = new T.MeshLambertMaterial({ color: 0x534866 });
  const materials = new Map<number, T.MeshBasicMaterial>();
  function paint(c: number) {
    if (!materials.has(c))
      materials.set(c, new T.MeshBasicMaterial({ color: c }));
    return materials.get(c)!;
  }
  const cursor = ring(0.58, 0xffefba);
  scene.add(cursor);
  cursor.visible = false;
  const pointer = new T.Vector2();
  let pointing = false;
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0)),
    point = new T.Vector3();
  function pointAt(p: Point, y: number) {
    if (!pointing) return null;
    plane.constant = -y;
    ray.setFromCamera(pointer, camera);
    ray.ray.intersectPlane(plane, point);
    const dx = point.x - p.x,
      dz = point.z - p.z,
      r = Math.hypot(dx, dz) || 1;
    cursor.visible = true;
    cursor.position.set(point.x, height(point.x, point.z) + 0.18, point.z);
    return { x: dx / r, z: dz / r };
  }
  const aim = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - b.left) * 2) / b.width - 1,
      1 - ((e.clientY - b.top) * 2) / b.height,
    );
    pointing = true;
  };
  const zoom = (e: WheelEvent) => {
    e.preventDefault();
    dist = T.MathUtils.clamp(
      dist + Math.sign(e.deltaY) * 2,
      raid ? 31 : 16,
      44,
    );
    resize();
  };
  canvas.addEventListener("pointermove", aim);
  canvas.addEventListener("pointerdown", aim);
  canvas.addEventListener("wheel", zoom, { passive: false });
  canvas.addEventListener("webglcontextlost", fail);
  const center = new T.Vector3(31, 3, 21);
  let sent = false,
    last = 0;
  gl.setAnimationLoop((ms) => {
    const f = read(),
      dt = Math.max(1, ms - last);
    last = ms;
    const time = ms / 1000;
    const k = Math.min(1, dt / 76);
    const me = identity();
    const player = f?.players.find((p) => p.id === me);
    if (f && player && loaded) {
      const focus =
        player.hp > 0
          ? player
          : (f.players.find((p) => p.team === player.team && p.hp > 0) ??
            f.players.find((p) => p.hp > 0) ??
            player);
      for (const p of f.players) {
        let model = people.get(p.id);
        if (!model) {
          model = wizard(
            p,
            sheets.get(p.wizard)!,
            sheets.get("pet")!,
            p.team === player.team,
            p.id === me,
          );
          scene.add(model.group);
          people.set(p.id, model);
        }
        model.render(p, time, k);
      }
      center.copy(people.get(focus.id)!.group.position);
      for (const [id, g] of gifts)
        if (!f.loot.some((l) => l.id === id)) {
          scene.remove(g);
          gifts.delete(id);
        }
      for (const l of f.loot) {
        let g = gifts.get(l.id);
        if (!g) {
          g = treasure(l.kind);
          const special = l.kind === "star" || l.kind === "moon";
          if (special) g.scale.setScalar(1.45);
          gifts.set(l.id, g);
          scene.add(g);
          g.position.set(l.x, height(l.x, l.z) + 0.18, l.z);
        }
        g.children[0]!.position.y =
          1 + (reduced ? 0 : 0.18 * Math.sin(time * 3 + l.id));
      }
      for (const [id, m] of bolts)
        if (!f.shots.some((s) => s.id === id)) {
          scene.remove(m);
          bolts.delete(id);
        }
      for (const s of f.shots) {
        let m = bolts.get(s.id);
        if (!m) {
          m = comet(colors[s.type]);
          m.rotation.y = Math.atan2(s.vx, s.vz);
          bolts.set(s.id, m);
          scene.add(m);
          m.position.set(s.x, s.y, s.z);
        }
        m.rotation.order = "YXZ";
        m.rotation.x = -Math.atan2(s.vy, Math.hypot(s.vx, s.vz));
        m.rotation.z = reduced ? 0 : time * 7;
        m.position.lerp(new T.Vector3(s.x, s.y, s.z), k);
      }
      storm.scale.set(f.radius, 1, f.radius);
    } else if (!f) {
      if (people.size) {
        for (const model of people.values()) {
          scene.remove(model.group);
          dispose(model.group);
        }
        people.clear();
        for (const g of gifts.values()) scene.remove(g);
        gifts.clear();
        for (const b of bolts.values()) scene.remove(b);
        bolts.clear();
        cursor.visible = false;
        storm.scale.set(82, 1, 82);
      }
      const angle = reduced ? 0.4 : 0.4 + Math.sin(time * 0.13) * 0.14;
      center.set(Math.cos(angle) * 39 - 3, 3, Math.sin(angle) * 39 + 4);
    }
    if (dragon) {
      dragon.draw(f?.boss, reduced ? 0 : time, f?.time ?? 0, reduced);
      if (!f) {
        center.set(-4, 4, 3);
        storm.scale.set(17, 1, 17);
      } else {
        center.x *= 0.27;
        center.z *= 0.27;
        center.y = 4.6;
      }
    }
    camera.position.set(center.x + 42, center.y + 59, center.z + 56);
    camera.lookAt(center);
    ocean.material.uniforms.t!.value = storm.material.uniforms.t!.value =
      reduced ? 0 : time;
    gl.render(scene, camera);
    if (player) {
      canvas.dataset.x = player.x.toFixed(2);
      canvas.dataset.y = player.y.toFixed(2);
      canvas.dataset.z = player.z.toFixed(2);
      canvas.dataset.cooldown = String(player.cool);
      canvas.dataset.players = String(f?.players.length);
    }
    if (!sent && loaded) {
      sent = true;
      ready();
    }
  });
  return {
    target: (p: Wanderer) => pointAt(p, p.y + 1) ?? islandInput(0, -1),
    destroy: () => {
      alive = false;
      gl.setAnimationLoop(null);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", fail);
      canvas.remove();
      dragon?.dispose();
      dispose(scene);
      sheets.forEach((t) => t.dispose());
      orb.dispose();
      radiance.forEach((m) => m.dispose());
      sigils.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
      lootBase.dispose();
      gold.dispose();
      materials.forEach((m) => m.dispose());
      light.shadow.dispose();
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}
