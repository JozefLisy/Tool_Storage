# Tool Storage

Prototyp PWA na vizualizáciu areálu a evidenciu náradia. Na mriežke vytvoríš a pomenuješ obdĺžnikové alebo štvorcové haly. V hale sú stĺpce **Názov DE**, **Názov SK** a **Poznámky**. Nemecký názov má prednosť aj pri vyhľadávaní a zobrazovaní fotiek.

Koreň projektu: `C:\Work\PWA\Tool_Storage` · Repozitár: [JozefLisy/Tool_Storage](https://github.com/JozefLisy/Tool_Storage) · [Publikovaná aplikácia](https://jozeflisy.github.io/Tool_Storage/).

Lokálna vetva `devel` sa automaticky nepublikuje. Aktuálny prototyp si pozri cez vývojový server; verejná stránka nemusí zodpovedať lokálnym zmenám.

## Ovládanie

Rozhranie sa pri prvom spustení otvorí v nemčine. Na mape aj v hale zvoľ **+ → Sprache → Slovenčina**. Späť ho prepneš cez **+ → Jazyk → Deutsch**. Aplikácia si výber zapamätá v tomto prehliadači pod kľúčom `tool-storage.language`. Zmena jazyka zachová názvy, poznámky, poradie stĺpcov aj aktuálne vyhľadávanie.

- **+ vľavo dole na mape:** nakresli halu potiahnutím, pridaj ju podľa rozmerov alebo zapni úpravu rozloženia. Mapa má 40 × 28 políčok; nejde o geografickú mapu ani rozmery v metroch. Haly sa nesmú prekrývať.
- **Štvorec:** pri kreslení podrž Shift alebo vo formulári zadaj rovnakú šírku a výšku. Minimálna veľkosť je 2 × 2 políčka.
- **Úprava mapy:** potiahni halu na inú pozíciu alebo jej pravý dolný roh na zmenu veľkosti. Vybranú halu upravíš aj cez +. Zameranú halu môžeš posúvať šípkami. Tlačidlá priblíženia pomáhajú na malej obrazovke; kreslenie sa ukončí cez Hotovo alebo Escape.
- **Otvorenie haly:** v režime prehliadania klikni na jej pôdorys alebo názov pod mapou. Enter a medzerník otvoria zameranú halu aj pri úprave mapy.
- **+ v otvorenej hale:** pridaj náradie, uprav halu alebo ju odstráň. Pri pridaní a úprave sú povinné oba názvy. Poznámky sú voliteľné. Staršie záznamy bez prekladu zostanú dostupné a pri úprave doplníš nemecký názov. Ikony v riadku slúžia na úpravu a odstránenie. Odstránenie haly aj riadka vyžaduje prepísanie PIN `1234`.
- **Fotka náradia** sa otvorí cez tlačidlo v prvom stĺpci. Na mobile je označené **Fotka**, na širšej obrazovke **Zobraziť fotku**.
- **Lupa vpravo dole** hľadá na mape v názvoch hál aj v ich náradí. V otvorenej hale prehľadáva nemecké a slovenské názvy, poznámky aj čiarové kódy.
- **Vrátiť zmenu:** obnoví predchádzajúci stav údajov, najviac 30 zmien počas aktuálneho otvorenia stránky. História sa pri obnovení stránky vymaže.

Prvé spustenie otvorí prázdny areál bez ukážkových hál a náradia. Úplne nezmenená ukážka uložená predchádzajúcim prototypom sa pri načítaní tiež nahradí prázdnym areálom. Ak už obsahuje vlastné úpravy alebo pridané objekty, zostane zachovaná. Názov areálu, JSON záloha a načítanie zálohy sú v ponuke + na mape.

**Odstránenie všetkých údajov:** na mape zvoľ **+ → Odstrániť všetky údaje**. Dialóg zobrazí reťazec **1234**, ktorý musíš presne prepísať do poľa PIN. Až potom sa sprístupní tlačidlo odstránenia. Prázdny alebo nesprávny PIN nič neodstráni; pri každom otvorení dialógu sa zadáva znova. Rovnaké potvrdenie platí aj pre jednotlivé haly a riadky. PIN slúži ako poistka proti nechcenému kliknutiu a je zámerne viditeľný.

Vymazanie všetkých údajov nahradí iba údaje Tool Storage v tomto prehliadači prázdnym areálom. Ak zápis do úložiska zlyhá, pôvodný stav zostane zachovaný. Do obnovenia stránky môžeš vymazanie vrátiť tlačidlom **Vrátiť zmenu**; pre dlhodobejšiu obnovu si predtým stiahni JSON zálohu.

## Fotky náradia

1. V riadku náradia zvoľ **Odfotiť**. Aplikácia požiada o zadný fotoaparát. Ak prehliadač priamu voľbu fotoaparátu nepodporuje, ponúkne výber obrázka.
2. V náhľade môžeš zvoliť **Uložiť fotku**, **Odfotiť znova** alebo **Zrušiť**. Pri vytváraní alebo úprave náradia zvoľ **Použiť fotku** a potom ulož celý formulár.
3. Každý riadok má najviac jednu fotku. Pri otvorenej fotke môžeš zvoliť **Odfotiť novú**. Až po potvrdení sa nahradí pôvodný záber. Zrušenie ho ponechá bez zmeny.
4. Odstránenie samotnej fotky z riadka vyžaduje prepísanie PIN `1234`. Riadok aj s poznámkami zostane. Odstránenie alebo výmenu fotky môžeš vrátiť cez **Vrátiť zmenu**.

Fotka sa spracuje v zariadení ako JPEG s dlhšou stranou najviac 1 600 px a veľkosťou najviac 2 MB. Náhľad zobrazuje výsledný JPEG. Aplikácia neposiela fotky na server.

### Ak sa stará fotka nezobrazí

Pri chybe náhľadu použi **Načítať znova**. Ak aplikácia pri otvorení nájde nečitateľné fotky v databáze, zobrazí ich počet nad mapou alebo zoznamom. Pri dotknutých položkách uvidíš **Fotka chýba**.

1. Ponechaj si pôvodný súbor JSON so zálohou z obdobia, keď boli fotky čitateľné.
2. V upozornení alebo cez **+** na mape vyber **Obnoviť iba chýbajúce fotky**. V nemčine má táto voľba názov **Nur fehlende Fotos wiederherstellen**.
3. Vyber staršiu zálohu. Skontroluj počet zhôd a potvrď obnovenie. Aplikácia doplní fotky iba tam, kde načítanie z úložiska zlyhalo a zhoduje sa identifikátor položky. Zachová aktuálne záznamy aj čitateľné fotky. Pri čiastočnej zhode môžeš postup zopakovať s ďalšou zálohou.

**Načítať zálohu** nahrádza celý areál vrátane novších zmien. Kým niektoré fotky chýbajú, nový export má v názve `-partial` a obsahuje iba dostupné fotky s označením chýbajúcich. Uchovaj si aj staršiu kompletnú zálohu.

## Čiarový kód

1. V hale pridaj náradie cez **+** alebo otvor ceruzkou existujúci riadok.
2. V časti **Barcode (čiarový kód)** zvoľ **Scannen**. V slovenčine je to **Čiarový kód → Načítať kód**. Odfoť zblízka celý kód aj so svetlým okrajom. Prehliadač bez priameho prístupu k fotoaparátu ponúkne výber obrázka.
3. Skontroluj hodnotu, prípadne oprav text alebo zopakuj záber. Kód môžeš zadať aj ručne. Ulož celý formulár. Vyprázdnením poľa a uložením kód odstrániš.
4. Hodnota sa zobrazí pod názvom v prvom stĺpci a dá sa vyhľadať lupou aj z mapy.

ZXing číta EAN-13, EAN-8, UPC-E, Code 128, Code 39 a ITF priamo v zariadení. UPC-A sa zobrazuje v tvare EAN-13 s úvodnou nulou. Po načítaní produkčnej PWA funguje čítanie aj bez siete. K položke sa ukladá text do 128 znakov. Fotka náradia zostáva samostatná a záber kódu sa po spracovaní zahodí. Pri neúspešnom čítaní zostane pôvodný kód v poli.

## Prechod na výsledok vyhľadávania

V lupe zadaj napríklad `Fl`. Ak je taká položka v hale Hh, vyber **Hh → Fl**. Aplikácia otvorí Hh, zachová filter, posunie zoznam na vybraný riadok a zvýrazní zhodu. Kláves **Enter** otvorí prvý výsledok. Ak vyberieš priamo výsledok s názvom haly, zobrazí sa celý jej zoznam.

Každý riadok sa vo výsledkoch uvádza raz. Lupa pri zhode v poznámke ukáže výňatok okolo nájdeného textu. Ďalšie výsledky sa zobrazujú po 20. Po zatvorení lupy môžeš použiť **Prejsť na výsledok** alebo pri viacerých zhodách **Výsledky**.

**Späť na mapu areálu** obnoví pôvodné hľadanie z mapy. **Zrušiť vyhľadávanie** zruší filter a zobrazí opäť celý zoznam.

## Vyhľadávanie regulárnym výrazom

Zapni **Regulárny výraz** v ponuke lupy. Výraz zadávaj bez obalových lomiek; používa sa JavaScript RegExp s príznakmi `iu`, teda bez rozlíšenia veľkosti písmen a s podporou Unicode.

| Výraz | Príklad použitia |
| --- | --- |
| `v[ŕr]t.*\|Bohr.*` | Vŕtacie náradie podľa časti slovenského alebo nemeckého názvu; diakritika v regulárnom výraze zostáva významová. |
| `^Hala A` | Názov začínajúci na Hala A. |
| `R-\d+` | Označenie regálu v poznámkach, napr. R-12. |

Bez zapnutého regulárneho výrazu sa používa doslovné vyhľadávanie bez rozlíšenia veľkosti písmen aj diakritiky. Napríklad `vrtacka` nájde `vŕtačka`.

Vyhľadávanie beží v samostatnom vlákne prehliadača. Neplatný výraz zobrazí chybu; výpočet dlhší než 700 ms sa preruší, aby nezablokoval ovládanie. Maximálna dĺžka výrazu je 200 znakov.

## Údaje a zálohy

Areál bez fotiek sa pôvodne ukladá do `localStorage` pod kľúčom `tool-storage.site.v1`. Pri prvom uložení fotky aplikácia zapíše celý areál s fotkami v jednej transakcii do IndexedDB (`tool-storage`, úložisko `sites`). Až po úspešnom zápise uloží do pôvodného kľúča odkaz na databázu. Ďalšie zmeny vrátane vymazania prebiehajú v tej istej databáze. V bežnom režime prehliadača údaje pretrvajú aj po jeho zatvorení alebo vypnutí zariadenia. Údaje zostávajú v konkrétnom prehliadači a na konkrétnej adrese; `localhost`, `127.0.0.1` a GitHub Pages majú samostatné úložiská. Vymazanie údajov webu ich odstráni; súkromné prehliadanie nie je vhodné na trvalú evidenciu. Synchronizácia medzi zariadeniami nie je implementovaná.

**Stiahnuť zálohu** exportuje celý areál do JSON. **Načítať zálohu** overí formát, rozmery a kolízie a až po potvrdení nahradí aktuálne údaje. Export bez čiarových kódov zachová pôvodný formát bez fotiek (verzia 1) alebo s fotkami (verzia 2). Ak je aspoň pri jednej položke čiarový kód alebo označenie chýbajúcej fotky, export používa verziu 3 vrátane prípadných fotiek. Aplikácia načíta všetky tri verzie. Nastavenie jazyka zostáva v zariadení. Limit súboru pre export aj import je 128 MB. Prototyp podporuje najviac 150 hál a 2 000 riadkov na halu, ale dostupná kapacita úložiska prehliadača môže byť nižšia. Pri zlyhaní uloženia sa zobrazí upozornenie a zostáva možnosť exportu. Poškodené uložené údaje sa automaticky neprepisujú.

## Lokálne spustenie

Projekt používa Node.js 26, Vite 8.4.1 a vite-plugin-pwa 2.0.0. V PowerShelli používaj `npm.cmd`, pretože systém blokuje `npm.ps1`.

```powershell
Set-Location C:\Work\PWA\Tool_Storage
npm.cmd run dev
```

Otvor adresu vypísanú Vite, zvyčajne `http://localhost:5173/Tool_Storage/`. Server zastavíš cez Ctrl+C. `npm.cmd ci` potrebuješ pri príprave prostredia alebo zmene závislostí, nie pri každom spustení. Vo VS Code sú pripravené úlohy **Terminal → Run Task**; Ctrl+Shift+B vykoná zostavenie.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

Náhľad produkčného zostavenia je zvyčajne na `http://localhost:4173/Tool_Storage/`. Po zmene zdrojov pre tento náhľad znovu vykonaj zostavenie.

| Súbor | Úloha |
| --- | --- |
| `index.html`, `src/style.css` | Rozhranie mapy, zoznamu, formulárov a bubliniek. |
| `src/main.js` | Stav aplikácie, kontextové ponuky, formuláre, ukladanie, zálohy a navigácia. |
| `src/i18n.js` | Texty a nastavenie nemeckého a slovenského rozhrania. |
| `src/barcode-field.js`, `src/barcode-worker.js`, `src/barcode.js` | Načítanie čiarového kódu a lokálne rozpoznanie cez ZXing. |
| `src/photo-dialog.js`, `src/photos.js` | Odfotenie, náhľad, výmena a spracovanie fotky. |
| `src/storage.js`, `src/backup.js` | Ukladanie areálu a prenositeľné zálohy s fotkami. |
| `src/map.js` | SVG mriežka, kreslenie, presúvanie, zmena rozmerov a priblíženie. |
| `src/model.js` | Dátový model, geometria, validácia a ukážkové údaje. |
| `src/search.js`, `src/search-worker.js`, `src/search-core.js`, `src/search-results.js` | Vyhľadávanie, časové obmedzenie výpočtu, zoznam výsledkov a zvýraznenie zhody. |
| `src/model.test.js` | Testy geometrie, validácie údajov a vyhľadávania cez vstavaný Node testovací nástroj. |
| `vite.config.js` | Cesta webu, manifest, ikony a režim bez internetu. |
| `public/`, `scripts/generate-icons.mjs` | Ikony a ich generovanie. |
| `.github/workflows/deploy.yml` | Zostavenie a publikovanie vetvy `main`. |

## PWA a publikovanie

Zachovaná je cesta `/Tool_Storage/` vo Vite aj manifeste, ikony a režim bez internetu pri produkčnom zostavení. Pri vývojovom serveri je registrácia PWA vypnutá. Pre kontrolu bez siete použi zostavenie a náhľad, najprv nechaj súbory načítať s pripojením.

GitHub Pages používa GitHub Actions. Úloha **Deploy Tool Storage to GitHub Pages** sa spúšťa po používateľovom odoslaní do `main` alebo ručne cez Actions. Asistent nikdy nespúšťa `git push`; odoslanie vykonáva výlučne používateľ.

Na iPhone otvor publikovanú HTTPS adresu v Safari, cez zdieľanie zvoľ **Pridať na plochu** a aplikáciu spusti z ikony. `localhost` na telefóne označuje samotný telefón. Existujúci režim `autoUpdate` môže po aktivácii novej verzie obnoviť otvorenú stránku; rozpracovaný nepotvrdený formulár sa neukladá.

## Overenie 2026-12-08

- Prešlo päť automatických testov geometrie, validácie importovaných údajov a doslovného aj regulárneho vyhľadávania.
- Prešlo produkčné zostavenie vrátane súboru pre vyhľadávanie a generovania PWA.
- V lokálnom prehliadači overené: nakreslenie a pomenovanie haly, presun myšou aj klávesnicou, zmena veľkosti, otvorenie haly, pridanie/úprava/odstránenie náradia, vrátenie zmeny a obnovenie údajov po načítaní stránky.
- Overené vyhľadávanie regulárnym výrazom v poznámke, vyhľadanie hál podľa náradia, chybná syntax a nulový výsledok. Konzola pri skúške nehlásila chyby ani upozornenia.
- Rozloženie skontrolované pri šírkach 390 a 1280 px. Fyzický iPhone ani aktualizácia medzi publikovanými verziami sa v tomto kroku netestovali.
- Produkčná PWA sa po zastavení lokálneho HTTP servera znova načítala a vyhľadávanie regulárnym výrazom zostalo funkčné. Predtým bol na rovnakom pôvode načítaný starý obsah PWA; po obnovení už prehliadač zobrazil aktuálny prototyp.

Lokálna projektová pamäť je `PROJECT_MEMORY.md`; pokyny sú v `AGENTS.md`. Tieto súbory sa nepublikujú. Podrobnejšia dokumentácia je v `C:\Work\CodexData\Obsidian\Vyvoj-PWA`.

### Doplnenie: prázdny areál 2026-12-08

Na požiadanie používateľa bolo odstránené automatické napĺňanie ukážkovými dátami. Prešlo šesť testov vrátane kontroly, že odstránenie nezmenenej starej ukážky zachová akékoľvek vlastné úpravy. Produkčné zostavenie prešlo; v prehliadači bol potvrdený prázdny areál aj po opätovnom načítaní.

### Doplnenie: PIN pred odstránením 2026-12-08

Pridané odstránenie všetkých údajov, haly aj riadka až po presnom prepísaní viditeľného PIN `1234`. V oddelenom produkčnom náhľade overené blokovanie prázdnej a nesprávnej hodnoty vrátane Enteru a medzier, aktivácia pri správnom PIN, zrušenie/Escape, vyprázdnenie po opätovnom otvorení dialógu, odstránenie, vrátenie zmeny a zachovanie prázdneho stavu po obnovení stránky. Používateľove údaje v bežnom náhľade sa počas skúšky nemenili. Produkčné zostavenie prešlo a konzola skúšobnej karty nehlásila chyby ani upozornenia.
