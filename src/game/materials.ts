import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface MaterialLibrary {
  concreteFloor: THREE.MeshStandardMaterial;
  bunkerWall: THREE.MeshStandardMaterial;
  bunkerTrim: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  brushedGunmetal: THREE.MeshStandardMaterial;
  olivePolymer: THREE.MeshStandardMaterial;
  rubberGrip: THREE.MeshStandardMaterial;
  containerOlive: THREE.MeshStandardMaterial;
  containerSlate: THREE.MeshStandardMaterial;
  containerOrange: THREE.MeshStandardMaterial;
  hazardStripe: THREE.MeshStandardMaterial;
  crate: THREE.MeshStandardMaterial;
  outerTerrain: THREE.MeshStandardMaterial;
  ridgeRock: THREE.MeshStandardMaterial;
  accentOrangeGlow: THREE.MeshStandardMaterial;
  accentGreenGlow: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  glassFence: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createMaterialLibrary(textures: ProceduralTextureSet): MaterialLibrary {
  const concreteFloor = new THREE.MeshStandardMaterial({
    map: textures.concreteFloor,
    bumpMap: textures.concreteFloorBump,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.05,
  });

  const bunkerWall = new THREE.MeshStandardMaterial({
    map: textures.bunkerWall,
    bumpMap: textures.bunkerWallBump,
    bumpScale: 0.04,
    roughness: 0.86,
    metalness: 0.08,
  });

  const bunkerTrim = new THREE.MeshStandardMaterial({
    color: 0x262d32,
    roughness: 0.48,
    metalness: 0.62,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x1c2126,
    roughness: 0.36,
    metalness: 0.82,
  });

  const brushedGunmetal = new THREE.MeshStandardMaterial({
    color: 0x3b444b,
    roughness: 0.28,
    metalness: 0.88,
  });

  const olivePolymer = new THREE.MeshStandardMaterial({
    color: 0x3f4c39,
    roughness: 0.68,
    metalness: 0.08,
  });

  const rubberGrip = new THREE.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.92,
    metalness: 0.04,
  });

  const containerOlive = new THREE.MeshStandardMaterial({
    map: textures.containerOlive,
    bumpMap: textures.containerBump,
    bumpScale: 0.06,
    roughness: 0.56,
    metalness: 0.46,
  });

  const containerSlate = new THREE.MeshStandardMaterial({
    map: textures.containerSlate,
    bumpMap: textures.containerBump,
    bumpScale: 0.06,
    roughness: 0.48,
    metalness: 0.55,
  });

  const containerOrange = new THREE.MeshStandardMaterial({
    map: textures.containerOrange,
    bumpMap: textures.containerBump,
    bumpScale: 0.06,
    roughness: 0.52,
    metalness: 0.42,
  });

  const hazardStripe = new THREE.MeshStandardMaterial({
    map: textures.hazardStripe,
    roughness: 0.62,
    metalness: 0.22,
  });

  const crate = new THREE.MeshStandardMaterial({
    map: textures.crateAlbedo,
    roughness: 0.72,
    metalness: 0.16,
  });

  const outerTerrain = new THREE.MeshStandardMaterial({
    map: textures.outerTerrain,
    roughness: 0.96,
    metalness: 0.02,
  });

  const ridgeRock = new THREE.MeshStandardMaterial({
    color: 0x4b443b,
    roughness: 0.94,
    metalness: 0.03,
  });

  const accentOrangeGlow = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.1,
  });

  const accentGreenGlow = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.3,
    roughness: 0.3,
    metalness: 0.1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  const glassFence = new THREE.MeshStandardMaterial({
    color: 0x7a96a3,
    transparent: true,
    opacity: 0.28,
    roughness: 0.15,
    metalness: 0.6,
    side: THREE.DoubleSide,
  });

  const list: THREE.Material[] = [
    concreteFloor,
    bunkerWall,
    bunkerTrim,
    darkSteel,
    brushedGunmetal,
    olivePolymer,
    rubberGrip,
    containerOlive,
    containerSlate,
    containerOrange,
    hazardStripe,
    crate,
    outerTerrain,
    ridgeRock,
    accentOrangeGlow,
    accentGreenGlow,
    contactShadow,
    glassFence,
  ];

  return {
    concreteFloor,
    bunkerWall,
    bunkerTrim,
    darkSteel,
    brushedGunmetal,
    olivePolymer,
    rubberGrip,
    containerOlive,
    containerSlate,
    containerOrange,
    hazardStripe,
    crate,
    outerTerrain,
    ridgeRock,
    accentOrangeGlow,
    accentGreenGlow,
    contactShadow,
    glassFence,
    dispose: () => {
      list.forEach((m) => m.dispose());
    },
  };
}
