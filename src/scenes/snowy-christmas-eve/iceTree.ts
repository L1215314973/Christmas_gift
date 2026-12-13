import {
  AdditiveBlending, CatmullRomCurve3, Color, CubicBezierCurve3, Group, InstancedBufferAttribute, Mesh,
  MeshBasicNodeMaterial, PlaneGeometry, Sprite, SpriteNodeMaterial, TubeGeometry, Vector2, Vector3,
  type PerspectiveCamera, type Texture, type UniformNode,
} from 'three/webgpu';
import { color, instancedBufferAttribute, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { lightSprites, warmSprites } from './goldEffects';
import { starHeight } from './particleTree';
import { makeSnowflakeTexture, mulberry32 } from './textures';

const tau = 2 * Math.PI;
const iceTones = ['#e9f8ff', '#a5dfff', '#69b4ff', '#477de7'].map(tint => new Color(tint));
const hops = [
  { time: 0, x: -8.38, y: 3.23, z: -3.65, height: 0.17 },
  { time: 0.46, x: -5.62, y: 2.46, z: -2.75, height: 0.86 },
  { time: 1.08, x: -2.04, y: 2.51, z: -1.43, height: 0.97 },
  { time: 1.69, x: 1.72, y: 2.56, z: 0.18, height: 1.01 },
  { time: 2.32, x: 5.74, y: 2.53, z: 1.97, height: 0 },
];
const lastHop = hops[hops.length - 1];
const spiralEntry = 2.10;
const spiralStart = 2.84;
const spiralEnd = 4.58;
const bloomStart = spiralEnd - 0.01;
const treeReveal = spiralEnd + 0.10;
const bloomDuration = 1.45;
const unit = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => value * value * (3 - 2 * value);
const radiusAt = (height: number) => 0.12 + 3.10 * (1 - height) ** 1.18;
type Hop = (typeof hops)[number];

function bouncePoint(start: Hop, stop: Hop, seconds: number, point: Vector3) {
  const t = unit((seconds - start.time) / (stop.time - start.time));
  const arc = 4 * t * (1 - t);
  return point.set(start.x + (stop.x - start.x) * t,
    start.y + (stop.y - start.y) * t + start.height * arc,
    start.z + (stop.z - start.z) * t + 0.29 * arc);
}

function spiralPoint(seconds: number, point: Vector3) {
  const time = unit((seconds - spiralStart) / (spiralEnd - spiralStart));
  const startSpeed = 0.22;
  const progress = time * (startSpeed + time * (3 - 2 * startSpeed + time * (startSpeed - 2)));
  const angle = 0.30 + progress * tau * 3.75;
  const radial = (0.89 + progress * 0.11) * (1 - smooth(unit((progress - 0.88) / 0.12)));
  const radius = radiusAt(progress) * radial;
  return point.set(Math.cos(angle) * radius, 0.68 + (starHeight - 0.68) * progress, Math.sin(angle) * radius + 0.12);
}

function makeSpiralEntry() {
  const rebound = hops[hops.length - 2];
  const from = bouncePoint(rebound, lastHop, spiralEntry, new Vector3());
  const to = spiralPoint(spiralStart, new Vector3());
  const step = 0.0001;
  const handleLength = (spiralStart - spiralEntry) / (3 * step);
  // Match the timed tangents of the bounce and the spiral on either side of the curve.
  const exit = bouncePoint(rebound, lastHop, spiralEntry + step, new Vector3()).sub(from).multiplyScalar(handleLength).add(from);
  const entry = spiralPoint(spiralStart + step, new Vector3()).sub(to).multiplyScalar(-handleLength).add(to);
  return new CubicBezierCurve3(from, exit, entry, to);
}

const entryCurve = makeSpiralEntry();

function starPath(seconds: number, point: Vector3) {
  if (seconds >= spiralStart) return spiralPoint(seconds, point);
  if (seconds >= spiralEntry) return entryCurve.getPoint((seconds - spiralEntry) / (spiralStart - spiralEntry), point);
  const index = Math.max(1, hops.findIndex(hop => seconds < hop.time));
  return bouncePoint(hops[index - 1], hops[index], seconds, point);
}

type PointSample = { x: number; y: number; z: number; size: number; strength: number; tint: Color; birth?: number };

function iceParticles(count: number, seed: number, sample: (random: () => number, i: number) => PointSample) {
  const random = mulberry32(seed);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const settings = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const { x, y, z, size, strength, tint, birth = 0 } = sample(random, i);
    positions.set([x, y, z], i * 3);
    colors.set([tint.r, tint.g, tint.b], i * 3);
    settings.set([size, strength, random() * tau, birth], i * 4);
  }
  const position = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(positions, 3), 'vec3');
  const style = instancedBufferAttribute<'vec4'>(new InstancedBufferAttribute(settings, 4), 'vec4');
  const tint = instancedBufferAttribute<'vec3'>(new InstancedBufferAttribute(colors, 3), 'vec3');
  const material = warmSprites();
  material.positionNode = position;
  material.colorNode = tint;
  material.sizeNode = vec2(style.x);
  const xy = uv().sub(0.5).abs().mul(2);
  const core = xy.length().oneMinus().clamp(0, 1);
  const glow = core.pow(2.1).mul(0.28);
  const stars = xy.x.add(xy.y).oneMinus().clamp(0, 1).pow(1.24);
  const alpha = stars.add(glow).mul(style.y);
  material.opacityNode = alpha;
  return { points: lightSprites(material, count), material, position, style, alpha };
}

