// Real simulated lives (tools/trailer/data/paths.json, from `firesight trace`) as light.
import * as THREE from 'three';
import { rng } from './time.js';

export const Y = (nwK) => Math.asinh(nwK / 1500) * 6.2;       // net worth (thousands) to height
export const X = (i) => i - 28;                               // year of the plan to distance

export class Futures {
  constructor(paths) {
    const R = rng(7); const g = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(6.2832 * R());
    const pos = [], a = [], b = [], idx = []; let v = 0;
    this.depth = [];
    paths.forEach((p, n) => {
      const z = n === 0 ? 0 : g() * 8.5; this.depth.push(z);
      const bright = 0.35 + 0.65 * R() ** 2;
      p.nw.forEach((w, i) => {
        const k = Math.min(1, i / 34);
        pos.push(X(i), Y(w), z * k ** 1.25);
        a.push(i, n, p.dep === null ? 999 : p.dep - 37.25, p.nw.length - 1); b.push(bright, R());
        if (i) idx.push(v - 1, v); v++;
      });
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('a', new THREE.Float32BufferAttribute(a, 4));
    geo.setAttribute('b', new THREE.Float32BufferAttribute(b, 2));
    geo.setIndex(idx);
    this.uniforms = { head: { value: 0 }, count: { value: 0 }, time: { value: 0 }, gain: { value: 1 }, pulseAt: { value: -99 }, split: { value: 0 }, skip: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec4 a; attribute vec2 b; uniform float count,split; varying float vi,vn,vdep,vend,vb,vd,vr; 
        void main(){ vi=a.x; vn=a.y; vdep=a.z; vend=a.w; vb=b.x; vr=b.y; vec4 mv=modelViewMatrix*vec4(position,1.); vd=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float head,count,time,gain,pulseAt,split,skip; varying float vi,vn,vdep,vend,vb,vd,vr;
        void main(){ if(vi>head||vn+.5>count||vn<skip) discard;
          float fail=smoothstep(vdep-9.,vdep-1.,vi);
          vec3 c=mix(vec3(1.,.33,.09),vec3(1.,.66,.34),smoothstep(20.,58.,vi)*vb);
          c=mix(c,vec3(.62,.10,.30),fail);
          c=mix(c,mix(vec3(.10,.55,.50),vec3(.95,.12,.30),step(vdep,900.)),split);
          float l=vb*(.55+.45*smoothstep(0.,12.,vi)); 
          l+=1.6*exp(-pow((vi-head)*.8,2.))*step(head,63.);
          l+=1.8*exp(-pow((vi-pulseAt)*.28,2.));
          l*=smoothstep(1.5,9.,vd)*exp(-vd*.008);
          gl_FragColor=vec4(c*l*gain,1.); }` });
    this.lines = new THREE.LineSegments(geo, mat); this.lines.frustumCulled = false;
  }
}

/** A thick camera-facing ribbon through a list of points, with a bright head. */
export class Ribbon {
  constructor(points, color, width = 0.12) {
    const pos = [], prev = [], next = [], s = [], idx = [];
    points.forEach((p, i) => { const q = points[Math.max(0, i - 1)], n = points[Math.min(points.length - 1, i + 1)];
      for (const e of [-1, 1]) { pos.push(...p); prev.push(...q); next.push(...n); s.push(e, i / (points.length - 1)); }
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('prev', new THREE.Float32BufferAttribute(prev, 3));
    geo.setAttribute('next', new THREE.Float32BufferAttribute(next, 3)); geo.setAttribute('s', new THREE.Float32BufferAttribute(s, 2)); geo.setIndex(idx);
    this.uniforms = { head: { value: 0 }, gain: { value: 1 }, width: { value: width }, color: { value: new THREE.Color(color) }, aspect: { value: 16 / 9 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 prev,next; attribute vec2 s; uniform float width,aspect; varying vec2 vs;
        void main(){ vs=s; mat4 m=projectionMatrix*modelViewMatrix; vec4 p=m*vec4(position,1.),a=m*vec4(prev,1.),b=m*vec4(next,1.);
          vec2 d=(b.xy/b.w-a.xy/a.w)*vec2(aspect,1.); d=normalize(d+1e-6); vec2 n=vec2(-d.y,d.x)/vec2(aspect,1.); p.xy+=n*s.x*width*projectionMatrix[1][1]; gl_Position=p; }`,
      fragmentShader: `uniform float head,gain; uniform vec3 color; varying vec2 vs;
        void main(){ if(vs.y>head) discard; float e=1.-smoothstep(.35,1.,abs(vs.x)); float h=exp(-pow((vs.y-head)*60.,2.)); gl_FragColor=vec4(color*(e*(1.+2.5*h))*gain,1.); }` }));
    this.mesh.frustumCulled = false;
  }
}

/** A floor grid of ages with a horizon fade. */
export function floor() {
  const pts = []; for (let i = 0; i <= 60; i += 5) pts.push(X(i), 0, -40, X(i), 0, 40); for (let z = -40; z <= 40; z += 5) pts.push(X(0), 0, z, X(60), 0, z);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const u = { gain: { value: 1 } };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float d; varying vec3 w; void main(){ w=position; vec4 mv=modelViewMatrix*vec4(position,1.); d=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform float gain; varying float d; varying vec3 w; void main(){ gl_FragColor=vec4(vec3(.30,.20,.22)*gain*exp(-d*.022)*exp(-abs(w.z)*.05),1.); }' }));
  m.frustumCulled = false; return { mesh: m, uniforms: u };
}

/** Drifting embers, so the camera always has something to move past. */
export class Embers {
  constructor(n = 900, box = [90, 40, 70]) {
    const R = rng(21), p = [], s = []; for (let i = 0; i < n; i++) { p.push((R() - 0.5) * box[0], (R() - 0.3) * box[1], (R() - 0.5) * box[2]); s.push(R(), R()); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('s', new THREE.Float32BufferAttribute(s, 2));
    this.uniforms = { time: { value: 0 }, gain: { value: 1 } };
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 s; uniform float time; varying float k; void main(){ vec3 p=position; p.y+=mod(time*(.3+s.x),12.)-6.; p.x+=sin(time*.4+s.y*40.)*.8; vec4 mv=modelViewMatrix*vec4(p,1.); float d=-mv.z; gl_PointSize=clamp((40.+90.*s.x*s.x)/d,1.,26.); k=(.4+.6*sin(time*2.+s.y*60.))*smoothstep(1.,6.,d)*exp(-d*.02)*min(1.,3.*(40.+90.*s.x*s.x)/d/6.); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float gain; varying float k; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.45,.18)*k*gain*exp(-r*r*3.5)*step(r,1.)*.5,1.); }` }));
    this.mesh.frustumCulled = false;
  }
}
