import {
  AdditiveBlending,
  CatmullRomCurve3,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  BoxGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardNodeMaterial,
  MeshBasicNodeMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteNodeMaterial,
  Texture,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { color, mix, mx_noise_float, positionWorld, sin, uv } from 'three/tsl';
import { mulberry32 } from './textures';
import { buildFirFoliage } from './fir';
import type { FxClock } from './fx';

/* ————— Terrain height field (shared by geometry and object placement) ————— */

function hash2(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Flat near the village, gently rolling towards the forest. */
export function heightAt(x: number, z: number) {
  const distance = Math.hypot(x, z);
  const mask = smooth(7, 28, distance);
  const drifts = (valueNoise(x * 0.23 + 12, z * 0.33) - 0.5) * (0.07 + 0.36 * smooth(1.5, 8, distance));
  return (valueNoise(x * 0.09, z * 0.09) - 0.5) * 3.2 * mask + drifts;
}

function snowMaterial() {
  const material = new MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  const drift = mx_noise_float(positionWorld.mul(0.35)).mul(0.5).add(0.5);
  const base = mix(color('#c7d6e8'), color('#eef4fc'), drift);
  // Sparse glints on the snow; clamp keeps pow() away from negative bases.
  const glint = mx_noise_float(positionWorld.mul(140)).clamp(0, 1).pow(24).mul(0.85);
  material.colorNode = base.add(glint);
  return material;
}

export function buildTerrain() {
  const geometry = new PlaneGeometry(160, 160, 150, 150);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, heightAt(positions.getX(i), positions.getZ(i)));
  }
  geometry.computeVertexNormals();
  const ground = new Mesh(geometry, snowMaterial());
  ground.receiveShadow = true;
  return ground;
}

/* ————— The Christmas tree (7m, the hero) ————— */