function light(texture: Texture, tint: string) {
  return new Sprite(new SpriteNodeMaterial({
    map: texture, color: tint, opacity: 0, depthWrite: false,
    transparent: true, toneMapped: false, blending: AdditiveBlending,
  }));
}

function makeDisk(count: number, seed: number) {
  const intensity = uniform(0);
  const disk = iceParticles(count, seed, (random, index) => {
    const angle = random() * tau;
    const rim = index % 5 < 2;
    const radius = rim ? 0.94 + random() * 0.06 : Math.sqrt(random()) * 0.86;
    return {
      x: Math.cos(angle) * radius, y: random() * 0.06, z: Math.sin(angle) * radius,
      size: rim ? 0.018 + random() * 0.033 : 0.019 + random() * 0.036,
      strength: rim ? 1.08 : 0.19 + random() * 0.7, tint: iceTones[rim ? index % 2 : 1 + index % 3],
    };
  });
  disk.material.opacityNode = disk.alpha.mul(intensity);
  return { points: disk.points, intensity };
}

function createIceImpact(time: number, index: number, compact: boolean, glow: Texture) {
  const disk = makeDisk(compact ? 1120 : 1850, 8431 + index);
  const age = uniform(0);
  const radius = uv().sub(0.5).mul(3.0).length();
  const outside = radius.sub(1.04).abs();
  const inside = radius.sub(age.mul(0.50).add(0.52)).abs();
  const brightRim = outside.smoothstep(0.011, 0.075).oneMinus();
  const innerRim = inside.smoothstep(0.008, 0.053).oneMinus().mul(0.56);
  const blueHalo = outside.smoothstep(0, 0.23).oneMinus().pow(1.4);
  const ringMaterial = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending,
  });
  ringMaterial.colorNode = mix(color('#61bdff'), color('#e9fcff'), brightRim.add(innerRim).clamp(0, 1));
  ringMaterial.opacityNode = brightRim.mul(0.36).add(innerRim.mul(0.31)).add(blueHalo.mul(0.25)).mul(disk.intensity);
  const ring = new Mesh(new PlaneGeometry(3.0, 3.0), ringMaterial);
  ring.rotation.x = -Math.PI / 2;

  const shards = iceParticles(compact ? 170 : 290, 6210 + index, (random, particle) => {
    const angle = random() * tau;
    const radius = 0.52 + random() * 1.16;
    return {
      x: Math.cos(angle) * radius, y: 0.27 + random() ** 1.5 * 1.19, z: Math.sin(angle) * radius,
      size: 0.034 + random() ** 1.3 * 0.105, strength: 0.75 + random() * 0.84,
      tint: iceTones[particle % 3], birth: random() * 0.15,
    };
  });
  const shardAge = age.sub(shards.style.w);
  const t = shardAge.clamp(0, 1);
  const advance = t.mul(-4.1).exp().oneMinus();
  shards.material.positionNode = vec3(shards.position.x.mul(advance),
    shards.position.y.mul(advance).sub(t.mul(t).mul(1.04)), shards.position.z.mul(advance));
  shards.material.opacityNode = shards.alpha.mul(shardAge.smoothstep(0, 0.055)).mul(t.smoothstep(0.31, 0.95).oneMinus());
  const reflection = light(glow, '#70baff');
  reflection.position.y = 0.055;
  reflection.scale.set(2.55, 0.79, 1);
  const surface = new Group();
  surface.add(disk.points, ring, reflection);
  const group = new Group();
  starPath(time, group.position);
  group.rotation.set(0.47, 0, -0.10 + index * 0.045);
  group.add(surface, shards.points);

  return {
    group, intensity: disk.intensity,
    update(progress: number) {
      const ripple = (progress - time) / 0.87;
      group.visible = ripple >= 0 && ripple < 1;
      if (!group.visible) return;
      age.value = ripple;
      const energy = (0.34 + 0.66 * smooth(unit(ripple * 12))) * (1 - ripple) ** 1.22;
      disk.intensity.value = energy * 3.5;
      reflection.material.opacity = energy * 0.72;
      surface.scale.setScalar(0.18 + (compact ? 1.28 : 1.68) * (1 - (1 - ripple) ** 2.3));
    },
  };
}

