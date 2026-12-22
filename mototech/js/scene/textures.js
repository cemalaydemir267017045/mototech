import * as THREE from 'three';

const cache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function getCarbonTexture() {
  if (cache.has('carbon')) return cache.get('carbon');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const b = makeCanvas(size, size);
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const phase = ((x / cell) + (y / cell)) % 2;
      const g = phase === 0
        ? ctx.createLinearGradient(x, y, x + cell, y)
        : ctx.createLinearGradient(x, y, x, y + cell);
      g.addColorStop(0, '#0f1012');
      g.addColorStop(0.5, '#2b2d34');
      g.addColorStop(1, '#101114');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, cell, cell);

      const bg = phase === 0
        ? bctx.createLinearGradient(x, y, x + cell, y)
        : bctx.createLinearGradient(x, y, x, y + cell);
      bg.addColorStop(0, '#222');
      bg.addColorStop(0.5, '#e8e8e8');
      bg.addColorStop(1, '#222');
      bctx.fillStyle = bg;
      bctx.fillRect(x, y, cell, cell);
    }
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.anisotropy = 8;
  });
  const res = { map, bumpMap };
  cache.set('carbon', res);
  return res;
}

export function getTireTexture(type = 'sport') {
  const key = `tire-${type}`;
  if (cache.has(key)) return cache.get(key);

  const w = 512;
  const h = 512;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const b = makeCanvas(w, h);
  const bctx = b.getContext('2d');

  // Dark matte rubber base with subtle sheen variation
  ctx.fillStyle = '#18191b';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, w, h);

  // Micro rubber grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 20 + Math.floor(Math.random() * 14);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }

  bctx.strokeStyle = '#121212';
  ctx.strokeStyle = '#0c0d0f';

  if (type === 'sport') {
    // Pirelli Diablo Supercorsa inspired lightning grooves
    bctx.lineWidth = 7;
    ctx.lineWidth = 6;
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const x = (i / steps) * w;
      [ctx, bctx].forEach((g) => {
        g.beginPath();
        g.moveTo(x, h * 0.44);
        g.quadraticCurveTo(x + 22, h * 0.30, x + 42, h * 0.16);
        g.stroke();

        g.beginPath();
        g.moveTo(x + 24, h * 0.56);
        g.quadraticCurveTo(x + 44, h * 0.70, x + 64, h * 0.84);
        g.stroke();
      });
    }
  } else if (type === 'adventure') {
    // Chunky dual-sport blocks
    const cols = 12;
    for (let i = 0; i < cols; i++) {
      const x = (i / cols) * w;
      const offset = (i % 2) * 14;
      bctx.fillStyle = '#181818';
      ctx.fillStyle = '#0b0c0d';
      // Cross grooves
      [0.20, 0.36, 0.52, 0.68, 0.82].forEach((yy) => {
        ctx.fillRect(x + offset * 0.4, yy * h - 10, 14, 24);
        bctx.fillRect(x + offset * 0.4, yy * h - 10, 14, 24);
      });
    }
  } else if (type === 'cruiser') {
    // Deep water evacuation grooves
    bctx.lineWidth = 8;
    ctx.lineWidth = 7;
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const x = (i / steps) * w;
      [ctx, bctx].forEach((g) => {
        g.beginPath();
        g.moveTo(x, h * 0.49);
        g.lineTo(x + 38, h * 0.18);
        g.stroke();

        g.beginPath();
        g.moveTo(x + 30, h * 0.51);
        g.lineTo(x + 68, h * 0.82);
        g.stroke();
      });
    }
    // Center circumferential groove
    [ctx, bctx].forEach((g) => {
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, h * 0.5);
      g.lineTo(w, h * 0.5);
      g.stroke();
    });
  } else {
    // Classic cafe racer diamond-sipe pattern
    bctx.lineWidth = 6;
    ctx.lineWidth = 5;
    for (let i = 0; i < 16; i++) {
      const x = (i / 16) * w;
      [ctx, bctx].forEach((g) => {
        g.beginPath();
        g.moveTo(x, h * 0.18);
        g.lineTo(x + 28, h * 0.5);
        g.lineTo(x, h * 0.82);
        g.stroke();
      });
    }
    [ctx, bctx].forEach((g) => {
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(0, h * 0.5);
      g.lineTo(w, h * 0.5);
      g.stroke();
    });
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 1);
    t.anisotropy = 8;
  });
  const res = { map, bumpMap };
  cache.set(key, res);
  return res;
}

