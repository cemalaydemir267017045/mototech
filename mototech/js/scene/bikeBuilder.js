import * as THREE from 'three';
import { parseTireSize } from '../data/bikes.js';
import {
  getCarbonTexture,
  getTireTexture,
  getBrakeDiscTexture,
  getRadiatorTexture,
  getSeatLeatherTexture,
  getTitaniumHeatTexture,
  createTFTDashboard,
} from './textures.js';

function createExtrudedShape(points, depth, bevel = 0.015, bevelSeg = 4) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.length === 4) shape.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else if (p.length === 6) shape.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
    else shape.lineTo(p[0], p[1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevelSeg,
    curveSegments: 20,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function createTube(pts, radius, tubularSeg = 28, radialSeg = 12, closed = false) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed);
  return new THREE.TubeGeometry(curve, tubularSeg, radius, radialSeg, closed);
}

function buildTireMesh(tireSpec, treadType, mats) {
  const group = new THREE.Group();
  const { widthM, rimR, outerR } = tireSpec;
  const halfW = widthM / 2;
  const sideH = outerR - rimR;

  // Accurate rounded motorcycle tire profile via LatheGeometry (axis Y -> rotated to Z)
  const profile = [];
  const segs = 26;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0..1 across width
    const a = (t - 0.5) * Math.PI; // -pi/2 .. +pi/2
    const x = Math.sin(a) * halfW;
    // Sport tires are sharper crowned; cruisers slightly flatter
    const crownExp = treadType === 'cruiser' ? 0.58 : treadType === 'adventure' ? 0.72 : 0.88;
    const crown = Math.pow(Math.max(0, Math.cos(a)), crownExp);
    const r = rimR + 0.008 + crown * sideH;
    profile.push(new THREE.Vector2(r, x));
  }
  // Close inner bead lip
  profile.push(new THREE.Vector2(rimR - 0.006, halfW * 0.84));
  profile.push(new THREE.Vector2(rimR - 0.006, -halfW * 0.84));
  profile.push(profile[0].clone());

  const tireGeo = new THREE.LatheGeometry(profile, 64);
  tireGeo.rotateX(Math.PI / 2);

  const treadTex = getTireTexture(treadType);
  const tireMat = new THREE.MeshStandardMaterial({
    map: treadTex.map,
    bumpMap: treadTex.bumpMap,
    bumpScale: treadType === 'adventure' ? 0.009 : 0.0045,
    roughness: 0.76,
    metalness: 0.06,
  });

  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  group.add(tireMesh);

  // Outer rim barrel
  const rimBarrelGeo = new THREE.CylinderGeometry(rimR + 0.002, rimR + 0.002, widthM * 0.82, 48, 1, true);
  rimBarrelGeo.rotateX(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(rimBarrelGeo, mats.rim);
  rimBarrel.material.side = THREE.DoubleSide;
  group.add(rimBarrel);

  // Rim lip bevel rings (both sides)
  [-1, 1].forEach((s) => {
    const lip = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.009, 10, 48), mats.rim);
    lip.position.z = s * widthM * 0.40;
    group.add(lip);

    // Subtle accent rim pinstripe
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(rimR + 0.004, 0.0028, 8, 56), mats.rimAccent);
    stripe.position.z = s * widthM * 0.42;
    group.add(stripe);
  });

  // Valve stem
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.022, 8), mats.chrome);
  valve.position.set(0, rimR - 0.012, widthM * 0.16);
  group.add(valve);

  return group;
}

function buildRimSpokes(rimStyle, rimR, hubW, mats) {
  const g = new THREE.Group();
  // Center hub
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, hubW, 24), mats.rim);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);

  const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, hubW + 0.016, 16), mats.darkMetal);
  hubCap.rotation.x = Math.PI / 2;
  g.add(hubCap);

  if (rimStyle === 'solid-disc') {
    // Harley-Davidson Lakester solid machined aluminum disc wheel
    const discGeo = new THREE.CylinderGeometry(rimR - 0.008, rimR - 0.008, 0.055, 48);
    discGeo.rotateX(Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, mats.chrome);
    g.add(disc);
    // Machined oval recesses around perimeter
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const groove = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.045, 0.068), mats.darkMetal);
      groove.position.set(Math.cos(a) * (rimR - 0.046), Math.sin(a) * (rimR - 0.046), 0);
      groove.rotation.z = a;
      g.add(groove);
    }
  } else if (rimStyle === 'spoke') {
    // Cross-laced stainless steel wire spokes (BMW GS & Triumph Thruxton)
    const count = 36;
    for (let i = 0; i < count; i++) {
      const a1 = (i / count) * Math.PI * 2;
      const side = i % 2 === 0 ? 1 : -1;
      const cross = (i % 4 < 2 ? 1 : -1) * 0.42;
      const a2 = a1 + cross;
      const p1 = [Math.cos(a1) * 0.048, Math.sin(a1) * 0.048, side * hubW * 0.42];
      const p2 = [Math.cos(a2) * (rimR - 0.005), Math.sin(a2) * (rimR - 0.005), side * 0.028];
      const geo = createTube([p1, p2], 0.0022, 4, 6);
      g.add(new THREE.Mesh(geo, mats.chrome));
    }
  } else if (rimStyle === 'yspoke' || rimStyle === '5split') {
    const arms = 5;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const splitAngle = rimStyle === 'yspoke' ? 0.24 : 0.14;
      const rMid = rimR * 0.36;
      // Stem
      const stem = new THREE.Mesh(new THREE.BoxGeometry(rMid, 0.022, 0.032), mats.rim);
      stem.position.set(Math.cos(a) * (rMid * 0.55), Math.sin(a) * (rMid * 0.55), 0);
      stem.rotation.z = a;
      g.add(stem);
      // Two Y-branches
      [-1, 1].forEach((s) => {
        const x1 = Math.cos(a) * rMid;
        const y1 = Math.sin(a) * rMid;
        const x2 = Math.cos(a + s * splitAngle) * (rimR - 0.008);
        const y2 = Math.sin(a + s * splitAngle) * (rimR - 0.008);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const branch = new THREE.Mesh(new THREE.BoxGeometry(len, 0.015, 0.024), mats.rim);
        branch.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0);
        branch.rotation.z = Math.atan2(y2 - y1, x2 - x1);
        g.add(branch);
      });
    }
  } else if (rimStyle === '7spoke' || rimStyle === '5spoke-kawi') {
    const arms = rimStyle === '7spoke' ? 7 : 5;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const len = rimR - 0.03;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(len, rimStyle === '7spoke' ? 0.02 : 0.026, 0.034), mats.rim);
      sp.position.set(Math.cos(a) * (len / 2 + 0.02), Math.sin(a) * (len / 2 + 0.02), 0);
      sp.rotation.z = a;
      g.add(sp);
    }
  } else if (rimStyle === 'turbine') {
    const arms = 8;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2;
      const p1 = [Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0];
      const p2 = [Math.cos(a + 0.25) * (rimR * 0.56), Math.sin(a + 0.25) * (rimR * 0.56), 0];
      const p3 = [Math.cos(a + 0.1) * (rimR - 0.01), Math.sin(a + 0.1) * (rimR - 0.01), 0];
      const blade = new THREE.Mesh(createTube([p1, p2, p3], 0.012, 10, 6), mats.rim);
      blade.scale.set(1, 1, 1.5);
      g.add(blade);
    }
  }

  return g;
}

function buildBrakeDisc(diamM, zOffset, mats) {
  const g = new THREE.Group();
  const discR = diamM / 2;
  const discTex = getBrakeDiscTexture();

  // Outer perforated floating steel rotor
  const discMat = new THREE.MeshStandardMaterial({
    map: discTex.map,
    alphaMap: discTex.alphaMap,
    transparent: true,
    alphaTest: 0.4,
    metalness: 0.92,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });
  const rotor = new THREE.Mesh(new THREE.PlaneGeometry(diamM, diamM), discMat);
  rotor.position.z = zOffset;
  g.add(rotor);

  // Subtle thickness twin plane
  const rotor2 = rotor.clone();
  rotor2.position.z = zOffset + 0.005 * Math.sign(zOffset || 1);
  g.add(rotor2);

  // Inner anodized carrier spider
  const carrierR = discR * 0.68;
  const carrier = new THREE.Mesh(new THREE.RingGeometry(carrierR * 0.52, carrierR, 24), mats.darkMetal);
  carrier.position.z = zOffset + 0.0025 * Math.sign(zOffset || 1);
  carrier.material.side = THREE.DoubleSide;
  g.add(carrier);

  // Floating bobbins (gold/titanium buttons)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const bobbin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 10), mats.gold);
    bobbin.rotation.x = Math.PI / 2;
    bobbin.position.set(Math.cos(a) * carrierR, Math.sin(a) * carrierR, zOffset + 0.002 * Math.sign(zOffset || 1));
    g.add(bobbin);
  }
  return g;
}

