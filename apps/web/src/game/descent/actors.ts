import * as T from "three";
import { elevation, type CombatClass, type Walker } from "@obsidian/game-core";
import { halo } from "./citadel.js";
import { noise } from "./surfaces.js";

export const palette: Record<CombatClass, number> = {
  fire: 0xff5612,
  ice: 0x4aa9ff,
  lightning: 0xaa48ff,
  healer: 0x3dde76,
  wind: 0x63ffea,
  earth: 0xbd902b,
  defense: 0x4064a4,
};

type Role = CombatClass | "overlord" | "guard";

// The UV channels carry the alloy and witchlight masks painted in Blender.
// This keeps gilt trim, luminous gems and velvet in a single draw per joint.
function enamel(cloth?: T.Vector3) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.customProgramCacheKey = () => (cloth ? "train" : "enamel");
  material.onBeforeCompile = (shader) => {
    if (cloth) drape(shader, cloth);
    const varyings = "varying vec3 thread; varying vec2 finishMask;\n";
    shader.vertexShader =
      varyings +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n thread=position; finishMask=uv;",
      );
    shader.fragmentShader =
      varyings +
      noise +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
        #include <color_fragment>
        float metal=finishMask.x;
        float glow=finishMask.y;
        float grain=rock(thread*280.);
        float fibre=rock(thread*vec3(62.,22.,97.));
        float sheen=rock(thread*vec3(13.,26.,19.));
        diffuseColor.rgb*=.66+grain*.23+fibre*.19+sheen*.28;
      `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.78,.24,metal)+.091*(fibre-.5);
      `,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `
        #include <metalnessmap_fragment>
        metalnessFactor=metal*.64;
      `,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb*(metal*.24+glow*1.94);
      `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=edge*(vec3(.125,.084,.165)+diffuseColor.rgb*.71);
        #include <opaque_fragment>
      `,
        );
  };
  return material;
}

type Shader = Parameters<T.Material["onBeforeCompile"]>[0];

