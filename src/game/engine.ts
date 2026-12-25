import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildArena, type ArenaData, type BoxCollider } from './arena';
import { TacticalAudio } from './audio';
import { createEnemyUnit, type EnemyTier, type EnemyUnit } from './enemy';
import { createMaterialLibrary, type MaterialLibrary } from './materials';
import { loadRecords, saveRecords } from './storage';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  DIFFICULTIES,
  type DifficultyMode,
  type GamePhase,
  type HudSnapshot,
  type KillFeedItem,
  type MobileInputState,
  type RadarBlip,
  type SavedRecords,
} from './types';
import { createWeaponRig, type WeaponRig } from './weapon';

interface TracerEffect {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface EnemyBolt {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  damage: number;
  life: number;
  origin: THREE.Vector3;
}

const PLAYER_EYE_HEIGHT = 1.72;
const PLAYER_RADIUS = 0.52;
const PLAYER_HEIGHT = 1.85;
const GRAVITY = 24;
const JUMP_SPEED = 8.6;
const WALK_SPEED = 7.4;
const SPRINT_SPEED = 11.4;
const MAG_SIZE = 30;
const INITIAL_RESERVE = 150;
const RELOAD_DURATION = 1.45;
const FIRE_INTERVAL = 0.115; // ~520 RPM crisp tactical rifle
const BASE_DAMAGE = 38;
const COMBO_DURATION = 4.5;
const PICKUP_RESPAWN = 18;

// Reusable math objects (zero GC in hot loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _centerNdc = new THREE.Vector2(0, 0);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class FpsGameEngine {
  private mount: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private materials: MaterialLibrary;
  private arena: ArenaData;
  private weapon: WeaponRig;
  private audio: TacticalAudio;
  private records: SavedRecords;

  private raycaster = new THREE.Raycaster();
  private sharedTracerGeo: THREE.CylinderGeometry;
  private sharedSparkGeo: THREE.BoxGeometry;
  private sharedBoltGeo: THREE.SphereGeometry;
  private sharedBoltMat: THREE.MeshBasicMaterial;

  private phase: GamePhase = 'menu';
  private difficulty: DifficultyMode = 'operator';
  private endReason: 'target' | 'timeout' | 'eliminated' | null = null;

  // Player state
  private playerPos = new THREE.Vector3(0, 0, 22);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private isGrounded = true;
  private health = 100;
  private maxHealth = 100;
  private stamina = 100;
  private ammo = MAG_SIZE;
  private reserveAmmo = INITIAL_RESERVE;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private footstepTimer = 0;
  private screenShake = 0;

  // Match stats
  private score = 0;
  private isNewBest = false;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private combo = 0;
  private comboTimer = 0;
  private timeRemaining = 120;
  private timeElapsed = 0;
  private nextEnemyId = 1;
  private spawnTimer = 0;
  private hitMarker: 'none' | 'hit' | 'headshot' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private damageFlash = 0;
  private damageAngle = 0;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private killFeed: KillFeedItem[] = [];
  private nextKillFeedId = 1;

  // Dynamic entities
  private enemies: EnemyUnit[] = [];
  private tracers: TracerEffect[] = [];
  private sparks: SparkParticle[] = [];
  private bolts: EnemyBolt[] = [];

  // Input state
  private keys = new Set<string>();
  private mouseFiring = false;
  private mouseAiming = false;
  private dragLooking = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private pointerLocked = false;
  private mobileInput: MobileInputState = {
    moveX: 0,
    moveY: 0,
    firing: false,
    sprinting: false,
  };

  // Loop & timing
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private orbitTime = 0;
  private hudEmitTimer = 0;
  private baseFov = 74;
  private currentFov = 74;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: (e: MouseEvent) => void;
  private handlePointerLockChangeBound: () => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(mount: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.mount = mount;
    this.onHudUpdate = onHudUpdate;
    this.records = loadRecords();
    this.audio = new TacticalAudio(this.records.muted);

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    mount.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Procedural textures & PBR materials
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createMaterialLibrary(this.textures);

    // Sky equirectangular backdrop & matching horizon fog
    this.scene.background = this.textures.skyEquirect;
    this.scene.fog = new THREE.FogExp2(0x6e6258, 0.0115);

    // Studio RoomEnvironment reflection map (always populated so metals gleam!)
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Camera
    const aspect = (mount.clientWidth || window.innerWidth) / Math.max(1, mount.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.08, 220);
    this.scene.add(this.camera);

    // Balanced 3-point + hemisphere lighting rig (warm sun key vs cool sky fill)
    const hemi = new THREE.HemisphereLight(0x88b0d0, 0x5c4c3d, 0.9);
    this.scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xffe1bd, 2.15);
    sunKey.position.set(34, 42, -24);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.width = 2048;
    sunKey.shadow.mapSize.height = 2048;
    sunKey.shadow.camera.near = 10;
    sunKey.shadow.camera.far = 120;
    sunKey.shadow.camera.left = -36;
    sunKey.shadow.camera.right = 36;
    sunKey.shadow.camera.top = 36;
    sunKey.shadow.camera.bottom = -36;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.03;
    this.scene.add(sunKey);

    const rimLight = new THREE.DirectionalLight(0x88b4cc, 0.65);
    rimLight.position.set(-28, 18, 30);
    this.scene.add(rimLight);

