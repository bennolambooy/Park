import {toegang} from './gate.js?v=20261208-1';
import {inloggen, uitloggen, isIngelogd, leesBestand, schrijfBestand} from './github.js?v=20260917-11';
import {persoonlijkeLink, valideerPersoon, handtekening} from './signature.js?v=20261208-1';
import {esc, leesPubliek, wachtOpPublicatie} from './shared.js?v=20260917-11';
import {bloeikalender} from './calendar.js?v=20261208-1';
import {ALGEMENE_VELDEN, algemeneTekst} from './general.js?v=20260917-11';

await toegang({beheer: true});

const $ = id => document.getElementById(id);
const kalender = bloeikalender($('bloeikalender'));
const basis = new URL('./', location.href).href;
let personen = [], personenSha, instellingen = {}, instellingenSha, agenda;
let bewerkId = null, dirty = false, personenBezig = false, instellingenBezig = false;
let personenPublicatie = 0, instellingenPublicatie = 0;
let agendaUitgeklapt = false;
let algemeenDirty = false;
const smal = matchMedia('(max-width: 900px)');
let algemeenNaam = 'Stichting het Park', keuze = smal.matches ? null : 'algemeen';
// Fields grouped by what people recognise in the signature; links rarely change, so they start folded.
const VELD = Object.fromEntries(ALGEMENE_VELDEN.map(([key,label,,max])=>[key,{label,max}]));
const LABELS = {groet:'Groet', naam:'Naam', opening:'Parkpaviljoen',
  adres1:'Straat en huisnummer', adres2:'Postcode en plaats', website_tekst:'Website zoals je hem ziet', website_url:'Link naar de website',
  volgen:'Tekst vóór de sociale media', nieuwsbrief_url:'Link naar de nieuwsbrief', facebook_url:'Facebook', instagram_url:'Instagram', linkedin_url:'LinkedIn'};
const veld=(key,{hint='',breed=false,kaal=false}={})=>'<label class="field'+(breed?' breed':'')+'">'+(kaal?'<span class="visually-hidden">'+esc(LABELS[key]||VELD[key].label)+'</span>':esc(LABELS[key]||VELD[key].label))+
  '<input data-algemeen="'+key+'" type="'+(key.endsWith('_url')?'url':'text')+'" required maxlength="'+VELD[key].max+'"'+(key.endsWith('_url')?' inputmode="url" spellcheck="false"':'')+'>'+
  (hint?'<small class="hint">'+esc(hint)+'</small>':'')+'</label>';
$('algemeen-velden').innerHTML=
  veld('groet',{kaal:true})+veld('opening',{breed:true,kaal:true})+
  '<div class="vinkjes"><label class="vinkje"><input id="toon-adres" type="checkbox" name="toon_adres"> Adres tonen</label><label class="vinkje"><input id="toon-blok" type="checkbox" name="toon_blok"> Bloei en agenda tonen</label></div>'+
  '<details class="groep meer-groep"><summary>Meer</summary>'+
    veld('naam',{breed:true})+
    '<div class="velden-2">'+veld('adres1')+veld('adres2')+'</div>'+
    '<div class="velden-2">'+veld('website_tekst')+veld('website_url')+'</div>'+veld('volgen',{breed:true})+veld('nieuwsbrief_url',{breed:true})+
    '<div class="velden-3">'+veld('facebook_url')+veld('instagram_url')+veld('linkedin_url')+'</div></details>';
