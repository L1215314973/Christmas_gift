import {
  AdditiveBlending, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicNodeMaterial, PerspectiveCamera,
  PlaneGeometry, PointLight, RingGeometry, Scene, Sprite, SpriteNodeMaterial, SRGBColorSpace, TextureLoader, Vector3,
  type Group, type Texture,
} from 'three/webgpu';
import { color, mix, positionWorld, screenUV, sin, texture, uniform, vec2 } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SceneController, ViewportContext } from '@/engine/three/ThreeWebGPUViewport';
import { disposeObject } from '@/engine/three/dispose';
import type { GiftId, OpeningStage, SceneTarget } from '@/features/gifts/giftConfig';
import { createCrestFlares, createCrystalFloor, createCrystalPrelude, createStarOrbits } from './crystalStage';
import { createGiftOpening } from './giftOpening';
import { createGoldAtmosphere, goldOpeningDuration } from './goldAtmosphere';
import { createOpeningBlooms, formationFireworksEnd } from './goldBursts';
import { createGoldEffects } from './goldEffects';
import { createGoldInteraction, type GoldInteractionState } from './goldInteraction';
import { createHangingGifts } from './hangingGifts';
import { createIceChristmasArt } from './iceTree';
import { createParticleTree, goldClimaxTime, goldFormationDuration } from './particleTree';
import { makeLightBloomTexture, makeStarFlareTexture } from './textures';
import obsidianSky from './obsidian-sky.webp?inline';

export interface GoldChristmasHandle extends SceneController {
  resetView: () => void;
  replay: () => void;
  skipOpening: () => void;
  setInteraction: (state: GoldInteractionState) => void;
  openGift: (id: GiftId) => void;
}

const goldSequenceDuration = goldOpeningDuration + goldFormationDuration;
const goldSequenceEnd = goldOpeningDuration + Math.max(goldFormationDuration, formationFireworksEnd);

function ease(value: number) {
  const unit = Math.min(1, Math.max(0, value));
  return unit * unit * (3 - 2 * unit);
}

interface GoldSceneEvents {
  onFormed: (formed: boolean) => void;
  onTarget: (target: SceneTarget) => void;
  onStage: (stage: OpeningStage) => void;
  onOpened: (gift: GiftId) => void;
}

