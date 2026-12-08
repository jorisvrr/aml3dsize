# Performance fase 3: eindrapport (8 dec 2026)

Branch `perf/phase3` (vanaf `perf/phase1-2`). Alles is lokaal: niets gemerged naar origin, niets gepusht, niets gedeployd.
- In de push-clone staat `main` lokaal op merge a57ecc6 (fase 1–2 bovenop icoon-commit 91f7fc0). Terugweg: tag `rollback/pre-perf-2026-12-08` (91f7fc0).
- Origin en live staan nog op `eae85c0`.

**Labels**
- **M**: gemeten op de Mac (M3 Pro, Chrome headless, Metal).
- **E**: geëmuleerd. Mac-GPU, telefoon-viewport 412×915 @2,625, CPU-vertraging via CDP, 4G = 9 Mbit/s down, 1,5 Mbit/s up, 60 ms latentie.
- **S**: schatting.
- **D**: alleen te meten op een fysiek toestel.

Er is geen fysieke Samsung of iPhone gebruikt. WebKit is de Playwright-WebKit-build op de Mac, headless. Dat is géén Safari-op-iPhone-meting.

**Meetopzet**
- Vier builds draaiden naast elkaar op lokale servers (`server/serve.mjs`) met dezelfde compressie als Vercel (`ENCODING=vercel`, brotli q3):
  - Base = tag `perf-baseline-2026-12-08`
  - P1 = 0da984e
  - P2 = bc90c23
  - P3 = deze branch, eindbuild (zonder GLB-preload). Laadcijfers P3: `data/load/p3final_*`. Per-product-, sessie-, runtime- en KTX2-cijfers zijn gemeten op de tussenbuild met early fetch; het renderen en de bestanden zijn daarin gelijk.
- Ze zijn kort na elkaar met dezelfde scripts gemeten.
- Hierdoor wijken de downloadcijfers af van het rapport van fase 1–2: P2 is 47,35 MB in plaats van 61,7 MB. Dat rapport mat zonder Vercel-compressie op de GLB/bin-bestanden.
- Ruwe data staat in `data/`, beelden in `visual/`.

## 0. Samenvatting
| | Base | P1 | P2 | **P3** | Doel | Label |
|---|---|---|---|---|---|---|
| Download eerste product (black hoodie, koud) | 50,32 MB | 46,54 MB | 47,35 MB | **43,55 MB** | < 20–25 MB | M |
| Desktop tot 3D (koud) | 3,38–3,58 s | 2,48–2,62 s | 2,35–2,40 s | **2,26–2,27 s** | | M |
| Telefoon 4× tot 3D (koud, geen netwerkrem) | 10,1–10,3 s | 6,46–6,57 s | 5,81–5,86 s | **5,58–5,62 s** | | E |
| Telefoon 4× blokkerend (TBT tot 3D) | 8379 ms | — | 2973 ms | **2830–2847 ms** | < 2 s | E |
| Telefoon 4× + 4G koud tot 3D | 53,5–53,7 s | 46,8 s | 46,6–46,7 s | **43,20–43,21 s** | < 10 s | E |
| Telefoon 4× + 4G warm tot 3D | 12,7 s | 6,59 s | 5,91 s | **5,87 s** | | E |
| GPU-tijd desktop p50 | — | — | 20,85 ms | **21,0 ms** | < 16,7 ms | M |
| GPU-texturen black hoodie, desktop / telefoon | — | — | 533 / 399 MB | **533 / 399 MB** | < 150 MB | M / E |
| Beeld P3 tegen P2 | | | | **832/832 pixel-identiek** | geen verlies | M |

Wat fase 3 heeft opgeleverd, zonder enige verandering in beeld:
1. **Lichtere startbestanden.**
   - Figuur: PNG-texturen verlustloos naar WebP.
   - Outfit: meshes die de pagina toch vervangt, eruit gehaald.
   - Resultaat: −3,8 MB per product.
