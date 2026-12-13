import {
  BoxGeometry, CatmullRomCurve3, Group, Mesh, MeshBasicNodeMaterial,
  MeshStandardNodeMaterial, SphereGeometry, TubeGeometry, Vector3,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { giftIds, type GiftId } from '@/features/gifts/giftConfig';
import { goldClimaxTime } from './particleTree';
import { makeGiftWrapTexture, type GiftWrap } from './textures';

const giftPositions = [
  { x: -1.63, y: 2.88, z: 1.28, size: 0.57, drop: 0.43, turn: -0.26 },
  { x: 0.17, y: 1.79, z: 2.25, size: 0.61, drop: 0.33, turn: 0.25 },
  { x: 1.34, y: 3.72, z: 1.03, size: 0.51, drop: 0.44, turn: 0.39 },
];

type GiftAppearance = { paper: string; lid: string; ribbon: string; burst: string; finish: GiftWrap; roughness: number };

const goldGifts = {
  'gift-01': { paper: '#a12843', lid: '#b93652', ribbon: '#f4c870', burst: '#ff7986', finish: 'ribbed', roughness: 0.43 },
  'gift-02': { paper: '#c59a53', lid: '#dfba7b', ribbon: '#fff0d2', burst: '#fff0c6', finish: 'satin', roughness: 0.32 },
  'gift-03': { paper: '#196349', lid: '#26815d', ribbon: '#cda65d', burst: '#71e4bb', finish: 'embossed', roughness: 0.47 },
} satisfies Record<GiftId, GiftAppearance>;

const iceGifts = {
  'gift-01': { paper: '#345ea2', lid: '#5384c4', ribbon: '#d1efff', burst: '#8bcdff', finish: 'ribbed', roughness: 0.43 },
  'gift-02': { paper: '#7babc7', lid: '#a7cfe4', ribbon: '#f2faff', burst: '#e6f7ff', finish: 'satin', roughness: 0.32 },
  'gift-03': { paper: '#7275ab', lid: '#9297ca', ribbon: '#d8eaff', burst: '#c8c7ff', finish: 'embossed', roughness: 0.47 },
} satisfies Record<GiftId, GiftAppearance>;

export function giftAppearance(id: GiftId, ice: boolean): GiftAppearance {
  return (ice ? iceGifts : goldGifts)[id];
}

export function buildGiftPackage(id: GiftId, ice = false) {
  const { size } = giftPositions[giftIds.indexOf(id)];
  const style = giftAppearance(id, ice);
  const root = new Group();
  const lid = new Group();
  const lidRibbon = new Group();
  const bodyRibbon = new Group();
  const wrap = makeGiftWrapTexture(style.finish);
  const paper = new MeshStandardNodeMaterial({ map: wrap, color: style.paper, roughness: style.roughness, metalness: 0.14 });
  const lidPaper = new MeshStandardNodeMaterial({ map: wrap, color: style.lid, roughness: style.roughness - 0.06, metalness: 0.20 });
  const ribbon = new MeshStandardNodeMaterial({
    color: style.ribbon, metalness: id === 'gift-02' ? 0.19 : 0.39, roughness: 0.30,
    emissive: style.ribbon, emissiveIntensity: 0.09,
  });
  const addBlock = (group: Group, material: MeshStandardNodeMaterial, dims: [number, number, number], x: number, y: number, z: number) => {
    const geometry = material.map ? new RoundedBoxGeometry(...dims, 2, material === lidPaper ? 0.028 : 0.013) : new BoxGeometry(...dims);
    const block = new Mesh(geometry, material);
    block.position.set(size * x, size * y, size * z);
    block.scale.setScalar(size);
    group.add(block);
    return block;
  };
  addBlock(root, paper, [1, 0.075, 1], 0, 0.037, 0);
  for (const side of [-1, 1]) {
    addBlock(root, paper, [1, 0.68, 0.055], 0, 0.359, side * 0.4725);
    addBlock(root, paper, [0.055, 0.68, 0.89], side * 0.4725, 0.359, 0);
    addBlock(bodyRibbon, ribbon, [0.135, 0.66, 0.022], 0, 0.335, side * 0.504);
    addBlock(bodyRibbon, ribbon, [0.022, 0.66, 0.135], side * 0.504, 0.335, 0);
    addBlock(lidRibbon, ribbon, [0.138, 0.122, 0.014], 0, 0.003, side * 0.527);
    addBlock(lidRibbon, ribbon, [0.014, 0.122, 0.138], side * 0.527, 0.003, 0);
  }
  for (const side of [-1, 1]) {
    addBlock(root, ribbon, [0.83, 0.009, 0.007], 0, 0.36 + side * 0.246, 0.501);
    addBlock(root, ribbon, [0.009, 0.5, 0.007], side * 0.415, 0.36, 0.501);
  }
  const seal = addBlock(root, ribbon, [0.073, 0.073, 0.008], 0, 0.36, 0.502);
  seal.rotation.z = Math.PI / 4;
  lid.position.y = size * 0.718;
  addBlock(lid, lidPaper, [1.055, 0.12, 1.055], 0, 0, 0);
  addBlock(lidRibbon, ribbon, [1.078, 0.015, 0.137], 0, 0.066, 0);
  addBlock(lidRibbon, ribbon, [0.137, 0.016, 1.078], 0, 0.073, 0);
  const knot = new Mesh(new SphereGeometry(size * 0.048, 12, 8), ribbon);
  knot.position.y = size * 0.095;
  lidRibbon.add(knot);
  for (const side of [-1, 1]) {
    const loop = new CatmullRomCurve3([
      new Vector3(0, size * 0.095, 0),
      new Vector3(side * size * 0.15, size * 0.216, -size * 0.054),
      new Vector3(side * size * 0.23, size * 0.108, 0.01),
      new Vector3(side * size * 0.135, size * 0.075, size * 0.063),
      new Vector3(0, size * 0.095, 0),
    ]);
    lidRibbon.add(new Mesh(new TubeGeometry(loop, 18, size * 0.026, 6, false), ribbon));
  }
  lid.add(lidRibbon);
  root.add(bodyRibbon, lid);
  return { root, lid, lidRibbon, bodyRibbon, size, paper, lidPaper, ribbon };
}

export function createHangingGifts(reducedMotion: boolean, ice = false) {
  const group = new Group();
  group.name = 'Three hanging gifts';
  const thread = new MeshBasicNodeMaterial({ color: ice ? '#c3e7ff' : '#f5bf58', toneMapped: false });
  const targets = giftPositions.map(({ x, y, z, size, drop, turn }, index) => {
    const id = giftIds[index];
    const suspension = new Group();
    suspension.name = id;
    suspension.position.set(x, y, z);
    const inward = new Vector3(-x, 0, -z).normalize().multiplyScalar(0.26);
    const cord = new CatmullRomCurve3([
      new Vector3(inward.x, 0.11, inward.z),
      new Vector3(inward.x * 0.27, -0.012, inward.z * 0.27),
      new Vector3(0.025, -drop * 0.41, 0.024),
      new Vector3(0, -drop, 0),
    ]);
    suspension.add(new Mesh(new TubeGeometry(cord, 18, 0.011, 6, false), thread));
    const box = buildGiftPackage(id, ice);
    box.root.rotation.y = turn;
    box.root.position.y = -drop - size * 0.813;
    suspension.add(box.root);
    group.add(suspension);
    return { id, suspension, box };
  });

  let selection: GiftId | null = null;
  let selectWobble = 0;
  return {
    group, targets,
    setChoice(locked: GiftId | null, selected: GiftId | null) {
      if (selected && selection !== selected) selectWobble = 0.66;
      selection = selected;
      for (const { id, box } of targets) {
        const dimmed = Boolean(locked && locked !== id);
        const style = giftAppearance(id, ice);
        const accent = selected === id ? 0.24 : 0.09;
        box.paper.color.set(style.paper).multiplyScalar(dimmed ? 0.22 : 1);
        box.lidPaper.color.set(style.lid).multiplyScalar(dimmed ? 0.22 : 1);
        box.ribbon.color.set(style.ribbon).multiplyScalar(dimmed ? 0.35 : 1);
        box.ribbon.emissiveIntensity = dimmed ? 0.035 : accent;
      }
    },
    setHovered(target: string | null) {
      for (const { id, box } of targets) box.root.scale.setScalar(!reducedMotion && target === id ? 1.12 : 1);
    },
    update(formation: number, time: number, detached: GiftId | null, dt: number) {
      selectWobble = Math.max(0, selectWobble - dt);
      for (let index = 0; index < targets.length; index++) {
        const { id, suspension } = targets[index];
        const appear = Math.min(1, Math.max(0, (formation - goldClimaxTime + 0.24 - index * 0.1) / 0.40));
        suspension.visible = appear > 0 && detached !== id;
        suspension.scale.setScalar(0.82 + appear * 0.18);
        if (reducedMotion) continue;
        const swing = selection === id ? selectWobble * Math.sin(selectWobble * 39) * 0.28 : 0;
        suspension.rotation.z = Math.sin(time * (1.19 - index * 0.11) + index * 2.1) * 0.064 + swing;
        suspension.rotation.x = Math.sin(time * 0.78 + index * 1.42) * 0.038;
      }
    },
  };
}
