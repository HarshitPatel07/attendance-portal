'use strict';
/* form */
$('start').addEventListener('click', () => {
  const o = S.me.open, saved = JSON.parse(localStorage.getItem('att_who') || '{}');
  S.type = o ? 'OUT' : 'IN';
  $('entryTitle').textContent = o ? 'Time Out details' : 'Time In details';
  $('name').value = o ? o.name : saved.name || '';
  $('emp').value = o ? o.code : saved.code || '';
  $('assignment').value = o ? o.assignment : '';
  $('ser').value = o ? o.ser : '';
  ['name', 'emp', 'assignment', 'ser'].forEach(i => { $(i).readOnly = !!o; });
  $('location').value = ''; $('half').checked = false;
  say(''); show('entry'); startGps();
});

/* GPS: compulsory, taken fresh for each selfie */
const GPS_MAX_AGE = 60000;
function gpsBox(text, cls) { $('gps').textContent = text; $('gps').className = 'gps ' + (cls || ''); $('gpsRetry').hidden = cls !== 'bad'; if (!cls) $('gps').prepend(el('span', 'spin small')); }
function stopGps() { if (S.watch !== null) navigator.geolocation.clearWatch(S.watch); S.watch = null; }
function startGps() {
  stopGps(); S.pos = null; $('toCamera').disabled = true;
  if (!navigator.geolocation) return gpsBox('This phone or browser has no GPS. Attendance cannot be marked here.', 'bad');
  gpsBox('Finding your location. Please wait...');
  let asked = false;
  S.watch = navigator.geolocation.watchPosition(async p => {
    S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    if (asked) return;
    asked = true;
    try {
      const a = (await api('address', S.pos)).address;
      if (!$('location').value) $('location').value = a;
      gpsBox(a ? 'Location found. Check the address below.' : 'GPS found. Please type the location below.', 'ok');
      $('toCamera').disabled = false;
    } catch (e) { asked = false; gpsBox(e.message, 'bad'); }
  }, e => {
    if (S.pos && e.code !== 1) return;
    S.pos = null; $('toCamera').disabled = true;
    gpsBox(e.code === 1
      ? 'Location is compulsory. Turn on location on your phone and allow it for this site in the browser settings, then try again.'
      : 'Location was not found. Turn on GPS or move to an open place, then try again.', 'bad');
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
$('gpsRetry').onclick = startGps;
// A watch may stay silent while the phone is still, so ask again if the reading is old.
async function freshGps() {
  if (S.pos && Date.now() - S.pos.at < GPS_MAX_AGE) return;
  await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => {
    S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; ok();
  }, () => no(new Error('Location was lost. Please turn on GPS and try again.')), { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }));
}

/* camera */
function stopCamera() { if (S.stream) S.stream.getTracks().forEach(t => t.stop()); S.stream = null; $('video').srcObject = null; }
async function openCamera() {
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } });
  } catch (e) { throw new Error('Camera could not open. Please allow the camera for this site and try again.'); }
  show('camera'); S.stream = stream; $('video').srcObject = stream; await $('video').play();
}
onSubmit('entryForm', async () => {
  S.form = { name: $('name').value, code: $('emp').value, assignment: $('assignment').value, location: $('location').value, ser: $('ser').value, half: $('half').checked };
  if (S.type === 'IN') localStorage.setItem('att_who', JSON.stringify({ name: S.form.name, code: S.form.code }));
  await openCamera();
});
onClick('shoot', async () => {
  const v = $('video'), c = document.createElement('canvas');
  if (!v.videoWidth) throw new Error('Camera is still starting. Please try again.');
  const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  v.pause();                                        // keep the captured picture on screen while waiting
  let r;
  try { await freshGps(); r = await api('stamp', { ...S.form, ...S.pos, type: S.type }); }
  catch (e) { v.play(); throw e; }
  S.ticket = r.ticket; S.image = drawStamp(c, r.stamp);
  $('photo').src = S.image; show('preview');
});
onClick('retake', async () => { await openCamera(); });

/* details printed on the selfie: added below the picture so the face is never covered */
function drawStamp(photo, s) {
  const w = Math.max(photo.width, 720), h = Math.round(photo.height * w / photo.width), size = Math.round(w / 27), pad = size, gap = Math.round(size * 1.4);
  const out = document.createElement('canvas'), g = out.getContext('2d'), font = b => `${b ? 'bold ' : ''}${size}px Arial, sans-serif`;
  const lines = [], indent = size * 7.2;
  [['Name', s.name], ['Employee ID', s.code], ['Date', s.date], ['Assignment', s.assignment], ['Location', s.location], ['SER No', s.ser], ['GPS', s.gps]].forEach(([k, val]) => {
    g.font = font(false);
    let line = '', first = true;
    const push = () => { lines.push([first ? k + ':-' : '', line]); first = false; line = ''; };
    // Split over-long words too, so nothing runs off the edge.
    for (const word of String(val).split(' ')) {
      if (line && g.measureText(line + ' ' + word).width > w - pad * 2 - indent) push();
      line += line ? ' ' : '';
      for (const ch of word) { if (g.measureText(line + ch).width > w - pad * 2 - indent) push(); line += ch; }
    }
    push();
  });
  const head = Math.round(size * 2.4);
  out.width = w; out.height = h + head + lines.length * gap + pad;
  g.drawImage(photo, 0, 0, w, h);
  g.fillStyle = s.type === 'IN' ? '#00562a' : '#a33a16'; g.fillRect(0, h, w, head);
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `bold ${Math.round(size * 1.35)}px Arial, sans-serif`;
  g.fillText(`TIME ${s.type}  ${s.time}`, pad, h + head / 2);
  g.fillRect(0, h + head, w, out.height - h - head);
  g.fillStyle = '#111';
  lines.forEach(([k, val], i) => {
    const y = h + head + pad / 2 + gap * (i + .5);
    g.font = font(true); g.fillText(k, pad, y); g.font = font(false); g.fillText(val, pad + indent, y);
  });
  return out.toDataURL('image/jpeg', .85);
}

onClick('send', async () => {
  try {
    const r = await api('submit', { ticket: S.ticket, photo: S.image });
    $('doneText').textContent = `Time ${r.type === 'IN' ? 'In' : 'Out'} saved at ${r.time}`;
    show('done');
  } catch (e) {
    if (e.code === 'STATE') await home();
    throw e;
  }
});
$('saveCopy').onclick = () => { const a = document.createElement('a'); a.href = S.image; a.download = `Time ${S.type}.jpg`; a.click(); };
