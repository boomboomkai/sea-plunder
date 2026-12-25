import { RACE_ONLINE as config, RACE_LIMITS as limits } from './raceOnlineConfig.js';

const authKey = 'seaPlunder.race.auth';
const failure = code => Object.assign(new Error(code), { code });
const token = value => typeof value === 'string' && /^[!-~]+$/.test(value);
const validUid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
let session, pending;

export function onlineReady() {
  return token(config.apiKey) && typeof config.projectId === 'string'
    && /^[a-z0-9-]+$/.test(config.projectId);
}

export function cleanNick(text) {
  if (typeof text !== 'string') return '';
  const name = text.replace(/[\p{Cc}\p{Cs}<>]/gu, '').trim();
  return [...name].length <= limits.nick ? name : '';
}

function check(ok, code = 'unavailable') {
  if (!ok) throw failure(code);
}

function minimum(course) {
  if (typeof course !== 'string') return 0;
  if (/^week-[1-9]\d{3}$/.test(course)) return limits.week;
  return Object.hasOwn(limits.min, course) ? limits.min[course] : 0;
}

function validTime(course, ms) {
  return Number.isInteger(ms) && ms >= minimum(course) && ms <= limits.max;
}

function path(course) {
  check(onlineReady());
  check(minimum(course) > 0, 'denied');
  return 'projects/' + config.projectId + '/databases/(default)/documents/races/' + course;
}

async function request(url, body, auth, mode) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), limits.timeout);
  try {
    const headers = {};
    if (auth) headers.Authorization = 'Bearer ' + auth.id;
    const form = body instanceof URLSearchParams;
    if (body && !form) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, {
      headers, signal: controller.signal, method: body ? 'POST' : 'GET',
      body: form ? body : JSON.stringify(body), cache: 'no-store', redirect: 'error',
    });
    const data = await response.json().catch(err => {
      if (err instanceof SyntaxError) return null;
      throw err;
    });
    if (mode === 'own' && response.status === 404 && data?.error?.status === 'NOT_FOUND') return null;
    if (mode === 'refresh' && response.status === 400 &&
        ['INVALID_REFRESH_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'INVALID_GRANT']
          .includes(data?.error?.message)) return null;
    check(response.ok, [400, 401, 403].includes(response.status) ? 'denied' : 'unavailable');
    check(data && typeof data === 'object');
    return data;
  } catch (err) {
    if (err instanceof Error && ['denied', 'unavailable'].includes(err.code)) throw err;
    throw failure('offline');
  } finally {
    clearTimeout(timer);
  }
}

async function authenticate(refresh) {
  const key = '?key=' + encodeURIComponent(config.apiKey);
  const renewed = refresh && await request('https://securetoken.googleapis.com/v1/token' + key,
    new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh }), null, 'refresh');
  const data = renewed || await request('https://identitytoolkit.googleapis.com/v1/accounts:signUp' + key,
    { returnSecureToken: true });
  const uid = renewed ? data.user_id : data.localId;
  const id = renewed ? data.id_token : data.idToken;
  const next = renewed ? data.refresh_token : data.refreshToken;
  const lifetime = renewed ? data.expires_in : data.expiresIn;
  check(typeof lifetime === 'string' && /^[1-9]\d*$/.test(lifetime));
  const expires = Date.now() + Number(lifetime) * 1000;
  check(validUid(uid) && token(id) && token(next) && Number.isSafeInteger(expires));
  try { localStorage.setItem(authKey, next); } catch { /* 本次遊戲仍可使用記憶體內的登入資訊。 */ }
  session = { uid, id, refresh: next, expires };
  return session;
}

function login(required) {
  if (pending) return pending;
  if (session && session.expires > Date.now() + limits.timeout) return session;
  let refresh = session?.refresh;
  try { refresh ||= localStorage.getItem(authKey); } catch { /* 無法使用本機儲存空間。 */ }
  if (!token(refresh) && !required) return null;
  pending = authenticate(token(refresh) ? refresh : null).finally(() => { pending = null; });
  return pending;
}

const db = 'https://firestore.googleapis.com/v1/';
const from = [{ collectionId: 'scores' }];

function score(doc, parent, course) {
  const uid = typeof doc?.name === 'string' && doc.name.split('/').pop();
  const nick = doc?.fields?.nick?.stringValue;
  const value = doc?.fields?.ms?.integerValue;
  check(validUid(uid) && doc.name === parent + '/scores/' + uid);
  check(nick && cleanNick(nick) === nick && typeof value === 'string'
    && /^[1-9]\d*$/.test(value) && validTime(course, Number(value)));
  return { uid, nick, ms: Number(value) };
}

