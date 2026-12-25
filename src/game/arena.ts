import * as THREE from 'three';
import type { MaterialLibrary } from './materials';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  bulletOnly?: boolean;
}

export interface WalkableSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  heightAt: (x: number, z: number) => number;
}

export interface PickupItem {
  id: string;
  kind: 'health' | 'ammo';
  position: THREE.Vector3;
  group: THREE.Group;
  ring: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
}

export interface ArenaData {
  group: THREE.Group;
  colliders: BoxCollider[];
  surfaces: WalkableSurface[];
  raycastMeshes: THREE.Object3D[];
  enemySpawnPoints: THREE.Vector3[];
  playerSpawn: { x: number; y: number; z: number; yaw: number };
  pickups: PickupItem[];
  radarDish: THREE.Object3D;
  arenaHalfSize: number;
  dispose: () => void;
}

export const ARENA_HALF_SIZE = 28;

export function buildArena(mats: MaterialLibrary): ArenaData {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const surfaces: WalkableSurface[] = [];
  const raycastMeshes: THREE.Object3D[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const pickups: PickupItem[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    yBottom: number,
    z: number,
    mat: THREE.Material,
    collide = true,
    castShadow = true,
    receiveShadow = true
  ): THREE.Mesh => {
    const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yBottom + h / 2, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: yBottom,
        maxY: yBottom + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
      raycastMeshes.push(mesh);
    }
    return mesh;
  };

  // --- Extended desert-industrial outer terrain (never boxed in a floating void) ---
  const outerGeo = trackGeo(new THREE.PlaneGeometry(280, 280));
  outerGeo.rotateX(-Math.PI / 2);
  const outerMesh = new THREE.Mesh(outerGeo, mats.outerTerrain);
  outerMesh.position.y = -0.06;
  outerMesh.receiveShadow = true;
  group.add(outerMesh);

  // --- Playable tactical concrete pad ---
  const floorSize = ARENA_HALF_SIZE * 2 + 2;
  const floorGeo = trackGeo(new THREE.BoxGeometry(floorSize, 0.2, floorSize));
  const floorMesh = new THREE.Mesh(floorGeo, mats.concreteFloor);
  floorMesh.position.set(0, -0.1, 0);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);
  raycastMeshes.push(floorMesh);

  // Subtle tactical ground lane striping (raised 0.025m to avoid Z-fighting)
  const stripeMat = mats.hazardStripe;
  const addFloorLine = (w: number, d: number, x: number, z: number, mat: THREE.Material) => {
    const g = trackGeo(new THREE.BoxGeometry(w, 0.02, d));
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0.01, z);
    m.receiveShadow = true;
    group.add(m);
  };
  addFloorLine(0.35, 36, -12.5, 0, mats.bunkerTrim);
  addFloorLine(0.35, 36, 12.5, 0, mats.bunkerTrim);
  addFloorLine(36, 0.35, 0, -12.5, mats.bunkerTrim);
  addFloorLine(36, 0.35, 0, 12.5, mats.bunkerTrim);
  addFloorLine(12, 0.5, 0, -25.2, stripeMat);
  addFloorLine(12, 0.5, 0, 25.2, stripeMat);

  // --- Distant rock ridge & mesa ring surrounding the outpost ---
  const ridgeGeo = trackGeo(new THREE.ConeGeometry(16, 18, 7));
  const ridgeCount = 26;
  const ridgeInst = new THREE.InstancedMesh(ridgeGeo, mats.ridgeRock, ridgeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ridgeCount; i++) {
    const angle = (i / ridgeCount) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = 74 + (i % 3) * 16 + Math.sin(i * 3.1) * 6;
    const scaleX = 1.4 + (i % 4) * 0.35;
    const scaleY = 0.75 + (i % 5) * 0.28;
    dummy.position.set(Math.cos(angle) * dist, (scaleY * 18) / 2 - 2.5, Math.sin(angle) * dist);
    dummy.rotation.set(0, angle + i * 0.5, 0);
    dummy.scale.set(scaleX, scaleY, 1.2 + (i % 3) * 0.3);
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.computeBoundingSphere();
  group.add(ridgeInst);

  // Distant industrial silo & tower silhouettes outside perimeter for depth
  const buildDistantSilo = (x: number, z: number, h: number, r: number) => {
    const body = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r, h, 14)), mats.bunkerWall);
    body.position.set(x, h / 2, z);
    group.add(body);
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.9, 14)), mats.darkSteel);
    cap.position.set(x, h + 0.45, z);
    group.add(cap);
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 8, 8)), mats.accentOrangeGlow);
    beacon.position.set(x, h + 1.4, z);
    group.add(beacon);
  };
  buildDistantSilo(-44, -38, 18, 4.2);
  buildDistantSilo(-36, -44, 13, 3.2);
  buildDistantSilo(45, -36, 21, 3.8);
  buildDistantSilo(46, 40, 16, 4.4);
  buildDistantSilo(-46, 38, 14, 3.6);

  // --- Perimeter concrete fortified walls + top rail ---
  const wallH = 4.2;
  const wallT = 1.4;
  const p = ARENA_HALF_SIZE;
  // North & South
  addBox(p * 2 + wallT, wallH, wallT, 0, 0, -p - wallT / 2, mats.bunkerWall, true);
  addBox(p * 2 + wallT, wallH, wallT, 0, 0, p + wallT / 2, mats.bunkerWall, true);
  // West & East
  addBox(wallT, wallH, p * 2 + wallT, -p - wallT / 2, 0, 0, mats.bunkerWall, true);
  addBox(wallT, wallH, p * 2 + wallT, p + wallT / 2, 0, 0, mats.bunkerWall, true);

  // Metal coping caps along perimeter walls
  addBox(p * 2 + wallT + 0.2, 0.35, wallT + 0.3, 0, wallH, -p - wallT / 2, mats.bunkerTrim, false, false);
  addBox(p * 2 + wallT + 0.2, 0.35, wallT + 0.3, 0, wallH, p + wallT / 2, mats.bunkerTrim, false, false);
  addBox(wallT + 0.3, 0.35, p * 2 + wallT + 0.2, -p - wallT / 2, wallH, 0, mats.bunkerTrim, false, false);
  addBox(wallT + 0.3, 0.35, p * 2 + wallT + 0.2, p + wallT / 2, wallH, 0, mats.bunkerTrim, false, false);

  // Buttress pillars along perimeter walls (InstancedMesh-like visual structure)
  for (let i = -24; i <= 24; i += 12) {
    addBox(1.1, 4.7, 0.55, i, 0, -p + 0.25, mats.bunkerTrim, false);
    addBox(1.1, 4.7, 0.55, i, 0, p - 0.25, mats.bunkerTrim, false);
    addBox(0.55, 4.7, 1.1, -p + 0.25, 0, i, mats.bunkerTrim, false);
    addBox(0.55, 4.7, 1.1, p - 0.25, 0, i, mats.bunkerTrim, false);
  }

  // --- 4 Corner Watchtowers (composite multi-part models) ---
  const buildWatchtower = (cx: number, cz: number, lightMat: THREE.Material) => {
    const tower = new THREE.Group();
    tower.position.set(cx, 0, cz);
    const legGeo = trackGeo(new THREE.BoxGeometry(0.45, 7.6, 0.45));
    for (const lx of [-1.8, 1.8]) {
      for (const lz of [-1.8, 1.8]) {
        const leg = new THREE.Mesh(legGeo, mats.darkSteel);
        leg.position.set(lx, 3.8, lz);
        leg.castShadow = true;
        tower.add(leg);
      }
    }
    const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.45, 4.8)), mats.bunkerTrim);
    deck.position.y = 7.4;
    deck.castShadow = true;
    tower.add(deck);
    // Low guard wall around deck
    const rN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 1.1, 0.25)), mats.olivePolymer);
    rN.position.set(0, 8.15, -2.28);
    tower.add(rN);
    const rS = rN.clone();
    rS.position.z = 2.28;
    tower.add(rS);
    const rW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 1.1, 4.8)), mats.olivePolymer);
    rW.position.set(-2.28, 8.15, 0);
    tower.add(rW);
    const rE = rW.clone();
    rE.position.x = 2.28;
    tower.add(rE);
    // Canopy struts & roof
    for (const lx of [-2.0, 2.0]) {
      for (const lz of [-2.0, 2.0]) {
        const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 2.6, 0.22)), mats.darkSteel);
        post.position.set(lx, 8.9, lz);
        tower.add(post);
      }
    }
    const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.35, 5.6)), mats.darkSteel);
    roof.position.y = 10.3;
    roof.castShadow = true;
    tower.add(roof);
    // Glowing tactical floodlight strip
    const lamp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.24, 0.3)), lightMat);
    lamp.position.set(0, 7.15, cz < 0 ? 2.15 : -2.15);
    tower.add(lamp);
    group.add(tower);
  };
  buildWatchtower(-p + 1.5, -p + 1.5, mats.accentOrangeGlow);
  buildWatchtower(p - 1.5, -p + 1.5, mats.accentGreenGlow);
  buildWatchtower(-p + 1.5, p - 1.5, mats.accentGreenGlow);
  buildWatchtower(p - 1.5, p - 1.5, mats.accentOrangeGlow);

  // --- Central Multi-Level Command Platform with Walkable Ramps ---
  const platW = 10;
  const platD = 9;
  const platH = 1.9;
  // Base deck
  addBox(platW, platH, platD, 0, 0, 0, mats.bunkerWall, true);
  // Deck trim edge
  addBox(platW + 0.3, 0.22, platD + 0.3, 0, platH - 0.11, 0, mats.hazardStripe, false, false);
  // Walkable surface on top of central platform
  surfaces.push({
    minX: -platW / 2,
    maxX: platW / 2,
    minZ: -platD / 2,
    maxZ: platD / 2,
    heightAt: () => platH,
  });

  // Low tactical parapet walls on East/West edges of central deck
  addBox(0.5, 1.05, 3.2, -platW / 2 + 0.25, platH, -2.5, mats.bunkerTrim, true);
  addBox(0.5, 1.05, 3.2, -platW / 2 + 0.25, platH, 2.5, mats.bunkerTrim, true);
  addBox(0.5, 1.05, 3.2, platW / 2 - 0.25, platH, -2.5, mats.bunkerTrim, true);
  addBox(0.5, 1.05, 3.2, platW / 2 - 0.25, platH, 2.5, mats.bunkerTrim, true);

  // Build sloped ramps (North z from -10.5 to -4.5, South z from 4.5 to 10.5)
  const buildRamp = (zStart: number, zEnd: number, width: number) => {
    const zMin = Math.min(zStart, zEnd);
    const zMax = Math.max(zStart, zEnd);
    const len = zMax - zMin;
    const slopeLen = Math.hypot(len, platH);
    const angle = Math.atan2(platH, len);
    const geo = trackGeo(new THREE.BoxGeometry(width, 0.28, slopeLen));
    const mesh = new THREE.Mesh(geo, mats.bunkerTrim);
    mesh.position.set(0, platH / 2 - 0.08, (zMin + zMax) / 2);
    // zStart is bottom, zEnd is top
    mesh.rotation.x = zStart < zEnd ? -angle : angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    raycastMeshes.push(mesh);

    // Side safety curbs on ramp
    const curbGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.45, slopeLen));
    for (const sx of [-width / 2, width / 2]) {
      const curb = new THREE.Mesh(curbGeo, mats.hazardStripe);
      curb.position.set(sx, platH / 2 + 0.14, (zMin + zMax) / 2);
      curb.rotation.x = zStart < zEnd ? -angle : angle;
      group.add(curb);
    }

    surfaces.push({
      minX: -width / 2,
      maxX: width / 2,
      minZ: zMin,
      maxZ: zMax,
      heightAt: (_x, z) => {
        const t = THREE.MathUtils.clamp((z - zStart) / (zEnd - zStart), 0, 1);
        return t * platH;
      },
    });
  };
  buildRamp(-10.2, -platD / 2, 4.0);
  buildRamp(10.2, platD / 2, 4.0);

  // Overhead tactical gantry arch over central platform
  for (const gx of [-platW / 2 + 0.5, platW / 2 - 0.5]) {
    addBox(0.55, 6.2, 0.55, gx, platH, 0, mats.darkSteel, true);
  }
  addBox(platW + 1.2, 0.85, 0.9, 0, platH + 6.0, 0, mats.darkSteel, false);
  // Dual glowing tactical strip on gantry beam
  addBox(4.0, 0.18, 0.98, -2.1, platH + 6.32, 0, mats.accentOrangeGlow, false, false);
  addBox(4.0, 0.18, 0.98, 2.1, platH + 6.32, 0, mats.accentGreenGlow, false, false);

  // Spinning radar dish mounted on top of the gantry
  const radarDish = new THREE.Group();
  radarDish.position.set(0, platH + 6.9, 0);
  const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 10)), mats.brushedGunmetal);
  mast.position.y = 0.7;
  radarDish.add(mast);
  const dish = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.5, 0.35, 0.6, 16, 1, true)),
    mats.bunkerTrim
  );
  dish.position.set(0, 1.6, 0.4);
  dish.rotation.x = Math.PI * 0.35;
  radarDish.add(dish);
  const dishNode = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 10, 10)), mats.accentOrangeGlow);
  dishNode.position.set(0, 1.9, 0.9);
  radarDish.add(dishNode);
  group.add(radarDish);

  // --- Shipping Containers (primary sightline breakers & flanking cover) ---
  const addContainer = (x: number, z: number, lenX: number, lenZ: number, h: number, mat: THREE.Material, yBottom = 0) => {
    addBox(lenX, h, lenZ, x, yBottom, z, mat, true);
    // Corner locking steel posts
    const capGeo = trackGeo(new THREE.BoxGeometry(0.28, h + 0.08, 0.28));
    for (const cx of [-lenX / 2 + 0.1, lenX / 2 - 0.1]) {
      for (const cz of [-lenZ / 2 + 0.1, lenZ / 2 - 0.1]) {
        const post = new THREE.Mesh(capGeo, mats.darkSteel);
        post.position.set(x + cx, yBottom + h / 2, z + cz);
        group.add(post);
      }
    }
  };

  // West lane containers (stacked pair for iconic verticality!)
  addContainer(-16.5, -6, 3.0, 7.6, 2.9, mats.containerOlive, 0);
  addContainer(-16.5, -6.4, 2.8, 6.2, 2.7, mats.containerOrange, 2.9);
  addContainer(-17.5, 11.5, 7.4, 3.0, 2.9, mats.containerSlate, 0);

  // East lane containers
  addContainer(16.5, 6, 3.0, 7.6, 2.9, mats.containerSlate, 0);
  addContainer(16.5, 6.2, 2.8, 6.0, 2.7, mats.containerOlive, 2.9);
  addContainer(17.5, -11.5, 7.4, 3.0, 2.9, mats.containerOrange, 0);

  // North & South angled flank bunkers/containers
  addContainer(-10, -18.5, 6.4, 2.8, 2.8, mats.containerSlate, 0);
  addContainer(10, 18.5, 6.4, 2.8, 2.8, mats.containerOlive, 0);

  // --- Low concrete Jersey barriers for waist-high firefights ---
  const addBarrier = (x: number, z: number, horizontal: boolean) => {
    const w = horizontal ? 3.8 : 0.75;
    const d = horizontal ? 0.75 : 3.8;
    addBox(w, 1.15, d, x, 0, z, mats.bunkerWall, true);
    addBox(w + 0.08, 0.2, d + 0.08, x, 0.95, z, mats.hazardStripe, false, false);
  };
  addBarrier(-9.5, -1.8, false);
  addBarrier(9.5, 1.8, false);
  addBarrier(-6.2, 13.8, true);
  addBarrier(6.2, -13.8, true);
  addBarrier(0, -19.5, true);
  addBarrier(0, 19.5, true);

  // --- Tactical supply crate clusters ---
  const addCrate = (x: number, z: number, s: number, yBottom = 0) => {
    addBox(s, s, s, x, yBottom, z, mats.crate, true);
  };
  addCrate(-11.5, 8.2, 1.45);
  addCrate(-11.2, 6.7, 1.15);
  addCrate(-11.4, 8.2, 1.0, 1.45);

  addCrate(11.5, -8.2, 1.45);
  addCrate(11.2, -6.7, 1.15);
  addCrate(11.4, -8.2, 1.0, 1.45);

  addCrate(-21.5, 2.2, 1.5);
  addCrate(-21.5, 3.8, 1.2);
  addCrate(21.5, -2.2, 1.5);
  addCrate(21.5, -3.8, 1.2);

  addCrate(19.5, 18.5, 1.55);
  addCrate(-19.5, -18.5, 1.55);

  // --- Glowing Tactical Pickups (Health + Ammo pads) ---
  const buildPickup = (id: string, kind: 'health' | 'ammo', x: number, y: number, z: number) => {
    const pGroup = new THREE.Group();
    pGroup.position.set(x, y, z);

    // Ground pad base (static child added to arena group)
    const pad = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.05, 0.1, 16)), mats.darkSteel);
    pad.position.set(x, y + 0.05, z);
    group.add(pad);

    const ringMat = kind === 'health' ? mats.accentGreenGlow : mats.accentOrangeGlow;
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.76, 0.055, 8, 24)), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y + 0.12, z);
    group.add(ring);

    if (kind === 'health') {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.42, 0.48)), mats.olivePolymer);
      pGroup.add(box);
      const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.1, 0.52)), mats.accentGreenGlow);
      const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.3, 0.52)), mats.accentGreenGlow);
      pGroup.add(crossH, crossV);
    } else {
      const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.72, 0.38, 0.44)), mats.darkSteel);
      pGroup.add(box);
      const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.76, 0.12, 0.48)), mats.accentOrangeGlow);
      band.position.y = 0.04;
      pGroup.add(band);
    }

    pGroup.position.y = y + 0.85;
    group.add(pGroup);

    pickups.push({
      id,
      kind,
      position: new THREE.Vector3(x, y + 0.85, z),
      group: pGroup,
      ring,
      active: true,
      respawnTimer: 0,
    });
  };

  // Central deck reward pickup + perimeter tactical pickups
  buildPickup('hp_center', 'health', 0, platH, 0);
  buildPickup('ammo_west', 'ammo', -21, 0, -10.5);
  buildPickup('ammo_east', 'ammo', 21, 0, 10.5);
  buildPickup('hp_north', 'health', 12, 0, -21);
  buildPickup('hp_south', 'health', -12, 0, 21);

  // --- Enemy Spawn Locations around outer tactical quadrants ---
  const enemySpawnPoints = [
    new THREE.Vector3(-22, 0, -22),
    new THREE.Vector3(22, 0, -22),
    new THREE.Vector3(-22, 0, 18),
    new THREE.Vector3(22, 0, 21),
    new THREE.Vector3(-6, 0, -23.5),
    new THREE.Vector3(14, 0, -22.5),
    new THREE.Vector3(-23.5, 0, 7.5),
    new THREE.Vector3(23.5, 0, -6.5),
    new THREE.Vector3(11.5, 0, 23),
    new THREE.Vector3(-12, 0, 22.5),
  ];

  // Clear player spawn facing the central bunker & gantry
  const playerSpawn = { x: 0, y: 0, z: 22.2, yaw: 0 };

  return {
    group,
    colliders,
    surfaces,
    raycastMeshes,
    enemySpawnPoints,
    playerSpawn,
    pickups,
    radarDish,
    arenaHalfSize: ARENA_HALF_SIZE,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
