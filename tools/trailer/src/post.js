import * as THREE from 'three';
const vs = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: `precision highp float; in vec2 vUv; out vec4 col;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false });

/** Bloom, lens dirt-free glow, dispersion at the frame edge, vignette and grain. */
export class Post {
  constructor(renderer, w, h) {
    this.r = renderer; this.w = w; this.h = h;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...o, samples: 4 });
    this.plain = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false });
    this.down = []; this.up = [];
    for (let i = 1; i <= 6; i++) { const s = [Math.ceil(w >> i), Math.ceil(h >> i), { ...o, depthBuffer: false }]; this.down.push(new THREE.WebGLRenderTarget(...s)); this.up.push(new THREE.WebGLRenderTarget(...s)); }
    this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.dn = pass(`uniform sampler2D src; uniform vec2 px; uniform float first;
      void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); vec3 s=texture(src,vUv+vec2(x,y)*px).rgb; if(first>.5){ float l=max(s.r,max(s.g,s.b)); s=min(s,vec3(8.))*smoothstep(.25,1.1,l);} c+=w*s;} col=vec4(c/16.,1.); }`,
      { src: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.upm = pass(`uniform sampler2D src, base; uniform vec2 px;
      void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=w*texture(src,vUv+vec2(x,y)*px).rgb;} col=vec4(texture(base,vUv).rgb+c/16.*.85,1.); }`,
      { src: { value: null }, base: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = pass(`uniform sampler2D src, bloom; uniform float amount, ca, flash, seed, fade, vig, zoom, aspect;
      vec3 tone(vec3 x){ return 1.-exp(-x*1.15); }
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453); }
      void main(){ vec2 d=vUv-.5; float r2=dot(d*vec2(1.,1./aspect*1.2),d); vec2 o=d*ca*r2*4.; vec3 c;
        c.r=texture(src,vUv-o).r; c.g=texture(src,vUv).g; c.b=texture(src,vUv+o).b;
        if(zoom>0.001){ vec3 z=vec3(0); float j=h(gl_FragCoord.xy); for(int i=0;i<10;i++){ z+=texture(src,.5+d*(1.-zoom*(float(i)+j)/10.)).rgb; } c=mix(c,z/10.,.85); }
        c+=texture(bloom,vUv).rgb*amount;
        c*=1.-vig*smoothstep(.14,1.05,dot(d,d)*1.9);
        { float q=length(d*vec2(1.,1./aspect)); c*=1.+flash*3.5; c+=flash*(vec3(1.,.30,.07)*1.5*exp(-q*q*9.)+vec3(1.,.72,.42)*2.6*exp(-q*q*60.)); } c=tone(c); c=mix(c,c*c*(3.-2.*c),.35); c=pow(c,vec3(1./2.2));
        c+=(h(gl_FragCoord.xy)-.5)*.022; col=vec4(c*fade,1.); }`,
      { src: { value: null }, bloom: { value: null }, amount: { value: 0.3 }, ca: { value: 0.01 }, flash: { value: 0 }, seed: { value: 0 }, fade: { value: 1 }, vig: { value: 0.8 }, zoom: { value: 0 }, aspect: { value: w / h } });
  }
  draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  finish(src, look) {
    let s = src;
    this.down.forEach((d, i) => { this.dn.uniforms.src.value = s.texture; this.dn.uniforms.px.value.set(1 / s.width, 1 / s.height); this.dn.uniforms.first.value = i === 0 ? 1 : 0; this.draw(this.dn, d); s = d; });
    let u = this.down[5];
    for (let i = 4; i >= 0; i--) { this.upm.uniforms.src.value = u.texture; this.upm.uniforms.base.value = this.down[i].texture; this.upm.uniforms.px.value.set(1 / u.width, 1 / u.height); this.draw(this.upm, this.up[i]); u = this.up[i]; }
    const f = this.fin.uniforms; f.src.value = src.texture; f.bloom.value = u.texture;
    for (const k in look) f[k].value = look[k];
    this.draw(this.fin, null);
  }
}