function buildCaliper(discR, angle, zOffset, mats) {
  const g = new THREE.Group();
  const r = discR * 0.88;
  g.position.set(Math.cos(angle) * r, Math.sin(angle) * r, zOffset);
  g.rotation.z = angle + Math.PI / 2;

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.048, 0.042), mats.caliper);
  body.castShadow = true;
  g.add(body);

  // Dual piston bosses
  [-0.022, 0.022].forEach((x) => {
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.048, 12), mats.chrome);
    boss.rotation.x = Math.PI / 2;
    boss.position.set(x, 0, 0);
    g.add(boss);
  });
  return g;
}

function buildEngine(bike, mats) {
  const g = new THREE.Group();
  const type = bike.geo.engineType;
  const radTex = getRadiatorTexture();
  const radMat = new THREE.MeshStandardMaterial({
    map: radTex.map,
    bumpMap: radTex.bumpMap,
    bumpScale: 0.006,
    metalness: 0.72,
    roughness: 0.45,
  });

  if (type === 'boxer') {
    // BMW R 1300 GS horizontal opposing twin cylinders sticking prominently left & right
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.28), mats.engineDark);
    core.position.set(0.02, 0.44, 0);
    g.add(core);

    [-1, 1].forEach((side) => {
      // Cylinder barrel with cooling fins
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.22, 20), mats.alloy);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0.08, 0.44, side * 0.24);
      g.add(barrel);

      // Sculpted valve cover
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.075), mats.darkMetal);
      cover.position.set(0.08, 0.44, side * 0.37);
      g.add(cover);

      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.014), mats.chrome);
      badge.position.set(0.08, 0.44, side * 0.41);
      g.add(badge);

      // Stainless crash guard bars around boxer heads
      const barGeo = createTube([
        [0.24, 0.56, side * 0.16],
        [0.28, 0.52, side * 0.46],
        [0.08, 0.33, side * 0.47],
        [-0.10, 0.36, side * 0.42],
        [-0.12, 0.52, side * 0.20],
      ], 0.013, 24, 10);
      g.add(new THREE.Mesh(barGeo, mats.chrome));
    });

    // Twin front oil/coolant radiators
    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.36), radMat);
    rad.position.set(0.32, 0.52, 0);
    rad.rotation.z = -0.25;
    g.add(rad);
  } else if (type === 'vtwin-45') {
    // Harley-Davidson Milwaukee-Eight 117 45° V-Twin (rounded sculpted billet crankcase)
    const crankcaseShape = createExtrudedShape([
      [-0.22, 0.24],
      [-0.14, 0.21, 0.14, 0.21],
      [0.24, 0.26, 0.22, 0.36],
      [0.14, 0.42, -0.10, 0.42],
      [-0.24, 0.38, -0.22, 0.28],
    ], 0.23, 0.025, 4);
    const crankcase = new THREE.Mesh(crankcaseShape, mats.engineDark);
    g.add(crankcase);

    // Sculpted chrome cam cover (right side)
    const camChest = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.055, 24), mats.chrome);
    camChest.rotation.x = Math.PI / 2;
    camChest.position.set(0.11, 0.33, 0.13);
    g.add(camChest);

    // Primary belt housing (left side)
    const primary = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.28, 8, 16), mats.chrome);
    primary.rotation.z = Math.PI / 2;
    primary.scale.set(1, 0.9, 0.45);
    primary.position.set(-0.08, 0.31, -0.155);
    g.add(primary);

    // Two 45° angled finned cylinders
    [-0.39, 0.39].forEach((tilt) => {
      const cyl = new THREE.Group();
      cyl.position.set(0.02 + Math.sin(tilt) * 0.06, 0.38, 0);
      cyl.rotation.z = tilt;

      for (let f = 0; f < 9; f++) {
        const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.012, 20), mats.engineDark);
        fin.position.y = f * 0.022;
        cyl.add(fin);
      }
      // Polished chrome rocker box (rounded)
      const rocker = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.075, 8, 16), mats.chrome);
      rocker.rotation.z = Math.PI / 2;
      rocker.scale.set(1, 0.72, 1.18);
      rocker.position.y = 0.225;
      cyl.add(rocker);

      // Twin chrome pushrod tubes
      [-0.032, 0.032].forEach((ox) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.22, 10), mats.chrome);
        rod.position.set(ox, 0.10, 0.096);
        cyl.add(rod);
      });
      g.add(cyl);
    });

    // Iconic right-side round ventilator air cleaner
    const airCleaner = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.065, 28), mats.chrome);
    airCleaner.rotation.x = Math.PI / 2;
    airCleaner.position.set(0.02, 0.49, 0.185);
    g.add(airCleaner);

    const airCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.072, 20), mats.darkMetal);
    airCap.rotation.x = Math.PI / 2;
    airCap.position.set(0.02, 0.49, 0.185);
    g.add(airCap);
  } else if (type === 'electric') {
    // Energica Ego+ RS finned battery pack + liquid-cooled EMCE permanent magnet motor
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.28), mats.darkMetal);
    pack.position.set(0.08, 0.52, 0);
    g.add(pack);

    // Side cooling fins on battery casing
    for (let i = 0; i < 8; i++) {
      [-1, 1].forEach((side) => {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.012, 0.025), mats.alloy);
        fin.position.set(0.08, 0.39 + i * 0.036, side * 0.145);
        g.add(fin);
      });
    }

    // Glowing cyan EV power core accents
    [-1, 1].forEach((side) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.016, 0.012), mats.evGlow);
      strip.position.set(0.08, 0.58, side * 0.155);
      g.add(strip);
    });

    // Cylindrical liquid-cooled EMCE electric motor lower rear
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.32, 28), mats.alloy);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(-0.08, 0.33, 0);
    g.add(motor);

    const motorRing = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.008, 10, 28), mats.evGlow);
    motorRing.position.set(-0.08, 0.33, 0.16);
    g.add(motorRing);

    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.28), radMat);
    rad.position.set(0.38, 0.44, 0);
    rad.rotation.z = -0.3;
    g.add(rad);
  } else if (type === 'ptwin') {
    // Triumph Thruxton RS finned vertical parallel twin
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.24), mats.engineDark);
    block.position.set(0.0, 0.39, 0);
    g.add(block);

    for (let f = 0; f < 9; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.012, 0.27), mats.alloy);
      fin.position.set(0.06, 0.46 + f * 0.022, 0);
      fin.rotation.z = -0.1;
      g.add(fin);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.28), mats.chrome);
    head.position.set(0.08, 0.67, 0);
    head.rotation.z = -0.1;
    g.add(head);

    // Classic brushed round side engine covers
    [-1, 1].forEach((side) => {
      const cov = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.04, 24), mats.chrome);
      cov.rotation.x = Math.PI / 2;
      cov.position.set(-0.06, 0.38, side * 0.13);
      g.add(cov);
    });

    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.24), radMat);
    rad.position.set(0.30, 0.47, 0);
    rad.rotation.z = -0.18;
    g.add(rad);
  } else {
    // V4 / I4 / CP4 / Supercharged I4 sport & naked blocks
    const isV4 = type === 'v4';
    const isSC = type === 'i4-sc';
    const width = isV4 ? 0.28 : 0.38;

    const crankcase = new THREE.Mesh(
      createExtrudedShape([
        [-0.20, 0.27],
        [0.18, 0.27],
        [0.24, 0.36, 0.22, 0.49],
        [0.12, 0.54, -0.14, 0.52],
        [-0.24, 0.46, -0.22, 0.31],
      ], width * 0.90, 0.022, 3),
      mats.engineDark
    );
    g.add(crankcase);

    // Tilted cylinder bank
    const bank = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, width * 0.96), mats.alloy);
    bank.position.set(0.14, 0.56, 0);
    bank.rotation.z = isV4 ? -0.42 : -0.35;
    g.add(bank);

    const camCover = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.065, width * 0.98), mats.darkMetal);
    camCover.position.set(0.19, 0.68, 0);
    camCover.rotation.z = isV4 ? -0.42 : -0.35;
    g.add(camCover);

    if (isV4) {
      // Rear V4 bank
      const rearBank = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.26), mats.alloy);
      rearBank.position.set(-0.08, 0.57, 0);
      rearBank.rotation.z = 0.52;
      g.add(rearBank);
    }

    // Exposed clutch cover (right) & stator cover (left)
    const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.055, 24), isV4 ? mats.gold : mats.darkMetal);
    clutch.rotation.x = Math.PI / 2;
    clutch.position.set(-0.04, 0.39, width * 0.5 + 0.015);
    g.add(clutch);

    const stator = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 24), mats.darkMetal);
    stator.rotation.x = Math.PI / 2;
    stator.position.set(0.06, 0.39, -(width * 0.5 + 0.012));
    g.add(stator);

    // Kawasaki Z H2 centrifugal supercharger turbine housing
    if (isSC) {
      const scHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.14, 24), mats.chrome);
      scHousing.rotation.x = Math.PI / 2;
      scHousing.position.set(0.04, 0.60, -0.20);
      g.add(scHousing);
      const scRing = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.008, 8, 24), mats.accent);
      scRing.position.set(0.04, 0.60, -0.27);
      g.add(scRing);
      const plenum = new THREE.Mesh(createTube([
        [0.08, 0.62, -0.22],
        [0.32, 0.72, -0.20],
        [0.52, 0.80, -0.17],
      ], 0.042, 16, 12), mats.carbon);
      g.add(plenum);
    }

    // Large curved radiator
    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.33, 0.34), radMat);
    rad.position.set(0.36, 0.44, 0);
    rad.rotation.z = -0.34;
    g.add(rad);
  }

  return g;
}

