import * as THREE from 'three';

export interface ProceduralTextureSet {
  runway: THREE.CanvasTexture;
  apron: THREE.CanvasTexture;
  terminalGlass: THREE.CanvasTexture;
  terrain: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  lightHalo: THREE.CanvasTexture;
  maxAnisotropy: number;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));

  return {
    runway: createRunwayTexture('31L', '13R', anisotropy),
    apron: buildApronTexture(anisotropy),
    terminalGlass: buildTerminalGlassTexture(anisotropy),
    terrain: buildTerrainTexture(anisotropy),
    roadAsphalt: buildRoadTexture(anisotropy),
    contactShadow: buildContactShadowTexture(),
    lightHalo: buildLightHaloTexture(),
    maxAnisotropy: anisotropy,
  };
}

export function createRunwayTexture(
  southNum: string,
  northNum: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Weathered dark asphalt base
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle asphalt grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const shade = 31 + Math.floor(Math.random() * 20);
    ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Rubber touchdown skid streaks near ends
  const addSkidZone = (yStart: number, yEnd: number) => {
    const grad = ctx.createLinearGradient(0, yStart, 0, yEnd);
    grad.addColorStop(0, 'rgba(12,14,18,0)');
    grad.addColorStop(0.45, 'rgba(12,14,18,0.55)');
    grad.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(150, yStart, 212, yEnd - yStart);
  };
  addSkidZone(1650, 1920);
  addSkidZone(130, 390);

  // Side edge lines
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(26, 20, 10, canvas.height - 40);
  ctx.fillRect(canvas.width - 36, 20, 10, canvas.height - 40);

  // Threshold piano keys (bottom & top)
  for (let i = 0; i < 8; i++) {
    const x = 58 + i * 52;
    ctx.fillRect(x, canvas.height - 135, 28, 95);
    ctx.fillRect(x, 40, 28, 95);
  }

  // Aiming point blocks + Touchdown zone bars
  ctx.fillRect(120, canvas.height - 340, 44, 110);
  ctx.fillRect(canvas.width - 164, canvas.height - 340, 44, 110);
  ctx.fillRect(120, 230, 44, 110);
  ctx.fillRect(canvas.width - 164, 230, 44, 110);

  // Touchdown zone stripes
  for (const offset of [480, 620]) {
    ctx.fillRect(145, canvas.height - offset, 26, 56);
    ctx.fillRect(canvas.width - 171, canvas.height - offset, 26, 56);
    ctx.fillRect(145, offset - 56, 26, 56);
    ctx.fillRect(canvas.width - 171, offset - 56, 26, 56);
  }

  // Dashed centerline
  for (let y = 260; y < canvas.height - 260; y += 92) {
    ctx.fillRect(canvas.width / 2 - 7, y, 14, 52);
  }

  // Runway designation numbers
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 62px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(southNum, canvas.width / 2, canvas.height - 175);
  ctx.translate(canvas.width / 2, 195);
  ctx.rotate(Math.PI);
  ctx.fillText(northNum, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createAirportSignTexture(
  label: string,
  variant: 'mandatory' | 'direction' | 'facility' | 'gate',
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'mandatory') {
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#ffffff';
  } else if (variant === 'direction') {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#111827';
  } else if (variant === 'facility') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#f8fafc';
  } else {
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#ffffff';
  }

  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 84);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createGateApronMarkTexture(
  gateId: string,
  anisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 74px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(gateId, 128, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function buildApronTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#535b66';
  ctx.fillRect(0, 0, 512, 512);

  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(22, 27, 34, 0.42)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 14);
  tex.anisotropy = anisotropy;
  return tex;
}

function buildRoadTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d333d';
  ctx.fillRect(0, 0, 256, 512);

  // Side lane border stripes
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(234, 0, 8, 512);

  // Center dashed yellow line
  ctx.fillStyle = '#facc15';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(124, y + 8, 8, 36);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 24);
  tex.anisotropy = anisotropy;
  return tex;
}

function buildTerminalGlassTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e3a5f');
  grad.addColorStop(0.5, '#152c47');
  grad.addColorStop(1, '#0f1f33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 16; col++) {
      const lit = (row === 1 || row === 2) && (col + row) % 3 !== 0;
      ctx.fillStyle = lit ? 'rgba(253, 224, 150, 0.36)' : 'rgba(56, 189, 248, 0.12)';
      ctx.fillRect(col * 32 + 3, row * 64 + 6, 26, 52);
    }
  }

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  for (let col = 0; col <= 512; col += 32) {
    ctx.beginPath();
    ctx.moveTo(col, 0);
    ctx.lineTo(col, 256);
    ctx.stroke();
  }
  for (let row = 0; row <= 256; row += 64) {
    ctx.beginPath();
    ctx.moveTo(0, row);
    ctx.lineTo(512, row);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(5, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function buildTerrainTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#365037';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(72, 102, 64, 0.35)' : 'rgba(40, 62, 42, 0.35)';
    ctx.fillRect(0, y, 512, 32);
  }

  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(92, 124, 72, 0.18)' : 'rgba(28, 44, 30, 0.2)';
    ctx.fillRect(x, y, 4, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(160, 160);
  tex.anisotropy = anisotropy;
  return tex;
}

function buildContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildLightHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface LiveCockpitDrawData {
  airspeedKts: number;
  altitudeFt: number;
  verticalSpeedFpm: number;
  headingDeg: number;
  bearingToDestDeg: number;
  pitchDeg: number;
  rollDeg: number;
  rpmPct: number;
  fuelPct: number;
  flapsDeg: number;
  gearDown: boolean;
  enginesRunning: boolean;
  brakesOn: boolean;
  airBrakesOn: boolean;
  autopilotHold: boolean;
  stallWarning: boolean;
  departureIata: string;
  arrivalIata: string;
  distRemainingNm: number;
}

export interface LiveCockpitCanvasBundle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
}