    // Shared VFX geometries/materials
    this.sharedTracerGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 6);
    this.sharedTracerGeo.rotateX(Math.PI / 2);
    this.sharedSparkGeo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    this.sharedBoltGeo = new THREE.SphereGeometry(0.14, 8, 8);
    this.sharedBoltMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });

    // Build Arena & Weapon
    this.arena = buildArena(this.materials);
    this.scene.add(this.arena.group);

    this.weapon = createWeaponRig(this.materials, this.textures);
    this.weapon.root.visible = false; // hidden during menu orbit
    this.camera.add(this.weapon.root);

    // Pre-seed a couple of visible enemies patrolling during menu live background
    this.spawnMenuShowcaseEnemies();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.handleResizeBound = this.handleResize.bind(this);
    this.handleKeyDownBound = this.handleKeyDown.bind(this);
    this.handleKeyUpBound = this.handleKeyUp.bind(this);
    this.handleMouseMoveBound = this.handleMouseMove.bind(this);
    this.handleMouseDownBound = this.handleMouseDown.bind(this);
    this.handleMouseUpBound = this.handleMouseUp.bind(this);
    this.handlePointerLockChangeBound = this.handlePointerLockChange.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      if (this.phase === 'playing') e.preventDefault();
    };
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.handleContextRestoredBound = () => {
      this.lastTime = performance.now();
      this.scheduleNextTick();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDownBound);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenuBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private spawnMenuShowcaseEnemies(): void {
    this.clearEnemies();
    const spots: [number, number, EnemyTier][] = [
      [-6, -12, 'trooper'],
      [7, -11, 'striker'],
      [0, 0, 'heavy'],
      [-11, 6, 'trooper'],
      [11, 7, 'striker'],
    ];
    for (const [x, z, tier] of spots) {
      const y = this.getGroundHeightAt(x, z);
      const e = createEnemyUnit(
        this.nextEnemyId++,
        tier,
        new THREE.Vector3(x, y, z),
        this.materials,
        1,
        1,
        1
      );
      e.group.lookAt(0, y, 22);
      this.scene.add(e.group);
      this.enemies.push(e);
    }
  }

  public setDifficulty(diff: DifficultyMode): void {
    this.difficulty = diff;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.records.muted = next;
    saveRecords(this.records);
    this.emitHud();
  }

  public startGame(diff?: DifficultyMode): void {
    this.audio.unlock();
    if (diff) this.difficulty = diff;
    const cfg = DIFFICULTIES[this.difficulty];

    this.clearEnemies();
    this.clearEffects();

    // Reset pickups
    for (const p of this.arena.pickups) {
      p.active = true;
      p.respawnTimer = 0;
      p.group.visible = true;
      p.ring.visible = true;
    }

    // Reset player state
    this.playerPos.set(this.arena.playerSpawn.x, this.arena.playerSpawn.y, this.arena.playerSpawn.z);
    this.playerVel.set(0, 0, 0);
    this.yaw = this.arena.playerSpawn.yaw;
    this.pitch = 0;
    this.isGrounded = true;
    this.health = this.maxHealth;
    this.stamina = 100;
    this.ammo = MAG_SIZE;
    this.reserveAmmo = INITIAL_RESERVE;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.screenShake = 0;

    // Reset match metrics
    this.score = 0;
    this.isNewBest = false;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.timeRemaining = cfg.timeLimit;
    this.timeElapsed = 0;
    this.endReason = null;
    this.hitMarker = 'none';
    this.hitMarkerTimer = 0;
    this.damageFlash = 0;
    this.pickupNotice = null;
    this.pickupNoticeTimer = 0;
    this.killFeed = [];
    this.spawnTimer = 0.6;
    this.mouseFiring = false;
    this.mouseAiming = false;
    this.keys.clear();

    this.weapon.reset();
    this.weapon.root.visible = true;
    this.phase = 'playing';

    // Spawn initial wave of enemies across arena quadrants
    const initialCount = Math.min(cfg.maxEnemies, 4);
    for (let i = 0; i < initialCount; i++) {
      this.spawnEnemy();
    }

    this.requestPointerLockSafe();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.phase = 'playing';
    this.keys.clear();
    this.mouseFiring = false;
    this.requestPointerLockSafe();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.mouseFiring = false;
    this.mouseAiming = false;
    this.dragLooking = false;
    this.keys.clear();
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public returnToMenu(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.phase = 'menu';
    this.mouseFiring = false;
    this.mouseAiming = false;
    this.dragLooking = false;
    this.keys.clear();
    this.clearEffects();
    this.weapon.root.visible = false;
    this.spawnMenuShowcaseEnemies();
    this.emitHud();
  }

  public requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (el && el.requestPointerLock && document.pointerLockElement !== el) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Sandboxed iframe or touch device fallback uses drag-to-look
    }
  }

  public setMobileInput(patch: Partial<MobileInputState>): void {
    Object.assign(this.mobileInput, patch);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.phase !== 'playing') return;
    const sens = 0.0042 * this.records.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.35, 1.35);
    this.weapon.addSway(dx * 0.7, dy * 0.7);
  }

  public triggerJump(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.isGrounded) {
      this.playerVel.y = JUMP_SPEED;
      this.isGrounded = false;
      this.audio.playJump();
    }
  }

  public triggerReload(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (this.reloading) return;
    if (this.ammo >= MAG_SIZE || this.reserveAmmo <= 0) return;
    this.reloading = true;
    this.reloadTimer = 0;
    this.audio.playReloadStart();
    this.emitHud();
  }

  public triggerFireOnce(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.tryFireWeapon();
  }

  // --- Event Handlers ---

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.mount.clientWidth || window.innerWidth;
    const h = Math.max(1, this.mount.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (this.phase === 'playing') e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'KeyR' && this.phase === 'playing') {
      this.triggerReload();
    } else if (e.code === 'Space' && this.phase === 'playing') {
      this.triggerJump();
    } else if ((e.code === 'KeyP' || e.code === 'Escape') && this.phase === 'playing') {
      this.pauseGame();
    } else if (e.code === 'KeyP' && this.phase === 'paused') {
      this.resumeGame();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handlePointerLockChange(): void {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (!locked) {
      this.mouseFiring = false;
    }
    this.emitHud();
  }

  private handleMouseDown(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    if (e.button === 2) {
      this.mouseAiming = true;
      return;
    }

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestPointerLockSafe();
        this.dragLooking = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
      this.mouseFiring = true;
      this.tryFireWeapon();
    }
  }

  private handleMouseUp(e: MouseEvent): void {
    if (e.button === 0) {
      this.mouseFiring = false;
      this.dragLooking = false;
    } else if (e.button === 2) {
      this.mouseAiming = false;
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing') return;
    if (this.pointerLocked) {
      const sens = 0.0022 * this.records.sensitivity * (this.mouseAiming ? 0.65 : 1.0);
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.38, 1.38);
      this.weapon.addSway(e.movementX, e.movementY);
    } else if (this.dragLooking) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      const sens = 0.004 * this.records.sensitivity;
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.38, 1.38);
      this.weapon.addSway(dx, dy);
    }
  }

  // --- Core Loop ---

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stopLoop(): void {
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Rotate central radar dish gently in all phases
    this.arena.radarDish.rotation.y += dt * 0.65;

    if (this.phase === 'menu' || this.phase === 'victory' || this.phase === 'defeat') {
      this.orbitTime += dt * 0.14;
      const radius = 26;
      this.camera.position.set(Math.cos(this.orbitTime) * radius, 10.5, Math.sin(this.orbitTime) * radius);
      this.camera.lookAt(0, 2.2, 0);
      this.updatePickups(dt, false);
      this.updateEffects(dt);
    } else if (this.phase === 'playing') {
      this.stepGameplay(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private stepGameplay(dt: number): void {
    const cfg = DIFFICULTIES[this.difficulty];
    this.timeElapsed += dt;
    this.timeRemaining = Math.max(0, this.timeRemaining - dt);

    if (this.timeRemaining <= 0) {
      this.finishMatch('victory', 'timeout');
      return;
    }

    // Decay HUD timers
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
      if (this.hitMarkerTimer === 0) this.hitMarker = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer = Math.max(0, this.pickupNoticeTimer - dt);
      if (this.pickupNoticeTimer === 0) this.pickupNotice = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    // Reloading state
    if (this.reloading) {
      this.reloadTimer += dt;
      if (this.reloadTimer >= RELOAD_DURATION) {
        const needed = MAG_SIZE - this.ammo;
        const loaded = Math.min(needed, this.reserveAmmo);
        this.ammo += loaded;
        this.reserveAmmo -= loaded;
        this.reloading = false;
        this.reloadTimer = 0;
        this.audio.playReloadFinish();
      }
    }

    // Continuous firing while button held
    if ((this.mouseFiring || this.mobileInput.firing) && this.fireCooldown <= 0 && !this.reloading) {
      this.tryFireWeapon();
    }

    // --- Player Movement ---
    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;

    inputForward += this.mobileInput.moveY;
    inputRight += this.mobileInput.moveX;

    const inputLen = Math.hypot(inputForward, inputRight);
    if (inputLen > 1) {
      inputForward /= inputLen;
      inputRight /= inputLen;
    }

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.mobileInput.sprinting) &&
      inputForward > 0.1 &&
      !this.mouseAiming &&
      !this.reloading;
    const isSprinting = wantsSprint && this.stamina > 6;

    if (isSprinting && inputLen > 0.1) {
      this.stamina = Math.max(0, this.stamina - dt * 24);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 18);
    }

    const targetSpeed = isSprinting ? SPRINT_SPEED : this.mouseAiming ? WALK_SPEED * 0.7 : WALK_SPEED;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // Camera forward = (-sinY, 0, -cosY), right = (cosY, 0, -sinY)
    const wishX = (-sinY * inputForward + cosY * inputRight) * targetSpeed;
    const wishZ = (-cosY * inputForward - sinY * inputRight) * targetSpeed;

    const accel = this.isGrounded ? 14 : 4.5;
    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, wishX, accel, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, wishZ, accel, dt);

    // Gravity
    this.playerVel.y -= GRAVITY * dt;

    // Move & resolve horizontal AABB collisions (axis-separated for smooth wall sliding)
    const nextX = this.playerPos.x + this.playerVel.x * dt;
    if (!this.collidesHorizontal(nextX, this.playerPos.y, this.playerPos.z, PLAYER_RADIUS, PLAYER_HEIGHT)) {
      this.playerPos.x = nextX;
    } else {
      this.playerVel.x = 0;
    }

    const nextZ = this.playerPos.z + this.playerVel.z * dt;
    if (!this.collidesHorizontal(this.playerPos.x, this.playerPos.y, nextZ, PLAYER_RADIUS, PLAYER_HEIGHT)) {
      this.playerPos.z = nextZ;
    } else {
      this.playerVel.z = 0;
    }

    // Clamp to arena interior safety bounds
    const maxBound = this.arena.arenaHalfSize - PLAYER_RADIUS - 0.15;
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -maxBound, maxBound);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -maxBound, maxBound);

    // Vertical & walkable ramp/platform resolution
    this.playerPos.y += this.playerVel.y * dt;
    const groundY = this.getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    if (this.playerPos.y <= groundY) {
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.isGrounded = true;
    } else {
      // Snap gently down when walking downhill on a ramp
      if (this.isGrounded && this.playerPos.y - groundY < 0.45 && this.playerVel.y <= 0) {
        this.playerPos.y = groundY;
        this.playerVel.y = 0;
      } else {
        this.isGrounded = false;
      }
    }

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const speedRatio = Math.min(1.4, horizSpeed / WALK_SPEED);

    // Footsteps
    if (this.isGrounded && horizSpeed > 1.4) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.audio.playFootstep(isSprinting);
        this.footstepTimer = isSprinting ? 0.3 : 0.44;
      }
    } else {
      this.footstepTimer = 0.1;
    }

    // Smooth FOV widening on sprint / narrowing on ADS
    const targetFov = this.mouseAiming ? 54 : isSprinting ? 81 : this.baseFov;
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 11, dt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle screen shake decay
    this.screenShake = THREE.MathUtils.damp(this.screenShake, 0, 18, dt);
    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.04;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 0.04;

    this.camera.position.set(this.playerPos.x, this.playerPos.y + PLAYER_EYE_HEIGHT, this.playerPos.z);
    _euler.set(this.pitch + shakeY, this.yaw + shakeX, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Update weapon animation rig
    this.weapon.update(
      dt,
      speedRatio,
      this.isGrounded,
      isSprinting,
      this.mouseAiming,
      this.reloading,
      this.reloadTimer / RELOAD_DURATION
    );

    // Spawn & update enemies
    const aliveCount = this.enemies.filter((e) => e.alive).length;
    this.spawnTimer -= dt;
    if (aliveCount < cfg.maxEnemies && this.spawnTimer <= 0) {
      this.spawnEnemy();
      this.spawnTimer = aliveCount < 2 ? 0.8 : 2.1;
    }

    this.updateEnemies(dt);
    this.updatePickups(dt, true);
    this.updateEffects(dt);

    // Throttled HUD updates (~20 Hz so React never slows down the 3D render loop)
    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0) {
      this.hudEmitTimer = 0.05;
      this.emitHud(isSprinting);
    }
  }

  private collidesHorizontal(x: number, y: number, z: number, radius: number, height: number): boolean {
    const footClearance = 0.55; // allows stepping onto low ramp edges seamlessly
    const bodyMinY = y + footClearance;
    const bodyMaxY = y + height;

    for (let i = 0; i < this.arena.colliders.length; i++) {
      const c: BoxCollider = this.arena.colliders[i];
      if (bodyMaxY <= c.minY || bodyMinY >= c.maxY) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private getGroundHeightAt(x: number, z: number): number {
    let highest = 0;
    for (let i = 0; i < this.arena.surfaces.length; i++) {
      const s = this.arena.surfaces[i];
      if (x >= s.minX - 0.15 && x <= s.maxX + 0.15 && z >= s.minZ - 0.15 && z <= s.maxZ + 0.15) {
        const h = s.heightAt(x, z);
        if (h > highest) highest = h;
      }
    }
    return highest;
  }

  private tryFireWeapon(): void {
    if (this.reloading || this.fireCooldown > 0) return;
    if (this.ammo <= 0) {
      this.audio.playDryFire();
      this.fireCooldown = 0.25;
      if (this.reserveAmmo > 0) {
        this.triggerReload();
      }
      return;
    }

    this.ammo -= 1;
    this.shotsFired += 1;
    this.fireCooldown = FIRE_INTERVAL;
    this.weapon.triggerFire();
    this.audio.playGunshot();
    this.screenShake = Math.min(1.0, this.screenShake + 0.35);

    // Subtle upward recoil pitch kick
    this.pitch = THREE.MathUtils.clamp(this.pitch + 0.0065, -1.38, 1.38);

    // Gather muzzle world position for tracer start
    this.weapon.muzzlePoint.getWorldPosition(_v1);

    // Raycast from screen center crosshair
    this.raycaster.setFromCamera(_centerNdc, this.camera);
    this.raycaster.far = 110;

    const worldHits = this.raycaster.intersectObjects(this.arena.raycastMeshes, false);
    const closestWorldDist = worldHits.length > 0 ? worldHits[0].distance : Infinity;

    const aliveHitMeshes: THREE.Object3D[] = [];
    for (const e of this.enemies) {
      if (e.alive) {
        for (const m of e.hitMeshes) aliveHitMeshes.push(m);
      }
    }

    const enemyHits = this.raycaster.intersectObjects(aliveHitMeshes, false);
    const validEnemyHit = enemyHits.find((h) => h.distance < closestWorldDist);

    if (validEnemyHit) {
      const hitPoint = validEnemyHit.point;
      this.spawnTracer(_v1, hitPoint, 0xffaa44);
      const { enemyId, hitZone } = validEnemyHit.object.userData as { enemyId: number; hitZone: 'head' | 'body' };
      const enemy = this.enemies.find((e) => e.id === enemyId && e.alive);
      if (enemy) {
        const isHead = hitZone === 'head';
        const dmg = isHead ? Math.round(BASE_DAMAGE * 2.2) : BASE_DAMAGE;
        this.shotsHit += 1;
        this.damageEnemy(enemy, dmg, isHead, hitPoint);
        this.spawnSparks(hitPoint, isHead ? 0xfacc15 : 0xf97316, isHead ? 8 : 5);
      }
    } else if (worldHits.length > 0) {
      const hitPoint = worldHits[0].point;
      this.spawnTracer(_v1, hitPoint, 0xffcc88);
      this.spawnSparks(hitPoint, 0xd6d3d1, 5);
    } else {
      // Shot into open sky
      _v2.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 65);
      this.spawnTracer(_v1, _v2, 0xffcc88);
    }

    if (this.ammo === 0 && this.reserveAmmo > 0) {
      this.triggerReload();
    }

    this.emitHud();
  }

  private damageEnemy(enemy: EnemyUnit, amount: number, isHead: boolean, hitPoint: THREE.Vector3): void {
    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.1;
    enemy.hpBarGroup.visible = true;
    const ratio = Math.max(0, enemy.hp / enemy.maxHp);
    enemy.hpBarFill.scale.x = Math.max(0.01, ratio);
    enemy.hpBarFill.position.x = -(1 - ratio) * 0.43;

    // Slight knockback away from player
    _v3.copy(enemy.position).sub(this.playerPos);
    _v3.y = 0;
    if (_v3.lengthSq() > 0.01) {
      _v3.normalize();
      enemy.position.addScaledVector(_v3, 0.22);
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.deathTimer = 0.55;
      enemy.hpBarGroup.visible = false;

      const cfg = DIFFICULTIES[this.difficulty];
      this.kills += 1;
      if (isHead) this.headshots += 1;
      this.combo = Math.min(10, this.combo + 1);
      this.comboTimer = COMBO_DURATION;

      const headshotBonus = isHead ? 50 : 0;
      const comboMult = 1 + Math.max(0, this.combo - 1) * 0.15;
      const pts = Math.round((enemy.scoreValue + headshotBonus) * comboMult * cfg.scoreMultiplier);
      this.score += pts;

      const tierName = enemy.tier === 'heavy' ? 'Heavy Unit' : enemy.tier === 'striker' ? 'Striker' : 'Trooper';
      this.killFeed.unshift({
        id: this.nextKillFeedId++,
        label: isHead ? `${tierName} · Headshot` : tierName,
        headshot: isHead,
        points: pts,
      });
      if (this.killFeed.length > 4) this.killFeed.pop();

      this.hitMarker = isHead ? 'headshot' : 'kill';
      this.hitMarkerTimer = 0.28;
      this.audio.playHitmarker(isHead, true);
      this.spawnSparks(hitPoint, 0xf97316, 12);

      // Update live high score immediately
      if (this.score > this.records.bestScore) {
        this.isNewBest = true;
      }

      if (this.kills >= cfg.targetKills) {
        this.finishMatch('victory', 'target');
      }
    } else {
      this.hitMarker = isHead ? 'headshot' : 'hit';
      this.hitMarkerTimer = 0.18;
      this.audio.playHitmarker(isHead, false);
    }
  }

  private spawnEnemy(): void {
    const cfg = DIFFICULTIES[this.difficulty];
    // Pick spawn point furthest/safely away from player
    const candidates = this.arena.enemySpawnPoints.filter(
      (pt) => pt.distanceTo(this.playerPos) > 12
    );
    const pool = candidates.length > 0 ? candidates : this.arena.enemySpawnPoints;
    const base = pool[Math.floor(Math.random() * pool.length)];

    const jitterX = (Math.random() - 0.5) * 2.2;
    const jitterZ = (Math.random() - 0.5) * 2.2;
    const sx = THREE.MathUtils.clamp(base.x + jitterX, -25, 25);
    const sz = THREE.MathUtils.clamp(base.z + jitterZ, -25, 25);
    const sy = this.getGroundHeightAt(sx, sz);

    const roll = Math.random();
    let tier: EnemyTier = 'trooper';
    if (this.kills >= 4 && roll > 0.78) tier = 'heavy';
    else if (roll > 0.45) tier = 'striker';

    const unit = createEnemyUnit(
      this.nextEnemyId++,
      tier,
      new THREE.Vector3(sx, sy, sz),
      this.materials,
      cfg.enemyHpScale,
      cfg.enemySpeedScale,
      cfg.enemyDamageScale
    );
    this.scene.add(unit.group);
    this.enemies.push(unit);
  }

  private updateEnemies(dt: number): void {
    const playerEyePos = _v2.set(this.playerPos.x, this.playerPos.y + PLAYER_EYE_HEIGHT * 0.85, this.playerPos.z);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (!e.alive) {
        e.deathTimer -= dt;
        const t = Math.max(0, e.deathTimer / 0.55);
        e.group.rotation.x = -(1 - t) * (Math.PI * 0.48);
        e.group.position.y = e.position.y - (1 - t) * 0.35;
        e.group.scale.multiplyScalar(0.985);
        if (e.deathTimer <= 0) {
          this.scene.remove(e.group);
          e.dispose();
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Hit flash recovery
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        e.armorMat.emissive.setHex(e.hitFlashTimer > 0 ? 0xf97316 : 0x000000);
        e.armorMat.emissiveIntensity = e.hitFlashTimer > 0 ? 0.65 : 0;
      }

      // Muzzle flash decay
      if (e.muzzleFlashTimer > 0) {
        e.muzzleFlashTimer -= dt;
        (e.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, e.muzzleFlashTimer / 0.09);
      } else {
        (e.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // Face player smoothly on horizontal plane
      const dx = this.playerPos.x - e.position.x;
      const dz = this.playerPos.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      const targetAngle = Math.atan2(dx, dz);
      e.group.rotation.y = targetAngle;

      // Billboard floating health bar toward camera
      if (e.hpBarGroup.visible) {
        e.hpBarGroup.lookAt(this.camera.position);
      }

      // Strafe direction switch
      e.strafeTimer -= dt;
      if (e.strafeTimer <= 0) {
        e.strafeDir *= -1;
        e.strafeTimer = 1.4 + Math.random() * 1.8;
      }

      // Desired movement vector
      const invD = dist > 0.001 ? 1 / dist : 0;
      const dirX = dx * invD;
      const dirZ = dz * invD;
      const perpX = -dirZ * e.strafeDir;
      const perpZ = dirX * e.strafeDir;

      const preferredDist = e.tier === 'heavy' ? 13 : e.tier === 'striker' ? 7.5 : 10.5;
      let moveX = 0;
      let moveZ = 0;
      if (dist > preferredDist + 2) {
        moveX = dirX * 0.9 + perpX * 0.35;
        moveZ = dirZ * 0.9 + perpZ * 0.35;
      } else if (dist < preferredDist - 2.5) {
        moveX = -dirX * 0.55 + perpX * 0.7;
        moveZ = -dirZ * 0.55 + perpZ * 0.7;
      } else {
        moveX = perpX * 0.85;
        moveZ = perpZ * 0.85;
      }

      // Soft separation between enemies so they don't stack
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j || !this.enemies[j].alive) continue;
        const other = this.enemies[j];
        const sx = e.position.x - other.position.x;
        const sz = e.position.z - other.position.z;
        const sd = Math.hypot(sx, sz);
        if (sd > 0.01 && sd < 2.2) {
          const push = (2.2 - sd) / 2.2;
          moveX += (sx / sd) * push * 1.4;
          moveZ += (sz / sd) * push * 1.4;
        }
      }

      const mLen = Math.hypot(moveX, moveZ);
      if (mLen > 0.05) {
        const speed = e.speed * dt;
        const stepX = (moveX / mLen) * speed;
        const stepZ = (moveZ / mLen) * speed;

        const tryX = e.position.x + stepX;
        if (!this.collidesHorizontal(tryX, e.position.y, e.position.z, e.radius, 1.9)) {
          e.position.x = tryX;
        } else {
          e.strafeDir *= -1;
        }

        const tryZ = e.position.z + stepZ;
        if (!this.collidesHorizontal(e.position.x, e.position.y, tryZ, e.radius, 1.9)) {
          e.position.z = tryZ;
        } else {
          e.strafeDir *= -1;
        }

        const bound = this.arena.arenaHalfSize - e.radius - 0.3;
        e.position.x = THREE.MathUtils.clamp(e.position.x, -bound, bound);
        e.position.z = THREE.MathUtils.clamp(e.position.z, -bound, bound);
        e.position.y = this.getGroundHeightAt(e.position.x, e.position.z);

        // Articulated stride swing
        e.strideTime += dt * e.speed * 2.1;
        const swing = Math.sin(e.strideTime) * 0.55;
        e.leftLeg.rotation.x = swing;
        e.rightLeg.rotation.x = -swing;
      }

      e.group.position.copy(e.position);

      // Line of sight check & telegraphing attack
      const hasLos = dist < 38 && this.checkEnemyLineOfSight(e, playerEyePos);
      if (hasLos) {
        e.fireCooldown -= dt;
        if (e.fireCooldown <= 0.35 && e.fireCooldown > 0) {
          // Telegraph visor flare
          e.visorMat.emissiveIntensity = 3.2;
        } else {
          e.visorMat.emissiveIntensity = 1.6;
        }
        if (e.fireCooldown <= 0) {
          this.fireEnemyBolt(e, playerEyePos);
          const baseCd = e.tier === 'heavy' ? 1.55 : e.tier === 'striker' ? 1.05 : 1.35;
          e.fireCooldown = baseCd + Math.random() * 0.65;
        }
      } else {
        e.visorMat.emissiveIntensity = 1.4;
      }
    }
  }

  private checkEnemyLineOfSight(e: EnemyUnit, target: THREE.Vector3): boolean {
    _v1.set(e.position.x, e.position.y + 1.55, e.position.z);
    _v3.copy(target).sub(_v1);
    const dist = _v3.length();
    if (dist < 0.2) return true;
    _v3.divideScalar(dist);
    this.raycaster.set(_v1, _v3);
    this.raycaster.far = dist - 0.5;
    const hits = this.raycaster.intersectObjects(this.arena.raycastMeshes, false);
    return hits.length === 0;
  }

  private fireEnemyBolt(e: EnemyUnit, target: THREE.Vector3): void {
    e.muzzlePoint.getWorldPosition(_v1);
    e.muzzleFlashTimer = 0.09;

    const dir = new THREE.Vector3().copy(target).sub(_v1).normalize();
    // Slight realistic inaccuracy so moving/strafing lets players dodge
    const spread = e.tier === 'heavy' ? 0.055 : 0.07;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread * 0.5;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    const mesh = new THREE.Mesh(this.sharedBoltGeo, this.sharedBoltMat);
    mesh.position.copy(_v1);
    this.scene.add(mesh);

    const speed = e.tier === 'striker' ? 29 : 24;
    this.bolts.push({
      mesh,
      pos: _v1.clone(),
      vel: dir.multiplyScalar(speed),
      damage: e.damage,
      life: 2.2,
      origin: e.position.clone(),
    });

    this.audio.playEnemyShot(e.position.distanceTo(this.playerPos));
  }

  private updatePickups(dt: number, allowCollect: boolean): void {
    for (const p of this.arena.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.active = true;
          p.group.visible = true;
          p.ring.visible = true;
        }
        continue;
      }

      p.group.rotation.y += dt * 1.9;
      p.group.position.y = p.position.y + Math.sin(performance.now() * 0.003 + p.position.x) * 0.14;

      if (allowCollect) {
        const d = Math.hypot(this.playerPos.x - p.position.x, this.playerPos.z - p.position.z);
        const dy = Math.abs(this.playerPos.y - (p.position.y - 0.85));
        if (d < 1.55 && dy < 1.5) {
          if (p.kind === 'health' && this.health < this.maxHealth) {
            this.health = Math.min(this.maxHealth, this.health + 35);
            this.pickupNotice = '+35 พลังชีวิต';
            this.pickupNoticeTimer = 1.6;
            this.audio.playPickup('health');
            p.active = false;
            p.respawnTimer = PICKUP_RESPAWN;
            p.group.visible = false;
            p.ring.visible = false;
          } else if (p.kind === 'ammo' && this.reserveAmmo < 210) {
            this.reserveAmmo = Math.min(240, this.reserveAmmo + 60);
            this.pickupNotice = '+60 กระสุนสำรอง';
            this.pickupNoticeTimer = 1.6;
            this.audio.playPickup('ammo');
            p.active = false;
            p.respawnTimer = PICKUP_RESPAWN;
            p.group.visible = false;
            p.ring.visible = false;
          }
        }
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedTracerGeo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.scale.set(1, 1, Math.min(dist, 42));
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, mat, life: 0.08, maxLife: 0.08 });
  }

  private spawnSparks(point: THREE.Vector3, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.sharedSparkGeo, mat);
      mesh.position.copy(point);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        1.5 + Math.random() * 4.5,
        (Math.random() - 0.5) * 6
      );
      this.scene.add(mesh);
      this.sparks.push({ mesh, mat, vel, life: 0.26 + Math.random() * 0.14, maxLife: 0.4 });
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mat.opacity = Math.max(0, t.life / t.maxLife) * 0.9;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mat.dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mat.opacity = Math.max(0, s.life / s.maxLife);
      const sc = Math.max(0.2, s.life / s.maxLife);
      s.mesh.scale.setScalar(sc);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Enemy bolts
    const playerCenterY = this.playerPos.y + PLAYER_EYE_HEIGHT * 0.65;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);

      // Check obstacle hit
      let hitWall = false;
      for (let k = 0; k < this.arena.colliders.length; k++) {
        const c = this.arena.colliders[k];
        if (
          b.pos.x >= c.minX &&
          b.pos.x <= c.maxX &&
          b.pos.y >= c.minY &&
          b.pos.y <= c.maxY &&
          b.pos.z >= c.minZ &&
          b.pos.z <= c.maxZ
        ) {
          hitWall = true;
          break;
        }
      }

      if (hitWall || b.pos.y < 0 || b.life <= 0) {
        if (hitWall) this.spawnSparks(b.pos, 0xff5a1f, 3);
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }

      // Check player hit
      if (this.phase === 'playing') {
        const horizD = Math.hypot(b.pos.x - this.playerPos.x, b.pos.z - this.playerPos.z);
        const vertD = Math.abs(b.pos.y - playerCenterY);
        if (horizD < PLAYER_RADIUS + 0.25 && vertD < 0.95) {
          this.applyPlayerDamage(b.damage, b.origin);
          this.scene.remove(b.mesh);
          this.bolts.splice(i, 1);
        }
      }
    }
  }

  private applyPlayerDamage(amount: number, sourceOrigin: THREE.Vector3): void {
    this.health = Math.max(0, this.health - amount);
    this.damageFlash = 1.0;
    this.screenShake = Math.min(1.2, this.screenShake + 0.6);

    // Compute directional angle relative to player facing direction
    const toSrcX = sourceOrigin.x - this.playerPos.x;
    const toSrcZ = sourceOrigin.z - this.playerPos.z;
    const worldAngle = Math.atan2(-toSrcX, -toSrcZ);
    this.damageAngle = worldAngle - this.yaw;

    this.audio.playPlayerDamage();

    if (this.health <= 0) {
      this.finishMatch('defeat', 'eliminated');
    } else {
      this.emitHud();
    }
  }

  private finishMatch(outcome: 'victory' | 'defeat', reason: 'target' | 'timeout' | 'eliminated'): void {
    this.phase = outcome;
    this.endReason = reason;
    this.mouseFiring = false;
    this.mouseAiming = false;
    this.dragLooking = false;
    this.keys.clear();

    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    // Time survival bonus if player achieved elimination target
    if (outcome === 'victory' && reason === 'target') {
      this.score += Math.round(this.timeRemaining * 10);
    }

    this.records.matchesPlayed += 1;
    if (this.score > this.records.bestScore) {
      this.records.bestScore = this.score;
      this.isNewBest = true;
    }
    if (this.kills > this.records.bestKills) {
      this.records.bestKills = this.kills;
    }
    if (this.headshots > this.records.bestHeadshots) {
      this.records.bestHeadshots = this.headshots;
    }
    saveRecords(this.records);

    this.audio.playMatchEnd(outcome === 'victory');
    this.emitHud();
  }

  private clearEnemies(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      e.dispose();
    }
    this.enemies = [];
  }

  private clearEffects(): void {
    for (const t of this.tracers) {
      this.scene.remove(t.mesh);
      t.mat.dispose();
    }
    this.tracers = [];
    for (const s of this.sparks) {
      this.scene.remove(s.mesh);
      s.mat.dispose();
    }
    this.sparks = [];
    for (const b of this.bolts) {
      this.scene.remove(b.mesh);
    }
    this.bolts = [];
  }

  private buildRadarBlips(): RadarBlip[] {
    const blips: RadarBlip[] = [];
    const range = 26;
    const cosY = Math.cos(this.yaw);
    const sinY = Math.sin(this.yaw);

    const project = (wx: number, wz: number): { rx: number; rz: number } | null => {
      const dx = wx - this.playerPos.x;
      const dz = wz - this.playerPos.z;
      // Rotate into player-facing coordinates (up = forward -Z)
      const rx = (dx * cosY - dz * sinY) / range;
      const rz = (dx * sinY + dz * cosY) / range;
      const d = Math.hypot(rx, rz);
      if (d > 1) {
        return { rx: rx / d, rz: rz / d };
      }
      return { rx, rz };
    };

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const p = project(e.position.x, e.position.z);
      if (p) blips.push({ x: p.rx, z: p.rz, kind: e.tier === 'heavy' ? 'heavy' : 'enemy' });
    }
    for (const pk of this.arena.pickups) {
      if (!pk.active) continue;
      const p = project(pk.position.x, pk.position.z);
      if (p) blips.push({ x: p.rx, z: p.rz, kind: pk.kind });
    }
    return blips;
  }

  private emitHud(isSprinting = false): void {
    const cfg = DIFFICULTIES[this.difficulty];
    const moveSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const baseSpread = this.mouseAiming ? 4 : 9;
    const spread = baseSpread + moveSpeed * 0.9 + this.screenShake * 10;

    this.onHudUpdate({
      phase: this.phase,
      difficulty: this.difficulty,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      stamina: Math.round(this.stamina),
      ammo: this.ammo,
      magSize: MAG_SIZE,
      reserveAmmo: this.reserveAmmo,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.min(1, this.reloadTimer / RELOAD_DURATION) : 0,
      score: this.score,
      bestScore: Math.max(this.records.bestScore, this.score),
      isNewBest: this.isNewBest,
      kills: this.kills,
      targetKills: cfg.targetKills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      combo: this.combo,
      comboTimer: this.combo > 0 ? Math.min(1, this.comboTimer / COMBO_DURATION) : 0,
      timeRemaining: this.timeRemaining,
      timeLimit: cfg.timeLimit,
      timeElapsed: this.timeElapsed,
      pointerLocked: this.pointerLocked,
      isSprinting,
      isAiming: this.mouseAiming,
      crosshairSpread: Math.round(spread),
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      pickupNotice: this.pickupNotice,
      muted: this.audio.isMuted(),
      enemiesAlive: this.enemies.filter((e) => e.alive).length,
      radarBlips: this.phase === 'playing' ? this.buildRadarBlips() : [],
      killFeed: [...this.killFeed],
      endReason: this.endReason,
      playerHeading: this.yaw,
      playerPos: { x: this.playerPos.x, z: this.playerPos.z },
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChangeBound);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDownBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenuBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }

    this.clearEnemies();
    this.clearEffects();
    this.sharedTracerGeo.dispose();
    this.sharedSparkGeo.dispose();
    this.sharedBoltGeo.dispose();
    this.sharedBoltMat.dispose();
    this.weapon.dispose();
    this.arena.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.mount) {
      this.mount.removeChild(this.renderer.domElement);
    }

    // Suppress unused helper warnings
    void _up;
    void _quat;
  }
}
