// b54: the approved Kid (art/kid/index.html, approved 2026-12-10 with his glance, grab and shake) in the race.
// Owner 2026-12-12: the grab must look like his approved kid_grab.gif and take up the screen, "with the drivers on
// track". The felt shader, the colour ramps, the fuzz shell (fuzz=1, as the approved gif) and pose() are copied
// unchanged from art/kid/index.html; only the room, globe and camera of that viewer are left out (the race has its own).
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------------- CONFIG (from art/kid/index.html; do not change without the owner) ----------------
const CONFIG = {
  ramps: { felt_cream: ['#FFF3E6', '#F7E0CF', '#DDBCAF', '#8F5F72'], felt_lid: ['#FBE3D2', '#EFC9B6', '#CF9F90', '#8F5F72'], felt_lilac: ['#CFABCC', '#B481AF', '#8A568B', '#5E3463'], wool_cream: ['#FFFFFF', '#ECE4EE', '#C2B4CA', '#6E4A78'], wool_blue: ['#9CCBFF', '#5C9BEB', '#3E6FBF', '#2B3F78'], yarn_hair: ['#D8935A', '#A65F36', '#743F2A', '#45262A'], yarn_fray: ['#F0B878', '#C98148', '#8F5233', '#5A3030'], lash: ['#6E4234', '#5A3030', '#472632', '#3A1F2A'] },
  key: [-0.5, 0.72, 0.55],
  fibre: 2.0, knit: 1.0, fuzz: 0.018,
  // fuzz shells per part (the approved gif was rendered with fuzz=1)
  shells: 1,
  // the approved viewer's kid scale at a wide screen (K = 2 for any aspect above 0.9)
  K: 2,
};
// ---------------- end CONFIG ----------------

