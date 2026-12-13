import {
  AdditiveBlending, Color, Group, InstancedBufferAttribute, Sprite, SpriteNodeMaterial, Vector2, Vector3,
  type PerspectiveCamera, type Texture,
} from 'three/webgpu';
import { color, instancedBufferAttribute, mix, screenDPR, sin, uniform, uv, vec2, vec3, viewportSize } from 'three/tsl';
import { lightSprites, warmSprites } from './goldEffects';
import { goldClimaxTime } from './particleTree';
import { mulberry32 } from './textures';

const ringBloomTime = 1.10;
export const formationFireworksEnd = goldClimaxTime + 2.45;
const champagne = new Color('#ffd478');
const pearl = new Color('#fff2d5');
const roseGold = new Color('#ffbea9');
const jewels = [new Color('#ff91d8'), new Color('#8adaff'), new Color('#c6a1ff')];

function createRingSparks(compact: boolean) {
  const columns = compact ? 72 : 144;
  const rows = 100;
  const count = columns * rows;
  const rand = mulberry32(82563);
  const targets = new Float32Array(count * 3);
  const settings = new Float32Array(count * 4);
  const tones = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const x = ((i % columns + rand()) / columns - 0.5) * 2.30;
    const y = ((Math.floor(i / columns) + rand()) / rows - 0.5) * 2.42;
    targets.set([x, y, 8.5 + rand() * 14], i * 3);
    const hue = rand();
    const tint = hue < 0.43 ? champagne : hue < 0.69 ? pearl : jewels[i % jewels.length];
    const sparkle = rand();
    const lag = rand() * 0.20;
    const life = 0.90 + rand() * 0.40;
    const diameter = 2.05 + rand() * 2.15 + sparkle ** 8 * 1.42;
    settings.set([lag, life, diameter, 0.71 + sparkle * 0.54], i * 4);
    tones.set([tint.r, tint.g, tint.b], i * 3);
  }

  const target = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(targets, 3), 'vec3');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(settings, 4), 'vec4');
  const tint = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(tones, 3), 'vec3');
  const origin = uniform(new Vector3());
  const viewSlope = uniform(new Vector2());
  const seconds = uniform(-1);
  const age = seconds.sub(style.x);
  const t = age.clamp(0, 1.44);
  const flight = t.mul(-4.4).exp().oneMinus().add(t.mul(0.19));
  const life = t.div(style.y);
  const fade = age.smoothstep(0, 0.05).mul(life.smoothstep(0.50, 1).oneMinus());
  const shimmer = sin(t.mul(15.6).add(target.dot(vec3(6.2, 8.7, 12.3)))).mul(0.5).add(0.5);
  const launchDepth = origin.z.negate().max(0.12);
  const launch = origin.xy.div(viewSlope.mul(launchDepth));
  const screenPosition = mix(launch, target.xy, flight);
  const depth = mix(launchDepth, target.z, flight.min(1));
  const position = vec2(screenPosition.x, screenPosition.y.sub(t.mul(t).mul(0.08))).mul(viewSlope).mul(depth);

  const material = warmSprites();
  // Cap spark size in screen space as the opening camera passes through the wave.
  material.sizeAttenuation = false;
  material.positionNode = vec3(position, depth.negate());
  const screenScale = viewportSize.y.div(screenDPR).div(900).clamp(0.84, 1.30);
  material.sizeNode = vec2(style.z.mul(screenScale).mul(shimmer.mul(0.27).add(0.83)).mul(life.clamp(0, 1).mul(-0.28).add(1)));
  material.colorNode = mix(tint, color('#fff7df'), shimmer.mul(0.25));
  const xy = uv().sub(0.5).abs().mul(2);
  const radius = xy.length();
  const core = radius.smoothstep(0.14, 0.82).oneMinus().pow(1.36);
  const glint = xy.x.min(xy.y).mul(10).oneMinus().clamp(0, 1).mul(radius.oneMinus().clamp(0, 1)).mul(0.20);
  material.opacityNode = core.add(glint).mul(fade).mul(style.w).mul(shimmer.mul(0.39).add(0.69));
  const sparks = lightSprites(material, count);
  sparks.name = 'Full-screen sparks from the ring ignition';
  return {
    sparks,
    update(age: number, camera: PerspectiveCamera, ignition: Vector3) {
      seconds.value = age;
      camera.updateMatrixWorld();
      const slope = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
      viewSlope.value.set(slope * camera.aspect, slope);
      origin.value.copy(ignition).applyMatrix4(camera.matrixWorldInverse);
      sparks.position.copy(camera.position);
      sparks.quaternion.copy(camera.quaternion);
    },
  };
}

