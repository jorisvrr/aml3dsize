# Performance fase 1 en 2: eindrapport (8 dec 2026)

Branch `perf/phase1-2` (lokaal, niet gemerged, niet gepusht, niet gedeployd). Basislijn: tag `perf-baseline-2026-12-08` (91b0d95).

Labels: **M** = gemeten op Mac (M3 Pro, Chrome headless, Metal) · **E** = geëmuleerd (Mac-GPU, telefoon-viewport 412×915 @2,625, CPU-vertraging via CDP; workers met dezelfde factor vertraagd via `?clothslow`/`?fitslow`) · **S** = schatting · **D** = alleen op een fysiek toestel te meten.
Geen fysieke Samsung of iPhone, geen Safari/WebKit getest. GPU-cijfers van de Mac zeggen niets absoluuts over Mali/Adreno/Apple-telefoon-GPU's.

**Meetopzet eindronde.** Alle drie de builds (Base = tag, P1 = fase 1 = 0da984e, P2 = eindstand = bc90c23) draaiden naast elkaar op lokale servers en zijn kort na elkaar met dezelfde scripts gemeten. Vergelijk alleen binnen deze tabellen. De absolute cijfers uit de ochtend-audit (`../baseline_2026-12-08/RAPPORT.md`, bv. desktop 35 fps) zijn onder andere omstandigheden gemeten (live site, andere machinebelasting) en zijn niet één-op-één vergelijkbaar. Ruwe data: `data/`, script per meting: `data/run.sh`.

## 1. Basislijn vs fase 1 vs fase 2

### Lopend beeld (black hoodie, idle + doek, zonder vsync-limiet)
| Meting | Base | P1 | P2 | Label |
|---|---|---|---|---|
| Desktop fps gem. / 1%-low | 72,9 / 35,4 | 71,1 / 34,0 | **79,7 / 37,7** | M |
| Desktop JS per frame p50 | 4,1 ms | 4,1 ms | **0,1 ms** | M |
| Desktop main thread per frame (JS + draw-aanroepen, vsync) | 5,6 ms | 5,6 ms | **0,4 ms** | M |
| Desktop GPU-tijd p50 / p95 | 23,7 / 27,9 ms | 24,9 / 27,3 ms | **21,7 / 22,8 ms** | M |
| Driehoeken per frame | 1,94 M | 1,94 M | **1,67 M** | M |
| Telefooninstellingen fps / 1%-low | 123,6 / 58,4 | 122,8 / 57,0 | **146,9 / 68,1** | E |
| Telefooninstellingen main thread per frame | 5,1 ms | 5,1 ms | **0,7 ms** | E |
| Telefooninstellingen GPU p50 / p95 | 13,45 / 15,4 ms | 13,58 / 16,0 ms | **11,0 / 13,0 ms** | E (Mac-GPU) |

### Doek slepen, telefooninstellingen, vsync 60 Hz (cloth-worker-check)
| CPU-vertraging | Base | P1 | P2 | Label |
|---|---|---|---|---|
| 1× | 60 fps, JS ~5 ms | gelijk | 60 fps, JS 0,2 ms | E |
| 4× | 41,5 fps, 1%-low 22,7, JS 21,3 ms | ≈ base | **60 fps, 1%-low 53,8, JS 0,1 ms** | E |
| 6× | 27,3 fps, 1%-low 16,1, JS 32 ms, 3 long tasks | ≈ base | **60 fps, 1%-low 49,5, JS 0,1 ms** | E |

Overal geen NaN; piek-uitrekking bij trekken ~0,18 m in alle builds (zelfde doekgedrag).

### Interactie (INP)
| Meting | Base | P1 | P2 | Label |
|---|---|---|---|---|
| inp.mjs slechtste interactie, desktop | 288 ms (maat XL) | 256 ms | **32 ms** | M |
| inp.mjs slechtste interactie, telefoon 4× | 736 ms (maat M) | 704 ms | **64 ms** | E |
| Maat/bouw wisselen ×12, desktop: INP max / langste framegat / long tasks totaal | 256 / 367 / 3145 ms | 224 / 300 / 2773 ms | **48 / 17 / 0 ms** | M |
| Idem telefoon 4× | 1096 / 1633 / 12893 ms | 968 / 1400 / 11214 ms | **80 / 50 / 66 ms** | E |
| Klik tot nieuwe pasvorm zichtbaar (mediaan), desktop / 4× | 253 / 1085 ms | 225 / 964 ms | 133 / 503 ms | M / E |

