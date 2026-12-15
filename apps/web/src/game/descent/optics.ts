import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";
import * as T from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

const vertexShader = `
varying vec2 st;
void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

// Filmic resolve. Spread the excess radiance at three scales, keeping the
// unfiltered depth and colour at full resolution for silhouettes and inlays.
export function optics(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const hdr = renderer.extensions.has("EXT_color_buffer_float");
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const plate = new T.WebGLRenderTarget(1, 1, {
    type,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const pyramid = [2, 4, 8, 16, 32].map(
    () => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }),
  );
  const reduce = new T.ShaderMaterial({
    uniforms: {
      source: { value: plate.texture },
      dx: { value: new T.Vector2() },
      threshold: { value: 1 },
    },
    vertexShader,
    fragmentShader: `
    varying vec2 st;
    uniform vec2 dx;
    uniform sampler2D source;
    uniform float threshold;
    void main(){
      vec3 c=.25*(texture2D(source,st+dx).rgb+texture2D(source,st-dx).rgb+
           texture2D(source,st+vec2(-dx.x,dx.y)).rgb+texture2D(source,st+vec2(dx.x,-dx.y)).rgb);
      float peak=max(c.r,max(c.g,c.b));
      c*=smoothstep(threshold*.52,threshold+.0001,peak);
      gl_FragColor=vec4(min(c,vec3(8.)),1.);
    }`,
  });
  const finish = new T.ShaderMaterial({
    uniforms: {
      frame: { value: plate.texture },
      zMap: { value: plate.depthTexture },
      pixel: { value: new T.Vector2() },
      range: { value: new T.Vector2(camera.near, camera.far) },
      fine: { value: pyramid[0]!.texture },
      mid: { value: pyramid[2]!.texture },
      farGlow: { value: pyramid[4]!.texture },
    },
    vertexShader,
    fragmentShader: `
      ${FXAAShader.fragmentShader.split("void main()")[0]!.replace("varying vec2 vUv;", "").replace("uniform sampler2D tDiffuse;", "").replace("uniform vec2 resolution;", "")}
      varying vec2 st;
      uniform sampler2D frame,zMap,fine,mid,farGlow;
      uniform vec2 pixel,range;
      float depth(vec2 pos){
        return range.x*range.y/(range.y-texture2D(zMap,pos).r*(range.y-range.x));
      }
      void main(){
        vec3 c=ApplyFXAA(frame,pixel,st).rgb;
        // Opposed depth samples cancel steep planes, preserving the stairs.
        float z=depth(st);
        vec2 ray=vec2(.77,.64)*pixel;
        float occ=0.;
        for(int i=0;i<8;i++){
          float r=(.018+.037*float(i))/max(.8,z);
          vec2 d=ray*max(1.6,r/pixel.y);
          float a=z-depth(st+d), b=z-depth(st-d);
          float limit=.07+z*r*3.;
          occ+=smoothstep(.009,limit*.41,a+b)*(1.-smoothstep(limit,limit*3.,max(abs(a),abs(b))));
          ray=mat2(.362,.932,-.932,.362)*ray;
        }
        c*=1.-.103*occ;
        c+=texture2D(fine,st).rgb*.133+texture2D(mid,st).rgb*.175+texture2D(farGlow,st).rgb*.227;
        vec2 edge=st-.5;
        c*=1.04-.63*dot(edge,edge);
        c=mix(c,vec3(dot(c,vec3(.28,.58,.14))),.093)+vec3(.005,.003,.009);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
      `,
  });
  const quad = new FullScreenQuad(reduce);
  return {
    resize() {
      const { width, height } = renderer.domElement;
      plate.setSize(width, height);
      finish.uniforms.pixel!.value.set(1 / width, 1 / height);
      pyramid.forEach((level, i) =>
        level.setSize(
          Math.max(1, width >> (i + 1)),
          Math.max(1, height >> (i + 1)),
        ),
      );
    },
    render() {
      if (!hdr) {
        renderer.render(scene, camera);
        return;
      }
      renderer.setRenderTarget(plate);
      renderer.render(scene, camera);
      quad.material = reduce;
      let src = plate;
      for (const dest of pyramid) {
        reduce.uniforms.source!.value = src.texture;
        reduce.uniforms.dx!.value.set(0.735 / src.width, 0.735 / src.height);
        reduce.uniforms.threshold!.value = src === plate ? 0.885 : 0;
        renderer.setRenderTarget(dest);
        quad.render(renderer);
        src = dest;
      }
      renderer.setRenderTarget(null);
      quad.material = finish;
      quad.render(renderer);
    },
    dispose() {
      plate.dispose();
      pyramid.forEach((l) => l.dispose());
      reduce.dispose();
      finish.dispose();
      quad.dispose();
    },
  };
}
