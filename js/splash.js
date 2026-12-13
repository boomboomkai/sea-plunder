const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = WIDTH / 2;
const GROUND = 700;
const BOMB_SCALE = 0.82;
const GOLD = '#f5cf81';
const CREAM = '#fff0c8';
const BACKGROUND = '#0e0b10';
const TITLE_FONT = '"SP Title", "SP Body", sans-serif';
const BODY_FONT = '800 68px "SP Body", sans-serif';
const TAU = 2 * Math.PI;

const progress = (time, duration) => Math.max(0, Math.min(1, time / duration));
const out = p => 1 - (1 - p) ** 3;
const quadOut = p => 1 - (1 - p) ** 2;
const sine = p => (1 - Math.cos(Math.PI * p)) / 2;
const pop = p => 1 + 3.2 * (p - 1) ** 3 + 2.2 * (p - 1) ** 2;
const backInOut = p => {
  const x = 2 * Math.min(p, 1 - p);
  const overshoot = x * x * (3.5949095 * x - 2.5949095) / 2;
  return p < 0.5 ? overshoot : 1 - overshoot;
};
const mix = (a, b, p) => a + (b - a) * p;
const random = (a, b) => mix(a, b, Math.random());

function sprite(paint, width = 256, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  return canvas;
}

function radial(stops) {
  return sprite(ctx => {
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  });
}

function makeEffects() {
  return {
    glow: radial([[0, '#fffbe8ff'], [0.2, '#ffe08acc'], [0.55, '#ff9a3555'], [1, '#ff7a1a00']]),
    fire: radial([[0, '#fff6d0ff'], [0.3, '#ffc24bff'], [0.62, '#ff6a1fdd'], [1, '#c2300800']]),
    smoke: radial([[0, '#5a4a40d0'], [0.6, '#3a302ab0'], [1, '#2a221e00']]),
    ember: radial([[0, '#fff3c0ff'], [0.35, '#ffb14aff'], [1, '#ff6a1a00']]),
    spark: sprite(ctx => {
      ctx.fillStyle = '#ffe7a0';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(70, 0);
      ctx.lineTo(140, 6);
      ctx.lineTo(70, 12);
      ctx.fill();
    }, 140, 12),
  };
}

function loadBomb(key, x, delay, ignite, tipX, tipY, wordAngle, height) {
  const image = new Image();
  const bomb = { image, x, delay, ignite, tipX, tipY, wordAngle, height };
  image.src = new URL('../assets/splash/' + key + '.webp', import.meta.url);
  bomb.ready = image.decode().then(() => {
    bomb.height = image.naturalHeight;
    bomb.white = sprite(ctx => {
      ctx.drawImage(image, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, image.naturalWidth, image.naturalHeight);
    }, image.naturalWidth, image.naturalHeight);
  }).catch(() => {});
  return bomb;
}

function burstParticles(smaller) {
  const particles = [
    { kind: 'fire', size: 0.3, endSize: 2.6, duration: 650 },
    { kind: 'glow', size: 0.5, endSize: 4.2, duration: 520, ease: quadOut },
  ];
  for (let i = 0; i < (smaller ? 4 : 9); i++) {
    const angle = random(0, TAU), distance = random(60, 170);
    particles.push({ kind: 'smoke', dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance - 60,
      size: 0.4, endSize: random(1.1, 1.7), alpha: 0.9, duration: random(900, 1400) });
  }
  for (let i = 0; i < (smaller ? 0 : 18); i++) {
    const angle = i / 18 * TAU + random(-0.15, 0.15), distance = random(240, 420);
    particles.push({ kind: 'spark', dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
      angle, size: random(0.5, 1), endSize: 0.1, duration: random(380, 600) });
  }
  for (let i = 0; i < (smaller ? 4 : 10); i++) {
    const size = random(0.05, 0.1);
    particles.push({ kind: 'ember', x: random(-60, 60), dx: random(-160, 160), dy: random(-320, -120),
      size, endSize: size, duration: random(1200, 2000), ease: p => Math.sin(p * Math.PI / 2) });
  }
  return particles;
}