Desktop-INP 48 ms bij maatwissels is een headless-artefact: elke klik meet 48 ms tot er één lange taak is geweest, daarna 32 ms (click-latency.mjs, in beide builds).

### Laden (black hoodie, lokale server, schijfcache)
| Meting | Base | P1 | P2 | Label |
|---|---|---|---|---|
| Koude transfer | 66,2 MB | 60,7 MB | 61,7 MB (+1,0 MB schaduwproxy, +workers) | M |
| Warme herhaling transfer | 5,7 MB | 0,01 MB | **0,01 MB** | M |
| Desktop 3D klaar (veil weg) | 3,31 s | 2,48 s | **2,29 s** | M |
| Desktop TBT tot 3D / langste taak | 2116 / 1061 ms | 1274 / 967 ms | **368 / 184 ms** | M |
| Telefoon 4× 3D klaar | 10,2 s | 6,67 s | **5,99 s** | E |
| Telefoon 4× TBT / langste taak | 8557 / 3890 ms | 5033 / 3121 ms | **3158 / 478 ms** | E |
| Telefoon 4× + 4G koud tot 3D | 68,2 s | 59,8 s | 59,7 s | E (netwerkgebonden) |
| Telefoon 4× + 4G warm tot 3D | 15,5 s | 6,8 s | **6,0 s** | E |

### Geheugen en wisselen (5 min sessie desktop, 30 productwissels, 222 interacties)
| Meting | Base | P1 | P2 | Label |
|---|---|---|---|---|
| JS-heap min–max / eind | 16–82 / 35 MB | 25–81 / 39 MB | **17–52 / 21 MB** | M |
| GPU-proces start → piek → eind | 1209 → 2372 → 2369 MB | 1204 → 1813 → 1527 MB | 1265 → 1867 → **1231 MB** | M |
| Renderer-processen (incl. workers) start → piek → eind | 397 → 684 → 614 MB | 368 → 657 → 586 MB | 451 → **819** → 594 MB | M |
| Geometrieën / texturen op de GPU aan het eind | 41 / 52 | 19 / 38 | 20 / 38 | M |
| Productwissel eerste bezoek (tee / denim / longsleeve) | 1123 / 1306 / 1298 ms | 873 / 1242 / 897 ms | **753 / 985 / 738 ms** | M |
| Productwissel herhaald (mediaan) | ~620 ms | ~690 ms | ~620 ms | M |
| fps mediaan tijdens sessie (vsync) | 60,1 | 60,1 | 60,3 | M |

Rendererpiek P2 is ~135 MB hoger: de twee workers houden eigen kopieën van doek- en pasvormdata. Aan het eind van de sessie is het weer gelijk (594 vs 614 MB). Op iPhone is dit een aandachtspunt (D).

## 2. Winst per stap
| Stap | Wat | Belangrijkste gemeten winst | Beeld |
|---|---|---|---|
| 1 | Versie-adressen `?v=<hash>` (1 jaar private/immutable, wachtwoordpoort blijft op elk verzoek), geen `no-store` meer, preload = loader (geen dubbele GLB), snellere exacte initialisatie (doekproxy 963 → 148 ms), hoodie gekwantiseerd 26,6 → 21,0 MB (brotli 13,0 → 9,6 MB), context-loss-herstel, GPU-trim (huidig + vorig product), minder allocaties | warm 5,7 → 0,01 MB; cold 66,2 → 60,7 MB; desktop 3D 3,31 → 2,48 s; telefoon 4× 10,2 → 6,7 s; GPU-proces eind 2369 → 1527 MB (M/E) | hoodie: ≤ 0,056 % pixels > 6 niveaus; overige identiek |
| 2.1 | Doeksimulatie in een Web Worker (dubbele buffers, transfer, fallback op de pagina) | main thread per frame 5,6 → 0,4 ms; 6× slepen 27 → 60 fps (E) | bit-identiek (cloth-equal) |
| 2.2 | Hardware-PCF | **Niet overgenomen**: zou een extra texture-unit vragen, de shader zit al op het maximum van 16. Meerwaarde bovendien klein (GPU p50 −2,8 ms bij volledig weglaten van het filter) | n.v.t. |
| 2.3 | Lichtere dieptegeometrie voor de hoodie (40 % driehoeken, alle meebewegende punten vast, max 0,27 mm) in schaduw- en room-light-pass | GPU p50 desktop 24,3 → 21,8 ms, telefoon 13,9 → 11,2 ms (M/E) | ≤ 0,016 % pixels > 6, niets > 16 |
| 2.4 | Maat/bouw-herberekening in een Web Worker, resultaat in één frame samen met het lichaam | long tasks bij 12 wissels 1398 → 0 ms; INP 136 → 48 ms; 4×: 528 → 80 ms | bit-identiek (fit-equal, 30 stappen + failover) |
| 2.5 | Texturen één per taak naar de GPU, bounding spheres vóór het eerste frame | desktop TBT 1011 → 378 ms, langste taak 985 → 184 ms; 4×: 3152 → 460 ms | bounding spheres identiek, 54/56 identiek |

