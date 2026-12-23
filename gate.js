'use strict';
/* GPS gate: after login nothing can be tapped until location is on */
let gateTimer = null, gateSeen = 0, gateBusy = false;
const GATE_OFF = 'Location is switched off';
function gate(title, text, waiting) {
  $('gateTitle').textContent = title; $('gateText').textContent = text;
  $('gateSpin').hidden = !waiting; $('gateIcon').hidden = !!waiting; $('gateBtn').disabled = !!waiting;
  $('gate').hidden = false; $('side').inert = true; document.querySelector('main').inert = true;
  if (!waiting && !$('gate').contains(document.activeElement)) $('gateBtn').focus();
}
function gateOpen() { $('gate').hidden = true; $('side').inert = false; document.querySelector('main').inert = false; }
function gateStop() { clearInterval(gateTimer); gateTimer = null; gateSeen = 0; gateOpen(); }
function gateStart() {
  if (gateTimer) return;
  gateTimer = setInterval(() => { if (!document.hidden) gateCheck(); }, 15000);
  gate('Checking your location', 'Please wait. If your browser asks, tap Allow.', true);
  gateCheck(true);
}
function gateCheck(asked) {
  if (!navigator.geolocation) return gate(GATE_OFF, 'This browser has no location service. Please use Chrome or Safari on your phone.');
  if (gateBusy) return;
  gateBusy = true;
  navigator.geolocation.getCurrentPosition(() => {
    gateBusy = false; gateSeen = Date.now(); if (gateTimer) gateOpen();
  }, e => {
    gateBusy = false;
    if (!gateTimer) return;
    if (e.code === 1) return gate('Location is not allowed', 'Location is compulsory for attendance. Open the site settings from the lock or tune icon beside the web address, set Location to Allow, then tap the button. On iPhone: Settings, Privacy, Location Services, then your browser.');
    // One slow reading indoors is normal: block only if there was no location for a minute.
    if (Date.now() - gateSeen > 60000) gate(GATE_OFF, 'Location is compulsory for attendance. Turn on Location (GPS) on your phone, then tap the button.');
  }, { enableHighAccuracy: !!asked, maximumAge: asked ? 0 : 10000, timeout: 15000 });
}
$('gateBtn').onclick = () => { gate('Checking your location', 'Please wait. If your phone asks, tap Allow or Turn on.', true); gateCheck(true); };
$('gateOut').onclick = () => $('logout').click();
document.addEventListener('visibilitychange', () => { if (!document.hidden && gateTimer) gateCheck(); });
if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { p.onchange = () => { if (gateTimer) gateCheck(true); }; }).catch(() => {});
