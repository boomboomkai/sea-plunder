const game = document.getElementById('game');
export const surface = document.getElementById('game-surface');
export const viewport = { width: 0, height: 0 };
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');

export function measureViewport() {
  viewport.width = surface.clientWidth;
  viewport.height = surface.clientHeight;
}

function lockLandscape() {
  screen.orientation?.lock?.('landscape-primary').catch(() => {});
}
lockLandscape();
screen.orientation?.addEventListener?.('change', lockLandscape);
window.addEventListener('orientationchange', lockLandscape);
portrait.addEventListener?.('change', lockLandscape);

export function toGamePoint(clientX, clientY, rect = surface.getBoundingClientRect()) {
  const { left, right, top } = rect;
  if (!portrait.matches) return { x: clientX - left, y: clientY - top };
  return { x: clientY - top, y: right - clientX };
}

export function enableLandscapeFullscreen() {
  if (!matchMedia('(pointer: coarse)').matches) return;

  async function enter(event) {
    if (!event.isTrusted || event.repeat || event.isComposing) return;
    window.removeEventListener('pointerdown', enter, true);
    window.removeEventListener('keydown', enter, true);
    try {
      if (!document.fullscreenElement) await game.requestFullscreen?.();
    } catch {}
    try {
      await screen.orientation?.lock?.('landscape');
    } catch {}
  }

  window.addEventListener('pointerdown', enter, { capture: true, passive: true });
  window.addEventListener('keydown', enter, { capture: true });
}