export function drawLiveCockpitInstruments(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  d: LiveCockpitDrawData
): void {
  // Matte charcoal avionics panel bezel
  ctx.fillStyle = '#090f1a';
  ctx.fillRect(0, 0, w, h);

  const screens = [
    { x: 14, y: 18, w: 112, h: 152, kind: 'pfd' as const },
    { x: 138, y: 18, w: 108, h: 152, kind: 'nd' as const },
    { x: 258, y: 18, w: 114, h: 152, kind: 'eicas' as const },
    { x: 384, y: 18, w: 114, h: 152, kind: 'route' as const },
  ];

  for (const s of screens) {
    ctx.fillStyle = '#030812';
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.strokeStyle = d.stallWarning ? '#ef4444' : '#334155';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(s.x, s.y, s.w, s.h);

    if (s.kind === 'pfd') {
      // Dynamic Artificial Horizon clipped inside center viewport
      const hx = s.x + 22;
      const hy = s.y + 18;
      const hw = s.w - 44;
      const hh = 86;

      ctx.save();
      ctx.beginPath();
      ctx.rect(hx, hy, hw, hh);
      ctx.clip();

      ctx.translate(hx + hw / 2, hy + hh / 2);
      ctx.rotate((-d.rollDeg * Math.PI) / 180);
      const pitchShift = Math.max(-28, Math.min(28, d.pitchDeg * 1.4));
      ctx.translate(0, pitchShift);

      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-100, -100, 200, 100);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-100, 0, 200, 100);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-80, 0);
      ctx.lineTo(80, 0);
      ctx.stroke();

      ctx.lineWidth = 1;
      for (const pLine of [-18, -9, 9, 18]) {
        ctx.beginPath();
        ctx.moveTo(-12, pLine);
        ctx.lineTo(12, pLine);
        ctx.stroke();
      }
      ctx.restore();

      // Fixed Aircraft Reference Waterline
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx + hw / 2 - 12, hy + hh / 2);
      ctx.lineTo(hx + hw / 2 - 3, hy + hh / 2);
      ctx.moveTo(hx + hw / 2 + 3, hy + hh / 2);
      ctx.lineTo(hx + hw / 2 + 12, hy + hh / 2);
      ctx.stroke();

      // IAS & ALT Tapes
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(s.x + 3, hy, 17, hh);
      ctx.fillRect(s.x + s.w - 20, hy, 17, hh);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${d.airspeedKts}`, s.x + 11, hy + hh / 2 + 3);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(
        d.altitudeFt >= 1000 ? `${(d.altitudeFt / 1000).toFixed(1)}k` : `${d.altitudeFt}`,
        s.x + s.w - 11,
        hy + hh / 2 + 3
      );

      // HDG & VSI Bottom Strip
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(s.x + 4, s.y + 112, s.w - 8, 32);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`HDG ${String(d.headingDeg).padStart(3, '0')}°`, s.x + s.w / 2, s.y + 125);
      ctx.fillStyle = d.verticalSpeedFpm >= 0 ? '#4ade80' : '#fbbf24';
      ctx.font = '9px monospace';
      ctx.fillText(
        `VS ${d.verticalSpeedFpm >= 0 ? '+' : ''}${d.verticalSpeedFpm}`,
        s.x + s.w / 2,
        s.y + 139
      );
    } else if (s.kind === 'nd') {
      // Live GPS Compass & Route Track Rose
      const cx = s.x + s.w / 2;
      const cy = s.y + 84;
      const rad = 42;

      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34,197,94,0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      // Track & Bearing Vector
      const relBrgRad = ((d.bearingToDestDeg - d.headingDeg) * Math.PI) / 180;
      const bx = cx + Math.sin(relBrgRad) * rad;
      const by = cy - Math.cos(relBrgRad) * rad;
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Aircraft Triangle
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx - 5, cy + 5);
      ctx.lineTo(cx + 5, cy + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`BRG ${String(d.bearingToDestDeg).padStart(3, '0')}°`, cx, s.y + 18);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '9px monospace';
      ctx.fillText(`${d.distRemainingNm} NM`, cx, s.y + 142);
    } else if (s.kind === 'eicas') {
      // Engine N1 RPM Gauge & Fuel / Flaps / Gear
      const rpmNorm = Math.max(0, Math.min(1, d.rpmPct / 100));
      const drawArcGauge = (gx: number, gy: number, frac: number, label: string, color: string) => {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(gx, gy, 17, Math.PI * 0.75, Math.PI * 2.25);
        ctx.stroke();

        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(gx, gy, 17, Math.PI * 0.75, Math.PI * (0.75 + frac * 1.5));
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, gx, gy + 4);
      };

      drawArcGauge(
        s.x + 31,
        s.y + 38,
        d.enginesRunning ? Math.max(0.22, rpmNorm) : 0,
        d.enginesRunning ? `${d.rpmPct}%` : 'OFF',
        d.enginesRunning ? '#22c55e' : '#ef4444'
      );
      drawArcGauge(
        s.x + 83,
        s.y + 38,
        d.fuelPct / 100,
        `${d.fuelPct}%`,
        d.fuelPct < 20 ? '#ef4444' : '#38bdf8'
      );

      ctx.fillStyle = '#94a3b8';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('N1 RPM', s.x + 31, s.y + 66);
      ctx.fillText('FUEL', s.x + 83, s.y + 66);

      // Gear & Flap Annunciators
      ctx.fillStyle = d.gearDown ? '#16a34a' : '#334155';
      ctx.fillRect(s.x + 10, s.y + 82, 44, 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(d.gearDown ? 'GEAR DN' : 'GEAR UP', s.x + 32, s.y + 96);

      ctx.fillStyle = d.flapsDeg > 0 ? '#0284c7' : '#334155';
      ctx.fillRect(s.x + 60, s.y + 82, 44, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`FLP ${d.flapsDeg}°`, s.x + 82, s.y + 96);

      ctx.fillStyle = d.brakesOn ? '#dc2626' : '#1e293b';
      ctx.fillRect(s.x + 10, s.y + 114, 44, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(d.brakesOn ? 'PRK BRK' : 'BRK OFF', s.x + 32, s.y + 127);

      ctx.fillStyle = d.autopilotHold ? '#d97706' : '#1e293b';
      ctx.fillRect(s.x + 60, s.y + 114, 44, 20);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(d.autopilotHold ? 'A/P ON' : 'MANUAL', s.x + 82, s.y + 127);
    } else {
      // FMS Route & Flight Status MFD
      const cx = s.x + s.w / 2;
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${d.departureIata} -> ${d.arrivalIata}`, cx, s.y + 26);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x + 14, s.y + 42);
      ctx.lineTo(s.x + s.w - 14, s.y + 42);
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10px monospace';
      ctx.fillText(`IAS ${d.airspeedKts} KT`, cx, s.y + 64);
      ctx.fillText(`ALT ${d.altitudeFt} FT`, cx, s.y + 82);
      ctx.fillText(`HDG ${String(d.headingDeg).padStart(3, '0')}°`, cx, s.y + 100);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`DIST ${d.distRemainingNm} NM`, cx, s.y + 120);
      ctx.fillStyle = d.airBrakesOn ? '#fbbf24' : '#64748b';
      ctx.fillText(d.airBrakesOn ? 'SPD BRK ARMED' : 'SYS NORMAL', cx, s.y + 140);
    }
  }
}