function buildExhaust(bike, mats) {
  const g = new THREE.Group();
  const style = bike.geo.exhaustStyle;
  if (style === 'none-ev') return g;

  const tiMat = new THREE.MeshStandardMaterial({
    map: getTitaniumHeatTexture(),
    metalness: 0.92,
    roughness: 0.24,
  });

  if (style === 'underbelly-twin') {
    // Ducati Panigale V4 S underbelly titanium headers + twin exit tips
    [-0.08, 0.08].forEach((z) => {
      g.add(new THREE.Mesh(createTube([
        [0.24, 0.46, z],
        [0.30, 0.28, z * 1.1],
        [0.14, 0.19, z * 0.9],
        [-0.22, 0.20, z * 0.9],
      ], 0.022, 24, 12), tiMat));
    });
    const bellyCan = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.24), mats.darkMetal);
    bellyCan.position.set(-0.08, 0.20, 0);
    g.add(bellyCan);
    [-0.085, 0.085].forEach((z) => {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.14, 18), tiMat);
      tip.rotation.z = Math.PI / 2 - 0.12;
      tip.position.set(-0.30, 0.22, z);
      g.add(tip);
    });
  } else if (style === 'twin-cannon') {
    // Iconic Suzuki Hayabusa dual massive symmetrical swept chrome/titanium cannons
    [-1, 1].forEach((side) => {
      g.add(new THREE.Mesh(createTube([
        [0.28, 0.45, side * 0.12],
        [0.32, 0.24, side * 0.14],
        [-0.12, 0.20, side * 0.18],
        [-0.36, 0.24, side * 0.23],
      ], 0.024, 24, 12), tiMat));

      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.56, 18), mats.chrome);
      can.rotation.z = Math.PI / 2 + 0.20;
      can.scale.set(1, 1, 0.85);
      can.position.set(-0.62, 0.34, side * 0.24);
      g.add(can);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.06, 18), mats.darkMetal);
      cap.rotation.z = Math.PI / 2 + 0.20;
      cap.position.set(-0.90, 0.40, side * 0.24);
      g.add(cap);
    });
  } else if (style === 'cruiser-twin-chrome') {
    // Harley-Davidson staggered twin chrome shotgun pipes
    [[0.20, 0.38, -0.58, 0.23], [-0.08, 0.34, -0.78, 0.32]].forEach(([sx, sy, ex, ey]) => {
      g.add(new THREE.Mesh(createTube([
        [sx, sy, 0.14],
        [sx + 0.04, sy - 0.12, 0.24],
        [sx - 0.15, ey, 0.25],
        [ex, ey, 0.25],
      ], 0.032, 24, 16), mats.chrome));

      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.05, 16), mats.darkMetal);
      tip.rotation.z = Math.PI / 2;
      tip.position.set(ex - 0.015, ey, 0.25);
      g.add(tip);
    });
  } else if (style === 'megaphone-twin') {
    // Triumph Thruxton RS twin brushed upswept megaphones
    [-1, 1].forEach((side) => {
      g.add(new THREE.Mesh(createTube([
        [0.18, 0.56, side * 0.09],
        [0.32, 0.36, side * 0.14],
        [0.14, 0.22, side * 0.18],
        [-0.36, 0.22, side * 0.20],
      ], 0.022, 24, 12), mats.chrome));

      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.024, 0.54, 20), mats.chrome);
      cone.rotation.z = Math.PI / 2 + 0.22;
      cone.position.set(-0.62, 0.32, side * 0.21);
      g.add(cone);
    });
  } else if (style === 'high-adventure') {
    // BMW R 1300 GS upswept titanium adventure muffler
    [-1, 1].forEach((side) => {
      g.add(new THREE.Mesh(createTube([
        [0.14, 0.34, side * 0.26],
        [0.18, 0.23, side * 0.22],
        [-0.22, 0.24, side * 0.14],
      ], 0.023, 18, 12), tiMat));
    });
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.48, 18), tiMat);
    can.rotation.z = Math.PI / 2 + 0.34;
    can.position.set(-0.56, 0.50, 0.24);
    g.add(can);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.06, 18), mats.carbon);
    cap.rotation.z = Math.PI / 2 + 0.34;
    cap.position.set(-0.79, 0.58, 0.24);
    g.add(cap);
  } else {
    // Short angular titanium side muffler (MT-10 SP / Kawasaki Z H2)
    const isLarge = style === 'large-side';
    [-0.12, -0.04, 0.04, 0.12].forEach((z) => {
      g.add(new THREE.Mesh(createTube([
        [0.24, 0.44, z],
        [0.30, 0.26, z],
        [0.08, 0.20, z * 0.6],
        [-0.20, 0.21, 0.16],
      ], 0.019, 18, 10), tiMat));
    });

    const len = isLarge ? 0.50 : 0.34;
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(isLarge ? 0.058 : 0.048, isLarge ? 0.044 : 0.04, len, 18),
      isLarge ? mats.chrome : tiMat
    );
    can.rotation.z = Math.PI / 2 + (isLarge ? 0.34 : 0.28);
    can.position.set(isLarge ? -0.46 : -0.34, isLarge ? 0.34 : 0.27, 0.23);
    g.add(can);

    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, isLarge ? 0.058 : 0.048, 0.055, 18), mats.carbon);
    endCap.rotation.z = Math.PI / 2 + (isLarge ? 0.34 : 0.28);
    endCap.position.set(isLarge ? -0.69 : -0.49, isLarge ? 0.42 : 0.32, 0.23);
    g.add(endCap);
  }

  return g;
}