export function buildChristmasTree(glow: Texture, clock: FxClock) {
  const group = new Group();
  const random = mulberry32(20261225);
  const gold = new MeshStandardNodeMaterial({
    color: new Color('#deb57a'), metalness: 0.5, roughness: 0.34,
    emissive: new Color('#80521d'), emissiveIntensity: 0.26,
  });

  const trunk = new Mesh(new CylinderGeometry(0.037, 0.22, 6.85, 12), new MeshStandardNodeMaterial({ color: new Color('#463326'), roughness: 0.96 }));
  trunk.position.y = 3.425;
  trunk.castShadow = true;
  group.add(trunk);
  const tips = buildFirFoliage(group);

  // Let a thin, uneven strand disappear into some of the boughs.
  const points: Vector3[] = [];
  for (let i = 0; i <= 220; i++) {
    const t = i / 220;
    const angle = t * 3.7 * Math.PI * 2 + 0.4;
    const r = 2.63 * Math.pow(1 - t, 0.96) + 0.21 + 0.09 * Math.sin(angle * 2.2);
    points.push(new Vector3(Math.cos(angle) * r, 1.03 + t * 5.72 - 0.1 * Math.sin(angle * 2), Math.sin(angle) * r));
  }
  const garlandMaterial = new MeshBasicNodeMaterial();
  const shine = sin(uv().x.mul(47).sub(clock.time.mul(2.2))).mul(0.5).add(0.5).pow(9);
  garlandMaterial.colorNode = mix(color('#ae6826'), color('#ffd389').mul(2.4), shine.mul(0.79).add(0.20));
  const garland = new Mesh(new TubeGeometry(new CatmullRomCurve3(points), 240, 0.017, 5, false), garlandMaterial);
  group.add(garland);

  const baubleGeometry = new SphereGeometry(1, 18, 14);
  const capGeometry = new CylinderGeometry(0.028, 0.036, 0.04, 9);
  const baubleMaterials = [
    gold,
    new MeshStandardNodeMaterial({ color: new Color('#b62632'), metalness: 0.31, roughness: 0.22, emissive: new Color('#451216'), emissiveIntensity: 0.22 }),
    new MeshStandardNodeMaterial({ color: new Color('#91bfd9'), metalness: 0.39, roughness: 0.26 }),
  ];
  for (let i = 2; i < tips.length; i += 5 + Math.floor(random() * 3)) {
    const tip = tips[i];
    const radius = (0.086 + random() * 0.065) * (1.05 - tip.y * 0.035);
    const bauble = new Group();
    bauble.position.copy(tip);
    bauble.position.x *= 1.045;
    bauble.position.z *= 1.045;
    const ball = new Mesh(baubleGeometry, baubleMaterials[Math.floor(random() * baubleMaterials.length)]);
    ball.scale.setScalar(radius);
    ball.position.y = -radius - 0.012;
    const cap = new Mesh(capGeometry, gold);
    bauble.add(ball, cap);
    group.add(bauble);
  }

  const bulbGeometry = new SphereGeometry(1, 8, 6);
  const warmth = ['#ffcd88', '#ffe5ad', '#c6e6ff'];
  const bulbs = warmth.map((hue) => new MeshBasicNodeMaterial({ color: new Color(hue).multiplyScalar(2.7) }));
  const halos = warmth.map((hue) => new SpriteNodeMaterial({
    color: new Color(hue), map: glow, transparent: true, depthWrite: false,
    blending: AdditiveBlending, opacity: 0.53,
  }));
  for (let i = 1; i < tips.length; i += 2 + Math.floor(random() * 3)) {
    const tint = i % 9 === 0 ? 2 : i % 2;
    const bulb = new Mesh(bulbGeometry, bulbs[tint]);
    bulb.position.copy(tips[i]);
    bulb.position.x *= 1.04;
    bulb.position.z *= 1.04;
    bulb.position.y += 0.04;
    bulb.scale.setScalar(0.026 + random() * 0.017);
    const halo = new Sprite(halos[tint]);
    halo.position.copy(bulb.position);
    halo.scale.setScalar(0.34 + random() * 0.21);
    group.add(bulb, halo);
  }

  // Star topper.
  const border = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? 0.46 : 0.202;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
  });
  const facets: number[] = [];
  for (let i = 0; i < border.length; i++) {
    const a = border[i];
    const b = border[(i + 1) % border.length];
    facets.push(0, 0, 0.18, ...a, ...b, 0, 0, -0.15, ...b, ...a);
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute('position', new Float32BufferAttribute(facets, 3));
  starGeometry.computeVertexNormals();
  const starMaterial = new MeshStandardNodeMaterial({
    color: new Color('#ffd178'), metalness: 0.35, roughness: 0.33,
    emissive: new Color('#ffb64e'), emissiveIntensity: 0.75,
  });
  const star = new Mesh(starGeometry, starMaterial);
  star.position.set(0, 7.35, 0);
  group.add(star);
  const starLight = new PointLight('#ffd9a0', 26, 16, 2);
  starLight.position.set(0, 7.4, 0);
  group.add(starLight);

  return { group, star };
}

/* ————— Lantern-lit cabin ————— */