export function showStudioSplash(canvas, audio) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    audio.finishStudio();
    return;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const speed = reduced ? 2 : 1;
  const effects = makeEffects();
  const bombs = [
    loadBomb('bomb_left', 745, 0, 1100, -144, -209, -8, 560),
    loadBomb('bomb_right', 1175, 160, 1900, 134, -175, 8, 493),
  ];
  const controls = new AbortController();
  const title = document.getElementById('title-screen');
  const titleWasInert = title.inert;
  const previousFocus = document.activeElement;
  title.inert = true;
  const sounds = [];
  let frame, closed = false, opened, started, fadeStart;
  let idleAt = 0, promptAtStart = 0, nextTwinkle = 1040, twinkles = [];

  function finish() {
    closed = true;
    controls.abort();
    cancelAnimationFrame(frame);
    sounds.forEach(stop => stop());
    audio.finishStudio();
    canvas.remove();
    title.inert = titleWasInert;
    previousFocus?.focus({ preventScroll: true });
  }

  function advance(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === 'keydown' && (event.repeat || event.isComposing)) return;
    if (started !== undefined) {
      finish();
      return;
    }
    audio.unlock();
    sounds.push(audio.playStudio('fuse', 0.7));
    started = performance.now();
    promptAtStart = progress(idleAt - 900, 500);
    canvas.setAttribute('aria-label', 'Skip studio splash');
  }

  canvas.focus({ preventScroll: true });
  canvas.addEventListener('click', advance, { signal: controls.signal });
  window.addEventListener('keydown', advance, { capture: true, signal: controls.signal });

  function draw(image, x, y, sx, sy = sx, alpha = 1, angle = 0, blend = 'lighter') {
    if (alpha <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = blend;
    const width = image.width * sx, height = image.height * sy;
    ctx.drawImage(image, -width / 2, -height / 2, width, height);
    ctx.restore();
  }

  function label(text, x, y, { font, color = GOLD, stroke, spacing = 0, scale = 1,
    alpha = 1, angle = 0, shadow = 0, glow = false, shine } = {}) {
    if (scale <= 0 || alpha <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.globalAlpha = alpha;
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = stroke;
    ctx.strokeStyle = '#2d1b0f';
    ctx.fillStyle = color;
    if (shine !== undefined) {
      ctx.beginPath();
      ctx.moveTo(shine, -60);
      ctx.lineTo(shine + 70, -60);
      ctx.lineTo(shine + 20, 60);
      ctx.lineTo(shine - 50, 60);
      ctx.closePath();
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
    } else {
      ctx.shadowColor = glow ? '#ffb547' : '#000';
      ctx.shadowBlur = glow ? 18 : 0;
      ctx.shadowOffsetY = shadow;
    }
    const glyphs = spacing ? [...text] : [text];
    const widths = glyphs.map(glyph => ctx.measureText(glyph).width);
    let left = -(widths.reduce((sum, width) => sum + width, 0) + spacing * (glyphs.length - 1)) / 2;
    glyphs.forEach((glyph, i) => {
      const center = left + widths[i] / 2;
      if (shine === undefined) ctx.strokeText(glyph, center, 0);
      ctx.fillText(glyph, center, 0);
      left += widths[i] + spacing;
    });
    ctx.restore();
  }

  function drawBomb(bomb, time) {
    const { image, x, delay, ignite, tipX, tipY } = bomb;
    const age = time - ignite;
    if (!image.naturalWidth || idleAt < delay || age >= 110) return;
    const landing = idleAt - delay - 520;
    const drop = reduced ? 1 : progress(idleAt - delay, 520) ** 2;
    const squash = reduced ? 0 : quadOut(progress(Math.min(landing, 160 - landing), 80));
    const swell = reduced ? 0 : progress(age, 110) ** 2 * 0.22;
    const tremble = reduced || landing < 0 ? 0 : progress(time - 100, 1500) ** 2 * 7;
    const sx = BOMB_SCALE * (1 + squash * 0.14 + swell);
    const sy = BOMB_SCALE * (1 - squash * 0.16 + swell);
    const y = GROUND - 900 * (1 - drop);
    ctx.save();
    ctx.translate(x + random(-0.5, 0.5) * tremble, y);
    ctx.rotate(random(-0.5, 0.5) * tremble * Math.PI / 360);
    const art = age >= 0 && !reduced ? bomb.white ?? image : image;
    ctx.drawImage(art, -image.naturalWidth * sx / 2, -image.naturalHeight * sy,
      image.naturalWidth * sx, image.naturalHeight * sy);
    draw(effects.glow, tipX * sx, (tipY - image.naturalHeight / 2) * sy,
      reduced ? 0.45 : random(0.38, 0.58), undefined, progress(landing, 200) * 0.9);
    ctx.restore();
  }

  function drawBurst(bomb, time) {
    const age = time - bomb.ignite - 100;
    if (age < 0) return;
    const cy = GROUND - bomb.height * BOMB_SCALE * 0.45;
    for (const particle of bomb.particles) {
      const { kind, duration, x = 0, dx = 0, dy = 0, angle, size, endSize, alpha = 1, ease = out } = particle;
      if (age >= duration) continue;
      const p = ease(age / duration);
      const scale = mix(size, endSize, p);
      draw(effects[kind], bomb.x + x + dx * p, cy + dy * p, scale, kind === 'spark' ? 1 : scale,
        alpha * (1 - p), angle, kind === 'smoke' ? 'source-over' : 'lighter');
    }
  }

  function drawWords(time) {
    const font = '150px ' + TITLE_FONT;
    ctx.font = font;
    const half = ctx.measureText('Boom').width / 2;
    const join = backInOut(progress(time - 2750, 480));
    bombs.forEach((bomb, i) => {
      const age = time - bomb.ignite - 100;
      if (age < 0) return;
      const cy = GROUND - bomb.height * BOMB_SCALE * 0.45;
      label('Boom', mix(bomb.x, CENTER + (i ? 1 : -1) * (half - 6), join), mix(cy, 470, join), {
        font, stroke: 12, shadow: 6, scale: reduced ? 1 : pop(progress(age, 420)),
        angle: reduced ? 0 : bomb.wordAngle * (1 - join) * Math.PI / 180,
        alpha: reduced ? progress(age, 240) : 1,
      });
    });
    const studio = time - 3180;
    if (studio >= 0) {
      label('STUDIO', CENTER, mix(640, 620, out(progress(studio, 500))), {
        font: '800 64px "SP Body", sans-serif', color: CREAM, stroke: 6,
        spacing: reduced ? 22 : mix(60, 22, out(progress(studio, 700))), alpha: out(progress(studio, 500)),
      });
    }
  }

  function drawPrompt(time) {
    const waiting = started === undefined;
    const leave = quadOut(progress(time, 260));
    const breathe = sine((idleAt - 1400) / 900);
    const baseScale = reduced || idleAt < 1400 ? 1 : 1 + breathe * 0.05;
    const options = { font: BODY_FONT, stroke: 8, spacing: 10, glow: true,
      alpha: waiting ? progress(idleAt - 900, 500) : promptAtStart * (1 - leave),
      scale: reduced ? 1 : mix(baseScale, 1.25, leave) };
    label('PRESS TO START', CENTER, 880, options);
    if (reduced) return;
    const sweep = (idleAt - 1400) % 2000;
    if (waiting && idleAt >= 1400 && sweep < 1100) {
      label('PRESS TO START', CENTER, 880, { ...options, color: '#fff', alpha: 0.9,
        shine: mix(-720, 720, sine(sweep / 1100)) });
    }
    if (waiting && idleAt >= nextTwinkle) {
      ctx.font = BODY_FONT;
      const half = (ctx.measureText('PRESS TO START').width + 130) / 2;
      twinkles.push({ x: CENTER + random(-half, half), y: 880 + random(-34, 34), at: idleAt });
      nextTwinkle = idleAt + 260;
    }
    twinkles = twinkles.filter(star => idleAt - star.at < 440);
    for (const star of twinkles) {
      const age = idleAt - star.at;
      const p = Math.min(age, 440 - age) / 220;
      const alpha = p * (waiting ? 1 : 1 - leave);
      draw(effects.spark, star.x, star.y, mix(0.22, 0.32, p), 1.4, alpha);
      draw(effects.spark, star.x, star.y, mix(0.22, 0.32, p), 1.4, alpha, Math.PI / 2);
    }
  }

  function render(now) {
    idleAt = (now - opened) * speed;
    const time = started === undefined ? -Infinity : (now - started) * speed;
    if (time >= 4600) fadeStart ??= now;
    const fade = fadeStart === undefined ? 0 : progress(now - fadeStart, reduced ? 220 : 450);
    if (fade >= 1) {
      finish();
      return;
    }

    const width = canvas.clientWidth, height = canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(width * dpr), pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    canvas.style.opacity = 1 - fade;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    let shake = 0, flash = 0;
    for (const bomb of bombs) {
      const age = time - bomb.ignite;
      if (age >= 0 && !bomb.particles) {
        if (bomb.delay) sounds[0]();
        sounds.push(audio.playStudio('boom'));
        bomb.particles = burstParticles(reduced);
      }
      const landing = idleAt - bomb.delay - 520;
      if (landing >= 0 && landing < 90) shake = Math.max(shake, 0.003 * (1 - landing / 90));
      if (age >= 100 && age < 360) shake = Math.max(shake, 0.014 * (1 - (age - 100) / 260));
      if (age >= 100 && age < 220) flash = 1 - (age - 100) / 120;
    }
    if (time >= 3180 && time < 3290) shake = Math.max(shake, 0.005 * (1 - (time - 3180) / 110));

    // Crop the empty sides on tall screens while retaining the whole bomb and word layout.
    const scale = Math.min(width / (width < height ? 960 : 1120), height / HEIGHT);
    const shakeSize = reduced ? 0 : shake * Math.min(width, height);
    ctx.save();
    ctx.translate(width / 2 + random(-shakeSize, shakeSize),
      height / 2 + random(-shakeSize, shakeSize));
    ctx.scale(scale, scale);
    ctx.translate(-CENTER, -HEIGHT / 2);
    bombs.forEach(bomb => drawBomb(bomb, time));
    bombs.forEach(bomb => drawBurst(bomb, time));
    drawWords(time);
    drawPrompt(time);
    ctx.restore();
    if (!reduced && flash > 0) {
      ctx.fillStyle = 'rgba(255, 240, 200, ' + flash + ')';
      ctx.fillRect(0, 0, width, height);
    }
    frame = requestAnimationFrame(render);
  }

  // Start the drop once the cutouts are decoded. A failed asset never blocks the prompt.
  Promise.all([
    ...bombs.map(bomb => bomb.ready),
    document.fonts.load(BODY_FONT, 'PRESS TO START').catch(() => {}),
    document.fonts.load('150px ' + TITLE_FONT, 'BoomBoom').catch(() => {}),
  ]).then(() => {
    if (closed) return;
    opened = performance.now();
    // An early press can unlock immediately while the first frame is still loading.
    if (started !== undefined) started = opened;
    frame = requestAnimationFrame(render);
  });
}
