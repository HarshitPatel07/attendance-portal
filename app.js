'use strict';
const $ = id => document.getElementById(id);
const SECTIONS = [...document.querySelectorAll('main > section')].map(s => s.id);
const S = { token: localStorage.getItem('att_token') || '', me: null, type: '', pos: null, watch: null, stream: null, form: null, ticket: '', image: '', rows: [], head: [] };
const PAGES = {};                                   // page id -> loader, filled by pages.js and admin.js
const ZONE = { timeZone: 'Asia/Kolkata' };
const today = () => new Date().toLocaleDateString('en-CA', ZONE);
const dmy = d => d ? d.split('-').reverse().join('-') : '';
const hours = m => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
const LABEL = { OUT: 'Completed', IN: 'Timed in', Missed: 'Missed Time Out', Leave: 'On leave', 'Not marked': 'Not marked', Pending: 'Pending', Approved: 'Approved', Rejected: 'Rejected' };
const TONE = { Pending: 'IN', Approved: 'OUT', Rejected: 'Missed', 'Not marked': 'none' };

// Builds an element from text and child nodes only, so typed names can never run as code.
function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k != null)); return e; }
const tag = s => el('span', 'tag s-' + (TONE[s] || s), LABEL[s] || s);
const link = (url, text) => { if (!/^https:\/\//.test(url || '')) return ''; const a = el('a', '', text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; };
function table(id, head, rows, empty) {
  const body = rows.length ? rows.map(r => el('tr', '', ...r.map((c, i) => el('td', /location|assignment/i.test(head[i]) ? 'wide' : '', c)))) : [el('tr', '', Object.assign(el('td', '', empty), { colSpan: head.length }))];
  $(id).replaceChildren(el('thead', '', el('tr', '', ...head.map(h => el('th', '', h)))), el('tbody', '', ...body));
}
function list(id, items, empty) { $(id).replaceChildren(...(items.length ? items : [el('li', 'note', empty)])); }
function tiles(id, items) { $(id).replaceChildren(...items.map(([n, t]) => el('div', 'tile', el('b', '', String(n)), t))); }

function show(id) {
  SECTIONS.forEach(s => { $(s).hidden = s !== id; });
  document.body.classList.toggle('out', id === 'login');
  document.querySelectorAll('[data-go]').forEach(b => { b.classList.toggle('on', b.dataset.go === id); b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  if (id !== 'camera') stopCamera();
  if (id !== 'entry' && id !== 'camera') stopGps();
  scrollTo(0, 0);
}
// Loader: shown over the page while waiting, with a line saying what is happening.
let waits = 0, loaderTimer;
async function loading(text, fn) {
  waits++; $('loaderText').textContent = text;
  if (waits === 1) loaderTimer = setTimeout(() => { $('loader').hidden = false; }, 120);
  try { return await fn(); }
  finally { if (--waits === 0) { clearTimeout(loaderTimer); $('loader').hidden = true; } }
}
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000); }
function say(t) { $('msg').textContent = t || ''; $('msg').hidden = !t; if (t) $('msg').scrollIntoView({ block: 'nearest' }); }

async function api(action, data) {
  let r;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 60000);
  try {
    const res = await fetch(window.API_URL, { method: 'POST', signal: stop.signal, body: JSON.stringify({ action, token: S.token, ...data }) });
    r = await res.json();
  } catch (e) { throw new Error('No connection to the server. Check your internet and try again.'); }
  finally { clearTimeout(timer); }
  if (r.ok) return r;
  if (r.code === 'LOGIN') { setToken(''); show('login'); }
  throw Object.assign(new Error(r.error), { code: r.code });
}
function setToken(t) { S.token = t; t ? localStorage.setItem('att_token', t) : localStorage.removeItem('att_token'); }

// Runs one action per button: disables it while working and shows any error.
async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true'); say('');
  try { await loading(btn.dataset.wait || 'Please wait...', fn); } catch (e) { say(e.message); }
  finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}
const onSubmit = (id, fn) => $(id).addEventListener('submit', e => { e.preventDefault(); busy(e.target.querySelector('button:not([type=button])'), fn); });
const onClick = (id, fn) => $(id).addEventListener('click', () => busy($(id), fn));

/* login */
onSubmit('mailForm', async () => {
  await api('requestCode', { email: $('email').value });
  $('sentTo').textContent = $('email').value; $('mailForm').hidden = true; $('codeForm').hidden = false; $('code').value = ''; $('code').focus();
});
onSubmit('codeForm', async () => {
  setToken((await api('verifyCode', { email: $('email').value, code: $('code').value })).token);
  resetLogin(); await home();
});
function resetLogin() { $('mailForm').hidden = false; $('codeForm').hidden = true; }
$('otherMail').onclick = () => { say(''); resetLogin(); };
onClick('logout', async () => { try { await api('logout'); } finally { setToken(''); localStorage.removeItem('att_who'); resetLogin(); show('login'); } });

/* navigation */
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => busy(b, () => PAGES[b.dataset.go]())));

/* home */
async function home() {
  const [me, m] = await Promise.all([api('me'), api('month', { month: today().slice(0, 7) })]);
  S.me = me;
  const o = me.open, name = me.recent[0] ? me.recent[0].name : '';
  $('whoName').textContent = me.email; $('adminNav').hidden = !me.admin;
  $('hello').textContent = name ? `Welcome, ${name}` : 'Welcome';
  $('todayText').textContent = new Date().toLocaleDateString('en-IN', { ...ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('state').textContent = o ? `Timed in since ${o.timeIn} (${o.date}) for ${o.assignment}.` : 'You are not timed in.';
  $('start').textContent = o ? 'Time Out' : 'Time In';
  const days = new Set(m.rows.map(r => r.day)).size, mins = m.rows.reduce((a, r) => a + r.minutes, 0);
  tiles('myTiles', [[days, 'Days present this month'], [hours(mins), 'Hours this month'], [m.rows.filter(r => r.status === 'Missed').length, 'Missed Time Out'], [m.requests.filter(r => r.status === 'Pending').length, 'Requests pending']]);
  list('recent', me.recent.map(r => el('li', '', el('div', '', `${r.date}: ${r.timeIn} to ${r.timeOut || '...'}`, el('small', '', r.assignment)), tag(r.status))), 'No entries yet. Press Time In to start.');
  show('home');
}
PAGES.home = home;
onClick('toHome', home);
onClick('again', home);
document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => busy(b, home)));
