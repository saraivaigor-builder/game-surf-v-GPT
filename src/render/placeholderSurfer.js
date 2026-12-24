// MARÉ ALTA — surfista substituto (prancha + figura de cápsulas).
// Só existe para o render ser testado antes de o personagem definitivo ficar pronto.
// Interface que o definitivo deve cumprir: { group: THREE.Object3D, update(state, dt) }.
// A GameView posiciona e orienta `group` a cada quadro (ver view.js → _placeSurfer):
//   origem = state.pos (ponto de contato da prancha com a água), +Z local = state.fwd (bico),
//   +Y local = state.up (normal do deck). update() só cuida da pose.
import * as THREE from 'three';

export function makePlaceholderSurfer() {
  const group = new THREE.Group();
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.35, metalness: 0 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb9774f, roughness: 0.7 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x14202b, roughness: 0.55 });
  const shorts = new THREE.MeshStandardMaterial({ color: 0xe9b23a, roughness: 0.8 });

  // prancha: elipsoide achatado com bico levemente afinado
  const bg = new THREE.SphereGeometry(1, 20, 10);
  const pos = bg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i), x = pos.getX(i);
    const taper = z > 0 ? 1 - 0.55 * z * z : 1 - 0.3 * z * z;
    pos.setX(i, x * taper);
    pos.setY(i, pos.getY(i) + 0.9 * Math.max(0, z - 0.55) * Math.max(0, z - 0.55));   // rocker no bico
  }
  bg.computeVertexNormals();
  const board = new THREE.Mesh(bg, boardMat);
  board.scale.set(0.25, 0.032, 0.93);
  board.position.y = 0.035;
  group.add(board);

  const body = new THREE.Group();
  body.position.y = 0.07;
  group.add(body);
  const cap = (r, len, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
  const limb = (mesh, ax, ay, az, bx, by, bz) => {
    // estica a cápsula de A até B
    const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    body.add(mesh);
    return mesh;
  };
  // base de surfe: pés afastados ao longo da prancha, joelhos dobrados, tronco inclinado para a frente
  limb(cap(0.075, 0.36, shorts), 0, 0.42, -0.34, 0.06, 0.78, -0.12);   // coxa de trás
  limb(cap(0.06, 0.36, skin), 0, 0.03, -0.42, 0, 0.42, -0.34);         // canela de trás
  limb(cap(0.075, 0.36, shorts), 0, 0.44, 0.3, 0.06, 0.78, 0.06);      // coxa da frente
  limb(cap(0.06, 0.36, skin), 0, 0.03, 0.36, 0, 0.44, 0.3);            // canela da frente
  const torso = limb(cap(0.15, 0.36, suit), 0.06, 0.8, -0.03, 0.16, 1.28, 0.1);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), skin);
  head.position.set(0.2, 1.5, 0.14); body.add(head);
  limb(cap(0.045, 0.5, suit), 0.16, 1.24, 0.14, 0.3, 1.02, 0.62);      // braço da frente
  limb(cap(0.045, 0.5, suit), 0.14, 1.24, 0.02, 0.12, 1.0, -0.5);      // braço de trás
  void torso;

  const qi = new THREE.Quaternion(), qb = new THREE.Quaternion(), qr = new THREE.Quaternion();
  const up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  return {
    group,
    /** @param {any} state SurferState  @param {number} dt */
    update(state) {
      const crouch = state.crouch || 0, rail = state.rail || 0;
      body.scale.y = 1 - 0.28 * crouch;
      // a prancha deita na parede, o corpo não: fica entre a normal do deck e a vertical do mundo
      const k = state.phase === 'air' || state.phase === 'wipeout' ? 0 : 0.6;
      qi.copy(group.quaternion).invert();
      up.set(0, 1, 0).applyQuaternion(qi).multiplyScalar(k); up.y += 1 - k; up.normalize();
      qb.setFromUnitVectors(Y, up);
      qr.setFromAxisAngle(Z, -rail * 0.35);     // inclina o corpo para dentro da curva
      body.quaternion.copy(qb).multiply(qr);
      group.visible = state.phase !== 'out';
    },
  };
}
