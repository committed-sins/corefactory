// Weathered PBR materials. Small tileable textures carry the pattern; a shared shader layer adds
// what makes surfaces look used: chipped edges, rust, drips, grime, fine grain, puddles and wetness.
import * as THREE from 'three';
import { fbm, hash, lerp, smooth, clamp } from './gfx.js';

const wrap = (data, size, srgb) => {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
};
function normals(hgt, size, bump) {
  const nrm = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = (y * size + x) * 4;
    const dx = (hgt[y * size + ((x + 1) % size)] - hgt[y * size + ((x + size - 1) % size)]) * bump;
    const dy = (hgt[((y + 1) % size) * size + x] - hgt[((y + size - 1) % size) * size + x]) * bump;
    const l = 1 / Math.hypot(dx, dy, 1);
    nrm[p] = (-dx * l * 0.5 + 0.5) * 255; nrm[p + 1] = (-dy * l * 0.5 + 0.5) * 255; nrm[p + 2] = (l * 0.5 + 0.5) * 255; nrm[p + 3] = 255;
  }
  return wrap(nrm, size);
}
// fn(u, v, out) writes [height, r, g, b, roughness]; colours are sRGB 0..255. metres: size of one repeat.
function surface(size, bump, metres, fn) {
  const col = new Uint8ClampedArray(size * size * 4), rough = new Uint8ClampedArray(size * size * 4), hgt = new Float32Array(size * size), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x, p = k * 4; fn(x / size, y / size, o);
    hgt[k] = o[0]; col[p] = o[1]; col[p + 1] = o[2]; col[p + 2] = o[3]; col[p + 3] = 255; rough[p] = rough[p + 2] = rough[p + 3] = 255; rough[p + 1] = o[4] * 255;
  }
  const s = { map: wrap(col, size, true), normalMap: normals(hgt, size, bump), roughnessMap: wrap(rough, size) };
  for (const k in s) s[k].repeat.setScalar(4 / metres); // geometry UVs are metres / 4
  return s;
}

export const weather = { wet: { value: 0 }, dry: { value: 0 }, holes: { value: [] } }; // shared by all materials
// How far each restoration has come, 0..1. The work sweeps through the hall from west to east.
export const mend = { roof: { value: 0 }, windows: { value: 0 }, walls: { value: 0 }, floor: { value: 0 }, fresh: { value: 2 }, none: { value: 0 } };

// Four independent noises in one texture, contrast-stretched to use the full range.
function noiseTextures() {
  const S = 256, d = new Uint8ClampedArray(S * S * 4), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, k = y * S + x; for (let c = 0; c < 4; c++) d[k * 4 + c] = clamp((fbm(u, v, [6, 9, 14, 5][c], 5, 100 + c * 17) - 0.5) * 2 + 0.5, 0, 1) * 255;
    h[k] = fbm(u, v, 40, 3, 9) + 0.6 * fbm(u, v, 12, 3, 15);
  }
  return { noiseT: { value: wrap(d, S) }, noiseN: { value: normals(h, S, 3.4) } };
}

