import {
  AdditiveBlending, ConeGeometry, Group, Mesh, MeshBasicNodeMaterial, Raycaster, SphereGeometry,
  Sprite, SpriteNodeMaterial, Vector2, type PerspectiveCamera, type Texture, type Object3D,
} from 'three/webgpu';
import type { ViewportContext } from '@/engine/three/ThreeWebGPUViewport';
import type { GiftId, SceneTarget } from '@/features/gifts/giftConfig';
import type { createHangingGifts } from './hangingGifts';

export interface GoldInteractionState {
  enabled: boolean;
  locked: GiftId | null;
  selected: GiftId | null;
}

export function createGoldInteraction(
  ctx: ViewportContext, camera: PerspectiveCamera, tree: Group, gifts: ReturnType<typeof createHangingGifts>,
  texture: Texture, onTarget: (id: SceneTarget) => void, ice = false,
) {
  const material = new MeshBasicNodeMaterial({ visible: false });
  const targetGroup = new Group();
  targetGroup.visible = false;
  tree.add(targetGroup);
  const core = new Mesh(new ConeGeometry(2.47, 5.9, 32), material);
  core.position.y = 3.16;
  targetGroup.add(core);
  const star = new Mesh(new SphereGeometry(0.50, 12, 8), material);
  star.position.set(0, 7.03, 0.28);
  targetGroup.add(star);
  const ornamentMaterial = new SpriteNodeMaterial({
    map: texture, color: ice ? '#b9e6ff' : '#ffd88b', opacity: 0.69, depthWrite: false,
    transparent: true, blending: AdditiveBlending, toneMapped: false,
  });
  const ornamentPositions = [[-0.74, 4.24, 1.36], [0.81, 2.55, 2.13], [-0.98, 1.8, 2.07]];
  const ornaments = ornamentPositions.map(([x, y, z]) => {
    const ornament = new Mesh(new SphereGeometry(0.22, 8, 6), material);
    ornament.position.set(x, y, z);
    const sprite = new Sprite(ornamentMaterial);
    sprite.scale.setScalar(0.54);
    ornament.add(sprite);
    targetGroup.add(ornament);
    return ornament;
  });
  const flash = new Sprite(ornamentMaterial.clone());
  flash.material.opacity = 0;
  targetGroup.add(flash);

  const ray = new Raycaster();
  const cursor = new Vector2();
  const canvas = ctx.canvas;
  const pointers = new Set<number>();
  let down: { x: number; y: number; id: number } | null = null;
  let state: GoldInteractionState = { enabled: false, locked: null, selected: null };
  let targetVisible = false;
  let pulse = 0;
  let hovered: SceneTarget | null = null;

  function hit(event: PointerEvent): { id: SceneTarget; anchor: Object3D } | undefined {
    if (!state.enabled) return;
    const bounds = canvas.getBoundingClientRect();
    cursor.set(2 * (event.clientX - bounds.left) / bounds.width - 1, 1 - 2 * (event.clientY - bounds.top) / bounds.height);
    ray.setFromCamera(cursor, camera);
    if (ray.intersectObject(star, false).length) return { id: 'star', anchor: star };
    for (const { id, suspension, box } of gifts.targets) {
      if (suspension.visible && (!state.locked || id === state.locked) && ray.intersectObject(box.root).length) {
        return { id, anchor: suspension };
      }
    }
    const ornament = ray.intersectObjects(ornaments, false)[0];
    if (ornament) return { id: 'ornament', anchor: ornament.object };
    if (ray.intersectObject(core, false).length) return { id: 'tree', anchor: core };
  }

  function pointerDown(event: PointerEvent) {
    pointers.add(event.pointerId);
    down = pointers.size === 1 && event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  }
  function pointerMove(event: PointerEvent) {
    if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) down = null;
    if (!pointers.size && event.pointerType === 'mouse') {
      const next = hit(event)?.id ?? null;
      if (hovered !== next) {
        hovered = next;
        canvas.style.cursor = next ? 'pointer' : '';
        ctx.invalidate();
      }
    }
  }
  function pointerCancel(event: PointerEvent) {
    pointers.delete(event.pointerId);
    down = null;
    hovered = null;
    canvas.style.cursor = '';
    ctx.invalidate();
  }
  function pointerUp(event: PointerEvent) {
    const click = down?.id === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 8;
    pointerCancel(event);
    if (!click) return;
    const target = hit(event);
    if (!target) return;
    flash.position.copy(target.anchor.position);
    flash.position.z += target.id === 'tree' ? 1.9 : 0.16;
    pulse = 1;
    onTarget(target.id);
    ctx.invalidate();
  }
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerCancel);
  canvas.addEventListener('pointerleave', pointerCancel);
  ctx.bag.onDispose(() => {
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', pointerCancel);
    canvas.removeEventListener('pointerleave', pointerCancel);
    canvas.style.cursor = '';
  });

  return {
    setState(next: GoldInteractionState) {
      state = next;
      if (!state.enabled) {
        hovered = null;
        canvas.style.cursor = '';
      }
      gifts.setChoice(state.locked, state.selected);
      ctx.invalidate();
    },
    update(dt: number, formed: boolean) {
      if (formed !== targetVisible) {
        targetVisible = formed;
        targetGroup.visible = formed;
      }
      gifts.setHovered(hovered);
      ornamentMaterial.opacity = hovered === 'ornament' ? 1 : 0.69;
      pulse = Math.max(0, pulse - dt * 1.45);
      flash.material.opacity = pulse * 0.84;
      flash.scale.setScalar(1.50 - pulse * 0.97);
    },
  };
}