## 3. Totaal Base → P2
| Doel | Resultaat | Label |
|---|---|---|
| 55–60 fps | 60 vsync; 79,7 / 146,9 fps onbegrensd (desktop / telefooninstellingen) | M / E |
| 30+ op low-end | 60 fps bij 6× CPU tijdens slepen (was 27) | E; op echt toestel D |
| Main thread < 5 ms per frame | 0,4 ms desktop, 0,7 ms telefooninstellingen (was 5,6 / 5,1) | M / E |
| Minder GPU-tijd | p50 −8 % desktop, −18 % telefooninstellingen; p95 −18 % / −16 % | M / E |
| Bijna geen herhaalde transfer | 5,7 MB → 0,01 MB | M |
| TBT ≥ 50 % lager | desktop −83 % (2116 → 368 ms), telefoon 4× −63 % (8557 → 3158 ms) | M / E |
| INP < 200 ms | 32 ms desktop, 64 ms telefoon 4× (was 288 / 736) | M / E |
| Sneller starten op mobiel | 4×: 10,2 → 6,0 s (−41 %); 4G warm 15,5 → 6,0 s; 4G koud 68 → 60 s | E |
| Stabiel geheugen | heap vlak; GPU-proces eind 2369 → 1231 MB; rendererpiek +135 MB (workers) | M |

## 4. Visuele vergelijking
- Volledige matrix (`visual/full_matrix_final_vs_baseline.*`): 832 beelden = 9 producten × alle maten × 16 lichamen, deterministisch (gepauzeerde lus, vaste stappen van 1/60 s), P2 tegen Base.
- Tees en longsleeves: alle 384 pixel-identiek.
- Hoodies, slechtste geval (grey hoodie, 190a, XXL): 0,056 % van de pixels > 6 niveaus, 0,014 % > 16, gemiddelde afwijking 0,086 niveau. Losse pixels gaan tot 104 niveaus, op een randje. Oorzaak: de 16-bit hoodie uit fase 1 (max 0,012 mm verschoven) plus de schaduwproxy uit 2.3.
- `visual/zoom3x_grey-hoodie_190a_XXL_baseline_final_diffx8.png`: 3× ingezoomd, Base / P2 / verschil ×8. Met het oog is niets te zien.
- `visual/diff_f_*.jpg`: verschilkaarten van de twee slechtste beelden.
- Silhouet, stofdetail, textuurresolutie, kleuren, licht, schaduwzachtheid, maatgedrag, doekgedrag en UI: niet aangepast.

## 5. Teruggedraaid of niet overgenomen
| Wat | Waarom |
|---|---|
| 2.2 hardware-PCF | Vraagt een extra texture-unit; die zitten al op het maximum van 16. |
| Schaduwproxy voor tee/longsleeve (10 %, 25 %, met vervormde vormen) | Veranderde kreukschaduwen bij de manchetten. |
| Hoodie-proxy op 10 % / 25 % | Veranderde zoomschaduw op de joggingbroek en de occlusie bij de capuchonrand. 40 % gehouden. |
| `img.decode()` vóór de upload | Geen winst: de tijd zit in de pixelkopie. |
| Uitsluiten van legacy-bestanden | `web/perf-exclude.json` is leeg gelaten, zie §8. |

Testaanpassingen (geen gedragswijziging):
- `routes-check` matcht nu het `?v=`-adres en wacht op de veil-fade.
- `cloth.grabs` is weer een getter.

Al falend op de basislijn (niet door dit werk):
- routes "retry loads the product"
- page-check en fit-check (geschreven voor een oudere pagina)

