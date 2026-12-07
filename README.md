# E-mailhandtekeningen van het Park

[Handtekening kopiëren](https://bennolambooy.github.io/Park/) ·
[Beheer](https://bennolambooy.github.io/Park/admin.html)

## Hoe het werkt

- `data/`: personen, instellingen en bloeikalender. De beheerpagina schrijft hierin.
- `genereer.py`: maakt het actuele bloei- en agendaplaatje en de kopieerpagina in `docs/`.
- `.github/workflows/ververs.yml`: draait elke nacht en na elke wijziging op `main`,
  test, genereert en publiceert `docs/` direct op GitHub Pages. Er komt niets terug in Git.
- `.github/workflows/controle.yml`: dezelfde tests plus browsertests op pull requests.

De site en het repository zijn openbaar. Vul geen privégegevens in.

## Lokaal

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python genereer.py
.venv/bin/python -m http.server 8765 --directory docs
```

Tests: `.venv/bin/python -m unittest discover -s tests`, `npm test`,
`npm run test:browser`, `npm run test:layout`.
