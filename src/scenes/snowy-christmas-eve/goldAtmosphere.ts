import {
  AdditiveBlending, CatmullRomCurve3, Group, InstancedBufferAttribute,
  Mesh, MeshBasicNodeMaterial, TubeGeometry, Vector3, type UniformNode,
} from 'three/webgpu';
import { color, instancedBufferAttribute, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { lightSprites, warmSprites } from './goldEffects';
import { mulberry32 } from './textures';

export const goldOpeningDuration = 1.42;

function createSkyParticles(compact: boolean, time: UniformNode<'float'>, opening: UniformNode<'float'>) {
  const count = compact ? 780 : 1580;
  const random = mulberry32(76045);
  const samples = new Float32Array(count * 4);
  const styleData = new Float32Array(count * 4);
  for (let index = 0; index < count; index++) {
    const depth = random();
    let x = (random() - 0.5) * 57;
    let y = 1.4 + random() * 20;
    let z = -15 - random() * 35;
    let size = 0.12 + random() ** 2 * 0.28;
    let brightness = 0.35 + random() * 0.5;

    if (depth < 0.55) {
      y = 4.1 + Math.sin(x * 0.118) * 2.8 + x * 0.087 + (random() - 0.5) * 7;
      z = -8.2 - random() * 24;
    } else if (depth > 0.90) {
      x = (random() < 0.5 ? -1 : 1) * (3.0 + random() * 12);
      y = 0.85 + random() * 8.7;
      z = 3.4 + random() * 8.6;
      size = 0.16 + random() ** 2 * 0.71;
      brightness = 0.105 + random() * 0.26;
    }
    samples.set([x, y, z, brightness], index * 4);
    styleData.set([random() * Math.PI * 2, size, random() * 0.82 + 0.31, random()], index * 4);
  }

  const point = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(samples, 4), 'vec4');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(styleData, 4), 'vec4');
  const drift = time.mul(style.z);
  const twinkle = sin(drift.add(style.x)).mul(0.34).add(0.66);
  const openingSweep = opening.smoothstep(0, 0.36).mul(opening.smoothstep(0.73, 1.26).oneMinus());
  const material = warmSprites();
  material.positionNode = point.xyz.add(vec3(
    sin(drift.mul(0.48).add(style.x)).mul(0.56),
    sin(drift.mul(0.7).add(style.x.mul(1.41))).mul(0.34),
    sin(drift.mul(0.29).sub(style.x)).mul(0.36),
  ));
  material.sizeNode = vec2(style.y.mul(twinkle.mul(0.18).add(0.91)));
  const starlight = mix(color('#7695cf'), color('#e8e7ff'), style.w);
  const warmDust = mix(color('#ba732b'), color('#ffe7b6'), style.w);
  material.colorNode = mix(starlight, warmDust, style.w.smoothstep(0.57, 0.91).mul(0.57).add(openingSweep.mul(0.20)));
  const falloff = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1);
  const glow = falloff.pow(2.45).mul(0.82).add(falloff.pow(6).mul(0.29));
  material.opacityNode = glow.mul(point.w).mul(twinkle).mul(openingSweep.mul(0.48).add(0.88));
  const sky = lightSprites(material, count);
  sky.name = 'Distant stars and warm foreground bokeh';
  return sky;
}

function createNearSnow(compact: boolean, time: UniformNode<'float'>) {
  const count = compact ? 69 : 118;
  const random = mulberry32(81950);
  const positions = new Float32Array(count * 4);
  const styles = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions.set([(random() - 0.5) * 26, random(), 1.8 + random() * 7.5, random() * Math.PI * 2], i * 4);
    styles.set([0.018 + random() * 0.031, 0.041 + random() * 0.10, 0.18 + random() * 0.33], i * 3);
  }
  const point = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(positions, 4), 'vec4');
  const style = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(styles, 3), 'vec3');
  const t = point.y.sub(time.mul(style.x)).fract();
  const drift = sin(time.mul(0.73).add(point.w)).mul(0.53);
  const material = warmSprites();
  material.positionNode = vec3(point.x.add(drift), t.mul(14.5).add(0.08), point.z);
  material.sizeNode = vec2(style.y);
  material.colorNode = mix(color('#92b9f2'), color('#e9f4ff'), style.z);
  const core = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1).pow(2.85);
  const fade = t.smoothstep(0, 0.09).mul(t.smoothstep(0.92, 1).oneMinus());
  material.opacityNode = core.mul(fade).mul(style.z);
  const snow = lightSprites(material, count);
  snow.name = 'Silver-blue foreground snow';
  return snow;
}