// b79k: the approved vertex shader became VSM below (same maths, plus the part table); FS stays the approved one
const FS = `uniform vec3 c0,c1,c2,c3,key,bk;uniform sampler2D tx;uniform float sc,off,lay,bump;varying vec3 vN,vW,vT,vM;varying float vA,vP;uniform float press;
float tri(vec3 p,vec3 b){return texture2D(tx,p.xy).r*b.z+texture2D(tx,p.zy).r*b.x+texture2D(tx,p.xz).r*b.y;}
void main(){vec3 N=normalize(vN),b=pow(abs(normalize(vM)),vec3(5.));b/=b.x+b.y+b.z;vec3 p=vT*sc;float h=tri(p,b);
if(lay>0.&&h<.40+lay*.26)discard;
float e=.004;vec3 g=(vec3(tri(p+vec3(e,0,0),b),tri(p+vec3(0,e,0),b),tri(p+vec3(0,0,e),b))-h)/e;g-=N*dot(g,N);float pz=press*smoothstep(.2,1.,vP);vec3 n=normalize(N-g*bump*(1.-pz*.25));
vec3 V=normalize(cameraPosition-vW);float d=dot(n,normalize(key))*.5+.5;float back=max(0.,dot(n,normalize(bk)));
float t=d*mix(.30,1.,smoothstep(.25,.95,vA))+(h-.46)*.32+lay*.05;
vec3 c=mix(c3,c2,smoothstep(.06,.30,t));c=mix(c,c1,smoothstep(.34,.62,t));c=mix(c,c0,smoothstep(.70,.96,t));
float rim=pow(1.-max(0.,dot(N,V)),3.);c=mix(c,c0,rim*.45*(.5+h));c+=vec3(1.,.52,.22)*back*(.12+rim*.35)*vA;
c=mix(c,mix(c,c0,.55)+vec3(.05),pz*.3);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

// b79k (player report 2026-12-16 + owner 08:45 "whenever kid appear the frame rate not to spike ... not to constantly
// rebuild, LOD, use shader instead of light"): his 25 draws (12 parts + 11 fuzz shells + 2 lit eyes in their own pass)
// become 5: felt parts merged, knit parts merged, a shell for each, both eyes merged. Vertices are baked into the
// Kid's root space at rest; each vertex carries its part (pid), and a table of part matrices (current pose x rest
// inverse) moves it, so eyes, lids, hands and the shake move exactly as before. The felt shader math is the approved
// one; only the colour ramp (rid) and the press mask (pm) come per vertex, and the shell skips the lash (sh = 0).
// lpos/lnor are each part's own local position and normal, which the approved texture mapping (vT, vM) reads.
const VSM = `attribute vec4 color;attribute vec3 lpos,lnor;attribute float pid,rid,pm,sh;uniform mat4 P[16];uniform float off;varying vec3 vN,vW,vT,vM;varying float vA,vP,vR,vPm,vSh;
#include <morphtarget_pars_vertex>
void main(){vA=color.r;vP=color.g;vR=rid;vPm=pm;vSh=sh;
#include <beginnormal_vertex>
#include <morphinstance_vertex>
#include <morphnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
mat4 mm=modelMatrix*P[int(pid+.5)];
vM=lnor;vT=lpos;
#ifdef KNIT_UV
vM=vec3(0.,0.,1.);vT=vec3(uv,0.);
#endif
vN=normalize(mat3(mm)*objectNormal);vec4 w=mm*vec4(transformed,1.);w.xyz+=vN*off;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FSM = FS.replace('uniform vec3 c0,c1,c2,c3,key,bk;', 'uniform vec3 RC[24],key,bk;')
  .replace('varying float vA,vP;', 'varying float vA,vP,vR,vPm,vSh;')
  .replace('void main(){', 'void main(){if(lay>0.&&vSh<.5)discard;int r=int(vR+.5)*4;vec3 c0=RC[r],c1=RC[r+1],c2=RC[r+2],c3=RC[r+3];')
  .replace('float pz=press*smoothstep', 'float pz=press*vPm*smoothstep');
// b79k eyes: the clearcoat eye was lit by two lights of its own and a room reflection. "Shader instead of light": that
// exact material is rendered once at load onto a sphere under those lights (white and black albedo), and the eye shader
// reads the two pictures by his own-space normal: albedo x (white - black) + black. Lit in his own space, like his felt.
const VSE = `attribute vec4 color;attribute float pid;uniform mat4 P[16];varying vec2 vU;varying vec3 vC,vK;
void main(){vU=uv;vC=color.rgb;mat4 pm=P[int(pid+.5)];vK=normalize(mat3(pm)*normal);gl_Position=projectionMatrix*viewMatrix*modelMatrix*pm*vec4(position,1.);}`;
const FSE = `uniform sampler2D map,mcW,mcB;varying vec2 vU;varying vec3 vC,vK;
void main(){vec2 m=vK.xy*.49+.5;vec3 A=texture2D(mcW,m).rgb,B=texture2D(mcB,m).rgb,al=texture2D(map,vU).rgb*vC;gl_FragColor=vec4(al*(A-B)+B,1.);
#include <colorspace_fragment>
}`;

// the shader's back light vec3(.8,.15,-.55) is now the uniform bk, turned with the kid like key (same look)
// gltf: the parsed approved model (assets/kid.json); felt, knit, eyeT: textures; renderer: for the eye's room light.
// The key light direction is in the kid's own space (the approved viewer lit him from his upper left front), so it is
// turned with him each frame (setKey).
export function makeKid(gltf, felt, knit, eyeT, renderer) {
  for (const t of [felt, knit]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }
  eyeT.colorSpace = T.SRGBColorSpace; eyeT.flipY = false; eyeT.anisotropy = 4;
  const key = new T.Vector3(...CONFIG.key), key0 = key.clone().normalize(), bk = new T.Vector3(0.8, 0.15, -0.55), bk0 = bk.clone();
  const HANDS = new Set(['wool_blue', 'wool_cream']), PR = { value: 0 }, P0 = { value: 0 };
  const mats = [];
  // the eye's clearcoat reflects the same small room as the approved viewer (generated once here)
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const root = new T.Group(), outside = new T.Group(), kid = new T.Group(), hold = new T.Group(), hands = { l: new T.Group(), r: new T.Group() }, part = {}, grips = [];
  kid.scale.setScalar(CONFIG.K); hold.scale.setScalar(CONFIG.K); root.add(outside, hold); outside.add(kid); hold.add(hands.l, hands.r);
  // b79k: the parts stay as invisible pose nodes (names, boxes and the b55 visibility hook use them); 5 merged meshes draw him
  const RAMPS = { felt: ['felt_cream', 'felt_lid', 'felt_lilac', 'yarn_hair', 'yarn_fray', 'lash'], knit: ['wool_cream', 'wool_blue'] };
  const nodes = [], ghost = new T.MeshBasicMaterial();
  for (const o of [...gltf.scene.children]) {
    if (!o.isMesh) continue;
    const n = o.material.name, h = o.name.startsWith('hand_'); part[o.name] = o; (h ? hands[o.name[5]] : kid).add(o); if (h) grips.push(o);
    nodes.push({ o, n, eye: n === 'eye', knit: HANDS.has(n) }); o.material = ghost; o.visible = false;
  }
  const PU = { value: [] }, REST = [], CUR = new T.Matrix4(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < 16; i++) PU.value.push(new T.Matrix4());
  // a part's matrix in root space: its own and its parents' local matrices up to the root
  const rootM = (o, m) => { m.copy(o.matrix); for (let p = o.parent; p && p !== root; p = p.parent) m.premultiply(p.matrix); return m; };
  const touch = () => { for (const g of [outside, kid, hold, hands.l, hands.r]) g.updateMatrix(); for (const d of nodes) d.o.updateMatrix(); };
  touch(); nodes.forEach((d, i) => { d.pid = i; REST.push(rootM(d.o, new T.Matrix4()).invert()); });
  // one geometry from a list of parts: positions and normals at rest in root space, morph deltas likewise (zero where a
  // part has none), the part's own position and normal (lpos, lnor), colour, uv, pid, ramp, press mask, shell flag
  function merge(list, ramps) {
    let nv = 0, ni = 0; for (const d of list) { const g = d.o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const A = (k) => new Float32Array(nv * k), pos = A(3), nor = A(3), lp = A(3), ln = A(3), col = A(4), uv = A(2), pid = A(1), rid = A(1), pm = A(1), sh = A(1), mp = A(3), mn = A(3);
    const idx = new Uint32Array(ni), v = new T.Vector3(), R = new T.Matrix4(), N3 = new T.Matrix3(), L3 = new T.Matrix3(); let vo = 0, io = 0, morph = false;
    for (const d of list) {
      const g = d.o.geometry, P = g.attributes.position, Nn = g.attributes.normal, C = g.attributes.color, U = g.attributes.uv;
      const MP = g.morphAttributes.position && g.morphAttributes.position[0], MN = g.morphAttributes.normal && g.morphAttributes.normal[0];
      rootM(d.o, R); N3.getNormalMatrix(R); L3.setFromMatrix4(R); if (MP) morph = true;
      const r = ramps.indexOf(d.n);
      for (let i = 0; i < P.count; i++) {
        const j = vo + i;
        v.fromBufferAttribute(P, i); lp[j * 3] = v.x; lp[j * 3 + 1] = v.y; lp[j * 3 + 2] = v.z; v.applyMatrix4(R); pos[j * 3] = v.x; pos[j * 3 + 1] = v.y; pos[j * 3 + 2] = v.z;
        v.fromBufferAttribute(Nn, i); ln[j * 3] = v.x; ln[j * 3 + 1] = v.y; ln[j * 3 + 2] = v.z; v.applyMatrix3(N3).normalize(); nor[j * 3] = v.x; nor[j * 3 + 1] = v.y; nor[j * 3 + 2] = v.z;
        if (C) { col[j * 4] = C.getX(i); col[j * 4 + 1] = C.getY(i); col[j * 4 + 2] = C.getZ(i); col[j * 4 + 3] = C.itemSize > 3 ? C.getW(i) : 1; } else col[j * 4 + 3] = 1;
        if (U) { uv[j * 2] = U.getX(i); uv[j * 2 + 1] = U.getY(i); }
        if (MP) { v.fromBufferAttribute(MP, i).applyMatrix3(L3); mp[j * 3] = v.x; mp[j * 3 + 1] = v.y; mp[j * 3 + 2] = v.z; }
        if (MN) { v.fromBufferAttribute(MN, i).applyMatrix3(N3); mn[j * 3] = v.x; mn[j * 3 + 1] = v.y; mn[j * 3 + 2] = v.z; }
        pid[j] = d.pid; rid[j] = Math.max(0, r); pm[j] = d.n === 'wool_blue' ? 1 : 0; sh[j] = d.n === 'lash' || d.n === 'stitch' ? 0 : 1;
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo; else for (let i = 0; i < P.count; i++) idx[io + i] = vo + i;
      io += g.index ? g.index.count : P.count; vo += P.count;
    }
    const G = new T.BufferGeometry(), B = (a, k) => new T.BufferAttribute(a, k);
    G.setAttribute('position', B(pos, 3)); G.setAttribute('normal', B(nor, 3)); G.setAttribute('lpos', B(lp, 3)); G.setAttribute('lnor', B(ln, 3)); G.setAttribute('color', B(col, 4)); G.setAttribute('uv', B(uv, 2));
    G.setAttribute('pid', B(pid, 1)); G.setAttribute('rid', B(rid, 1)); G.setAttribute('pm', B(pm, 1)); G.setAttribute('sh', B(sh, 1)); G.setIndex(B(idx, 1));
    // the parts' grip targets are offsets (GLTFLoader: morphTargetsRelative), turned into root space above
    if (morph) { G.morphAttributes.position = [B(mp, 3)]; G.morphAttributes.normal = [B(mn, 3)]; G.morphTargetsRelative = true; }
    // bounds at rest, widened like the parts' were (b54: culling never clips a mitten)
    G.computeBoundingSphere(); G.boundingSphere.radius *= 1.6;
    return G;
  }
  const RC = (ramps) => { const out = []; for (const n of ramps) for (const c of CONFIG.ramps[n]) out.push(new T.Color(c)); while (out.length < 24) out.push(new T.Color(0)); return out; };
  const mkM = (isKnit, off, lay) => {
    const m = new T.ShaderMaterial({ vertexShader: (isKnit ? '#define KNIT_UV\n' : '') + VSM, fragmentShader: FSM, uniforms: { RC: { value: RC(isKnit ? RAMPS.knit : RAMPS.felt) }, P: PU, key: { value: key }, bk: { value: bk }, tx: { value: isKnit ? knit : felt }, sc: { value: isKnit ? CONFIG.knit : CONFIG.fibre }, off: { value: off }, lay: { value: lay }, bump: { value: isKnit ? 0.1 : 0.068 }, press: isKnit ? PR : P0 } });
    mats.push(m); return m;
  };
  const drawn = [];
  for (const isKnit of [false, true]) {
    const G = merge(nodes.filter((d) => !d.eye && d.knit === isKnit), isKnit ? RAMPS.knit : RAMPS.felt);
    const body = new T.Mesh(G, mkM(isKnit, 0, 0)); body.name = isKnit ? 'kidKnit' : 'kidFelt';
    if (G.morphAttributes.position) body.morphTargetInfluences = [0];
    drawn.push(body);
    for (let i = 1; i <= CONFIG.shells; i++) { const sm = new T.Mesh(G, mkM(isKnit, CONFIG.fuzz * i, i / CONFIG.shells)); sm.name = body.name + 'Shell'; sm.userData.shell = true; if (body.morphTargetInfluences) sm.morphTargetInfluences = body.morphTargetInfluences; drawn.push(sm); }
  }
  // eyes: the approved clearcoat material baked under its own two lights and room reflection (white and black albedo)
  const bake = (col) => {
    const rt = new T.WebGLRenderTarget(256, 256, { type: T.HalfFloatType }), sc = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10); cam.position.z = 3;
    const kl = new T.DirectionalLight('#fff1dc', 1.7); kl.position.set(-0.5, 0.72, 0.55).multiplyScalar(10);
    sc.add(kl, new T.HemisphereLight('#ffe9d2', '#8fa0c8', 0.7), new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.MeshPhysicalMaterial({ color: col, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMap: env, envMapIntensity: 0.8 * 0.55 })));
    const prev = renderer.getRenderTarget(), pc = renderer.getClearColor(new T.Color()), pa = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa);
    sc.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return rt;
  };
  const mcW = bake('#ffffff'), mcB = bake('#000000');
  const eyeMat = new T.ShaderMaterial({ vertexShader: VSE, fragmentShader: FSE, uniforms: { P: PU, map: { value: eyeT }, mcW: { value: mcW.texture }, mcB: { value: mcB.texture } } });
  const eyes = new T.Mesh(merge(nodes.filter((d) => d.eye), []), eyeMat); eyes.name = 'kidEyes'; drawn.push(eyes);
  for (const m of drawn) { m.matrixAutoUpdate = false; m.frustumCulled = true; root.add(m); }
  // part matrices for this pose: current root-space matrix x rest inverse; a part of a hidden hand collapses to nothing
  // FRAME-START (runs at the end of every pose: no new objects)
  function updateParts() {
    touch();
    for (const d of nodes) { if (d.o.parent.visible === false) PU.value[d.pid].copy(ZERO); else PU.value[d.pid].multiplyMatrices(rootM(d.o, CUR), REST[d.pid]); }
    if (grips.length) for (const m of drawn) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = grips[0].morphTargetInfluences[0];
  }
  // FRAME-END
  // pose: gx, gy = where the Kid looks (degrees); lid = how far the top lid shuts, low = cheeks lift (degrees);
  // reach 0..1 = hands in; grip 0..1 = wrapped; roll, sx, sy = the shake (moves everything beyond the glass)
  const D = Math.PI / 180, EYES = ['eye_l', 'eye_r'];
  // FRAME-START (pose and setKey run every frame of a tell: no new objects here)
  function pose(q) {
    const { gx = 0, gy = 0, lid = 0, low = 0, reach = 0, grip = 1, roll = 0, sx = 0, sy = 0 } = q;
    for (const k of EYES) part[k].rotation.set(gy * D, gx * D, 0);
    part.lids_up.rotation.x = part.lash.rotation.x = lid * D; part.lids_low.rotation.x = -low * D;
    for (const k in hands) { const h = hands[k], d = k === 'l' ? 1 : -1, u = 1 - reach; h.visible = reach > 0; h.position.set(d * u * 1.5, -u * 1.9, -u * 0.5); h.rotation.z = -d * u * 0.5; }
    for (const o of grips) o.morphTargetInfluences[0] = 1 - grip;
    PR.value = grip * reach;
    outside.rotation.z = -roll; outside.position.set(sx, sy, 0);
    updateParts();
  }
  // the felt key light turns with the kid (the shader reads world-space normals)
  function setKey(q) { key.copy(key0).applyQuaternion(q); bk.copy(bk0).applyQuaternion(q); }
  // FRAME-END
  pose({});
  return { root, pose, setKey, env, materials: mats, drawn, eyeMat, eyeBake: [mcW, mcB] };
}

// The approved shot (art/kid/index.html, not close): camera at (0.2, 0.55, 10.4) looking at (0, 2.35, 0), fov 44,
// the kid at the origin. These numbers place the kid relative to the race camera the same way.
export const KID_CAM = { pos: [0.2, 0.55, 10.4], look: [0, 2.35, 0], fov: 44 };
