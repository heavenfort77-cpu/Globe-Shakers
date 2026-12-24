// b117 (owner 2026-12-24 19:44 "fire in the cny do what"): a kart caught by the dragon's fire (or a firework) burns while it is slowed:
// little flames (or coloured sparks) stand on it, so a player sees what the hazard does. One draw, pooled, for all karts.
import * as THREE from 'three';
import { SET_PIECE as SP } from './race_config.js';

const B = SP.burn;
// karts: how many; colours: from the inside out
export function createBurnArt(scene, karts, colours) {
  const n = karts * B.n, M4 = new THREE.Matrix4(), K = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), col = new THREE.Color();
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(B.r, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n);
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); mesh.setColorAt(i, col.set(colours[i % B.n % colours.length])); }
  // the karts are anywhere in the globe
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.1, 0), 0.6); mesh.matrixAutoUpdate = false; mesh.visible = false; scene.add(mesh);
  const was = new Uint8Array(karts); let clock = 0, lit = 0;
  // FRAME-START
  // objs[i].g.matrix: where kart i is drawn this frame
  function update(ks, objs, dt) {
    clock += dt; let on = 0, dirty = false;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i], live = k.burnT > 0 && !k.air && k.putT <= 0; if (live) on++; if (!live && !was[i]) continue; was[i] = live ? 1 : 0; dirty = true;
      if (live) objs[i].g.matrix.decompose(P, Q, S);
      for (let j = 0; j < B.n; j++) {
        if (!live) { mesh.setMatrixAt(i * B.n + j, M4.makeScale(0, 0, 0)); continue; }
        // each flame climbs from the back of the kart and shrinks, one after the other
        const u = (clock * 2.6 + j / B.n + i * 0.13) % 1, s = (1 - u * u) * Math.min(1, k.burnT * 5) * (0.8 + 0.3 * Math.sin(clock * 23 + j * 2));
        K.set(Math.sin(j * 2.4 + clock * 3) * 0.0013, 0.0022 + B.rise * u, -0.0018 + Math.cos(j * 2.4) * 0.0012).applyQuaternion(Q).add(P); S.set(s, s * 1.7, s); M4.compose(K, Q, S); mesh.setMatrixAt(i * B.n + j, M4);
      }
    }
    lit = on; if (dirty) mesh.instanceMatrix.needsUpdate = true; if (mesh.visible !== on > 0) mesh.visible = on > 0;
  }
  // FRAME-END
  return { mesh, update, showAll() { mesh.visible = true; }, info() { return { lit, shown: mesh.visible }; } };
}
