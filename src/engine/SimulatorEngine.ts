import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AircraftSpec,
  AirportSpec,
  CameraMode,
  FlightLaunchConfig,
  FlightTelemetry,
  SimulatorSettings,
  TimeOfDay,
  WeatherPreset,
} from '../types/simulator';
import { AudioEngine } from './AudioEngine';
import { FlightOpsManager } from './FlightOpsManager';
import { ControlInputs, FlightPhysicsEngine } from './FlightPhysics';
import { MissionTracker } from './MissionTracker';
import { MISSIONS_CATALOG } from '../data/missionsCatalog';
import { buildPassengerAircraft, BuiltAircraftRig } from './models/AircraftBuilder';
import { buildAirportWorld, BuiltAirportWorld } from './models/AirportBuilder';
import {
  buildHangarShowcase,
  HANGAR_STAGE_WORLD_POS,
  HangarShowcaseRig,
} from './models/HangarShowcaseBuilder';
import {
  createProceduralTextures,
  drawLiveCockpitInstruments,
  ProceduralTextureSet,
} from './textures';
import { OpenWorldManager } from './world/OpenWorldManager';
import { createWorldSkySystem, WorldSkyRig } from './world/SkySystem';

// Pre-allocated scratch objects (zero allocations in 60fps loop)
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

