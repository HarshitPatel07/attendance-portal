'use strict';
/* my attendance: month calendar and table */
PAGES.mine = async () => { if (!$('month').value) $('month').value = today().slice(0, 7); $('month').max = today().slice(0, 7); await loadMonth(); show('mine'); };
$('month').addEventListener('change', async () => { say(''); try { if ($('month').value) await loading('Loading your attendance...', loadMonth); } catch (e) { say(e.message); } });

async function loadMonth() {
  const m = $('month').value, { rows, requests } = await api('month', { month: m });
  if (m !== $('month').value) return;               // a newer month was chosen meanwhile
  const [y, mo] = m.split('-').map(Number), count = new Date(Date.UTC(y, mo, 0)).getUTCDate(), first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => el('span', '', d));
  for (let d = 1; d <= count; d++) {
    const day = `${m}-${String(d).padStart(2, '0')}`, mine = rows.filter(r => r.day === day);
    const leave = requests.some(r => r.type !== 'Missed Time Out' && r.status === 'Approved' && r.from <= day && r.to >= day);
    const s = ['Missed', 'IN', 'OUT'].find(x => mine.some(r => r.status === x)) || (leave ? 'Leave' : '');
    const c = el('div', s ? 's-' + s : '', el('b', '', String(d)), el('small', '', mine.length ? `${mine[0].timeIn} ${mine[mine.length - 1].timeOut}` : leave ? 'Leave' : ''));
    if (s) c.setAttribute('aria-label', `${dmy(day)}: ${LABEL[s]}`);
    if (d === 1) c.style.gridColumnStart = first + 1;
    cells.push(c);
  }
  $('cal').replaceChildren(...cells);
  table('mineTable', ['Date', 'Time In', 'Time Out', 'Hours', 'Status', 'Assignment', 'SER No', 'Time In location', 'Time Out location'],
    [...rows].reverse().map(r => [r.date, r.timeIn, r.timeOut, r.minutes ? hours(r.minutes) : '', tag(r.status), r.assignment, r.ser, r.location, r.outLocation]), 'No attendance in this month.');
}

/* requests */
let missed = [];
PAGES.requests = async () => {
  const now = today().slice(0, 7), d = new Date(now + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1);
  const [a, b, me] = await Promise.all([api('month', { month: now }), api('month', { month: d.toISOString().slice(0, 7) }), api('me')]);
  missed = [...b.rows, ...a.rows].filter(r => r.status === 'Missed').reverse();
  $('reqEntry').replaceChildren(...missed.map(r => Object.assign(el('option', '', `${r.date}, in ${r.timeIn}, ${r.assignment}`), { value: r.id })));
  $('reqWho').hidden = me.recent.length > 0;
  list('myReq', a.requests.map(r => el('li', '', el('div', '', r.type + ': ' + span(r), el('small', '', r.reason), r.note ? el('small', '', 'Admin: ' + r.note) : null), tag(r.status))), 'You have not sent any request.');
  if (!$('reqFrom').value) $('reqFrom').value = $('reqTo').value = today();
  kind(); show('requests');
};
function span(r) { return r.type === 'Missed Time Out' ? `${dmy(r.from)}, out at ${r.outTime}` : r.from === r.to ? dmy(r.from) : `${dmy(r.from)} to ${dmy(r.to)}`; }
function kind() { const m = $('reqType').value === 'Missed Time Out'; $('missBox').hidden = !m; $('leaveBox').hidden = m; }
$('reqType').onchange = kind;
onSubmit('reqForm', async () => {
  const m = $('reqType').value === 'Missed Time Out';
  if (m && !missed.length) throw new Error('You have no missed Time Out to correct.');
  await api('requestNew', { type: $('reqType').value, reason: $('reason').value, name: $('reqName').value, code: $('reqCode').value,
    ...(m ? { entry: $('reqEntry').value, outTime: $('reqOut').value } : { from: $('reqFrom').value, to: $('reqTo').value }) });
  $('reason').value = '';
  await PAGES.requests();
  toast('Request sent for approval.');
});

/* my login: devices where this person is logged in */
PAGES.account = async () => {
  const a = await api('sessions');
  $('accEmail').textContent = a.email;
  $('accRule').textContent = `You can stay logged in on ${a.max} devices. A new login removes the oldest one. A login ends after ${a.days} days, or after ${a.idle} days without use.`;
  list('devices', a.list.map(s => {
    const info = el('div', '', s.device, el('small', '', `Logged in ${s.login}, last used ${s.used}, ends ${s.ends}`));
    if (s.current) return el('li', '', info, el('span', 'tag s-OUT', 'This device'));
    const b = el('button', 'second', 'Log out'); b.dataset.wait = 'Logging out that device...';
    b.onclick = () => busy(b, async () => { await api('sessionEnd', { id: s.id }); await PAGES.account(); toast('That device is logged out.'); });
    return el('li', '', info, el('div', 'act', b));
  }), '');
  $('endOthers').hidden = a.list.length < 2;
  show('account');
};
onClick('endOthers', async () => { await api('sessionEnd', { id: 'others' }); await PAGES.account(); toast('All other devices are logged out.'); });
