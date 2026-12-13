import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three/webgpu';

/** Deterministic PRNG so the world is identical on every visit. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');
  draw(ctx, size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Soft radial dot used for snowflakes, glows and chimney smoke. */
export function makeSoftCircleTexture() {
  return canvasTexture(64, (ctx, size) => {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.7)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
}

/** A small hot core, with a long falloff for additive light halos. */
export function makeLightBloomTexture() {
  return canvasTexture(96, (ctx, size) => {
    const center = size / 2;
    const glow = ctx.createRadialGradient(center, center, 0, center, center, center);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.16, 'rgba(255,255,255,0.59)');
    glow.addColorStop(0.42, 'rgba(255,255,255,0.19)');
    glow.addColorStop(0.72, 'rgba(255,255,255,0.043)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
  });
}

export function makeStarFlareTexture() {
  return canvasTexture(192, (ctx, size) => {
    const radius = size / 2;
    ctx.translate(radius, radius);
    ctx.globalCompositeOperation = 'lighter';
    for (const [angle, length, width, opacity] of [
      [0, 1, 0.043, 0.62], [Math.PI / 2, 0.93, 0.035, 0.74],
      [Math.PI / 4, 0.62, 0.029, 0.37], [-Math.PI / 4, 0.62, 0.029, 0.37],
    ]) {
      ctx.save();
      ctx.rotate(angle);
      ctx.scale(length, width);
      const ray = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      ray.addColorStop(0, 'rgba(255,255,255,1)');
      ray.addColorStop(0.29, 'rgba(255,255,255,0.57)');
      ray.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = opacity;
      ctx.fillStyle = ray;
      ctx.fillRect(-radius, -radius, size, size);
      ctx.restore();
    }
  });
}

export function makeSnowflakeTexture() {
  return canvasTexture(512, (ctx, size) => {
    ctx.translate(size / 2, size / 2);
    ctx.scale(size / 2, size / 2);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const circle = (x: number, y: number, radius: number, fill: string | CanvasGradient) => {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const line = (points: [number, number][], width: number, tint: string) => {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
      ctx.lineWidth = width;
      ctx.strokeStyle = tint;
      ctx.stroke();
    };

    const center = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.34);
    center.addColorStop(0, 'rgba(239, 255, 255, 0.93)');
    center.addColorStop(0.33, 'rgba(145, 221, 255, 0.5301)');
    center.addColorStop(1, 'rgba(90, 173, 255, 0)');
    circle(0, 0, 0.34, center);

    let seed = 129718;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const armLengths = [0.94, 0.99, 0.92, 0.98, 0.91, 0.96];
    const branches = [[0.20, 0.26, 0.20, true], [0.37, 0.25, 0.218, true],
      [0.56, 0.19, 0.157, true], [0.72, 0.14, 0.091, false]] as const;

    for (const [arm, length] of armLengths.entries()) {
      ctx.save();
      ctx.rotate(arm * Math.PI / 3 - Math.PI / 2);
      ctx.scale(length, 1);
      ctx.shadowColor = '#83cdff9e';
      ctx.shadowBlur = 6;
      const stem = ctx.createLinearGradient(0, 0, 0.96, 0);
      stem.addColorStop(0, '#fbffff');
      stem.addColorStop(0.38, '#deefff');
      stem.addColorStop(0.77, '#b7e7ff');
      stem.addColorStop(1, '#f8fdff');
      ctx.beginPath();
      ctx.moveTo(0.05, -0.032);
      ctx.lineTo(0.41, -0.026);
      ctx.lineTo(0.72, -0.015);
      ctx.lineTo(0.95, 0);
      ctx.lineTo(0.70, 0.018);
      ctx.lineTo(0.35, 0.029);
      ctx.lineTo(0.05, 0.03);
      ctx.closePath();
      ctx.fillStyle = stem;
      ctx.fill();
      ctx.strokeStyle = '#f0fbffb4';
      ctx.lineWidth = 0.007;
      ctx.stroke();

      for (const side of [-1, 1]) {
        for (const [root, reach, width, fork] of branches) {
          const drift = (random() - 0.5) * 0.035;
          const x = root + drift;
          const tipY = (width + drift * 0.4) * side;
          line([[x, 0], [x + reach * 0.28, tipY * 0.47], [x + reach, tipY]], root < 0.56 ? 0.025 : 0.015, '#dcf3ff');
          if (fork) {
            line([[x + reach * 0.27, tipY * 0.46], [x + reach * 0.57, tipY * 0.39],
              [x + reach * 0.79, tipY * 0.58]], 0.011, '#c9eaff');
            line([[x + reach * 0.62, tipY * 0.74], [x + reach * 0.77, tipY * 0.95]], 0.009, '#effcff');
          }
          circle(x + reach, tipY, 0.011, '#f6ffff');
        }
      }

      ctx.shadowBlur = 0;
      for (let fleck = 0; fleck < 17; fleck++) {
        const x = 0.15 + random() * 0.76;
        circle(x, (random() - 0.5) * 0.061, 0.003 + random() * 0.009, '#eefcffab');
      }
      ctx.restore();
    }
    circle(0, 0, 0.072, '#f1fcff');
  });
}

export type GiftWrap = 'ribbed' | 'satin' | 'embossed';

/** Subtle paper detail with a neutral base so each wrapping material keeps its hue. */
export function makeGiftWrapTexture(finish: GiftWrap) {
  return canvasTexture(256, (ctx, size) => {
    const sheen = ctx.createLinearGradient(0, 0, size, size);
    sheen.addColorStop(0, '#d4d0cc');
    sheen.addColorStop(0.32, '#ece9e7');
    sheen.addColorStop(0.53, '#fffdf9');
    sheen.addColorStop(0.78, '#e3ded9');
    sheen.addColorStop(1, '#cbc4bd');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
    if (finish === 'satin') {
      for (let offset = 2; offset < size; offset += 5) {
        ctx.fillStyle = offset % 3 ? '#fbf6ef23' : '#beb2a62b';
        ctx.fillRect(offset, 0, 1, size);
      }
      return;
    }
    if (finish === 'ribbed') {
      ctx.strokeStyle = '#82757a53';
      ctx.lineWidth = 0.82;
      for (let offset = -size; offset < size * 2; offset += 9) {
        ctx.beginPath();
        ctx.moveTo(offset, 0);
        ctx.lineTo(offset + size, size);
        ctx.stroke();
      }
      return;
    }
    ctx.lineWidth = 1.05;
    for (let row = 0; row < 9; row++) {
      for (let column = -1; column < 9; column++) {
        const x = 10 + column * 32 + (row % 2) * 16;
        const y = row * 32;
        ctx.strokeStyle = '#938c818c';
        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x + 7, y);
        ctx.lineTo(x, y + 10);
        ctx.lineTo(x - 7, y);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = '#fffaf18a';
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  });
}

/** Vertical plank wood grain for the cabin walls. */
export function makeWoodTexture() {
  const rng = mulberry32(20261224);
  const texture = canvasTexture(256, (ctx, size) => {
    ctx.fillStyle = '#4a3423';
    ctx.fillRect(0, 0, size, size);
    const planks = 6;
    for (let p = 0; p < planks; p++) {
      const x0 = (p * size) / planks;
      const shade = 0.82 + rng() * 0.36;
      ctx.fillStyle = `rgb(${Math.round(88 * shade)},${Math.round(62 * shade)},${Math.round(40 * shade)})`;
      ctx.fillRect(x0 + 1, 0, size / planks - 2, size);
      for (let g = 0; g < 26; g++) {
        const gx = x0 + rng() * (size / planks);
        ctx.strokeStyle = `rgba(30,18,10,${0.08 + rng() * 0.16})`;
        ctx.lineWidth = 0.6 + rng();
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + rng() * 4 - 2, size * 0.3, gx + rng() * 4 - 2, size * 0.7, gx + rng() * 3 - 1.5, size);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x0, 0, 1, size);
    }
  });
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

/** Warm glowing window with a dark mullion cross. */
export function makeWindowTexture() {
  return canvasTexture(128, (ctx, size) => {
    const gradient = ctx.createRadialGradient(size / 2, size * 0.42, 6, size / 2, size / 2, size * 0.75);
    gradient.addColorStop(0, '#ffe9b8');
    gradient.addColorStop(0.55, '#ffc06a');
    gradient.addColorStop(1, '#c97a2e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(size / 2 - 3, 0, 6, size);
    ctx.fillRect(0, size / 2 - 3, size, 6);
    ctx.strokeStyle = '#2a1a10';
    ctx.lineWidth = 10;
    ctx.strokeRect(0, 0, size, size);
  });
}
