import {
  AdditiveBlending, CatmullRomCurve3, Group, InstancedBufferAttribute, Mesh,
  MeshBasicNodeMaterial, PointsNodeMaterial, RingGeometry, Sprite, TubeGeometry, Vector3,
  type UniformNode,
} from 'three/webgpu';
import { color, instancedBufferAttribute, mix, sin, uniform, uv, vec2 } from 'three/tsl';
import { crownBase, crownHeight, crownRadius, goldClimaxTime } from './particleTree';
import { mulberry32 } from './textures';

type Time = UniformNode<'float'>;

export function lightSprites(material: PointsNodeMaterial, count: number) {
  const sprites = new Sprite(material);
  sprites.count = count;
  sprites.frustumCulled = false;
  return sprites;
}

export function warmSprites() {
  return new PointsNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    toneMapped: false, alphaToCoverage: false, alphaTest: 0.002,
  });
}

function makeStream(phase: Time, time: Time, compact: boolean, secondary: boolean) {
  const curve = new CatmullRomCurve3(Array.from({ length: 176 }, (_, index) => {
    const t = index / 175;
    const angle = (t * (secondary ? 2.2 : 2.6) + (secondary ? 0.38 : 0.04)) * Math.PI * 2;
    const ripple = Math.sin(t * Math.PI * 18) * (1 - t) * 0.13;
    const edge = crownRadius(t) + 0.13 + ripple;
    return new Vector3(Math.cos(angle) * edge, crownBase + crownHeight * t + ripple * 0.8, Math.sin(angle) * edge);
  }));

  const head = phase.sub(secondary ? 0.61 : 0.26).div(secondary ? 3.60 : 3.86).smoothstep(0, 1);
  const settled = phase.smoothstep(3.98, goldClimaxTime + 0.38);
  const linePosition = uv().x;
  const lineDistance = head.sub(linePosition);
  const lineVisibility = lineDistance.smoothstep(-0.006, 0.065).mul(phase.smoothstep(0.17, 0.53));
  const lineTip = lineDistance.abs().mul(16).oneMinus().clamp(0, 1).pow(2.2).mul(settled.oneMinus());
  const passingLight = sin(linePosition.mul(31).sub(time.mul(3.05)).add(secondary ? 1.7 : 0))
    .mul(0.5).add(0.5).pow(9);
  const core = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  core.colorNode = mix(color(secondary ? '#ed931f' : '#f8ad31'), color('#fff5bf'), lineTip.mul(0.86).add(passingLight.mul(0.52)).clamp(0, 1));
  core.opacityNode = lineVisibility.mul(lineTip.mul(0.70).add(passingLight.mul(0.24)).add(secondary ? 0.045 : 0.08));
  const group = new Group();
  group.name = secondary ? 'Fine golden trail' : 'Brilliant golden trail';
  group.add(new Mesh(new TubeGeometry(curve, compact ? 168 : 268, secondary ? 0.015 : 0.023, 5, false), core));

  const count = compact ? 220 : 390;
  const samples = new Float32Array(count * 4);
  for (let index = 0; index < count; index++) {
    const t = index / (count - 1);
    const point = curve.getPointAt(t);
    samples.set([point.x, point.y, point.z, t], index * 4);
  }
  const point = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(samples, 4), 'vec4');
  const drift = head.sub(point.w);
  const traveled = drift.smoothstep(-0.031, 0.061).mul(phase.smoothstep(0.19, 0.63));
  const tip = drift.abs().mul(13).oneMinus().clamp(0, 1).pow(2.3).mul(settled.oneMinus());
  const fleck = sin(point.w.mul(39).sub(time.mul(3.3)).add(secondary ? 2 : 0)).mul(0.5).add(0.5).pow(12);
  const halo = warmSprites();
  halo.positionNode = point.xyz;
  halo.sizeNode = vec2(tip.mul(0.52).add(fleck.mul(0.12)).add(secondary ? 0.16 : 0.215));
  halo.colorNode = mix(color('#ee8e18'), color('#ffd874'), tip.mul(0.73).add(fleck.mul(0.34)).clamp(0, 1));
  const soft = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1).pow(3.8);
  halo.opacityNode = soft.mul(traveled).mul(tip.mul(0.61).add(fleck.mul(0.26)).add(secondary ? 0.027 : 0.055));
  group.add(lightSprites(halo, count));
  return group;
}