export function getBrakeDiscTexture() {
  if (cache.has('disc')) return cache.get('disc');
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;

  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const a = makeCanvas(size, size);
  const actx = a.getContext('2d');

  // Transparent background
  actx.fillStyle = '#000';
  actx.fillRect(0, 0, size, size);

  // Outer swept steel band
  ctx.fillStyle = '#8b9097';
  ctx.fillRect(0, 0, size, size);

  actx.fillStyle = '#fff';
  actx.beginPath();
  actx.arc(cx, cy, size * 0.49, 0, Math.PI * 2);
  actx.fill();

  // Inner cutout
  actx.fillStyle = '#000';
  actx.beginPath();
  actx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  actx.fill();

  // Radial brushed metallic rings
  for (let r = size * 0.34; r < size * 0.49; r += 2) {
    const shade = 155 + Math.sin(r * 1.4) * 28;
    ctx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Drilled cooling holes
  actx.fillStyle = '#000';
  ctx.fillStyle = '#202226';
  const rows = 20;
  for (let i = 0; i < rows; i++) {
    const baseAngle = (i / rows) * Math.PI * 2;
    [0.37, 0.415, 0.46].forEach((rf, idx) => {
      const ang = baseAngle + idx * 0.085;
      const hx = cx + Math.cos(ang) * size * rf;
      const hy = cy + Math.sin(ang) * size * rf;
      actx.beginPath();
      actx.arc(hx, hy, 5.2, 0, Math.PI * 2);
      actx.fill();

      ctx.beginPath();
      ctx.arc(hx, hy, 5.8, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  const map = new THREE.CanvasTexture(c);
  const alphaMap = new THREE.CanvasTexture(a);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const res = { map, alphaMap };
  cache.set('disc', res);
  return res;
}

export function getRadiatorTexture() {
  if (cache.has('radiator')) return cache.get('radiator');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const b = makeCanvas(size, size);
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#181a1e';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#222';
  bctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    ctx.fillStyle = '#525760';
    ctx.fillRect(0, y, size, 2);
    bctx.fillStyle = '#ddd';
    bctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 12) {
    ctx.fillStyle = '#2c3037';
    ctx.fillRect(x, 0, 2, size);
    bctx.fillStyle = '#999';
    bctx.fillRect(x, 0, 2, size);
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
  });
  const res = { map, bumpMap };
  cache.set('radiator', res);
  return res;
}

export function getSeatLeatherTexture() {
  if (cache.has('leather')) return cache.get('leather');
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const b = makeCanvas(size, size);
  const bctx = b.getContext('2d');

  ctx.fillStyle = '#1c1d21';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, size, size);

  // Subtle ribbed/grain pattern
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 14);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
    const bv = 135 + Math.floor(Math.random() * 30);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  // Rib stitching lines
  ctx.strokeStyle = '#0e0f12';
  ctx.lineWidth = 3;
  bctx.strokeStyle = '#252525';
  bctx.lineWidth = 4;
  for (let y = 24; y < size; y += 28) {
    [ctx, bctx].forEach((g) => {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
    });
  }

  const map = new THREE.CanvasTexture(c);
  const bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, bumpMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  });
  const res = { map, bumpMap };
  cache.set('leather', res);
  return res;
}

export function getTitaniumHeatTexture() {
  if (cache.has('titanium')) return cache.get('titanium');
  const w = 512;
  const h = 64;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, '#c29954');
  g.addColorStop(0.18, '#b57b5c');
  g.addColorStop(0.32, '#5c6cb5');
  g.addColorStop(0.45, '#9d8a78');
  g.addColorStop(0.70, '#c8b496');
  g.addColorStop(0.88, '#9aa2ad');
  g.addColorStop(1.0, '#5a638f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle weld bands
  ctx.fillStyle = 'rgba(40,42,56,0.35)';
  [0.14, 0.30, 0.52, 0.74, 0.90].forEach((p) => {
    ctx.fillRect(p * w, 0, 4, h);
  });

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  cache.set('titanium', map);
  return map;
}

