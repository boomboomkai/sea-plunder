const CACHE = 'sea-plunder-v19';
const SCOPE = new URL(self.registration.scope);
const INDEX = new URL('index.html', SCOPE).href;
const PRECACHE = [
  'index.html',
  'js/minimap.js',
  'js/autopilot.js',
  'js/shipyard.js',
  'js/fleet.js',
  'js/formation.js',
  'js/chart.js',
  'js/chart-art.js',
  'js/exploration.js',
  'manifest.webmanifest',
  'vendor/three.module.min.js',
  'assets/sfx/ship_repair.mp3',
  'assets/sfx/salvage_grab.mp3',
  'assets/apple-touch-icon.png',
  'assets/favicon-32.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icons/icon_anchor.webp',
  'assets/icons/sail_full.webp',
  'assets/icons/sail_half.webp',
  'assets/icons/sail_quarter.webp',
  'assets/icons/sail_anchor.webp',
  'assets/icons/icon_cannon.webp',
  'assets/icons/icon_cargo.webp',
  'assets/icons/icon_flag.webp',
  'assets/icons/icon_hammer.webp',
  'assets/icons/icon_hull.webp',
  'assets/icons/icon_sail.webp',
  'assets/icons/icon_skull.webp',
  'assets/splash/bomb_left.webp',
  'assets/splash/bomb_right.webp',
  'assets/ui/btn_blue_normal.webp',
  'assets/ui/btn_blue_pressed.webp',
  'assets/ui/btn_green_normal.webp',
  'assets/ui/btn_green_pressed.webp',
  'assets/ui/btn_locked.webp',
  'assets/ui/btn_pause.webp',
  'assets/ui/btn_play.webp',
  'assets/ui/btn_red_normal.webp',
  'assets/ui/btn_red_pressed.webp',
  'assets/ui/btn_upgrade.webp',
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
  'assets/ui/side_quests.webp',
  'assets/ui/side_settings.webp',
  'assets/ui/tab_normal.webp',
  'assets/ui/tab_selected.webp',
  'assets/ui/tooltip_box.webp',
  'assets/ui/ui.json',
  'css/hud.css',
  'fonts/body.woff2',
  'fonts/body-bold.woff2',
  'fonts/OFL.txt',
  'fonts/README.md',
  'fonts/title.woff2',
  'js/audio.js',
  'js/boarding.js',
  'js/combat.js',
  'js/config.js',
  'js/economy.js',
  'js/progression.js',
  'js/endless.js',
  'js/enemies.js',
  'js/events.js',
  'js/fog.js',
  'js/joystick.js',
  'js/main.js',
  'js/monsters.js',
  'js/navigation.js',
  'js/ocean.js',
  'js/quests.js',
  'js/retention.js',
  'js/save.js',
  'js/ship.js',
  'js/shipModel.js',
  'js/sovereignVisual.js',
  'js/splash.js',
  'js/tutorial.js',
  'js/ui.js',
  'js/vfx.js',
  'js/viewport.js',
  'js/world.js',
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
