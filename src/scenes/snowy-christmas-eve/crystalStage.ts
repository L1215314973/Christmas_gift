import { Group, InstancedBufferAttribute, Sprite, SpriteNodeMaterial, type Texture, type UniformNode, AdditiveBlending } from 'three/webgpu';
import { color, instancedBufferAttribute, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { lightSprites, warmSprites } from './goldEffects';
import { crownBase, crownHeight, crownRadius, goldClimaxTime, starHeight } from './particleTree';
import { mulberry32 } from './textures';

type Clock = UniformNode<'float'>;
const tau = Math.PI * 2;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => value * value * (3 - 2 * value);

function orbitBand(count: number, radius: number, width: number, tint: string, gain: Clock, time: Clock, seed: number) {
  const random = mulberry32(seed);
  const samples = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const angle = tau * (i + random()) / count;
    const edge = radius + (random() - 0.5) * width;
    samples.set([Math.cos(angle) * edge, Math.sin(angle) * edge, (random() - 0.5) * width, angle], i * 4);
  }
  const point = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(samples, 4), 'vec4');
  const flash = sin(point.w.mul(5).sub(time.mul(4.4))).mul(0.5).add(0.5).pow(7);
  const material = warmSprites();
  material.positionNode = point.xyz;
  material.sizeNode = vec2(flash.mul(0.088).add(width * 0.63 + 0.026));
  material.colorNode = mix(color(tint), color('#fff3c9'), flash.mul(0.72));
  const facet = uv().sub(0.5).abs().dot(vec2(2)).oneMinus().clamp(0, 1).pow(1.43);
  material.opacityNode = facet.mul(gain).mul(flash.mul(0.45).add(0.68));
  return lightSprites(material, count);
}

export function createCrystalPrelude(compact: boolean, glow: Texture) {
  const group = new Group();
  const gain = uniform(0);
  const time = uniform(0);
  const bands = ['#ffc764', '#ffe8a3', '#a1d8ff'].map((tint, index) => {
    const band = new Group();
    band.add(orbitBand(compact ? 550 : 1050, 1.80 + 0.16 * index, 0.126, tint, gain, time, 7701 + index));
    group.add(band);
    return band;
  });
  const core = new Sprite(new SpriteNodeMaterial({
    map: glow, color: '#ffdd92', transparent: true, depthWrite: false,
    blending: AdditiveBlending, toneMapped: false, opacity: 0,
  }));
  group.add(core);
  return {
    group,
    update(sequence: number) {
      group.visible = sequence < 1.72;
      if (!group.visible) return;
      time.value = sequence;
      const approach = ease(clamp((sequence - 0.63) / 0.72));
      const entrance = ease(clamp(sequence / 0.28));
      gain.value = entrance * (1 - ease(clamp((sequence - 1.18) / 0.25)));
      group.position.set(0, 2.2 + 0.38 * entrance - 2.18 * approach, 0.75);
      const collapse = (0.57 + 0.89 * entrance - approach * 1.32) * (compact ? 0.79 : 1);
      bands.forEach((band, index) => {
        band.scale.setScalar(collapse * (1 + 0.045 * index));
        band.rotation.set(0.23 + index * 0.63 + sequence * 0.53, 0.16 + index * 1.03 - sequence * 1.22, index * 0.76 + sequence * 0.64);
      });
      const impact = Math.exp(-(((sequence - 1.27) / 0.15) ** 2));
      core.scale.setScalar(0.72 + impact * 3.85);
      core.material.opacity = gain.value * 0.43 + impact * 0.76;
    },
  };
}

export function createStarOrbits(compact: boolean) {
  const group = new Group();
  group.position.y = starHeight;
  const time = uniform(0);
  const gain = uniform(0);
  const arms = ['#ffd581', '#fff1be', '#a0d9ff'].map((tint, i) => {
    const arm = new Group();
    arm.add(orbitBand(compact ? 115 : 196, 0.73 + i * 0.063, 0.028, tint, gain, time, 446 + i));
    group.add(arm);
    return arm;
  });
  return {
    group,
    update(formation: number, elapsed: number) {
      group.visible = formation > 3.85;
      time.value = elapsed;
      const arrival = ease(clamp((formation - 3.85) / 0.98));
      gain.value = arrival * (0.64 + 0.32 * Math.exp(-(((formation - goldClimaxTime) / 0.27) ** 2)));
      group.scale.setScalar(0.52 + 0.48 * arrival);
      arms.forEach((arm, i) => {
        arm.rotation.set(0.32 + i * 0.47, (i - 1) * 0.80 + Math.sin(elapsed * 0.39 + i) * 0.22, 0.26 + i * 0.77);
      });
    },
  };
}