// Logo colour stays visible; the fold with rarely changed data comes last.
$('algemeen-velden').querySelector('.meer-groep').before(document.querySelector('.kleurkeuze'));
// A folded field with an error must open, otherwise the browser cannot show the message.
$('algemeen-form').addEventListener('invalid',event=>{const d=event.target.closest('details');if(d)d.open=true;},true);
function toonVoorbeeld(){
  try{
    const algemeen=algemeneTekst(Object.fromEntries([...$('algemeen-velden').querySelectorAll('input[data-algemeen]')].map(el=>[el.dataset.algemeen,el.value])));
    const stijl=gekozenStijl();
    $('algemeen-voorbeeld').innerHTML=handtekening(null,{basis,algemeen,toonAdres:$('toon-adres').checked,toonBlok:$('toon-blok').checked,logovariant:stijl==='random'?'groen':stijl}).html;
  }catch(e){$('algemeen-voorbeeld').innerHTML='<p class="fine">'+esc(e.message)+'</p>';}
}
$('algemeen-form').addEventListener('input',toonVoorbeeld);
$('algemeen-form').addEventListener('change',toonVoorbeeld);
function vulAlgemeen(){
  const data=algemeneTekst(instellingen.algemeen);
  algemeenNaam=data.naam;renderPersonen();
  if(!algemeenDirty){
    for(const veld of $('algemeen-velden').querySelectorAll('input[data-algemeen]'))veld.value=data[veld.dataset.algemeen];
    $('toon-adres').checked=instellingen.toon_adres===true;$('toon-blok').checked=instellingen.toon_blok!==false;
    const stijl=['random','seizoen','groen'].includes(instellingen.logostijl)?instellingen.logostijl:'random';
    document.querySelector('input[name="logostijl"][value="'+stijl+'"]').checked=true;
  }
  toonVoorbeeld();
}
// One editor at a time: on a computer in the right column, on a phone under the chosen name.
function toonEditor(){
  $('algemeen-editor').hidden=keuze!=='algemeen';
  $('persoon-editor').hidden=keuze===null||keuze==='algemeen';
  $('algemeen-editor').classList.toggle('gewijzigd',algemeenDirty);
  $('persoon-editor').classList.toggle('gewijzigd',dirty||keuze==='nieuw');
  for(const b of $('personenlijst').querySelectorAll('[data-kies]'))b.setAttribute('aria-pressed',String(b.dataset.kies===keuze));
  const vlak=$('editorvlak'), rij=$('personenlijst').querySelector('[data-kies="'+keuze+'"]')?.closest('li');
  vlak.hidden=keuze===null;
  if(smal.matches&&rij)rij.append(vlak);
  else if(smal.matches&&keuze==='nieuw')$('personenlijst').before(vlak);
  else if(vlak.parentElement!==document.querySelector('#medewerkers-beheer .werkvlak'))document.querySelector('#medewerkers-beheer .werkvlak').append(vlak);
}
smal.addEventListener('change',toonEditor);
function kiesAlgemeen(){
  if(dirty && !confirm('Je invoer is nog niet opgeslagen. Toch iets anders openen?'))return false;
  dirty=false;keuze=smal.matches&&keuze==='algemeen'?null:'algemeen';toonEditor();return true;
}
$('algemeen-form').addEventListener('input',()=>{algemeenDirty=true;$('algemeen-status').textContent='';toonEditor();});
$('algemeen-annuleren').addEventListener('click',()=>{
  if(instellingenBezig)return;
  algemeenDirty=false;vulAlgemeen();$('algemeen-status').textContent='';toonEditor();
});
$('algemeen-form').addEventListener('submit',async event=>{
  event.preventDefault();if(instellingenBezig)return;
  try{
    const algemeen=algemeneTekst(Object.fromEntries([...$('algemeen-velden').querySelectorAll('input[data-algemeen]')].map(el=>[el.dataset.algemeen,el.value])));
    if(await bewaarInstellingen({algemeen,logostijl:gekozenStijl(),toon_adres:$('toon-adres').checked,toon_blok:$('toon-blok').checked},'algemeen-status')){algemeenDirty=false;vulAlgemeen();}
  }catch(e){$('algemeen-status').textContent=e.message;}
});
function parkVandaag() {
  return new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Amsterdam'}).format(new Date());
}
// Shows the block exactly as it is published; the timestamp only bypasses the browser cache.
function verversVoorbeeld() { $('nu-beeld').src = 'handtekening-mail.png?t=' + Date.now(); }
setInterval(() => { if (!document.hidden && isIngelogd()) verversVoorbeeld(); }, 60000);
function melding(tekst) { $('melding').textContent = tekst; $('melding').hidden = !tekst; }
function sessie() {
  $('login').hidden = isIngelogd();
  $('beheer').hidden = !isIngelogd();
  if(isIngelogd() && location.hash === '#bloeikalender') $('bloeikalender').scrollIntoView();
}
function resetForm() {
  bewerkId = null; dirty = false;
  $('persoon-form').reset();
  $('formulier-titel').textContent = 'Medewerker toevoegen';
  $('persoon-status').textContent = '';
  $('persoon-extra').replaceChildren();
  persoonVoorbeeld();
}
function persoonVoorbeeld(){
  let p={id:'voorbeeld-profiel',naam:$('naam').value||'Naam',functie:$('functie').value||'Functie',telefoon:$('telefoon').value};
  try{$('persoon-voorbeeld').innerHTML=handtekening(p,{basis,algemeen:instellingen.algemeen,toonAdres:instellingen.toon_adres===true,toonBlok:instellingen.toon_blok!==false,logovariant:'groen'}).html;}
  catch(e){$('persoon-voorbeeld').innerHTML='<p class="fine">'+esc(e.message)+'</p>';}
}
function gekozenStijl() {
  return document.querySelector('input[name="logostijl"]:checked')?.value || 'random';
}
function instellingenGewijzigd() {
  return isIngelogd() && (algemeenDirty || gekozenStijl() !== (instellingen.logostijl || 'random') || $('toon-adres').checked !== (instellingen.toon_adres === true) || $('toon-blok').checked !== (instellingen.toon_blok !== false));
}
window.addEventListener('park-uitloggen', event => {
  if(personenBezig || instellingenBezig || kalender.bezig) {
    melding('Wacht tot het opslaan is afgerond.');event.preventDefault();return;
  }
  if((dirty || kalender.dirty || instellingenGewijzigd()) && !confirm('Niet-opgeslagen wijzigingen wissen en uitloggen?')) {
    event.preventDefault();return;
  }
  dirty=false;algemeenDirty=false;kalender.reset();
});
function renderPersonen() {
  const rij=(kies,naam,sub,attr)=>'<li><button type="button" class="naam-rij" data-kies="'+esc(kies)+'" '+attr+' aria-pressed="'+(kies===keuze)+'"><span class="naam">'+esc(naam)+'</span>'+sub+'</button></li>';
  $('personenlijst').innerHTML = rij('algemeen',algemeenNaam,'','id="algemeen-bewerken"')+personen.map(p =>
    rij(p.id,p.naam,'<span class="sub">'+esc(p.functie)+'</span><span class="sub tel">'+esc(p.telefoon||'')+'</span>','data-bewerk="'+esc(p.id)+'"')
  ).join('');
  $('persoon-extra').innerHTML=bewerkId ? '<a class="tekstlink" target="_blank" rel="noopener" href="'+esc(persoonlijkeLink(bewerkId,basis))+'">Bekijk</a><button type="button" class="tekstlink" data-link="'+esc(bewerkId)+'">Kopieer link</button><button type="button" class="tekstlink verwijder-link" data-verwijder="'+esc(bewerkId)+'">Verwijderen</button>' : '';
  for (const button of $('persoon-extra').querySelectorAll('button')) button.disabled = personenBezig;
  toonEditor();
}
function agendaVerborgen(ev) {
  return (instellingen.agenda_verborgen || []).some(item=>item.id===ev.id && item.start===ev.start);
}
function renderAgenda() {
  const id = instellingen.vastgezet_id;
  const vast = id !== undefined ? id : agenda?.events.find(ev => ev.titel === instellingen.vastgezet_titel)?.id;
  const komende = (agenda?.events || []).filter(ev => ev.eind >= parkVandaag()).sort((a,b) => a.start.localeCompare(b.start) || (a.tijd || '').localeCompare(b.tijd || ''));
  const events=komende.filter(ev=>!agendaVerborgen(ev));
  const verborgen=komende.filter(agendaVerborgen);
  const zichtbaar = agendaUitgeklapt ? events : events.slice(0, 5);
  $('agenda-meer').hidden = events.length <= 5;
  $('agenda-meer').textContent = agendaUitgeklapt ? 'Minder' : 'Alle activiteiten';
  $('agenda-meer').setAttribute('aria-expanded', String(agendaUitgeklapt));
  $('agenda').innerHTML = zichtbaar.map(ev => {
    const pinned = vast === ev.id;
    const nu = pinned || (!vast && agenda.gekozen_id === ev.id);
    return '<div class="agenda-item rij'+(nu?' nu':'')+'"><div class="rij-tekst"><span class="naam">' + esc(ev.titel) + '</span><span class="sub">' +
      esc(ev.tekst.slice(ev.titel.length + 3)) + (nu ? '<span class="nu-label">In de handtekening</span>' : '') + '</span>' +
      '</div><div class="bloei-acties"><button class="secondary small" data-pin="' + esc(pinned ? '' : ev.id) + '" aria-pressed="'+pinned+'"' +
      (instellingenBezig ? ' disabled' : '') + '>' + (pinned ? 'Losmaken' : 'Vastzetten') + '</button><button class="tekstlink" data-agenda-skip="'+esc(ev.id)+'" data-start="'+esc(ev.start)+'" title="Niet tonen in de handtekening" aria-label="'+esc(ev.titel+': overslaan')+'"'+(instellingenBezig?' disabled':'')+'>Overslaan</button></div></div>';
  }).join('') || '<p class="empty">Er zijn momenteel geen evenementen beschikbaar.</p>';
  if (vast && !events.some(ev => ev.id === vast)) {
    $('agenda').insertAdjacentHTML('afterbegin', '<div class="notice">Het vastgezette evenement is voorbij. De handtekening toont nu het eerstvolgende. <button class="tekstlink" data-pin="">Losmaken</button></div>');
  } else if (vast && !zichtbaar.some(ev => ev.id === vast)) {
    const pinned = events.find(ev => ev.id === vast);
    $('agenda').insertAdjacentHTML('afterbegin', '<div class="notice">Vastgezet: ' + esc(pinned.tekst) + ' <button class="tekstlink" data-pin="">Losmaken</button></div>');
  }
  $('agenda-herstel-knop').hidden=!verborgen.length;if(!verborgen.length){$('agenda-herstel').hidden=true;$('agenda-herstel-knop').setAttribute('aria-expanded','false');}
  $('agenda-herstel').innerHTML=verborgen.map(ev=>'<div class="agenda-item rij"><span>'+esc(ev.tekst)+'</span><button class="tekstlink" data-agenda-skip="'+esc(ev.id)+'" data-start="'+esc(ev.start)+'"'+(instellingenBezig?' disabled':'')+'>Terugzetten</button></div>').join('');
}
$('agenda-meer').addEventListener('click', () => { agendaUitgeklapt = !agendaUitgeklapt; renderAgenda(); });
$('agenda-herstel-knop').addEventListener('click', () => {
  const open = $('agenda-herstel').hidden; $('agenda-herstel').hidden = !open; $('agenda-herstel-knop').setAttribute('aria-expanded', String(open));
});
async function laad() {
  const [p, settings, a] = await Promise.all([
    leesBestand('data/personen.json'), leesBestand('data/instellingen.json'), leesPubliek('agenda.json'),
  ]);
  personen = p.data.personen.map(valideerPersoon); personenSha = p.sha;
  instellingen = settings.data; instellingenSha = settings.sha; agenda = a;
  vulAlgemeen();
  renderPersonen(); renderAgenda(); verversVoorbeeld();
  await kalender.laad();
  if(location.hash === '#bloeikalender') $('bloeikalender').scrollIntoView();
  const pending = sessionStorage.getItem('park-publicatie');
  if (pending) {
    $('agenda-status').textContent = pending === agenda.aanvraag_id ?
      'Je laatste wijziging is gepubliceerd.' : 'Je laatste wijziging is opgeslagen; publicatie is nog onderweg. Herlaad de lijst om te controleren.';
    if (pending === agenda.aanvraag_id) sessionStorage.removeItem('park-publicatie');
  }
}
$('login-form').addEventListener('submit', async event => {
  event.preventDefault(); $('inloggen').disabled = true; melding('');
  try {
    await inloggen($('wachtwoord').value);
    $('wachtwoord').value = '';
    await laad(); sessie();
  } catch (e) { uitloggen(); sessie(); melding(e.message); }
  finally { $('inloggen').disabled = false; }
});
$('persoon-form').addEventListener('input', () => { dirty = true; });
$('persoon-form').addEventListener('input', () => { persoonVoorbeeld(); toonEditor(); });
$('nieuw').addEventListener('click', () => {
  if (dirty && !confirm('Je invoer leegmaken zonder op te slaan?')) return;
  resetForm(); keuze='nieuw'; toonEditor(); $('naam').focus();
});
$('annuleren').addEventListener('click', () => {
  const id=bewerkId; resetForm();
  if(id){const p=personen.find(x=>x.id===id);if(p){bewerkId=id;for(const key of ['naam','functie','telefoon'])$(key).value=p[key];persoonVoorbeeld();renderPersonen();}}
  else {keuze=smal.matches?null:'algemeen';}
  toonEditor();
});
$('herlaad').addEventListener('click', async () => {
  if (personenBezig || instellingenBezig || kalender.bezig) return;
  try { await laad(); melding('De nieuwste gegevens zijn geladen. Je invoer in het formulier is bewaard.'); }
  catch (e) { melding(e.message); }
});