function buildFrame(bike, frontX, rearX, headPos, swingPivot, mats) {
  const g = new THREE.Group();
  const fs = bike.geo.frameStyle;

  if (fs === 'trellis') {
    // Iconic steel tube trellis lattice (Kawasaki Z H2 bright green, Energica Ego+ RS)
    [-1, 1].forEach((side) => {
      const z1 = side * 0.11;
      const z2 = side * 0.16;
      const pts = [
        [headPos[0], headPos[1], z1],
        [headPos[0] - 0.18, headPos[1] - 0.16, z2],
        [swingPivot[0] + 0.08, swingPivot[1] + 0.24, z2],
        [swingPivot[0], swingPivot[1], z1],
      ];
      g.add(new THREE.Mesh(createTube(pts, 0.017, 16, 10), mats.frame));
      // Lower diagonal truss
      g.add(new THREE.Mesh(createTube([
        [headPos[0] - 0.04, headPos[1] - 0.14, z1],
        [swingPivot[0] + 0.18, swingPivot[1] + 0.10, z2],
        [swingPivot[0], swingPivot[1], z1],
      ], 0.015, 12, 8), mats.frame));
      // Cross braces
      g.add(new THREE.Mesh(createTube([
        [headPos[0] - 0.14, headPos[1] - 0.12, z2],
        [swingPivot[0] + 0.18, swingPivot[1] + 0.10, z2],
      ], 0.011, 6, 8), mats.frame));
      // Subframe rails
      g.add(new THREE.Mesh(createTube([
        [swingPivot[0] + 0.02, swingPivot[1] + 0.24, z1],
        [rearX + 0.06, bike.geo.seatHeight + 0.02, z1 * 0.72],
      ], 0.014, 10, 8), mats.darkMetal));
    });
  } else if (fs === 'cruiser' || fs === 'classic-cradle') {
    [-1, 1].forEach((side) => {
      const z = side * 0.13;
      g.add(new THREE.Mesh(createTube([
        [headPos[0], headPos[1], side * 0.06],
        [headPos[0] - 0.06, 0.30, z],
        [swingPivot[0], 0.28, z],
        [swingPivot[0] - 0.05, swingPivot[1] + 0.18, z * 0.9],
      ], 0.018, 16, 10), mats.frame));
      g.add(new THREE.Mesh(createTube([
        [headPos[0], headPos[1], side * 0.05],
        [0.02, bike.geo.seatHeight - 0.04, side * 0.08],
        [rearX + 0.10, bike.geo.seatHeight - 0.08, side * 0.10],
      ], 0.020, 14, 10), mats.frame));
    });
  } else {
    // Sculpted aluminum Twin-Spar / Deltabox / Front Frame
    [-1, 1].forEach((side) => {
      const z = side * 0.15;
      const beamShape = createExtrudedShape([
        [swingPivot[0] - 0.02, swingPivot[1] - 0.05],
        [swingPivot[0] + 0.08, swingPivot[1] + 0.26],
        [headPos[0] - 0.06, headPos[1] + 0.04],
        [headPos[0] + 0.02, headPos[1] - 0.07],
        [swingPivot[0] + 0.12, swingPivot[1] + 0.08],
        [swingPivot[0] + 0.06, swingPivot[1] - 0.06],
      ], 0.036, 0.008, 2);
      const beam = new THREE.Mesh(beamShape, mats.frame);
      beam.position.z = z;
      g.add(beam);

      // Subframe
      g.add(new THREE.Mesh(createTube([
        [swingPivot[0] + 0.05, swingPivot[1] + 0.22, side * 0.12],
        [rearX + 0.04, bike.geo.seatHeight + 0.04, side * 0.085],
      ], 0.016, 10, 8), mats.darkMetal));
    });
  }

  // Steering head tube
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.19, 18), mats.darkMetal);
  head.position.set(headPos[0], headPos[1], 0);
  head.rotation.z = -(bike.geo.rakeDeg * Math.PI) / 180;
  g.add(head);

  return g;
}

function buildHeadlight(style, pos, mats) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);

  if (style === 'x-matrix') {
    // BMW R 1300 GS iconic X-shaped Matrix LED DRL!
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.17, 0.22), mats.darkMetal);
    g.add(housing);
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.16, 0.018), mats.drlGlow);
    bar1.position.set(0.052, 0, 0);
    bar1.rotation.x = Math.PI / 4;
    g.add(bar1);
    const bar2 = bar1.clone();
    bar2.rotation.x = -Math.PI / 4;
    g.add(bar2);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 16), mats.headlightGlow);
    core.position.set(0.048, 0, 0);
    g.add(core);
  } else if (style === 'classic-round' || style === 'nacelle-round') {
    const isNacelle = style === 'nacelle-round';
    const r = isNacelle ? 0.11 : 0.098;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.78, isNacelle ? 0.18 : 0.12, 28), isNacelle ? mats.chrome : mats.darkMetal);
    shell.rotation.z = Math.PI / 2;
    g.add(shell);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 12, 32), mats.chrome);
    bezel.rotation.y = Math.PI / 2;
    bezel.position.x = isNacelle ? 0.088 : 0.06;
    g.add(bezel);
    const drl = new THREE.Mesh(new THREE.TorusGeometry(r - 0.018, 0.006, 8, 32), mats.drlGlow);
    drl.rotation.y = Math.PI / 2;
    drl.position.x = isNacelle ? 0.092 : 0.064;
    g.add(drl);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r - 0.015, 28), mats.headlightGlow);
    lens.rotation.y = Math.PI / 2;
    lens.position.x = isNacelle ? 0.090 : 0.062;
    g.add(lens);
  } else if (style === 'twin-eyes-mt') {
    // Yamaha MT-10 SP aggressive twin eyes + center mono projector
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.25), mats.darkMetal);
    g.add(mask);
    [-1, 1].forEach((side) => {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.095), mats.drlGlow);
      brow.position.set(0.072, 0.052, side * 0.068);
      brow.rotation.x = side * 0.25;
      g.add(brow);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 16), mats.headlightGlow);
      eye.position.set(0.068, -0.012, side * 0.055);
      g.add(eye);
    });
  } else if (style === 'ev-blade') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.26), mats.darkMetal);
    g.add(body);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.26), mats.evGlow);
    blade.position.set(0.072, 0.02, 0);
    g.add(blade);
    [-0.075, 0.075].forEach((z) => {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.07), mats.headlightGlow);
      lens.position.set(0.07, -0.018, z);
      g.add(lens);
    });
  } else {
    // Twin slit sport / Hayabusa / Sugomi
    [-1, 1].forEach((side) => {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.095), mats.drlGlow);
      slit.position.set(0.04, 0.01, side * 0.082);
      slit.rotation.x = side * -0.22;
      slit.rotation.y = side * -0.32;
      g.add(slit);

      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.036, 0.06), mats.headlightGlow);
      beam.position.set(0.03, -0.02, side * 0.072);
      beam.rotation.y = side * -0.28;
      g.add(beam);
    });
  }

  return g;
}

