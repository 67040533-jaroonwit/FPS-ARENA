import * as THREE from 'three';
import type { MaterialLibrary } from './materials';
import type { ProceduralTextureSet } from './textures';

export interface WeaponRig {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  update: (
    dt: number,
    moveSpeedRatio: number,
    isGrounded: boolean,
    isSprinting: boolean,
    isAiming: boolean,
    reloading: boolean,
    reloadProgress: number
  ) => void;
  triggerFire: () => void;
  addSway: (dx: number, dy: number) => void;
  reset: () => void;
  dispose: () => void;
}

/**
 * Multi-part procedural tactical assault rifle (M4-X) mounted directly to the FPS camera.
 */
export function createWeaponRig(mats: MaterialLibrary, textures: ProceduralTextureSet): WeaponRig {
  const root = new THREE.Group();
  const gunPivot = new THREE.Group();
  root.add(gunPivot);

  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  // Base resting hip-fire offset (lower-right corner so center reticle stays clean)
  const hipPos = new THREE.Vector3(0.28, -0.25, -0.48);
  const adsPos = new THREE.Vector3(0.0, -0.172, -0.37);
  const sprintPos = new THREE.Vector3(0.24, -0.31, -0.42);
  gunPivot.position.copy(hipPos);

  // --- 1. Upper & Lower Receiver ---
  const upperReceiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.072, 0.34)), mats.brushedGunmetal);
  upperReceiver.position.set(0, 0.02, -0.02);
  gunPivot.add(upperReceiver);

  const lowerReceiver = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.056, 0.24)), mats.darkSteel);
  lowerReceiver.position.set(0, -0.036, 0.02);
  gunPivot.add(lowerReceiver);

  // Olive polymer side accent panel
  const cheekStripL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.076, 0.022, 0.16)), mats.olivePolymer);
  cheekStripL.position.set(0, 0.012, -0.04);
  gunPivot.add(cheekStripL);

  // --- 2. Perforated Handguard & Top Picatinny Rail ---
  const handguard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.066, 0.062, 0.29)), mats.darkSteel);
  handguard.position.set(0, 0.018, -0.32);
  gunPivot.add(handguard);

  const topRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.016, 0.56)), mats.rubberGrip);
  topRail.position.set(0, 0.064, -0.16);
  gunPivot.add(topRail);

  // --- 3. Fluted Barrel & Tactical Suppressor/Muzzle Brake ---
  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.016, 0.24, 12)), mats.brushedGunmetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.022, -0.52);
  gunPivot.add(barrel);

  const muzzleBrake = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.02, 0.11, 12)), mats.darkSteel);
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.022, -0.64);
  gunPivot.add(muzzleBrake);

  const orangeBand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.014, 12)), mats.accentOrangeGlow);
  orangeBand.rotation.x = Math.PI / 2;
  orangeBand.position.set(0, 0.022, -0.605);
  gunPivot.add(orangeBand);

  // --- 4. Holographic Red-Dot Optic with Glowing Reticle ---
  const sightFrame = new THREE.Group();
  sightFrame.position.set(0, 0.098, -0.04);
  gunPivot.add(sightFrame);

  const sightBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.022, 0.095)), mats.darkSteel);
  sightBase.position.y = -0.016;
  sightFrame.add(sightBase);

  const hoodL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.008, 0.052, 0.072)), mats.darkSteel);
  hoodL.position.set(-0.024, 0.018, 0);
  const hoodR = hoodL.clone();
  hoodR.position.x = 0.024;
  const hoodT = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.008, 0.072)), mats.darkSteel);
  hoodT.position.set(0, 0.044, 0);
  sightFrame.add(hoodL, hoodR, hoodT);

  const lensMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const lens = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.042, 0.042)), lensMat);
  lens.position.set(0, 0.018, 0.01);
  sightFrame.add(lens);

  const dotMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const holoDot = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.0036, 12)), dotMat);
  holoDot.position.set(0, 0.018, 0.012);
  sightFrame.add(holoDot);

  // --- 5. Side Laser Module ---
  const laserBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.028, 0.11)), mats.olivePolymer);
  laserBox.position.set(0.044, 0.024, -0.34);
  gunPivot.add(laserBox);
  const laserLens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10)), mats.accentGreenGlow);
  laserLens.rotation.x = Math.PI / 2;
  laserLens.position.set(0.044, 0.024, -0.398);
  gunPivot.add(laserLens);

  // --- 6. Angled Foregrip & Pistol Grip ---
  const foregrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.036, 0.088, 0.042)), mats.rubberGrip);
  foregrip.position.set(0, -0.048, -0.29);
  foregrip.rotation.x = -0.24;
  gunPivot.add(foregrip);

  const pistolGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.125, 0.052)), mats.rubberGrip);
  pistolGrip.position.set(0, -0.098, 0.11);
  pistolGrip.rotation.x = 0.28;
  gunPivot.add(pistolGrip);

  // --- 7. Animated Detachable Magazine ---
  const magazine = new THREE.Group();
  const magBasePos = new THREE.Vector3(0, -0.102, -0.06);
  magazine.position.copy(magBasePos);
  const magBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.14, 0.062)), mats.darkSteel);
  magBody.rotation.x = -0.16;
  magazine.add(magBody);
  const magStripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.018, 0.054)), mats.accentOrangeGlow);
  magStripe.position.set(0, -0.038, -0.008);
  magStripe.rotation.x = -0.16;
  magazine.add(magStripe);
  gunPivot.add(magazine);

  // --- 8. Animated Bolt Carrier Handle ---
  const bolt = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.016, 0.075)), mats.brushedGunmetal);
  const boltBaseZ = -0.02;
  bolt.position.set(0.039, 0.03, boltBaseZ);
  gunPivot.add(bolt);

  // --- 9. Buttstock ---
  const stockTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 10)), mats.brushedGunmetal);
  stockTube.rotation.x = Math.PI / 2;
  stockTube.position.set(0, 0.014, 0.22);
  gunPivot.add(stockTube);

  const stockPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.054, 0.125, 0.075)), mats.olivePolymer);
  stockPad.position.set(0, -0.015, 0.305);
  gunPivot.add(stockPad);

  // --- 10. Rear Ammo Readout Strip (diegetic glow bar) ---
  const backStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.01, 0.008)), mats.accentGreenGlow);
  backStrip.position.set(0, 0.036, 0.152);
  gunPivot.add(backStrip);

  // --- 11. Muzzle Point & Flash Sprite ---
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.022, -0.71);
  gunPivot.add(muzzlePoint);

  const flashMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.muzzleFlash,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const flashPlaneA = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.32)), flashMat);
  flashPlaneA.position.copy(muzzlePoint.position);
  const flashPlaneB = flashPlaneA.clone();
  flashPlaneB.rotation.z = Math.PI / 4;
  gunPivot.add(flashPlaneA, flashPlaneB);

  const muzzleLight = new THREE.PointLight(0xffaa55, 0, 7, 2);
  muzzleLight.position.set(0, 0.022, -0.78);
  gunPivot.add(muzzleLight);

  // --- Animation State ---
  let recoilKick = 0;
  let recoilPitch = 0;
  let flashTimer = 0;
  let bobTime = 0;
  let swayX = 0;
  let swayY = 0;
  const targetPos = new THREE.Vector3();

  const triggerFire = () => {
    recoilKick = Math.min(0.085, recoilKick + 0.055);
    recoilPitch = Math.min(0.16, recoilPitch + 0.095);
    flashTimer = 0.055;
    flashPlaneA.rotation.z = Math.random() * Math.PI;
    flashPlaneB.rotation.z = flashPlaneA.rotation.z + Math.PI / 4;
    const sc = 0.85 + Math.random() * 0.45;
    flashPlaneA.scale.set(sc, sc, 1);
    flashPlaneB.scale.set(sc, sc, 1);
  };

  const addSway = (dx: number, dy: number) => {
    swayX = THREE.MathUtils.clamp(swayX - dx * 0.00022, -0.04, 0.04);
    swayY = THREE.MathUtils.clamp(swayY + dy * 0.00022, -0.032, 0.032);
  };

  const update = (
    dt: number,
    moveSpeedRatio: number,
    isGrounded: boolean,
    isSprinting: boolean,
    isAiming: boolean,
    reloading: boolean,
    reloadProgress: number
  ) => {
    // Exponential recovery
    recoilKick = THREE.MathUtils.damp(recoilKick, 0, 18, dt);
    recoilPitch = THREE.MathUtils.damp(recoilPitch, 0, 15, dt);
    swayX = THREE.MathUtils.damp(swayX, 0, 10, dt);
    swayY = THREE.MathUtils.damp(swayY, 0, 10, dt);

    // Muzzle flash decay
    if (flashTimer > 0) {
      flashTimer = Math.max(0, flashTimer - dt);
      const t = flashTimer / 0.055;
      flashMat.opacity = t * 0.95;
      muzzleLight.intensity = t * 6.5;
    } else {
      flashMat.opacity = 0;
      muzzleLight.intensity = 0;
    }

    // Walk / sprint bob
    if (isGrounded && moveSpeedRatio > 0.08) {
      bobTime += dt * (isSprinting ? 12.5 : 8.5) * Math.max(0.5, moveSpeedRatio);
    } else {
      bobTime += dt * 1.4; // subtle idle breath
    }
    const bobAmp = isGrounded && moveSpeedRatio > 0.08 ? (isAiming ? 0.003 : isSprinting ? 0.018 : 0.009) : 0.0022;
    const bobX = Math.cos(bobTime) * bobAmp * 0.9;
    const bobY = Math.sin(bobTime * 2) * bobAmp * 0.7;

    // Base stance target
    if (isAiming && !isSprinting && !reloading) {
      targetPos.copy(adsPos);
    } else if (isSprinting && !reloading) {
      targetPos.copy(sprintPos);
    } else {
      targetPos.copy(hipPos);
    }

    let targetRotX = recoilPitch;
    let targetRotY = 0;
    let targetRotZ = 0;

    if (isSprinting && !reloading) {
      targetRotX -= 0.22;
      targetRotY += 0.34;
      targetRotZ += 0.14;
    }

    // Reload choreography: tilt gun, drop mag, insert new mag, rack bolt
    if (reloading) {
      const p = reloadProgress;
      const tiltEnv = Math.sin(Math.min(1, p / 0.92) * Math.PI);
      targetPos.y -= 0.055 * tiltEnv;
      targetPos.x -= 0.04 * tiltEnv;
      targetRotZ -= 0.42 * tiltEnv;
      targetRotX -= 0.16 * tiltEnv;

      if (p < 0.32) {
        const t = p / 0.32;
        magazine.position.y = magBasePos.y - t * 0.22;
        magazine.position.z = magBasePos.z + t * 0.03;
      } else if (p < 0.68) {
        const t = (p - 0.32) / 0.36;
        magazine.position.y = magBasePos.y - (1 - t) * 0.22;
        magazine.position.z = magBasePos.z + (1 - t) * 0.03;
      } else {
        magazine.position.copy(magBasePos);
      }

      if (p > 0.74 && p < 0.94) {
        const bt = Math.sin(((p - 0.74) / 0.2) * Math.PI);
        bolt.position.z = boltBaseZ + bt * 0.075;
      } else {
        bolt.position.z = boltBaseZ;
      }
    } else {
      magazine.position.copy(magBasePos);
      bolt.position.z = boltBaseZ + recoilKick * 0.8;
    }

    gunPivot.position.x = THREE.MathUtils.damp(gunPivot.position.x, targetPos.x + bobX + swayX, 14, dt);
    gunPivot.position.y = THREE.MathUtils.damp(gunPivot.position.y, targetPos.y + bobY + swayY, 14, dt);
    gunPivot.position.z = THREE.MathUtils.damp(gunPivot.position.z, targetPos.z + recoilKick, 16, dt);

    gunPivot.rotation.x = THREE.MathUtils.damp(gunPivot.rotation.x, targetRotX, 14, dt);
    gunPivot.rotation.y = THREE.MathUtils.damp(gunPivot.rotation.y, targetRotY + swayX * 1.6, 14, dt);
    gunPivot.rotation.z = THREE.MathUtils.damp(gunPivot.rotation.z, targetRotZ, 12, dt);
  };

  const reset = () => {
    recoilKick = 0;
    recoilPitch = 0;
    flashTimer = 0;
    swayX = 0;
    swayY = 0;
    flashMat.opacity = 0;
    muzzleLight.intensity = 0;
    gunPivot.position.copy(hipPos);
    gunPivot.rotation.set(0, 0, 0);
    magazine.position.copy(magBasePos);
    bolt.position.z = boltBaseZ;
  };

  return {
    root,
    muzzlePoint,
    update,
    triggerFire,
    addSway,
    reset,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
