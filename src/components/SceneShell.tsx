import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Music2, Pause, Play, RotateCcw, Settings2, SkipForward, Snowflake, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { RegisteredScene } from '@/app/scene-types';
import { SceneRuntimeContext, type RenderBackend, type SceneVariant } from '@/engine/core/scene-context';
import SceneErrorBoundary from '@/components/SceneErrorBoundary';
import { JourneyAudio } from '@/audio/journeyAudio';
import GiftJourneyPanel from '@/features/gifts/GiftJourneyPanel';
import { isGiftId, type GiftId, type OpeningStage, type SceneTarget } from '@/features/gifts/giftConfig';
import { useGiftJourney } from '@/features/gifts/useGiftJourney';
import { giftStorageKey, iceGiftStorageKey } from '@/features/gifts/giftStorage';

const localPreview = import.meta.env.DEV || ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname);
const musicError = '音乐播放失败，可以再试一次。';
export type OpeningMusic = { audio: JourneyAudio; started: Promise<boolean> };

export default function SceneShell({ scene, variant = 'snow', openingMusic }: {
  scene: RegisteredScene; variant?: SceneVariant; openingMusic?: OpeningMusic;
}) {
  const hasGifts = variant !== 'snow';
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [paused, setPaused] = useState(reducedMotion);
  const [muted, setMuted] = useState(true);
  const [backend, setBackend] = useState<RenderBackend | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState(0);
  const [replayToken, setReplayToken] = useState(0);
  const [skipOpeningToken, setSkipOpeningToken] = useState(0);
  const [formed, setFormed] = useState(!hasGifts || reducedMotion);
  const [audio] = useState(() => openingMusic?.audio ?? new JourneyAudio());
  const [musicPlaying, setMusicPlaying] = useState(Boolean(openingMusic));
  const [audioError, setAudioError] = useState('');
  const musicRevision = useRef(0);
  const wasPaused = useRef(false);
  const journey = useGiftJourney(hasGifts, localPreview, variant === 'ice' ? iceGiftStorageKey : giftStorageKey);
  const giftsAvailable = hasGifts && (Boolean(error) || (ready && formed));
  const { Component } = scene;

  const interaction = useMemo(() => ({
    enabled: giftsAvailable && !journey.openingGift && !journey.pendingGift && !journey.reveal,
    locked: journey.lockedGift, selected: journey.pendingGift,
  }), [giftsAvailable, journey.lockedGift, journey.openingGift, journey.pendingGift, journey.reveal]);

  useEffect(() => {
    if (!openingMusic) return () => { void audio.dispose().catch(() => {}); };
    let active = true;
    void openingMusic.started.then(playing => {
      if (!active || playing || musicRevision.current !== 0) return;
      setMusicPlaying(false);
      setAudioError(musicError);
    });
    return () => { active = false; };
  }, [audio, openingMusic]);

  function unlockEffects(click = false) {
    void audio.unlockEffects().then(() => { if (click) audio.play('click'); }).catch(() => {});
  }

  function changeMusic(on: boolean) {
    const revision = ++musicRevision.current;
    setMusicPlaying(on);
    setAudioError('');
    void audio.setMusicPlaying(on).catch(() => {
      if (revision !== musicRevision.current) return;
      setMusicPlaying(false);
      setAudioError(musicError);
    });
  }

  function select(gift: GiftId) {
    unlockEffects(true);
    journey.select(gift);
  }

  function target(targetId: SceneTarget) {
    if (isGiftId(targetId)) select(targetId);
    else {
      void audio.unlockEffects().then(() => audio.play('ornament')).catch(() => {});
    }
  }

  function openStage(stage: OpeningStage) {
    journey.setOpeningStage(stage);
    if (stage === 'shake') audio.play('shake');
    if (stage === 'lid') audio.play('open');
  }

  function finish(gift: GiftId) {
    if (journey.finish(gift)) {
      audio.play('reveal');
      setPaused(wasPaused.current);
    }
  }

  function onError(message: string) {
    if (journey.openingGift) finish(journey.openingGift);
    setError(message);
  }

  function confirm() {
    unlockEffects(true);
    void journey.confirm(ready && !error);
    wasPaused.current = paused;
  }

  return (
    <SceneRuntimeContext.Provider value={{
      paused: paused && !journey.openingGift, muted, variant, resetToken, replayToken, skipOpeningToken, setFormed,
      setBackend, setReady: () => setReady(true), reportError: onError,
      giftInteraction: interaction, openingGift: journey.openingGift,
      onTarget: target, onOpenStage: openStage, onOpened: finish,
    }}>
      <main
        className="scene-stage"
        data-scene-status={error ? 'fallback' : ready ? 'ready' : 'loading'}
        data-backend={backend ?? undefined}
        data-variant={variant}
        data-formed={Boolean(error) || formed}
        data-opening={Boolean(journey.openingGift)}
      >
        {!error && (
          <SceneErrorBoundary onError={onError}>
            <Suspense fallback={null}><Component /></Suspense>
          </SceneErrorBoundary>
        )}
        <div className="scene-shade" aria-hidden="true" />

        <header className="scene-title">
          <p className="scene-name">
            {variant === 'gold' ? <Sparkles aria-hidden="true" /> : <Snowflake aria-hidden="true" />}
            {{ gold: '金色圣诞', ice: '冰蓝圣诞', snow: '雪夜圣诞' }[variant]}
          </p>
          <h1 lang="en">Merry <em>Christmas</em></h1>
          {error && (
            <div className="scene-fallback" role="status">
              <p>{hasGifts ? '3D 场景暂时无法显示。你仍然可以领取圣诞礼物。' : '这台设备暂时无法显示 3D 雪景。可以开启浏览器硬件加速后重试。'}</p>
              <button type="button" className="scene-button" onClick={() => window.location.reload()}>重新加载</button>
            </div>
          )}
        </header>
        {!ready && !error && <p className="scene-loading" role="status">正在加载圣诞场景…</p>}

        {giftsAvailable && (
          <GiftJourneyPanel journey={journey} sceneAvailable={!error} select={select} confirm={confirm} ice={variant === 'ice'} />
        )}

        {((ready && !error) || (hasGifts && error)) && (
            <div className="scene-controls" aria-label="场景设置" role="group">
              {hasGifts ? <>
                <button type="button" className="scene-icon" onClick={() => changeMusic(!musicPlaying)}
                  aria-label={musicPlaying ? '暂停音乐' : '播放音乐'} title={musicPlaying ? '暂停音乐' : '播放音乐'}>
                  {musicPlaying ? <Volume2 aria-hidden="true" /> : <Music2 aria-hidden="true" />}
                </button>
                <details className="gold-audio">
                  <summary className="scene-icon" aria-label="音量设置" title="音量设置"><Settings2 aria-hidden="true" /></summary>
                  <div className="gold-audio-levels">
                    <label>音乐音量<input type="range" min="0" max="100" defaultValue="62"
                      onChange={event => audio.setMusicVolume(Number(event.currentTarget.value) / 100)} /></label>
                    <label>音效音量<input type="range" min="0" max="100" defaultValue="70"
                      onChange={event => {
                        audio.setEffectVolume(Number(event.currentTarget.value) / 100);
                        unlockEffects(true);
                      }} /></label>
                  </div>
                </details>
                {audioError && <p className="gold-audio-error" role="status">{audioError}</p>}
              </> : <button type="button" className="scene-icon" onClick={() => setMuted(value => !value)}
                aria-label={muted ? '开启场景音效' : '关闭场景音效'}
                title={muted ? '开启场景音效' : '关闭场景音效'}>
                {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
              </button>}
              {!error && <button type="button" className="scene-icon" onClick={() => setPaused(value => !value)}
                disabled={Boolean(journey.openingGift)}
                aria-label={hasGifts ? (paused ? '继续动画' : '暂停动画') : (paused ? '继续飘雪' : '暂停飘雪')}
                title={hasGifts ? (paused ? '继续动画' : '暂停动画') : (paused ? '继续飘雪' : '暂停飘雪')}>
                {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </button>}
            </div>
        )}

        {ready && !error && !journey.openingGift && (
            <footer className="scene-footer">
              <p className="mouse-hint">拖动旋转 · 滚轮缩放{giftsAvailable && ' · 点击礼盒'}</p>
              <p className="touch-hint">拖动旋转 · 双指缩放</p>
              <div className="scene-actions">
                <button type="button" className="scene-button" onClick={() => setResetToken(token => token + 1)}>
                  <RotateCcw aria-hidden="true" /> 重置视角
                </button>
                {hasGifts && !reducedMotion && (formed ? (
                  <button type="button" className="scene-button scene-replay" onClick={() => {
                    setPaused(false);
                    setReplayToken(token => token + 1);
                  }}>
                    <Sparkles aria-hidden="true" /> 重播聚光
                  </button>
                ) : (
                  <button type="button" className="scene-button" onClick={() => setSkipOpeningToken(token => token + 1)}>
                    <SkipForward aria-hidden="true" /> 跳过开场
                  </button>
                ))}
              </div>
            </footer>
        )}
      </main>
    </SceneRuntimeContext.Provider>
  );
}
