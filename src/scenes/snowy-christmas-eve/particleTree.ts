import { AdditiveBlending, Color, Group, InstancedBufferAttribute, PointsNodeMaterial, Sprite, type UniformNode } from 'three/webgpu';
import { color, cos, instancedBufferAttribute, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { mulberry32 } from './textures';

export const goldClimaxTime = 4.58;
export const goldFormationDuration = 6.10;
export const crownBase = 0.86;
export const crownHeight = 5.52;
export const starHeight = 7.03;

type Crystal = { x: number; y: number; z: number; size: number; delay: number; tint: Color; intensity: number };
type Clock = UniformNode<'float'>;

const amber = new Color('#ce8432');
const gold = new Color('#ffc868');
const champagne = new Color('#ffe5a0');
const pearl = new Color('#fff3d5');
const jewels = ['#f99ed2', '#cbb4ff', '#91ddff', '#9bedcb'].map(tint => new Color(tint));

export function crownRadius(height: number) {
  return 0.17 + 3.22 * Math.max(0, 1 - height) ** 1.36;
}

function crystalLayer(crystals: Crystal[], formation: Clock, time: Clock, seed: number, reflection = false) {
  const random = mulberry32(seed);
  const positions = new Float32Array(crystals.length * 3);
  const settings = new Float32Array(crystals.length * 4);
  const colors = new Float32Array(crystals.length * 3);
  crystals.forEach(({ x, y, z, size, delay, tint, intensity }, i) => {
    positions.set([x, y, z], i * 3);
    settings.set([size, delay, random() * Math.PI * 2, intensity], i * 4);
    colors.set([tint.r, tint.g, tint.b], i * 3);
  });
  const point = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(positions, 3), 'vec3');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(settings, 4), 'vec4');
  const tint = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(colors, 3), 'vec3');

  const age = formation.sub(style.y);
  const arrive = age.smoothstep(0, 0.93);
  const wake = age.smoothstep(0.07, 0.23).mul(age.smoothstep(0.26, 0.91).oneMinus());
  const spin = arrive.oneMinus().mul(point.y.mul(0.22).add(1.66));
  const spread = arrive.mul(0.88).add(0.12).add(wake.mul(0.16));
  const drift = sin(time.mul(1.13).add(style.z)).mul(0.019);
  const x = point.x.mul(cos(spin)).sub(point.z.mul(sin(spin))).mul(spread).add(drift);
  const z = point.z.mul(cos(spin)).add(point.x.mul(sin(spin))).mul(spread);
  const y = point.y.mul(arrive.mul(0.23).add(0.77)).add(drift.mul(0.34));

  const material = new PointsNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    sizeAttenuation: true, alphaToCoverage: false, alphaTest: 0.004,
  });
  material.positionNode = reflection
    ? vec3(x.add(sin(z.mul(2.4).add(time.mul(0.9))).mul(0.13)), y.mul(-0.42).sub(0.08), z)
    : vec3(x, y, z);

  const twinkle = sin(time.mul(1.46).add(style.z)).mul(0.5).add(0.5);
  const sparkle = twinkle.pow(12);
  const drop = formation.sub(goldClimaxTime);
  const waveY = drop.div(1.08).clamp(0, 1).oneMinus().mul(starHeight);
  const wave = waveY.sub(point.y).abs().mul(0.89).oneMinus().clamp(0, 1).pow(3)
    .mul(drop.smoothstep(-0.02, 0.13)).mul(drop.smoothstep(0.84, 1.14).oneMinus());
  material.sizeNode = vec2(style.x.mul(sparkle.mul(0.30).add(wave.mul(0.43)).add(0.91)));
  material.colorNode = mix(tint, color('#fff2c4'), wave.mul(0.52).add(wake.mul(0.18)));

  const offset = uv().sub(0.5).abs().mul(2);
  const facet = offset.x.add(offset.y).mul(0.92).oneMinus().clamp(0, 1).pow(1.12);
  const halo = offset.length().oneMinus().clamp(0, 1).pow(2.0).mul(0.20);
  const live = age.smoothstep(-0.04, 0.24).mul(twinkle.mul(0.24).add(0.76));
  const brightness = wake.mul(0.40).add(wave.mul(0.56)).add(0.99);
  const visibility = reflection ? point.y.smoothstep(0.5, 3.4).oneMinus().mul(0.27) : point.z.mul(0.07).add(0.96).clamp(0.69, 1.12);
  material.opacityNode = facet.add(halo).mul(style.w).mul(live).mul(brightness).mul(visibility);

  const layer = new Sprite(material);
  layer.count = crystals.length;
  layer.frustumCulled = false;
  return layer;
}

