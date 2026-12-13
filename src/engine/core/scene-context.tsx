import { createContext, useContext } from 'react';
import type { GiftId, OpeningStage, SceneTarget } from '@/features/gifts/giftConfig';

export type RenderBackend = 'webgpu' | 'webgl2';
export type SceneVariant = 'snow' | 'gold' | 'ice';

export interface SceneRuntime {
  paused: boolean;
  muted: boolean;
  variant: SceneVariant;
  resetToken: number;
  replayToken: number;
  skipOpeningToken: number;
  giftInteraction: { enabled: boolean; locked: GiftId | null; selected: GiftId | null };
  openingGift: GiftId | null;
  onTarget: (target: SceneTarget) => void;
  onOpenStage: (stage: OpeningStage) => void;
  onOpened: (gift: GiftId) => void;
  setFormed: (formed: boolean) => void;
  setBackend: (backend: RenderBackend) => void;
  setReady: () => void;
  reportError: (message: string) => void;
}

export const SceneRuntimeContext = createContext<SceneRuntime | null>(null);

export function useSceneRuntime() {
  const runtime = useContext(SceneRuntimeContext);
  if (!runtime) throw new Error('useSceneRuntime must be used inside SceneShell');
  return runtime;
}