export function createCrestFlares(compact: boolean, texture: Texture) {
  const group = new Group();
  const colors = ['#fff1ba', '#ffc86d', '#fff6d8', '#efbbf1', '#a7e3ff', '#fff3c5', '#d8c6ff'];
  const count = compact ? 13 : 20;
  const flares = Array.from({ length: count }, (_, i) => {
    const tier = (i * 5) % 9;
    const height = tier / 8;
    const angle = 0.18 + ((i * 2.39996) % 2.95);
    const radius = crownRadius(height) * (0.77 + (i % 4) * 0.07);
    const sprite = new Sprite(new SpriteNodeMaterial({
      color: colors[i % colors.length], map: texture, transparent: true, depthWrite: false,
      blending: AdditiveBlending, toneMapped: false, opacity: 0,
    }));
    sprite.position.set(Math.cos(angle) * radius, crownBase + height * crownHeight + 0.03, Math.sin(angle) * radius);
    group.add(sprite);
    return { sprite, tier, phase: i * 3.14 / 5, size: 0.29 + (i % 6) * 0.074 };
  });
  return {
    group,
    update(formation: number, elapsed: number, reducedMotion: boolean) {
      for (const { sprite, tier, phase, size } of flares) {
        const birth = ease(clamp((formation - tier * 0.35 - 0.58) / 0.67));
        sprite.visible = birth > 0;
        if (!sprite.visible) continue;
        const twinkle = reducedMotion ? 0.38 : (0.5 + 0.5 * Math.sin(elapsed * 1.28 + phase)) ** 3;
        sprite.material.opacity = birth * (0.40 + twinkle * 0.41);
        sprite.scale.set(size * (1.35 + twinkle * 0.40), size * (0.86 + twinkle * 0.21), 1);
      }
    },
  };
}

export function createCrystalFloor(compact: boolean) {
  const count = compact ? 3400 : 8050;
  const random = mulberry32(22997);
  const samples = new Float32Array(count * 4);
  const styles = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = random() * tau;
    const outline = i % 5 <= 1;
    const distance = outline ? (i % 5 ? 5.15 : 3.78) + (random() - 0.5) * 0.84 : Math.sqrt(random()) * 6.9;
    samples.set([Math.cos(angle) * distance, 0.011 + random() * 0.023, Math.sin(angle) * distance, distance], i * 4);
    styles.set([random(), 0.037 + random() ** 2 * 0.113, outline ? 0.88 : 0.44], i * 3);
  }
  const point = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(samples, 4), 'vec4');
  const style = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(styles, 3), 'vec3');
  const phase = uniform(0);
  const time = uniform(0);
  const wave = sin(point.w.mul(2.35).sub(time.mul(1.67))).mul(0.5).add(0.5).pow(3);
  const distance = phase.mul(5.45).sub(point.w).abs();
  const impact = distance.smoothstep(0.08, 0.74).oneMinus().mul(phase.smoothstep(0.02, 0.16));
  const material = warmSprites();
  material.positionNode = vec3(point.x, point.y.add(wave.mul(0.045)), point.z);
  material.sizeNode = vec2(style.y.mul(impact.mul(0.65).add(1)));
  const duet = mix(color('#88bfe7'), color('#f6ba5c'), style.x.smoothstep(0.17, 0.69));
  material.colorNode = mix(duet, color('#ffedb0'), impact.mul(0.63).add(wave.mul(0.21)));
  const facet = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1).pow(1.58);
  const alive = phase.add(0.33).smoothstep(-0.25, 1.2);
  material.opacityNode = facet.mul(alive).mul(style.z).mul(impact.mul(0.71).add(wave.mul(0.34)).add(0.28));
  const group = lightSprites(material, count);
  group.name = 'Gold and sapphire star field on the floor';
  return {
    group,
    update(formation: number, elapsed: number) {
      phase.value = formation;
      time.value = elapsed;
    },
  };
}