export class SimulatorEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private airportWorld: BuiltAirportWorld | null = null;
  private hangarStage: HangarShowcaseRig | null = null;
  private openWorld: OpenWorldManager | null = null;
  private skySystem: WorldSkyRig | null = null;
  private playerRig: BuiltAircraftRig | null = null;

  public physics: FlightPhysicsEngine;
  public audio: AudioEngine;
  public ops: FlightOpsManager;
  private missionTracker: MissionTracker;

  private guidanceGroup: THREE.Group;
  private groundBeaconGroup: THREE.Group;
  private groundBeaconRingMat: THREE.MeshBasicMaterial;
  private groundBeaconPillarMat: THREE.MeshBasicMaterial;
  private approachHoopsGroup: THREE.Group;

  private activeFlight = false;
  private paused = false;
  private hangarMode = false;
  private hangarCockpitInspect = false;
  private hangarAutoRotate = true;
  private hangarTurntableAngle = 0.65;
  private hangarOrbitYaw = 0.45;
  private hangarOrbitPitch = 0.22;
  private hangarZoomScale = 1.0;
  private hangarGearDown = true;
  private hangarGearAnim = 1.0;
  private hangarFlapsIndex = 0;
  private hangarFlapAnim = 0;
  private hangarLightsOn = true;
  private hangarSurfaceTest = false;

  private cameraMode: CameraMode = 'gate';
  private settings: SimulatorSettings;
  private currentAircraft: AircraftSpec;
  private currentAirport: AirportSpec;
  private departureAirport: AirportSpec;
  private arrivalAirport: AirportSpec;
  private activeAirportZone: 'departure' | 'arrival' = 'departure';
  private selectedGateId: string;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private gateOrbitAngle = 0.55;
  private lastTelemetryPush = 0;
  private lastAvionicsRedraw = 0;
  private wasOnGround = true;
  private lastBrakingInput = false;
  private activeTimeOfDay: TimeOfDay = 'afternoon';
  private activeWeather: WeatherPreset = 'cloudy';
  private baseSunIntensity = 2.35;
  private baseHemiIntensity = 0.9;
  private sunOffsetVec = new THREE.Vector3(380, 520, 280);
  private lightningFlashIntensity = 0;

  // Held & smoothly damped inputs
  private keysHeld = new Set<string>();
  private touchInputs: ControlInputs = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttleDelta: 0,
    brakes: false,
  };
  private smoothedInputs = {
    pitch: 0,
    roll: 0,
    yaw: 0,
  };

  private onTelemetry?: (telemetry: FlightTelemetry) => void;
  private onContextIssue?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    initialAircraft: AircraftSpec,
    initialAirport: AirportSpec,
    initialSettings: SimulatorSettings,
    callbacks: {
      onTelemetry?: (t: FlightTelemetry) => void;
      onContextIssue?: (lost: boolean) => void;
      onProgress?: (pct: number, stage: string) => void;
    }
  ) {
    this.container = container;
    this.currentAircraft = initialAircraft;
    this.currentAirport = initialAirport;
    this.departureAirport = initialAirport;
    this.arrivalAirport = initialAirport;
    this.selectedGateId =
      initialAirport.gates.find((g) => g.id === 'A4')?.id ??
      initialAirport.gates[0]?.id ??
      'A1';
    this.settings = initialSettings;
    this.onTelemetry = callbacks.onTelemetry;
    this.onContextIssue = callbacks.onContextIssue;

    callbacks.onProgress?.(18, 'Detecting WebGL2 capabilities');

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, initialSettings.graphicsQuality === 'high' ? 2 : 1.35)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc4fa);
    this.fog = new THREE.FogExp2(0x9bd2f8, 0.00018);
    this.scene.fog = this.fog;

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, aspect, 0.5, 22000);
    this.camera.position.set(-95, 16, -8);

    callbacks.onProgress?.(38, 'Synthesizing PBR environment & textures');

    // Mandatory RoomEnvironment studio reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x9bd4ff, 0x3f4e3c, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    this.sunLight.position.set(420, 540, 320);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 50;
    this.sunLight.shadow.camera.far = 1600;
    const d = 260;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-360, 180, -400);
    this.scene.add(this.rimLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.physics = new FlightPhysicsEngine(initialAircraft);
    this.physics.setBiome(initialAirport.biome);
    this.audio = new AudioEngine();
    this.audio.setVolume(initialSettings.masterVolume, initialSettings.muted);
    this.ops = new FlightOpsManager();
    this.ops.setOnStepComplete(() => {
      if (this.activeFlight) {
        this.audio.playStepComplete();
      }
    });
    this.missionTracker = new MissionTracker();

    // 3D Flight Guidance Beacons & ILS Approach Hoops
    this.guidanceGroup = new THREE.Group();
    this.groundBeaconGroup = new THREE.Group();
    this.groundBeaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.groundBeaconPillarMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(10, 14, 32).rotateX(-Math.PI / 2),
      this.groundBeaconRingMat
    );
    const beaconPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 2.2, 42, 16, 1, true),
      this.groundBeaconPillarMat
    );
    beaconPillar.position.y = 21;
    this.groundBeaconGroup.add(beaconRing, beaconPillar);
    this.groundBeaconGroup.visible = false;

    this.approachHoopsGroup = new THREE.Group();
    const hoopMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const hoopGeo = new THREE.RingGeometry(34, 41, 4).rotateZ(Math.PI / 4);
    for (let i = 0; i < 5; i++) {
      const hoop = new THREE.Mesh(hoopGeo, hoopMat);
      const distSouth = 750 + i * 760;
      const heightM = distSouth * Math.tan(THREE.MathUtils.degToRad(3.1));
      hoop.position.set(0, Math.max(38, heightM), 1400 + distSouth);
      this.approachHoopsGroup.add(hoop);
    }
    this.approachHoopsGroup.visible = false;
    this.guidanceGroup.add(this.groundBeaconGroup, this.approachHoopsGroup);
    this.scene.add(this.guidanceGroup);

    callbacks.onProgress?.(55, 'Generating open-world sky dome & terrain biomes');
    this.skySystem = createWorldSkySystem();
    this.scene.add(this.skySystem.group);

    this.openWorld = new OpenWorldManager(initialAirport.biome, this.isSoftwareGl);
    this.scene.add(this.openWorld.root);

    callbacks.onProgress?.(72, 'Constructing international airport & 3D aircraft hangar');
    this.hangarStage = buildHangarShowcase(this.textures, this.isSoftwareGl);
    this.scene.add(this.hangarStage.root);
    this.loadAirportScene(initialAirport);

    callbacks.onProgress?.(88, 'Assembling passenger airliner at Gate A4');
    this.loadPlayerAircraft(initialAircraft);
    this.applyAtmosphere(initialSettings.timeOfDay, initialSettings.weather, initialSettings.cloudsEnabled);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    callbacks.onProgress?.(100, 'Flight deck ready');

    // Bind listeners
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  public loadAirportScene(airport: AirportSpec, gateId?: string, offsetZ = 0, rebuildWorld = true): void {
    const biomeChanged = this.currentAirport.biome !== airport.biome;
    this.currentAirport = airport;

    const resolvedGate =
      (gateId && airport.gates.find((g) => g.id === gateId)) ||
      airport.gates.find((g) => g.id === this.selectedGateId) ||
      airport.gates.find((g) => g.id === 'A4') ||
      airport.gates[0];
    this.selectedGateId = resolvedGate?.id ?? 'A1';

    this.physics.setBiome(airport.biome);
    this.physics.setAirportGates(airport.gates, this.selectedGateId, offsetZ);

    if (rebuildWorld && biomeChanged && this.openWorld) {
      this.openWorld.rebuildBiome(airport.biome, offsetZ, 0, offsetZ);
    }
    if (this.airportWorld) {
      this.scene.remove(this.airportWorld.root);
      this.airportWorld.dispose();
    }
    this.airportWorld = buildAirportWorld(
      airport,
      this.textures,
      this.isSoftwareGl,
      this.selectedGateId
    );
    this.airportWorld.root.position.set(0, 0, offsetZ);
    this.scene.add(this.airportWorld.root);
    if (!this.activeFlight) {
      this.physics.resetParkedAtGate(this.currentAircraft, this.selectedGateId);
      this.syncAircraftMeshTransform();
    }
    this.applyAtmosphere(this.settings.timeOfDay, this.settings.weather, this.settings.cloudsEnabled);
  }

  public setParkingGate(gateId: string): void {
    this.loadAirportScene(this.currentAirport, gateId);
    if (!this.activeFlight) {
      this.physics.resetParkedAtGate(this.currentAircraft, gateId);
      this.syncAircraftMeshTransform();
    }
  }

  public parkAircraftAtGate(gateId?: string): void {
    const targetId = gateId ?? this.selectedGateId;
    this.selectedGateId = targetId;
    this.physics.resetParkedAtGate(this.currentAircraft, targetId);
    this.syncAircraftMeshTransform();
  }

  public loadPlayerAircraft(aircraft: AircraftSpec): void {
    this.currentAircraft = aircraft;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    this.playerRig = buildPassengerAircraft(aircraft, this.textures.contactShadow, !this.isSoftwareGl);
    this.scene.add(this.playerRig.root);
    this.physics.setAircraft(aircraft);

    if (!this.activeFlight) {
      this.physics.resetParkedAtGate(aircraft, this.selectedGateId);
    }
    this.syncAircraftMeshTransform();
  }

  public enterGateShowcase(): void {
    this.activeFlight = false;
    this.hangarMode = false;
    this.hangarCockpitInspect = false;
    this.cameraMode = 'gate';
    this.physics.resetParkedAtGate(this.currentAircraft, this.selectedGateId);
    this.syncAircraftMeshTransform(0.016);
    this.applyAtmosphere(this.settings.timeOfDay, this.settings.weather, this.settings.cloudsEnabled);
  }

  public enterHangarMode(): void {
    this.activeFlight = false;
    this.hangarMode = true;
    this.hangarCockpitInspect = false;
    this.hangarAutoRotate = true;
    this.hangarGearDown = true;
    this.hangarGearAnim = 1;
    this.hangarFlapsIndex = 0;
    this.hangarFlapAnim = 0;
    this.hangarLightsOn = true;
    this.hangarSurfaceTest = false;
    this.hangarOrbitYaw = 0.55;
    this.hangarOrbitPitch = 0.22;
    this.hangarZoomScale = 1.0;
    this.syncAircraftMeshTransform(0.016);
  }

  public setHangarAutoRotate(enabled: boolean): void {
    this.hangarAutoRotate = enabled;
  }

  public adjustHangarOrbit(deltaYaw: number, deltaPitch: number): void {
    this.hangarOrbitYaw += deltaYaw;
    this.hangarOrbitPitch = THREE.MathUtils.clamp(this.hangarOrbitPitch + deltaPitch, 0.05, 0.85);
  }

  public adjustHangarZoom(delta: number): void {
    this.hangarZoomScale = THREE.MathUtils.clamp(this.hangarZoomScale + delta, 0.55, 1.85);
  }

  public setHangarGearDown(down: boolean): void {
    this.hangarGearDown = down;
    this.audio.playGearSound();
  }

  public setHangarFlapsIndex(index: number): void {
    this.hangarFlapsIndex = index % 4;
    this.audio.playClick();
  }

  public setHangarLightsOn(on: boolean): void {
    this.hangarLightsOn = on;
    this.audio.playClick();
  }

  public setHangarSurfaceTest(active: boolean): void {
    this.hangarSurfaceTest = active;
    this.audio.playClick();
  }

  public setHangarCockpitInspect(inspect: boolean): void {
    this.hangarCockpitInspect = inspect;
    this.audio.playClick();
  }

  public launchFlight(
    config: FlightLaunchConfig,
    aircraft: AircraftSpec,
    departureAirport: AirportSpec,
    arrivalAirport: AirportSpec,
    routeDistanceNm: number
  ): void {
    this.audio.unlock();
    this.hangarMode = false;
    this.hangarCockpitInspect = false;
    this.departureAirport = departureAirport;
    this.arrivalAirport = arrivalAirport;

    const arrivalOffsetZ = departureAirport.icao === arrivalAirport.icao ? 0 : -18000;
    const targetGateId = config.gateId ?? this.selectedGateId;

    if (config.startMode === 'airborne') {
      this.activeAirportZone = 'arrival';
      const arrGate = arrivalAirport.gates.find((g) => g.id === 'A4')?.id ?? arrivalAirport.gates[0]?.id ?? 'A1';
      this.loadAirportScene(arrivalAirport, arrGate, arrivalOffsetZ, false);
      if (this.openWorld) {
        this.openWorld.switchSectorBiome(
          arrivalAirport.biome,
          arrivalOffsetZ,
          new THREE.Vector3(0, 0, arrivalOffsetZ + 5200)
        );
      }
    } else {
      this.activeAirportZone = 'departure';
      this.loadAirportScene(departureAirport, targetGateId, 0, true);
    }

    if (aircraft.id !== this.currentAircraft.id) {
      this.loadPlayerAircraft(aircraft);
    }

    const activeMission = config.missionId
      ? MISSIONS_CATALOG.find((m) => m.id === config.missionId) ?? null
      : null;
    this.physics.setEmergencyType(activeMission?.emergencyType ?? null);
    this.missionTracker.configure(activeMission);

    const rwyHeading = departureAirport.runways[0]?.headingDeg ?? 314;
    this.physics.configureLaunch(
      aircraft,
      { ...config, gateId: this.selectedGateId },
      rwyHeading,
      routeDistanceNm,
      arrivalOffsetZ
    );
    this.physics.setRouteEndpoints(
      departureAirport.lat,
      departureAirport.lon,
      arrivalAirport.lat,
      arrivalAirport.lon,
      routeDistanceNm
    );
    this.ops.configure(aircraft, departureAirport, arrivalAirport, config.startMode, arrivalOffsetZ);
    this.approachHoopsGroup.position.set(0, 0, arrivalOffsetZ);

    this.activeFlight = true;
    this.wasOnGround = this.physics.onGround;
    this.cameraMode = 'chase';
    this.applyAtmosphere(config.timeOfDay, config.weather, this.settings.cloudsEnabled);
    this.syncAircraftMeshTransform(0.016);

    // Snap camera immediately behind aircraft on flight start
    _forward.set(0, 0, -1).applyQuaternion(this.physics.attitude);
    this.camera.position.copy(this.physics.position).addScaledVector(_forward, -56).add(new THREE.Vector3(0, 14, 0));
    this.camera.lookAt(this.physics.position);
  }

  public requestTakeoffClearance(): void {
    if (this.ops.requestTakeoffClearance()) {
      this.audio.playAtcChirp();
    }
  }

  public requestLandingClearance(): void {
    if (this.ops.requestLandingClearance()) {
      this.audio.playAtcChirp();
    }
  }

  public vectorToFinal(): void {
    const arrivalOffsetZ = this.physics.getArrivalOffsetZ();
    this.physics.vectorToFinal();
    if (this.activeAirportZone !== 'arrival') {
      this.activeAirportZone = 'arrival';
      const arrGate = this.arrivalAirport.gates.find((g) => g.id === 'A4')?.id ?? this.arrivalAirport.gates[0]?.id ?? 'A1';
      this.loadAirportScene(this.arrivalAirport, arrGate, arrivalOffsetZ, false);
      if (this.openWorld) {
        this.openWorld.switchSectorBiome(this.arrivalAirport.biome, arrivalOffsetZ, this.physics.position);
      }
    }
    this.ops.onVectoredToFinal();
    this.audio.playAtcChirp();
    this.syncAircraftMeshTransform(0.016);
    _forward.set(0, 0, -1).applyQuaternion(this.physics.attitude);
    this.camera.position.copy(this.physics.position).addScaledVector(_forward, -56).add(new THREE.Vector3(0, 14, 0));
    this.camera.lookAt(this.physics.position);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.handleBlur();
    }
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = [
      'chase',
      'cockpit',
      'left-wing',
      'right-wing',
      'passenger',
      'tower',
    ];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public updateSettings(next: SimulatorSettings): void {
    this.settings = next;
    this.audio.setVolume(next.masterVolume, next.muted);
    if (!this.isSoftwareGl) {
      this.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, next.graphicsQuality === 'high' ? 2 : 1.35)
      );
    }
    this.applyAtmosphere(next.timeOfDay, next.weather, next.cloudsEnabled);
  }

  public setWeatherAndTime(timeOfDay: TimeOfDay, weather: WeatherPreset): void {
    this.applyAtmosphere(timeOfDay, weather, this.settings.cloudsEnabled);
  }

  public setTouchInputs(partial: Partial<ControlInputs>): void {
    Object.assign(this.touchInputs, partial);
  }

  public applyAtmosphere(
    timeOfDay: TimeOfDay,
    weather: WeatherPreset,
    cloudsEnabled: boolean
  ): void {
    this.activeTimeOfDay = timeOfDay;
    this.activeWeather = weather;
    this.physics.setWeather(weather);

    const isStormy =
      weather === 'thunderstorm' || weather === 'lightning' || weather === 'heavy-rain';
    const isRain = weather === 'rain';
    const isFog = weather === 'fog';
    const isSnow = weather === 'snow';
    const isCloudy = weather === 'cloudy' || weather === 'strong-winds';

    // Visibility Fog Density per Weather Preset
    const fogDensity = isFog
      ? 0.00145
      : weather === 'thunderstorm'
        ? 0.00048
        : weather === 'heavy-rain'
          ? 0.00042
          : isSnow
            ? 0.00036
            : weather === 'lightning'
              ? 0.00028
              : isRain
                ? 0.00024
                : isCloudy
                  ? 0.000115
                  : 0.000075;

    const weatherBrightnessScale = isStormy
      ? 0.45
      : isFog || isRain || isSnow
        ? 0.68
        : weather === 'cloudy'
          ? 0.85
          : 1.05;

    if (timeOfDay === 'morning') {
      const skyHex = isFog ? 0xcbd5e1 : isStormy ? 0x4b5c6e : 0xf4a87e;
      (this.scene.background as THREE.Color).setHex(skyHex);
      this.fog.color.setHex(isFog ? 0xd2dce6 : isStormy ? 0x5c6d7e : 0xf6be98);
      this.sunLight.color.setHex(0xffd099);
      this.baseSunIntensity = 1.95 * weatherBrightnessScale;
      this.sunOffsetVec.set(480, 175, 290);
      this.hemiLight.color.setHex(0xffd6b0);
      this.hemiLight.groundColor.setHex(0x3a4038);
      this.baseHemiIntensity = 0.82 * (isStormy ? 0.65 : 1);
    } else if (timeOfDay === 'afternoon') {
      const skyHex = isFog ? 0xcad6e2 : isStormy ? 0x475569 : isSnow ? 0xbdd1e4 : 0x7bc2f5;
      (this.scene.background as THREE.Color).setHex(skyHex);
      this.fog.color.setHex(isFog ? 0xcfdbe6 : isStormy ? 0x586678 : isSnow ? 0xdce6f2 : 0x99d0f6);
      this.sunLight.color.setHex(0xfff4dc);
      this.baseSunIntensity = 2.4 * weatherBrightnessScale;
      this.sunOffsetVec.set(380, 560, 280);
      this.hemiLight.color.setHex(isStormy ? 0x7689a3 : 0xa3d8ff);
      this.hemiLight.groundColor.setHex(isSnow ? 0x737d8c : 0x3f4e3c);
      this.baseHemiIntensity = 0.92 * (isStormy ? 0.62 : 1);
    } else if (timeOfDay === 'sunset') {
      (this.scene.background as THREE.Color).setHex(isFog ? 0x9e8c8e : isStormy ? 0x4a3b42 : 0xd97757);
      this.fog.color.setHex(isFog ? 0xa39193 : isStormy ? 0x59454d : 0xd98365);
      this.sunLight.color.setHex(0xff9e5e);
      this.baseSunIntensity = 2.0 * weatherBrightnessScale;
      this.sunOffsetVec.set(-540, 135, -320);
      this.hemiLight.color.setHex(0xfdb88d);
      this.hemiLight.groundColor.setHex(0x28212b);
      this.baseHemiIntensity = 0.72 * (isStormy ? 0.62 : 1);
    } else {
      (this.scene.background as THREE.Color).setHex(isFog ? 0x162133 : 0x081020);
      this.fog.color.setHex(isFog ? 0x1e293b : 0x0a1428);
      this.sunLight.color.setHex(0x7aa2f7);
      this.baseSunIntensity = 0.58 * (isStormy ? 0.6 : 1);
      this.sunOffsetVec.set(220, 380, -280);
      this.hemiLight.color.setHex(0x1e3a5f);
      this.hemiLight.groundColor.setHex(0x090d16);
      this.baseHemiIntensity = 0.45 * (isStormy ? 0.7 : 1);
    }

    this.fog.density = timeOfDay === 'night' ? fogDensity * 1.15 : fogDensity;
    this.sunLight.intensity = this.baseSunIntensity;
    this.sunLight.position.copy(this.sunOffsetVec);
    this.hemiLight.intensity = this.baseHemiIntensity;

    if (this.airportWorld) {
      this.airportWorld.setAtmosphere(timeOfDay, weather, cloudsEnabled);
    }
    if (this.skySystem) {
      this.skySystem.setAtmosphere(timeOfDay, weather, cloudsEnabled);
    }
    if (this.openWorld) {
      this.openWorld.setTimeOfDay(timeOfDay);
    }
  }

  private shapeAxis(raw: number, sensitivity: number): number {
    const clamped = THREE.MathUtils.clamp(raw, -1, 1);
    const curved = Math.sign(clamped) * Math.pow(Math.abs(clamped), 1.32);
    return THREE.MathUtils.clamp(curved * sensitivity, -1, 1);
  }

  private gatherInputs(dt: number): ControlInputs {
    const k = this.keysHeld;
    let rawPitch = this.touchInputs.pitch;
    let rawRoll = this.touchInputs.roll;
    let rawYaw = this.touchInputs.yaw;
    let throttleDelta = this.touchInputs.throttleDelta;

    if (k.has('KeyS') || k.has('ArrowDown')) rawPitch += 1;
    if (k.has('KeyW') || k.has('ArrowUp')) rawPitch -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) rawRoll += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) rawRoll -= 1;
    if (k.has('KeyE')) rawYaw += 1;
    if (k.has('KeyQ')) rawYaw -= 1;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || k.has('Equal')) throttleDelta += 1;
    if (k.has('ControlLeft') || k.has('ControlRight') || k.has('Minus')) throttleDelta -= 1;

    if (this.settings.invertPitch) rawPitch = -rawPitch;

    const sens = this.settings.sensitivity;
    const targetPitch = this.shapeAxis(rawPitch, sens);
    const targetRoll = this.shapeAxis(rawRoll, sens);
    const targetYaw = this.shapeAxis(rawYaw, sens);

    this.smoothedInputs.pitch = THREE.MathUtils.damp(this.smoothedInputs.pitch, targetPitch, 14, dt);
    this.smoothedInputs.roll = THREE.MathUtils.damp(this.smoothedInputs.roll, targetRoll, 14, dt);
    this.smoothedInputs.yaw = THREE.MathUtils.damp(this.smoothedInputs.yaw, targetYaw, 12, dt);

    return {
      pitch: this.smoothedInputs.pitch,
      roll: this.smoothedInputs.roll,
      yaw: this.smoothedInputs.yaw,
      throttleDelta: THREE.MathUtils.clamp(throttleDelta, -1, 1),
      brakes: this.touchInputs.brakes || k.has('KeyB') || k.has('Space'),
    };
  }

  private syncAircraftMeshTransform(dt = 0.016): void {
    if (!this.playerRig) return;

    if (this.hangarMode) {
      if (this.hangarAutoRotate && !this.hangarCockpitInspect) {
        this.hangarTurntableAngle += dt * 0.28;
      }
      if (this.hangarStage) {
        this.hangarStage.turntableGroup.rotation.y = this.hangarTurntableAngle;
      }
      this.playerRig.root.position.set(
        HANGAR_STAGE_WORLD_POS.x,
        0.09,
        HANGAR_STAGE_WORLD_POS.z
      );
      this.playerRig.root.rotation.set(0, this.hangarTurntableAngle, 0);

      this.hangarGearAnim = THREE.MathUtils.damp(
        this.hangarGearAnim,
        this.hangarGearDown ? 1 : 0,
        4.2,
        dt
      );
      this.hangarFlapAnim = THREE.MathUtils.damp(
        this.hangarFlapAnim,
        this.hangarFlapsIndex / 3,
        4.8,
        dt
      );
    } else {
      this.playerRig.root.position.copy(this.physics.position);
      this.playerRig.root.quaternion.copy(this.physics.attitude);
    }

    // Pivoting Retractable Landing Gear
    const gp = this.hangarMode ? this.hangarGearAnim : this.physics.gearProgress;
    const retractFrac = 1 - gp;
    for (const pivot of this.playerRig.gearPivots) {
      if (pivot.axis === 'x') {
        pivot.group.rotation.x = retractFrac * pivot.retractAngleRad;
      } else {
        pivot.group.rotation.z = retractFrac * pivot.retractAngleRad;
      }
      pivot.group.visible = gp > 0.14;
    }

    // Moving Wing Trailing-Edge Flaps
    const fp = this.hangarMode ? this.hangarFlapAnim : this.physics.flapsProgress;
    for (const flap of this.playerRig.flapRigs) {
      flap.group.rotation.x = -fp * THREE.MathUtils.degToRad(32);
      flap.group.position.z = flap.baseZ + fp * 0.45;
      flap.group.position.y = flap.baseY - fp * 0.18;
    }

    // Upper-Wing Air Brake Spoilers
    const sp = this.hangarMode
      ? this.hangarSurfaceTest
        ? 0.5 + 0.5 * Math.sin(this.elapsedSec * 2.0)
        : 0
      : this.physics.airBrakesProgress;
    for (const spoiler of this.playerRig.spoilerGroups) {
      spoiler.rotation.x = -sp * THREE.MathUtils.degToRad(46);
    }

    // Moving Vertical Tail Rudder
    const rudderAngle = this.hangarMode
      ? this.hangarSurfaceTest
        ? Math.sin(this.elapsedSec * 2.6) * 0.42
        : 0
      : this.physics.rudderDeflectionRad;
    this.playerRig.rudderGroup.rotation.y = rudderAngle;

    // Functional Cockpit Yoke, Throttle Quadrant, Gear & Flap Levers
    const testRoll = this.hangarMode && this.hangarSurfaceTest ? Math.sin(this.elapsedSec * 1.9) * 0.35 : 0;
    const testPitch = this.hangarMode && this.hangarSurfaceTest ? Math.cos(this.elapsedSec * 1.5) * 0.2 : 0;
    this.playerRig.yokeGroup.rotation.z = -(this.hangarMode ? testRoll : this.physics.rollRad) * 0.8;
    this.playerRig.yokeGroup.rotation.x = (this.hangarMode ? testPitch : this.physics.pitchRad) * 0.6;
    this.playerRig.throttleGroup.rotation.x = -(this.hangarMode ? (this.hangarSurfaceTest ? 0.72 : 0.15) : this.physics.throttle) * 0.55;
    this.playerRig.gearLeverGroup.rotation.x = THREE.MathUtils.lerp(-0.42, 0.42, gp);
    this.playerRig.flapsLeverGroup.rotation.x = -fp * 0.65;

    // Contact shadow fades with height above terrain and remains grounded beneath wheels
    const agl = this.hangarMode ? 0 : Math.max(0, this.physics.position.y - this.physics.groundHeightM);
    const shadowMat = this.playerRig.contactShadow.material as THREE.MeshBasicMaterial;
    shadowMat.opacity = Math.max(0, 0.48 * (1 - agl / 45));
    this.playerRig.contactShadow.visible = agl < 45;
  }

  private updateCamera(dt: number): void {
    const pos = this.physics.position;

    if (this.hangarMode) {
      if (this.hangarCockpitInspect && this.playerRig) {
        _quat.setFromAxisAngle(_yAxis, this.hangarTurntableAngle);
        _offset.copy(this.playerRig.cockpitEyeLocal).applyQuaternion(_quat);
        _camDesired.set(
          HANGAR_STAGE_WORLD_POS.x + _offset.x,
          0.09 + _offset.y,
          HANGAR_STAGE_WORLD_POS.z + _offset.z
        );
        this.camera.position.lerp(_camDesired, 1 - Math.exp(-7 * dt));

        _forward.set(0, -0.22, -1).applyQuaternion(_quat).normalize();
        _camLookAt.copy(this.camera.position).addScaledVector(_forward, 6);
        this.camera.lookAt(_camLookAt);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 5, dt);
        this.camera.updateProjectionMatrix();
        return;
      }

      const baseDist = Math.max(15, this.currentAircraft.wingspanM * 1.08, this.currentAircraft.fuselageLengthM * 0.92);
      const dist = baseDist * this.hangarZoomScale;
      const horiz = Math.cos(this.hangarOrbitPitch) * dist;
      _camDesired.set(
        HANGAR_STAGE_WORLD_POS.x + Math.sin(this.hangarOrbitYaw) * horiz,
        2.5 + Math.sin(this.hangarOrbitPitch) * dist,
        HANGAR_STAGE_WORLD_POS.z - Math.cos(this.hangarOrbitYaw) * horiz
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));
      _camLookAt.set(
        HANGAR_STAGE_WORLD_POS.x,
        this.playerRig ? this.playerRig.gearHeightM + 1.1 : 3.4,
        HANGAR_STAGE_WORLD_POS.z
      );
      this.camera.lookAt(_camLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (!this.activeFlight || this.cameraMode === 'gate') {
      this.gateOrbitAngle += dt * 0.1;
      const dist = Math.max(18, this.currentAircraft.wingspanM * 1.15, this.currentAircraft.fuselageLengthM * 1.05);
      _camDesired.set(
        pos.x + Math.cos(this.gateOrbitAngle) * dist,
        Math.max(5.5, this.currentAircraft.fuselageRadiusM * 4.5) + Math.sin(this.gateOrbitAngle * 0.6) * 2.0,
        pos.z + Math.sin(this.gateOrbitAngle) * dist
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3.5 * dt));
      _camLookAt.set(pos.x, this.playerRig ? this.playerRig.gearHeightM + 0.8 : 3.2, pos.z);
      this.camera.lookAt(_camLookAt);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'chase') {
      const dist = Math.max(16, this.currentAircraft.fuselageLengthM * 1.08);
      const camH = Math.max(4.5, this.currentAircraft.fuselageRadiusM * 4.2);
      _offset.set(0, camH, dist).applyQuaternion(this.physics.attitude);
      _camDesired.copy(pos).add(_offset);
      _camDesired.y = Math.max(this.physics.groundHeightM + 2.0, _camDesired.y);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-6.5 * dt));

      _forward.set(0, 0, -1).applyQuaternion(this.physics.attitude);
      _camTarget.copy(pos).addScaledVector(_forward, 14).add(new THREE.Vector3(0, 2.2, 0));
      this.camera.lookAt(_camTarget);

      const speedKts = this.physics.velocity.length() * 1.94384;
      const targetFov = THREE.MathUtils.clamp(54 + (speedKts / 480) * 14, 54, 68);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'cockpit') {
      if (this.playerRig) {
        _offset.copy(this.playerRig.cockpitEyeLocal).applyQuaternion(this.physics.attitude);
      } else {
        _offset.set(0, 4.5, -this.currentAircraft.fuselageLengthM * 0.4);
      }
      this.camera.position.copy(pos).add(_offset);

      _forward.set(0, -0.12, -1).applyQuaternion(this.physics.attitude);
      _camTarget.copy(this.camera.position).addScaledVector(_forward, 120);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.physics.attitude);
      this.camera.lookAt(_camTarget);
      this.camera.up.set(0, 1, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 66, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'left-wing' || this.cameraMode === 'right-wing') {
      const sideSign = this.cameraMode === 'left-wing' ? -1 : 1;
      const sideX = sideSign * this.currentAircraft.fuselageRadiusM * 1.15;
      const wingY = this.playerRig ? this.playerRig.gearHeightM + 0.72 : 4.2;
      _offset
        .set(sideX, wingY, -this.currentAircraft.fuselageLengthM * 0.14)
        .applyQuaternion(this.physics.attitude);
      this.camera.position.copy(pos).add(_offset);

      _offset
        .set(
          sideSign * this.currentAircraft.wingspanM * 0.56,
          wingY - 1.6,
          this.currentAircraft.fuselageLengthM * 0.18
        )
        .applyQuaternion(this.physics.attitude);
      _camTarget.copy(pos).add(_offset);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.physics.attitude);
      this.camera.lookAt(_camTarget);
      this.camera.up.set(0, 1, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 55, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'passenger') {
      const wingY = this.playerRig ? this.playerRig.gearHeightM : 3.0;
      if (this.playerRig) {
        _offset.copy(this.playerRig.cabinEyeLocal).applyQuaternion(this.physics.attitude);
      } else {
        _offset.set(
          -this.currentAircraft.fuselageRadiusM * 1.07,
          wingY + 0.45,
          -this.currentAircraft.fuselageLengthM * 0.16
        );
      }
      this.camera.position.copy(pos).add(_offset);

      _offset
        .set(
          -this.currentAircraft.wingspanM * 0.42,
          wingY - this.currentAircraft.fuselageRadiusM * 0.55,
          this.currentAircraft.fuselageLengthM * 0.14
        )
        .applyQuaternion(this.physics.attitude);
      _camTarget.copy(pos).add(_offset);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.physics.attitude);
      this.camera.lookAt(_camTarget);
      this.camera.up.set(0, 1, 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'tower') {
      const [tx, tz] = this.currentAirport.towerPos;
      _camDesired.set(tx, 58, tz + 10);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-5 * dt));
      this.camera.lookAt(pos.x, pos.y + 3, pos.z);
      const dist = this.camera.position.distanceTo(pos);
      const zoomFov = THREE.MathUtils.clamp(56 - dist * 0.015, 22, 56);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, zoomFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const simPaused = this.activeFlight && this.paused;
      if (!simPaused) {
        this.elapsedSec += dt;
        const inputs = this.gatherInputs(dt);
        this.lastBrakingInput = inputs.brakes;
        this.physics.step(dt, inputs, this.activeFlight);

        // Touchdown audio feedback
        if (this.activeFlight && !this.wasOnGround && this.physics.onGround) {
          this.audio.playTouchdown();
        }
        this.wasOnGround = this.physics.onGround;

        // Stream Destination International Airport smoothly mid-corridor when heading north
        const arrOffsetZ = this.physics.getArrivalOffsetZ();
        if (
          this.activeFlight &&
          arrOffsetZ !== 0 &&
          this.activeAirportZone === 'departure' &&
          !this.physics.onGround &&
          this.physics.position.z < -7500
        ) {
          this.activeAirportZone = 'arrival';
          const arrGate =
            this.arrivalAirport.gates.find((g) => g.id === 'A4')?.id ??
            this.arrivalAirport.gates[0]?.id ??
            'A1';
          this.loadAirportScene(this.arrivalAirport, arrGate, arrOffsetZ, false);
          if (this.openWorld) {
            this.openWorld.switchSectorBiome(
              this.arrivalAirport.biome,
              arrOffsetZ,
              this.physics.position
            );
          }
        }
      }

      this.syncAircraftMeshTransform(dt);

      // Update spinning propellers / turbofan blades & aircraft strobe/beacons/nav lights
      if (this.playerRig) {
        const thrustRatio = this.hangarMode
          ? this.hangarSurfaceTest
            ? 0.65
            : 0.14
          : this.physics.actualThrustRatio;
        const enginesOn = this.hangarMode ? true : this.physics.enginesRunning;
        const fanSpeed = simPaused
          ? 0
          : enginesOn
            ? 7 + thrustRatio * 52
            : thrustRatio > 0.01
              ? thrustRatio * 52
              : 0;
        for (const fan of this.playerRig.fanDisks) {
          fan.rotation.z += fanSpeed * dt;
        }
        for (const blur of this.playerRig.propBlurDisks) {
          const mat = blur.material as THREE.MeshBasicMaterial;
          mat.opacity = !enginesOn && thrustRatio <= 0.01 ? 0.01 : 0.06 + thrustRatio * 0.22;
        }
        const lightsActive = this.hangarMode ? this.hangarLightsOn : true;
        for (const nl of this.playerRig.navLights) {
          nl.visible = lightsActive;
        }
        this.playerRig.beaconLight.visible =
          lightsActive && Math.sin(this.elapsedSec * 7.5) > 0.35;
        const lowVisLights =
          this.activeTimeOfDay === 'night' ||
          this.activeTimeOfDay === 'sunset' ||
          this.activeTimeOfDay === 'morning' ||
          this.activeWeather === 'fog' ||
          this.activeWeather === 'thunderstorm' ||
          this.activeWeather === 'heavy-rain' ||
          this.activeWeather === 'snow';
        this.playerRig.landingBeam.visible =
          lightsActive &&
          ((this.hangarMode && this.hangarGearDown) ||
            (!this.hangarMode &&
              this.physics.gearDown &&
              lowVisLights &&
              this.activeFlight));
      }

      // Keep sun shadow frustum centered near active inspection stage or aircraft
      const focusPos = this.hangarMode ? HANGAR_STAGE_WORLD_POS : this.physics.position;
      if (!this.isSoftwareGl) {
        this.sunLight.target.position.set(focusPos.x, 0, focusPos.z);
        this.sunLight.position.set(
          focusPos.x + this.sunOffsetVec.x,
          this.sunOffsetVec.y,
          focusPos.z + this.sunOffsetVec.z
        );
      }

      if (!simPaused) {
        if (this.airportWorld) {
          this.airportWorld.update(dt, this.elapsedSec);
        }
        if (this.openWorld) {
          this.openWorld.update(this.camera, focusPos);
        }
        if (this.skySystem) {
          this.lightningFlashIntensity = this.skySystem.update(
            dt,
            this.camera.position,
            () => {
              if (!this.hangarMode) {
                window.setTimeout(() => this.audio.playThunder(), 180);
              }
            }
          );
        }
      }

      // Modulate scene lighting dynamically on storm lightning flashes
      this.sunLight.intensity = this.baseSunIntensity + this.lightningFlashIntensity * 2.8;
      this.hemiLight.intensity = this.baseHemiIntensity + this.lightningFlashIntensity * 1.4;

      this.updateCamera(dt);

      const telemetry = this.physics.getTelemetry();
      if (this.activeFlight) {
        const opsInput = {
          position: this.physics.position,
          velocity: this.physics.velocity,
          onGround: this.physics.onGround,
          enginesRunning: this.physics.enginesRunning,
          brakesOn: this.physics.brakesOn,
          brakingInput: this.lastBrakingInput,
          gearDown: this.physics.gearDown,
          flapsIndex: this.physics.flapsIndex,
          throttlePct: telemetry.throttlePct,
          airspeedKts: telemetry.airspeedKts,
          groundSpeedKts: telemetry.groundSpeedKts,
          aglFt: telemetry.aglFt,
          headingDeg: telemetry.headingDeg,
          rollDeg: telemetry.rollDeg,
          lastTouchdownFpm: this.physics.lastTouchdownFpm,
        };
        if (!simPaused) {
          this.ops.update(opsInput);
        }
        const opsState = this.ops.getState(opsInput);
        telemetry.flightOps = opsState;
        if (!simPaused) {
          this.missionTracker.update(dt, telemetry, opsState);
        }
        telemetry.missionStatus = this.missionTracker.getStatus();

        // Update 3D Ground Beacon & ILS Approach Corridor Hoops
        const guidance = this.ops.getGuidanceTarget(this.physics.position);
        this.groundBeaconGroup.visible = guidance.visible;
        if (guidance.visible) {
          this.groundBeaconGroup.position.set(guidance.x, 0.25, guidance.z);
          this.groundBeaconRingMat.color.setHex(guidance.colorHex);
          this.groundBeaconPillarMat.color.setHex(guidance.colorHex);
          const s = 1 + Math.sin(this.elapsedSec * 4) * 0.14;
          this.groundBeaconGroup.scale.set(s, 1, s);
        }

        const showHoops =
          !this.physics.onGround &&
          (opsState.opsPhase === 'APPROACH' ||
            (opsState.opsPhase === 'ENROUTE' && opsState.distToArrivalThresholdNm <= 5.5));
        this.approachHoopsGroup.visible = showHoops;
      } else {
        this.groundBeaconGroup.visible = false;
        this.approachHoopsGroup.visible = false;
      }

      const interiorCamera =
        this.cameraMode === 'cockpit' || this.cameraMode === 'passenger';
      this.audio.updateFlightAudio(
        this.physics.actualThrustRatio,
        telemetry.airspeedKts,
        this.activeFlight && !simPaused,
        telemetry.stallWarning,
        this.physics.enginesRunning,
        this.activeWeather,
        interiorCamera
      );

      // Live-update 3D Cockpit Avionics MFD CanvasTexture from real simulation telemetry
      if (
        this.playerRig &&
        (this.cameraMode === 'cockpit' || this.hangarCockpitInspect) &&
        now - this.lastAvionicsRedraw > 80
      ) {
        this.lastAvionicsRedraw = now;
        const rpmPct = this.hangarMode
          ? this.hangarSurfaceTest
            ? 74
            : 26
          : telemetry.enginesRunning
            ? Math.max(24, telemetry.throttlePct)
            : 0;
        drawLiveCockpitInstruments(
          this.playerRig.avionicsCtx,
          this.playerRig.avionicsCanvas.width,
          this.playerRig.avionicsCanvas.height,
          {
            airspeedKts: telemetry.airspeedKts,
            altitudeFt: telemetry.altitudeFt,
            verticalSpeedFpm: telemetry.verticalSpeedFpm,
            headingDeg: telemetry.headingDeg,
            bearingToDestDeg: telemetry.bearingToDestDeg,
            pitchDeg: telemetry.pitchDeg,
            rollDeg: telemetry.rollDeg,
            rpmPct,
            fuelPct: telemetry.fuelPct,
            flapsDeg: this.hangarMode ? this.hangarFlapsIndex * 10 : telemetry.flapsDeg,
            gearDown: this.hangarMode ? this.hangarGearDown : telemetry.gearDown,
            enginesRunning: this.hangarMode ? true : telemetry.enginesRunning,
            brakesOn: telemetry.brakesOn,
            airBrakesOn: telemetry.airBrakesOn,
            autopilotHold: telemetry.autopilotHold,
            stallWarning: telemetry.stallWarning,
            departureIata: this.departureAirport.iata,
            arrivalIata: this.arrivalAirport.iata,
            distRemainingNm: telemetry.realDistRemainingNm,
          }
        );
        this.playerRig.avionicsTex.needsUpdate = true;
      }

      if (this.onTelemetry && now - this.lastTelemetryPush > 66) {
        this.lastTelemetryPush = now;
        this.onTelemetry(telemetry);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (this.activeFlight) e.preventDefault();
    }
    this.keysHeld.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = () => {
    this.keysHeld.clear();
    this.touchInputs.pitch = 0;
    this.touchInputs.roll = 0;
    this.touchInputs.yaw = 0;
    this.touchInputs.throttleDelta = 0;
    this.touchInputs.brakes = false;
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextIssue?.(true);
  };

  private handleContextRestored = () => {
    this.onContextIssue?.(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.airportWorld?.dispose();
    this.hangarStage?.dispose();
    this.openWorld?.dispose();
    this.skySystem?.dispose();
    this.playerRig?.dispose();
    this.groundBeaconRingMat.dispose();
    this.groundBeaconPillarMat.dispose();
    this.guidanceGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
      }
    });
    Object.values(this.textures).forEach((t) => t.dispose());
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