export function createLiveCockpitTexture(): LiveCockpitCanvasBundle {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  drawLiveCockpitInstruments(ctx, canvas.width, canvas.height, {
    airspeedKts: 0,
    altitudeFt: 0,
    verticalSpeedFpm: 0,
    headingDeg: 310,
    bearingToDestDeg: 310,
    pitchDeg: 0,
    rollDeg: 0,
    rpmPct: 0,
    fuelPct: 100,
    flapsDeg: 0,
    gearDown: true,
    enginesRunning: false,
    brakesOn: true,
    airBrakesOn: false,
    autopilotHold: false,
    stallWarning: false,
    departureIata: 'DEP',
    arrivalIata: 'ARR',
    distRemainingNm: 0,
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

export function createCockpitInstrumentTexture(): THREE.CanvasTexture {
  return createLiveCockpitTexture().texture;
}

export function createPassengerWindowsTexture(
  style: 'airline' | 'oval' | 'cessna' | 'cargo',
  fuselageHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = fuselageHex;
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle metallic skin panel seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  if (style === 'cargo') {
    // Solid freighter stripe + reinforced forward cargo door hazard hatch
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 82, 1024, 22);
    // Main deck freight door outline
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 6;
    ctx.strokeRect(210, 16, 150, 84);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.strokeRect(216, 22, 138, 72);
    // Two small courier windows forward
    for (const wx of [70, 106]) {
      ctx.fillStyle = '#0c192c';
      ctx.fillRect(wx, 44, 18, 24);
    }
  } else if (style === 'oval') {
    // Executive G650 signature large oval panoramic windows + cheatline
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 92, 1024, 14);
    for (let x = 80; x < 910; x += 98) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.ellipse(x, 58, 24, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#081221';
      ctx.beginPath();
      ctx.ellipse(x, 58, 20, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(253, 230, 138, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x, 60, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'cessna') {
    // General aviation recessed panoramic cabin side windows + stripe
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 88, 1024, 16);
    ctx.fillStyle = '#081324';
    ctx.fillRect(140, 22, 280, 56);
    ctx.fillRect(450, 24, 240, 52);
    ctx.fillRect(720, 30, 120, 38);
  } else {
    // Airline passenger windows + doors
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 94, 1024, 14);
    for (let x = 42; x < 982; x += 26) {
      // Leave boarding door gaps
      if ((x > 110 && x < 165) || (x > 520 && x < 565) || (x > 870 && x < 920)) {
        continue;
      }
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x - 1, 41, 14, 26);
      ctx.fillStyle = (x / 26) % 4 === 0 ? '#1e3a5f' : '#fef08a';
      ctx.fillRect(x + 1, 43, 10, 22);
      ctx.fillStyle = 'rgba(12, 20, 34, 0.72)';
      ctx.fillRect(x + 1, 43, 10, 11);
    }
    // Cabin door frames
    for (const dx of [120, 882]) {
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      ctx.strokeRect(dx, 24, 34, 72);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(dx + 11, 36, 12, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
