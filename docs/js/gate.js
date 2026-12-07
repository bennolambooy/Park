import {controleerToegang, inloggen, isIngelogd, uitloggen} from './github.js?v=20260917-11';

// Eén inlogscherm. Op de beheerpagina start het meteen de beheersessie,
// zodat niemand hetzelfde wachtwoord twee keer hoeft in te typen.
export async function toegang({beheer = false} = {}) {
  const open = beheer ? isIngelogd() : (sessionStorage.getItem('park-toegang') === 'open' || isIngelogd());
  if (!open) {
    const gate = document.createElement('div');
    gate.className = 'toegang';
    gate.innerHTML = '<section class="panel login"><img src="woordbeeld-groen.png" width="144" alt="het Park">' +
      '<h1 style="font-size:30px;margin-top:24px">' + (beheer ? 'Beheer' : 'Handtekeningen') + '</h1>' +
      '<form><input type="text" name="username" autocomplete="username" value="het Park" readonly hidden>' +
      '<label class="field">Wachtwoord<input type="password" required autocomplete="current-password"></label>' +
      '<button>' + (beheer ? 'Inloggen' : 'Open handtekeningen') + '</button></form><p class="status" role="status"></p></section>';
    document.body.append(gate);
    await new Promise(resolve => gate.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      const button = gate.querySelector('button'); button.disabled = true;
      try {
        const wachtwoord = gate.querySelector('input[type=password]').value;
        if (beheer) { await inloggen(wachtwoord); sessionStorage.setItem('park-toegang', 'open'); }
        else await controleerToegang(wachtwoord);
        gate.remove(); resolve();
      } catch (e) { gate.querySelector('.status').textContent = e.message; }
      finally { button.disabled = false; }
    }));
  }
  document.documentElement.removeAttribute('data-locked');
  const nav = document.querySelector('.topbar nav');
  if (nav) {
    const button = document.createElement('button');
    button.id = 'uitloggen';
    button.className = 'secondary small'; button.textContent = 'Log uit';
    button.addEventListener('click', () => {
      if (!window.dispatchEvent(new Event('park-uitloggen', {cancelable:true}))) return;
      sessionStorage.removeItem('park-toegang'); uitloggen(); location.reload();
    });
    nav.append(button);
  }
}
