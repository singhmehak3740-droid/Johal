import * as THREE from 'three';
import { TimeOfDay, WeatherPreset } from '../../types/simulator';

export interface WorldSkyRig {
  group: THREE.Group;
  setAtmosphere: (timeOfDay: TimeOfDay, weather: WeatherPreset, cloudsEnabled: boolean) => void;
  update: (
    dt: number,
    cameraPos: THREE.Vector3,
    onLightningStrike?: () => void
  ) => number; // Returns current lightning flash intensity 0..1
  dispose: () => void;
}

interface CloudDeckItem {
  group: THREE.Group;
  offsetX: number;
  offsetZ: number;
  altitude: number;
  speedX: number;
  speedZ: number;
}

const MAX_RAIN_DROPS = 1500;
const MAX_SNOW_FLAKES = 900;

export function createWorldSkySystem(): WorldSkyRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // 1. Procedural Sky Dome Shader (Morning, Afternoon, Sunset, Night + Weather Haze + Flash)
  const skyGeo = track(new THREE.SphereGeometry(18500, 32, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x1e64b4) },
        horizonColor: { value: new THREE.Color(0x9bd2f8) },
        sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
        sunColor: { value: new THREE.Color(0xfff5d6) },
        starStrength: { value: 0.0 },
        sunStrength: { value: 1.0 },
        lightningBoost: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float starStrength;
        uniform float sunStrength;
        uniform float lightningBoost;
        varying vec3 vWorldDir;

        float hashStar(vec3 p) {
          p = fract(p * vec3(443.897, 441.423, 437.195));
          p += dot(p, p.yzx + 19.19);
          return fract((p.x + p.y) * p.z);
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));

          // Sun disc & atmospheric Mie glow (attenuated by overcast/fog/storm)
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 10.0) * 0.35 * sunStrength;
          col += sunColor * smoothstep(0.9985, 0.9996, sunDot) * 1.4 * sunStrength;

          // Subtle night stars
          if (starStrength > 0.01 && dir.y > 0.05) {
            vec3 grid = floor(dir * 260.0);
            float star = step(0.9965, hashStar(grid));
            col += vec3(0.85, 0.92, 1.0) * star * starStrength * smoothstep(0.05, 0.35, dir.y);
          }

          // Storm lightning sky illumination pulse
          col += vec3(0.65, 0.78, 1.0) * lightningBoost * 0.65;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );

  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  group.add(skyDome);

  // 2. Multi-Altitude Moving 3D Cloud Deck wrapping around the aircraft
  const puffGeo = track(new THREE.IcosahedronGeometry(1, 2));
  const cloudMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.86,
    })
  );

  const clouds: CloudDeckItem[] = [];
  const cloudSpan = 14000;

  for (let i = 0; i < 42; i++) {
    const cGroup = new THREE.Group();
    const puffs = 4 + (i % 3);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      const s = 52 + ((i + p) % 4) * 26;
      puff.scale.set(s * 1.85, s * 0.65, s * 1.35);
      puff.position.set((p - puffs * 0.5) * 44, (p % 2) * 14, Math.sin(p * 1.9) * 26);
      cGroup.add(puff);
    }

    const offsetX = ((i * 3917) % cloudSpan) - cloudSpan * 0.5;
    const offsetZ = ((i * 5741) % cloudSpan) - cloudSpan * 0.5;
    const altitude = 540 + (i % 7) * 195;

    cGroup.position.set(offsetX, altitude, offsetZ);
    group.add(cGroup);
    clouds.push({
      group: cGroup,
      offsetX,
      offsetZ,
      altitude,
      speedX: 16 + (i % 5) * 4,
      speedZ: 5 + (i % 3) * 3,
    });
  }

  // 3. Dynamic Rain Streak Particle Volume (LineSegments around active camera)
  const rainPositions = new Float32Array(MAX_RAIN_DROPS * 2 * 3);
  const rainOffsets = new Float32Array(MAX_RAIN_DROPS * 3);
  for (let i = 0; i < MAX_RAIN_DROPS; i++) {
    rainOffsets[i * 3] = (Math.random() - 0.5) * 170;
    rainOffsets[i * 3 + 1] = Math.random() * 110 - 30;
    rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 170;
  }
  const rainGeo = track(new THREE.BufferGeometry());
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeo.setDrawRange(0, 0);
  const rainMat = track(
    new THREE.LineBasicMaterial({
      color: 0xcbe6ff,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // 4. Dynamic Snow Flake Particle Volume (Points around active camera)
  const snowPositions = new Float32Array(MAX_SNOW_FLAKES * 3);
  const snowOffsets = new Float32Array(MAX_SNOW_FLAKES * 3);
  for (let i = 0; i < MAX_SNOW_FLAKES; i++) {
    snowOffsets[i * 3] = (Math.random() - 0.5) * 160;
    snowOffsets[i * 3 + 1] = Math.random() * 95 - 25;
    snowOffsets[i * 3 + 2] = (Math.random() - 0.5) * 160;
  }
  const snowGeo = track(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = track(
    new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.75,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  group.add(snowPoints);

  // 5. 3D Jagged Storm Lightning Bolt Line
  const boltPts = new Float32Array(12 * 3);
  const boltGeo = track(new THREE.BufferGeometry());
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPts, 3));
  const boltMat = track(
    new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.95,
    })
  );
  const boltLine = new THREE.Line(boltGeo, boltMat);
  boltLine.frustumCulled = false;
  boltLine.visible = false;
  group.add(boltLine);

  let currentWeather: WeatherPreset = 'cloudy';
  let windSpeedScale = 1.0;
  let activeRainCount = 0;
  let snowActive = false;
  let lightningActive = false;
  let lightningTimerSec = 2.5;
  let flashRemainingSec = 0;
  let flashIntensity = 0;
  let simClock = 0;

  const setAtmosphere = (
    timeOfDay: TimeOfDay,
    weather: WeatherPreset,
    cloudsEnabled: boolean
  ) => {
    currentWeather = weather;

    const isStormy =
      weather === 'thunderstorm' || weather === 'lightning' || weather === 'heavy-rain';
    const isOvercast =
      isStormy || weather === 'cloudy' || weather === 'rain' || weather === 'fog' || weather === 'snow';

    if (timeOfDay === 'morning') {
      skyMat.uniforms.topColor.value.setHex(isStormy ? 0x334155 : isOvercast ? 0x4b6a8e : 0x2b6cb0);
      skyMat.uniforms.horizonColor.value.setHex(
        weather === 'fog' ? 0xcbd5e1 : isStormy ? 0x64748b : 0xfbbf88
      );
      skyMat.uniforms.sunDir.value.set(0.72, 0.22, 0.45).normalize();
      skyMat.uniforms.sunColor.value.setHex(0xffc98b);
      skyMat.uniforms.starStrength.value = 0.08;
      cloudMat.color.setHex(isStormy ? 0x64748b : 0xfde2c4);
    } else if (timeOfDay === 'afternoon') {
      skyMat.uniforms.topColor.value.setHex(
        isStormy ? 0x2b3648 : isOvercast ? 0x4b6b8f : 0x1a5fb4
      );
      skyMat.uniforms.horizonColor.value.setHex(
        weather === 'fog' ? 0xcbd5e1 : isStormy ? 0x5c6b7e : isOvercast ? 0x94a8be : 0x9bd2f8
      );
      skyMat.uniforms.sunDir.value.set(0.45, 0.72, 0.35).normalize();
      skyMat.uniforms.sunColor.value.setHex(0xfff5d6);
      skyMat.uniforms.starStrength.value = 0.0;
      cloudMat.color.setHex(isStormy ? 0x64748b : weather === 'snow' ? 0xe2e8f0 : 0xf8fafc);
    } else if (timeOfDay === 'sunset') {
      skyMat.uniforms.topColor.value.setHex(isStormy ? 0x1e2538 : 0x1f2b54);
      skyMat.uniforms.horizonColor.value.setHex(
        weather === 'fog' ? 0x948a8e : isStormy ? 0x58464c : 0xdf825f
      );
      skyMat.uniforms.sunDir.value.set(-0.68, 0.14, -0.4).normalize();
      skyMat.uniforms.sunColor.value.setHex(0xff9442);
      skyMat.uniforms.starStrength.value = isOvercast ? 0.05 : 0.22;
      cloudMat.color.setHex(isStormy ? 0x5d576b : 0xfdba74);
    } else {
      skyMat.uniforms.topColor.value.setHex(0x030712);
      skyMat.uniforms.horizonColor.value.setHex(weather === 'fog' ? 0x1e293b : 0x0d1b36);
      skyMat.uniforms.sunDir.value.set(0.3, 0.5, -0.4).normalize();
      skyMat.uniforms.sunColor.value.setHex(0x64748b);
      skyMat.uniforms.starStrength.value = isOvercast ? 0.12 : 0.95;
      cloudMat.color.setHex(isStormy ? 0x1e293b : 0x334155);
    }

    skyMat.uniforms.sunStrength.value =
      weather === 'fog' ? 0.15 : isStormy ? 0.25 : weather === 'sunny' ? 1.15 : 0.65;

    cloudMat.opacity = isStormy ? 0.95 : weather === 'fog' ? 0.92 : weather === 'sunny' ? 0.64 : 0.88;
    windSpeedScale =
      weather === 'strong-winds'
        ? 3.4
        : weather === 'thunderstorm'
          ? 2.8
          : weather === 'lightning' || weather === 'heavy-rain'
            ? 2.1
            : 1.0;

    clouds.forEach((c, idx) => {
      if (!cloudsEnabled) {
        c.group.visible = false;
      } else if (weather === 'sunny') {
        c.group.visible = idx % 4 === 0;
      } else if (weather === 'strong-winds') {
        c.group.visible = idx % 2 === 0;
      } else {
        c.group.visible = true;
      }
    });

    // Configure Rain / Snow / Lightning States
    activeRainCount =
      weather === 'heavy-rain' || weather === 'thunderstorm'
        ? MAX_RAIN_DROPS
        : weather === 'rain' || weather === 'lightning'
          ? Math.floor(MAX_RAIN_DROPS * 0.55)
          : 0;
    rainLines.visible = activeRainCount > 0;
    rainGeo.setDrawRange(0, activeRainCount * 2);
    rainMat.opacity = weather === 'heavy-rain' || weather === 'thunderstorm' ? 0.66 : 0.48;

    snowActive = weather === 'snow';
    snowPoints.visible = snowActive;

    lightningActive = weather === 'thunderstorm' || weather === 'lightning';
    if (!lightningActive) {
      boltLine.visible = false;
      flashIntensity = 0;
      flashRemainingSec = 0;
      skyMat.uniforms.lightningBoost.value = 0;
    } else {
      lightningTimerSec = weather === 'lightning' ? 1.6 : 2.6;
    }
  };

  const spawnLightningBolt = (cameraPos: THREE.Vector3) => {
    const angle = Math.random() * Math.PI * 2;
    const dist = 650 + Math.random() * 1400;
    const bx = cameraPos.x + Math.cos(angle) * dist;
    const bz = cameraPos.z + Math.sin(angle) * dist;
    const topY = Math.max(cameraPos.y + 420, 760);

    const posAttr = boltGeo.getAttribute('position') as THREE.BufferAttribute;
    let cx = bx;
    let cz = bz;
    for (let i = 0; i < 12; i++) {
      const frac = i / 11;
      const y = topY * (1 - frac);
      if (i > 0) {
        cx += (Math.random() - 0.5) * 95;
        cz += (Math.random() - 0.5) * 95;
      }
      posAttr.setXYZ(i, cx, y, cz);
    }
    posAttr.needsUpdate = true;
    boltLine.visible = true;
  };

  const update = (
    dt: number,
    cameraPos: THREE.Vector3,
    onLightningStrike?: () => void
  ): number => {
    simClock += dt;
    skyDome.position.copy(cameraPos);

    // Move Clouds cleanly around aircraft
    const half = cloudSpan * 0.5;
    for (const c of clouds) {
      if (!c.group.visible) continue;
      c.offsetX += c.speedX * windSpeedScale * dt;
      c.offsetZ += c.speedZ * windSpeedScale * dt;

      const rx = (((c.offsetX - cameraPos.x + half) % cloudSpan) + cloudSpan) % cloudSpan - half;
      const rz = (((c.offsetZ - cameraPos.z + half) % cloudSpan) + cloudSpan) % cloudSpan - half;
      c.group.position.set(cameraPos.x + rx, c.altitude, cameraPos.z + rz);
    }

    // Update Rain Particles around active camera
    if (rainLines.visible && activeRainCount > 0) {
      const fallSpeed = currentWeather === 'heavy-rain' || currentWeather === 'thunderstorm' ? 68 : 48;
      const driftX = currentWeather === 'thunderstorm' ? 16 : 7;
      const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const lenFactor = 0.048;

      for (let i = 0; i < activeRainCount; i++) {
        const idx = i * 3;
        rainOffsets[idx] += driftX * dt;
        rainOffsets[idx + 1] -= fallSpeed * dt;

        if (rainOffsets[idx + 1] < -32) {
          rainOffsets[idx] = (Math.random() - 0.5) * 170;
          rainOffsets[idx + 1] += 110;
          rainOffsets[idx + 2] = (Math.random() - 0.5) * 170;
        }
        if (rainOffsets[idx] > 85) rainOffsets[idx] -= 170;

        const wx = cameraPos.x + rainOffsets[idx];
        const wy = cameraPos.y + rainOffsets[idx + 1];
        const wz = cameraPos.z + rainOffsets[idx + 2];

        const vIdx = i * 6;
        arr[vIdx] = wx;
        arr[vIdx + 1] = wy;
        arr[vIdx + 2] = wz;
        arr[vIdx + 3] = wx - driftX * lenFactor;
        arr[vIdx + 4] = wy + fallSpeed * lenFactor;
        arr[vIdx + 5] = wz;
      }
      posAttr.needsUpdate = true;
    }

    // Update Snow Particles around active camera
    if (snowActive && snowPoints.visible) {
      const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < MAX_SNOW_FLAKES; i++) {
        const idx = i * 3;
        snowOffsets[idx] += (5.5 + Math.sin(simClock * 1.4 + i) * 2.2) * dt;
        snowOffsets[idx + 1] -= 11.5 * dt;
        snowOffsets[idx + 2] += Math.cos(simClock * 1.1 + i) * 1.6 * dt;

        if (snowOffsets[idx + 1] < -26) {
          snowOffsets[idx] = (Math.random() - 0.5) * 160;
          snowOffsets[idx + 1] += 95;
          snowOffsets[idx + 2] = (Math.random() - 0.5) * 160;
        }
        if (snowOffsets[idx] > 80) snowOffsets[idx] -= 160;

        arr[idx] = cameraPos.x + snowOffsets[idx];
        arr[idx + 1] = cameraPos.y + snowOffsets[idx + 1];
        arr[idx + 2] = cameraPos.z + snowOffsets[idx + 2];
      }
      posAttr.needsUpdate = true;
    }

    // Update Lightning Bolts & Illumination Flash
    if (lightningActive) {
      lightningTimerSec -= dt;
      if (lightningTimerSec <= 0) {
        lightningTimerSec =
          currentWeather === 'lightning'
            ? 1.8 + Math.random() * 3.0
            : 3.2 + Math.random() * 5.0;
        flashRemainingSec = 0.24;
        flashIntensity = 1.0;
        spawnLightningBolt(cameraPos);
        if (onLightningStrike) onLightningStrike();
      }

      if (flashRemainingSec > 0) {
        flashRemainingSec -= dt;
        // Double flicker pulse typical of real lightning
        const flicker = flashRemainingSec > 0.14 || flashRemainingSec < 0.08 ? 1.0 : 0.25;
        flashIntensity = Math.max(0, (flashRemainingSec / 0.24) * flicker);
      } else {
        flashIntensity = 0;
        boltLine.visible = false;
      }
    } else {
      flashIntensity = 0;
    }

    skyMat.uniforms.lightningBoost.value = flashIntensity;
    return flashIntensity;
  };

  return {
    group,
    setAtmosphere,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