export function buildCabin(woodMap: Texture, windowMap: Texture) {
  const group = new Group();
  const timber = new MeshStandardNodeMaterial({ map: woodMap, roughness: 0.85 });
  const darkWood = new MeshStandardNodeMaterial({ color: new Color('#2c1e12'), roughness: 0.9 });
  const roofMat = new MeshStandardNodeMaterial({ color: new Color('#2c3644'), roughness: 0.8 });
  const snowMat = new MeshStandardNodeMaterial({ color: new Color('#e6eef8'), roughness: 0.9 });

  const walls = new Mesh(new BoxGeometry(4.4, 2.7, 3.4), timber);
  walls.position.y = 1.35;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Shape the snow along the pitch with a broken eave and a shallow ridge.
  const pitch = Math.atan2(1.2, 1.7);
  const roofSnow = new BoxGeometry(4.91, 0.14, 2.16, 28, 1, 10);
  const roofVertices = roofSnow.attributes.position;
  for (let i = 0; i < roofVertices.count; i++) {
    const x = roofVertices.getX(i);
    const y = roofVertices.getY(i);
    const z = roofVertices.getZ(i);
    const lip = smooth(0.74, 1.07, Math.abs(z));
    roofVertices.setZ(i, z + Math.sign(z) * lip * (0.065 * Math.sin(x * 8.25) + 0.028 * Math.sin(x * 17.5)));
    roofVertices.setY(i, y + valueNoise(x * 2.5 + 2, z * 3.5) * (y > 0 ? 0.12 : 0.015));
  }
  roofSnow.computeVertexNormals();
  for (const side of [-1, 1]) {
    const slab = new Mesh(new BoxGeometry(4.9, 0.14, 2.2), roofMat);
    slab.position.set(0, 3.32, side * 0.85);
    slab.rotation.x = side * pitch;
    slab.castShadow = true;
    group.add(slab);
    const snowSlab = new Mesh(roofSnow, snowMat);
    snowSlab.position.set(0, 3.47, side * 0.85);
    snowSlab.rotation.x = side * pitch;
    group.add(snowSlab);
  }
  // Gable triangles close the roof at both ends.
  const gableShape = new Shape();
  gableShape.moveTo(-1.7, 0);
  gableShape.lineTo(1.7, 0);
  gableShape.lineTo(0, 1.2);
  gableShape.closePath();
  const gableGeo = new ExtrudeGeometry(gableShape, { depth: 0.08, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const gable = new Mesh(gableGeo, timber);
    gable.rotation.y = Math.PI / 2;
    gable.position.set(side * 2.2 - (side > 0 ? 0 : 0.08), 2.7, 0);
    group.add(gable);
  }

  const chimney = new Mesh(new BoxGeometry(0.55, 1.5, 0.55), new MeshStandardNodeMaterial({ color: new Color('#5a4638'), roughness: 0.95 }));
  chimney.position.set(1.2, 3.6, -0.6);
  group.add(chimney);
  const chimneyLip = new Mesh(new BoxGeometry(0.72, 0.16, 0.72), darkWood);
  chimneyLip.position.set(1.2, 4.4, -0.6);
  group.add(chimneyLip);

  // Two glowing windows and a door on the front wall.
  const windowMaterial = new MeshBasicNodeMaterial({ map: windowMap });
  windowMaterial.color = new Color(1.35, 1.35, 1.35);
  for (const x of [-1.15, 1.15]) {
    const frame = new Mesh(new BoxGeometry(0.95, 1.05, 0.07), darkWood);
    frame.position.set(x, 1.5, 1.72);
    group.add(frame);
    const pane = new Mesh(new PlaneGeometry(0.8, 0.9), windowMaterial);
    pane.position.set(x, 1.5, 1.765);
    group.add(pane);
  }
  const door = new Mesh(new BoxGeometry(0.82, 1.55, 0.08), darkWood);
  door.position.set(0, 0.78, 1.72);
  group.add(door);
  const knob = new Mesh(new SphereGeometry(0.04, 8, 6), new MeshStandardNodeMaterial({ color: new Color('#d8b27c'), metalness: 0.8, roughness: 0.3 }));
  knob.position.set(0.26, 0.85, 1.78);
  group.add(knob);

  const porchLight = new PointLight('#ffad64', 30, 11, 2);
  porchLight.position.set(0, 2.0, 2.3);
  group.add(porchLight);

  return { group, chimneyLocal: new Vector3(1.2, 4.55, -0.6) };
}

/* ————— Path lanterns ————— */

export function buildLantern() {
  const group = new Group();
  const metal = new MeshStandardNodeMaterial({ color: new Color('#3a3230'), metalness: 0.6, roughness: 0.5 });
  const post = new Mesh(new CylinderGeometry(0.05, 0.08, 1.5, 8), metal);
  post.position.y = 0.75;
  post.castShadow = true;
  group.add(post);
  const housing = new MeshBasicNodeMaterial();
  housing.colorNode = color('#ffc98a').mul(2.0);
  const glass = new Mesh(new BoxGeometry(0.3, 0.36, 0.3), housing);
  glass.position.y = 1.6;
  group.add(glass);
  const roof = new Mesh(new ConeGeometry(0.32, 0.26, 4), metal);
  roof.position.y = 1.92;
  roof.rotation.y = Math.PI / 4;
  group.add(roof);
  const snowCap = new Mesh(new ConeGeometry(0.33, 0.1, 4), new MeshStandardNodeMaterial({ color: new Color('#e6eef8'), roughness: 0.9 }));
  snowCap.position.y = 2.02;
  snowCap.rotation.y = Math.PI / 4;
  group.add(snowCap);
  const base = new Mesh(new BoxGeometry(0.3, 0.1, 0.3), metal);
  base.position.y = 0.05;
  group.add(base);
  const light = new PointLight('#ffc286', 12, 6.5, 2);
  light.position.y = 1.6;
  group.add(light);
  return group;
}

/* ————— Gifts under the tree ————— */

export function buildGift(size: number, tint: string) {
  const group = new Group();
  const paper = new MeshStandardNodeMaterial({ color: new Color(tint), roughness: 0.4, metalness: 0.1 });
  const ribbon = new MeshStandardNodeMaterial({ color: new Color('#d8b27c'), metalness: 0.65, roughness: 0.3, emissive: new Color('#6a4a1c'), emissiveIntensity: 0.3 });
  const box = new Mesh(new BoxGeometry(size, size * 0.72, size), paper);
  box.position.y = size * 0.36;
  box.castShadow = true;
  group.add(box);
  const bandA = new Mesh(new BoxGeometry(size * 0.14, size * 0.74, size * 1.02), ribbon);
  bandA.position.y = size * 0.36;
  group.add(bandA);
  const bandB = new Mesh(new BoxGeometry(size * 1.02, size * 0.74, size * 0.14), ribbon);
  bandB.position.y = size * 0.36;
  group.add(bandB);
  const bow = new Mesh(new TorusGeometry(size * 0.15, size * 0.04, 6, 14), ribbon);
  bow.position.y = size * 0.76;
  bow.rotation.x = Math.PI / 2;
  group.add(bow);
  return group;
}

/* ————— Distant forest (instanced) ————— */

export function buildForest() {
  const group = new Group();
  const whorls = Array.from({ length: 9 }, (_, index) => {
    const taper = 1 - index / 9;
    const crown = new ConeGeometry(1.58 * taper + 0.11, 0.87 + 0.38 * taper, 13, 3);
    const vertices = crown.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i);
      const y = vertices.getY(i);
      const z = vertices.getZ(i);
      const angle = Math.atan2(z, x);
      const lobe = 1 + 0.16 * Math.sin(angle * 6 + index * 1.9);
      const spread = Math.hypot(x, z);
      vertices.setXYZ(i, x * lobe, y + spread * 0.08 * Math.sin(angle * 5 + index), z * lobe);
    }
    crown.computeVertexNormals();
    return crown.rotateY(index * 0.61).translate(0.09 * Math.sin(index), 0.9 + index * 0.49, 0);
  });
  const greenGeo = mergeGeometries(whorls);
  for (const whorl of whorls) whorl.dispose();
  const count = 34;
  const pines = new InstancedMesh(greenGeo, new MeshStandardNodeMaterial({ roughness: 0.95 }), count);
  const dummy = new Object3D();
  const pineShade = new Color('#20463f');
  const blueFir = new Color('#33565c');
  const tint = new Color();
  const location = mulberry32(20260101);
  let placed = 0;
  while (placed < count) {
    const angle = location() * Math.PI * 2;
    const radius = 19 + location() * 26;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (z > 10 && Math.abs(x) < 7) continue; // keep the approach path clear
    dummy.position.set(x, heightAt(x, z) - 0.05, z);
    dummy.rotation.set(0, location() * Math.PI * 2, (location() - 0.5) * 0.085);
    dummy.scale.set(0.8 + location() * 0.7, 0.93 + location() * 1.0, 0.8 + location() * 0.67);
    dummy.updateMatrix();
    pines.setMatrixAt(placed, dummy.matrix);
    pines.setColorAt(placed, tint.copy(pineShade).lerp(blueFir, location()));
    placed++;
  }
  pines.instanceMatrix.needsUpdate = true;
  group.add(pines);
  return group;
}

export function buildMountains() {
  const geometry = new PlaneGeometry(290, 70, 94, 20);
  geometry.rotateX(-Math.PI / 2);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const z = vertices.getZ(i);
    const across = (z + 35) / 70;
    const crest = 9 + 20 * valueNoise(x * 0.043 + 2.5, z * 0.061) + 4 * valueNoise(x * 0.16, z * 0.11);
    const height = Math.max(0, Math.sin(across * Math.PI)) ** 1.22 * crest;
    vertices.setY(i, height - 1);
  }
  geometry.computeVertexNormals();
  const ridge = new Mesh(geometry, new MeshStandardNodeMaterial({ color: new Color('#223748'), roughness: 1 }));
  ridge.position.z = -112;
  return ridge;
}