async function bewaarPersonen(volgende, message, controle) {
  const versie = ++personenPublicatie;
  personenBezig = true; $('opslaan').disabled = true; renderPersonen();
  for (const veld of $('persoon-form').querySelectorAll('input,button')) veld.disabled = true;
  $('nieuw').disabled = true;
  $('persoon-status').textContent = 'Bezig met opslaan…';
  try {
    const sha = await schrijfBestand('data/personen.json', {personen: volgende}, personenSha, message);
    personen = volgende; personenSha = sha; dirty = false; renderPersonen();
    $('persoon-status').textContent = 'Opgeslagen.';
    void volgPersonenPublicatie(controle, versie);
    return true;
  } catch (e) { $('persoon-status').textContent = e.message; return false; }
  finally {
    personenBezig = false;
    for (const veld of $('persoon-form').querySelectorAll('input,button')) veld.disabled = false;
    $('nieuw').disabled = false; renderPersonen();
  }
}
async function volgPersonenPublicatie(controle, versie) {
  const isActueel = () => versie === personenPublicatie && isIngelogd();
  const gepubliceerd = await wachtOpPublicatie('personen.json', controle, {isActueel});
  if (!isActueel()) return;
  $('persoon-status').textContent = gepubliceerd ?
    'Gepubliceerd. Laat de collega de handtekening opnieuw kopiëren.' :
    'Opgeslagen. Publiceren duurt wat langer; kijk straks nog eens.';
}
$('persoon-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (personenBezig) return;
  try {
    const profiel = valideerPersoon({id: bewerkId || crypto.randomUUID(), naam: $('naam').value,
      functie: $('functie').value, telefoon: $('telefoon').value});
    if (bewerkId && !personen.some(p => p.id === bewerkId))
      throw new Error('Deze persoon is inmiddels verwijderd. Maak zo nodig een nieuwe persoon aan.');
    const volgende = bewerkId ? personen.map(p => p.id === bewerkId ? profiel : p) : [...personen, profiel];
    const gelukt = await bewaarPersonen(volgende, 'Persoonlijke handtekening bijgewerkt', data =>
      data.personen.some(p => p.id === profiel.id && p.naam === profiel.naam && p.functie === profiel.functie && p.telefoon === profiel.telefoon));
    if (gelukt) { bewerkId = profiel.id; keuze = profiel.id; $('formulier-titel').textContent = 'Medewerker bewerken';renderPersonen(); }
  } catch (e) { $('persoon-status').textContent = e.message; }
});
async function persoonActie(event) {
  const button = event.target.closest('button');
  if (!button || personenBezig) return;
  if (button.dataset.kies === 'algemeen') { kiesAlgemeen(); return; }
  const id = button.dataset.bewerk || button.dataset.link || button.dataset.verwijder;
  const profiel = personen.find(p => p.id === id);
  if (!profiel) return;
  if (button.hasAttribute('data-bewerk')) {
    if (dirty && !confirm('Je invoer is nog niet opgeslagen. Een andere persoon openen?')) return;
    if (smal.matches && keuze === id) { keuze = null; toonEditor(); return; }
    bewerkId = id; dirty = false; keuze = id;
    for (const key of ['naam', 'functie', 'telefoon']) $(key).value = profiel[key];
    $('formulier-titel').textContent = 'Medewerker bewerken'; $('persoon-status').textContent = ''; persoonVoorbeeld(); renderPersonen();
  } else if (button.hasAttribute('data-link')) {
    const link = persoonlijkeLink(id, basis);
    try { await navigator.clipboard.writeText(link); melding('Persoonlijke link van ' + profiel.naam + ' gekopieerd.'); }
    catch { melding('Kopieer deze link: ' + link); }
  } else if (confirm('De persoonlijke link van ' + profiel.naam + ' intrekken? Een al geplakte handtekening wordt hierdoor niet uit e-mails verwijderd.')) {
    const gelukt = await bewaarPersonen(personen.filter(p => p.id !== id), 'Persoonlijke handtekening verwijderd',
      data => !data.personen.some(p => p.id === id));
    if (gelukt && bewerkId === id) { resetForm(); keuze = smal.matches ? null : 'algemeen'; toonEditor(); }
  }
}
$('personenlijst').addEventListener('click',persoonActie);
$('persoon-extra').addEventListener('click',persoonActie);

