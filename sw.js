const CACHE = 'sea-plunder-v23';
const SCOPE = new URL(self.registration.scope);
const INDEX = new URL('index.html', SCOPE).href;
const PRECACHE = [
  'assets/ambience/amb_harbor.mp3',
  'assets/ambience/amb_sea.mp3',
  'assets/ambience/amb_storm.mp3',
  'assets/apple-touch-icon.png',
  'assets/favicon-32.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icons/icon_anchor.webp',
  'assets/icons/icon_cannon.webp',
  'assets/icons/icon_cargo.webp',
  'assets/icons/icon_flag.webp',
  'assets/icons/icon_hammer.webp',
  'assets/icons/icon_hull.webp',
  'assets/icons/icon_sail.webp',
  'assets/icons/icon_skull.webp',
  'assets/icons/sail_anchor.webp',
  'assets/icons/sail_full.webp',
  'assets/icons/sail_half.webp',
  'assets/icons/sail_quarter.webp',
  'assets/music/bgm_boss.mp3',
  'assets/music/bgm_event.mp3',
  'assets/music/bgm_sail.mp3',
  'assets/music/bgm_title.mp3',
  'assets/music/jingle_victory.mp3',
  'assets/sfx/anchor_drop.mp3',
  'assets/sfx/anchor_raise.mp3',
  'assets/sfx/autopilot_off.mp3',
  'assets/sfx/autopilot_on.mp3',
  'assets/sfx/boom.mp3',
  'assets/sfx/cannon.mp3',
  'assets/sfx/cheer.mp3',
  'assets/sfx/click.mp3',
  'assets/sfx/coin.mp3',
  'assets/sfx/collide.mp3',
  'assets/sfx/escort_join.mp3',
  'assets/sfx/escort_lost.mp3',
  'assets/sfx/fleet_order.mp3',
  'assets/sfx/full.mp3',
  'assets/sfx/fuse.mp3',
  'assets/sfx/hit.mp3',
  'assets/sfx/paint_apply.mp3',
  'assets/sfx/pickup.mp3',
  'assets/sfx/quest.mp3',
  'assets/sfx/resume_target.mp3',
  'assets/sfx/rope.mp3',
  'assets/sfx/rudder_creak.mp3',
  'assets/sfx/sail_furl.mp3',
  'assets/sfx/sail_unfurl.mp3',
  'assets/sfx/salvage_grab.mp3',
  'assets/sfx/shell_whistle.mp3',
  'assets/sfx/ship_buy.mp3',
  'assets/sfx/ship_repair.mp3',
  'assets/sfx/sink.mp3',
  'assets/sfx/splash.mp3',
  'assets/sfx/unload.mp3',
  'assets/sfx/upgrade.mp3',
  'assets/sfx/water_miss.mp3',
  'assets/splash/bomb_left.webp',
  'assets/splash/bomb_right.webp',
  'assets/ui/btn_blue_normal.webp',
  'assets/ui/btn_blue_pressed.webp',
  'assets/ui/btn_green_normal.webp',
  'assets/ui/btn_green_pressed.webp',
  'assets/ui/btn_locked.webp',
  'assets/ui/btn_pause.webp',
  'assets/ui/btn_red_normal.webp',
  'assets/ui/btn_red_pressed.webp',
  'assets/ui/chest_closed.webp',
  'assets/ui/chest_open.webp',
  'assets/ui/hpbar_frame.webp',
  'assets/ui/hpbar_frame_top.webp',
  'assets/ui/hud_gold.webp',
  'assets/ui/hud_socket.webp',
  'assets/ui/icon_coins.webp',
  'assets/ui/icon_gem.webp',
  'assets/ui/icon_star.webp',
  'assets/ui/icon_star_empty.webp',
  'assets/ui/laurel.webp',
  'assets/ui/logo_emblem.webp',
  'assets/ui/panel_clean.webp',
  'assets/ui/panel_close.webp',
  'assets/ui/panel_small.webp',
  'assets/ui/plaque_title.webp',
  'assets/ui/ribbon_red.webp',
  'assets/ui/tab_normal.webp',
  'assets/ui/tab_selected.webp',
  'css/hud.css',
  'fonts/body-bold.woff2',
  'fonts/body.woff2',
  'fonts/title.woff2',
  'index.html',
  'js/audio.js',
  'js/autopilot.js',
  'js/boarding.js',
  'js/chart-art.js',
  'js/chart.js',
  'js/combat.js',
  'js/config.js',
  'js/economy.js',
  'js/endless.js',
  'js/enemies.js',
  'js/events.js',
  'js/exploration.js',
  'js/fleet.js',
  'js/fog.js',
  'js/formation.js',
  'js/joystick.js',
  'js/main.js',
  'js/math.js',
  'js/minimap.js',
  'js/monsters.js',
  'js/navigation.js',
  'js/ocean.js',
  'js/progression.js',
  'js/quests.js',
  'js/retention.js',
  'js/save.js',
  'js/ship.js',
  'js/shipModel.js',
  'js/shipyard.js',
  'js/sovereignVisual.js',
  'js/splash.js',
  'js/tutorial.js',
  'js/ui.js',
  'js/vfx.js',
  'js/viewport.js',
  'js/world.js',
  'manifest.webmanifest',
  'vendor/three.module.min.js',
].map(path => new Request(new URL(path, SCOPE), { cache: 'reload' }));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('sea-plunder-') && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function fetchAndCache(cache, request, key) {
  const response = await fetch(request);
  if (response.status === 200) {
    try {
      await cache.put(key, response.clone());
    } catch (error) {
      console.warn('無法儲存離線快取', error);
    }
  }
  return response;
}

async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetchAndCache(cache, new Request(request, { cache: 'no-cache' }), key);
    if (response.ok) return response;
    return await cache.match(key) ?? response;
  } catch (error) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  return await cache.match(request) ?? fetchAndCache(cache, request, request);
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin ||
      !url.pathname.startsWith(SCOPE.pathname) || request.headers.has('Range')) return;

  const path = url.pathname.slice(SCOPE.pathname.length);
  if (path === '' || path === 'index.html') {
    event.respondWith(networkFirst(request, INDEX));
  } else if (/^js\/[^/]+\.js$/.test(path)) {
    event.respondWith(networkFirst(request, request));
  } else if (path === 'manifest.webmanifest' || /^(assets|css|fonts|vendor)\//.test(path)) {
    event.respondWith(cacheFirst(request));
  }
});
