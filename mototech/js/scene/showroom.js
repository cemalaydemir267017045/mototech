import * as THREE from 'three';
import { getShowroomFloorTextures } from './textures.js';

export function buildStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#090b10');

  // Overhead studio softbox strips for glossy clearcoat reflections
  const panelGeo = new THREE.PlaneGeometry(14, 2.2);
  const brightWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.7, 5.2), side: THREE.DoubleSide });
  const warmWhite = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 3.3, 3.0), side: THREE.DoubleSide });
  const coolBlue = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 2.2, 3.8), side: THREE.DoubleSide });

  const mainStrip = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.2), brightWhite);
  mainStrip.position.set(0, 7.5, 0);
  mainStrip.rotation.x = Math.PI / 2;
  envScene.add(mainStrip);

  const sideStripL = new THREE.Mesh(panelGeo, coolBlue);
  sideStripL.position.set(0, 4.2, -7.5);
  sideStripL.lookAt(0, 1, 0);
  envScene.add(sideStripL);

  const sideStripR = new THREE.Mesh(panelGeo, warmWhite);
  sideStripR.position.set(0, 3.8, 7.8);
  sideStripR.lookAt(0, 1, 0);
  envScene.add(sideStripR);

  const frontBox = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.8), brightWhite);
  frontBox.position.set(9.0, 3.2, 0);
  frontBox.lookAt(0, 1, 0);
  envScene.add(frontBox);

  const backBox = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.0), coolBlue);
  backBox.position.set(-9.0, 3.0, 0);
  backBox.lookAt(0, 1, 0);
  envScene.add(backBox);

  const topRing = new THREE.Mesh(
    new THREE.RingGeometry(4.0, 4.5, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.8, 3.2), side: THREE.DoubleSide })
  );
  topRing.position.set(0, 6.8, 0);
  topRing.rotation.x = Math.PI / 2;
  envScene.add(topRing);

  const groundPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: '#101319', side: THREE.DoubleSide })
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.y = -2;
  envScene.add(groundPlane);

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}

export function buildShowroom(scene) {
  const group = new THREE.Group();
  scene.add(group);

  // Dark showroom fog for seamless horizon depth
  scene.background = new THREE.Color('#090b10');
  scene.fog = new THREE.FogExp2('#090b10', 0.036);

  // Main reflective epoxy concrete floor
  const floorTex = getShowroomFloorTextures();
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(36, 96),
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      roughnessMap: floorTex.roughnessMap,
      roughness: 0.34,
      metalness: 0.42,
      envMapIntensity: 1.15,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // Curved cyclorama studio wall backdrop
  const wallGeo = new THREE.CylinderGeometry(16, 16, 11, 64, 1, true);
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#0e1218',
    roughness: 0.85,
    metalness: 0.12,
    side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.y = 5.4;
  group.add(wall);

  // Architectural vertical light fins around the showroom perimeter
  const finMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#c9d8f0'),
    transparent: true,
    opacity: 0.14,
  });
  const finGeo = new THREE.PlaneGeometry(0.08, 6.2);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(Math.cos(ang) * 14.5, 3.1, Math.sin(ang) * 14.5);
    fin.lookAt(0, 3.1, 0);
    group.add(fin);
  }

  // Showroom turntable plinth
  const turntable = new THREE.Group();
  group.add(turntable);

  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#14171c',
    roughness: 0.18,
    metalness: 0.72,
    envMapIntensity: 1.4,
  });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.28, 0.045, 72), plinthMat);
  plinth.position.y = 0.0225;
  plinth.receiveShadow = true;
  turntable.add(plinth);

  // Brushed metallic outer bezel
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(2.18, 0.025, 16, 96),
    new THREE.MeshStandardMaterial({ color: '#454b56', metalness: 0.9, roughness: 0.22 })
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.y = 0.044;
  turntable.add(bezel);

  // Accent LED halo ring (color changes dynamically per bike!)
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.05, 0.02) });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(2.23, 0.012, 12, 112), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.026;
  turntable.add(halo);

  // Inner calibrated floor compass lines
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 1.775, 96),
    new THREE.MeshBasicMaterial({ color: '#4b5563', transparent: true, opacity: 0.35, side: THREE.DoubleSide })
  );
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.047;
  turntable.add(innerRing);

  // Overhead illuminated studio canopy ring
  const canopyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.35, 2.6) });
  const canopyRing = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.06, 12, 96), canopyMat);
  canopyRing.rotation.x = Math.PI / 2;
  canopyRing.position.y = 5.6;
  group.add(canopyRing);

  // Overhead softbox diffuser panel
  const overheadBox = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.6, 1.75), side: THREE.DoubleSide })
  );
  overheadBox.rotation.x = Math.PI / 2;
  overheadBox.position.y = 5.85;
  group.add(overheadBox);

  // Subtle floating studio dust motes for atmosphere
  const particleCount = 140;
  const pPos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const r = 1.6 + Math.random() * 8.5;
    const a = Math.random() * Math.PI * 2;
    pPos[i * 3] = Math.cos(a) * r;
    pPos[i * 3 + 1] = 0.4 + Math.random() * 4.8;
    pPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      color: '#cfd9ea',
      size: 0.025,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  group.add(particles);

  // Studio Three-Point + Low Bounce Fill + Accent Lighting Rig
  const ambient = new THREE.HemisphereLight('#c4d8f5', '#2a2e38', 0.72);
  scene.add(ambient);

  const keyLight = new THREE.SpotLight('#fff6ea', 105, 22, Math.PI * 0.28, 0.55, 1.5);
  keyLight.position.set(4.5, 6.2, 4.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.015;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#b8d2f8', 1.65);
  fillLight.position.set(-4.5, 2.8, -3.5);
  scene.add(fillLight);

  const lowBounce = new THREE.DirectionalLight('#cfd8e8', 0.85);
  lowBounce.position.set(2.5, 0.65, 3.8);
  scene.add(lowBounce);

  const rimLight = new THREE.DirectionalLight('#ffffff', 1.65);
  rimLight.position.set(-3.2, 2.8, 4.5);
  scene.add(rimLight);

  const accentSpot = new THREE.SpotLight('#e10600', 22, 14, Math.PI * 0.4, 0.85, 1.8);
  accentSpot.position.set(0, 5.2, -4.0);
  scene.add(accentSpot);

  function setAccent(hex) {
    const c = new THREE.Color(hex);
    haloMat.color.copy(c).multiplyScalar(1.65);
    accentSpot.color.copy(c);
  }

  return {
    turntable,
    particles,
    setAccent,
    turntableTopY: 0.045,
  };
}