// p: rust threshold (1 = none), chips 0..1, grime 0..1, detail (fine normal strength), drip 0..1, zoom, pool (puddles), soak (gets wet in rain)
function age(mat, noise, lite, p) {
  p = { rust: 1.2, chips: 0, grime: 0.4, detail: 0.35, drip: 0, zoom: 1, pool: false, soak: false, shine: 0.45, mend: 'none', ...p };
  const f = v => Number(v).toFixed(3);
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, noise, weather, { mend: mend[p.mend] });
    s.vertexShader = 'attribute vec4 rim; varying vec4 vRim; varying vec2 vN; varying vec3 vW; varying float vUp;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vRim=rim; vN=uv*${f(p.zoom)}; vec4 wq=vec4(position,1.); vec3 wn=normal;
      #ifdef USE_INSTANCING
        wq=instanceMatrix*wq; wn=mat3(instanceMatrix)*wn; vec2 io=fract(instanceMatrix[3].xz*vec2(.137,.219)); vN+=io; vMapUv+=io; vNormalMapUv+=io; vRoughnessMapUv+=io;
      #endif
      vW=(modelMatrix*wq).xyz; vUp=normalize(mat3(modelMatrix)*wn).y;`);
    s.fragmentShader = `uniform sampler2D noiseT,noiseN; uniform float wet,dry,mend; varying vec4 vRim; varying vec2 vN; varying vec3 vW; varying float vUp; float pool=0.,fx=0.;
      ${p.pool ? `uniform vec4 holes[${weather.holes.value.length}];` : ''}
      ` + s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec4 n1=texture2D(noiseT,vN*.41), n2=texture2D(noiseT,vN*2.3+.3), n3=${lite ? 'n2.gbar' : 'texture2D(noiseT,vN*9.7+.7)'};
      float rd=min(vRim.z-abs(vRim.x),vRim.w-abs(vRim.y))*${f(p.zoom)}, edge=vRim.z>0.?exp(-max(rd,0.)*52.):0.;
      if(mend>0.) fx=clamp((mend*1.2-(vW.x+24.8)/49.6)/.12+(n1.r-.5)*.7*(1.-step(1.,mend)),0.,1.)*step(max(abs(vW.x)-25.2,abs(vW.z)-17.2),0.); if(mend>1.5) fx=1.;
      float old=1.-fx, grime=old*smoothstep(.3,.85,n1.g*.55+n2.b*.5); vec3 dc=diffuseColor.rgb;
      dc*=mix((.8+.4*n3.r)*(.82+.36*n1.a),.94+.1*n3.r,fx); dc=mix(dc,dc*vec3(.42,.38,.33)+vec3(.012,.01,.008),grime*${f(p.grime)});
      ${p.drip ? `float dr=texture2D(noiseT,vec2(vN.x*5.,vN.y*.32)).b; dr=smoothstep(.56,.86,dr*.75+n1.r*.35)*(1.-abs(vUp)); dc=mix(dc,vec3(.13,.062,.03),dr*old*${f(p.drip)});` : ''}
      ${p.chips ? `float chip=smoothstep(.64,.7,edge*.3+n2.r*.34+n3.g*.3+n1.b*.1)*old*${f(p.chips)}; dc=mix(dc,vec3(.33,.32,.30)*(.7+.5*n3.b),chip); roughnessFactor=mix(roughnessFactor,.42,chip); metalnessFactor=mix(metalnessFactor,.85,chip);` : ''}
      ${p.rust < 1.1 ? `float ru=smoothstep(${f(p.rust)},${f(p.rust + 0.16)},n1.r*.52+n2.g*.3+n3.b*.18+edge*.1)*old; dc=mix(dc,mix(vec3(.052,.024,.015),vec3(.25,.098,.036),n3.g*.6+n2.a*.45),ru*.94); roughnessFactor=mix(roughnessFactor,.96,ru); metalnessFactor*=1.-ru;` : ''}
      ${p.paint ? `float brown=step(vColor.b*2.,vColor.r)*step(vColor.r,.3); dc=mix(dc,vec3(.062,.135,.122)*(.9+.2*n3.r),fx*brown);` : ''}
      ${p.pool ? `dc=mix(dc,vec3(.105,.117,.117)*(.94+.1*n1.r)*(.97+.06*n3.g),fx*.86); roughnessFactor=mix(roughnessFactor,.34,fx);` : ''}
      roughnessFactor=clamp(roughnessFactor+(n3.a-.5)*mix(.22,.05,fx)+grime*.12,.05,1.);
      ${p.pool ? `if(vUp>.8){ float hp=0.; for(int i=0;i<${weather.holes.value.length};i++){ vec4 b=holes[i]; vec2 q=max(max(b.xz-vW.xz,vW.xz-b.yw),0.); hp=max(hp,1.-length(q)/5.); } float pn=texture2D(noiseT,vW.xz*.045).a*.7+texture2D(noiseT,vW.xz*.21).r*.3;
        float damp=smoothstep(.62,.8,pn+hp*.32)*(1.-dry)*old; pool=smoothstep(.8+dry*.4,.84+dry*.4,pn+hp*.3)*(1.-smoothstep(.0,.3,fx)); dc*=mix(1.,.5,damp); roughnessFactor=mix(roughnessFactor,.3,damp*.6); roughnessFactor=mix(roughnessFactor,.045,pool); }` : ''}
      ${p.soak ? `float open=wet*step(1.,max(abs(vW.x)-23.6,abs(vW.z)-15.6)+1.); dc*=1.-.42*open; roughnessFactor=mix(roughnessFactor,roughnessFactor*${f(p.shine)},open*(.4+.6*max(vUp,0.)));` : ''}
      diffuseColor.rgb=dc;`).replace('#include <normal_fragment_maps>', `${lite ? '' : `
      #ifdef USE_NORMALMAP_TANGENTSPACE
        vec2 dn=(texture2D(noiseN,vN*6.3).xy*2.-1.)*${f(p.detail)};
      #endif`}
      vec3 flatN=normal;
      #include <normal_fragment_maps>
      ${lite ? '' : `
      #ifdef USE_NORMALMAP_TANGENTSPACE
        normal=normalize(normal+tbn[0]*dn.x+tbn[1]*dn.y);
      #endif`}
      normal=normalize(mix(normal,flatN,max(pool,fx*${p.pool ? ".96" : ".25"})));`);
  };
  mat.customProgramCacheKey = () => JSON.stringify({ ...p, mend: 0 }) + lite;
  return mat;
}

export function makeMaterials(quality, holes) {
  weather.holes.value = holes.map(h => new THREE.Vector4(...h));
  const lite = quality === 0, noise = noiseTextures();
  const std = (s, extra, p) => age(new THREE.MeshStandardMaterial({ ...s, roughness: 1, metalness: 0, vertexColors: true, ...extra }), noise, lite, p);
  const concrete = surface(512, 2.2, 4, (u, v, o) => { // cast slabs with hairline cracks and exposed gravel
    const n = fbm(u, v, 6, 5, 11), stain = fbm(u, v, 3, 3, 40), fine = fbm(u, v, 128, 2, 5), pit = smooth(0.74, 0.8, fbm(u, v, 110, 2, 23));
    const crack = Math.abs(fbm(u, v, 3, 6, 77) - 0.5) < 0.003 && fbm(u, v, 4, 2, 19) > 0.5 ? 1 : 0, seam = u % 0.5 < 0.004 || v % 0.5 < 0.004 ? 1 : 0;
    const c = 112 + n * 40 + fine * 26 - stain * 58 - crack * 44 - seam * 50 - pit * 14;
    o[0] = n * 0.3 + fine * 0.22 - crack - seam - pit * 0.25; o[1] = c * 1.01; o[2] = c * 0.985; o[3] = c * 0.94; o[4] = 0.6 + stain * 0.4;
  });
  const brick = surface(512, 3.4, 2, (u, v, o) => { // 25 x 8 cm bricks in running bond
    const rows = 24, cols = 8, r = Math.floor(v * rows), uu = u * cols + (r % 2) * 0.5, c = Math.floor(uu) % cols, w = (fbm(u, v, 40, 2, 8) - 0.5) * 0.07;
    const fx = uu - Math.floor(uu) + w * 0.5, fy = v * rows - r + w, gap = Math.min(smooth(0.015, 0.05, fx), smooth(0.985, 0.95, fx), smooth(0.04, 0.16, fy), smooth(0.99, 0.9, fy));
    const t = hash(c, r, 9), t2 = hash(c, r, 5), n = fbm(u, v, 32, 4, 3), k = 0.62 + t * 0.42 + n * 0.3, burnt = t2 > 0.86 ? 0.55 : 1, m = 104 + n * 46;
    o[0] = gap * (0.9 + (t2 - 0.5) * 0.25) + n * 0.32; o[1] = lerp(m, (118 + t2 * 22) * k * burnt, gap); o[2] = lerp(m * 0.95, (66 + t2 * 14) * k * burnt, gap); o[3] = lerp(m * 0.87, (51 + t * 10) * k * burnt, gap); o[4] = 0.9;
  });
  const sheet = surface(256, 3.2, 2, (u, v, o) => { // trapezoid sheet, ribs along v
    const q = (u * 10) % 1, rib = smooth(0.08, 0.22, q) * smooth(0.72, 0.58, q), n = fbm(u, v, 24, 3, 2), seam = v < 0.012 ? 1 : 0, nail = Math.hypot((q - 0.88) * 0.2, ((v * 2) % 1) - 0.1) < 0.011 ? 1 : 0;
    const g = 132 + n * 34 - seam * 50 - nail * 60; o[0] = rib * 2.2 + n * 0.1 - seam + nail; o[1] = g * 0.95; o[2] = g; o[3] = g * 1.01; o[4] = 0.42 + n * 0.25;
  });
  const paint = surface(256, 1.1, 4, (u, v, o) => { const n = fbm(u, v, 10, 4, 51), c = 196 + n * 40; o[0] = n * 0.5; o[1] = o[2] = o[3] = c; o[4] = 0.4 + n * 0.22; });
  const ground = surface(512, 5, 5, (u, v, o) => { // soil with pebbles and straw
    const n = fbm(u, v, 8, 5, 91), f = fbm(u, v, 64, 3, 14), peb = smooth(0.66, 0.74, fbm(u, v, 48, 2, 44)), c = 96 + n * 84 + f * 84 + peb * 40; o[0] = n + f * 0.9 + peb * 0.7; o[1] = c * 1.02; o[2] = c; o[3] = c * 0.94; o[4] = 0.96;
  });
  const stone = surface(256, 7, 4, (u, v, o) => { const n = fbm(u, v, 6, 5, 61), f = fbm(u, v, 32, 3, 62), c = 150 + n * 90 + f * 40; o[0] = n * 0.9 + f * 0.5; o[1] = o[2] = o[3] = c; o[4] = 0.72 + f * 0.25; });
  // host rock with ore veins: [rock colour, ore colour, ore roughness, metalness, how much ore]
  const veins = ([hr, hg, hb], [r, g, b], ro, metalness, much) => std(surface(256, 6, 4, (u, v, o) => {
    const n = fbm(u, v, 6, 5, 61), f = fbm(u, v, 32, 3, 62), warp = fbm(u, v, 3, 4, 90), line = Math.abs(fbm(u, v, 4, 4, 33) - 0.5) + (f - 0.5) * 0.05;
    const ore = Math.max(smooth(0.075 * much, 0.03 * much, line), smooth(0.66 - much * 0.06, 0.72 - much * 0.06, warp)), k = 0.55 + n * 0.6 + f * 0.3, q = 0.6 + f * 0.85;
    o[0] = n * 0.9 + f * 0.5 - ore * 0.12; o[1] = lerp(hr * k, r * q, ore); o[2] = lerp(hg * k, g * q, ore); o[3] = lerp(hb * k, b * q, ore); o[4] = lerp(0.92, ro, ore);
  }), { metalness }, { grime: 0.35, detail: 0.6, zoom: 0.5, soak: true });
  const glass = new THREE.MeshStandardMaterial({ color: 0xaebfba, roughness: 0.12, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  glass.onBeforeCompile = s => { // dusty panes, dirt gathers in patches
    Object.assign(s.uniforms, noise, { washed: mend.windows, sky: mend.roof }); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = 'uniform sampler2D noiseT; uniform float washed,sky; varying vec3 vW;\n' + s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec2 gq=vec2(vW.x+vW.z,vW.y+vW.z*step(10.,vW.y)); vec4 a1=texture2D(noiseT,gq*.13), a2=texture2D(noiseT,gq*.9); float dirt=smoothstep(.3,.95,a1.r*.6+a2.g*.5)*(1.-.85*(vW.y>9.?sky:smoothstep(-.1,.0,washed*1.2-.1-(vW.x+24.8)/49.6))); diffuseColor.a=.07+dirt*.42; diffuseColor.rgb*=mix(1.,.62,dirt); roughnessFactor=.08+dirt*.6;`);
  };
  const painted = { paint: true, rust: 0.71, chips: 0.9, grime: 0.62, drip: 0.45, detail: 0.13, soak: true };
  return {
    ores: { iron_ore: veins([112, 104, 98], [122, 72, 50], 0.6, 0.12, 0.95), copper_ore: veins([118, 112, 102], [62, 132, 106], 0.55, 0.1, 1), coal: veins([62, 60, 59], [26, 27, 31], 0.28, 0.05, 1.9), crystal: veins([98, 106, 118], [92, 168, 214], 0.2, 0.05, 0.7), quartz: veins([118, 110, 96], [196, 180, 146], 0.45, 0.02, 1.7) },
    rock: std(stone, {}, { detail: 0.6 }), concrete: std(concrete, {}, { grime: 0.6, pool: true, detail: 0.3, mend: 'floor' }), brick: std(brick, {}, { grime: 0.75, drip: 0.3, detail: 0.45, soak: true }),
    sheet: std(sheet, { metalness: 0.5, side: THREE.DoubleSide }, { rust: 0.5, grime: 0.55, drip: 0.75, detail: 0.2, soak: true }),
    // the hall shares its look (and the compiled shaders) with the yard, but can be restored
    hallBrick: std(brick, {}, { grime: 0.75, drip: 0.3, detail: 0.45, soak: true, mend: 'walls' }), hallSheet: std(sheet, { metalness: 0.5, side: THREE.DoubleSide }, { rust: 0.5, grime: 0.55, drip: 0.75, detail: 0.2, soak: true, mend: 'walls' }),
    hallSteel: std(paint, { metalness: 0.12 }, { ...painted, mend: 'walls' }), marks: std(paint, { metalness: 0.12 }, { ...painted, mend: 'floor' }),
    newPaint: std(paint, { metalness: 0.12 }, { ...painted, mend: 'fresh' }), newSheet: std(sheet, { metalness: 0.5, side: THREE.DoubleSide }, { rust: 0.5, grime: 0.55, drip: 0.75, detail: 0.2, soak: true, mend: 'fresh' }), newFloor: std(concrete, {}, { grime: 0.6, pool: true, detail: 0.3, mend: 'fresh' }),
    painted: std(paint, { metalness: 0.12 }, painted), arm: std(paint, { metalness: 0.12 }, { ...painted, zoom: 7, rust: 0.8, soak: false }),
    ground: std(ground, {}, { grime: 0.3, detail: 0.8, soak: true, shine: 0.86 }), glass,
  };
}