// Use the same displacement in the lit and depth passes, including the
// embroidered edges. The shoulder seam stays pinned when the wearer runs.
function drape(shader: Shader, state: T.Vector3) {
  shader.uniforms.gust = { value: state };
  shader.vertexShader =
    "uniform vec3 gust;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      float v=max(0.,-position.y);
      float wave=gust.x*2.9-v*4.5+position.x*3.6;
      float lift=gust.y;
      float tail=v*v;
      transformed.x+=tail*(.062+.047*lift)*sin(wave);
      transformed.y+=tail*(.107*lift+.024*sin(wave+position.x*6.));
      transformed.z+=tail*(.223*lift+.059*sin(wave+3.));
      float fringe=smoothstep(.48,1.25,abs(position.x))*gust.z;
      transformed.y+=fringe*.116*sin(wave+position.z*3.);
      transformed.z+=fringe*.142*cos(wave+.93);
    `,
    );
}

function glowAt(
  owner: T.Object3D,
  color: number,
  size: number,
  y: number,
  z = 0,
) {
  const glow = halo(color, size, 0.95);
  glow.position.set(0, y, z);
  owner.add(glow);
}

export function figure(template: T.Object3D, role: Role) {
  const root = new T.Group();
  const puppet = template.clone();
  const boss = role === "overlord";
  const guard = role === "guard";
  const wizard = !boss && !guard;
  const joints: Record<string, T.Mesh> = {};
  const gust = new T.Vector3(0, 0, Number(boss));
  const paint = enamel(),
    velvet = enamel(gust);
  puppet.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    const joint = o.userData.joint as string;
    joints[joint] = o;
    o.material = paint;
    if (joint === "Train") {
      o.material = velvet;
      const depth = new T.MeshDepthMaterial({
        depthPacking: T.RGBADepthPacking,
        side: T.DoubleSide,
      });
      depth.onBeforeCompile = (shader) => drape(shader, gust);
      o.customDepthMaterial = depth;
    }
  });
  const torso = joints.Mantle!,
    head = joints.Cowl!,
    focus = joints.FocusL!;
  const scale = boss ? 2.04 : guard ? 1.32 : 1;
  root.scale.setScalar(scale);
  const shade = new T.Mesh(
    new T.PlaneGeometry(1.85, 1.54),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 v;void main(){gl_FragColor=vec4(.003,.001,.007,.94*(1.-smoothstep(.04,.49,length(v))));}",
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  root.add(puppet, shade);
  const shield = new T.Mesh(
    new T.SphereGeometry(1.17, 40, 26),
    new T.ShaderMaterial({
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 normalEye,eye;
        void main(){normalEye=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);eye=-p.xyz;
        gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 normalEye,eye;
        void main(){
          float edge=1.-max(0.,dot(normalize(normalEye),normalize(eye)));
          gl_FragColor=vec4(.17,.63,1.19,.022+pow(edge,4.)*.88);
        }`,
    }),
  );
  shield.position.y = 1.1;
  root.add(shield);

  if (wizard) {
    glowAt(focus, palette[role], 1.14, 1.16);
  } else {
    glowAt(head, 0xd231ff, 0.38, 0.21, -0.222);
    if (boss) {
      glowAt(torso, 0xcb37ff, 0.58, 0.38, -0.308);
      glowAt(focus, 0xc327ff, 1.07, 0.906, -0.169);
      glowAt(joints.FocusR!, 0xb83cff, 1.45, -0.244);
      glowAt(puppet, 0x9019ff, 2.8, 0.94, 0.38);
    }
  }

  const dest = new T.Vector3();
  const grip = new T.Euler();
  const upright = new T.Quaternion();
  let ready = false,
    cycle = 0,
    stride = 0,
    reach = 0;
  return {
    root,
    animate(p: Walker, t: number, dt: number, ward: boolean) {
      root.visible = p.hp > 0;
      if (!root.visible) return;
      dest.set(p.x, p.y, p.z);
      root.position.lerp(
        dest,
        !ready || dest.distanceToSquared(root.position) > 9
          ? 1
          : 1 - Math.exp(-dt * 19),
      );
      root.rotation.y = -p.yaw;
      shield.visible = ward;
      ready = true;
      shade.position.y = (elevation(p.z) - p.y + 0.044) / scale;
      const airborne = Math.min(1, Math.max(0, (p.y - elevation(p.z)) * 2));
      const sprint = "speed" in p && Number(p.speed) > 6;
      stride = T.MathUtils.damp(stride, Number(p.moving), 13, dt);
      reach = T.MathUtils.damp(reach, Math.min(1, p.cast * 5), 20, dt);
      cycle += dt * stride * (sprint ? 13 : 9);
      const walk = Math.sin(cycle) * stride * (1 - airborne);
      const breath = Math.sin(t * 2.22 + p.x * 0.31);
      gust.set(t, Math.max(stride, airborne), Number(boss));
      paint.emissive.setRGB(p.hit * 1.5, p.hit * 0.27, p.hit * 0.16);
      velvet.emissive.copy(paint.emissive);
      puppet.position.y = boss
        ? 0.152 + 0.067 * breath
        : 0.043 * Math.abs(walk);
      torso.rotation.set(
        -0.045 - 0.107 * stride + 0.021 * breath + 0.062 * reach,
        0.087 * walk + (wizard ? 0.302 : 0) - reach * 0.155,
        0.021 * walk - p.hit * 0.41 - (wizard ? 0.029 : 0),
      );
      head.rotation.set(
        0.035 + 0.031 * breath + 0.076 * stride,
        -0.77 * torso.rotation.y + 0.044 * Math.sin(t * 1.7),
        0.023 * breath,
      );
      for (const sign of [-1, 1]) {
        const side = sign < 0 ? "L" : "R";
        if (!boss) {
          joints["Hip" + side]!.rotation.x =
            0.571 * walk * sign +
            0.118 * stride +
            (1 - stride) * (0.128 * sign + 0.057) +
            airborne * (0.35 - 0.31 * sign);
          joints["Knee" + side]!.rotation.x =
            -0.11 -
            stride * (0.36 + 0.36 * Math.cos(cycle) * sign) -
            0.58 * airborne;
        }
        const shoulder = joints["Shoulder" + side]!,
          elbow = joints["Elbow" + side]!;
        if (boss) {
          shoulder.rotation.set(
            0.16 + reach * 0.674,
            0,
            sign * (0.931 + 0.07 * breath + 0.198 * reach),
          );
          elbow.rotation.x =
            side === "L" ? 1.225 - 0.24 * reach : 1.52 + breath * 0.17;
        } else if (guard) {
          shoulder.rotation.set(
            0.12 - 0.25 * walk * sign + 0.83 * reach,
            0,
            sign * 0.367,
          );
          elbow.rotation.x = side === "L" ? 1.13 : 0.37 + 0.294 * reach;
        } else if (side === "L") {
          shoulder.rotation.set(
            -0.36 + 0.12 * walk,
            0,
            -0.982 - 0.041 * breath,
          );
          elbow.rotation.x = 1.037 + 0.138 * reach + 0.07 * stride;
        } else {
          shoulder.rotation.set(
            0.38 - 0.34 * walk + 0.903 * reach,
            0,
            0.462 + 0.24 * reach + 0.134 * airborne,
          );
          elbow.rotation.x = 0.681 + 0.201 * stride - 0.429 * reach;
        }
      }
      // Keep the staff upright in character space while the elbow flexes.
      grip.set(
        guard ? 0 : -0.088 - 0.117 * stride + 0.078 * reach,
        0,
        guard ? 0 : (boss ? 0.108 : 0.165) + 0.038 * walk + 0.026 * breath,
      );
      focus
        .parent!.getWorldQuaternion(focus.quaternion)
        .invert()
        .multiply(root.quaternion)
        .multiply(upright.setFromEuler(grip));
      if (guard) joints.FocusR!.rotation.x = 1.61 - 1.82 * reach;
      if (boss) joints.FocusR!.rotation.y = 2.7 * t;
    },
  };
}
