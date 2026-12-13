import {
  AdditiveBlending,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Scene,
  Sprite,
  SpriteNodeMaterial,
  Vector3,
} from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { SceneController, ViewportContext } from '@/engine/three/ThreeWebGPUViewport';
import {
  buildCabin,
  buildChristmasTree,
  buildForest,
  buildGift,
  buildLantern,
  buildMountains,
  buildTerrain,
  heightAt,
} from './geometry';
import {
  createAurora,
  createFxClock,
  createIcePond,
  createSmoke,
  createSnowfall,
  createStars,
} from './fx';
import {
  makeLightBloomTexture,
  makeSoftCircleTexture,
  makeStarFlareTexture,
  makeWindowTexture,
  makeWoodTexture,
} from './textures';

export interface SnowyEveHandle extends SceneController {
  resetView: () => void;
}

export function createSnowyChristmasScene(ctx: ViewportContext): SnowyEveHandle {
  const { renderer, bag } = ctx;
  const compact = ctx.width < 760;
  const scene = new Scene();
  scene.background = new Color('#060e22');
  scene.fog = new FogExp2('#12263e', 0.019);

  const camera = new PerspectiveCamera(36, ctx.width / ctx.height, 0.2, 400);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  /* ————— Lighting: cool moonlight, warm practicals ————— */
  const moon = new DirectionalLight('#96c8ff', 1.68);
  moon.position.set(-8, 14, -7);
  moon.castShadow = true;
  moon.shadow.mapSize.setScalar(compact ? 1024 : 1536);
  moon.shadow.camera.left = -13;
  moon.shadow.camera.right = 13;
  moon.shadow.camera.top = 13;
  moon.shadow.camera.bottom = -13;
  moon.shadow.camera.near = 1;
  moon.shadow.camera.far = 90;
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.018;
  scene.add(moon);
  scene.add(new HemisphereLight('#a8bce2', '#483128', 0.62));
  const snowFill = new DirectionalLight('#7fa8fa', 0.54);
  snowFill.position.set(-6, 4, 8);
  scene.add(snowFill);
  const treeKey = new PointLight('#ffbf78', 57, 13, 2);
  treeKey.position.set(3.7, 4.4, 4.2);
  scene.add(treeKey);

  /* ————— World assembly ————— */
  scene.add(buildTerrain());

  const clock = createFxClock();
  const softDot = makeSoftCircleTexture();
  const glow = makeLightBloomTexture();
  const tree = buildChristmasTree(glow, clock);
  scene.add(tree.group);

  const cabin = buildCabin(makeWoodTexture(), makeWindowTexture());
  cabin.group.position.set(-4.75, heightAt(-4.75, -5.0), -5.0);
  cabin.group.rotation.y = 0.55;
  scene.add(cabin.group);
  cabin.group.updateMatrixWorld(true);
  const chimneyTop = cabin.chimneyLocal.clone().applyMatrix4(cabin.group.matrixWorld);

  const lanternGlow = new SpriteNodeMaterial({
    map: glow, color: new Color('#ffb86d'), transparent: true, depthWrite: false,
    blending: AdditiveBlending, opacity: 0.63,
  });
  for (const [x, z, scale] of [
    [3.6, 6.7, 0.94],
    [-3.7, 7.3, 0.89],
    [-2.2, 4.4, 0.58],
  ]) {
    const lantern = buildLantern();
    lantern.position.set(x, heightAt(x, z), z);
    lantern.scale.setScalar(scale);
    const halo = new Sprite(lanternGlow);
    halo.position.set(x, lantern.position.y + 1.59 * scale, z + 0.06);
    halo.scale.setScalar(1.56 * scale);
    scene.add(lantern, halo);
  }

  const giftSpecs: Array<[number, number, number, string]> = [
    [-0.9, 1.6, 0.67, '#a02b39'],
    [0.93, 1.15, 0.57, '#236455'],
    [0.17, 2.02, 0.43, '#c69a52'],
  ];
  for (const [x, z, size, tint] of giftSpecs) {
    const gift = buildGift(size, tint);
    gift.position.set(x, heightAt(x, z), z);
    gift.rotation.y = heightAt(x, z * 3.1) * 8;
    scene.add(gift);
  }

  scene.add(buildForest());
  scene.add(buildMountains());

  /* ————— FX ————— */
  const starGlowMaterial = new SpriteNodeMaterial({
    map: glow,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  starGlowMaterial.color = new Color('#ffd9a0');
  starGlowMaterial.opacity = 0.72;
  const starGlow = new Sprite(starGlowMaterial);
  starGlow.position.set(0, 7.4, 0);
  starGlow.scale.setScalar(2.7);
  const flareMaterial = new SpriteNodeMaterial({
    map: makeStarFlareTexture(), color: new Color('#ffd999'),
    transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.58,
  });
  const flare = new Sprite(flareMaterial);
  flare.position.copy(starGlow.position);
  flare.position.z += 0.22;
  flare.scale.setScalar(2.44);
  scene.add(starGlow, flare);
  scene.add(createSnowfall(clock, softDot, compact ? 2900 : 5100));
  scene.add(createSnowfall(clock, glow, compact ? 112 : 235, true));
  scene.add(createStars(clock, softDot));
  scene.add(createAurora(clock));
  scene.add(createAurora(clock, true));
  scene.add(createIcePond(false));
  const smoke = createSmoke(chimneyTop, softDot);
  scene.add(smoke.group);

  /* ————— Framing for the single winter scene ————— */
  const controls = new OrbitControls(camera, ctx.canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.35;
  controls.zoomSpeed = 0.5;
  controls.minAzimuthAngle = -0.55;
  controls.maxAzimuthAngle = 0.95;
  controls.minPolarAngle = 1.04;
  controls.maxPolarAngle = 1.68;
  controls.enablePan = false;
  controls.addEventListener('change', ctx.invalidate);
  bag.onDispose(() => controls.dispose());

  const approachDuration = 2.7;
  let approachTime = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? approachDuration : 0;
  const approachOffset = new Vector3(-1.9, 0.53, 2.85);
  const cameraHome = new Vector3();
  const stopApproach = () => { approachTime = approachDuration; };
  controls.addEventListener('start', stopApproach);

  function applyApproach() {
    const amount = (1 - approachTime / approachDuration) ** 3;
    camera.position.copy(cameraHome).addScaledVector(approachOffset, amount);
  }

  function setFraming() {
    controls.enableDamping = false;
    controls.update();
    const aspect = camera.aspect;
    if (aspect < 0.85) {
      camera.fov = 44;
      const distance = Math.max(16.6, 7.05 / (2 * Math.tan(camera.fov * Math.PI / 360) * aspect));
      cameraHome.set(1.6, 2.55, distance);
      controls.target.set(-0.11, 4.03, 0);
      controls.minDistance = distance * 0.94;
      controls.maxDistance = distance * 1.3;
    } else {
      camera.fov = 35;
      cameraHome.set(3.4, 2.55, 15.9);
      controls.target.set(-1.25 * Math.min(1.15, aspect / 1.55), 3.72, 0);
      controls.minDistance = 14.5;
      controls.maxDistance = 24;
    }
    applyApproach();
    camera.updateProjectionMatrix();
    controls.update();
    controls.enableDamping = true;
    ctx.invalidate();
  }
  setFraming();

  return {
    scene,
    camera,
    resetView() {
      stopApproach();
      setFraming();
    },
    update(dt, elapsed) {
      if (approachTime < approachDuration) {
        approachTime = Math.min(approachDuration, approachTime + dt);
        applyApproach();
      }
      clock.time.value = elapsed;
      smoke.update(elapsed + 1);
      tree.star.rotation.y = Math.sin(elapsed * 0.4) * 0.3;
      flareMaterial.opacity = 0.56 + Math.sin(elapsed * 1.6) * 0.068;
      controls.update();
    },
    resize: setFraming,
  };
}