## 6. Functionele tests op P2
| Test | Resultaat |
|---|---|
| typecheck | OK |
| gate | 12/12 |
| routes | 50/51 (1 faalt ook op de basislijn) |
| reset | 16/16 |
| coverage | 25/25 |
| outfit | 42/42 |
| clip | 15/15 |
| shoes | 25/25 + bedoelde controle-FAIL |
| cloth-equal | bit-identiek, 3 tops |
| fit-equal | bit-identiek, worker, pagina en failover |
| first-frame-check | spheres en texturen identiek (tops) |
| context loss | alles OK, herstel pixel-identiek |

## 7. Gewijzigde bestanden en assets
- **Nieuw:**
  - `web/src/live/cloth-core.js`, `cloth-worker.js`, `fit-core.js`, `fit-worker.js`, `shadowproxy.js`, `trim.js`, `asset.js`
  - `web/perf-exclude.json`
- **Gewijzigd:**
  - `cloth.js`, `fit.js`, `scene.js`, `textile.js`, `contact.js`, `garment.js`, `bottoms.js`, `stage.js`, `hands.js`, `face.js`, `size.js`, `shoes.js`, `interior.js`, `armshape.js`, `character.js`
  - `web/src/main.ts`, `web/vite.config.ts`, `web/vercel.json`
- **Nieuwe assets:**
  - `web/public/live/hoodie_r1q.bin` (21,0 MB, gekwantiseerd)
  - `web/public/live/hoodie_r1_shadow.bin` (1,0 MB)
- **Originelen:** `hoodie_r1.bin` staat er nog en laadt met `?mesh=full`.
- **Scripts:** `web/scripts/perf/` (meet- en exactheidsscripts) en `web/scripts/routes-check.mjs`.
- **Schakelaars om terug te vallen of te vergelijken:**
  - `?clothworker=0`, `?fitworker=0`, `?shadowproxy=0`, `?texonce`, `?mesh=full`
  - test-only: `?clothslow=N`, `?fitslow=N`

## 8. Open beslissing: legacy-bestanden
In de deploy staan nog bestanden die geen standaardpagina opvraagt (o.a. `hoodie_r1.bin` 26,6 MB). Ze zijn alleen nog te bereiken via ontwikkelschakelaars zoals `?mesh=full`. Ik heb ze daarom niet als "bevestigd ongebruikt" uitgesloten. Lijst zetten in `web/perf-exclude.json` = uit de build, lokaal behouden. Dat scheelt alleen deploy-omvang, niets voor bezoekers. Jouw keuze.

## 9. Resterende knelpunten
1. **GPU: key-schaduw ≈ de helft van de GPU-tijd.** Zonder key-schaduw: desktop 21,3 → 10,75 ms (M), telefooninstellingen 11,1 → 6,9 ms (E).
2. **Texture-upload en GPU-geheugen.** 17 texturen, twee van 4096², ~405 MB op de GPU met mipmaps. De upload kost 2,3 s CPU bij 4× (nu gespreid, niet minder). Op iPhone het grootste geheugenrisico (D).
3. **Room-light-pass.** Zonder: desktop −2,4 ms GPU-tijd per frame (M).
4. **Opstartwerk (4×, E).** addInterior 343 ms, shapeHands 302 ms, tile-array 336 ms, laatste eerste-frame-blok ~460–620 ms.
5. **Koud laden over 4G blijft netwerkgebonden.** 61,7 MB, 60 s (E).
6. **Pasvorm-herberekening blokkeert niet meer, maar 2.4 maakte haar niet sneller.** Klik tot nieuwe vorm: 133 ms desktop, 503 ms bij 4× (Base 253 / 1085 ms, de winst kwam uit eerdere stappen).
7. **Extra geheugen van de workers.** Dubbele kopieën, rendererpiek +135 MB (M). Ruwe schatting (S): ~20–30 MB per bezochte top.

## 10. Browsercompatibiliteit
- **Module workers.** Vereist Chrome 80+, Safari 15+, Firefox 114+. Bij ontbreken, een fout of geen antwoord (doek 5 s, pasvorm 15 s) draait dezelfde code op de pagina, met het gedrag van vóór fase 2.
- **`scheduler.yield`** (alleen Chromium). Elders valt het terug op MessageChannel; setTimeout is bewust vermeden vanwege throttling in achtergrondtabs.
- **Schaduwproxy.** Gebruikt de meshopt-decoder (WebAssembly). Zonder WebAssembly, of bij een fout, wordt de volledige hoodie gebruikt, zoals vroeger.
- **Cache-headers.** De `immutable`/`private`-regels in `vercel.json` zijn alleen op de lokale server getest, niet op Vercel. Ook de poort (401 + no-store zonder cookie) is lokaal gecontroleerd. Na een eventuele deploy controleren met `deploy-check.mjs` en een tweede bezoek.
- **Safari/WebKit** helemaal niet getest (geen WebKit beschikbaar): context loss, workers, Transferables, geheugen.

