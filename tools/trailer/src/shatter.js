// A pane of glass carrying the "one line" chart. It cracks from the point of impact and flies apart.
import * as THREE from 'three';
import { rng } from './time.js';
export class Pane {
  constructor(texture, W = 16, H = 9, hit = [1.2, 0.4]) {
    const R = rng(5), rings = [0, 0.35, 0.8, 1.45, 2.3, 3.5, 5.2, 7.6, 11], n = 17, P = [];
    rings.forEach((r, i) => { P.push([]); for (let j = 0; j < n; j++) { const a = (j + (i % 2) * 0.5 + (R() - 0.5) * 0.7) / n * 6.2832, q = r * (1 + (R() - 0.5) * 0.25); P[i].push([hit[0] + Math.cos(a) * q * 1.25, hit[1] + Math.sin(a) * q]); } });
    const pos = [], uv = [], c = [], sd = [], bary = [];
    const cl = (p) => [Math.max(-W / 2, Math.min(W / 2, p[0])), Math.max(-H / 2, Math.min(H / 2, p[1]))];
    const tri = (...t) => { t = t.map(cl); const area = Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])); if (area < 1e-3) return;
      const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3], s = [R(), R(), R()];
      t.forEach((p, i) => { pos.push(p[0], p[1], 0); uv.push(p[0] / W + 0.5, p[1] / H + 0.5); c.push(...m); sd.push(...s); bary.push(+(i === 0), +(i === 1), +(i === 2)); }); };
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n; tri(P[i][j], P[i + 1][j], P[i + 1][k]); if (i) tri(P[i][j], P[i + 1][k], P[i][k]); }
    const g = new THREE.BufferGeometry(); const A = (k, v, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, s));
    A('position', pos, 3); A('uv', uv, 2); A('c', c, 2); A('sd', sd, 3); A('bary', bary, 3);
    this.uniforms = { map: { value: texture }, fly: { value: 0 }, crack: { value: 0 }, gain: { value: 1 }, hit: { value: new THREE.Vector2(...hit) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 c; attribute vec3 sd,bary; uniform float fly; uniform vec2 hit; varying vec2 vUv; varying vec3 vb,vn,vv; varying float vr;
        mat3 rot(vec3 a,float t){ a=normalize(a); float s=sin(t),k=cos(t),o=1.-k; return mat3(o*a.x*a.x+k,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+k,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+k); }
        void main(){ vUv=uv; vb=bary; vec2 d=c-hit; float r=length(d); vr=r; float f=max(0.,fly-r*.035); mat3 m=rot(sd-.5,f*(1.5+4.*sd.x));
          vec3 p=vec3(c,0.)+m*vec3(position.xy-c,0.); p+=vec3(d/(r+.3)*(1.2+3.*sd.y),(sd.z*1.5+.25)*7./(1.+r*.25))*f*1.35+vec3(0.,-1.3,0.)*f*f;
          vn=m*vec3(0,0,1); vec4 mv=modelViewMatrix*vec4(p,1.); vn=normalMatrix*vn; vv=mv.xyz; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; uniform float crack,gain,fly; varying vec2 vUv; varying vec3 vb,vn,vv; varying float vr;
        void main(){ vec3 w=fwidth(vb); vec3 e=smoothstep(vec3(0.),w*1.4,vb); float line=1.-min(e.x,min(e.y,e.z)); vec3 n=normalize(vn); float f=abs(dot(n,normalize(vv)));
          vec3 ir=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+f*1.6+vUv.x)); float open=step(vr,crack*12.);
          vec3 c=texture2D(map,vUv).rgb; c+=line*open*(vec3(.75,.78,.9)*.5+ir*.35); c+=ir*pow(1.-f,2.)*.35*min(1.,fly*3.); c+=vec3(.9,.92,1.)*pow(max(0.,1.-abs(f-.82)*14.),2.)*.35*min(1.,fly*3.);
          float near=smoothstep(.4,2.5,-vv.z); gl_FragColor=vec4(c*gain*near,1.); }` }));
    this.mesh.frustumCulled = false;
  }
}
