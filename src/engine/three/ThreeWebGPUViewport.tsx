import { useEffect, useRef } from 'react';
import {
  AgXToneMapping,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGPURenderer,
} from 'three/webgpu';
import type { RenderBackend } from '@/engine/core/scene-context';
import { DisposableBag } from '@/engine/core/disposable';
import { disposeObject } from '@/engine/three/dispose';

export interface ViewportContext {
  renderer: WebGPURenderer;
  canvas: HTMLCanvasElement;
  isWebGPU: boolean;
  width: number;
  height: number;
  bag: DisposableBag;
  invalidate: () => void;
}

export interface SceneController {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Advance simulation time; dt is clamped and zero while paused. */
  update: (dt: number, elapsed: number) => void;
  /** Custom render path (e.g. post-processing). Defaults to renderer.render. */
  render?: () => void | Promise<void>;
  resize?: (width: number, height: number) => void;
}

interface ThreeWebGPUViewportProps {
  setup: (ctx: ViewportContext) => SceneController | Promise<SceneController>;
  paused: boolean;
  highDefinition?: boolean;
  onBackend: (backend: RenderBackend) => void;
  onReady: () => void;
  onError: (message: string) => void;
}

/**
 * Owns the renderer lifecycle. P1 uses its WebGL2 backend for textured particles.
 */
export default function ThreeWebGPUViewport({
  setup,
  paused,
  highDefinition = false,
  onBackend,
  onReady,
  onError,
}: ThreeWebGPUViewportProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const callbacksRef = useRef({ onBackend, onReady, onError });
  callbacksRef.current = { onBackend, onReady, onError };
  const setupRef = useRef(setup);
  setupRef.current = setup;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let frameId = 0;
    let renderer: WebGPURenderer | null = null;
    let renderRequested = true;
    const bag = new DisposableBag();
    const invalidate = () => { renderRequested = true; };

    const boot = async () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-label', '实时 3D 圣诞雪景');
        host.appendChild(canvas);
        bag.onDispose(() => canvas.remove());

        if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) {
          throw new Error('WebGL2 unavailable');
        }

        renderer = new WebGPURenderer({
          canvas,
          antialias: true,
          powerPreference: 'high-performance',
          forceWebGL: true,
        });
        const pixelRatio = () => {
          const compact = host.clientWidth < 760;
          if (!highDefinition) return Math.min(window.devicePixelRatio, compact ? 1.6 : 1.75);
          const pixelBudget = compact ? 2_100_000 : 3_300_000;
          const budgetRatio = Math.sqrt(pixelBudget / Math.max(1, host.clientWidth * host.clientHeight));
          const preferred = Math.max(window.devicePixelRatio, compact ? 1 : 1.3);
          return Math.max(1, Math.min(preferred, 2.35, budgetRatio));
        };
        renderer.setPixelRatio(pixelRatio());
        renderer.setSize(host.clientWidth, host.clientHeight);
        renderer.toneMapping = AgXToneMapping;
        renderer.toneMappingExposure = 1.0;
        renderer.outputColorSpace = SRGBColorSpace;
        await renderer.init();
        if (disposed) return;

        const isWebGPU = Boolean((renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend);
        callbacksRef.current.onBackend(isWebGPU ? 'webgpu' : 'webgl2');

        const controller = await setupRef.current({
          renderer,
          canvas,
          isWebGPU,
          width: host.clientWidth,
          height: host.clientHeight,
          bag,
          invalidate,
        });
        if (disposed) {
          disposeObject(controller.scene);
          return;
        }
        bag.onDispose(() => disposeObject(controller.scene));

        const handleResize = () => {
          if (!renderer || disposed) return;
          const { clientWidth: width, clientHeight: height } = host;
          renderer.setPixelRatio(pixelRatio());
          renderer.setSize(width, height);
          controller.camera.aspect = width / height;
          controller.camera.updateProjectionMatrix();
          controller.resize?.(width, height);
          invalidate();
        };
        window.addEventListener('resize', handleResize);
        bag.onDispose(() => window.removeEventListener('resize', handleResize));
        handleResize();

        let last = performance.now();
        let elapsed = 0;
        let announced = false;
        const renderFrame = async () => {
          if (disposed) return;
          if (controller.render) await controller.render();
          else await renderer?.render(controller.scene, controller.camera);
          if (!disposed && !announced) {
            announced = true;
            callbacksRef.current.onReady();
          }
        };
        const loop = (now: number) => {
          if (disposed) return;
          frameId = requestAnimationFrame(loop);
          const dt = Math.min((now - last) / 1000, 0.05);
          last = now;
          if (document.hidden || (pausedRef.current && !renderRequested)) return;
          renderRequested = false;
          const step = pausedRef.current ? 0 : dt;
          elapsed += step;
          controller.update(step, elapsed);
          void renderFrame().catch((error: unknown) => {
            if (disposed) return;
            cancelAnimationFrame(frameId);
            callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
          });
        };
        // Deterministic stepping for QA/recording and throttled embedded browsers.
        const stage = {
          step: async (dt = 1 / 60) => {
            elapsed += dt;
            controller.update(dt, elapsed);
            await renderFrame();
          },
          setTime: async (time: number) => {
            elapsed = time;
            controller.update(0, time);
            await renderFrame();
          },
          backend: (isWebGPU ? 'webgpu' : 'webgl2') as RenderBackend,
        };
        (window as unknown as { __STAGE__?: typeof stage }).__STAGE__ = stage;
        bag.onDispose(() => {
          delete (window as unknown as { __STAGE__?: typeof stage }).__STAGE__;
        });
        frameId = requestAnimationFrame(loop);
      } catch (error) {
        if (!disposed) callbacksRef.current.onError(error instanceof Error ? error.message : String(error));
      }
    };

    // Let React's development-only setup/cleanup settle before allocating a GPU context.
    queueMicrotask(() => { if (!disposed) void boot(); });
    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      bag.dispose();
      renderer?.dispose();
    };
  }, [highDefinition]);

  return <div ref={hostRef} className="scene-viewport" />;
}
