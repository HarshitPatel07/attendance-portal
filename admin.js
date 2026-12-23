'use strict';
/* overview */
let people = [];
async function loadDash() {
  const d = await api('dashboard');
  people = d.people; $('sheetLink').href = d.url;
  $('badge').textContent = d.pending; $('badge').hidden = !d.pending;
  return d;
}
PAGES.dash = async () => {
  const d = await loadDash(), n = s => people.filter(p => p.today === s).length, absent = people.filter(p => p.today === 'Not marked');
  tiles('dashTiles', [[people.length, 'Employees'], [n('IN'), 'Timed in now'], [n('OUT'), 'Completed today'], [d.leave.length, 'On leave today'], [absent.length, 'Not marked today'], [d.pending, 'Requests pending']]);
  const max = Math.max(1, ...d.week.map(w => w.count));
  $('week').replaceChildren(...d.week.map(w => {
    const bar = el('i'); bar.style.height = `${w.count / max * 110}px`;
    return el('div', '', el('b', '', String(w.count)), bar, new Date(w.day + 'T12:00:00+05:30').toLocaleDateString('en-IN', { ...ZONE, weekday: 'short', day: 'numeric' }));
  }));
  list('absent', absent.slice(0, 50).map(p => el('li', '', el('div', '', p.name, el('small', '', p.code)), el('small', '', 'Last: ' + dmy(p.last)))), people.length ? 'Everyone has marked attendance.' : 'No employees yet.');
  table('todayTable', ['Name', 'Employee ID', 'Time In', 'Time Out', 'Status', 'Assignment', 'Location', 'In selfie', 'Out selfie'],
    d.today.map(r => [r.name, r.code, r.timeIn, r.timeOut, tag(r.status), r.assignment, r.location, link(r.selfieIn, 'View'), link(r.selfieOut, 'View')]), 'No one has timed in today.');
  show('dash');
};

/* register */
PAGES.admin = async () => { if (!$('from').value) $('from').value = $('to').value = today(); await loadRegister(); show('admin'); };
async function loadRegister() {
  const r = await api('adminList', { from: $('from').value, to: $('to').value });
  S.rows = r.rows; S.head = r.head; $('sheetLink').href = r.url; drawRegister();
}
onSubmit('adminForm', loadRegister);
$('search').oninput = drawRegister;
const matches = (r, q) => `${r.name} ${r.code} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase());
const found = () => S.rows.filter(r => matches(r, $('search').value));
function drawRegister() {
  const rows = found(), n = s => rows.filter(r => r.status === s).length;
  table('regTable', ['Date', 'Employee ID', 'Name', 'Time In', 'Time Out', 'Status', 'Half day', 'Assignment', 'SER No', 'Time In location', 'Time Out location', 'In selfie', 'Out selfie'],
    rows.map(r => [r.date, r.code, r.name, r.timeIn, r.timeOut, tag(r.status), r.half, r.assignment, r.ser, r.location, r.outLocation, link(r.selfieIn, 'View'), link(r.selfieOut, 'View')]), 'No entries for these dates.');
  $('count').textContent = `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}: ${n('IN')} still in, ${n('OUT')} completed, ${n('Missed')} missed Time Out.`;
}
$('csv').onclick = () => {
  const q = (v, keep) => {
    v = String(v);
    if (/^[=+\-@]/.test(v)) v = "'" + v;
    if (keep && /^\d{11,}$/.test(v)) return `"=""${v}"""`;   // Excel would round long SER numbers
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const lines = [[...S.head, 'Date'].map(h => q(h)), ...found().map(r => [...r.cells.map((v, i) => q(v, i === 14)), q(r.date)])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `Attendance ${$('from').value} to ${$('to').value}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

/* employees */
PAGES.people = async () => { await loadDash(); drawPeople(); show('people'); };
$('findPeople').oninput = drawPeople;
function drawPeople() {
  table('peopleTable', ['Name', 'Employee ID', 'Email', 'Today', 'Days present', 'Hours', 'Missed Time Out', 'Last attendance', 'Last assignment'],
    people.filter(p => matches(p, $('findPeople').value)).map(p => [p.name, p.code, p.email, tag(p.today), String(p.days), hours(p.minutes), String(p.missed), dmy(p.last), p.assignment]), 'No employees found.');
}

/* approvals */
PAGES.approvals = async () => {
  const { requests } = await api('adminRequests');
  const wait = requests.filter(r => r.status === 'Pending');
  $('badge').textContent = wait.length; $('badge').hidden = !wait.length;
  list('appList', [...wait, ...requests.filter(r => r.status !== 'Pending')].map(r => {
    const info = el('div', '', el('b', '', `${r.name} (${r.code})`), el('small', '', `${r.type}: ${span(r)}`), el('small', '', 'Reason: ' + r.reason));
    if (r.status !== 'Pending') return el('li', '', info, tag(r.status));
    const btn = (text, approve, cls) => { const b = el('button', cls, text); b.onclick = () => busy(b, async () => { await api('decide', { id: r.id, approve }); await PAGES.approvals(); toast(approve ? 'Request approved.' : 'Request rejected.'); }); b.dataset.wait = approve ? 'Approving...' : 'Rejecting...'; return b; };
    return el('li', '', info, el('div', 'act', btn('Approve', true), btn('Reject', false, 'second')));
  }), 'No requests yet.');
  show('approvals');
};

/* start */
(async () => {
  const ready = () => { document.body.classList.remove('booting'); $('boot').hidden = true; };
  if (!window.API_URL) ready();
  if (!window.API_URL) { show('login'); $('mailForm').hidden = true; say('The portal is not connected yet. Please contact the admin.'); return; }
  if (!S.token) { show('login'); return ready(); }
  try { await home(); } catch (e) { show(S.token ? 'offline' : 'login'); say(e.message); }
  ready();
  if (S.me && S.me.admin) loadDash().catch(() => {});   // approvals count, in the background
})();