## 11. Nodig op fysieke toestellen (D)
| Toestel | Te meten |
|---|---|
| Samsung (middenklasse, bijv. A5x, en een S-model), Chrome | fps en 1%-low idle en slepen; framegaten bij maatwissels; tijd tot 3D koud/warm via 4G; warmteontwikkeling na 5 min; GPU-tijd (key-schaduw); geen texture-fouten bij 16 units |
| iPhone (bijv. 12/13 en nieuwer), Safari | dezelfde metingen, plus: geheugen (tab-crash/herlaad bij ~405 MB texturen + workers); werking van module workers; herstel na context loss (app wisselen, scherm vergrendelen); cache bij tweede bezoek |
| Beide | visuele controle van het doek bij trekken; product- en maatwissels; wachtwoordpoort en terugkeer-URL |

## 12. Fase 3: alleen onderzoek, niets gebouwd
Bovengrenzen gemeten op P2 (`data/ub_*.json`), black hoodie, onbegrensd. GPU p50 desktop / telefooninstellingen.

| Onderwerp | Gemeten bovengrens | Verwacht voordeel | Visuele afweging | Advies |
|---|---|---|---|---|
| Room-light-diepte hergebruiken of minder vaak | uit: 21,3 → 18,9 / 11,1 → 9,7 ms; elk 2e frame: 20,5 / 10,3 ms | tot −11 % GPU-tijd | Om het andere frame: de schaduw loopt 1 frame achter bij bewegend doek. Alleen opnieuw tekenen als er iets bewogen heeft: geen verschil. | Alleen de variant "opnieuw bij verandering" (verliesloos) |
| Key-schaduw dynamisch bijwerken | uit: −50 %; elk 2e frame: 21,3 → 18,3 / 11,1 → 10,0 ms | −10 tot −14 % bij elk 2e frame; meer bij stilstand | Om het andere frame: schaduw ijlt na tijdens animatie en slepen. Schaduwkaart hergebruiken bij stilstand: geen verschil. | Hergebruik bij stilstand; lagere frequentie tijdens beweging alleen met jouw akkoord |
| KTX2/UASTC-texturen | n.v.t. (S) | GPU-geheugen ~405 → ~100–135 MB (8 vs 32 bit/pixel); upload van 2,3 s bij 4× naar enkele honderden ms; vooral winst op iPhone | Verliesgevend: stofdetail en normal maps moeten met de pixelmatrix worden bewezen. Bestanden kunnen groter zijn dan WebP; transcoder ~200 KB extra. | Proef op één hoodie, zelfde resolutie, met de volledige visuele matrix |
| Toestelbewuste adaptieve kwaliteit | pixelratio 1,5: 21,3 → 17,7 / 11,1 → 9,6 ms | −13 tot −17 % GPU | Zichtbaar minder scherp. Valt onder "mobile-specific visual compromises". | Niet zonder jouw akkoord; eerst fysieke metingen (D) |
| Simulatie slim plannen | doek kost ~4 ms per frame in de worker (M) | Minder CPU en batterij op telefoons, niet sneller op de main thread | Pauzeren alleen als het doek echt stil hangt (drempel); anders kans op een sprongetje bij herstart | Onderzoeken met cloth-equal als bewaker |
| Statische toestand niet opnieuw renderen | n.v.t. (S) | Bij echte stilstand ~0 GPU (batterij, warmte) | Geen verschil, mits elke bron van beweging (idle-clip, doek, licht) wordt meegeteld | Alleen relevant als er momenten zonder idle-animatie zijn; eerst nagaan |

Volgorde-advies:
1. Verliesloze stappen: schaduw en room-light hergebruiken bij stilstand, statisch frame overslaan.
2. KTX2-proef met visuele matrix.
3. Fysieke metingen (D).
4. Pas daarna eventueel adaptieve kwaliteit, met jouw akkoord.

## 13. Status
- Niets gemerged, gepusht of gedeployd.
- Live staat nog `eae85c0`.
- Icoon-commit `91f7fc0` staat nog ongepusht in de push-clone.