function alignScreenParticles(points: Sprite, slope: UniformNode<'vec2'>, camera: PerspectiveCamera) {
  const vertical = Math.tan(camera.fov * Math.PI / 360) / camera.zoom;
  slope.value.set(vertical * camera.aspect, vertical);
  points.position.copy(camera.position);
  points.quaternion.copy(camera.quaternion);
}

function createIceSky(compact: boolean, seconds: UniformNode<'float'>) {
  const columns = compact ? 5 : 9;
  const rows = 7;
  const viewSlope = uniform(new Vector2());
  const cameraDrift = uniform(new Vector2());
  const stars = iceParticles(columns * rows, 1708, (random, index) => ({
    x: ((index % columns + random()) / columns - 0.5) * 2.12,
    y: ((Math.floor(index / columns) + random()) / rows - 0.5) * 2.12,
    z: 28 + random() * 28,
    size: 0.0045 + random() ** 2 * 0.0045,
    strength: 0.29 + random() * 0.23,
    tint: iceTones[index % 2],
  }));
  const depth = stars.position.z;
  const parallax = depth.reciprocal().mul(34);
  const phase = seconds.mul(0.23).add(stars.style.z);
  const x = stars.position.x.add(sin(phase).mul(0.020)).sub(cameraDrift.x.mul(parallax));
  const y = stars.position.y.add(sin(phase.mul(1.28)).mul(0.016)).sub(cameraDrift.y.mul(parallax));
  stars.material.positionNode = vec3(x.mul(viewSlope.x).mul(depth), y.mul(viewSlope.y).mul(depth), depth.negate());
  stars.material.sizeNode = vec2(stars.style.x.mul(viewSlope.y).mul(depth).mul(2));

  const radius = uv().sub(0.5).mul(2).length();
  const dot = radius.smoothstep(0.23, 0.78).oneMinus();
  const twinkle = sin(seconds.mul(0.81).add(stars.style.z)).mul(0.18).add(0.79);
  const sideLight = x.abs().smoothstep(0.24, 0.74).mul(0.63).add(0.37);
  stars.material.opacityNode = dot.mul(stars.style.y).mul(twinkle).mul(sideLight);
  stars.points.name = 'Drifting stars over the ice background';

  return {
    points: stars.points,
    update(camera: PerspectiveCamera) {
      alignScreenParticles(stars.points, viewSlope, camera);
      cameraDrift.value.set(camera.position.x * 0.018, (camera.position.y - 2.9) * 0.028);
    },
  };
}

function createScreenBloom(compact: boolean) {
  const age = uniform(0);
  const viewSlope = uniform(new Vector2());
  const origin = uniform(new Vector3());
  const snow = iceParticles(compact ? 3600 : 6100, 95382, (random, index) => ({
    x: (random() - 0.5) * 2.28, y: (random() - 0.5) * 2.28, z: 13.2 + random() * 15.5,
    size: 0.031 + random() ** 2.1 * 0.122, strength: 0.44 + random() * 0.99,
    tint: iceTones[index % 8 < 4 ? 0 : 1 + index % 2], birth: 0.04 + random() * 0.19,
  }));
  const t = age.sub(snow.style.w).max(0);
  const expansion = t.mul(-3.9).exp().oneMinus().mul(1.10);
  const destination = vec3(snow.position.x.mul(viewSlope.x).mul(snow.position.z),
    snow.position.y.mul(viewSlope.y).mul(snow.position.z).sub(t.mul(t).mul(0.31)), snow.position.z.negate());
  const glint = sin(t.mul(17).add(snow.style.z)).mul(0.5).add(0.5);
  snow.material.positionNode = mix(origin, destination, expansion);
  snow.material.sizeNode = vec2(snow.style.x.mul(glint.pow(7).mul(0.66).add(0.84)));
  snow.material.opacityNode = snow.alpha.mul(t.smoothstep(0, 0.12)).mul(t.smoothstep(0.76, 1.64).oneMinus())
    .mul(glint.mul(0.40).add(0.81));
  snow.points.name = 'Wide ice crystals from the tree-top bloom';
  snow.points.visible = false;

  return {
    points: snow.points,
    update(bloomAge: number, camera: PerspectiveCamera) {
      snow.points.visible = bloomAge >= 0 && bloomAge < 1.83;
      if (!snow.points.visible) return;
      age.value = bloomAge;
      camera.updateMatrixWorld();
      alignScreenParticles(snow.points, viewSlope, camera);
      origin.value.set(0, starHeight - 0.14, 0).applyMatrix4(camera.matrixWorldInverse);
    },
  };
}