function crownCrystals(compact: boolean): Crystal[] {
  const random = mulberry32(817424);
  const result: Crystal[] = [];
  const tiers = 9;
  for (let tier = 0; tier < tiers; tier++) {
    const height = tier / (tiers - 1);
    const branches = Math.round(21 - height * 11);
    const radius = crownRadius(height);
    for (let branch = 0; branch < branches; branch++) {
      const angle = (branch / branches + tier * 0.38197) * Math.PI * 2 + (random() - 0.5) * 0.10;
      const length = radius * (0.90 + random() * 0.18);
      const rootY = crownBase + height * crownHeight + (random() - 0.5) * 0.11;
      const curve = (0.43 + random() * 0.22) * (1 - height * 0.33);
      const count = Math.round((compact ? 115 : 253) * (1 - height * 0.67) + (compact ? 42 : 79));
      for (let i = 0; i < count; i++) {
        const crest = i % 5 < 2;
        const along = 0.08 + random() ** 0.72 * 0.92;
        const direction = angle + along * curve;
        const out = 0.07 + length * along;
        const sag = (0.28 - height * 0.15) * Math.sin(along * Math.PI * 0.87);
        const endLift = (0.25 - height * 0.11) * along ** 4;
        const needle = crest ? 0 : random() ** 0.76;
        const guide = 0.10 + Math.sin(along * Math.PI * 0.88) * 0.36;
        const side = (i % 2 ? -1 : 1) * needle * guide * (1 - height * 0.52) + (random() - 0.5) * 0.071;
        const radial = out + needle * guide * 0.36;
        const y = rootY - sag + endLift - Math.abs(side) * 0.55 + (random() - 0.5) * (crest ? 0.059 : 0.14);
        const roll = random();
        const tint = roll < 0.076 ? jewels[i % jewels.length] : crest
          ? (roll > 0.66 ? pearl : champagne) : (roll > 0.64 ? champagne : roll > 0.24 ? gold : amber);
        const brightness = crest ? 0.72 + along * 0.31 : 0.47 + along * 0.32;
        result.push({
          x: Math.cos(direction) * radial - Math.sin(direction) * side, y,
          z: Math.sin(direction) * radial + Math.cos(direction) * side,
          tint, intensity: brightness, size: 0.031 + random() * 0.060 + (roll < 0.076 ? 0.024 : 0),
          delay: 0.10 + tier * 0.353 + along * 0.19 + random() * 0.29,
        });
      }
    }
  }

  const innerCount = compact ? 4300 : 9100;
  for (let i = 0; i < innerCount; i++) {
    const height = random() ** 1.2;
    const radius = Math.sqrt(random()) * crownRadius(height) * 0.83;
    const angle = random() * Math.PI * 2 + height * 6;
    const y = crownBase + height * crownHeight + (random() - 0.5) * 0.16;
    result.push({
      x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius,
      tint: i % 3 ? amber : gold, intensity: 0.32 + random() * 0.28,
      size: 0.028 + random() * 0.053, delay: 0.11 + height * 2.91 + random() * 0.36,
    });
  }
  return result;
}

function starCrystals(compact: boolean): Crystal[] {
  const random = mulberry32(6143);
  const outline = Array.from({ length: 10 }, (_, i) => {
    const angle = Math.PI * 0.5 + i * Math.PI / 5;
    const radius = i % 2 === 0 ? 0.56 : 0.247;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
  return Array.from({ length: compact ? 590 : 930 }, (_, i) => {
    const a = outline[i % outline.length];
    const b = outline[(i + 1) % outline.length];
    const along = random();
    const width = i % 3 === 0 ? 0.995 : Math.sqrt(random());
    return {
      x: (a.x + (b.x - a.x) * along) * width,
      y: starHeight + (a.y + (b.y - a.y) * along) * width,
      z: (random() - 0.5) * 0.20,
      tint: i % 4 ? pearl : champagne, intensity: 0.74 + random() * 0.27,
      size: 0.035 + random() * 0.069, delay: 3.34 + random() * 0.36,
    };
  });
}

export function createParticleTree(compact: boolean) {
  const group = new Group();
  const phase = uniform(0);
  const time = uniform(0);
  const crystals = crownCrystals(compact);
  const crown = crystalLayer(crystals, phase, time, 3305);
  crown.name = 'Nine tiers of crystal fir boughs';
  const star = crystalLayer(starCrystals(compact), phase, time, 3307);
  star.name = 'Champagne crystal tree-top star';
  const reflection = crystalLayer(crystals.filter(({ y }, i) => i % (compact ? 9 : 7) === 0 && y < 3.48), phase, time, 5531, true);
  reflection.name = 'Soft reflection of the lowest crystal boughs';
  group.add(crown, star, reflection);
  return {
    group,
    update(elapsed: number, formation: number) {
      time.value = elapsed;
      phase.value = formation;
      crown.visible = formation > 0;
      star.visible = formation > 3.27;
      reflection.visible = formation > 0.82;
    },
  };
}
