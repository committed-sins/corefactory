// Image pipeline for the normal and high graphics levels: ambient occlusion, sun shafts through the
// broken roof, bloom and film grading. The simple level renders straight to the screen instead.
import * as THREE from 'three';

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (frag, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'varying vec2 v;\n' + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

export class Post {
  constructor(renderer, quality, holes) {
    this.r = renderer; this.q = quality; const u = v => ({ value: v }), H = holes.length;
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, samples: quality > 1 ? 4 : 2 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = [rt(), rt()]; this.mips = Array.from({ length: quality > 1 ? 6 : 5 }, () => rt());
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const N = quality > 1 ? 16 : 9, S = quality > 1 ? 20 : 12;
    this.aoU = { depth: u(this.main.depthTexture), proj: u(new THREE.Vector4()), world: u(new THREE.Matrix4()), eye: u(new THREE.Vector3()), sun: u(new THREE.Vector3(0, 1, 0)), px: u(new THREE.Vector2()), shaft: u(0), holes: u(holes.map(h => new THREE.Vector4(...h))) };
    this.aoM = pass(`uniform sampler2D depth; uniform vec4 proj; uniform mat4 world; uniform vec3 eye,sun; uniform vec2 px; uniform float shaft; uniform vec4 holes[${H}];
      vec3 at(vec2 q){ float d=texture2D(depth,q).r*2.-1.; float z=proj.w/(d+proj.z); return vec3((q*2.-1.)*proj.xy*z,-z); }
      float open(vec3 p){ // does sunlight reach p through roof holes, skylights, windows or the gate?
        if(abs(p.x)>24.||abs(p.z)>16.||p.y>10.4) return 0.;
        vec3 q=p+sun*((10.4-p.y)/sun.y);
        if(abs(q.x)<24.&&abs(q.z)<16.){ float a=(q.z>-8.&&q.z<-4.)||(q.z>4.&&q.z<8.)?.55*step(.12,fract(q.x)):0.; for(int i=0;i<${H};i++){ vec4 b=holes[i]; if(q.x>b.x&&q.x<b.y&&q.z>b.z&&q.z<b.w) a=1.; } return a; }
        vec2 t=(sign(sun.xz)*vec2(24.,16.)-p.xz)/(sun.xz+1e-5); float k=min(t.x,t.y); q=p+sun*k; float along=t.x<t.y?q.z:q.x;
        if(t.y<t.x&&sun.z>0.&&abs(q.x)<6.&&q.y<6.) return 1.; return q.y>3.4&&q.y<6.9?.6*step(.1,fract(along)):0.; }
      void main(){
        vec3 P=at(v); float rnd=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), ao=1.;
        if(P.z>-90.){
          vec3 a=at(v+vec2(px.x,0.))-P,b=P-at(v-vec2(px.x,0.)),c=at(v+vec2(0.,px.y))-P,d=P-at(v-vec2(0.,px.y));
          vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)); float R=.85,sum=0.,sr=min(.16,R*.5/(proj.y*-P.z));
          for(int i=0;i<${N};i++){ float k=(float(i)+rnd)/${N}.,g=(float(i)*2.39996+rnd*6.2831); vec3 w=at(v+vec2(cos(g)*proj.y/proj.x,sin(g))*k*sr)-P; float vv=dot(w,w),vn=dot(w,n)-.012-.0016*-P.z; float f=max(R*R-vv,0.); sum+=f*f*f*max(vn/(vv+.02),0.); }
          ao=max(0.,1.-sum*4.6/(R*R*R*R*R*R*${N}.)); ao=mix(ao,1.,smoothstep(40.,90.,-P.z));
        }
        float s=0.; if(shaft>.001){ vec3 dir=(world*vec4(P,0.)).xyz; float len=length(dir); dir/=len; float far=min(len,46.); for(int i=0;i<${S};i++) s+=open(eye+dir*far*(float(i)+rnd)/${S}.); float c=dot(dir,sun); s*=far/${S}.*(.35+.9*pow(max(c,0.),3.)); s/=1.+s*.11; }
        gl_FragColor=vec4(ao,s,-P.z,1.);
      }`, this.aoU);
    this.blurU = { t: u(null), d: u(new THREE.Vector2()) };
    this.blurM = pass(`uniform sampler2D t; uniform vec2 d; void main(){ vec4 c=texture2D(t,v); vec2 s=c.rg*.24; float w=.24; for(int i=1;i<4;i++) for(int k=-1;k<2;k+=2){ vec4 q=texture2D(t,v+d*float(i*k)); float g=(.2-.04*float(i))*exp(-abs(q.b-c.b)*6./(.4+c.b*.12)); s+=q.rg*g; w+=g; } gl_FragColor=vec4(s/w,c.b,1.); }`, this.blurU);
    this.downU = { t: u(null), px: u(new THREE.Vector2()), first: u(0) };
    this.downM = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; vec3 g(vec2 o){ vec3 c=min(texture2D(t,v+o*px).rgb,vec3(24.)); return c/(1.+first*max(c.r,max(c.g,c.b))*.25); }
      void main(){ vec3 c=g(vec2(0.))*.25+(g(vec2(1.,1.))+g(vec2(-1.,1.))+g(vec2(1.,-1.))+g(vec2(-1.,-1.)))*.125+(g(vec2(2.,0.))+g(vec2(-2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.2,l); } gl_FragColor=vec4(c,1.); }`, this.downU);
    this.upM = pass(`uniform sampler2D t; uniform vec2 px; vec3 g(float x,float y){ return texture2D(t,v+vec2(x,y)*px).rgb; } void main(){ gl_FragColor=vec4((g(0.,0.)*4.+(g(1.,0.)+g(-1.,0.)+g(0.,1.)+g(0.,-1.))*2.+g(1.,1.)+g(-1.,1.)+g(1.,-1.)+g(-1.,-1.))/16.*.85,1.); }`, { t: u(null), px: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.outU = { col: u(this.main.texture), ao: u(this.ao[0].texture), bloom: u(this.mips[0].texture), shaftCol: u(new THREE.Color()), time: u(0) };
    this.outM = pass(`uniform sampler2D col,ao,bloom; uniform vec3 shaftCol; uniform float time;
      void main(){ vec3 c=texture2D(col,v).rgb; vec4 a=texture2D(ao,v); c*=mix(vec3(1.),vec3(a.r)*vec3(.98,.99,1.)+vec3(.02,.01,0.),.92); c+=a.g*shaftCol+texture2D(bloom,v).rgb*.34;
        vec2 q=v-.5; c*=1.-dot(q,q)*.55; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,.93),0.); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453); gl_FragColor.rgb+=(g-.5)*.022; }`, this.outU);
  }
  size(w, h) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.main.setSize(w, h); const a = w >> 1, b = h >> 1; for (const t of this.ao) t.setSize(a, b); this.mips.forEach((t, k) => t.setSize(Math.max(2, w >> (k + 1)), Math.max(2, h >> (k + 1)))); this.aoU.px.value.set(1 / w, 1 / h);
  }
  draw(mat, to) { this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  // light: { dir, color, shaft }
  render(scene, cam, light, time) {
    const r = this.r, p = cam.projectionMatrix.elements, A = this.aoU;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); const auto = r.shadowMap.needsUpdate; r.shadowMap.needsUpdate = false;
    // depth d in clip space: z = p14 / (d + p10) with the signs folded in
    A.proj.value.set(1 / p[0], 1 / p[5], p[10], p[14]); A.world.value.copy(cam.matrixWorld); A.eye.value.copy(cam.position); A.sun.value.copy(light.dir); A.shaft.value = light.shaft;
    this.draw(this.aoM, this.ao[0]); const w = this.ao[0].width, h = this.ao[0].height;
    this.blurU.t.value = this.ao[0].texture; this.blurU.d.value.set(1 / w, 0); this.draw(this.blurM, this.ao[1]); this.blurU.t.value = this.ao[1].texture; this.blurU.d.value.set(0, 1 / h); this.draw(this.blurM, this.ao[0]);
    let src = this.main; this.mips.forEach((m, k) => { this.downU.t.value = src.texture; this.downU.px.value.set(1 / src.width, 1 / src.height); this.downU.first.value = k ? 0 : 1; this.draw(this.downM, m); src = m; });
    const U = this.upM.uniforms; for (let k = this.mips.length - 1; k > 0; k--) { const m = this.mips[k]; U.t.value = m.texture; U.px.value.set(1 / m.width, 1 / m.height); this.draw(this.upM, this.mips[k - 1]); }
    this.outU.shaftCol.value.copy(light.color).multiplyScalar(light.shaft); this.outU.time.value = time; this.draw(this.outM, null); r.shadowMap.needsUpdate = auto;
  }
}
