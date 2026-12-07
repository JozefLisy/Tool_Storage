# Tool Storage

Minimálna PWA pre iPhone a počítač. Stránka zobrazuje **Hello world** a dve rozbaľovacie bublinky: **+** vľavo dole a **lupu** vpravo dole. Ponuky sú zatiaľ pripravené bez konkrétnych akcií. Zachované sú ikony, pridanie na plochu, režim bez internetu po prvom načítaní a automatické aktualizácie.

Koreň projektu: `C:\Work\PWA\Tool_Storage`

Verejný repozitár: [JozefLisy/Tool_Storage](https://github.com/JozefLisy/Tool_Storage)

GitHub Pages: [Tool Storage](https://jozeflisy.github.io/Tool_Storage/)

## Vývoj vo VS Code

Projekt používa Node.js 26, Vite 8.4.1 a vite-plugin-pwa 2.0.0. V PowerShelli používaj `npm.cmd`, pretože systém blokuje `npm.ps1`.

```powershell
Set-Location C:\Work\PWA\Tool_Storage
code .
npm.cmd ci
npm.cmd run dev
```

`npm.cmd ci` potrebuješ pri príprave prostredia alebo zmene závislostí, nie pri každom spustení. Otvor adresu vypísanú Vite, zvyčajne `http://localhost:5173/Tool_Storage/`. Server zastavíš cez Ctrl+C.

| Súbor | Úloha |
| --- | --- |
| `index.html` | Text Hello world, bublinky s ponukami a metadáta pre iPhone. |
| `src/main.js` | Ovládanie bubliniek a registrácia PWA pri produkčnom zostavení. |
| `src/style.css` | Rozloženie textu, bubliniek a ponúk vrátane bezpečných okrajov iPhonu. |
| `vite.config.js` | Cesta webu, manifest, ikony a režim bez internetu; `registerType: 'autoUpdate'`. |
| `public/` | Ikony kopírované do výslednej aplikácie. |
| `scripts/generate-icons.mjs` | Zdroj ikon; po úprave spusti `npm.cmd run icons`. |
| `.github/workflows/deploy.yml` | Zostavenie a publikovanie vetvy `main`. |
| `package-lock.json` | Presné verzie celého stromu závislostí. |

Vo VS Code sú pripravené úlohy **Terminal → Run Task**. Skratka Ctrl+Shift+B vykoná zostavenie.

## Overenie PWA na PC

```powershell
npm.cmd run build
npm.cmd run preview
```

Otvor vypísanú adresu, zvyčajne `http://localhost:4173/Tool_Storage/`. Po prvom načítaní nechaj aplikáciu chvíľu pripojenú. V nástrojoch pre vývojárov over aktiváciu obsluhy režimu bez internetu, potom vypni sieť a obnov stránku: text má zostať dostupný. Over aj otvorenie a zatvorenie oboch bubliniek.

Pri `npm.cmd run dev` je registrácia režimu bez internetu vypnutá. Náhľad zobrazuje posledný obsah `dist/`; po zmene zdrojov znovu vykonaj zostavenie. Nová verzia sa po nainštalovaní aktivuje automaticky a môže obnoviť otvorenú stránku. Aplikácia neobsahuje používateľské dáta ani rozpracované formuláre.

## GitHub Pages a iPhone

GitHub Pages sú nastavené na GitHub Actions. Úloha **Deploy Tool Storage to GitHub Pages** sa spúšťa po odoslaní do `main` alebo ručne cez Actions. Zmena iba na lokálnej vetve `devel` sa sama nepublikuje. Asistent nikdy nespúšťa `git push`; odoslanie vykonáva výlučne používateľ.

1. Po publikovaní otvor [aplikáciu](https://jozeflisy.github.io/Tool_Storage/) v Safari na iPhone.
2. V ponuke zdieľania zvoľ **Pridať na plochu** a potvrď pridanie.
3. Spusti ju z ikony a nechaj prvé načítanie dokončiť s pripojením.
4. Vypni Wi-Fi aj mobilné dáta, aplikáciu zavri a znova otvor z ikony. Má sa zobraziť Hello world.

Zachovaj zhodnú cestu `/Tool_Storage/` vo Vite aj manifeste. Na iPhone použi HTTPS; `localhost` na telefóne označuje samotný telefón.

## Dokumentácia a záznam overení

Lokálna projektová pamäť je `PROJECT_MEMORY.md`; pokyny na jej načítanie sú v `AGENTS.md`. Tieto súbory sú mimo sledovaných súborov repozitára. Obsidian poznámky a mapa sú v `C:\Work\CodexData\Obsidian\Vyvoj-PWA`.

Pôvodná verzia s počítadlom bola 2026-12-02 publikovaná a overená na PC vrátane načítania bez servera. Verzia Hello world bola neskôr publikovaná. Nové bublinky zostávajú lokálnou zmenou na devel; výsledky pôvodného rozhrania nie sú automaticky testom tejto verzie. Skúška na fyzickom iPhone a aktualizácia medzi dvomi publikovanými verziami zatiaľ nemajú zaznamenaný výsledok.

Posledný audit z 2026-12-02 uvádzal 4 stredne závažné nálezy v zostavovacom reťazci `vite-plugin-pwa → workbox-build → glob/minimatch`. Vynútená zmena hlavnej verzie doplnku nebola použitá. Pri aktualizácii závislostí nálezy znovu over; nejde o výsledok nového auditu.

## Overenie Hello world — 2026-12-02

Produkčné zostavenie cez npm.cmd run build úspešne prešlo po zjednodušení rozhrania. Vygeneroval sa manifest a obsluha režimu bez internetu. Táto zmena zostáva lokálna na vetve devel; nebola publikovaná asistentom ani testovaná na fyzickom iPhone.

## Rozbaľovacie bublinky — 2026-12-02

- Používateľ výslovne schválil doplnenie do Tool_Storage na vetve devel a upresnil rozsah: zatiaľ iba pripravené ponuky.
- Vľavo dole je kruhové tlačidlo +, vpravo dole lupa. Panely sa otvárajú nad tlačidlami; naraz je otvorený najviac jeden.
- Zatvorenie funguje cez pôvodné tlačidlo, krížik, kliknutie mimo, kláves Escape alebo odchod klávesnicového zamerania z ovládacieho prvku. Pri explicitnom zatvorení sa zameranie vráti na príslušnú bublinku.
- Konkrétne akcie pridávania a vyhľadávania nie sú implementované. Text Hello world a existujúca konfigurácia PWA zostávajú.
- Overené: úspešné produkčné zostavenie cez npm.cmd run build, generovanie manifestu a súborov pre režim bez internetu, git diff --check bez nálezov.
- Ovládanie ani mobilné rozloženie tejto verzie neboli overené v prehliadači: po reštarte Codexu nebol dostupný nástroj na jeho ovládanie. Fyzický iPhone sa netestoval. Skúšky nesúvisiaceho prototypu v C:/Tomas sa na Tool_Storage nevzťahujú.
- Zmeny zostávajú lokálne a necommitnuté na devel; neprebehlo odoslanie ani publikovanie. Verejná stránka nie je náhľadom tejto pracovnej vetvy.
