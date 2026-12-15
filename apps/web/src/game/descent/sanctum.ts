import * as T from "three";
import { noise } from "./surfaces.js";

// The runes turn independently of the leaded glass. Model space keeps the
// stained lancets and gate jambs aligned at every angle, even on the stairs.
export function sanctum(root: T.Object3D, z: number, pulse: { value: number }) {
  const curve = new T.Shape();
  curve.moveTo(-3.18, 0);
  curve.lineTo(3.18, 0);
  curve.lineTo(3.18, 5.53);
  curve.bezierCurveTo(3.17, 7.81, 2.14, 9.46, 0, 10.89);
  curve.bezierCurveTo(-2.14, 9.46, -3.17, 7.81, -3.18, 5.53);
  curve.closePath();
  const glass = new T.Mesh(
    new T.ExtrudeGeometry(curve, { depth: 0.21, bevelEnabled: false }),
    new T.ShaderMaterial({
      uniforms: { pulse },
      vertexShader: `varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
    varying vec2 q;uniform float pulse;
    float window(vec2 u,float r){
      return abs(length(vec2(abs(u.x)+r,max(0.,u.y)))-2.*r);
    }
    void main(){
      vec2 p=vec2(abs(q.x),q.y-5.42);
      float n=rock(vec3(q*5.,.13*pulse))+.37*rock(vec3(q*17.,.08*pulse));
      float arch=window(p,2.59);
      float braid=window(p,2.24);
      float windows=window(vec2(p.x-1.06,p.y-.06),.927);
      float lead=window(vec2(p.x-1.56,p.y+.32),.43);
      float center=window(p-vec2(0.,1.33),1.13);
      float open=1.-smoothstep(.06,.13,min(min(windows,lead),center));
      float faceted=smoothstep(.44,.81,n);
      float bars=mix(.23,1.,step(.039,abs(fract(.81*p.x+.39*p.y)-.5)));
      vec3 light=vec3(.048,.007,.135)+vec3(.109,.004,.3)*n;
      light*=bars*(1.-open)*smoothstep(.02,.17,arch);
      light+=vec3(1.08,.19,2.35)*faceted*(exp(-arch*13.)+exp(-braid*26.)+.53*exp(-windows*19.)+.51*exp(-lead*19.));
      float rays=rock(vec3(q.x*4.,q.y*.26-pulse*.4,.67));
      light+=vec3(.993,.18,2.06)*rays*pow(max(0.,1.-q.y*.27),3.);
      light+=vec3(.29,.03,.48)*exp(-abs(p.x)*5.);
      gl_FragColor=vec4(light,1.);
    }`,
    }),
  );
  glass.position.set(0, 3.57, z);
  root.add(glass);
  const seal = new T.Mesh(
    new T.RingGeometry(0.001, 2.61, 120),
    new T.ShaderMaterial({
      uniforms: { pulse },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 p;uniform float pulse;
      void main(){
        float r=length(p);
        float angle=atan(p.y,p.x);
        float rings=min(min(abs(r-1.374),abs(r-1.46)),min(abs(r-1.956),abs(r-2.01)));
        vec2 d=abs(p);
        float star=abs(pow(pow(d.x,.66)+pow(d.y,.66),1.515)-1.32)*.59;
        float jewel=abs(d.x+d.y-.56)*.71;
        float theta=(angle+pulse*.086)*4.77465;
        vec2 rune=vec2((fract(theta)-.5)*.37,r-1.7);
        float lettering=abs(abs(rune.x)+abs(rune.y*.72)-.098);
        float ink=min(rings,min(star,min(jewel,min(lettering,abs(rune.x)+max(0.,abs(rune.y)-.163)))));
        float strength=1.-smoothstep(.014,.022+fwidth(r)*.41,ink);
        vec3 light=vec3(2.27,.64,4.6)*strength+vec3(.52,.043,1.86)*exp(-ink*18.);
        gl_FragColor=vec4(light+vec3(.075,.003,.19),1.-smoothstep(2.,2.58,r));
      }`,
    }),
  );
  seal.position.set(0, 7.48, z + 0.34);
  root.add(seal);
}

// Hollow prismatic shards, with a cold rim, internal fractures and lit roots.
export function amethyst(pulse: { value: number }) {
  return new T.ShaderMaterial({
    uniforms: { pulse },
    vertexShader: `
      varying vec3 q,v;
      void main(){
        q=position;
        vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
        v=w.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:
      noise +
      `
      varying vec3 q,v; uniform float pulse;
      void main(){
        vec3 N=normalize(cross(dFdx(v),dFdy(v)));
        float rim=pow(1.-abs(dot(N,normalize(v))),2.);
        float vein=rock(q*7.+vec3(.0,pulse*.16,.2))+.43*rock(q*21.);
        float fracture=1.-smoothstep(.0,.094,abs(vein-.604));
        float facet=abs(dot(N,normalize(vec3(-.66,.41,.56))));
        vec3 color=mix(vec3(.061,.004,.15),vec3(.54,.048,.91),facet*vein);
        color+=vec3(.89,.122,1.88)*(rim*.74+fracture*.24+pow(max(0.,q.y),9.)+.94*pow(max(0.,1.-q.y),6.));
        gl_FragColor=vec4(color,1.);
      }`,
  });
}