function addGoldTreeLights(scene: Scene, tree: Group, glow: Texture, flareTexture: Texture, compact: boolean) {
  const backdropMaterial = new SpriteNodeMaterial({
    map: glow, color: '#9f611f', opacity: 0.30, transparent: true, depthWrite: false,
    blending: AdditiveBlending, toneMapped: false,
  });
  const backdrop = new Sprite(backdropMaterial);
  backdrop.position.set(0, 3.9, -5.8);
  backdrop.scale.set(13.6, 11.4, 1);
  scene.add(backdrop);
  const starGlowMaterial = new SpriteNodeMaterial({
    map: glow, color: '#ffb441', opacity: 0, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  const starGlow = new Sprite(starGlowMaterial);
  starGlow.position.set(0, 7.03, -0.12);
  starGlow.scale.setScalar(2.65);
  const crestFlares = createCrestFlares(compact, flareTexture);
  const flareMaterial = new SpriteNodeMaterial({
    map: flareTexture, color: '#ffebbc', opacity: 0, transparent: true, depthWrite: false,
    blending: AdditiveBlending, toneMapped: false,
  });
  const flare = new Sprite(flareMaterial);
  flare.position.set(0, 7.03, 0.19);
  flare.scale.setScalar(2.6);
  tree.add(starGlow, flare, crestFlares.group);
  return {
    update(formation: number, elapsed: number, reducedMotion: boolean, starEnergy: number, peak: number) {
      crestFlares.update(formation, elapsed, reducedMotion);
      starGlowMaterial.opacity = starEnergy * (0.37 + 0.47 * peak);
      starGlow.scale.setScalar(2.16 + peak * 1.79);
      flareMaterial.opacity = starEnergy * (0.44 + 0.55 * peak);
      flare.scale.setScalar(2.40 + peak * 2.05);
      backdropMaterial.opacity = 0.09 + 0.20 * starEnergy + 0.15 * peak;
    },
  };
}

function addIceBackground(scene: Scene, camera: PerspectiveCamera, ctx: ViewportContext) {
  let sky: Texture | undefined;
  let disposed = false;

  function resize() {
    if (!sky || camera.aspect <= 0) return;
    const image = sky.image as HTMLImageElement;
    const aspectRatio = camera.aspect / (image.naturalWidth / image.naturalHeight);
    const width = Math.min(1, aspectRatio);
    const height = Math.min(1, 1 / aspectRatio);
    sky.repeat.set(width, height);
    sky.offset.set((1 - width) / 2, (1 - height) / 2);
  }

  ctx.bag.onDispose(() => {
    disposed = true;
    scene.backgroundNode?.dispose();
    sky?.dispose();
  });

  void import('./deep-blue-starfield.webp?inline').then(async ({ default: url }) => {
    if (disposed) return;
    const image = await new TextureLoader().loadAsync(url);
    if (disposed) {
      image.dispose();
      return;
    }
    image.colorSpace = SRGBColorSpace;
    sky = image;
    resize();
    const starfield = texture(image, screenUV.flipY());
    starfield.updateMatrix = true;
    const distance = screenUV.sub(0.5).mul(vec2(1.75, 1.0)).length();
    const visibility = distance.smoothstep(0.30, 0.88).mul(0.40).add(0.20);
    scene.backgroundNode = mix(color('#060e20'), starfield.rgb, visibility);
    ctx.invalidate();
  }).catch((error: unknown) => {
    if (!disposed) console.warn('[wonderland] Ice background could not be loaded', error);
  });

  return resize;
}

export function createGoldChristmasScene(ctx: ViewportContext, events: GoldSceneEvents, skip: boolean, theme: 'gold' | 'ice' = 'gold'): GoldChristmasHandle {
  const isIce = theme === 'ice';
  const sequenceEnd = isIce ? goldSequenceDuration : goldSequenceEnd;
  const scene = new Scene();
  scene.background = new Color(isIce ? '#101726' : '#060508');
  if (!isIce) {
    const sky = new TextureLoader().load(obsidianSky, texture => {
      scene.background = texture;
      ctx.invalidate();
    });
    sky.colorSpace = SRGBColorSpace;
    ctx.bag.onDispose(() => sky.dispose());
  }
  const camera = new PerspectiveCamera(35, ctx.width / ctx.height, 0.12, 120);
  const resizeIceBackground = isIce ? addIceBackground(scene, camera, ctx) : undefined;
  const compact = ctx.width < 760;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const glow = makeLightBloomTexture();
  const flareTexture = makeStarFlareTexture();
  const art = isIce
    ? { ice: true as const, ...createIceChristmasArt(compact, glow) }
    : { ice: false as const, ...createParticleTree(compact) };
  const tree = art.ice ? art.tree : art.group;
  const effects = isIce ? null : createGoldEffects(compact, reducedMotion);
  const gifts = createHangingGifts(reducedMotion, isIce);
  const atmosphere = isIce ? null : createGoldAtmosphere(compact, reducedMotion);
  const crystalFloor = isIce ? null : createCrystalFloor(compact);
  const starOrbits = isIce ? null : createStarOrbits(compact);
  if (effects) tree.add(effects.group);
  tree.add(gifts.group);
  if (starOrbits) tree.add(starOrbits.group);
  scene.add(tree);
  if (art.ice) scene.add(art.world);
  if (atmosphere && crystalFloor) scene.add(atmosphere.group, crystalFloor.group);

  const floorEnergy = uniform(0.7);
  const floorMaterial = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  const floorDistance = vec2(positionWorld.x.mul(0.9), positionWorld.z.mul(1.07)).length();
  const pool = floorDistance.div(6.8).oneMinus().clamp(0, 1).pow(2.22);
  const facing = sin(positionWorld.z.mul(1.1).add(0.25)).mul(0.09).add(0.91);
  floorMaterial.colorNode = mix(color(isIce ? '#274780' : '#855022'), color(isIce ? '#558fc1' : '#c17d37'), pool.mul(0.64));
  floorMaterial.opacityNode = pool.mul(floorEnergy).mul(facing).mul(0.47).clamp(0, 1);
  const floor = new Mesh(new PlaneGeometry(17, 17), floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.065;
  floor.renderOrder = -2;
  scene.add(floor);

  const circleMaterial = isIce ? null : new MeshBasicNodeMaterial({
    color: '#b87922', opacity: 0.26, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
  });
  if (circleMaterial) {
    for (const radius of [3.16, 3.53]) {
      const circle = new Mesh(new RingGeometry(radius, radius + 0.012, 128), circleMaterial);
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = -0.045;
      scene.add(circle);
    }
  }
  const prelude = reducedMotion || isIce ? null : createCrystalPrelude(compact, glow);
  const blooms = reducedMotion || isIce ? null : createOpeningBlooms(compact, glow);
  if (prelude) scene.add(prelude.group);
  if (blooms) scene.add(blooms.ring, blooms.fireworks);
  const interaction = createGoldInteraction(ctx, camera, tree, gifts, glow, events.onTarget, isIce);
  const goldLights = isIce ? null : addGoldTreeLights(scene, tree, glow, flareTexture, compact);
  const fill = new DirectionalLight(isIce ? '#e4f4ff' : '#fff7e8', 1.66);
  fill.position.set(-3.4, 6.1, 6.7);
  const rim = new DirectionalLight('#a1c5ff', 0.78);
  rim.position.set(3.8, 5.2, -3.2);
  scene.add(new HemisphereLight('#d0e4ff', isIce ? '#3f527a' : '#7e6460', 0.87), fill, rim);
  const giftLight = new PointLight(isIce ? '#b1deff' : '#ffca73', 12, 7.2, 2);
  giftLight.position.set(0.46, 4.0, 3.7);
  scene.add(giftLight);

  const controls = new OrbitControls(camera, ctx.canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.enablePan = false;
  controls.rotateSpeed = 0.42;
  controls.zoomSpeed = 0.52;
  controls.minAzimuthAngle = -0.70;
  controls.maxAzimuthAngle = 0.74;
  controls.minPolarAngle = 1.16;
  controls.maxPolarAngle = 1.75;
  controls.addEventListener('change', ctx.invalidate);
  ctx.bag.onDispose(() => controls.dispose());

  let formed = reducedMotion || skip;
  controls.enabled = formed;
  let sequence = formed ? sequenceEnd : 0;
  let cameraMove = !formed;
  let opening: ReturnType<typeof createGiftOpening> | null = null;
  let openingTime = 0;
  let openingStage: OpeningStage = 'approach';
  const priorEye = new Vector3();
  const priorFocus = new Vector3();
  const eye = new Vector3();
  const look = new Vector3();
  const home = new Vector3();
  const homeFocus = new Vector3();

  function applyCameraMove() {
    if (art.ice) {
      const moving = art.frameOpening(sequence, camera.position, controls.target, home, homeFocus);
      camera.lookAt(controls.target);
      return moving;
    }
    const formation = sequence - goldOpeningDuration;
    const inward = ease(sequence / goldOpeningDuration);
    const rise = ease(formation / 3.68);
    const pullback = ease((formation - 3.08) / 2.18);
    const azimuth = -0.32 + inward * 0.15 + rise * (camera.aspect < 0.85 ? 0.50 : 0.94);
    const distance = home.z * (0.91 - inward * (camera.aspect < 0.85 ? 0.20 : 0.34)) + rise * 0.44;
    camera.position.set(Math.sin(azimuth) * distance, 2.25 - inward * 1.50 + rise * 1.54, Math.cos(azimuth) * distance);
    camera.position.lerp(home, pullback);
    controls.target.set(0, 2.62 - inward * 1.42 + rise * 4.20, 0).lerp(homeFocus, pullback);
    camera.lookAt(controls.target);
    return formation < 5.26;
  }

  function setFraming() {
    resizeIceBackground?.();
    if (opening) {
      camera.updateProjectionMatrix();
      ctx.invalidate();
      return;
    }
    controls.enableDamping = false;
    controls.update();
    if (camera.aspect < 0.85) {
      camera.fov = 42;
      const span = 6.05;
      const distance = Math.max(15.2, span / (camera.aspect * 2 * Math.tan(camera.fov * Math.PI / 360)));
      home.set(isIce ? 0.42 : 0.86, isIce ? 2.70 : 2.53, distance);
      homeFocus.set(-0.07, isIce ? 3.68 : 4.06, -0.05);
      controls.minDistance = distance * 0.95;
      controls.maxDistance = distance * 1.28;
      tree.scale.set(0.8, 1, 0.86);
    } else {
      camera.fov = 35;
      home.set(isIce ? 0.65 : 2.15, isIce ? 2.90 : 2.64, isIce ? 16.45 : 15.55);
      homeFocus.set(isIce ? 0 : -1.34 * Math.min(1.13, camera.aspect / 1.57), isIce ? 3.47 : 3.62, 0);
      controls.minDistance = 14.9;
      controls.maxDistance = 21.5;
      tree.scale.setScalar(1);
    }
    if (cameraMove) applyCameraMove();
    else {
      camera.position.copy(home);
      controls.target.copy(homeFocus);
      controls.update();
    }
    camera.updateProjectionMatrix();
    controls.enableDamping = true;
    ctx.invalidate();
  }

  setFraming();
  events.onFormed(formed);
  return {
    scene,
    camera,
    resetView() {
      cameraMove = false;
      setFraming();
    },
    replay() {
      if (reducedMotion || opening) return;
      sequence = 0;
      formed = false;
      controls.enabled = false;
      cameraMove = true;
      events.onFormed(false);
      setFraming();
    },
    skipOpening() {
      sequence = sequenceEnd;
      cameraMove = false;
      setFraming();
    },
    setInteraction: interaction.setState,
    openGift(id) {
      const gift = gifts.targets.find(target => target.id === id);
      if (!gift || opening) return;
      cameraMove = false;
      controls.enabled = false;
      priorEye.copy(camera.position);
      priorFocus.copy(controls.target);
      openingTime = 0;
      openingStage = 'approach';
      opening = createGiftOpening(id, gift.box.root.getWorldPosition(new Vector3()), reducedMotion,
        glow.clone(), flareTexture.clone(), isIce);
      scene.add(opening.group);
      ctx.invalidate();
    },
    update(dt, elapsed) {
      sequence = Math.min(sequenceEnd, sequence + dt);
      const treeSequence = Math.min(sequence, goldSequenceDuration);
      const formation = treeSequence - goldOpeningDuration;
      if (cameraMove) cameraMove = applyCameraMove();
      if (!formed && sequence >= goldSequenceDuration) {
        formed = true;
        controls.enabled = true;
        events.onFormed(true);
      }
      if (art.ice) art.update(treeSequence, reducedMotion ? 0 : elapsed, camera);
      else art.update(elapsed, formation);
      effects?.update(formation, elapsed);
      atmosphere?.update(elapsed, treeSequence);
      prelude?.update(treeSequence);
      blooms?.update(treeSequence, opening || sequence >= sequenceEnd ? formationFireworksEnd : sequence - goldOpeningDuration, camera);
      crystalFloor?.update(formation, reducedMotion ? 0 : elapsed);
      starOrbits?.update(formation, reducedMotion ? 0 : elapsed);
      gifts.update(formation, elapsed, opening?.id ?? null, dt);
      interaction.update(dt, formed);
      const starEnergy = Math.min(1, Math.max(0, (formation - 3.66) / 0.83));
      const peak = reducedMotion ? 0 : Math.exp(-(((formation - goldClimaxTime) / 0.235) ** 2));
      const arrival = reducedMotion ? 0 : Math.exp(-(((treeSequence - goldOpeningDuration + 0.02) / 0.20) ** 2));
      goldLights?.update(formation, elapsed, reducedMotion, starEnergy, peak);
      const growth = Math.max(0, formation) / goldFormationDuration;
      if (circleMaterial) circleMaterial.opacity = 0.12 + 0.21 * growth + 0.19 * peak + 0.31 * arrival;
      floorEnergy.value = 0.21 + 0.62 * growth + 0.26 * peak + 0.41 * arrival;
      giftLight.intensity = 2 + starEnergy * 21 + 11 * peak;
      if (opening) {
        openingTime += dt;
        const { stage, approach, done } = opening.update(openingTime);
        const horizontalSlope = camera.aspect * Math.tan(camera.fov * Math.PI / 360);
        const distance = Math.max(5.8, 1.45 / horizontalSlope);
        eye.set(0.38, 5.12, 5 + distance);
        camera.position.lerpVectors(priorEye, eye, approach);
        camera.lookAt(look.lerpVectors(priorFocus, opening.focus, approach));
        if (stage !== openingStage) {
          openingStage = stage;
          events.onStage(stage);
        }
        if (done) {
          const gift = opening.id;
          scene.remove(opening.group);
          disposeObject(opening.group);
          opening = null;
          controls.enabled = true;
          setFraming();
          events.onOpened(gift);
        }
      } else if (!cameraMove) controls.update();
    },
    resize: setFraming,
  };
}
