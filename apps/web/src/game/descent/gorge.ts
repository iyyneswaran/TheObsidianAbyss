import * as T from "three";
import { randomStream } from "@obsidian/game-core";
import { noise } from "./surfaces.js";

type Lamp = (
  x: number,
  y: number,
  z: number,
  color: number,
  size: number,
) => void;
export function gorge(
  scene: T.Scene,
  basalt: T.MeshStandardMaterial,
  pulse: { value: number },
  lamp: Lamp,
) {
  const rng = randomStream(9761);
  // A fractured cavern around and above the city, with openings in the vault.
  const g = new T.IcosahedronGeometry(1, 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const r =
      1 +
      0.19 * Math.sin(x * 9 + z * 5) * Math.cos(y * 8 + z * 12) +
      0.106 * Math.sin(z * 13 + y * 11);
    p.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  const crags = new T.InstancedMesh(g, basalt, 930);
  let index = 0;
  const rock = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    brightness = 1,
  ) => {
    crags.setMatrixAt(
      index,
      new T.Matrix4()
        .makeRotationFromEuler(
          new T.Euler((rng() - 0.5) * 0.31, 6 * rng(), (rng() - 0.5) * 0.34),
        )
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
    );
    crags.setColorAt(
      index++,
      new T.Color(0x45354a).multiplyScalar((0.57 + rng() * 0.72) * brightness),
    );
  };
  for (let i = 0; i < 106; i++) {
    const a = i * 2.4,
      r = 48 + rng() * 16;
    rock(
      r * Math.sin(a),
      3,
      -18 + r * Math.cos(a),
      5 + rng() * 15,
      11 + 26 * rng(),
      7 + rng() * 8,
      0.61,
    );
  }
  for (let i = 0; i < 135; i++) {
    const s = i % 2 ? -1 : 1;
    rock(
      s * (25 + rng() * 9),
      8,
      10 - rng() * 81,
      2 + rng() * 5,
      9 + rng() * 15,
      2 + rng() * 5,
    );
  }
  for (let i = 0; i < 65; i++) {
    rock(
      -20 - rng() * 6,
      1,
      6 - rng() * 24,
      2 + 4 * rng(),
      6 + 24 * rng(),
      2 + 4 * rng(),
    );
    rock(
      12 + rng() * 5,
      4,
      6 - rng() * 44,
      2 + 3 * rng(),
      3 + rng() * 14,
      2 + rng() * 4,
    );
  }
  // Successive shelves. The lip of each fall overhangs the next shelf.
  const flow = new T.ShaderMaterial({
    uniforms: { pulse },
    side: T.DoubleSide,
    vertexShader: `varying vec2 river;varying vec3 pt;
      void main(){river=uv;pt=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:
      noise +
      `
      varying vec2 river;varying vec3 pt;uniform float pulse;
      void main(){
        vec3 v=vec3(river.x*11.,river.y*4.36-pulse*.91,pt.z*.55);
        float f=rock(v*.62);
        v+=vec3(.51*f,.82*f,.17*pulse);
        float broken=.47*f+.29*rock(v*2.1)+.21*rock(v*4.7)+.13*rock(v*12.);
        float edge=abs(river.x-.5)*2.;
        if(edge> .76+.36*broken+.16*f)discard;
        float heat=broken-.038+.153*pow(max(0.,1.-river.y),6.)-.41*edge*edge+.14*(rock(pt*4.+vec3(0.,pulse*1.78,0.))-.5);
        vec3 fire=mix(vec3(.17,.009,.014),vec3(1.64,.057,.008),smoothstep(.25,.47,heat));
        fire=mix(fire,vec3(4.,.997,.111),smoothstep(.43,.72,heat));
        gl_FragColor=vec4(fire,1.);
      }`,
  });
  function fall(x: number, y: number, z: number, h: number, w: number) {
    const grid = new T.PlaneGeometry(1, 1, 34, 28);
    const q = grid.getAttribute("position"),
      uv = grid.getAttribute("uv");
    for (let i = 0; i < q.count; i++) {
      const u = uv.getX(i),
        v = 1 - uv.getY(i);
      const jitter =
        0.13 * Math.sin(36 * u + v) + 0.098 * Math.cos(37 * u - v * 3);
      uv.setY(i, v);
      q.setXYZ(
        i,
        x - 2.3 * Math.exp(-v * 12) + 0.82 * Math.sqrt(v) + jitter,
        y - h * v ** 1.45 + jitter * 0.61,
        z + (u - 0.5) * w * (1 + 0.56 * v) + 0.29 * Math.sin(v * 5 + z),
      );
    }
    scene.add(new T.Mesh(grid, flow));
    for (let i = 0; i < 40; i++) {
      const lateral = (rng() - 0.5) * w * 2.1;
      const r = 0.17 + rng() ** 1.2 * 1.06;
      rock(
        x - r * 0.89 - rng() * 0.72,
        y - h * 0.67 - rng(),
        z + lateral,
        r,
        h * 0.62 + rng(),
        r,
      );
    }
    lamp(x + 0.6, y - 0.61 * h, z + 0.25, 0xff4311, 5 + w * 1.6);
    lamp(x + 1, y - h + 0.2, z, 0xff7416, 7 + w);
  }
  fall(-14.67, 10.9, -12.88, 7.9, 1.34);
  fall(-15.27, 4.52, -15.42, 5.21, 3.64);
  fall(-13.13, 0.63, -15.2, 6.1, 2.23);
  fall(-13.62, 0.83, -17.2, 6.79, 0.97);
  fall(-11.4, 3.3, -8.65, 9.1, 1.67);
  fall(-13.7, 14, -4.7, 14, 1.7);
  fall(16, 11, -14.2, 17, 2.5);
  fall(-24.7, 12, -29, 19, 0.89);
  for (let i = 0; i < 130; i++) {
    const s = i % 2 ? 1 : -1;
    rock(
      s * (6.2 + rng() * 0.86),
      -1.46,
      4 - rng() * 23,
      0.41 + rng(),
      0.79 + rng() * 0.98,
      0.4 + rng(),
    );
  }
  crags.count = index;
  scene.add(crags);
  const lake = new T.Mesh(
    new T.PlaneGeometry(133, 133),
    new T.ShaderMaterial({
      uniforms: { pulse },
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        noise +
        `uniform float pulse;varying vec3 p;
    void main(){
      vec3 q=p*.67+vec3(0.,pulse*.224,0.);
      float f=rock(q)*.69+rock(q*3.2)*.23+rock(q*9.)*.14;
      vec3 c=mix(vec3(.14,.009,.024),vec3(2.,.09,.005),smoothstep(.34,.5,f));
      gl_FragColor=vec4(mix(c,vec3(4.,1.18,.17),smoothstep(.49,.74,f)),1.);
    }`,
    }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -5;
  scene.add(lake);
  // Volumetric shafts in the fissures. Density integrates along the camera ray.
  const shafts = new T.Mesh(
    new T.BoxGeometry(86, 54, 98),
    new T.ShaderMaterial({
      uniforms: { pulse },
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec3 pt;void main(){pt=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);}`,
      fragmentShader:
        noise +
        `
      varying vec3 pt;uniform float pulse;
      void main(){
       vec3 dir=normalize(pt-cameraPosition);float cloud=0.;
       for(int j=0;j<6;j++){
         vec3 u=cameraPosition+dir*(float(j)*4.+14.);
         cloud+=rock(u*.16+vec3(.05*pulse,0.,0.))*.18;
       }
       gl_FragColor=vec4(vec3(.38,.35,.93)*cloud,.5);
      }`,
    }),
  );
  shafts.position.z = -22;
  scene.add(shafts);
  for (let i = 0; i < 13; i++) {
    const x = -12 - rng() * 22;
    lamp(x, 1 + rng() * 21, -23 - rng() * 12, 0x8875ff, 16);
  }
  const glow = new T.PointLight(0xff611e, 264, 18);
  glow.position.set(-11.56, 3, -12);
  scene.add(glow);
}
