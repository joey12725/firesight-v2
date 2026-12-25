// The crystal ball: analytic glass sphere on a brass stand over a dark polished table.
// Inside, a refracted plane shows a texture (the futures), wrapped in slow ember smoke.
import * as THREE from 'three';

const frag = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 col;
uniform float time, aspect, glow, smoke, reveal, dist, camY, camX, look, fade;
uniform sampler2D inner;
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return .55*noise(p)+.28*noise(p*2.1+3.1)+.14*noise(p*4.3+7.7); }
float box(vec2 p, vec2 c, vec2 h, float s){ vec2 d=abs(p-c)-h; return (1.-smoothstep(0.,s,d.x))*(1.-smoothstep(0.,s,d.y)); }
// A dark studio: two tall softboxes, a low warm horizon, a violet wash from the left.
vec3 env(vec3 d){
  float az=atan(d.x,-d.z), el=d.y;
  vec3 c=vec3(.006,.005,.007);
  c+=vec3(.20,.08,.17)*.22*exp(-pow((az+1.5)*.9,2.))*exp(-pow((el-.35)*2.4,2.));
  c+=vec3(1.,.93,.86)*1.9*box(vec2(az,el),vec2(-2.25,.42),vec2(.20,.32),.10)*(.25+.75*reveal);
  c+=vec3(.72,.82,1.)*1.1*box(vec2(az,el),vec2(2.35,.30),vec2(.10,.42),.08)*reveal;
  c+=vec3(1.,.36,.12)*.030*exp(-pow(el*3.2,2.))*glow*exp(-pow(az*1.1,2.));
  return c;
}
float sdTorus(vec3 p, vec2 t){ return length(vec2(length(p.xz)-t.x,p.y))-t.y; }
float stand(vec3 p){
  float r=length(p.xz);
  float a=sdTorus(p-vec3(0,-.86,0),vec2(.56,.050));
  // A waisted pedestal: radius follows the height.
  float h=clamp((p.y+1.46)/.60,0.,1.);
  float R=.50+.30*pow(1.-h,3.)+.05*pow(h,6.);
  float b=max(abs(p.y+1.16)-.30, r-R)*.6;
  float c=sdTorus(p-vec3(0,-1.42,0),vec2(.80,.045));
  float d=sdTorus(p-vec3(0,-1.10,0),vec2(.515,.022));
  return min(min(a,b),min(c,d));
}
const float FLOOR=-1.47;
bool march(vec3 ro, vec3 rd, out vec3 p){
  // Only the slab the stand lives in.
  float t0=(-.78-ro.y)/rd.y, t1=(FLOOR-ro.y)/rd.y; if(t0>t1){float s=t0;t0=t1;t1=s;} t0=max(t0,0.); if(t1<0.) return false;
  float b=dot(ro.xz,rd.xz), a=dot(rd.xz,rd.xz), c=dot(ro.xz,ro.xz)-.95*.95; float q=b*b-a*c; if(q<0.) return false;
  t0=max(t0,(-b-sqrt(q))/a); t1=min(t1,(-b+sqrt(q))/a);
  float t=t0; for(int i=0;i<56;i++){ p=ro+rd*t; float d=stand(p); if(d<.0015) return true; t+=d; if(t>t1) break; } return false;
}
vec3 metal(vec3 p, vec3 rd){
  vec2 e=vec2(.002,0); vec3 n=normalize(vec3(stand(p+e.xyy)-stand(p-e.xyy),stand(p+e.yxy)-stand(p-e.yxy),stand(p+e.yyx)-stand(p-e.yyx)));
  vec3 r=reflect(rd,n); float f=pow(1.-max(dot(n,-rd),0.),4.);
  vec3 tint=vec3(.86,.55,.32);
  vec3 c=env(r)*mix(tint,vec3(1),f)*1.0;
  float up=max(n.y*.6+.4,0.); float near=exp(-2.6*max(-.80-p.y,0.));
  c+=tint*vec3(1.,.42,.14)*glow*.55*up*near;
  c+=tint*.012;
  return c;
}
vec3 inside(vec3 p, vec3 d, float len, float jit){
  // Smoke.
  vec3 acc=vec3(0); float tr=1.; const int N=14; float s=len/float(N);
  for(int i=0;i<N;i++){
    vec3 q=p+d*s*(float(i)+jit); float r=length(q);
    float a=time*.22+q.y*1.1; vec3 w=vec3(q.x*cos(a)-q.z*sin(a),q.y,q.x*sin(a)+q.z*cos(a));
    float n=fbm(w*2.1+vec3(0,-time*.16,0)+1.3*noise(w*1.6+time*.1));
    float den=smoothstep(.44,.80,n)*(1.-smoothstep(.72,.99,r))*smoke;
    vec3 c=mix(vec3(.34,.12,.34),vec3(1.,.36,.10),smoothstep(.95,.1,r));
    acc+=tr*den*c*s*(.50+1.9*glow*exp(-r*r*4.2)); tr*=1.-den*s*1.0;
    acc+=tr*vec3(1.,.42,.14)*glow*.42*exp(-r*r*8.)*s;
  }
  return acc;
}
vec3 screen(vec3 p, vec3 d){
  if(abs(d.z)<.05) return vec3(0); float t=-p.z/d.z; if(t<0.) return vec3(0); vec3 q=p+d*t;
  vec2 uv=q.xy/1.72+.5; if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return vec3(0);
  float m=1.-smoothstep(.70,.97,length(q.xy)); return texture(inner,uv).rgb*m;
}
vec3 glass(vec3 ro, vec3 rd, float t, float jit){
  vec3 p=ro+rd*t, n=normalize(p); float f=.035+.965*pow(1.-max(dot(n,-rd),0.),5.);
  vec3 c=env(reflect(rd,n))*f*1.0;
  // A faint second image of the softboxes in the back surface.
  vec3 r1=refract(rd,n,1./1.45); float len=-2.*dot(p,r1);
  vec3 pr=p; 
  vec3 s; s.r=screen(p,refract(rd,n,1./1.435)).r; s.g=screen(p,r1).g; s.b=screen(p,refract(rd,n,1./1.468)).b;
  vec3 x=p+r1*len; vec3 nx=-normalize(x); vec3 r2=refract(r1,nx,1.45); 
  vec3 back = dot(r2,r2)<.01? vec3(0): env(r2)*.55;
  back += env(reflect(r1,nx))*.10;
  c+=(1.-f)*(inside(p,r1,len,jit)+s*1.35+back*.30);
  // Iridescent rim, like cut crystal.
  float rim=pow(1.-max(dot(n,-rd),0.),3.2); vec3 ir=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+n.y*.55+n.x*.35+.15));
  c+=rim*ir*vec3(.55,.42,.60)*.17*reveal*(.35+.65*smoothstep(-.6,.9,n.y));
  c+=rim*vec3(1.,.40,.13)*.42*glow*smoothstep(.5,-1.,n.y);
  return c;
}
float sph(vec3 ro, vec3 rd){ float b=dot(ro,rd), c=dot(ro,ro)-1.; float h=b*b-c; return h<0.?-1.:-b-sqrt(h); }
vec3 shade(vec3 ro, vec3 rd, float jit, bool full){
  float t=sph(ro,rd); vec3 p;
  if(t>0.){ if(full) return glass(ro,rd,t,jit);
    vec3 q=ro+rd*t; float e=pow(1.-max(dot(normalize(q),-rd),0.),2.); return vec3(1.,.40,.13)*glow*(.28+.4*e)+env(reflect(rd,normalize(q)))*.1; }
  if(march(ro,rd,p)) return metal(p,rd);
  return env(rd);
}
void main(){
  vec2 uv=(vUv*2.-1.)*vec2(aspect,1.);
  vec3 ro=vec3(camX,camY,dist); vec3 fw=normalize(vec3(0,look,0)-ro), rt=normalize(cross(fw,vec3(0,1,0))), up=cross(rt,fw);
  vec3 rd=normalize(fw*2.35+rt*uv.x+up*uv.y);
  float jit=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  vec3 c; float ts=sph(ro,rd); vec3 p;
  if(ts>0.) c=glass(ro,rd,ts,jit);
  else if(march(ro,rd,p)) c=metal(p,rd);
  else if(rd.y<0. ){
    float t=(FLOOR-ro.y)/rd.y; p=ro+rd*t; float r=length(p.xz);
    float w=noise(vec3(p.xz*vec2(3.,60.),1.))*.004; vec3 rr=normalize(vec3(rd.x,-rd.y,rd.z)+vec3(0,0,w));
    float f=.06+.7*pow(1.-max(-rd.y,0.),5.);
    c=shade(p,rr,jit,false)*f;
    c+=vec3(1.,.38,.12)*glow*(.085*exp(-r*r*.30)+.05*exp(-pow((r-1.15)*3.,2.)));
    c*=1.-.75*smoothstep(1.,.75,r)*1.;
    c*=exp(-max(t-dist,0.)*.32); c+=env(vec3(rd.x,.0,rd.z))*.45*(1.-exp(-max(t-dist,0.)*.16));
  } else c=env(rd)*.45;
  // Halo.
  float d2=length(cross(rd,-ro)); c+=vec3(1.,.36,.12)*glow*.05*exp(-max(d2-1.,0.)*2.2);
  col=vec4(c*fade,1.);
}`;

export class Ball {
  constructor(innerTexture) {
    this.uniforms = Object.fromEntries(['time', 'aspect', 'glow', 'smoke', 'reveal', 'dist', 'camY', 'camX', 'look', 'fade'].map((k) => [k, { value: 0 }]));
    this.uniforms.inner = { value: innerTexture };
    const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, fragmentShader: frag, depthTest: false,
      vertexShader: 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }' });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    this.camera = new THREE.Camera();
  }
  set(v) { for (const k in v) this.uniforms[k].value = v[k]; }
}
