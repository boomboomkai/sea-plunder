export const game = document.getElementById('game');
export const surface = document.getElementById('game-surface');
export const viewport = { width: 0, height: 0 };
const portrait = matchMedia('(orientation: portrait) and (pointer: coarse)');

export function measureViewport() {
  viewport.width = surface.clientWidth;
  viewport.height = surface.clientHeight;
}

// When the phone is turned upright the game is drawn turned a quarter, matching
// whichever landscape side the player last held, so the picture does not move.
let turn = 'cw';
function landscapeAngle() {
  const a = screen.orientation?.angle ?? window.orientation;
  return typeof a === 'number' ? ((a % 360) + 360) % 360 : null;
}
function trackTurn() {
  if (!portrait.matches) {
    const a = landscapeAngle();
    if (a === 90) turn = 'cw';
    else if (a === 270) turn = 'ccw';
  }
  if (turn === 'ccw') document.documentElement.dataset.turn = 'ccw';
  else delete document.documentElement.dataset.turn;
}
trackTurn();
screen.orientation?.addEventListener?.('change', trackTurn);
window.addEventListener('orientationchange', trackTurn);
portrait.addEventListener?.('change', trackTurn);

export function toGamePoint(clientX, clientY) {
  const { left, right, top, bottom } = surface.getBoundingClientRect();
  if (!portrait.matches) return { x: clientX - left, y: clientY - top };
  // Clockwise: logical origin at the physical top-right. Counter-clockwise: bottom-left.
  return turn === 'ccw'
    ? { x: bottom - clientY, y: clientX - left }
    : { x: clientY - top, y: right - clientX };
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