export function getShowroomFloorTextures() {
  if (cache.has('floor')) return cache.get('floor');
  const size = 1024;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const r = makeCanvas(size, size);
  const rctx = r.getContext('2d');

  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#484848'; // sleek semi-gloss epoxy concrete
  rctx.fillRect(0, 0, size, size);

  // Subtle mineral speckles
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 16 + Math.floor(Math.random() * 14);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);

    const rv = 55 + Math.floor(Math.random() * 45);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 3, 3);
  }

  // Architectural large concrete tile grid seams
  ctx.strokeStyle = '#0c0e11';
  ctx.lineWidth = 4;
  rctx.strokeStyle = '#d0d0d0';
  rctx.lineWidth = 5;
  const grid = 256;
  for (let p = 0; p <= size; p += grid) {
    [ctx, rctx].forEach((g) => {
      g.beginPath();
      g.moveTo(p, 0);
      g.lineTo(p, size);
      g.stroke();

      g.beginPath();
      g.moveTo(0, p);
      g.lineTo(size, p);
      g.stroke();
    });
  }

  const map = new THREE.CanvasTexture(c);
  const roughnessMap = new THREE.CanvasTexture(r);
  map.colorSpace = THREE.SRGBColorSpace;
  [map, roughnessMap].forEach((t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(10, 10);
    t.anisotropy = 8;
  });
  const res = { map, roughnessMap };
  cache.set('floor', res);
  return res;
}

export function createTFTDashboard(bike) {
  const w = 512;
  const h = 220;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;

  const isEV = bike.geo.engineType === 'electric';
  const maxRpm = bike.geo.maxRpm || 12000;

  function update(rpm, speed, gear, lightsOn) {
    ctx.fillStyle = lightsOn ? '#080b10' : '#030406';
    ctx.fillRect(0, 0, w, h);

    if (!lightsOn) {
      texture.needsUpdate = true;
      return;
    }

    // Subtle header line
    ctx.fillStyle = bike.accent;
    ctx.fillRect(0, 0, w, 4);

    // RPM Bar
    const frac = Math.min(1, Math.max(0, rpm / maxRpm));
    const bars = 28;
    const barW = 14;
    const gap = 3;
    const startX = 18;
    for (let i = 0; i < bars; i++) {
      const bf = i / bars;
      const active = bf <= frac;
      const bh = 18 + bf * 34;
      const bx = startX + i * (barW + gap);
      const by = 68 - bh;
      if (active) {
        if (bf > 0.85) ctx.fillStyle = '#ff2a2a';
        else if (bf > 0.68) ctx.fillStyle = '#ffb700';
        else ctx.fillStyle = isEV ? '#00f5b8' : bike.accent;
      } else {
        ctx.fillStyle = '#1b2029';
      }
      ctx.fillRect(bx, by, barW, bh);
    }

    // Speed
    ctx.fillStyle = '#f2f5f9';
    ctx.font = 'bold 92px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(Math.round(speed)).padStart(3, ' '), 20, 174);

    ctx.fillStyle = '#8b95a5';
    ctx.font = 'bold 18px Inter, Arial, sans-serif';
    ctx.fillText('KM/H', 24, 200);

    // Gear box
    ctx.fillStyle = '#141923';
    ctx.fillRect(255, 96, 86, 98);
    ctx.strokeStyle = bike.accent;
    ctx.lineWidth = 3;
    ctx.strokeRect(255, 96, 86, 98);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isEV ? 'D' : (gear === 0 ? 'N' : String(gear)), 298, 166);

    // Telemetry right side
    ctx.textAlign = 'right';
    ctx.fillStyle = bike.accent;
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.fillText(isEV ? 'SPORT EV' : 'RACE MODE', 494, 118);

    ctx.fillStyle = '#b9c2cf';
    ctx.font = 'bold 18px Inter, Arial, sans-serif';
    if (isEV) {
      ctx.fillText('BAT: 96%', 494, 148);
      ctx.fillText(`${Math.round(frac * 126)} kW`, 494, 176);
      ctx.fillText('TEMP: 38°C', 494, 202);
    } else {
      ctx.fillText(`${Math.round(rpm)} RPM`, 494, 148);
      ctx.fillText('DTC: 2  ABS: 1', 494, 176);
      ctx.fillText('TEMP: 84°C', 494, 202);
    }

    texture.needsUpdate = true;
  }

  update(1100, 0, 0, true);
  return { texture, update };
}

