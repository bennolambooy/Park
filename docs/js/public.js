import {handtekening, kiesLogovariant} from './signature.js?v=20261009-1';
import {leesPubliek, kopieer, kopieerHtmlTekst, esc} from './shared.js?v=20260917-11';
import {toegang} from './gate.js?v=20261207-1';
import {algemeneTekst} from './general.js?v=20260917-11';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let actief = null, persoon = null, agenda = null, logo = kiesLogovariant(), klaar = false;
let allePersonen = [], kaarten = [];
const basis = new URL('./', location.href).href;
const maakHandtekening=(p,opties={})=>handtekening(p,{basis,algemeen:agenda?.algemeen,toonAdres:agenda?.toon_adres===true,logovariant:logo,...opties});

function teken() {
  const versie = (agenda?.versie || agenda?.bijgewerkt || '') + '-' + new Date().toISOString().slice(0, 10);
  $('handtekening').innerHTML = maakHandtekening(persoon,{versie}).html;
  if (agenda?.waarschuwing) {
    $('melding').hidden = false;
    $('melding').textContent = agenda.waarschuwing;
  }
}

async function start() {
  try {
    agenda = await leesPubliek('agenda.json');
    allePersonen = (await leesPubliek('personen.json')).personen;
    const id = params.get('persoon');
    if (id) {
      persoon = allePersonen.find(p => p.id === id);
      if (!persoon) throw new Error('Deze persoonlijke link bestaat niet meer. Vraag de beheerder om je nieuwe link.');
      $('naamregel').textContent = persoon.naam; $('naamregel').hidden = false;
    } else if (params.has('voorbeeld')) {
      persoon = {id: 'voorbeeld-profiel', naam: 'Robin van het Park', functie: 'Medewerker · Stichting het Park',
        telefoon: '010 123 45 67'};
      $('melding').hidden = false;
      $('melding').textContent = 'Voorbeeld met fictieve gegevens.';
    }
    logo = kiesLogovariant(agenda.logostijl);
    teken();
    $('kopieer').disabled = false;
    $('andere-kleur').hidden = (agenda.logostijl ?? 'random') !== 'random';
    klaar = true;
    renderOverzicht();
  } catch (error) {
    $('melding').hidden = false;
    $('melding').textContent = error.message;
    $('kopieer').disabled = true;
    $('handtekening').textContent = 'Geen handtekening beschikbaar.';
  }
}

function renderOverzicht() {
  const overzicht = $('overzicht');
  overzicht.hidden = Boolean(params.get('persoon') || params.has('voorbeeld'));
  $('detail').hidden = !overzicht.hidden;
  if (overzicht.hidden) return;
  // One choice per person, following the global style. Copy keeps this choice.
  kaarten = [null, ...allePersonen].map(p => ({persoon:p, variant:logo}));
  const open = actief;
  const rij = (p, n) => {
    const naam = p ? p.naam : algemeneTekst(agenda?.algemeen).naam;
    return '<li class="collega"><button type="button" class="naam-voorbeeld" data-preview="'+n+'" aria-expanded="false" aria-controls="voorbeeld-'+n+'">'+esc(naam)+'</button>'+
      '<div class="kaart-voorbeeld" id="voorbeeld-'+n+'" hidden><div class="vel"><div class="signature-wrap" id="kaart-'+n+'" tabindex="0">'+maakHandtekening(p,{versie:agenda?.versie || ''}).html+'</div></div>'+
      '<div class="actions"><button data-copy="'+n+'" aria-label="Kopieer handtekening van '+esc(naam)+'">Kopieer</button></div>'+
      '<p class="status" id="kaart-status-'+n+'" role="status"></p></div></li>';
  };
  // Colleagues first, the general signature last.
  overzicht.innerHTML = allePersonen.map((p, i) => rij(p, i+1)).join('') + rij(null, 0);
  actief = null;
  if (open !== null && open < kaarten.length) toonVoorbeeld(open);
}

function toonVoorbeeld(n) {
  for (const knop of $('overzicht').querySelectorAll('[data-preview]')) {
    const zelf = Number(knop.dataset.preview) === n && actief !== n;
    $('voorbeeld-'+knop.dataset.preview).hidden = !zelf;
    knop.setAttribute('aria-expanded', String(zelf));
  }
  actief = actief === n ? null : n;
}
$('overzicht').addEventListener('click', async event => {
  const button = event.target.closest('[data-copy],[data-preview]');
  if (!button) return;
  if(button.hasAttribute('data-preview')){ toonVoorbeeld(Number(button.dataset.preview)); return; }
  const i = Number(button.dataset.copy);
  const kaart = kaarten[i];
  const sig = maakHandtekening(kaart.persoon, {logovariant:kaart.variant});
  const preview = $('kaart-' + i);
  preview.innerHTML = sig.html;
  const status = await kopieer(sig.html, sig.tekst, preview);
  $('kaart-status-' + i).textContent = status;
  bevestig(button, status);
});
// The button itself confirms the copy, so nobody has to look for the status line.
function bevestig(knop, status) {
  if (!status.startsWith('Gekopieerd.')) return;
  knop.dataset.label ??= knop.textContent;
  knop.textContent = 'Gekopieerd ✓';
  knop.classList.add('gekopieerd');
  clearTimeout(knop.timer);
  knop.timer = setTimeout(() => { knop.textContent = knop.dataset.label; knop.classList.remove('gekopieerd'); }, 4000);
}
$('kopieer-html').addEventListener('click', async () => {
  if (!klaar) return;
  // On the overview this copies the open name, otherwise the general signature.
  const p = $('overzicht').hidden ? persoon : kaarten[actief ?? 0]?.persoon ?? null;
  const tekst = await kopieerHtmlTekst(maakHandtekening(p).html);
  if ($('overzicht').hidden) $('status').textContent = tekst;
  else { $('kopieer-html').textContent = tekst; }
});

$('kopieer').addEventListener('click', async () => {
  if (!klaar) return;
  // Copy exactly the visible choice, including an explicitly selected colour.
  const signature = maakHandtekening(persoon);
  // Manual selection fallback also needs stable URLs, not preview cache-busters.
  $('handtekening').innerHTML = signature.html;
  const status = await kopieer(signature.html, signature.tekst, $('handtekening'));
  $('status').textContent = status;
  bevestig($('kopieer'), status);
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
      teken(); renderOverzicht();
    }
  } catch {}
}, 60000);
await toegang();
start();
