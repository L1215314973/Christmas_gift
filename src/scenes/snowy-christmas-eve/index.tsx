import { useCallback, useEffect, useRef } from 'react';
import ThreeWebGPUViewport, {
  type ViewportContext,
} from '@/engine/three/ThreeWebGPUViewport';
import { useSceneRuntime } from '@/engine/core/scene-context';
import { SoundscapeController } from '@/engine/core/soundscape';
import { createGoldChristmasScene, type GoldChristmasHandle } from './goldScene';
import { createSnowyChristmasScene, type SnowyEveHandle } from './scene';

export default function SnowyChristmasEveScene() {
  const runtime = useSceneRuntime();
  const { variant, setFormed, resetToken, replayToken, skipOpeningToken } = runtime;
  const { giftInteraction, openingGift } = runtime;
  const runtimeRef = useRef(runtime);
  runtimeRef.current = runtime;
  const soundRef = useRef<SoundscapeController | null>(null);
  const handleRef = useRef<SnowyEveHandle | GoldChristmasHandle | null>(null);
  const setup = useCallback((ctx: ViewportContext) => {
    if (variant !== 'snow') {
      const gold = createGoldChristmasScene(ctx, {
        onFormed: setFormed,
        onTarget: target => runtimeRef.current.onTarget(target),
        onStage: stage => runtimeRef.current.onOpenStage(stage),
        onOpened: gift => runtimeRef.current.onOpened(gift),
      }, Boolean(runtimeRef.current.giftInteraction.locked), variant);
      gold.setInteraction(runtimeRef.current.giftInteraction);
      handleRef.current = gold;
      return gold;
    }
    const handle = createSnowyChristmasScene(ctx);
    handleRef.current = handle;
    return handle;
  }, [variant, setFormed]);

  useEffect(() => {
    if (variant !== 'snow') return;
    const sound = new SoundscapeController();
    soundRef.current = sound;
    return () => {
      soundRef.current = null;
      void sound.dispose();
    };
  }, [variant]);

  useEffect(() => {
    void soundRef.current?.setMuted(runtime.muted);
  }, [runtime.muted]);

  useEffect(() => {
    if (resetToken) handleRef.current?.resetView();
  }, [resetToken]);

  useEffect(() => {
    const handle = handleRef.current;
    if (replayToken && handle && 'replay' in handle) handle.replay();
  }, [replayToken]);

  useEffect(() => {
    const handle = handleRef.current;
    if (skipOpeningToken && handle && 'skipOpening' in handle) handle.skipOpening();
  }, [skipOpeningToken]);

  useEffect(() => {
    const handle = handleRef.current;
    if (handle && 'setInteraction' in handle) handle.setInteraction(giftInteraction);
  }, [giftInteraction]);

  useEffect(() => {
    const handle = handleRef.current;
    if (openingGift && handle && 'openGift' in handle) handle.openGift(openingGift);
  }, [openingGift]);

  return (
    <ThreeWebGPUViewport
      setup={setup}
      paused={runtime.paused}
      highDefinition={variant !== 'snow'}
      onBackend={runtime.setBackend}
      onReady={runtime.setReady}
      onError={runtime.reportError}
    />
  );
}
