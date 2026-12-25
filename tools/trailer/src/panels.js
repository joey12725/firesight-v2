import * as THREE from 'three';
/** Footage of the real app on a lit slab. `file(k)` names the frame at progress k. */
export class Panel {
  constructor(name, n, ar, w) {
    this.name = name; this.n = n; this.tex = new THREE.Texture(); this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.anisotropy = 8; this.want = -1;
    this.uniforms = { map: { value: this.tex }, gain: { value: 1 }, ar: { value: ar }, sweep: { value: -1 }, crop: { value: new THREE.Vector2(1, 1) }, alpha: { value: 1 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / ar), new THREE.ShaderMaterial({ uniforms: this.uniforms, transparent: true, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D map; uniform float gain,ar,sweep,alpha; uniform vec2 crop; varying vec2 vUv;
        void main(){ vec2 p=(vUv-.5)*vec2(ar,1.), h=vec2(ar,1.)*.5; float r=.022; vec2 q=abs(p)-h+r; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r; float aa=fwidth(d);
          vec2 u=(vUv-.5)*(1.+vec2(.05/ar,.05))+.5; vec3 c=vec3(.0068,.006,.0052); if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) c=pow(texture2D(map,vec2(u.x*crop.x,1.-(1.-u.y)*crop.y)).rgb,vec3(2.2))*1.45;
          float e=smoothstep(-.0035-aa,-.0035,d); c+=e*mix(vec3(.35,.16,.08),vec3(1.,.7,.5),smoothstep(.2,1.,vUv.y))*.9;
          c+=vec3(1.,.55,.3)*.5*exp(-pow((vUv.x+vUv.y*.25-sweep)*9.,2.));
          gl_FragColor=vec4(c*gain,(1.-smoothstep(-aa,0.,d))*alpha); }` }));
  }
  async frame(k) {
    const i = Math.min(this.n - 1, Math.max(0, Math.round(k * (this.n - 1)))); if (i === this.want) return; this.want = i;
    const blob = await (await fetch(`data/cap/${this.name}/${String(i).padStart(3, '0')}.jpg`)).blob(); const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY' });
    this.tex.image?.close?.(); if (this.tex.image && (this.tex.image.width !== bmp.width || this.tex.image.height !== bmp.height)) this.tex.dispose(); this.tex.flipY = false; this.tex.image = bmp; this.tex.needsUpdate = true;
  }
}

/** The corridor of controls: every setting in the engine's schema, as a slider you fly past. */
export class Corridor {
  constructor(list, groups) {
    const order = groups.flatMap((g, gi) => list.filter((p) => groups[gi].match.includes(p.g)).map((p) => ({ ...p, gi })));
    this.count = order.length; this.group = new THREE.Group(); this.uniforms = { time: { value: 0 }, lit: { value: -1 }, gain: { value: 1 }, all: { value: 0 }, wall: { value: 0 }, wallZ: { value: 0 } };
    const ROWS = 7, cols = Math.ceil(order.length / (ROWS * 2)); this.cols = cols; this.span = []; const TW = 4.6, TH = 1.15;
    for (let m = 0; m * 256 < order.length; m++) {
      const part = order.slice(m * 256, m * 256 + 256), cv = document.createElement('canvas'); cv.width = 4096; cv.height = 4096; const g = cv.getContext('2d'); g.textBaseline = 'middle';
      const pos = [], uv = [], q = [], w = [], idx = [];
      part.forEach((p, i) => { const n = m * 256 + i, cx = (i % 8) * 512, cy = Math.floor(i / 8) * 128;
        g.fillStyle = '#fff'; g.font = '500 31px Geist'; g.textAlign = 'left'; let l = p.l; const room = p.v ? 440 - g.measureText(p.v).width : 455; while (g.measureText(l).width > room && l.length > 6) l = l.slice(0, -2); if (l !== p.l) l = l.trimEnd() + '…'; g.fillText(l, cx + 26, cy + 42);
        g.fillStyle = '#ffb48a'; g.font = '500 29px GeistMono'; g.textAlign = 'right'; g.fillText(p.v, cx + 486, cy + 42);
        const col = Math.floor(n / (ROWS * 2)), side = n % 2 ? 1 : -1, row = Math.floor((n % (ROWS * 2)) / 2); (this.span[p.gi] ??= [col, col])[1] = col;
        const a = (row - (ROWS - 1) / 2) * 0.27, R = 8.0, c = new THREE.Vector3(side * R * Math.cos(a), R * Math.sin(a) * 1.12, -col * 5);
        const yaw = -side * 0.62, X = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), Yv = new THREE.Vector3(-side * Math.sin(a) * 0.5, 1, 0).normalize(); const b = pos.length / 3;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = c.clone().addScaledVector(X, sx * TW / 2).addScaledVector(Yv, sy * TH / 2); pos.push(v.x, v.y, v.z); uv.push((cx + (sx + 1) * 256) / 4096, 1 - (cy + (1 - sy) * 64) / 4096); w.push((n % 14 - 6.5) * 4.78 + sx * TW / 2, (15 - Math.floor(n / 14)) * 1.34 + sy * TH / 2); q.push((sx + 1) / 2, (sy + 1) / 2, p.gi, (n * 0.618) % 1); }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
      const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); geo.setAttribute('w', new THREE.Float32BufferAttribute(w, 2)); geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, map: { value: tex } }, transparent: true, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        vertexShader: 'attribute vec4 q; attribute vec2 w; uniform float wall,wallZ; varying vec4 vq; varying vec2 vUv; varying float d,vm; void main(){ vq=q; vUv=uv; float k=clamp(wall*1.7-q.w*.7,0.,1.); k=k*k*(3.-2.*k); vec4 mv=modelViewMatrix*vec4(mix(position,vec3(w,wallZ),k),1.); d=mix(-mv.z,8.,k); vm=1.-k; gl_Position=projectionMatrix*mv; }',
        fragmentShader: `varying float vm; uniform sampler2D map; uniform float time,lit,gain,all; varying vec4 vq; varying vec2 vUv; varying float d;
          void main(){ vec2 p=vq.xy*vec2(4.,1.); float on=max(all,1.-min(1.,abs(vq.z-lit))); 
            vec2 h=abs(p-vec2(2.,.5))-vec2(1.94,.44)+.09; float b=length(max(h,0.))+min(max(h.x,h.y),0.)-.09; float w=fwidth(b)+.004; 
            vec3 c=texture2D(map,vUv).rgb*(.42+.9*on); c+=vec3(.045,.028,.026)*(1.-smoothstep(0.,w,b))*(1.+1.5*on); c+=mix(vec3(.16,.12,.13),vec3(.9,.36,.13),on)*(1.-smoothstep(0.,w,abs(b)));
            float k=.5+.42*sin(time*(1.1+vq.w*1.7)+vq.w*40.); float x=(p.x-.22)/3.56; float in_=step(0.,x)*step(x,1.); float ty=abs(p.y-.27);
            c+=in_*(1.-smoothstep(.012,.022,ty))*mix(vec3(.20),vec3(1.,.38,.11)*(.5+1.1*on),step(x,k)); float r=length(vec2((x-k)*3.56,p.y-.27)); c+=(1.-smoothstep(.055,.07,r))*mix(vec3(.6,.55,.52),vec3(1.6,1.2,.9),on);
            vec2 sc=(gl_FragCoord.xy/vec2(1920.,1080.)-vec2(.5,.49))/vec2(.30,.155); float hole=smoothstep(.75,1.35,length(sc*sc)*.85+.15); c*=mix(.10,1.,hole);
            gl_FragColor=vec4(c*gain*smoothstep(1.2,5.,d)*exp(-max(d-8.,0.)*.033),1.); }` }));
      mesh.frustumCulled = false; this.group.add(mesh);
    }
  }
}

/** One demo household as a card: its own fan of outcomes, and its own odds. */
export function householdCard(h) {
  const c = document.createElement('canvas'); c.width = 720; c.height = 1040; const g = c.getContext('2d'); g.fillStyle = '#17120f'; g.fillRect(0, 0, 720, 1040);
  const y = (v) => 560 - Math.asinh(Math.max(0, v) / 800) * 92, n = h.ages.filter((a) => a <= 92).length, x = (i) => 60 + i * 600 / (n - 1);
  g.globalCompositeOperation = 'lighter';
  for (const [a, b, al] of [[2, 6, 0.16], [3, 5, 0.3]]) { g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(x(i), y(h.values[b][i])); for (let i = n - 1; i >= 0; i--) g.lineTo(x(i), y(h.values[a][i])); g.fillStyle = `rgba(230,84,28,${al})`; g.fill(); }
  g.lineWidth = 1.5; g.globalAlpha = 0.4; h.samples.forEach((s) => { g.beginPath(); s.slice(0, n).forEach((v, i) => g.lineTo(x(i), y(v))); g.strokeStyle = '#ff9a62'; g.stroke(); });
  g.globalAlpha = 1; g.lineWidth = 6; g.beginPath(); for (let i = 0; i < n; i++) g.lineTo(x(i), y(h.values[4][i])); g.strokeStyle = '#ffd3b4'; g.stroke(); g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fbf3ec'; g.font = '600 50px Geist'; g.fillText(h.name.length > 20 ? h.name : h.name, 60, 100); g.fillStyle = '#c0b0a5'; g.font = '400 38px Geist'; g.fillText(h.city, 60, 154);
  g.fillStyle = '#ff8a4c'; g.font = '700 190px Geist'; const t = String(h.odds); g.fillText(t, 50, 780); const w = g.measureText(t).width; g.fillStyle = '#fbf3ec'; g.font = '600 54px Geist'; g.fillText('in 100', 72 + w, 780);
  g.fillStyle = '#c0b0a5'; g.font = '400 38px Geist'; g.fillText('lives where the plan holds', 60, 846); g.fillStyle = '#fbf3ec'; g.font = '600 44px Geist'; g.fillText(`Work optional at ${Math.round(h.age)}`, 60, 950);
  return c;
}