export function buildMotorcycle(bike, paintIndex = 0) {
  const root = new THREE.Group();
  const bodyParts = []; // fadeable in X-Ray mode
  const explodeItems = []; // { obj, basePos, offset }

  const paint = bike.paints[paintIndex] || bike.paints[0];
  const carbonTex = getCarbonTexture();
  const leatherTex = getSeatLeatherTexture();

  const fTireSpec = parseTireSize(bike.geo.frontTire);
  const rTireSpec = parseTireSize(bike.geo.rearTire);

  const wb = bike.geo.wheelbase;
  const frontX = wb / 2;
  const rearX = -wb / 2;
  const frontY = fTireSpec.outerR;
  const rearY = rTireSpec.outerR;
  const seatY = bike.geo.seatHeight;
  const isCruiser = bike.geo.style === 'cruiser';
  const isAdv = bike.geo.style === 'adventure';
  const isCafe = bike.geo.style === 'caferacer';
  const isSport = bike.geo.style === 'supersport' || bike.geo.style === 'hypersport' || bike.geo.style === 'electric';

  // Materials
  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paint.primary,
      metalness: paint.metalness,
      roughness: paint.roughness,
      clearcoat: paint.clearcoat,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.55,
    }),
    paintSecondary: new THREE.MeshPhysicalMaterial({
      color: paint.secondary,
      metalness: 0.52,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: paint.accent || bike.accent,
      metalness: 0.65,
      roughness: 0.25,
    }),
    frame: new THREE.MeshStandardMaterial({
      color: paint.frame,
      metalness: 0.72,
      roughness: 0.28,
    }),
    rim: new THREE.MeshStandardMaterial({
      color: paint.rim,
      metalness: 0.78,
      roughness: 0.24,
    }),
    rimAccent: new THREE.MeshBasicMaterial({ color: paint.accent || bike.accent }),
    caliper: new THREE.MeshStandardMaterial({
      color: paint.caliper,
      metalness: 0.82,
      roughness: 0.22,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: '#1f2228',
      metalness: 0.72,
      roughness: 0.36,
    }),
    engineDark: new THREE.MeshStandardMaterial({
      color: '#23262c',
      metalness: 0.68,
      roughness: 0.44,
    }),
    alloy: new THREE.MeshStandardMaterial({
      color: '#8f96a0',
      metalness: 0.86,
      roughness: 0.30,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: '#e5e8ed',
      metalness: 0.98,
      roughness: 0.08,
      envMapIntensity: 1.8,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: bike.geo.forkColor || '#d8a93e',
      metalness: 0.92,
      roughness: 0.16,
    }),
    carbon: new THREE.MeshStandardMaterial({
      map: carbonTex.map,
      bumpMap: carbonTex.bumpMap,
      bumpScale: 0.004,
      metalness: 0.42,
      roughness: 0.28,
    }),
    seat: new THREE.MeshStandardMaterial({
      map: leatherTex.map,
      bumpMap: leatherTex.bumpMap,
      bumpScale: 0.005,
      color: isCafe ? '#3c2618' : '#1b1c20',
      roughness: 0.82,
      metalness: 0.04,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#1d2733',
      transparent: true,
      opacity: 0.44,
      metalness: 0.1,
      roughness: 0.06,
      transmission: 0.5,
      clearcoat: 1.0,
    }),
    drlGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.55, 2.8) }),
    headlightGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.5) }),
    tailGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.08, 0.08) }),
    blinkerGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.14, 0.02) }),
    evGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.0, 2.4, 1.8) }),
  };

  function registerBody(mesh) {
    bodyParts.push(mesh);
    return mesh;
  }

  function registerExplode(obj, offset) {
    explodeItems.push({ obj, basePos: obj.position.clone(), offset: new THREE.Vector3(...offset) });
    return obj;
  }

  // Chassis root (moves slightly for suspension test & engine vibration!)
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const headPos = [frontX - Math.sin((bike.geo.rakeDeg * Math.PI) / 180) * 0.62, isCruiser ? 0.80 : isAdv ? 1.04 : 0.88, 0];
  const swingPivot = [rearX + 0.50, isCruiser ? 0.30 : 0.38, 0];

  // === FRONT & REAR WHEELS ===
  const frontWheelGroup = new THREE.Group();
  frontWheelGroup.position.set(frontX, frontY, 0);
  root.add(frontWheelGroup);

  const frontSpin = new THREE.Group();
  frontSpin.add(buildTireMesh(fTireSpec, bike.geo.treadType, mats));
  frontSpin.add(buildRimSpokes(bike.geo.rimStyle, fTireSpec.rimR, fTireSpec.widthM * 0.72, mats));
  // Front brake discs (Harley single, others dual)
  if (isCruiser) {
    frontSpin.add(buildBrakeDisc(bike.geo.discFrontM, -(fTireSpec.widthM * 0.5 + 0.012), mats));
  } else {
    frontSpin.add(buildBrakeDisc(bike.geo.discFrontM, fTireSpec.widthM * 0.5 + 0.008, mats));
    frontSpin.add(buildBrakeDisc(bike.geo.discFrontM, -(fTireSpec.widthM * 0.5 + 0.008), mats));
  }
  frontWheelGroup.add(frontSpin);
  registerExplode(frontWheelGroup, [0.42, 0, 0]);

  const rearWheelGroup = new THREE.Group();
  rearWheelGroup.position.set(rearX, rearY, 0);
  root.add(rearWheelGroup);

  const rearSpin = new THREE.Group();
  rearSpin.add(buildTireMesh(rTireSpec, bike.geo.treadType, mats));
  rearSpin.add(buildRimSpokes(bike.geo.rimStyle, rTireSpec.rimR, rTireSpec.widthM * 0.65, mats));
  rearSpin.add(buildBrakeDisc(bike.geo.discRearM, rTireSpec.widthM * 0.5 + 0.008, mats));

  // Rear sprocket (chain/belt drive bikes)
  if (bike.geo.swingarmStyle !== 'shaft-single') {
    const sprocket = new THREE.Mesh(
      new THREE.RingGeometry(0.068, 0.105, 32),
      bike.geo.chainDrive ? mats.gold : mats.darkMetal
    );
    sprocket.position.z = -(rTireSpec.widthM * 0.5 + 0.015);
    sprocket.material.side = THREE.DoubleSide;
    rearSpin.add(sprocket);
  }
  rearWheelGroup.add(rearSpin);
  registerExplode(rearWheelGroup, [-0.42, 0, 0]);

  // === FRONT FORKS & STEERING ASSEMBLY ===
  const steerGroup = new THREE.Group();
  chassisGroup.add(steerGroup);

  const forkSpread = fTireSpec.widthM * 0.5 + 0.055;
  const forkTop = [headPos[0] + 0.03, headPos[1] + 0.08, 0];
  const rakeRad = (bike.geo.rakeDeg * Math.PI) / 180;

  [-1, 1].forEach((side) => {
    const topP = [forkTop[0], forkTop[1], side * forkSpread];
    const botP = [frontX, frontY, side * forkSpread];
    const len = Math.hypot(botP[0] - topP[0], botP[1] - topP[1]);
    const midX = (topP[0] + botP[0]) / 2;
    const midY = (topP[1] + botP[1]) / 2;
    const tilt = Math.atan2(botP[0] - topP[0], topP[1] - botP[1]);

    // Upper outer fork tube (anodized gold Öhlins / chrome)
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(isCruiser ? 0.032 : 0.026, isCruiser ? 0.032 : 0.025, len * 0.62, 18), mats.gold);
    upper.position.set(topP[0] + (botP[0] - topP[0]) * 0.30, topP[1] + (botP[1] - topP[1]) * 0.30, side * forkSpread);
    upper.rotation.z = tilt;
    steerGroup.add(upper);

    // Lower inner stanchion tube
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, len * 0.52, 18), mats.chrome);
    lower.position.set(topP[0] + (botP[0] - topP[0]) * 0.72, topP[1] + (botP[1] - topP[1]) * 0.72, side * forkSpread);
    lower.rotation.z = tilt;
    steerGroup.add(lower);

    // Axle foot casting
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, 0.038), mats.darkMetal);
    foot.position.set(midX + (botP[0] - midX), frontY, side * forkSpread);
    steerGroup.add(foot);
  });

  // Front axle shaft
  const fAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, forkSpread * 2.15, 16), mats.chrome);
  fAxle.rotation.x = Math.PI / 2;
  fAxle.position.set(frontX, frontY, 0);
  steerGroup.add(fAxle);

  // Calipers mounted near fork legs
  if (isCruiser) {
    const cal = buildCaliper(bike.geo.discFrontM, Math.PI * 0.9, -(fTireSpec.widthM * 0.5 + 0.012), mats);
    cal.position.x += frontX;
    cal.position.y += frontY;
    steerGroup.add(cal);
  } else {
    [-1, 1].forEach((s) => {
      const cal = buildCaliper(bike.geo.discFrontM, Math.PI * 0.92, s * (fTireSpec.widthM * 0.5 + 0.010), mats);
      cal.position.x += frontX;
      cal.position.y += frontY;
      steerGroup.add(cal);
    });
  }

  // Triple clamps
  [0.06, -0.09].forEach((dy) => {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.028, forkSpread * 2.25), mats.darkMetal);
    clamp.position.set(headPos[0] + 0.03 - dy * Math.sin(rakeRad), headPos[1] + dy, 0);
    clamp.rotation.z = -rakeRad;
    steerGroup.add(clamp);
  });

  // Front Fender (sculpted arc hugging exact tire radius)
  const fenderGeo = new THREE.CylinderGeometry(fTireSpec.outerR + 0.026, fTireSpec.outerR + 0.026, fTireSpec.widthM + 0.024, 32, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
  fenderGeo.rotateX(Math.PI / 2);
  fenderGeo.rotateZ(Math.PI * 0.52);
  const fFender = new THREE.Mesh(fenderGeo, bike.geo.style === 'supersport' ? mats.carbon : mats.paint);
  fFender.material.side = THREE.DoubleSide;
  fFender.position.set(frontX, frontY, 0);
  fFender.castShadow = true;
  steerGroup.add(fFender);
  registerBody(fFender);

  // Handlebars (wide cruiser / tall adventure / low clip-on sport & cafe)
  const barY = forkTop[1] + (isAdv ? 0.14 : isCruiser ? 0.12 : bike.geo.style === 'naked' ? 0.08 : 0.01);
  const barW = isAdv ? 0.44 : isCruiser ? 0.42 : bike.geo.style === 'naked' ? 0.39 : 0.31;
  const barPull = isCruiser ? -0.18 : isCafe ? -0.11 : -0.08;
  const barGeo = createTube([
    [forkTop[0] + barPull, barY - (isSport || isCafe ? 0.04 : 0), -barW],
    [forkTop[0], barY, -barW * 0.38],
    [forkTop[0] + 0.01, barY - 0.01, 0],
    [forkTop[0], barY, barW * 0.38],
    [forkTop[0] + barPull, barY - (isSport || isCafe ? 0.04 : 0), barW],
  ], 0.013, 24, 10);
  steerGroup.add(new THREE.Mesh(barGeo, isCruiser ? mats.chrome : mats.darkMetal));

  // Rubber grips + levers + mirrors
  [-1, 1].forEach((side) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.115, 14), mats.seat);
    grip.rotation.x = Math.PI / 2;
    grip.rotation.y = side * 0.25;
    grip.position.set(forkTop[0] + barPull * 0.85, barY - (isSport || isCafe ? 0.032 : 0), side * (barW - 0.04));
    steerGroup.add(grip);

    // Brake / clutch lever
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, 0.095), mats.alloy);
    lever.position.set(forkTop[0] + barPull * 0.85 + 0.048, barY - (isSport || isCafe ? 0.03 : 0), side * (barW - 0.07));
    lever.rotation.y = side * -0.18;
    steerGroup.add(lever);

    // Adventure handguards on BMW R 1300 GS
    if (isAdv) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.16), mats.darkMetal);
      guard.position.set(forkTop[0] + barPull * 0.85 + 0.065, barY, side * (barW - 0.04));
      steerGroup.add(guard);
    }

    // Mirrors (bar-end on cafe racer, fairing/stem mirrors otherwise)
    const mirrorStem = new THREE.Mesh(
      createTube([
        [forkTop[0] + (isCafe ? barPull * 0.9 : 0.06), barY + (isCafe ? -0.02 : 0.02), side * (isCafe ? barW : barW * 0.72)],
        [forkTop[0] + (isCafe ? barPull * 0.9 : 0.10), barY + (isCafe ? 0.06 : 0.14), side * (isCafe ? barW + 0.04 : barW * 0.92)],
      ], 0.006, 8, 8),
      mats.darkMetal
    );
    steerGroup.add(mirrorStem);

    const mirrorHead = new THREE.Mesh(
      isCafe ? new THREE.CylinderGeometry(0.042, 0.042, 0.016, 20) : new THREE.BoxGeometry(0.03, 0.055, 0.11),
      mats.darkMetal
    );
    if (isCafe) mirrorHead.rotation.z = Math.PI / 2;
    mirrorHead.position.set(
      forkTop[0] + (isCafe ? barPull * 0.9 : 0.10),
      barY + (isCafe ? 0.08 : 0.15),
      side * (isCafe ? barW + 0.04 : barW * 0.95)
    );
    steerGroup.add(mirrorHead);
  });

  // === LIVE TFT DASHBOARD ===
  const tft = createTFTDashboard(bike);
  const dashGroup = new THREE.Group();
  if (isCruiser) {
    dashGroup.position.set(0.18, seatY + 0.25, 0);
    dashGroup.rotation.x = -Math.PI / 2 + 0.4;
  } else {
    dashGroup.position.set(forkTop[0] + 0.11, forkTop[1] + 0.11, 0);
    dashGroup.rotation.z = -0.68;
  }
  const dashBezel = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.082, 0.185), mats.darkMetal);
  dashGroup.add(dashBezel);
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.168, 0.070),
    new THREE.MeshBasicMaterial({ map: tft.texture })
  );
  dashScreen.rotation.y = -Math.PI / 2;
  dashScreen.position.x = -0.013;
  dashGroup.add(dashScreen);
  chassisGroup.add(dashGroup);

  // === SWINGARM & CHAIN / SHAFT DRIVE ===
  const swingGroup = new THREE.Group();
  chassisGroup.add(swingGroup);

  const rearSpread = rTireSpec.widthM * 0.5 + 0.05;
  if (bike.geo.swingarmStyle === 'shaft-single') {
    // BMW R 1300 GS EVO Paralever single-sided shaft drive arm (left side)
    const arm = new THREE.Mesh(createTube([
      [swingPivot[0], swingPivot[1], -0.14],
      [rearX + 0.18, rearY + 0.02, -rearSpread],
      [rearX, rearY, -rearSpread],
    ], 0.036, 14, 12), mats.darkMetal);
    swingGroup.add(arm);
    const gaiter = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.12, 14), mats.seat);
    gaiter.rotation.z = Math.PI / 2;
    gaiter.position.set(swingPivot[0] - 0.06, swingPivot[1], -0.145);
    swingGroup.add(gaiter);
  } else {
    [-1, 1].forEach((side) => {
      const armGeo = createExtrudedShape([
        [rearX - 0.03, rearY - 0.026],
        [rearX - 0.03, rearY + 0.028],
        [swingPivot[0] + 0.02, swingPivot[1] + 0.045],
        [swingPivot[0] + 0.02, swingPivot[1] - 0.045],
      ], 0.028, 0.006, 2);
      const arm = new THREE.Mesh(armGeo, mats.frame);
      arm.position.z = side * rearSpread;
      swingGroup.add(arm);
    });
  }

  // Animated roller chain (visual moving links along upper/lower runs)
  const chainLinks = [];
  if (bike.geo.chainDrive) {
    const chainZ = -(rTireSpec.widthM * 0.5 + 0.016);
    const chainMat = mats.gold;
    const linkGeo = new THREE.BoxGeometry(0.024, 0.012, 0.016);
    for (let i = 0; i < 24; i++) {
      const link = new THREE.Mesh(linkGeo, chainMat);
      link.position.z = chainZ;
      swingGroup.add(link);
      chainLinks.push({ mesh: link, t: i / 24 });
    }
  }

  // Rear shock(s)
  if (bike.geo.swingarmStyle === 'twin-shock') {
    // Classic Triumph Thruxton RS dual golden Öhlins piggyback shocks
    [-1, 1].forEach((side) => {
      const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 14), mats.gold);
      shock.position.set(rearX + 0.14, rearY + 0.22, side * (rearSpread + 0.02));
      shock.rotation.z = -0.34;
      swingGroup.add(shock);
      const piggy = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.10, 12), mats.gold);
      piggy.position.set(rearX + 0.22, rearY + 0.33, side * (rearSpread + 0.025));
      piggy.rotation.z = -0.34;
      swingGroup.add(piggy);
    });
  } else {
    const mono = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 14), mats.gold);
    mono.position.set(swingPivot[0] - 0.08, swingPivot[1] + 0.12, 0);
    mono.rotation.z = 0.72;
    swingGroup.add(mono);
  }

  // Rear brake caliper
  const rCal = buildCaliper(bike.geo.discRearM, Math.PI * 0.48, rTireSpec.widthM * 0.5 + 0.012, mats);
  rCal.position.x += rearX;
  rCal.position.y += rearY;
  swingGroup.add(rCal);

  // Rear axle
  const rAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, rearSpread * 2.15, 16), mats.chrome);
  rAxle.rotation.x = Math.PI / 2;
  rAxle.position.set(rearX, rearY, 0);
  swingGroup.add(rAxle);

  // === ENGINE, EXHAUST, FRAME ===
  const engineGroup = buildEngine(bike, mats);
  chassisGroup.add(engineGroup);

  const exhaustGroup = buildExhaust(bike, mats);
  chassisGroup.add(exhaustGroup);
  registerExplode(exhaustGroup, [0, -0.14, 0.36]);

  const frameGroup = buildFrame(bike, frontX, rearX, headPos, swingPivot, mats);
  chassisGroup.add(frameGroup);

  // === SCULPTED FUEL TANK ===
  const tankGroup = new THREE.Group();
  let tankPts;
  if (isCruiser) {
    // Low sweeping teardrop Fat Boy tank hugging the V-Twin & flowing smoothly into solo saddle
    tankPts = [
      [-0.26, seatY + 0.02],
      [-0.12, seatY + 0.08, 0.16, seatY + 0.20],
      [0.32, seatY + 0.21, 0.42, seatY + 0.13],
      [0.38, seatY + 0.04],
      [0.18, seatY - 0.02],
      [-0.18, seatY - 0.03],
    ];
  } else if (isAdv) {
    tankPts = [
      [-0.20, seatY + 0.04],
      [-0.02, seatY + 0.22, 0.24, seatY + 0.29],
      [0.44, seatY + 0.22, 0.46, seatY + 0.08],
      [0.24, seatY - 0.16],
      [-0.12, seatY - 0.10],
    ];
  } else if (isCafe) {
    tankPts = [
      [-0.20, seatY + 0.03],
      [-0.05, seatY + 0.18, 0.20, seatY + 0.20],
      [0.34, seatY + 0.19, 0.38, seatY + 0.07],
      [0.26, seatY - 0.02],
      [-0.12, seatY - 0.01],
    ];
  } else {
    tankPts = [
      [-0.18, seatY + 0.02],
      [0.02, seatY + 0.24, 0.28, seatY + 0.24],
      [0.44, seatY + 0.18, 0.46, seatY + 0.04],
      [0.26, seatY - 0.08],
      [-0.08, seatY - 0.05],
    ];
  }
  const tankDepth = isCruiser ? 0.36 : isAdv ? 0.38 : isCafe ? 0.25 : 0.31;
  const tankMesh = new THREE.Mesh(createExtrudedShape(tankPts, tankDepth, 0.042, 6), mats.paint);
  tankMesh.castShadow = true;
  tankMesh.receiveShadow = true;
  tankGroup.add(tankMesh);
  registerBody(tankMesh);

  // Tank racing accent stripe
  const stripeGeo = new THREE.BoxGeometry(isCruiser ? 0.34 : 0.38, 0.014, tankDepth * 0.45);
  const stripeMesh = new THREE.Mesh(stripeGeo, mats.paintSecondary);
  stripeMesh.position.set(isCruiser ? 0.10 : 0.14, seatY + (isCafe ? 0.22 : isCruiser ? 0.215 : 0.265), 0);
  stripeMesh.rotation.z = isCafe ? 0.02 : isCruiser ? 0.12 : -0.14;
  tankGroup.add(stripeMesh);
  registerBody(stripeMesh);

  // Monza / Racing billet aluminum fuel cap
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.018, 20), mats.chrome);
  cap.position.set(0.18, seatY + (isCafe ? 0.235 : isCruiser ? 0.235 : 0.275), 0);
  tankGroup.add(cap);

  chassisGroup.add(tankGroup);
  registerExplode(tankGroup, [0, 0.36, 0]);

  // === SEAT & TAIL SECTION ===
  const seatGroup = new THREE.Group();
  const seatLen = isCruiser ? 0.46 : isCafe ? 0.42 : 0.40;
  const seatShape = createExtrudedShape([
    [-0.14 - seatLen, seatY + (isCruiser ? 0.06 : isSport ? 0.05 : 0.02)],
    [-0.14 - seatLen * 0.55, seatY - 0.01, -0.14, seatY + 0.01],
    [-0.14, seatY - 0.045],
    [-0.14 - seatLen, seatY - 0.03],
  ], isCruiser ? 0.30 : 0.22, 0.026, 4);
  const seatMesh = new THREE.Mesh(seatShape, mats.seat);
  seatMesh.castShadow = true;
  seatGroup.add(seatMesh);
  chassisGroup.add(seatGroup);
  registerExplode(seatGroup, [-0.14, 0.28, 0]);

  // Tail cowl / Rear fender / Bullet hump
  const tailGroup = new THREE.Group();
  if (isCruiser) {
    // Low sweeping steel cruiser fender hugging the massive 240 mm rear tire
    const rFenderGeo = new THREE.CylinderGeometry(rTireSpec.outerR + 0.032, rTireSpec.outerR + 0.032, rTireSpec.widthM + 0.03, 32, 1, true, -Math.PI * 0.42, Math.PI * 0.85);
    rFenderGeo.rotateX(Math.PI / 2);
    rFenderGeo.rotateZ(Math.PI * 0.36);
    const rFender = new THREE.Mesh(rFenderGeo, mats.paint);
    rFender.material.side = THREE.DoubleSide;
    rFender.position.set(rearX, rearY, 0);
    rFender.castShadow = true;
    tailGroup.add(rFender);
    registerBody(rFender);
  } else if (isCafe) {
    // Iconic bullet rear seat hump cowl
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.paint);
    hump.scale.set(1.55, 0.9, 0.95);
    hump.position.set(rearX + 0.14, seatY + 0.01, 0);
    hump.castShadow = true;
    tailGroup.add(hump);
    registerBody(hump);
  } else if (isAdv) {
    // Tall adventure rear luggage rack & subframe cowl
    const cowl = new THREE.Mesh(createExtrudedShape([
      [rearX - 0.18, seatY + 0.12],
      [rearX + 0.24, seatY + 0.02],
      [rearX + 0.24, seatY - 0.08],
      [rearX - 0.16, seatY + 0.03],
    ], 0.24, 0.022, 3), mats.paintSecondary);
    tailGroup.add(cowl);
    registerBody(cowl);

    // Tubular adventure rack
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.28), mats.alloy);
    rack.position.set(rearX - 0.18, seatY + 0.14, 0);
    tailGroup.add(rack);
  } else {
    // Razor-sharp upswept sport / naked tail
    const tailPts = bike.geo.style === 'hypersport'
      ? [
          [rearX - 0.26, seatY + 0.12],
          [rearX + 0.14, seatY + 0.20, rearX + 0.34, seatY + 0.02],
          [rearX + 0.22, seatY - 0.08],
          [rearX - 0.18, seatY + 0.04],
        ]
      : [
          [rearX - 0.22, seatY + 0.21],
          [rearX + 0.18, seatY + 0.12, rearX + 0.34, seatY - 0.02],
          [rearX + 0.26, seatY - 0.07],
          [rearX - 0.12, seatY + 0.12],
        ];
    const tailMesh = new THREE.Mesh(createExtrudedShape(tailPts, bike.geo.style === 'hypersport' ? 0.26 : 0.19, 0.028, 4), mats.paint);
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);
    registerBody(tailMesh);
  }

  // Glowing LED Taillight bar
  const tailLightPos = isCruiser
    ? [rearX - rTireSpec.outerR * 0.92, rearY + 0.18, 0]
    : isCafe
    ? [rearX - 0.04, seatY + 0.03, 0]
    : [rearX - 0.21, seatY + (isAdv ? 0.11 : bike.geo.style === 'hypersport' ? 0.10 : 0.18), 0];
  const tailLight = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, isCruiser ? 0.16 : 0.14), mats.tailGlow);
  tailLight.position.set(...tailLightPos);
  tailGroup.add(tailLight);

  // Rear turn signals (animated blinkers!)
  [-1, 1].forEach((s) => {
    const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.042), mats.blinkerGlow);
    blinker.position.set(tailLightPos[0] + 0.04, tailLightPos[1] - 0.06, s * 0.115);
    tailGroup.add(blinker);
  });

  // License plate bracket
  if (!isCruiser) {
    const plateArm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.045), mats.darkMetal);
    plateArm.position.set(tailLightPos[0] - 0.05, tailLightPos[1] - 0.14, 0);
    plateArm.rotation.z = 0.58;
    tailGroup.add(plateArm);
  }

  chassisGroup.add(tailGroup);
  registerExplode(tailGroup, [-0.46, 0.22, 0]);

  // === FAIRINGS / COWLS / BEAK / WINDSCREEN ===
  const fairingGroup = new THREE.Group();
  chassisGroup.add(fairingGroup);

  if (isSport) {
    // Full sculptural Super Sport / Hayabusa / Electric fairing
    const isBusa = bike.geo.style === 'hypersport';
    [-1, 1].forEach((side) => {
      const sidePts = isBusa
        ? [
            [0.08, 0.26],
            [0.54, 0.30],
            [0.72, 0.72],
            [0.48, 0.94],
            [0.24, 0.76],
            [0.10, 0.58],
          ]
        : [
            [0.02, 0.22],
            [0.46, 0.26],
            [0.64, 0.66],
            [0.52, 0.90],
            [0.32, 0.78],
            [0.14, 0.54],
          ];
      const panel = new THREE.Mesh(createExtrudedShape(sidePts, 0.032, 0.022, 4), mats.paint);
      panel.position.z = side * (isBusa ? 0.225 : 0.195);
      panel.castShadow = true;
      fairingGroup.add(panel);
      registerBody(panel);

      // Accent gill vent or EV glowing strip
      const gill = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.018, 0.014),
        bike.geo.style === 'electric' ? mats.evGlow : mats.paintSecondary
      );
      gill.position.set(0.38, 0.60, side * (isBusa ? 0.258 : 0.228));
      gill.rotation.z = -0.35;
      fairingGroup.add(gill);
    });

    // Nose cone
    const nose = new THREE.Mesh(createExtrudedShape([
      [0.38, 0.80],
      [0.76, 0.74],
      [0.66, 0.96],
      [0.40, 0.92],
    ], 0.28, 0.038, 5), mats.paint);
    nose.castShadow = true;
    fairingGroup.add(nose);
    registerBody(nose);

    // MotoGP Bi-plane Carbon Aero Winglets!
    if (bike.geo.hasWinglets) {
      [-1, 1].forEach((side) => {
        const wing1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.014, 0.13), mats.carbon);
        wing1.position.set(0.56, 0.71, side * 0.24);
        wing1.rotation.set(side * -0.14, side * -0.22, -0.28);
        fairingGroup.add(wing1);
        const wing2 = wing1.clone();
        wing2.position.set(0.54, 0.65, side * 0.23);
        wing2.scale.set(0.85, 1, 0.88);
        fairingGroup.add(wing2);
      });
    }
  } else if (bike.geo.style === 'naked') {
    // Aggressive radiator shrouds + compact belly pan
    [-1, 1].forEach((side) => {
      const shroud = new THREE.Mesh(createExtrudedShape([
        [0.14, 0.56],
        [0.46, 0.64],
        [0.42, 0.86],
        [0.18, 0.80],
      ], 0.032, 0.018, 3), mats.paint);
      shroud.position.z = side * 0.195;
      shroud.castShadow = true;
      fairingGroup.add(shroud);
      registerBody(shroud);
    });
    const belly = new THREE.Mesh(createExtrudedShape([
      [-0.18, 0.20],
      [0.24, 0.19],
      [0.34, 0.30],
      [-0.08, 0.28],
    ], 0.28, 0.018, 3), mats.paintSecondary);
    fairingGroup.add(belly);
    registerBody(belly);
  } else if (isAdv) {
    // BMW R 1300 GS iconic beak front fender + adventure tank shrouds!
    const beak = new THREE.Mesh(createExtrudedShape([
      [0.42, 0.86],
      [0.92, 0.76],
      [0.64, 0.90],
      [0.44, 0.96],
    ], 0.22, 0.024, 4), mats.paint);
    beak.castShadow = true;
    fairingGroup.add(beak);
    registerBody(beak);

    [-1, 1].forEach((side) => {
      const panel = new THREE.Mesh(createExtrudedShape([
        [0.12, 0.64],
        [0.52, 0.72],
        [0.56, 0.96],
        [0.20, 0.92],
      ], 0.032, 0.018, 3), mats.paintSecondary);
      panel.position.z = side * 0.23;
      fairingGroup.add(panel);
      registerBody(panel);
    });
  }

  // Headlight unit
  const hlPos = isSport
    ? [0.74, 0.80, 0]
    : isAdv
    ? [0.68, 0.92, 0]
    : isCruiser
    ? [0.64, 0.80, 0]
    : isCafe
    ? [0.60, 0.82, 0]
    : [0.58, 0.84, 0];
  const hl = buildHeadlight(bike.geo.headlightStyle, hlPos, mats);
  fairingGroup.add(hl);

  // Front turn signals
  [-1, 1].forEach((s) => {
    const fBlink = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.016, 0.045), mats.blinkerGlow);
    fBlink.position.set(hlPos[0] - 0.06, hlPos[1] - 0.02, s * 0.19);
    fairingGroup.add(fBlink);
  });

  // Transparent windscreen bubble
  if (bike.geo.hasWindscreen) {
    const wh = bike.geo.windscreenHeight || 0.24;
    const screen = new THREE.Mesh(
      createExtrudedShape([
        [0.0, 0.0],
        [-0.22, wh],
        [-0.25, wh - 0.02],
        [-0.02, -0.02],
      ], isAdv ? 0.30 : 0.24, 0.012, 3),
      mats.glass
    );
    screen.position.set(hlPos[0] - 0.08, hlPos[1] + (isAdv ? 0.14 : 0.09), 0);
    fairingGroup.add(screen);
    registerBody(screen);
  }

  registerExplode(fairingGroup, [0.38, 0.16, 0]);

  // === SIDE KICKSTAND ===
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.30, 8), mats.darkMetal);
  stand.position.set(-0.08, 0.14, -0.22);
  stand.rotation.x = 0.42;
  stand.rotation.z = -0.28;
  root.add(stand);

  // === DYNAMIC CONTROLS API ===
  let currentExplode = 0;
  let currentXray = 0;
  let lightsOn = true;
  let highBeam = false;
  let hazardsOn = false;
  let wheelAngle = 0;
  let chainOffset = 0;

  function applyPaint(idx) {
    const p = bike.paints[idx] || bike.paints[0];
    mats.paint.color.set(p.primary);
    mats.paint.metalness = p.metalness;
    mats.paint.roughness = p.roughness;
    mats.paint.clearcoat = p.clearcoat;
    mats.paintSecondary.color.set(p.secondary);
    mats.frame.color.set(p.frame);
    mats.rim.color.set(p.rim);
    mats.caliper.color.set(p.caliper);
    mats.accent.color.set(p.accent || bike.accent);
    mats.rimAccent.color.set(p.accent || bike.accent);
  }

  function update(dt, state, elapsed) {
    // 1. Engine vibration & idle rumble
    if (state.engineOn) {
      const vibAmp = bike.geo.engineType === 'electric' ? 0.0004 : bike.geo.engineType === 'vtwin-45' ? 0.0038 : 0.0016;
      const freq = 24 + (state.rpm / (bike.geo.maxRpm || 12000)) * 42;
      chassisGroup.position.y = Math.sin(elapsed * freq) * vibAmp + state.suspOffset;
      chassisGroup.rotation.z = Math.sin(elapsed * freq * 0.5) * vibAmp * 0.6;
    } else {
      chassisGroup.position.y = THREE.MathUtils.lerp(chassisGroup.position.y, state.suspOffset, dt * 8);
      chassisGroup.rotation.z = THREE.MathUtils.lerp(chassisGroup.rotation.z, 0, dt * 8);
    }

    // 2. Dyno rolling wheel + chain animation
    const speedMs = state.speed / 3.6;
    if (speedMs > 0.05) {
      wheelAngle += (speedMs / fTireSpec.outerR) * dt;
      frontSpin.rotation.z = -wheelAngle;
      rearSpin.rotation.z = -wheelAngle * (fTireSpec.outerR / rTireSpec.outerR);
      chainOffset = (chainOffset + speedMs * dt * 0.85) % 1;
    }
    if (chainLinks.length) {
      const x1 = swingPivot[0] + 0.02;
      const x2 = rearX;
      chainLinks.forEach(({ mesh, t }) => {
        const u = (t + chainOffset) % 1;
        if (u < 0.5) {
          const k = u * 2;
          mesh.position.x = THREE.MathUtils.lerp(x2, x1, k);
          mesh.position.y = THREE.MathUtils.lerp(rearY + 0.088, swingPivot[1] + 0.052, k);
        } else {
          const k = (u - 0.5) * 2;
          mesh.position.x = THREE.MathUtils.lerp(x1, x2, k);
          mesh.position.y = THREE.MathUtils.lerp(swingPivot[1] - 0.052, rearY - 0.088, k);
        }
      });
    }

    // 3. Smooth X-Ray transparency fade
    currentXray = THREE.MathUtils.lerp(currentXray, state.xray ? 1 : 0, dt * 6);
    if (currentXray > 0.01) {
      const op = 1 - currentXray * 0.78;
      [mats.paint, mats.paintSecondary].forEach((m) => {
        m.transparent = true;
        m.opacity = op;
        m.depthWrite = op > 0.55;
      });
    } else {
      [mats.paint, mats.paintSecondary].forEach((m) => {
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
      });
    }

    // 4. Smooth Exploded View
    currentExplode = THREE.MathUtils.lerp(currentExplode, state.exploded ? 1 : 0, dt * 4.5);
    explodeItems.forEach(({ obj, basePos, offset }) => {
      obj.position.copy(basePos).addScaledVector(offset, currentExplode);
    });

    // 5. Lights, High Beam, Hazards & Brake Light
    lightsOn = state.lightsOn;
    highBeam = state.highBeam;
    hazardsOn = state.hazardsOn;
    if (lightsOn) {
      mats.drlGlow.color.setRGB(2.4, 2.55, 2.8);
      const b = highBeam ? 5.2 : 2.6;
      mats.headlightGlow.color.setRGB(b, b * 1.02, b * 1.08);
      mats.tailGlow.color.setRGB(state.revving ? 4.8 : 2.6, 0.06, 0.06);
      mats.evGlow.color.setRGB(0.0, 2.4, 1.8);
    } else {
      mats.drlGlow.color.setRGB(0.18, 0.2, 0.22);
      mats.headlightGlow.color.setRGB(0.2, 0.22, 0.25);
      mats.tailGlow.color.setRGB(0.25, 0.03, 0.03);
      mats.evGlow.color.setRGB(0.04, 0.25, 0.2);
    }

    if (hazardsOn) {
      const blink = Math.sin(elapsed * 9.5) > 0;
      mats.blinkerGlow.color.setRGB(blink ? 4.0 : 0.15, blink ? 1.8 : 0.08, 0.02);
    } else {
      mats.blinkerGlow.color.setRGB(0.22, 0.11, 0.02);
    }

    // 6. Update Live TFT Dashboard screen
    tft.update(state.rpm, state.speed, state.gear, lightsOn || state.engineOn);
  }

  return {
    group: root,
    applyPaint,
    update,
  };
}
