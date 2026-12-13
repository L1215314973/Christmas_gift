import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  Points,
  PointsNodeMaterial,
  RingGeometry,
  Sprite,
  SpriteNodeMaterial,
  Vector3,
} from 'three/webgpu';
import type { Texture } from 'three/webgpu';
import {
  attribute,
  color,
  cos,
  mix,
  mx_noise_float,
  normalView,
  pointUV,
  positionLocal,
  positionWorld,
  reflector,
  sin,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl';
import { mulberry32 } from './textures';

const createTimeUniform = () => uniform(0);
export interface FxClock {
  /** Simulated seconds, driven by the viewport (pauses with the scene). */
  time: ReturnType<typeof createTimeUniform>;
}
export const createFxClock = (): FxClock => ({ time: createTimeUniform() });

/* ————— Snowfall: vertex-animated points on the WebGL2 backend ————— */

export function createSnowfall(clock: FxClock, softDot: Texture, count: number, foreground = false) {
  const rng = mulberry32(foreground ? 1225 : 1224);
  const area = foreground ? 19 : 46;
  const height = foreground ? 9 : 26;
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    seeds[i * 4] = (rng() - 0.5) * area;
    seeds[i * 4 + 1] = rng() * height;
    seeds[i * 4 + 2] = foreground ? 5 + rng() * 9 : (rng() - 0.5) * area;
    seeds[i * 4 + 3] = 0.55 + rng() * 1.15; // fall speed, m/s
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 4));

  // attribute() is untyped for custom attributes; assert the vec4 swizzle shape.
  const seed = attribute('aSeed', 'vec4') as unknown as ReturnType<typeof vec4>;
  const t = clock.time;
  const material = new PointsNodeMaterial({ transparent: true, depthWrite: false });
  material.size = foreground ? 0.19 : 0.082;
  material.sizeAttenuation = true;
  material.colorNode = color('#e8f1ff');
  material.opacityNode = texture(softDot, pointUV).a.mul(foreground ? 0.47 : 0.83);
  // Double mod keeps y positive on both GLSL and WGSL remainder semantics.
  const y = seed.y.sub(t.mul(seed.w)).mod(height).add(height).mod(height);
  const x = seed.x.add(sin(t.mul(0.35).add(seed.y)).mul(1.1));
  const z = seed.z.add(sin(t.mul(0.27).add(seed.x)).mul(0.9));
  material.positionNode = vec3(x, y, z);

  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/* ————— Stars on a distant dome ————— */

export function createStars(clock: FxClock, softDot: Texture, count = 650) {
  const rng = mulberry32(77);
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(1 - rng() * 0.92); // upper hemisphere
    const r = 150;
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r + 4;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const material = new PointsNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  material.size = 1.9;
  material.sizeAttenuation = false;
  material.fog = false;
  material.colorNode = color('#cfe0ff');
  const twinkle = sin(clock.time.mul(1.4).add(positionLocal.x.mul(13.7))).mul(0.28).add(0.75);
  material.opacityNode = texture(softDot, pointUV).a.mul(twinkle);
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/* ————— Aurora ribbons ————— */

export function createAurora(clock: FxClock, rear = false) {
  const t = clock.time.mul(0.3).add(rear ? 2.9 : 0);
  const u = uv().x.clamp(0, 1);
  const v = uv().y.clamp(0, 1);
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    alphaTest: 0.002,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  });
  material.fog = false;
  material.positionNode = positionLocal.add(
    vec3(0,
      sin(u.mul(5.5).add(t)).mul(7.2).add(sin(u.mul(13).sub(t)).mul(2.7)),
      cos(u.mul(9.4).add(t)).mul(10),
    ),
  );
  const hue = v.mul(1.08).add(sin(u.mul(6).add(t)).mul(0.24)).clamp(0, 1);
  material.colorNode = mix(color(rear ? '#12a3cb' : '#2ffbd0'), color('#9479ff'), hue);
  // Fine vertical rays rise from a luminous hem and dissipate towards the top.
  const folds = cos(u.mul(225).add(sin(u.mul(35).add(t)).mul(3)).add(v.mul(1.8))).mul(0.22).add(0.78);
  const rays = sin(u.mul(530).add(cos(u.mul(68).sub(t)).mul(2.8))).mul(0.19).add(0.81);
  const hem = v.mul(9).clamp(0, 1);
  const falloff = v.oneMinus().pow(2.4).mul(v.smoothstep(0.78, 0.99).oneMinus());
  const edge = sin(u.mul(Math.PI)).clamp(0, 1).pow(1.35);
  const wave = sin(u.mul(9).sub(t)).mul(0.22).add(0.78);
  material.opacityNode = folds.mul(rays).mul(hem).mul(falloff).mul(edge).mul(wave).mul(rear ? 0.48 : 0.88);

  const mesh = new Mesh(new PlaneGeometry(rear ? 140 : 171, rear ? 27 : 32, 128, 8), material);
  mesh.position.set(rear ? -34 : 8, rear ? 41 : 33, rear ? -134 : -100);
  mesh.rotation.z = rear ? -0.13 : 0.09;
  mesh.frustumCulled = false;
  return mesh;
}