async function bewaarInstellingen(wijzigingen, statusId) {
  if (instellingenBezig) return;
  const versie = ++instellingenPublicatie;
  instellingenBezig = true; renderAgenda();
  $('algemeen-velden').disabled=true;$('algemeen-opslaan').disabled=true;
  for (const veld of $('algemeen-form').querySelectorAll('input')) veld.disabled = true;
  $(statusId).textContent = 'Bezig met opslaan…';
  const aanvraag = crypto.randomUUID();
  const volgende = {...instellingen, ...wijzigingen, aanvraag_id: aanvraag};
  try {
    instellingenSha = await schrijfBestand('data/instellingen.json', volgende, instellingenSha, 'Handtekeninginstellingen bijgewerkt');
    instellingen = volgende;
    sessionStorage.setItem('park-publicatie', aanvraag);
    renderAgenda();
    $(statusId).textContent = 'Opgeslagen.';
    void volgInstellingenPublicatie(aanvraag, statusId, versie);
    return true;
  } catch (e) { $(statusId).textContent = e.message; return false; }
  finally {
    instellingenBezig = false;
    $('algemeen-velden').disabled=false;$('algemeen-opslaan').disabled=false;
    for (const veld of $('algemeen-form').querySelectorAll('input')) veld.disabled = false;
    renderAgenda();
  }
}
async function volgInstellingenPublicatie(aanvraag, statusId, versie) {
  const isActueel = () => versie === instellingenPublicatie && isIngelogd();
  const gepubliceerd = await wachtOpPublicatie('agenda.json', data => data.aanvraag_id === aanvraag, {isActueel});
  if (!isActueel()) return;
  if (!gepubliceerd) {
    $(statusId).textContent = 'Opgeslagen. Publicatie duurt langer. Gebruik ‘Herladen’ om opnieuw te controleren.';
    return;
  }
  agenda = gepubliceerd;
  renderAgenda(); verversVoorbeeld();
  sessionStorage.removeItem('park-publicatie');
  $(statusId).textContent = statusId==='algemeen-status'
    ? 'Gepubliceerd. Collega’s kopiëren hun handtekening opnieuw.'
    : 'Gepubliceerd. De agenda is bijgewerkt.';
}
function agendaKlik(event) {
  const button = event.target.closest('[data-pin], [data-agenda-skip]');
  if (!button || instellingenBezig) return;
  if(button.hasAttribute('data-agenda-skip')){
    const activiteit=agenda.events.find(ev=>ev.id===button.dataset.agendaSkip && ev.start===button.dataset.start);
    if(!activiteit)return;
    const verborgen=agendaVerborgen(activiteit);
    const lijst=(instellingen.agenda_verborgen || []).filter(item=>item.eind>=parkVandaag() && !(item.id===activiteit.id && item.start===activiteit.start));
    if(!verborgen)lijst.push({id:activiteit.id,start:activiteit.start,eind:activiteit.eind});
    const wijziging={agenda_verborgen:lijst};
    if(!verborgen && (instellingen.vastgezet_id===activiteit.id || (instellingen.vastgezet_id===undefined && instellingen.vastgezet_titel===activiteit.titel))){
      wijziging.vastgezet_id='';wijziging.vastgezet_titel='';
    }
    bewaarInstellingen(wijziging,'agenda-status');return;
  }
  const id = button.dataset.pin;
  const activiteit = agenda.events.find(ev => ev.id === id);
  bewaarInstellingen({vastgezet_id: id, vastgezet_titel: activiteit?.titel || ''}, 'agenda-status');
}
$('agenda').addEventListener('click', agendaKlik);
$('agenda-herstel').addEventListener('click', agendaKlik);
window.addEventListener('beforeunload', event => {
  if (dirty || personenBezig || instellingenBezig || kalender.dirty || kalender.bezig || instellingenGewijzigd()) { event.preventDefault(); event.returnValue = ''; }
});
sessie();
if (isIngelogd()) laad().catch(e => { uitloggen(); sessie(); melding(e.message); });
