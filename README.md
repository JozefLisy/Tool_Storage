# Tool Storage

Minimálna PWA pre iPhone a počítač: responzívna ukážka s počítadlom, ikona na plochu, režim bez internetu po prvom načítaní a oznámenie o novej verzii.

Koreň projektu: `C:\Work\PWA\Tool_Storage`  
Súkromný repozitár: <https://github.com/JozefLisy/Tool_Storage>

## Vývoj vo VS Code

Node.js a npm sú už nainštalované. Projekt používa Vite 8.4.1 a vite-plugin-pwa 2.0.0. Ďalšie rozšírenie VS Code nie je nevyhnutné.

```powershell
Set-Location C:\Work\PWA\Tool_Storage
code .
npm.cmd install
npm.cmd run dev
```

Otvor adresu vypísanú Vite, zvyčajne `http://localhost:5173/Tool_Storage/`. Server zastavíš cez Ctrl+C. V PowerShelli používaj `npm.cmd`, pretože systém blokuje `npm.ps1`.

| Súbor | Úloha |
| --- | --- |
| `index.html` | Štruktúra stránky a metadáta pre iPhone. |
| `src/main.js` | Ovládanie ukážky, stav aplikácie a registrácia režimu bez internetu. |
| `src/style.css` | Vzhľad a rozloženie pre mobil aj PC. |
| `vite.config.js` | Cesta webu, manifest, ikony a konfigurácia režimu bez internetu. |
| `public/` | Ikony kopírované do výslednej aplikácie. |
| `scripts/generate-icons.mjs` | Zdroj ikon; po úprave spusti `npm.cmd run icons`. |
| `.github/workflows/deploy.yml` | Zostavenie a publikovanie GitHub Pages po tvojom manuálnom odoslaní. |
| `package-lock.json` | Presné verzie celého stromu závislostí. |

Vo VS Code sú pripravené úlohy **Terminal → Run Task**. Skratka Ctrl+Shift+B vykoná zostavenie.

## Overenie PWA na PC

```powershell
npm.cmd run build
npm.cmd run preview
```

Otvor vypísanú adresu, zvyčajne `http://localhost:4173/Tool_Storage/`. Počkaj na stav **Bez internetu: Pripravené**. Potom v nástrojoch pre vývojárov prehliadača vypni sieť a obnov stránku. Ovládanie aj načítanie aplikácie majú zostať funkčné. Počítadlo je zámerne iba v pamäti a pri obnovení sa vynuluje.

Pri `npm.cmd run dev` je registrácia režimu bez internetu vypnutá, aby sa neukladali rozpracované súbory. Náhľad `preview` zobrazuje posledný obsah `dist/`; po zmene treba znovu vykonať `build`.

## GitHub

Repozitár bol naklonovaný do koreňa projektu. `origin` ukazuje na GitHub a lokálne `credential.username` vyberá účet `JozefLisy`. GitLab je samostatná služba.

```powershell
git status --short --branch
git remote -v
git diff
```

Pred prvou revíziou over `git config user.name` a `git config user.email`; pri potrebe nastav hodnoty iba v tomto projekte cez `git config --local`. Potom vyber súbory, skontroluj pripravené zmeny a vytvor revíziu.

**Odoslanie na GitHub vykonávaš výlučne ty.** Asistent nesmie spustiť `git push`. Kým repozitár nemá prvú revíziu, označenie `origin/main [gone]` vo výpise prázdneho klonu neznamená chybnú adresu.

## Publikovanie a iPhone

1. Pre súkromný repozitár najprv over, že tvoj plán GitHub podporuje Pages. GitHub Free podporuje Pages z verejných repozitárov; zo súkromných sú dostupné s plánmi Pro, Team alebo Enterprise. Viditeľnosť tohto repozitára sa nemení. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
2. V repozitári otvor **Settings → Pages → Source → GitHub Actions**. Po vlastnom odoslaní vetvy `main` skontroluj priebeh v **Actions**.
3. Použi úspešne publikovanú HTTPS adresu z nastavení Pages. Očakávaná cesta je `https://jozeflisy.github.io/Tool_Storage/`; samotná existencia repozitára túto stránku ešte nespustí. Veľkosť písmen v `/Tool_Storage/` zachovaj. [Vite a GitHub Pages](https://vite.dev/guide/static-deploy.html)
4. Otvor adresu v Safari na iPhone. V ponuke zdieľania zvoľ **Pridať na plochu**, ak je zobrazená možnosť **Otvoriť ako webovú apku**, ponechaj ju zapnutú, a potvrď pridanie. [Postup pre iPhone](https://support.apple.com/en-ie/guide/iphone/iphea86e5236/ios)
5. Spusti aplikáciu z plochy, počkaj na pripravenosť režimu bez internetu a over ju aj po vypnutí siete. Po publikovaní ďalšej verzie over ponuku aktualizácie a jej načítanie.

HTTP adresa PC v lokálnej sieti nestačí na plnohodnotné overenie PWA na iPhone; použi HTTPS. Lokálny `localhost` na PC má pre vývoj výnimku. Obsah publikovaného webu môže byť verejný aj pri súkromnom zdrojovom repozitári.

## Dokumentácia

Priebežné poznámky a myšlienková mapa sú v `C:\Work\CodexData\Obsidian\Vyvoj-PWA`. Začni poznámkou `Vyvoj PWA.md` alebo mapou `Vyvoj PWA.canvas`.

Publikovanie, skutočný iPhone a aktualizáciu medzi dvomi publikovanými verziami treba ešte overiť. Poznámkovník, databáza a synchronizácia nie sú súčasťou tejto úvodnej ukážky.

## Overenie 2026-12-02

- Zostavenie prešlo; manifest, cesty a PNG ikony majú očakávané hodnoty.
- V lokálnom prehliadači prešlo pridanie aj vynulovanie počítadla, načítanie po vypnutí HTTP servera a následné ovládanie. Pri pripojenom serveri konzola nehlásila chyby ani upozornenia.
- Pri šírke 390 px nebol vodorovný presah stránky. Test v prehliadači PC nenahrádza skúšku v Safari na skutočnom iPhone.
- `npm audit` hlásil 4 stredne závažné nálezy v zostavovacom reťazci `vite-plugin-pwa → workbox-build → glob/minimatch`. Týkajú sa vývojových závislostí, nie priamych balíkov načítaných v prehliadači. Automatický návrh opravy znižoval hlavnú verziu PWA doplnku; `npm audit fix --force` nebol použitý. Pri aktualizácii nástrojov ich znovu skontroluj.