export function createIceChristmasArt(compact: boolean, glow: Texture) {
  const tree = new Group();
  const world = new Group();
  const sequence = uniform(0);
  const seconds = uniform(0);
  const crownGain = uniform(0);

  const sky = createIceSky(compact, seconds);
  world.add(sky.points);

  const touches = hops.slice(1, -1).map(({ time }, index) => createIceImpact(time, index, compact, glow));
  for (const touch of touches) tree.add(touch.group);

  const trackPoint = new Vector3();
  const trail = iceParticles(compact ? 5800 : 9800, 917, (random, index) => {
    const inFlight = index % 7 < 2;
    const time = inFlight ? random() * spiralStart : spiralStart + random() * (spiralEnd - spiralStart);
    starPath(time, trackPoint);
    const nearTrack = index % 8 < 5;
    const width = nearTrack ? 0.13 : 0.25 + random() ** 1.8 * (inFlight ? 0.18 : 0.63);
    const ribbonOffset = inFlight && nearTrack ? (index % 3 - 1) * 0.092 : 0;
    return {
      x: trackPoint.x + (random() - 0.5) * width,
      y: trackPoint.y + (random() - 0.5) * width + ribbonOffset,
      z: trackPoint.z + (random() - 0.5) * width - ribbonOffset * 0.39, birth: time,
      size: 0.025 + random() ** 1.5 * (nearTrack ? 0.062 : 0.105),
      strength: nearTrack ? 1.05 + random() * 1.04 : 0.51 + random() * 1.12,
      tint: iceTones[nearTrack ? index % 2 : 1 + index % 3],
    };
  });
  const traceAge = sequence.sub(trail.style.w);
  const flightTrace = trail.style.w.smoothstep(spiralStart - 0.20, spiralStart + 0.03);
  const flightFade = traceAge.smoothstep(0.25, 1.07).oneMinus();
  const spiralFade = sequence.smoothstep(bloomStart + 0.28, bloomStart + 1.14).oneMinus();
  const trailGlow = traceAge.smoothstep(0.04, 0.42).oneMinus().mul(0.66).add(0.80);
  const pulse = sin(seconds.mul(9.8).add(trail.style.z)).mul(0.5).add(0.5);
  const drift = traceAge.smoothstep(0.12, 0.94).mul(0.16);
  trail.material.positionNode = vec3(
    trail.position.x.add(sin(trail.style.z).mul(drift)),
    trail.position.y.sub(drift.mul(pulse)),
    trail.position.z,
  );
  trail.material.sizeNode = vec2(trail.style.x.mul(pulse.pow(9).mul(0.55).add(0.94)));
  trail.material.opacityNode = trail.alpha.mul(traceAge.smoothstep(0, 0.055))
    .mul(flightFade.mul(flightTrace.oneMinus()).add(spiralFade.mul(flightTrace))).mul(trailGlow);
  tree.add(trail.points);

  const crown = iceParticles(compact ? 9200 : 17250, 3681, (random, index) => {
    const progress = random() ** 1.24;
    const angle = random() * tau;
    const bough = Math.cos((progress * 8.25 + Math.sin(angle * 5.0) * 0.15 + Math.sin(angle * 7.0) * 0.075) * tau);
    const skirt = (bough * 0.5 + 0.5) ** 2.3;
    const shell = index % 10 < 7 ? 0.73 + random() * 0.26 : Math.sqrt(random()) * 0.79;
    const radius = radiusAt(progress) * (0.87 + skirt * 0.25) * shell;
    return {
      x: Math.cos(angle) * radius, y: 0.69 + progress * 5.92, z: Math.sin(angle) * radius,
      size: 0.029 + random() ** 1.8 * 0.076, strength: 0.36 + random() * 0.85,
      tint: iceTones[index % 17 < 7 ? 0 : 1 + index % 3], birth: treeReveal + (1 - progress) * 0.69 + random() * 0.20,
    };
  });
  const crownAge = sequence.sub(crown.style.w);
  const glimmer = sin(seconds.mul(2.12).add(crown.style.z)).mul(0.5).add(0.5);
  const fill = crownAge.smoothstep(0, 0.51);
  const radialArrival = fill.mul(0.33).add(0.67);
  crown.material.positionNode = vec3(crown.position.x.mul(radialArrival), crown.position.y, crown.position.z.mul(radialArrival));
  crown.material.opacityNode = crown.alpha.mul(glimmer.mul(0.32).add(0.77)).mul(fill);
  crown.material.sizeNode = vec2(crown.style.x.mul(glimmer.pow(8).mul(0.72).add(0.91)));

  const frost = iceParticles(compact ? 3630 : 6300, 20858, (random, index) => {
    const tier = index % 8;
    const rim = (tier + 0.36) / 8.45;
    const angle = random() * tau;
    const edge = Math.sin(angle * 6 + tier * 1.42) * 0.052 + Math.sin(angle * 3.0 + tier) * 0.031;
    const height = unit(rim + (random() - 0.5) * 0.044 + edge * 0.24);
    const radius = radiusAt(rim) * ((0.72 + random() ** 0.64 * 0.40) + edge);
    return {
      x: Math.cos(angle) * radius, y: 0.69 + height * 5.92, z: Math.sin(angle) * radius,
      size: 0.022 + random() ** 1.78 * 0.085, strength: 0.66 + random() * 0.94,
      tint: iceTones[index % 7 < 4 ? 0 : 1 + index % 2], birth: treeReveal + (1 - height) * 0.69 + random() * 0.24,
    };
  });
  const frostAge = sequence.sub(frost.style.w);
  const iceShimmer = sin(seconds.mul(3.1).add(frost.style.z)).mul(0.5).add(0.5);
  frost.material.opacityNode = frost.alpha.mul(frostAge.smoothstep(0, 0.44)).mul(iceShimmer.mul(0.59).add(0.67));

  const ribbons = iceParticles(compact ? 2240 : 4300, 5554, (random, index) => {
    const progress = random();
    const angle = progress * tau * 5.15 + (random() - 0.5) * 0.13;
    const radius = radiusAt(progress) + 0.06 + (random() - 0.5) * 0.17;
    return {
      x: Math.cos(angle) * radius, y: 0.71 + progress * 5.87 + (random() - 0.5) * 0.12,
      z: Math.sin(angle) * radius, size: 0.021 + random() * 0.062,
      strength: 0.54 + random() * 0.9, tint: iceTones[index % 5 < 3 ? 0 : 1],
    };
  });
  const shimmer = sin(seconds.mul(2.7).add(ribbons.position.y.mul(3.1)).add(ribbons.style.z.mul(0.19))).mul(0.28).add(0.88);
  ribbons.material.opacityNode = ribbons.alpha.mul(crownGain).mul(shimmer);
  const strandCurve = new CatmullRomCurve3(Array.from({ length: 176 }, (_, i) => {
    const h = i / 175;
    const angle = h * tau * 5.15;
    const radius = radiusAt(h) + 0.06;
    return new Vector3(Math.cos(angle) * radius, 0.71 + h * 5.87, Math.sin(angle) * radius);
  }));
  const strandMaterial = new MeshBasicNodeMaterial({
    color: '#c6ebff', opacity: 0, transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending,
  });
  const strand = new Mesh(new TubeGeometry(strandCurve, 350, 0.013, 5, false), strandMaterial);
  const strandHalo = new Mesh(new TubeGeometry(strandCurve, 350, 0.032, 5, false), new MeshBasicNodeMaterial({
    color: '#7ccaff', opacity: 0, transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending,
  }));
  tree.add(crown.points, frost.points, ribbons.points, strandHalo, strand);

  const foot = makeDisk(compact ? 1320 : 3100, 7809);
  const orbit = makeDisk(compact ? 1150 : 2450, 2089);
  foot.points.scale.setScalar(3.38);
  orbit.points.scale.setScalar(3.77);
  orbit.points.position.y = -0.042;
  tree.add(foot.points, orbit.points);

  const bloom = iceParticles(compact ? 3950 : 6950, 72894, (random, index) => {
    const angle = random() * tau;
    const ring = index % 7 < 4;
    const radius = ring ? (index % 3 === 0 ? 0.63 : 0.86) + random() * 0.14 : Math.sqrt(random());
    return {
      x: Math.cos(angle) * radius * (compact ? 3.43 : 4.17),
      y: (random() - 0.62) * (ring ? 0.98 : 3.60) + Math.sin(angle) * radius * 0.28,
      z: Math.sin(angle) * radius * (compact ? 2.76 : 3.34),
      size: 0.026 + random() ** 1.54 * 0.135, strength: 0.59 + random() * 1.07, tint: iceTones[index % 3],
    };
  });
  const bloomGain = uniform(0);
  const bloomTwinkle = sin(seconds.mul(19).add(bloom.style.z)).mul(0.5).add(0.5);
  bloom.material.opacityNode = bloom.alpha.mul(bloomGain).mul(bloomTwinkle.mul(0.38).add(0.78));
  bloom.points.position.set(0, starHeight - 0.24, 0);
  tree.add(bloom.points);
  const screenBloom = createScreenBloom(compact);
  world.add(screenBloom.points);

  const halo = light(glow, '#88caff');
  const snowflake = light(makeSnowflakeTexture(), '#ffffff');
  const starCore = light(glow, '#eefaff');
  starCore.position.z = 0.035;
  const star = new Group();
  star.add(halo, snowflake, starCore);
  tree.add(star);

  return {
    tree, world,
    frameOpening(progress: number, eye: Vector3, focus: Vector3, home: Vector3, homeFocus: Vector3) {
      const drift = smooth(unit(progress / lastHop.time));
      const returnTime = unit((progress - 2.24) / 1.08);
      const settle = 1 - returnTime ** 3 * (10 + returnTime * (6 * returnTime - 15));
      const pan = (hops[0].x * (1 - drift) + lastHop.x * drift) * tree.scale.x * (compact ? 0.60 : 0.54) * settle;
      eye.copy(home);
      eye.x += pan * 1.14;
      eye.y += 0.38 * settle;
      eye.z -= (0.48 + drift * 0.50) * settle;
      focus.copy(homeFocus);
      focus.x += pan;
      focus.y += (0.18 + 0.16 * drift) * settle;
      return settle > 0;
    },
    update(progress: number, elapsed: number, camera: PerspectiveCamera) {
      sequence.value = progress;
      seconds.value = elapsed;
      sky.update(camera);
      starPath(progress, star.position);
      const started = smooth(unit(progress / 0.23));
      const arrive = smooth(unit((progress - treeReveal) / 1.12));
      const age = progress - bloomStart;
      const flash = Math.exp(-(((age - 0.20) / 0.23) ** 2));
      snowflake.material.rotation = progress * 1.15 * (1 - arrive);
      snowflake.material.opacity = started * (0.97 + flash * 0.15);
      snowflake.scale.setScalar(1.04 + arrive * 0.11 + flash * 0.33);
      halo.material.opacity = started * (0.20 + flash * 0.69);
      halo.scale.setScalar(1.36 + arrive * 0.42 + flash * 2.15);
      starCore.material.opacity = started * (0.61 + flash * 0.37);
      starCore.scale.setScalar(0.30 + arrive * 0.07 + flash * 0.56);
      for (const impact of touches) impact.update(progress);
      trail.points.visible = progress < bloomStart + 1.14;
      crown.points.visible = frost.points.visible = ribbons.points.visible = foot.points.visible = orbit.points.visible = progress > treeReveal;
      crownGain.value = arrive;
      strand.visible = strandHalo.visible = progress > treeReveal;
      strandMaterial.opacity = arrive * 0.49;
      strandHalo.material.opacity = arrive * 0.12;
      foot.intensity.value = arrive * 0.53;
      orbit.intensity.value = arrive * 0.21;
      bloom.points.visible = age >= 0 && age < bloomDuration;
      if (bloom.points.visible) {
        const expansion = 1 - Math.exp(-age * 4.4);
        bloom.points.scale.set(0.14 + expansion, 0.22 + expansion * 0.9, 0.14 + expansion);
        bloomGain.value = smooth(unit(age / 0.15)) * (1 - smooth(unit((age - 0.40) / (bloomDuration - 0.40)))) * 2.21;
      }
      screenBloom.update(age, camera);
    },
  };
}