function makeBoughStars(phase: Time, time: Time, compact: boolean) {
  const random = mulberry32(45576);
  const count = compact ? 44 : 78;
  const positions = new Float32Array(count * 3);
  const strengths = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const tier = Math.floor(i / count * 9);
    const height = tier / 8;
    const angle = i * 2.39996;
    const radius = crownRadius(height) * (0.68 + random() * 0.34);
    positions.set([Math.cos(angle) * radius, crownBase + height * crownHeight + (random() - 0.42) * 0.26, Math.sin(angle) * radius], i * 3);
    strengths.set([0.29 + random() * 0.64, random() * 6.28, random() * 0.94 + 0.54, i % 8 < 3 ? 0.88 : 0], i * 4);
  }
  const position = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(positions, 3), 'vec3');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(strengths, 4), 'vec4');
  const sparkle = sin(time.mul(style.z).add(style.y)).mul(0.5).add(0.5).pow(4.5);
  const birth = phase.sub(position.y.mul(0.37)).smoothstep(0.53, 1.44);
  const xy = uv().sub(0.5).abs().mul(2).clamp(0, 1);
  const rays = xy.x.oneMinus().pow(3.4).mul(xy.y.mul(13).oneMinus().clamp(0, 1).pow(2.8))
    .add(xy.y.oneMinus().pow(3.4).mul(xy.x.mul(13).oneMinus().clamp(0, 1).pow(2.8)));
  const diagonal = xy.x.sub(xy.y).abs().mul(15).oneMinus().clamp(0, 1).mul(xy.length().mul(1.98).oneMinus().clamp(0, 1).pow(2));
  const core = xy.length().mul(4).oneMinus().clamp(0, 1).pow(1.7);
  const material = warmSprites();
  material.positionNode = position;
  const jewel = mix(color('#92dbff'), color('#ffc6ee'), sin(style.y).mul(0.5).add(0.5));
  material.colorNode = mix(color('#fff2be'), jewel, style.w);
  material.sizeNode = vec2(style.x.mul(sparkle.mul(0.48).add(0.64)));
  material.opacityNode = rays.mul(1.02).add(core.mul(1.23)).add(diagonal.mul(0.72)).mul(sparkle.mul(0.88).add(0.31)).mul(birth);
  return lightSprites(material, count);
}

export function createGoldEffects(compact: boolean, reducedMotion: boolean) {
  const group = new Group();
  const phase = uniform(0);
  const time = uniform(0);
  group.add(makeStream(phase, time, compact, false), makeStream(phase, time, compact, true), makeBoughStars(phase, time, compact));
  if (reducedMotion) return { group, update(formation: number) { phase.value = formation; } };

  const rings = [0, 0.16, 0.33].map((delay, index) => {
    const material = new MeshBasicNodeMaterial({
      color: index % 2 === 0 ? '#ffd684' : '#f9a43b', opacity: 0, transparent: true,
      depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    });
    const ring = new Mesh(new RingGeometry(0.980, 1, 144), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.028 + index * 0.004;
    ring.visible = false;
    group.add(ring);
    return { ring, material, delay, index };
  });

  return {
    group,
    update(formation: number, seconds: number) {
      phase.value = formation;
      time.value = seconds;
      const climax = formation - goldClimaxTime;
      for (const { ring, material, delay, index } of rings) {
        const age = (climax - delay + 0.03) / 1.06;
        ring.visible = age > 0 && age < 1;
        if (!ring.visible) continue;
        const reach = 1 - (1 - age) ** 1.65;
        ring.scale.setScalar(0.48 + reach * (5.5 - index * 0.24));
        material.opacity = Math.sin(Math.PI * age) ** 1.14 * (0.81 - index * 0.135);
      }
    },
  };
}
