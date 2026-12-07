import {handtekening, kiesLogovariant} from './signature.js?v=20261009-1';
import {leesPubliek, kopieer, kopieerHtmlTekst, esc} from './shared.js?v=20260917-11';
import {toegang} from './gate.js?v=20261208-1';
import {algemeneTekst} from './general.js?v=20260917-11';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const smal = matchMedia('(max-width: 900px)');
let agenda = null, logo = kiesLogovariant(), klaar = false;
let items = [], gekozen = null;
const basis = new URL('./', location.href).href;
const maakHandtekening=(p,opties={})=>handtekening(p,{basis,algemeen:agenda?.algemeen,toonAdres:agenda?.toon_adres===true,logovariant:logo,...opties});
const VOORBEELD = {id:'voorbeeld-profiel', naam:'Robin van het Park', functie:'Medewerker · Stichting het Park', telefoon:'010 123 45 67'};

function teken() {
  if (gekozen === null) return;
  const versie = (agenda?.versie || agenda?.bijgewerkt || '') + '-' + new Date().toISOString().slice(0, 10);
  $('handtekening').innerHTML = maakHandtekening(items[gekozen].persoon, {versie}).html;
}

function renderLijst() {
  $('lijst').innerHTML = items.map((item, n) =>
    '<li><button type="button" class="naam-rij" data-kies="' + n + '" aria-pressed="' + (n === gekozen) + '" aria-controls="voorbeeld">' +
    '<span class="naam">' + esc(item.naam) + '</span>' +
    (item.functie ? '<span class="sub">' + esc(item.functie) + (item.telefoon ? ' · ' + esc(item.telefoon) : '') + '</span>' : '') + '</button></li>').join('');
  plaatsVoorbeeld();
}

// One preview: in the right column on a computer, under the chosen name on a phone.
function plaatsVoorbeeld() {
  const vb = $('voorbeeld');
  vb.hidden = gekozen === null;
  const rij = $('lijst').querySelector('[data-kies="' + gekozen + '"]')?.closest('li');
  if (smal.matches && rij) rij.append(vb);
  else if (vb.parentElement !== document.querySelector('.werkvlak')) document.querySelector('.werkvlak').append(vb);
}
smal.addEventListener('change', plaatsVoorbeeld);

function kies(n, {scroll = false} = {}) {
  // On a phone a second tap closes the open signature again.
  gekozen = smal.matches && gekozen === n ? null : n;
  for (const b of $('lijst').querySelectorAll('[data-kies]')) b.setAttribute('aria-pressed', String(Number(b.dataset.kies) === gekozen));
  $('status').textContent = '';
  teken(); plaatsVoorbeeld();
  if (scroll && gekozen !== null) $('lijst').querySelector('[data-kies="' + gekozen + '"]').scrollIntoView({block: 'start'});
}

async function start() {
  try {
    agenda = await leesPubliek('agenda.json');
    const personen = (await leesPubliek('personen.json')).personen;
    const algemeen = algemeneTekst(agenda?.algemeen);
    items = [{persoon: null, naam: algemeen.naam}, ...personen.map(p => ({persoon: p, naam: p.naam, functie: p.functie, telefoon: p.telefoon}))];
    logo = kiesLogovariant(agenda.logostijl);
    let start = smal.matches ? null : 0;
    const id = params.get('persoon');
    if (id) {
      start = items.findIndex(item => item.persoon?.id === id);
      if (start < 0) { start = smal.matches ? null : 0; melding('Deze persoonlijke link bestaat niet meer. Kies je naam in de lijst.'); }
    } else if (params.has('voorbeeld')) {
      items.unshift({persoon: VOORBEELD, naam: VOORBEELD.naam, functie: VOORBEELD.functie});
      start = 0;
    }
    if (agenda?.waarschuwing) melding(agenda.waarschuwing);
    gekozen = start;
    renderLijst(); teken();
    $('kopieer').disabled = false;
    $('andere-kleur').hidden = (agenda.logostijl ?? 'random') !== 'random';
    klaar = true;
    if (id && start !== null) $('lijst').querySelector('[data-kies="' + start + '"]').scrollIntoView({block: 'center'});
  } catch (error) {
    melding(error.message);
    $('kopieer').disabled = true;
    $('handtekening').textContent = 'Geen handtekening beschikbaar.';
  }
}
function melding(tekst) { $('melding').hidden = !tekst; $('melding').textContent = tekst; }

document.querySelector('a[href="#installeren"]').addEventListener('click', () => { $('installeren').open = true; });
$('lijst').addEventListener('click', event => {
  const knop = event.target.closest('[data-kies]');
  if (knop) kies(Number(knop.dataset.kies), {scroll: smal.matches});
});
// The button itself confirms the copy, so nobody has to look for the status line.
function bevestig(knop, status) {
  $('status').textContent = status;
  if (!status.startsWith('Gekopieerd.')) return;
  knop.dataset.label ??= knop.textContent;
  knop.textContent = '✓ Gekopieerd';
  knop.classList.add('gekopieerd');
  clearTimeout(knop.timer);
  knop.timer = setTimeout(() => { knop.textContent = knop.dataset.label; knop.classList.remove('gekopieerd'); }, 4000);
}
$('kopieer-html').addEventListener('click', async () => {
  if (!klaar || gekozen === null) return;
  $('status').textContent = await kopieerHtmlTekst(maakHandtekening(items[gekozen].persoon).html);
});
$('kopieer').addEventListener('click', async () => {
  if (!klaar || gekozen === null) return;
  // Copy exactly the visible choice, without preview cache-busters.
  const signature = maakHandtekening(items[gekozen].persoon);
  $('handtekening').innerHTML = signature.html;
  bevestig($('kopieer'), await kopieer(signature.html, signature.tekst, $('handtekening')));
});
$('andere-kleur').addEventListener('click', () => {
  logo = logo === 'groen' ? 'seizoen' : 'groen';
  teken();
});
setInterval(async () => {
  if (document.hidden || !klaar) return;
  try {
    const volgende = await leesPubliek('agenda.json');
    if (volgende.versie !== agenda?.versie || volgende.bijgewerkt !== agenda?.bijgewerkt) {
      agenda = volgende; logo = kiesLogovariant(agenda.logostijl);
      $('andere-kleur').hidden = (agenda.logostijl ?? 'random') !== 'random';
      items[params.has('voorbeeld') ? 1 : 0].naam = algemeneTekst(agenda?.algemeen).naam;
      renderLijst(); teken();
    }
  } catch {}
}, 60000);
await toegang();
start();
