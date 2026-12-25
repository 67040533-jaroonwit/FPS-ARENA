import * as THREE from 'three';
import type { MaterialLibrary } from './materials';

export type EnemyTier = 'trooper' | 'striker' | 'heavy';

export interface EnemyUnit {
  id: number;
  tier: EnemyTier;
  group: THREE.Group;
  hitMeshes: THREE.Object3D[];
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  scoreValue: number;
  radius: number;
  fireCooldown: number;
  telegraphTimer: number;
  strafeDir: number;
  strafeTimer: number;
  strideTime: number;
  hitFlashTimer: number;
  muzzleFlashTimer: number;
  alive: boolean;
  deathTimer: number;
  dispose: () => void;
}

const _sharedGeos: Partial<Record<string, THREE.BufferGeometry>> = {};

function getSharedGeo(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
  if (!_sharedGeos[key]) {
    _sharedGeos[key] = create();
  }
  return _sharedGeos[key]!;
}

export function createEnemyUnit(
  id: number,
  tier: EnemyTier,
  spawnPos: THREE.Vector3,
  mats: MaterialLibrary,
  hpScale: number,
  speedScale: number,
  damageScale: number
): EnemyUnit {
  const group = new THREE.Group();
  group.position.copy(spawnPos);

  const isHeavy = tier === 'heavy';
  const isStriker = tier === 'striker';
  const scale = isHeavy ? 1.24 : isStriker ? 0.94 : 1.02;
  group.scale.setScalar(scale);

  const baseColor = isHeavy ? 0x2a2e33 : isStriker ? 0x3b352c : 0x353f38;
  const visorColor = isHeavy ? 0xef4444 : isStriker ? 0xf97316 : 0xf59e0b;

  const armorMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: isHeavy ? 0.42 : 0.62,
    metalness: isHeavy ? 0.68 : 0.36,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: visorColor,
    emissive: visorColor,
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.2,
  });

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffaa44,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const hpBgMat = new THREE.MeshBasicMaterial({ color: 0x0a0d0f, side: THREE.DoubleSide });
  const hpFillMat = new THREE.MeshBasicMaterial({
    color: isHeavy ? 0xef4444 : isStriker ? 0xf97316 : 0x22c55e,
    side: THREE.DoubleSide,
  });

  // Ground contact shadow (prevents floating appearance)
  const shadowPlane = new THREE.Mesh(
    getSharedGeo('shadow', () => {
      const g = new THREE.PlaneGeometry(1.4, 1.4);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    mats.contactShadow
  );
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // Articulated legs (pivoted at hip height 0.85)
  const buildLeg = (offsetX: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(offsetX, 0.85, 0);
    const thigh = new THREE.Mesh(
      getSharedGeo('thigh', () => new THREE.BoxGeometry(0.24, 0.62, 0.26)),
      armorMat
    );
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(
      getSharedGeo('boot', () => new THREE.BoxGeometry(0.27, 0.24, 0.38)),
      mats.rubberGrip
    );
    boot.position.set(0, -0.73, 0.05);
    boot.castShadow = true;
    leg.add(thigh, boot);
    return leg;
  };
  const leftLeg = buildLeg(-0.18);
  const rightLeg = buildLeg(0.18);
  group.add(leftLeg, rightLeg);

  // Torso (primary hit body)
  const bodyMesh = new THREE.Mesh(
    getSharedGeo('torso', () => new THREE.BoxGeometry(0.66, 0.78, 0.38)),
    armorMat
  );
  bodyMesh.position.y = 1.24;
  bodyMesh.castShadow = true;
  bodyMesh.userData = { enemyId: id, hitZone: 'body' };
  group.add(bodyMesh);

  // Chest tactical armor plate & core light strip
  const chestPlate = new THREE.Mesh(
    getSharedGeo('chest', () => new THREE.BoxGeometry(0.56, 0.42, 0.14)),
    mats.darkSteel
  );
  chestPlate.position.set(0, 1.32, 0.21);
  chestPlate.userData = { enemyId: id, hitZone: 'body' };
  group.add(chestPlate);

  const coreStrip = new THREE.Mesh(
    getSharedGeo('core', () => new THREE.BoxGeometry(0.26, 0.08, 0.04)),
    visorMat
  );
  coreStrip.position.set(0, 1.38, 0.29);
  group.add(coreStrip);

  // Backpack power unit
  const pack = new THREE.Mesh(
    getSharedGeo('pack', () => new THREE.BoxGeometry(0.46, 0.56, 0.24)),
    mats.bunkerTrim
  );
  pack.position.set(0, 1.3, -0.26);
  pack.castShadow = true;
  pack.userData = { enemyId: id, hitZone: 'body' };
  group.add(pack);

  // Shoulder pauldrons
  const pauldronGeo = getSharedGeo('pauldron', () => new THREE.BoxGeometry(0.26, 0.26, 0.34));
  const pL = new THREE.Mesh(pauldronGeo, isHeavy ? mats.accentOrangeGlow : mats.bunkerTrim);
  pL.position.set(-0.44, 1.5, 0);
  const pR = pL.clone();
  pR.position.x = 0.44;
  group.add(pL, pR);

  // Helmet / Head (headshot hitbox!)
  const headMesh = new THREE.Mesh(
    getSharedGeo('head', () => new THREE.BoxGeometry(0.38, 0.38, 0.4)),
    armorMat
  );
  headMesh.position.y = 1.84;
  headMesh.castShadow = true;
  headMesh.userData = { enemyId: id, hitZone: 'head' };
  group.add(headMesh);

  // Glowing visor
  const visor = new THREE.Mesh(
    getSharedGeo('visor', () => new THREE.BoxGeometry(0.34, 0.11, 0.08)),
    visorMat
  );
  visor.position.set(0, 1.85, 0.2);
  visor.userData = { enemyId: id, hitZone: 'head' };
  group.add(visor);

  // Enemy weapon arm + compact rifle pointing +Z (toward player when lookAt)
  const armR = new THREE.Mesh(
    getSharedGeo('arm', () => new THREE.BoxGeometry(0.18, 0.2, 0.54)),
    armorMat
  );
  armR.position.set(0.42, 1.28, 0.24);
  group.add(armR);

  const gun = new THREE.Mesh(
    getSharedGeo('egun', () => new THREE.BoxGeometry(0.1, 0.14, 0.68)),
    mats.darkSteel
  );
  gun.position.set(0.42, 1.28, 0.64);
  group.add(gun);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.42, 1.28, 1.0);
  group.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(
    getSharedGeo('eflash', () => new THREE.SphereGeometry(0.18, 8, 8)),
    flashMat
  );
  muzzleFlash.position.copy(muzzlePoint.position);
  group.add(muzzleFlash);

  // Floating diegetic health bar above helmet
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.38, 0);
  const hpBg = new THREE.Mesh(getSharedGeo('hpbg', () => new THREE.PlaneGeometry(0.92, 0.11)), hpBgMat);
  const hpBarFill = new THREE.Mesh(getSharedGeo('hpfill', () => new THREE.PlaneGeometry(0.86, 0.07)), hpFillMat);
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBg, hpBarFill);
  hpBarGroup.visible = false;
  group.add(hpBarGroup);

  const baseHp = isHeavy ? 190 : isStriker ? 75 : 100;
  const maxHp = Math.round(baseHp * hpScale);
  const baseSpeed = isHeavy ? 3.2 : isStriker ? 6.2 : 4.6;
  const baseDamage = isHeavy ? 15 : isStriker ? 8 : 10;
  const scoreValue = isHeavy ? 250 : isStriker ? 130 : 100;

  return {
    id,
    tier,
    group,
    hitMeshes: [bodyMesh, headMesh, chestPlate, visor, pack],
    bodyMesh,
    headMesh,
    leftLeg,
    rightLeg,
    muzzlePoint,
    muzzleFlash,
    hpBarFill,
    hpBarGroup,
    armorMat,
    visorMat,
    position: spawnPos.clone(),
    velocity: new THREE.Vector3(),
    hp: maxHp,
    maxHp,
    speed: baseSpeed * speedScale,
    damage: Math.round(baseDamage * damageScale),
    scoreValue,
    radius: isHeavy ? 0.85 : 0.65,
    fireCooldown: 1.0 + Math.random() * 1.4,
    telegraphTimer: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeTimer: 1.2 + Math.random() * 2.0,
    strideTime: Math.random() * 10,
    hitFlashTimer: 0,
    muzzleFlashTimer: 0,
    alive: true,
    deathTimer: 0,
    dispose: () => {
      armorMat.dispose();
      visorMat.dispose();
      flashMat.dispose();
      hpBgMat.dispose();
      hpFillMat.dispose();
    },
  };
}
