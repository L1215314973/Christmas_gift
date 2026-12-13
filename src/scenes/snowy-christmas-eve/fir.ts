import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardNodeMaterial,
  Vector3,
} from 'three/webgpu';
import { mulberry32 } from './textures';

const upright = new Vector3(0, 1, 0);
const leafShadow = new Color('#254338');
const leafTip = new Color('#567854');

export function buildFirFoliage(group: Group) {
  const random = mulberry32(41225);
  const between = (min: number, max: number) => min + (max - min) * random();
  const leaves: number[] = [];
  const leafColors: number[] = [];
  const snow: number[] = [];
  const snowFaces: number[] = [];
  const tips: Vector3[] = [];

  // Two intersecting tapered faces keep the needle visible from different angles.
  function shoot(root: Vector3, tip: Vector3, width: number) {
    const axis = tip.clone().sub(root).normalize();
    const side = new Vector3().crossVectors(axis, upright);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.normalize();
    const lift = new Vector3().crossVectors(side, axis).normalize();
    const count = Math.max(6, Math.round(root.distanceTo(tip) * 44));
    const base = new Vector3();
    const needleTip = new Vector3();
    const spread = new Vector3();
    const bladeSide = new Vector3();
    const bladeLift = new Vector3();
    const shade = new Color();
    for (let i = 0; i < count; i++) {
      const t = Math.min(1, (i + random() * 0.7) / count);
      const theta = i * 2.39996 + between(-0.5, 0.5);
      spread.copy(side).multiplyScalar(Math.cos(theta)).addScaledVector(lift, Math.sin(theta));
      base.lerpVectors(root, tip, t).addScaledVector(spread, 0.012);
      const length = width * (1 - 0.52 * t) * between(0.6, 1.32);
      needleTip.copy(base).addScaledVector(spread, length).addScaledVector(axis, length * between(0.48, 0.9));
      bladeSide.crossVectors(spread, axis).normalize().multiplyScalar(length * 0.16);
      bladeLift.crossVectors(bladeSide, spread).normalize().multiplyScalar(length * 0.11);
      shade.copy(leafShadow).lerp(leafTip, between(0.03, 0.78) + t * 0.14);
      const { x, y, z } = base;
      for (const blade of [bladeSide, bladeLift]) {
        leaves.push(x - blade.x, y - blade.y, z - blade.z, x + blade.x, y + blade.y, z + blade.z, needleTip.x, needleTip.y, needleTip.z);
        leafColors.push(shade.r * 0.6, shade.g * 0.6, shade.b * 0.6, shade.r * 0.74, shade.g * 0.74, shade.b * 0.74, shade.r, shade.g, shade.b);
      }
    }
  }

  // Make lobed, tapered snow drifts resting on the upper side of individual boughs.
  function drift(start: Vector3, end: Vector3, width: number, depth: number) {
    const along = end.clone().sub(start);
    const side = new Vector3().crossVectors(along, upright).normalize();
    const sections = 9;
    const ring = 10;
    const offset = snow.length / 3;
    const center = new Vector3();
    const phase = between(0, Math.PI * 2);
    for (let i = 0; i <= sections; i++) {
      const t = i / sections;
      const taper = 0.025 + Math.pow(Math.sin(Math.PI * t), 0.64);
      const lobes = 0.91 + 0.19 * Math.sin(t * 18 + phase) + 0.11 * Math.sin(t * 31 - phase);
      center.lerpVectors(start, end, t).addScaledVector(side, Math.sin(t * 9 + phase) * width * 0.13);
      center.y += 0.058 + 0.045 * Math.sin(Math.PI * t);
      for (let j = 0; j < ring; j++) {
        const angle = j / ring * Math.PI * 2;
        const span = Math.cos(angle) * width * taper * lobes;
        snow.push(center.x + side.x * span, center.y + Math.sin(angle) * depth * taper * lobes, center.z + side.z * span);
        if (i < sections) {
          const a = offset + i * ring + j;
          const c = offset + i * ring + (j + 1) % ring;
          snowFaces.push(a, a + ring, c, a + ring, c + ring, c);
        }
      }
    }
  }

  const levels = 20;
  for (let level = 0; level < levels; level++) {
    const height = level / levels;
    const branches = Math.round(15 - height * 7);
    const turn = level * 1.51;
    for (let i = 0; i < branches; i++) {
      const angle = turn + i / branches * Math.PI * 2 + between(-0.18, 0.18);
      const direction = new Vector3(Math.cos(angle), 0, Math.sin(angle));
      const side = new Vector3(-direction.z, 0, direction.x);
      const y = 1.04 + height * 5.82 + between(-0.13, 0.13);
      const length = (0.13 + 2.78 * Math.pow(1 - height, 0.94)) * between(0.83, 1.12);
      const sweep = between(-0.28, 0.28);
      const lean = between(-0.22, 0.06) + height * 0.25;

      function branchAt(t: number) {
        const bend = -Math.sin(t * Math.PI) * length * 0.12 + t * lean;
        return direction.clone().multiplyScalar(0.055 + length * t)
          .addScaledVector(side, sweep * t * t).setY(y + bend);
      }

      // The side shoots overlap along the branch, thinning towards its tip.
      const shoots = Math.max(4, Math.round(4 + length * 2.7));
      for (let j = 0; j < shoots; j++) {
        const t = 0.16 + j / shoots * 0.75;
        const root = branchAt(t);
        const span = (0.14 + length * 0.17) * (1 - t * 0.68);
        for (const sign of [-1, 1]) {
          const tip = branchAt(Math.min(1, t + between(0.11, 0.24)));
          tip.addScaledVector(side, sign * span * between(0.65, 1.4));
          tip.y += between(-0.09, 0.14);
          shoot(root, tip, between(0.12, 0.23) * (1 - height * 0.46));
          if (t > 0.36 && t < 0.84 && random() < 0.13) {
            const driftEnd = root.clone().lerp(tip, between(0.65, 0.95));
            drift(root, driftEnd, span * between(0.34, 0.72), between(0.039, 0.083));
          }
        }
      }

      const tip = branchAt(1);
      shoot(branchAt(0.75), tip, 0.16 - height * 0.06);
      if (height < 0.91) tips.push(tip);
      if (random() < 0.61) {
        drift(branchAt(between(0.28, 0.54)), branchAt(between(0.72, 0.96)),
          between(0.11, 0.21) * (1 - height * 0.57), between(0.055, 0.105) * (1 - height * 0.42));
      }
    }
  }
  shoot(new Vector3(0, 6.58, 0), new Vector3(0.025, 7.1, 0.01), 0.14);

  const foliageGeometry = new BufferGeometry();
  foliageGeometry.setAttribute('position', new Float32BufferAttribute(leaves, 3));
  foliageGeometry.setAttribute('color', new Float32BufferAttribute(leafColors, 3));
  foliageGeometry.computeVertexNormals();
  const foliage = new Mesh(foliageGeometry, new MeshStandardNodeMaterial({
    vertexColors: true, side: DoubleSide, roughness: 0.96,
  }));
  foliage.name = 'Fir needles';
  foliage.castShadow = true;

  const snowGeometry = new BufferGeometry();
  snowGeometry.setAttribute('position', new Float32BufferAttribute(snow, 3));
  snowGeometry.setIndex(snowFaces);
  snowGeometry.computeVertexNormals();
  const branchSnow = new Mesh(snowGeometry, new MeshStandardNodeMaterial({
    color: new Color('#dce8ef'), roughness: 0.94,
  }));
  branchSnow.name = 'Bough snow';
  group.add(foliage, branchSnow);
  return tips;
}