2. **Eén download van de startbestanden in elke browser.** WebKit haalde ze eerst twee keer op. De preloads zijn weg, zonder tragere start (§3).
3. **51 legacy-bestanden uit de build**, naar `web/archive/`. De deploy-map gaat van 361 naar 161 MB.
4. **Herstel na WebGL-contextverlies lekt niet meer en geeft geen waarschuwingen meer.** Eerst groeide het geheugen per verlies (+34 texturen, +106 buffers, +21 programma's) en waren er 27 verkeerde deletes.
5. **De drie falende tests hersteld.** Eén ervan was een echte app-fout bij opnieuw laden.

Niet gehaald zonder beeldverlies:
- de doelen voor downloadgrootte
- GPU-texturen
- GPU-tijd desktop
- mobiel blokkeren
- 4G koud

De twee kandidaten die dat wél haalden, kosten zichtbare of meetbare kwaliteit en zijn daarom niet ingebouwd:
- KTX2
- key-schaduw elk tweede frame

Zie §4 en §5.

## 1. Basislijn vs P1, P2, P3

### Laden, black hoodie, 2 runs per build (`data/load/`)
| Meting | Base | P1 | P2 | P3 | Label |
|---|---|---|---|---|---|
| Koude download (wire) | 50,32 MB | 46,54 MB | 47,35 MB | **43,55 MB / 51 verzoeken** | M |
| Desktop tot 3D (veil weg) | 3,38–3,58 s | 2,48–2,62 s | 2,35–2,40 s | **2,26–2,27 s** | M |
| Desktop TBT tot 3D / langste taak | 2097 / 1049 ms | 1234 / 945 ms | 347 / 181 ms | **330–334 / 176–179 ms** | M |
| Telefoon 4× tot 3D | 10,1–10,3 s | 6,46–6,57 s | 5,81–5,86 s | **5,58–5,62 s** | E |
| Telefoon 4× TBT / langste taak | 8379 / 3853 ms | — | 2973 / 472 ms | **2830–2847 / 447–448 ms** | E |
| Telefoon 4× + 4G koud | 53,5–53,7 s | 46,8 s | 46,6–46,7 s | **43,20–43,21 s** | E |
| Warm (tweede bezoek, persistent profiel) download | 2,51 MB | 0,01 MB | 0,01 MB | **0,01 MB** | M |
| Warm desktop tot 3D | 3,37 s | 2,50 s | 2,41 s | **2,38 s** | M |
| Warm telefoon 4× + 4G tot 3D | 12,7 s | 6,59 s | 5,91 s | **5,87 s** | E |

Let op bij de ruwe bestanden. De tweede ("warm") regel in `*_d_*.txt` komt uit een niet-persistent profiel. Chrome houdt daar het 21 MB-hoodiebestand niet in de cache, dus daar staat 11,7 MB. Dat geldt voor P2 en P3 gelijk. De echte warme meting staat in `*_warm_*.txt` (PERSIST=1).

### Waar de 43,55 MB van het eerste product in zit (P3, wire)
| Groep | MB | Bestanden |
|---|---|---|
| Hoodie-geometrie | 11,70 + 2,49 + 0,81 | `hoodie_r1q.bin`, armen, schaduwproxy |
| Texturen (WebP, al gecomprimeerd) | ~18,0 | 4 tegeltexturen (twill 4,43, jersey 2,18, twill_tone 1,68, rib 1,68), stofdetail (1,65 + 1,39), hoodie/jeans-kaarten, print |
| Figuur + gezicht + handen | 3,78 + 2,37 + 0,12 | `character_fashion_w.glb`, `face_r4.bin`, `hands.bin` |
| Outfit, jeans, schoenen | 1,78 + 0,80 + 0,66 | `outfit_lite.glb`, `jeans_r3.bin`, `shoes_37.bin` |
| Code, animatie, pagina | ~0,6 | JS 0,30, `idle_standing.json` 0,06, rest |

Verder omlaag kan alleen met:
- **minder geometrie**, niet toegestaan;
- **lagere textuurresolutie**, niet toegestaan;
- **verliesgevende textuurcompressie**, zie KTX2 in §4;
- **een sterkere verliesloze codec.**

Die laatste is geprobeerd: meshopt op de hoodie, `scripts/perf/meshopt-garment.mjs`, bit-exact.
- brotli q3 gaat van 11,70 naar 11,50 MB.
- Dat is −0,2 MB, niet de moeite van een nieuwe decoder in het startpad. Niet overgenomen.

### Download per product, koud, desktop (`data/perprod/`)
| Product | Base | P2 | **P3** | P3 − P2 |
|---|---|---|---|---|
| black-hoodie | 50,32 | 47,35 | **43,55** | −3,80 |
| grey-hoodie | 50,31 | 47,34 | **43,53** | −3,81 |
| green-hoodie | 50,36 | 47,39 | **43,59** | −3,80 |
| taupe-tshirt | 40,62 | 40,63 | **36,82** | −3,81 |
| blue-tshirt | 40,56 | 40,58 | **36,77** | −3,81 |
| white-longsleeve | 41,26 | 41,27 | **37,47** | −3,80 |
| black-longsleeve | 41,26 | 41,28 | **37,47** | −3,81 |
| washed-black-denim | 58,18 | 55,22 | **51,41** | −3,81 |
| black-sweatpants | 55,08 | 52,11 | **48,31** | −3,80 |

- Alle waarden zijn MB wire (M).
- Tijd tot 3D per product, desktop:
  - P3 2,07–2,52 s
  - P2 2,09–2,65 s
  - Base 2,63–3,85 s
- Lazy loading:
  - Elk product laadt al alleen zijn eigen kledingbestanden.
  - Een volgend product haalt alleen wat het nog mist (sessie: herhaald wisselen ~620 ms).
  - De 3D-startbestanden (figuur, outfit) zijn gedeeld en nodig voor het eerste beeld.
  - Te zien aan de tabel: een tee-pagina laadt 36,8 MB en een hoodie-pagina 43,6 MB, omdat de hoodie-bestanden alleen op hoodie-pagina's worden opgehaald.

### Lopend beeld, black hoodie, onbegrensd (`data/runtime/rt_*.json`)
| Meting | P2 | P3 | Label |
|---|---|---|---|
| Desktop fps gem. / 1%-low | 83,3 / 39,7 | 82,8 / 40,0 | M |
| Desktop frametijd p50 / p95 (CPU-kant incl. wachten op GPU) | 11,0 / 22,5 ms | 11,2 / 22,5 ms | M |
| Desktop JS per frame p50 / draw-aanroepen p50 | 0,1 / 10,8 ms | 0,1 / 10,9 ms | M |
| Desktop GPU p50 / p95 | 20,85 / 22,13 ms | 21,0 / 22,11 ms | M |
| Telefooninstellingen fps / 1%-low | 150,9 / 69,5 | 152,7 / 69,0 | E |
| Telefooninstellingen GPU p50 / p95 | 11,31 / 12,36 ms | 11,2 / 12,36 ms | E (Mac-GPU) |

- Cijfers van Base en P1 onder dezelfde opzet: zie het rapport van fase 1–2.
  - Desktop 72,9 / 71,1 fps.
  - GPU p50 23,7 / 24,9 ms.
- P3 verandert niets aan het renderen. De verschillen met P2 vallen binnen de meetruis.

### Geheugen (5 min sessie, desktop, 30 productwissels; `data/runtime/session_*.json`)
| Meting | P2 | P3 | Label |
|---|---|---|---|
| JS-heap min–max / eind | 17–41 / 21 MB | 17–53 / 21 MB | M |
| GPU-proces start → piek → eind | 1265 → 1867 → 1284 MB | 1262 → 1867 → **1239 MB** | M |
| Renderer-processen (incl. workers) start → piek → eind | 437 → 842 → 595 MB | 410 → 806 → 567 MB | M |
| Geometrieën / texturen op de GPU aan het eind | 20 / 38 | 20 / 38 | M |
| fps mediaan (vsync) / herhaalde wissel mediaan | 60,3 / 619 ms | 60,3 / 630 ms | M |

GPU-texturen per product, black hoodie (`scripts/perf/gpu-textures.mjs`):
- 16 texturen inclusief mipmaps.
- Desktop 533 MB, telefoon 399 MB.
- De vier 4096²-kaarten zijn samen 358 MB: hoodie base, relief, stitch en jeans stitch.
- Ongewijzigd tegenover P2 (dezelfde bestanden).
- Het rapport van fase 1–2 noemde ~405 MB. Dat was een schatting zonder alle mipmaps en zonder de array-textuur.

## 2. WebGL-contextverlies en herstel (onderzoek op jouw verzoek)

### Hypothese `scene.environment.dispose()` in `stage.js:82`: niet bevestigd
De gerichte probe (`scripts/perf/context-probe.mjs`) doet het volgende:
- Elke `gl.create*` krijgt een label met de contextgeneratie.
- Elke `delete*` op een object uit een oude generatie wordt gelogd, met stack en `getError`.
- Dat gebeurt 10 cycli lang, in Chromium en WebKit.

| Vraag | Antwoord |
|---|---|
| Komen de 3 meldingen van de oude omgevingstextuur? | **Nee.** Geen enkele foute delete komt uit `stage.js`. |
| Werkelijke bron, per verlies 27 foute deletes (= de 25 + 2 consolemeldingen) | (1) three.js `WebGLShadowMap.render`: de nieuwe schaduwkaart ziet "type veranderd" en ruimt de oude schaduwkaart op. Dat zijn 3 deletes (dieptetextuur, framebuffer, textuur) via de oude dispose-listeners. (2) `GpuTrim` bij de eerste productwissel na herstel: 24 deletes (6 texturen, 16 buffers, 2 VAO's), ook via oude listeners. |
| Waren die resources bij het verlies al ongeldig? | Ja. Ze horen bij de verloren context, en de browser heeft ze al vrijgegeven. Er is niets aangemaakt of verwijderd tijdens het verlies zelf. |
| Probeert het herstel oude resources via de nieuwe context te verwijderen? | **Ja.** three.js maakt bij herstel nieuwe interne administratie aan, maar de oude dispose-listeners blijven aan de objecten hangen. Een latere `dispose()` laat zo de oude administratie objecten van de oude context via de nieuwe `gl` verwijderen. Precies daar komt "object does not belong to this context" vandaan. |
| Geheugen bij herhaald verlies (vóór de fix) | Per cyclus +34 WebGL-texturen, +106 buffers, +21 programma's en +7 WeakMaps. Na 10 cycli: 36 → 376 texturen, 106 → 1166 buffers, JS-heap na GC 13,2 → 19,0 MB. De oude administratie bleef bereikbaar via listeners op de DFG-LUT-textuur van three.js, bot-texturen, de contact-quad en materialen. |
| Lost een andere disposal-volgorde het op? | Nee, de volgorde is niet de oorzaak. De oorzaak is dat de oude listeners blijven hangen. |

### Correctie (gericht, alleen voor deze oorzaak)
Bestanden: `web/src/live/scene.js` en `web/src/live/trim.js` (`lostContextObjects`, `forgetLostContext`).
1. Bij `webglcontextlost` wordt vastgelegd welke objecten de renderer kent. Dat zijn geometrieën, materialen, alle texturen, ook in shader-uniforms, render targets, schaduwkaarten, bot-texturen, contact-passes en de omgeving.
2. Bij `webglcontextrestored`, vóór de rest van het herstel, worden van precies die objecten de oude dispose-listeners losgemaakt. De objecten zelf blijven bestaan en worden door de nieuwe context opnieuw geüpload.

Niets wordt onderdrukt: er is geen filter op consolemeldingen en geen try/catch rond `gl.delete*`.

### Resultaat na de correctie (`data/context/`)
| Meting | Vóór | Na, Chromium | Na, WebKit | Label |
|---|---|---|---|---|
| Foute deletes in 10 cycli | 270 | **0** | **0** | M |
| WebGL-meldingen in de console | 250× delete + 20× deleteVertexArray | **0** | **0** | M |
| WebGL-texturen / buffers / programma's na 10 cycli (vóór het eerste verlies: 36 / 106 / 26) | 376 / 1166 / 236 | **35 / 106 / 26** | n.v.t. (geen heap-API) | M |
| WeakMaps (three.js-administratie) | 15 → 85 | **15 → 15** | | M |
| JS-heap na GC | 13,2 → 19,0 MB | **13,5 → 13,8 MB** | | M |
| Beeld vóór 1e verlies vs na 10e herstel | — | **max. verschil 0** | **max. verschil 0** | M |
| Na herstel: maat XL, productwissel, doek trekken | OK | **OK, geen NaN** | **OK, geen NaN** | M |

- Licht, materialen, reflecties en omgeving zijn na herstel identiek: pixel-identiek, zie `visual/context/`.
- `context-loss.mjs` (5/5) en `webkit-check.mjs` slagen in beide engines.
- Na herstel staan er 35 WebGL-texturen tegenover 36 vóór het eerste verlies. Dat aantal blijft gelijk over alle 10 cycli: geen groei.

### WebKit-meldingen, P2 tegen P3
| Melding | P2 | P3 vóór fix | **P3 eind** |
|---|---|---|---|
| Ongebruikte GLB-preload | 6× | 0 | **0** |
| "delete: object does not belong to this context" | 58× | 3× | **0** |
| Font-preload BebasNeue niet gebruikt | soms | soms | **soms** (bestaand, lage prioriteit) |

## 3. GLB-preloads vervangen: geen negatief effect op de 3D-starttijd
Vraag: heeft het weghalen van de twee GLB-preloads (`<link rel="preload" as="fetch">` voor figuur en outfit) een negatief effect op de eerste 3D-laadtijd?

Opzet:
- Drie varianten van dezelfde build, alleen `index.html` verschilt (`data/preload/`):
  - **early**: een eigen fetch in de `<head>`, die de loader daarna parseert (tussenstand van fase 3)
  - **preload**: de oude `<link rel="preload">`-regels
  - **geen**: helemaal geen vroege download; de loader vraagt de bestanden zelf
- Black hoodie, koud.

| Meting | early | preload | **geen** | Label |
|---|---|---|---|---|
| Chrome desktop tot 3D (2 runs) | 2,29 / 2,31 s | 2,48 / 2,29 s | 2,49 / 2,27 s | M |
| Chrome desktop TBT | 357–359 ms | 348–368 ms | 341–364 ms | M |
| Chrome telefoon 4× tot 3D | 5,91 / 5,80 s | 5,90 / 5,79 s | 5,84 / 5,72 s | E |
| Chrome telefoon 4× + 4G tot 3D | 43,49 / 43,12 s | 43,29 / 43,06 s | 43,32 / 43,26 s | E |
| Chrome verzoeken / download | 51 / 43,55 MB | 51 / 43,55 MB | 51 / 43,55 MB | M |
| WebKit tot 3D (7 runs, wisselende volgorde) | 2,63–2,66 s | 2,53–2,62 s | **2,47–2,57 s** | M |
| WebKit verzoeken | 51 | **53: beide GLB's 2× gedownload** + 2 waarschuwingen | 51 | M |

Conclusie:
- **Geen negatief effect.** Zonder preload is de tijd tot 3D in Chrome gelijk, binnen de meetruis. In WebKit is hij gelijk of iets sneller.
- De module-JS vraagt beide bestanden binnen ~50 ms zelf aan (Resource Timing). De downloads zijn lokaal in alle varianten na ~740 ms klaar. Wat daarna komt is CPU-werk, en een vroegere start van twee kleine bestanden helpt daar niet.
- De early-fetch-variant was in WebKit consequent ~0,1 s trager (alle 7 runs). Daarom is die ook weggehaald. De eindbuild laadt de startbestanden gewoon via de loader:
  - één download in elke engine
  - geen preload-waarschuwingen
  - minder code
- Met de oude preload-regels downloadt WebKit/Safari de twee startbestanden dubbel. Dat is +5,6 MB (S: ~5 s extra over 4G bij 9 Mbit/s) en dat was in P2 het geval.
- WebKit heeft geen netwerkrem in Playwright. Een 4G-meting in WebKit is dus niet gedaan (D voor Safari op iPhone).

## 4. KTX2-proef (afgewezen als standaard)
- Encoder: basisu 2.50, dezelfde resolutie, mipmaps per niveau.
- Pagina: black hoodie.
- Transcoder in een worker.
- Op de Mac wordt UASTC → ASTC.

| Variant | GPU-texturen desktop | GPU-texturen telefoon | Desktop tot 3D | Desktop TBT | Telefoon tot 3D / TBT | Label |
|---|---|---|---|---|---|---|
| WebP (huidig) | 533 MB | 399 MB | 2,51–2,58 s | 320–379 ms | 2,45–2,47 s / 332–344 ms | M / E |
| UASTC overal | 150 MB | 150 MB | 1,95–1,97 s | 140–158 ms | — | M |
| ETC1S overal | 86 MB | — | — | — | — | M |
| Hybride (UASTC, behalve stiksel-kaarten) | 285 MB | 150 MB | 1,97 s | 154–186 ms | 1,94 s / 123–131 ms | M / E |

- Denim-pagina: 824 → 441 MB (UASTC) / 575 MB (hybride).
- Transcoderen kost ~3,3–4,0 s worker-tijd in totaal. Dat gebeurt buiten de main thread.

Beeld (close-ups op vaste camerapunten: borst, rug, zoom, manchet, capuchon, jeans, 3× vergroot; `visual/ktx2/`, `data/ktx2/cmp*.tsv`):
- **ETC1S:** tot 30 % van de pixels > 6 niveaus op de jeans; stiksels blokkerig. → afgewezen.
- **UASTC:** stiksels zichtbaar geknikt of onderbroken bij 3×. De stiksel-kaarten zijn datakaarten (vorm en afstand), en blokcompressie breekt die. Niveau 4 en box-mip hielpen niet. → afgewezen.
- **Hybride:** max. 0,1 % > 6 niveaus, geen kleurverschuiving (< 0,1 niveau), bij 3× niet te zien. Wel twee nadelen:
  - De **download wordt groter.** UASTC-bestanden zijn 5–8× zo groot als WebP, +~25 MB voor de kaarten zonder stiksels. RDO (λ 0,5 / 1,0) haalt daar maar 8–30 % af. Dat werkt het downloaddoel en de 4G-tijd direct tegen.
  - Het is meetbaar niet bit-gelijk. Volgens jouw regel ("geen zichtbare verslechtering") is het verdedigbaar, maar het is geen verliesloze stap.
- `print_back.webp` (1848×1206) is geen veelvoud van 4. Voor KTX2 zou die opgevuld moeten worden.

Besluit:
- Niet de standaard. De code staat achter de build-vlag `VITE_KTX2_TRIAL=1` en wordt zonder die vlag niet meegebouwd.
- Bestanden en transcoder staan in `web/archive/live/ktx2` en `.../basis`, buiten git (`.gitignore`). Ze zijn opnieuw te maken met `scripts/perf/ktx2-encode.mjs`.
- **Optie voor jou:** de hybride variant alleen op telefoons. Dat is 399 → 150 MB GPU-geheugen, mogelijk relevant voor iPhone (D). Het kost wel ~+25 MB download.

## 5. Schaduw-hergebruik en adaptieve kwaliteit

**Key-schaduw hergebruiken bij stilstand: niet mogelijk zonder verlies.**
- De idle-animatie staat nooit stil. Gemeten over 12 s (`data/runtime/motion.json`):
  - Lichaam per frame: p50 0,44 mm, p90 0,77 mm.
  - 0 % van de frames beweegt < 0,1 mm, 11,5 % < 0,25 mm.
  - Catwalk-idle: p50 0,97 mm.
- Eén schaduwkaart-texel is ≈ 0,56 mm. Er is dus geen frame waarin hergebruik gegarandeerd hetzelfde beeld geeft.

**Key-schaduw elk 2e frame.**
- Desktop GPU 21,0 → 18,0–18,7 ms, fps ~83 → ~93–95. Telefooninstellingen 11,2 → 9,5–9,7 ms.
- Nadeel: de schaduw ijlt een frame na. → niet toegepast.

**Overslaan van het zachte filter waar geen blokker is (`?ks=lit`, alleen test).**
- Desktop GPU 21,2 → 19,6 ms (−8 %).
- Nadeel: fijne contactlijnen veranderen, tot 0,11 % > 6 niveaus (zoom, zak, manchetvouwen; `data/shadow/`). → niet toegepast.

**Room-light-pass.** Daar geldt dezelfde beweging, dus geen verliesloos hergebruik.

**Adaptieve kwaliteit.**
- De bestaande aanpassing verlaagt alleen de pixelratio en de room-light-schaal als het echt hapert.
- Er is niets toegevoegd. Alles wat meetbaar sneller is, verlaagt een van de verboden dingen: render- of textuurresolutie, schaduw, polygonen of animatie.

## 6. Legacy-bestanden naar het archief
- 51 bestanden zijn verplaatst van `web/public/live` naar `web/archive/live`, met `git mv` zodat de geschiedenis blijft. De lijst staat in `data/archive/archive_list.txt`.
  - Voorbeelden: `hoodie_r1.bin`, `character_fashion.glb`, `outfit.glb`, `studio_small_09_1k.hdr`, oude `face*`- en `hoodie_k2`-varianten, oude tex-kaarten, `room.bin`, `cuffs.bin`, `trousers/sweat_regress`, `trousers/denim_fine`.
  - 25 daarvan stonden ook in de push-clone (50,4 MB). Die gaan dus niet meer naar Vercel.
- Elke verwijzing is eerst nagelopen. Alle 51 waren alleen bereikbaar via ontwikkelschakelaars of werden nergens meer gebruikt:
  - `?mesh=full`, `?glb=full`, `?garment=old`, `?shoes=scan`
  - oude face/hoodie-varianten
  - `shoe-check`-controle
- Lokaal blijft alles werken:
  - **Vite-dev** serveert `/live/*` uit `archive/` als het niet in `public/` staat (padcontrole, `no-store`).
  - **`serve.mjs` met `ARCHIVE=1`** doet hetzelfde.
  - **`scripts/perf/archive-check.mjs`** controleert dat elke schakelaar met archief werkt en zonder archief een 404 geeft. Standaardpagina's: 0 mislukte verzoeken.
- Build-map van 361 MB naar 161 MB.
- Bake- en encode-scripts schrijven nu naar `archive/`.
- Bekende beperking: de Vite-dev-server weigert `index.html` met 403 vanwege de `::` in het projectpad. Dat was al zo met de oorspronkelijke config. De archief-fallback van de dev-server is daarom op bestandsniveau getest.

## 7. Tests en stabiliteit (eindbuild, `data/tests_final/`)
| Test | Resultaat |
|---|---|
| typecheck | OK |
| archive-check | 33/33 |
| scene-equal (startbestanden vs originelen, 9 producten) | alle meshes identiek |
| snelle visuele set P2 vs eindbuild | 56/56, max. 1 niveau |
| gate | 12/12 |
| routes | **51/51** (was 50/51) |
| page-check | **OK, 32 controles** (faalde op de basislijn) |
| fit-check | **OK, 94 controles** (faalde op de basislijn) |
| reset / coverage / outfit / clip | 16 / 25 / 42 / 15 |
| shoes | 25 + bedoelde controle-FAIL (draait nu op het archief; zonder archief een duidelijke melding in plaats van een stille pass) |
| cloth-equal / fit-equal (30 stappen + failover) | bit-identiek |
| context-loss | 5/5, herstel pixel-identiek |
| context-probe 10 cycli | Chromium en WebKit: 0 foute deletes, geen groei (§2; gedraaid op de tussenbuild, herstelcode gelijk aan de eindbuild) |
| webkit-check (productpagina's, wissel, herstel) | Chromium: alles geslaagd, geen meldingen. WebKit: alles geslaagd behalve 2× "geen meldingen", beide alleen door de bekende font-preload-melding (BebasNeue) |

**De drie eerder falende tests.** Er is niet versoepeld:
1. **routes "retry loads the product"**
   - Oorzaak: een echte app-fout. `texturesReady` startte na een mislukte textuurlaad wel een nieuwe poging, maar gaf meteen de oude fout terug. Daardoor mislukte de eerste "Try again" altijd, ook als het netwerk weer werkte. Nu wacht hij op de nieuwe poging.
   - Opgelost in `textile.js`.
2. **page-check**
   - Oorzaak: de test zocht verouderde bestandsnamen en UI. Hij is bijgewerkt naar de bestanden die de pagina echt laadt.
   - De controle blijft even streng: hij controleert nu dat de pagina zelf de nieuwe bestanden laadt, niet de eigen fetch van de test.
3. **fit-check**
   - Oorzaak: hetzelfde, een verouderde test-URL en UI.

Ook bijgewerkt naar de gedeployde bestanden:
- gate-, routes- en deploy-check: `outfit_lite.glb` en `character_fashion_w.glb`.

## 8. Visuele vergelijkingen
- **Volledige matrix, P3 tegen P2.** 832 beelden: 9 producten × alle maten × 16 lichamen, deterministisch. **832/832 pixel-identiek** (`data/visual/full_matrix_p2_vs_p3.tsv`).
- **Snelle set na elke wijziging.** 56 beelden, max. 1 niveau verschil (`quick_*.tsv`).
- **Scène-hash.**
  - `scene-equal.mjs` vergelijkt de startbestanden met de originelen (`?glb=full`), voor elk product.
  - Gelijk: alle vertex-arrays, indices, matrices, botten en textuur-instellingen.
- **Herstel na contextverlies.** Beeld vóór het verlies tegen na 10 herstelcycli: max. verschil 0 in beide engines.
- **KTX2.** Zie §4.
- **Base tegen P2.** Zie het rapport van fase 1–2. Hoodie in het slechtste geval 0,056 % > 6 niveaus, de rest identiek. P3 voegt daar niets aan toe.

## 9. Chrome- en WebKit-compatibiliteit
| Onderdeel | Chromium (Chrome, Metal) | WebKit (Playwright, Mac) | Label |
|---|---|---|---|
| Alle 9 productpagina's, wissel, maat, doek | OK | OK | M |
| Module workers (doek, pasvorm) | OK | OK | M |
| Contextverlies en herstel, 10× | OK, 0 meldingen, geen groei | OK, 0 meldingen | M |
| Startbestanden één keer gedownload | OK | **OK** (P2: twee keer) | M |
| Meldingen | 1× 404 `/favicon.ico` (project heeft geen favicon; bestaand) | soms font-preload BebasNeue (bestaand) | M |
| Safari op iPhone, Samsung Chrome | niet getest | niet getest | D |

Een fallback naar het oude gedrag blijft bestaan:
- als een worker uitvalt (zelfde code op de pagina);
- als de KTX2-loader ontbreekt (alleen in de proefbuild).

## 10. Resterende waarschuwingen en beperkingen
1. **Doelen niet gehaald zonder beeldverlies** (zie §0):
   - 43,6 MB tegenover < 25 MB
   - GPU-texturen 533 / 399 MB tegenover < 150 MB
   - GPU desktop 21 ms tegenover < 16,7 ms (telefooninstellingen 11,2 ms, E)
   - TBT telefoon 4× ~2,8 s tegenover < 2 s
   - 4G koud 43 s tegenover < 10 s. 4G warm is 5,9 s.
2. **Verliesgevende opties staan klaar, maar zijn niet ingebouwd.** Ze vragen jouw keuze:
   - KTX2-hybride op telefoons
   - key-schaduw elk 2e frame
   - `ks=lit`
3. **Font-preload-melding.** Lage prioriteit, niet aangepast.
4. **404 `/favicon.ico`.** Alleen cosmetisch in de console.
5. **De Vite-dev-server en het `::`-pad.** Zie §6.
6. **`print_back.webp` geen veelvoud van 4.** Alleen relevant voor KTX2.
7. **Rendererpiek door de workers.** +~135 MB, al in fase 2. Het iPhone-geheugen is niet gemeten (D).
8. **Cache- en poortgedrag op Vercel zelf niet getest.** Na een eventuele deploy controleren met `deploy-check.mjs`.

## 11. Gewijzigde bestanden
- **Code:**
  - `web/src/live/scene.js`, `trim.js`: contextherstel
  - `textile.js`: retry-fix, KTX2-proef achter vlag
  - `contact.js`: testschakelaar `ks=lit`
  - `web/index.html`: de twee GLB-preloads weg (§3)
  - `web/vite.config.ts`: versies en dev-archief; perf-exclude weg
  - `server/serve.mjs`: `ARCHIVE=1`
  - `.gitignore`
- **Assets:**
  - nieuw: `web/public/live/character_fashion_w.glb` (5,46 → 4,02 MB, pixels identiek) en `outfit_lite.glb` (5,17 → 2,61 MB)
  - originelen in `web/archive/live/`
  - 51 bestanden verplaatst
  - `web/perf-exclude.json` verwijderd
- **Tests:** `gate-check`, `routes-check`, `page-check`, `fit-check`, `deploy-check`, `shoe-check`, `scripts/perf/load.mjs` (`ALL=1`), `runtime.mjs`.
- **Nieuwe scripts in `web/scripts/perf/`:**
  - `context-probe`, `webkit-check`, `webkit-load`, `archive-check`, `closeups`
  - `gpu-textures`, `glb-slim`, `meshopt-garment`, `ktx2-encode`
  - `motion-check`, `scene-equal`

## 12. Nodig op fysieke toestellen (D)
Ongewijzigd ten opzichte van fase 1–2 §11. Daarbij komt:
- contextverlies op iPhone: app wisselen, scherm vergrendelen;
- geheugen bij 399 MB texturen;
- of de KTX2-hybride daar zichtbaar verschil maakt.

## 13. Status
- Niets gepusht, gemerged of gedeployd.
- Branch `perf/phase3` lokaal gecommit.
- Push-clone: `main` lokaal op a57ecc6, origin en live op `eae85c0`.
