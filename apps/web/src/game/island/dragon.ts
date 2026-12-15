import * as T from "three";
import type { WorldBoss } from "@obsidian/game-core";

// The Blender hierarchy is exported in its rest pose. Rotate at the same
// anatomical pivots as the studio animation, with attacks driven by server time.
export function bindVeyra(model: T.Group) {
  const hide = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.52,
  });
  const heat = { value: 0 };
  hide.onBeforeCompile = (shader) => {
    // The V coordinate holds the painted radiance of the eyes.
    shader.uniforms.charge = heat;
    shader.vertexShader =
      "varying float ember;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nember = uv.y;",
      );
    shader.fragmentShader =
      "varying float ember; uniform float charge;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        // Roll off the bright violet light directly under the breastplate.
        float peak = max(outgoingLight.r, max(outgoingLight.g,outgoingLight.b));
        outgoingLight /= 1. + peak * 1.27;
        float rim = pow(1.0 - clamp(normal.z,0.,1.),3.);
        float key = max(0.,dot(normal,normalize(vec3(-.43,.65,.64))));
        outgoingLight += diffuseColor.rgb * (vec3(.30,.17,.12) + key * vec3(.91,.78,.53) + ember * (3. + 5. * charge));
        outgoingLight += rim * (diffuseColor.rgb + vec3(.09,.03,.025)) * (.27 + charge * .42);
        #include <opaque_fragment>
      `,
      );
  };
  const joints = new Map<string, T.Mesh>();
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    joints.set(o.userData.joint, o);
    o.material = hide;
    o.receiveShadow = true;
  });
  function joint(name: string) {
    const node = joints.get(name);
    if (!node) throw Error("Veyra is missing " + name);
    return node;
  }
  const neck = joint("Neck"),
    head = joint("Skull"),
    jaw = joint("Mandible"),
    tail = joint("Tail");
  const wings = [joint("WingL"), joint("WingR")];
  // Turn the muzzle away from the centre line so the teeth remain visible
  // from the fixed isometric camera. The feet stay planted on the seal.
  model.rotation.y = -0.35;
  return (time: number, charge: number) => {
    heat.value = charge;
    const breath = Math.sin(time * 1.4);
    neck.rotation.set(
      0.035 * breath - 0.105 * charge,
      0.062 * Math.sin(time * 0.91),
      0,
    );
    head.rotation.set(
      -0.129 + 0.054 * Math.sin(time * 1.72) - 0.116 * charge,
      0.126 * Math.sin(time * 0.96),
      0.026 * breath,
    );
    jaw.rotation.x = 0.157 + 0.048 * breath + 0.373 * charge;
    tail.rotation.set(
      0.063 * Math.sin(time * 1.33),
      0.179 * Math.sin(time * 0.94),
      0,
    );
    wings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      // Pitch the membranes into view from above while keeping the tips clear of the ground.
      wing.rotation.set(
        -0.355 + 0.033 * breath,
        side * (0.046 * Math.sin(time * 1.19) - charge * 0.092),
        side * (0.09 + 0.045 * Math.sin(time * 1.89) + 0.105 * charge),
      );
    });
  };
}

async function loadVeyra() {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/libs/meshopt_decoder.module.js"),
  ]);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return (await loader.loadAsync("/assets/raid/veyra.glb")).scene;
}

export function eclipseDragon(scene: T.Scene, terrain: T.BufferGeometry) {
  const root = new T.Group();
  root.position.set(0, 2.76, 0);
  root.rotation.y = Math.atan2(0.6, 0.8);
  scene.add(root);
  let disposed = false;
  let animate: ReturnType<typeof bindVeyra> | undefined;
  const ready = loadVeyra().then((model) => {
    if (disposed) return;
    animate = bindVeyra(model);
    root.add(model);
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
  const spike = new T.OctahedronGeometry();
  const rock = new T.MeshStandardMaterial({
    color: 0xff602a,
    flatShading: true,
    roughness: 0.59,
    metalness: 0.14,
  });
  const flame = new T.MeshBasicMaterial({ color: 0xffe8be });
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
    const core = new T.Mesh(spike, rock),
      plume = new T.Mesh(spike, flame);
    core.scale.set(0.55, 0.86, 0.55);
    plume.position.y = 0.8;
    plume.scale.set(0.36, 1.25, 0.36);
    meteor.add(core, plume);
    return { m, fill, meteor };
  });
  let previous = 0,
    charge = 0;
  return {
    ready,
    draw(
      b: WorldBoss | undefined,
      time: number,
      clock: number,
      reduced = false,
    ) {
      const charging = !!b?.targets.length;
      // Raise the head during the wind-up, then ease back after impact.
      if (reduced) charge = Number(charging);
      else if (b && charging)
        charge = T.MathUtils.smoothstep(1 - (b.castAt - clock) / 2000, 0, 1);
      else
        charge = T.MathUtils.damp(charge, 0, 5, Math.max(0, time - previous));
      previous = time;
      root.visible = b?.hp !== 0;
      animate?.(time, charge);
      glow.intensity = (charging ? 145 : 55) + Math.sin(time * 2) * 14;
      floor.material.uniforms.t!.value = time;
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
      disposed = true;
      annulus.dispose();
      disc.dispose();
    },
  };
}
