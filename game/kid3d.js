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

const VS = `attribute vec4 color;uniform float off;varying vec3 vN,vW,vT,vM;varying float vA,vP;
#include <morphtarget_pars_vertex>
void main(){vA=color.r;vP=color.g;
#include <beginnormal_vertex>
#include <morphinstance_vertex>
#include <morphnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
mat4 mm=modelMatrix;
#ifdef USE_INSTANCING
mm=modelMatrix*instanceMatrix;
#endif
vM=normal;vT=position;
#ifdef KNIT_UV
vM=vec3(0.,0.,1.);vT=vec3(uv,0.);
#endif
vN=normalize(mat3(mm)*objectNormal);vec4 w=mm*vec4(transformed,1.);w.xyz+=vN*off;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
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

// the shader's back light vec3(.8,.15,-.55) is now the uniform bk, turned with the kid like key (same look)
// gltf: the parsed approved model (assets/kid.json); felt, knit, eyeT: textures; renderer: for the eye's room light.
// The key light direction is in the kid's own space (the approved viewer lit him from his upper left front), so it is
// turned with him each frame (setKey).
export function makeKid(gltf, felt, knit, eyeT, renderer) {
  for (const t of [felt, knit]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }
  eyeT.colorSpace = T.SRGBColorSpace; eyeT.flipY = false; eyeT.anisotropy = 4;
  const key = new T.Vector3(...CONFIG.key), key0 = key.clone().normalize(), bk = new T.Vector3(0.8, 0.15, -0.55), bk0 = bk.clone();
  const HANDS = new Set(['wool_blue', 'wool_cream']), PR = { value: 0 }, P0 = { value: 0 }, pressU = (n) => n === 'wool_blue' ? PR : P0;
  const mats = [];
  const mk = (n, off = 0, lay = 0) => {
    const H = HANDS.has(n), a = CONFIG.ramps[n] || CONFIG.ramps.felt_cream, k = n.startsWith('wool');
    const m = new T.ShaderMaterial({ vertexShader: (H ? '#define KNIT_UV\n' : '') + VS, fragmentShader: FS, uniforms: { c0: { value: new T.Color(a[0]) }, c1: { value: new T.Color(a[1]) }, c2: { value: new T.Color(a[2]) }, c3: { value: new T.Color(a[3]) }, key: { value: key }, bk: { value: bk }, tx: { value: k ? knit : felt }, sc: { value: k ? CONFIG.knit : CONFIG.fibre }, off: { value: off }, lay: { value: lay }, bump: { value: k ? 0.1 : 0.068 }, press: pressU(n) } });
    mats.push(m); return m;
  };
  // the eye's clearcoat reflects the same small room as the approved viewer (generated once here)
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  const root = new T.Group(), outside = new T.Group(), kid = new T.Group(), hold = new T.Group(), hands = { l: new T.Group(), r: new T.Group() }, part = {}, grips = [];
  kid.scale.setScalar(CONFIG.K); hold.scale.setScalar(CONFIG.K); root.add(outside, hold); outside.add(kid); hold.add(hands.l, hands.r);
  const fuzz = (o, n) => { if (!['lash', 'stitch'].includes(n)) for (let i = 1; i <= CONFIG.shells; i++) { const m = new T.Mesh(o.geometry, mk(n, CONFIG.fuzz * i, i / CONFIG.shells)); if (o.morphTargetInfluences) m.morphTargetInfluences = o.morphTargetInfluences; o.add(m); } };
  for (const o of [...gltf.scene.children]) {
    if (!o.isMesh) continue;
    const n = o.material.name, h = o.name.startsWith('hand_'); part[o.name] = o; (h ? hands[o.name[5]] : kid).add(o); if (h) grips.push(o);
    if (n === 'eye') o.material = new T.MeshPhysicalMaterial({ map: eyeT, vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMap: env, envMapIntensity: 0.8 * 0.55 });
    else { o.material = mk(n); fuzz(o, n); }
  }
  // the kid is drawn only during his tells: big enough bounds that culling never clips a mitten
  root.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; o.geometry.computeBoundingSphere(); o.geometry.boundingSphere.radius *= 1.6; } });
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
  }
  // the felt key light turns with the kid (the shader reads world-space normals)
  function setKey(q) { key.copy(key0).applyQuaternion(q); bk.copy(bk0).applyQuaternion(q); }
  // FRAME-END
  pose({});
  return { root, pose, setKey, env, materials: mats };
}

// The approved shot (art/kid/index.html, not close): camera at (0.2, 0.55, 10.4) looking at (0, 2.35, 0), fov 44,
// the kid at the origin. These numbers place the kid relative to the race camera the same way.
export const KID_CAM = { pos: [0.2, 0.55, 10.4], look: [0, 2.35, 0], fov: 44 };