async function own(parent, course, auth) {
  const doc = await request(db + parent + '/scores/' + auth.uid, undefined, auth, 'own');
  if (!doc) return null;
  const entry = score(doc, parent, course);
  check(entry.uid === auth.uid);
  return entry;
}

async function rank(parent, auth, ms) {
  const rows = await request(db + parent + ':runAggregationQuery', {
    structuredAggregationQuery: {
      structuredQuery: { from, where: { fieldFilter: {
        field: { fieldPath: 'ms' }, op: 'LESS_THAN', value: { integerValue: String(ms) },
      } } },
      aggregations: [{ alias: 'faster', count: {} }],
    },
  }, auth);
  check(Array.isArray(rows) && rows.length === 1);
  const n = rows[0]?.result?.aggregateFields?.faster?.integerValue;
  check(typeof n === 'string' && /^(0|[1-9]\d*)$/.test(n) && Number.isSafeInteger(Number(n) + 1));
  return Number(n) + 1;
}

export async function submitTime(course, ms, nick) {
  const parent = path(course);
  nick = cleanNick(nick);
  check(nick && validTime(course, ms), 'denied');
  const auth = await login(true);
  const old = await own(parent, course, auth);
  const improved = !old || ms < old.ms;
  const best = improved ? ms : old.ms;
  if (improved || nick !== old.nick) {
    const result = await request(db + parent.split('/races/')[0] + ':commit', {
      writes: [{
        update: { name: parent + '/scores/' + auth.uid, fields: {
          nick: { stringValue: nick }, ms: { integerValue: String(best) },
        } },
        updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
      }],
    }, auth);
    check(Array.isArray(result.writeResults) && result.writeResults.length === 1
      && token(result.writeResults[0]?.updateTime));
  }
  return { rank: await rank(parent, auth, best), improved, ms: best };
}

// The player's own place on a board, or null without a score.
export async function ownPlace(course) {
  const parent = path(course);
  const auth = await login(false);
  const entry = auth && await own(parent, course, auth);
  return entry ? { ms: entry.ms, rank: await rank(parent, auth, entry.ms) } : null;
}

// The rules accept a route only next to the player's own score with the same time.
export async function submitTrack(course, ms, track) {
  const parent = path(course);
  check(validTime(course, ms) && typeof track === 'string' && /^[\w-]+$/.test(track)
    && track.length <= limits.track, 'denied');
  const auth = await login(true);
  const result = await request(db + parent.split('/races/')[0] + ':commit', {
    writes: [{
      update: { name: parent + '/ghosts/' + auth.uid, fields: {
        ms: { integerValue: String(ms) }, track: { stringValue: track },
      } },
      updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
    }],
  }, auth);
  check(Array.isArray(result.writeResults) && result.writeResults.length === 1);
}

export async function loadTrack(course, uid, ms) {
  const parent = path(course);
  check(validUid(uid), 'denied');
  const doc = await request(db + parent + '/ghosts/' + uid, undefined, null, 'own');
  const track = doc?.fields?.track?.stringValue;
  if (doc?.fields?.ms?.integerValue !== String(ms) || typeof track !== 'string' || track.length > limits.track) return null;
  return track;
}

export async function loadBoard(course) {
  const parent = path(course);
  const rows = await request(db + parent + ':runQuery', { structuredQuery: {
    from, orderBy: [{ field: { fieldPath: 'ms' }, direction: 'ASCENDING' }], limit: limits.top,
  } });
  check(Array.isArray(rows) && rows.length <= limits.top);
  const top = [];
  for (const row of rows) {
    if (rows.length === 1 && row && !('document' in Object(row)) && token(row.readTime)) continue;
    // One odd record must not hide the board from everybody else.
    let entry;
    try { entry = score(row?.document, parent, course); } catch { continue; }
    if (top.some(item => item.uid === entry.uid)) continue;
    top.push(entry);
  }
  top.sort((a, b) => a.ms - b.ms);
  const auth = await login(false);
  const entry = auth && await own(parent, course, auth);
  const mine = entry ? { ms: entry.ms, nick: entry.nick, rank: await rank(parent, auth, entry.ms) } : null;
  return { top, mine, uid: auth?.uid ?? null };
}