function createOpeningComet(opening: UniformNode<'float'>, compact: boolean, side: number) {
  const curve = new CatmullRomCurve3(side > 0 ? [
    new Vector3(6.8, 7.6, -0.7), new Vector3(3.1, 6.75, 2.15), new Vector3(-1.87, 5.45, 3.25),
    new Vector3(-3.15, 2.64, 2.1), new Vector3(0.06, 0.13, 0.26),
  ] : [
    new Vector3(-7.3, 5.43, 1.0), new Vector3(-4.34, 6.72, 4.05), new Vector3(0.73, 5.85, 4.28),
    new Vector3(3.4, 2.55, 1.25), new Vector3(-0.08, 0.12, 0.32),
  ]);
  const delay = side > 0 ? 0.17 : 0.02;
  const head = opening.sub(delay).div(side > 0 ? 1.10 : 1.19).clamp(0, 1).pow(1.16);
  const energy = opening.smoothstep(delay, delay + 0.16).mul(opening.smoothstep(1.13, goldOpeningDuration + 0.10).oneMinus()).mul(0.36);
  const behind = head.sub(uv().x);
  const body = behind.smoothstep(-0.009, 0.012).mul(behind.smoothstep(0.055, 0.43).oneMinus());
  const tip = behind.abs().mul(18).oneMinus().clamp(0, 1).pow(2.3);
  const wire = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  wire.colorNode = mix(color(side > 0 ? '#e99532' : '#ffba51'), color('#fff1bc'), tip);
  wire.opacityNode = body.mul(energy).mul(tip.mul(0.65).add(0.36));
  const group = new Group();
  group.name = side > 0 ? 'Opening comet from right' : 'Opening comet from left';
  group.add(new Mesh(new TubeGeometry(curve, compact ? 148 : 216, side > 0 ? 0.018 : 0.026, 5, false), wire));

  const random = mulberry32(side > 0 ? 9762 : 3174);
  const count = compact ? 220 : 425;
  const positions = new Float32Array(count * 4);
  const sizes = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    const t = (index + random()) / count;
    const point = curve.getPointAt(t);
    const radius = 0.02 + random() ** 2 * 0.42;
    const angle = random() * Math.PI * 2;
    positions.set([point.x + Math.cos(angle) * radius, point.y + Math.sin(angle) * radius, point.z + (random() - 0.5) * radius, t], index * 4);
    sizes.set([0.09 + random() ** 1.6 * 0.29, random()], index * 2);
  }
  const sample = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(positions, 4), 'vec4');
  const style = instancedBufferAttribute<'vec2'>(new InstancedBufferAttribute(sizes, 2), 'vec2');
  const age = head.sub(sample.w);
  const train = age.smoothstep(-0.025, 0.048).mul(age.smoothstep(0.12, 0.66).oneMinus());
  const core = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1).pow(2.3);
  const material = warmSprites();
  material.positionNode = sample.xyz;
  material.sizeNode = vec2(style.x.mul(age.abs().mul(7).oneMinus().clamp(0, 1).add(0.55)));
  material.colorNode = mix(color('#d88124'), color('#ffe19b'), style.y);
  material.opacityNode = core.mul(train).mul(energy).mul(style.y.mul(0.47).add(0.42));
  group.add(lightSprites(material, count));
  return group;
}

export function createGoldAtmosphere(compact: boolean, reducedMotion: boolean) {
  const atmosphere = new Group();
  const time = uniform(0);
  const opening = uniform(reducedMotion ? goldOpeningDuration + 0.1 : 0);
  atmosphere.add(createSkyParticles(compact, time, opening), createNearSnow(compact, time));
  const comets = new Group();
  if (!reducedMotion) {
    comets.add(createOpeningComet(opening, compact, -1), createOpeningComet(opening, compact, 1));
    atmosphere.add(comets);
  }
  return {
    group: atmosphere,
    update(elapsed: number, sequence: number) {
      time.value = reducedMotion ? 0 : elapsed;
      opening.value = sequence;
      comets.visible = sequence < goldOpeningDuration + 0.10;
    },
  };
}
