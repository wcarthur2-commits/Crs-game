// App state: content (D), progress (P, localStorage only), indexes, navigation.
import { emptyProgress, dayKey } from './engine.js?v=v9';

export const STORE_KEY = 'crs-game-progress-v1';
export const D = {};
export const IX = { el: {}, lv: {}, q: {}, fc: {}, tree: {}, prov: {}, src: {}, news: {}, dg: {}, role: {}, ind: {}, badge: {}, term: {} };
export let P = emptyProgress();
export let storageOk = true;

export const REQUIRED = ['meta', 'elements', 'provisions', 'levels', 'quiz', 'flashcards', 'trees', 'diagrams', 'case', 'news',
  'timeline', 'comparison', 'library', 'badges', 'roles', 'industries', 'sources', 'sessions', 'unverified', 'changelog', 'terms'];

export const TRACK = {
  CRS2: { short: 'CRS 2.0', color: 'var(--crs)', icon: 'bank' },
  CARF: { short: 'CARF', color: 'var(--carf)', icon: 'coin' },
  INTEG: { short: '一併管理', color: 'var(--integ)', icon: 'merge' },
};
export const trackName = (t) => (D.meta && D.meta.tracks && D.meta.tracks[t]) || (TRACK[t] && TRACK[t].short) || t;

export async function loadContent() {
  const metaRes = await fetch('./content/meta.json', { cache: 'no-cache' });
  if (!metaRes.ok) throw new Error('content/meta.json HTTP ' + metaRes.status);
  D.meta = await metaRes.json();
  const cv = encodeURIComponent(D.meta.content_version || '0');
  const names = REQUIRED.filter((n) => n !== 'meta');
  await Promise.all(names.map(async (n) => {
    const r = await fetch(`./content/${n}.json?cv=${cv}`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`content/${n}.json HTTP ${r.status}`);
    D[n] = await r.json();
  }));
  index();
}
function index() {
  const map = (arr, key = 'id') => Object.fromEntries((arr || []).map((x) => [x[key], x]));
  IX.el = map(D.elements.items); IX.lv = map(D.levels.items); IX.q = map(D.quiz.items); IX.fc = map(D.flashcards.items);
  IX.tree = map(D.trees.items); IX.prov = map(D.provisions.items); IX.src = D.sources.items || {}; IX.news = map(D.news.items);
  IX.dg = map(D.diagrams.items); IX.role = map(D.roles.items); IX.ind = map(D.industries.items); IX.badge = map(D.badges.items);
  IX.adv = map(D.quiz.adventure || []); IX.term = map(D.terms.items);
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) P = Object.assign(emptyProgress(), JSON.parse(raw));
  } catch (e) { storageOk = false; }
  return P;
}
export function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(P)); storageOk = true; } catch (e) { storageOk = false; }
}

export const route = () => (TRACK[P.route] ? P.route : 'CRS2');
export function setRoute(r) { P.route = r; save(); window.dispatchEvent(new Event('rerender')); }

export function nav(hash) { if (location.hash === hash) window.dispatchEvent(new Event('rerender')); else location.hash = hash; }

// changelog "new" markers: ONLY the latest update counts as new = the non-baseline entries dated the max date
// (several pushes on the same day are one update). Older entries keep browsing access but never get a red dot.
export const RECENT_DAYS = 7; // browsing window of the 更新紀錄 list
export const logKey = (e) => `${e.date}|${e.file}|${e.item_id}|${e.change}`;
export function recentCut() { const d = new Date(); d.setDate(d.getDate() - RECENT_DAYS); return dayKey(d); }
let _lc = null; // memo per changelog object: { nb, latest, live, batchOf }
function lc() {
  const c = D.changelog;
  if (_lc && _lc.c === c) return _lc;
  const nb = ((c && c.entries) || []).filter((e) => e.baseline !== true);
  const latest = nb.reduce((m, e) => (e.date > m ? e.date : m), '');
  _lc = { c, nb, latest, live: nb.filter((e) => e.date === latest), batchOf: null };
  return _lc;
}
export const latestLogDate = () => lc().latest;
export const liveLog = () => lc().live;                       // the latest update (new)
export const recentLog = () => { const m = lc(), cut = recentCut(); return m.nb.filter((e) => e.date > cut || e.date === m.latest); }; // 更新紀錄 browsing list
export const unseenLog = () => liveLog().filter((e) => !P.seenLog[logKey(e)]);
// item id → batch id (batch summary changelog entries carry `batch`, items carry the same `batch`)
function batchOf() {
  const m = lc(); if (m.batchOf) return m.batchOf;
  const map = new Map();
  [D.quiz && D.quiz.items, D.flashcards && D.flashcards.items, D.levels && D.levels.items, D.trees && D.trees.items].forEach((arr) => (arr || []).forEach((x) => { if (x.batch) map.set(x.id, x.batch); }));
  return (m.batchOf = map);
}
export const isNewItem = (id) => {
  const un = unseenLog().filter((e) => e.change !== 'removed'); if (!un.length) return false;
  if (un.some((e) => e.item_id === id)) return true;
  const b = batchOf().get(id); return !!b && un.some((e) => e.batch === b);
};
export const unreadNews = () => D.news.items.filter((n) => !P.newsRead[n.id]);
export function sourceInfo(id) { return id ? IX.src[id] || null : null; }
