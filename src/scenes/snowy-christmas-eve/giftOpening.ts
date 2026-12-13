import {
  AdditiveBlending, Group, PointLight, Sprite, SpriteNodeMaterial, Vector3, type Texture,
} from 'three/webgpu';
import type { GiftId, OpeningStage } from '@/features/gifts/giftConfig';
import { buildGiftPackage, giftAppearance } from './hangingGifts';

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

export function createGiftOpening(id: GiftId, from: Vector3, reducedMotion: boolean, glowTexture: Texture, starTexture: Texture, ice = false) {
  const group = new Group();
  group.name = 'Gift opening';
  const { root, lid, lidRibbon, bodyRibbon, size } = buildGiftPackage(id, ice);
  const { burst } = giftAppearance(id, ice);
  group.add(root);
  const destination = new Vector3(0, 3.3, 5);
  const focus = new Vector3(0.1, 4.31, 5);
  const light = new PointLight(ice ? '#c8eaff' : '#ffdf9e', 10, 7.5, 2);
  light.position.set(-1.1, 5.65, 8);
  group.add(light);

  const glow = new Sprite(new SpriteNodeMaterial({
    map: glowTexture, color: ice ? '#9fdaff' : '#ffc56a', blending: AdditiveBlending,
    depthWrite: false, transparent: true, toneMapped: false, opacity: 0,
  }));
  glow.position.y = size * 0.65;
  const accent = new Sprite(glow.material.clone());
  accent.material.color.set(burst);
  accent.position.set(0, size * 0.72, 0.08);
  root.add(glow, accent);
  const sparkMaterial = new SpriteNodeMaterial({
    map: starTexture, color: ice ? '#def3ff' : '#ffe4a9', blending: AdditiveBlending,
    depthWrite: false, transparent: true, toneMapped: false, opacity: 0,
  });
  const accentSpark = sparkMaterial.clone();
  accentSpark.color.set(burst);
  const sparkCount = reducedMotion ? 9 : 32;
  const sparks = Array.from({ length: sparkCount }, (_, i) => new Sprite(i % 3 === 0 ? sparkMaterial : accentSpark));
  root.add(...sparks);

  return {
    id, group, focus,
    update(time: number) {
      const pace = reducedMotion ? 2.45 : 1;
      const t = time * pace;
      const approach = smooth(clamp(t / 0.93));
      const tremor = clamp((t - 0.93) / 0.64);
      const shake = reducedMotion ? 0 : Math.sin(tremor * Math.PI) * Math.sin(tremor * 36);
      const ribbon = smooth(clamp((t - 1.57) / 0.52));
      const lift = smooth(clamp((t - 2.09) / 0.64));
      const shine = smooth(clamp((t - 2.73) / 0.42));
      const burst = clamp((t - 3.15) / 1.04);

      root.position.lerpVectors(from, destination, approach);
      root.position.x += shake * 0.064;
      root.rotation.set(shake * 0.10, 0.18 - approach * 0.45, shake * 0.075);
      root.scale.setScalar(1 + approach * 0.93);
      bodyRibbon.position.y = size * (ribbon * 0.36);
      bodyRibbon.scale.setScalar(1 + ribbon * 0.61);
      lidRibbon.position.set(-ribbon * 0.29, ribbon * 0.5, ribbon * 0.08);
      lidRibbon.rotation.z = ribbon * 1.05;
      bodyRibbon.visible = ribbon < 0.96;
      lidRibbon.visible = ribbon < 0.96;
      lid.position.set(lift * 0.39, size * 0.718 + lift * 0.50, -lift * 0.12);
      lid.rotation.set(-lift * 0.42, lift * 0.23, -lift * 0.46);
      const seam = ribbon * (1 - lift);
      glow.material.opacity = seam * 0.26 + shine * (0.66 - burst * 0.28);
      glow.scale.set(seam * size * 1.24 + shine * 1.99, seam * 0.14 + shine * 2.42, 1);
      accent.material.opacity = shine * (0.50 - burst * 0.30);
      accent.scale.set(shine * 1.13, shine * 1.61, 1);
      sparkMaterial.opacity = shine * (1 - burst * 0.81);
      accentSpark.opacity = shine * (0.92 - burst * 0.55);
      sparks.forEach((spark, i) => {
        const angle = i * 2.39996 + burst * 0.95;
        const distance = (0.37 + (i % 9) * 0.082) * burst ** 0.68 * (reducedMotion ? 0.5 : 1);
        spark.position.set(Math.cos(angle) * distance, 0.4 + distance * (0.21 + (i % 7) * 0.23), Math.sin(angle) * distance);
        spark.scale.setScalar((0.056 + (i % 4) * 0.021) * (1 - burst * 0.28));
      });
      light.intensity = 10 + shine * (8 - burst * 5);

      let stage: OpeningStage = 'approach';
      if (t >= 3.15) stage = 'stars';
      else if (t >= 2.73) stage = 'light';
      else if (t >= 2.09) stage = 'lid';
      else if (t >= 1.57) stage = 'ribbon';
      else if (t >= 0.93) stage = 'shake';
      return { stage, approach, done: t >= 4.19 };
    },
  };
}
