import * as T from "three";
import { elevation, randomStream } from "@obsidian/game-core";

export const noise = `
float hash(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float rock(vec3 p) {
 vec3 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 vec3 s=vec3(0,1,0);
 return mix(mix(mix(hash(a),hash(a+s.yxx),b.x),mix(hash(a+s),hash(a+s.yyx),b.x),b.y),
 mix(mix(hash(a+s.xxy),hash(a+s.yxy),b.x),mix(hash(a+s.xyy),hash(a+1.),b.x),b.y),b.z);
}
`;

// Poly Haven CC0. The packed ARM data and tangent-space normals are linear.
export function masonry(fail: () => void) {
  const loader = new T.TextureLoader();
  const pending: Promise<T.Texture>[] = [];
  const maps: T.Texture[] = [];
  function material(kind: "rock_surface" | "stone_wall" | "dark_rock") {
    const floor = kind === "rock_surface",
      basalt = kind === "dark_rock";
    function map(channel: string) {
      let tex!: T.Texture;
      pending.push(
        new Promise<T.Texture>((resolve, reject) => {
          tex = loader.load(
            "/assets/descent/" + kind + "_" + channel + "_1k.jpg",
            resolve,
            undefined,
            reject,
          );
        }),
      );
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      if (channel === "diff") tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = floor ? 8 : 4;
      maps.push(tex);
      return tex;
    }
    const packed = map("arm");
    const m = new T.MeshStandardMaterial({
      map: map("diff"),
      normalMap: map("nor_gl"),
      roughnessMap: packed,
      aoMap: packed,
      normalScale: new T.Vector2().setScalar(floor ? 0.73 : 1.15),
      vertexColors: floor,
    });
    m.customProgramCacheKey = () => kind;
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 stonePos;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
      #include <project_vertex>
      stonePos=(vec4(mvPosition.xyz,1.)*viewMatrix).xyz+cameraPosition;
      #ifdef USE_INSTANCING
        // Use the same texel density on all instances, including tall buttresses.
        vec3 n=abs(inverseTransformDirection(transformedNormal,viewMatrix));
        vec2 planar=n.y>.72?stonePos.xz:vec2(n.x>n.z?stonePos.z:stonePos.x,stonePos.y);
        vMapUv=planar*${basalt ? ".27" : ".21"};
        vNormalMapUv=vMapUv;
        vAoMapUv=vMapUv;
        vRoughnessMapUv=vMapUv;
      #endif
      `,
        );
      shader.fragmentShader =
        "varying vec3 stonePos;\n" +
        noise +
        shader.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
        #include <map_fragment>
        float oc=texture2D(aoMap,vAoMapUv).r;
        float grain=rock(stonePos*3.4);
        float patchiness=rock(stonePos*.97+grain*.44);
        float luma=dot(diffuseColor.rgb,vec3(.24,.64,.12));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma),.81)*vec3(.87,.84,1.02)
           *${floor ? ".67" : basalt ? "50." : "2.7"}*(.41+.77*oc)*(.12+1.06*patchiness+.476*grain);
        `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `
         #include <roughnessmap_fragment>
         roughnessFactor=clamp(roughnessFactor*${floor ? ".73" : ".76"}+.18*grain-.14*patchiness,.19,.93);
       `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
       vec3 P=stonePos;
       float lava=1./(1.+.033*pow(abs(6.+P.x),3.)+.31*abs(P.y)+.00067*pow(abs(P.z+10.),3.));
       float torches=1./(1.+.2*pow(abs(P.y-5.4),2.)+.28*pow(abs(abs(P.x)-7.5),2.)+.62*pow(abs(mod(P.z+40.,5.5)-2.75),2.));
       outgoingLight+=diffuseColor.rgb*vec3(4.6,1.28,.21)*torches*smoothstep(29.,35.,-P.z);
       float door=1./(1.+.073*dot(P.xz-vec2(0,-29),P.xz-vec2(0,-29)));
       float edge=1./(1.+.6*abs(P.y)+.57*pow(abs(P.x-5.),2.)+.31*pow(abs(P.z+3.),2.));
       outgoingLight+=diffuseColor.rgb*(vec3(1.88,.28,.08)*lava + vec3(1.65,.23,4.7)*door + vec3(2.75,.25,5.3)*edge);
       ${
         floor
           ? `
         // Wet seams reflect the distant molten cliffs, rose window and crystal beds.
         vec3 N=inverseTransformDirection(normal,viewMatrix);
         vec3 bounce=reflect(normalize(P-cameraPosition),N);
         vec2 hit=P.xz+2.2*bounce.xz/max(.12,bounce.y);
         vec2 orange=(hit-vec2(-6.,-10.))*vec2(.71,.11);
         vec2 violet=(hit-vec2(0.,-28.))*vec2(.49,.075);
         vec2 amethyst=(hit-vec2(6.,-7.))*vec2(.82,.16);
         vec3 sheen=vec3(2.19,.635,.175)/(1.+dot(orange,orange))
                  +vec3(.65,.19,1.57)/(1.+dot(violet,violet))
                  +vec3(.79,.17,1.94)/(1.+dot(amethyst,amethyst));
         float wet=smoothstep(.32,.79,.52*grain+.48*patchiness);
         float fleck=rock(P*31.6);
         float pit=smoothstep(.14,.45,fleck*.7+oc*.3);
         float fissure=smoothstep(.002,.022,abs(grain*.34+patchiness*.61+fleck*.05-.52));
         outgoingLight*=.64*(.27+.57*pit+.21*fissure)*(.56+.93*fleck);
         outgoingLight+=(sheen+vec3(.033,.032,.083))*(.018+wet*wet*.77)*oc*oc*.87*pit*fissure*max(0.,N.y);
       `
           : ""
       }
       #include <opaque_fragment>
       `,
          );
    };
    return m;
  }
  const floor = material("rock_surface"),
    wall = material("stone_wall"),
    basalt = material("dark_rock");
  let active = true,
    loaded = false;
  void Promise.all(pending)
    .then(() => {
      loaded = true;
    })
    .catch(() => {
      if (active) fail();
    });
  return {
    floor,
    wall,
    basalt,
    ready: () => loaded,
    dispose() {
      active = false;
      maps.forEach((m) => m.dispose());
    },
  };
}

// Split a row along the occasional diagonal fissure. Each polygon has a broken
// shoulder, a narrow worn bevel and an occluded vertical face below the lip.
export function flagstones(mat: T.Material) {
  const rand = randomStream(1324);
  const shoulders: Array<[number, number, number, number]> = [];
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  type Corner = [number, number];
  function slab(polygon: Corner[], y: number) {
    let cx = 0,
      cz = 0;
    for (const [x, z] of polygon) {
      cx += x / polygon.length;
      cz += z / polygon.length;
    }
    const perimeter: Corner[] = [];
    for (const [i, [x, z]] of polygon.entries()) {
      const [x1, z1] = polygon[(i + 1) % polygon.length]!;
      const size = Math.hypot(x1 - x, z1 - z);
      const steps = Math.max(3, Math.ceil(size * 6));
      const start = 0.02 + rand() ** 2 * 0.14,
        end = 0.02 + rand() ** 2 * 0.1;
      for (let j = 0; j <= steps; j++) {
        const f = start + (1 - start - end) * (j / steps);
        const chip = 0.005 + rand() ** 5 * 0.091;
        perimeter.push([
          T.MathUtils.lerp(x, x1, f) + (cx - x) * chip,
          T.MathUtils.lerp(z, z1, f) + (cz - z) * chip,
        ]);
      }
    }
    const first = positions.length / 3,
      count = perimeter.length,
      value = 0.53 + rand() * 0.51;
    const rotation = rand() * 6.28,
      cos = Math.cos(rotation),
      sin = Math.sin(rotation);
    const dx = (rand() - 0.5) * 0.044,
      dz = (rand() - 0.5) * 0.036;
    shoulders.push([first, count, dx, dz]);
    function vert(x: number, z: number, level: number, brightness: number) {
      positions.push(x, y + level + dx * (x - cx) + dz * (z - cz), z);
      uv.push(
        0.53 * (x * cos + z * sin),
        0.53 * (z * cos - x * sin) - level * 0.45,
      );
      const v = brightness * value;
      colors.push(v, v, v);
    }
    vert(cx, cz, 0.002, 1);
    const lips = perimeter.map(() => 0.011 + rand() ** 3 * 0.048);
    for (const [ring, [inset, level, brightness]] of (
      [
        [0.145, 0, 1],
        [0.043, -0.003, 1],
        [0.011, -0.026, 0.92],
        [0.003, -0.054, 0.38],
        [0.007, -0.34, 0.07],
      ] as const
    ).entries()) {
      for (const [i, [x, z]] of perimeter.entries()) {
        const r = Math.min(
          0.46,
          (inset + (ring === 1 ? lips[i]! : 0)) / Math.hypot(cx - x, cz - z),
        );
        const id = first + 1 + count * ring + i,
          next = first + 1 + count * ring + ((i + 1) % count);
        vert(
          x + (cx - x) * r,
          z + (cz - z) * r,
          level - (ring === 2 ? lips[i]! * 0.53 : rand() * 0.006),
          brightness,
        );
        if (!ring) indices.push(first, id, next);
        else indices.push(id - count, id, next, id - count, next, next - count);
      }
    }
  }
  for (const [from, to] of [
    [5.93, -18.04],
    [-25.94, -56.71],
  ] as const) {
    let z: number = from;
    while (z > to + 0.001) {
      const z1 = Math.max(to, z - 0.57 - rand() * 0.61);
      const span = z < -32 ? 9.13 : z < -25 ? 5.16 : 6.36;
      let x = -span,
        skew = 0;
      while (x < span - 0.01) {
        let x1 = Math.min(span, x + 0.62 + rand() * 1.25);
        if (span - x1 < 0.56) x1 = span;
        const shift = x1 === span ? 0 : (rand() - 0.5) * 0.31;
        const a: Corner = [x, z],
          b: Corner = [x1, z],
          c: Corner = [x1 + shift, z1],
          d: Corner = [x + skew, z1];
        const y = elevation(z1) + rand() * 0.025;
        if (rand() < 0.24) {
          const cut: Corner = [x + 0.31 * (x1 - x), z],
            tip: Corner = [x1 + shift, z1 + 0.25 * (z - z1)];
          slab([a, cut, tip, c, d], y);
          slab([cut, b, tip], y - 0.009);
        } else slab([a, b, c, d], y);
        x = x1;
        skew = shift;
      }
      z = z1;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normals = g.getAttribute("normal"),
    top = new T.Vector3(),
    slope = new T.Vector3();
  for (const [first, count, dx, dz] of shoulders) {
    top.set(-dx, 1, -dz).normalize();
    for (let i = first; i <= first + 2 * count; i++) {
      slope.fromBufferAttribute(normals, i).lerp(top, 0.94).normalize();
      normals.setXYZ(i, slope.x, slope.y, slope.z);
    }
  }
  const mesh = new T.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}
