# Leonida Phone

Neslužbena fan-made PWA aplikacija — fikcionalni pametni telefon i simulacija burze (*Leonida Exchange — LEX*), bez ikakvih vanjskih ovisnosti ili poslužitelja. Sve radi lokalno u pregledniku i izvan mreže (offline).

## Postavljanje na GitHub Pages (jednokratno)

1. Otvori repozitorij na GitHubu i klikni **Settings → Pages**.
2. Pod **Build and deployment → Source** odaberi **GitHub Actions**.
3. Svaki push na granu `main` automatski pokreće `node --test`, provjerava manifest i CSS pravila te objavljuje aplikaciju na `https://<korisnik>.github.io/<ime-repozitorija>/`.

## Instalacija kao PWA na mobitelu

- **iPhone (Safari)**:
  1. Otvori stranicu u Safariju.
  2. Dodirni gumb **Dijeli (Share)** na donjoj traci.
  3. Odaberi **Dodaj na početni zaslon (Add to Home Screen)** i potvrdi.

- **Android (Chrome)**:
  1. Otvori stranicu u Chromeu.
  2. Dodirni izbornik (tri točkice gore desno) i odaberi **Instaliraj aplikaciju** ili **Dodaj na početni zaslon**.

## Sigurnosna kopija spreme (Backup)

Svi podaci čuvaju se lokalno na uređaju (`localStorage`). Za sigurnosnu kopiju ili prijenos na drugi uređaj:
1. Otvori aplikaciju **Postavke** unutar telefona.
2. Odaberi **Izvezi spremu (JSON)** i spremi datoteku.
3. Za vraćanje napretka odaberi **Uvezi spremu (JSON)** i učitaj spremljenu datoteku.

---
*Unofficial fan project. Not affiliated with or endorsed by Rockstar Games or Take-Two.*