/* ————— Frozen pond with real planar reflection ————— */

export function createIcePond(useReflection = true) {
  const group = new Group();
  const material = new MeshBasicNodeMaterial();
  if (useReflection) {
    const reflection = reflector({ resolutionScale: 0.5, bounces: false });
    const fresnel = normalView.z.abs().oneMinus().clamp(0, 1).pow(2.2).mul(0.72).add(0.2);
    const tint = mix(
      color('#0d1c2c'),
      color('#1c3247'),
      mx_noise_float(positionWorld.mul(1.4)).mul(0.5).add(0.5),
    );
    const cracks = mx_noise_float(positionWorld.mul(2.2)).abs().oneMinus().clamp(0, 1).pow(40).mul(0.035);
    material.colorNode = mix(tint, reflection.rgb.mul(color('#9fb6cc')), fresnel).add(cracks);
  } else {
    // Reflection-free fallback for backends where planar capture is unreliable.
    material.colorNode = mix(
      color('#101f30'),
      color('#22394f'),
      mx_noise_float(positionWorld.mul(1.4)).mul(0.5).add(0.5),
    );
  }

  const ice = new Mesh(new CircleGeometry(3.6, 48), material);
  ice.rotation.x = -Math.PI / 2;
  ice.position.set(7.5, 0.03, 2.0);
  group.add(ice);

  const rim = new Mesh(
    new RingGeometry(3.55, 4.0, 48),
    new MeshStandardNodeMaterial({ color: new Color('#aebfd4'), roughness: 0.95 }),
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(7.5, 0.035, 2.0);
  group.add(rim);
  return group;
}

/* ————— Chimney smoke: a dozen sprites with individual lifecycles ————— */

export function createSmoke(origin: Vector3, softDot: Texture) {
  const group = new Group();
  const puffs: Array<{ sprite: Sprite; material: SpriteNodeMaterial; offset: number }> = [];
  for (let i = 0; i < 12; i++) {
    const material = new SpriteNodeMaterial({ map: softDot, transparent: true, depthWrite: false });
    material.color = new Color('#8e9aae');
    const sprite = new Sprite(material);
    group.add(sprite);
    puffs.push({ sprite, material, offset: i / 12 });
  }
  const update = (elapsed: number) => {
    for (const puff of puffs) {
      const life = (elapsed * 0.2 + puff.offset) % 1;
      puff.sprite.position.set(
        origin.x + Math.sin(life * 3 + puff.offset * 9) * 0.25 + life * 1.4,
        origin.y + life * 4.4,
        origin.z + life * 0.5,
      );
      const scale = 0.45 + life * 1.5;
      puff.sprite.scale.set(scale, scale, 1);
      puff.material.opacity = Math.sin(life * Math.PI) * 0.12;
    }
  };
  return { group, update };
}