function createFormationFireworks(compact: boolean, glow: Texture) {
  const group = new Group();
  group.name = 'Formation fireworks';
  group.visible = false;

  const bursts = [
    { x: compact ? -1.86 : -4.60, y: 7.16, z: -3.2, radius: compact ? 1.43 : 2.20, delay: 0, tint: champagne },
    { x: compact ? 2.01 : 3.40, y: 6.76, z: -3.8, radius: compact ? 1.31 : 1.96, delay: 0.14, tint: jewels[1] },
    { x: compact ? -2.31 : -6.48, y: 4.29, z: -4.2, radius: compact ? 1.33 : 2.13, delay: 0.28, tint: roseGold },
    { x: compact ? 1.58 : 1.97, y: 8.04, z: -5.1, radius: compact ? 1.02 : 1.36, delay: 0.37, tint: roseGold },
    { x: compact ? 2.48 : 4.64, y: 4.01, z: -4.5, radius: compact ? 1.32 : 2.03, delay: 0.48, tint: champagne },
    { x: compact ? -2.13 : -7.35, y: compact ? 8.74 : 6.57, z: -5.5, radius: compact ? 0.91 : 1.39, delay: 0.63, tint: pearl },
  ];
  const rays = compact ? 48 : 66;
  const droplets = 9;
  const count = bursts.length * rays * droplets;
  const starts = new Float32Array(count * 3);
  const flights = new Float32Array(count * 3);
  const settings = new Float32Array(count * 4);
  const tones = new Float32Array(count * 3);
  const rand = mulberry32(367482);
  let index = 0;

  const flashes = bursts.map(({ x, y, z, radius, delay, tint }) => {
    const flash = new Sprite(new SpriteNodeMaterial({
      map: glow, color: tint, transparent: true, depthWrite: false,
      blending: AdditiveBlending, toneMapped: false, opacity: 0,
    }));
    flash.position.set(x, y, z);
    group.add(flash);

    for (let ray = 0; ray < rays; ray++) {
      const angle = (ray + rand() * 0.76) / rays * Math.PI * 2;
      const reach = radius * (0.51 + rand() * 0.55);
      const depth = (rand() - 0.5) * reach * 0.96;
      const delayVariation = rand() * 0.041;
      const life = 1.28 + rand() * 0.24;
      const diameter = 0.088 + rand() * 0.062;
      const tone = rand() < 0.24 ? pearl : tint;
      for (let drop = 0; drop < droplets; drop++, index++) {
        const tail = drop / (droplets - 1);
        starts.set([x, y, z], index * 3);
        flights.set([Math.cos(angle) * reach, Math.sin(angle) * reach, depth], index * 3);
        settings.set([delay + delayVariation + tail * 0.20, life, diameter * (1 - tail * 0.55), 1 - tail * 0.60], index * 4);
        tones.set([tone.r, tone.g, tone.b], index * 3);
      }
    }
    return { flash, radius, delay };
  });

  const origin = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(starts, 3), 'vec3');
  const direction = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(flights, 3), 'vec3');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(settings, 4), 'vec4');
  const tint = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(tones, 3), 'vec3');
  const seconds = uniform(-1);
  const age = seconds.sub(style.x);
  const t = age.max(0);
  const progress = t.div(style.y);
  const spread = t.mul(-4.3).exp().oneMinus().add(t.mul(0.19));
  const position = origin.add(direction.mul(spread));
  const flicker = sin(t.mul(26).add(direction.dot(vec3(15.1, 19.4, 22.0)))).mul(0.18).add(0.82);
  const fade = age.smoothstep(0, 0.035).mul(progress.smoothstep(0.51, 1).oneMinus());

  const material = warmSprites();
  material.positionNode = vec3(position.x, position.y.sub(t.mul(t).mul(0.56)), position.z);
  material.sizeNode = vec2(style.z.mul(progress.clamp(0, 1).mul(-0.35).add(1)));
  material.colorNode = mix(tint, color('#fff7df'), progress.smoothstep(0.08, 0.62).oneMinus().mul(0.34));
  const disk = uv().sub(0.5).length().mul(2).oneMinus().clamp(0, 1);
  material.opacityNode = disk.pow(1.42).mul(2.18).mul(fade).mul(style.w).mul(flicker);
  group.add(lightSprites(material, count));

  return {
    group,
    update(formation: number) {
      const time = formation - goldClimaxTime;
      group.visible = time >= 0 && formation < formationFireworksEnd;
      if (!group.visible) return;
      seconds.value = time;
      for (const { flash, radius, delay } of flashes) {
        const age = time - delay;
        flash.visible = age >= 0 && age < 0.23;
        const intensity = Math.exp(-(((age - 0.045) / 0.064) ** 2));
        flash.material.opacity = intensity * 0.81;
        flash.scale.setScalar(radius * (0.42 + intensity * 0.43));
      }
    },
  };
}

export function createOpeningBlooms(compact: boolean, glow: Texture) {
  const ring = new Group();
  const ringBloom = createRingSparks(compact);
  const fireworks = createFormationFireworks(compact, glow);
  ring.add(ringBloom.sparks);

  const heatMaterial = new SpriteNodeMaterial({
    map: glow, color: '#ffe4a1', transparent: true, depthWrite: false,
    blending: AdditiveBlending, toneMapped: false, opacity: 0,
  });
  const groundLight = new Sprite(heatMaterial);
  groundLight.position.set(0, 0.27, 0.75);
  const ignition = new Sprite(heatMaterial.clone());
  ignition.material.color.set('#fff6e1');
  ignition.position.set(0, 1.14, 0.75);
  ring.add(groundLight, ignition);

  ring.visible = false;

  return {
    ring, fireworks: fireworks.group,
    update(sequence: number, formation: number, camera: PerspectiveCamera) {
      const ringAge = sequence - ringBloomTime;
      ring.visible = ringAge >= 0 && ringAge < 1.52;
      if (ring.visible) {
        ringBloom.update(ringAge, camera, ignition.position);
        groundLight.material.opacity = Math.exp(-(((ringAge - 0.22) / 0.19) ** 2)) * 0.87;
        groundLight.scale.set(2.2 + ringAge * 12.3, 0.66 + ringAge * 2.6, 1);
        ignition.material.opacity = Math.exp(-(((ringAge - 0.15) / 0.14) ** 2)) * 1.16;
        ignition.scale.set(2.38 + ringAge * 4.3, 2.04 + ringAge * 3.45, 1);
      }

      fireworks.update(formation);
    },
  };
}
