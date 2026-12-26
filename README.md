# Gig Tracker

Gig Tracker verzamelt aankomende optredens van artiesten die je zelf volgt. Bezoekers zien de gepubliceerde agenda. Alleen de beheerder kan artiesten, bronnen en optredens wijzigen. De artiestenlijst staat in Firestore. Je hoeft geen JSON-bestand te onderhouden of opnieuw te deployen als er een artiest bij komt.

- [Dashboard](https://artist-gig-tracker.netlify.app/) · [Nederland](https://artist-gig-tracker.netlify.app/#NL) · [Beheer](https://artist-gig-tracker.netlify.app/admin)
- React en TypeScript voor de interface, Tailwind voor de vormgeving en Vite voor de lokale server en build.
- Firebase Authentication voor inloggen, Firestore voor opslag en Netlify Functions voor het ophalen van agenda’s.
- Een aparte wekelijkse Codex-taak controleert Resident Advisor en Bandsintown. De dagelijkse scanner gebruikt geen taalmodel.

## Een artiest toevoegen

1. Open `/admin` en log in met het geverifieerde beheerdersaccount.
2. Klik op **+ Artist**. Het invoerveld opent onderaan de lijst. Gebruik een unieke naam. De scanner koppelt resultaten op artiestennaam.
3. Klik op **+ Source** en plak een publieke HTTPS-link. Kies bij voorkeur de specifieke tourpagina van de artiest.
4. Begin met **Auto**. Controleer via **Preview** of de gevonden datums en locaties kloppen. Met ↗ open je de oorspronkelijke pagina.
5. Klik op **Save & publish**. De geplande taken lezen bij de volgende uitvoering de opgeslagen lijst.
6. Wil je direct resultaten? Open de artiest en kies **Sync artist**. Controleer bovenaan het scanrapport en eventuele voorstellen.

## Welke actie doet wat?

| Actie | Bereik | Opslag |
| --- | --- | --- |
| Preview | Eén bron | Toont de gevonden gigs, links en eventueel tekst. Importeren voegt een concept toe. |
| Sync artist | De automatisch leesbare bronnen van één artiest | Publiceert duidelijke resultaten meteen en zet twijfelgevallen ter beoordeling klaar. |
| Scan all artists | Alle automatisch leesbare bronnen | Dezelfde publicatieregels als bij Sync artist. |
| Save & publish | Je wijzigingen in de editor | Slaat de artiesten, gigs en beoordelingskeuzes op en werkt het dashboard bij. |
| Refresh in het scanoverzicht | Scanverslagen en beoordelingen | Leest de recente status. Start geen scan. |

Sla openstaande wijzigingen eerst op. Bij een gelijktijdige wijziging van de artiestenlijst weigert de scanner een verouderde versie te overschrijven. Bewaar zo nodig je invoer apart en herlaad de editor.

**Sync artist** en **Scan all artists** slaan Manual en Codex · weekly over. Bij een artiest met uitsluitend zulke bronnen is de syncknop uitgeschakeld. Een scan verwijdert bestaande gigs niet als een bron tijdelijk leeg is of een fout geeft.

## Bronnen en herkenning

| Modus | Werking |
| --- | --- |
| Auto | Leest HTML en kan bij een lege, scriptgestuurde pagina een browser proberen. |
| HTML | Leest alleen de ontvangen HTML. Handig om de parser te testen. |
| Browser | Opent de pagina met Chromium en leest de gerenderde HTML. |
| Manual | Plak shows handmatig, bijvoorbeeld `16 Jan 2027 \| Paradiso \| Amsterdam \| NL`. Voeg ze toe aan het concept en sla op. |
| Codex · weekly | Alleen voor ondersteunde links van Resident Advisor en Bandsintown. De aparte cloudtaak controleert de opgeslagen URL’s. |

Een optionele CSS-selector zoals `#content .agenda` beperkt het zoekgebied. De geselecteerde HTML moet nog steeds een herkenbare structuur bevatten. Een selector die de gestructureerde gegevens buiten het zoekgebied plaatst kan juist minder resultaten geven.

- **Eigen sites, boekingskantoren en Songkick** worden onder meer gelezen via JSON-LD, ingebedde paginadata en ondersteunde tourblokken. Een nieuwe site met vrije tekst kan een eigen parser nodig hebben.
- **Partyflock** gebruikt op artiestenpagina’s HTML-microdata. Bij [Ring Noord](https://partyflock.nl/artist/194115:ring-noord) volstaat Auto zonder selector. De scanner verwijdert UTM-parameters voor het ophalen en leest datum, locatie, stad, land en evenementlink. De lokale datum blijft behouden bij een optreden rond middernacht. Bij een line-up die over alle dagen verdeeld is, moet de beheerder de speeldag controleren.
- **Linktree en Link.me** kunnen tourlinks opleveren. Voeg de relevante eindpagina zelf als bron toe. De scanner volgt geen onbeperkte keten van links.
- **Instagram en X** hebben geen eigen scanner.

## Publiceren en beoordelen

Alle scanroutes gebruiken `server/publish.mjs`. De scanner vergelijkt de resultaten met bekende gigs, eerdere keuzes en andere resultaten uit dezelfde scan.

- Duidelijke nieuwe gigs verschijnen direct op het dashboard.
- Vergelijkbare zaalnamen voor dezelfde artiest, datum en stad kunnen samen één gig vormen. Zo kunnen “The Salt Shed” en “Shed, The Salt Shed (Indoors)” samenvallen.
- Verschillende locaties op dezelfde dag, een ontbrekend land, een twijfelachtige artiestenmatch of een onduidelijke festivaldag kunnen tot een voorstel leiden.
- Ongeldige of verstreken datums, ongeldige links en eerder genegeerde vermeldingen worden overgeslagen.

**Accept** zet een voorstel in het concept. Met **Edit** kun je eerst gegevens corrigeren. **Ignore** onthoudt de afwijzing nadat je **Save & publish** hebt gebruikt. De identiteit bestaat uit artiest, datum, stad en locatie. Een andere bron met dezelfde identiteit kan daarom ook worden overgeslagen. Er is geen herstelknop voor opgeslagen afwijzingen.

Het dashboard toont aankomende gigs op datum in de tijdzone Europe/Amsterdam. Je kunt filteren op artiest, land, stad en maand. Alleen de landfilter staat in de deelbare URL, bijvoorbeeld `/#NL` of `/#BE`. Reset wist de filters en de landcode.

## Lokaal ontwikkelen

Gebruik Node.js 24, Yarn en voor Browser-modus een lokale Chrome-installatie of de Chromium-versie van Playwright. Voer de opdrachten uit in de projectmap.

```sh
yarn install --frozen-lockfile
yarn dev
```

Open de URL uit de Vite-uitvoer en voeg voor het beheer `/admin` toe. Vite biedt lokaal ook de previewfunctie aan. De geplande Netlify-taken starten niet met Vite.

**Let op:** de lokale app gebruikt de Firebase-configuratie uit `config.json`. Met de huidige configuratie schrijven Save & publish en beide syncacties ook vanaf localhost naar productie. Gebruik de tests hieronder voor geïsoleerde controles. Voor een afzonderlijke testomgeving moet je ook de projectverwijzing in `netlify/functions/preview.mjs`, de Firestore-regels en de deploydoelen aanpassen.

### Testen en bouwen

```sh
node --test *.test.mjs scripts/*.test.mjs server/*.test.mjs
yarn build
```

De tests gebruiken onder andere fictieve agenda’s en opslag in het geheugen. De build genereert de Firestore-regels, controleert TypeScript en schrijft de leesbare frontend naar `dist/`. Voor deze build is `ADMIN_EMAIL` vereist. De build publiceert geen regels of website.

Eén bron uitlezen zonder Firestore te wijzigen kan ook rechtstreeks vanuit Node. Dit voorbeeld doet een externe HTTP-aanvraag en gebruikt alleen HTML.

```sh
node --input-type=module <<'JS'
import { previewSource } from "./netlify/functions/preview.mjs";
const result = await previewSource({
  url: "https://partyflock.nl/artist/194115:ring-noord",
  mode: "html",
});
console.table(result.gigs);
JS
```

## Configuratie en toegang

| Instelling | Waar | Doel |
| --- | --- | --- |
| ADMIN_EMAIL | Lokale .env en Netlify-buildomgeving | Vult het geverifieerde beheerdersadres in de regeltemplate in. |
| TRACKER_WORKER | Netlify Functions | Base64-gecodeerde JSON met het beperkte Firebase-workeraccount en het interne aanroepgeheim. |
| CODEX_POLICY | Netlify Functions | Base64-gecodeerde JSON met hashes van toegangscodes en de vervaltijd van de testcode. |
| .env.worker | Alleen lokaal indien nodig | Workeraccount voor lokale onderhoudsscripts. |
| .env.e2 | Alleen lokaal indien nodig | Toegangscodes voor de weektaak en tijdelijke test. |

Base64 is geen versleuteling. Houd deze waarden buiten Git, browsercode, logs en screenshots. Gebruik geen VITE_-prefix voor geheimen. De publieke Firebase-clientconfiguratie geeft op zichzelf geen beheerrechten.

1. Activeer bij een eigen Firebase-project e-mail/wachtwoord en Firestore. Verifieer het beheerdersadres en configureer de toegestane domeinen.
2. Controleer de worker-UID in `firestore.rules`. De worker heeft beperkte toegang en mag beoordelingskeuzes alleen lezen.
3. Zet lokaal `ADMIN_EMAIL=beheerder@example.org` in `.env` met je echte beheerdersadres. `prepare-rules.mjs` maakt `.env.firestore.rules`. Bewerk de template, niet het gegenereerde bestand.
4. Controleer het doelproject in `package.json` voordat je `yarn deploy:rules` gebruikt. Deze opdracht wijzigt de actieve Firestore-regels. Een gewone frontenddeploy doet dat niet.

### Firestore-documenten

De app bewaart de inhoud per document als JSON in het veld `json`.

| Pad | Inhoud |
| --- | --- |
| public/dashboard | Publiek leesbare artiestennamen en gigs |
| private/artists | Artiesten, bronnen, bronstatus en gigs |
| private/codex | Openstaande voorstellen en wekelijkse verslagen |
| private/codexDecisions | Opgeslagen keuzes per gig |
| private/daily | Dagelijkse scanverslagen |

De publieke en private versies worden bij publicatie samen bijgewerkt in een transactie. De opslag is bedoeld voor een kleine lijst. Controleer bij groei de documentgrootte en de duur van de scans.

## Automatisering

**Dagelijks om 06.00 uur in Amsterdam.** Netlify roept `daily.mjs` om 04.00 en 05.00 UTC aan. De lokale tijdcontrole kiest de juiste uitvoering voor zomer- en wintertijd. De beveiligde achtergrondfunctie haalt de artiesten op, controleert de bronnen en verwerkt de resultaten. Een opgeslagen dagverslag voorkomt een tweede gewone uitvoering op dezelfde dag.

**Wekelijks op zondag.** De aparte Codex-cloudtaak is gepland om 10.00 uur Amsterdamse tijd. De weekcode werkt op zondag van 09.00 tot 12.00 uur. De taak haalt via `GET /api/codex/artists` de geselecteerde bronnen op en levert via `POST /api/codex/results` één resultaat per week aan. De server valideert het resultaat vóór publicatie. Een Netlify-deploy maakt deze externe planning niet aan.

Bij rotatie van de weekcode moeten de Netlify-configuratie en de privé-instructies van de cloudtaak bij elkaar blijven passen. Controleer eerst het vaste site-ID in `scripts/setup-cloud.mjs`. Het script wijzigt de productieconfiguratie en genereert ook een tijdelijke testcode. Gebruik het niet als onderdeel van een normale build.

## Publiceren op Netlify

Controleer eerst de tests, de build en het doelproject. Gebruik de bestaande Netlify-site met de juiste productievariabelen. De handmatige route voor een al gebouwde versie is:

```sh
netlify status
netlify deploy --prod --no-build --dir=dist --functions=netlify/functions --site artist-gig-tracker
```

Controleer daarna de homepage, `/#NL`, `/admin` en `/favicon.svg`. Kijk na de volgende geplande uitvoering in het scanoverzicht. Een Git-push start alleen een deploy als de site daarvoor is gekoppeld.

## Problemen onderzoeken

| Symptoom | Controle |
| --- | --- |
| HTTP 429 | De bron begrenst verzoeken. Wacht voordat je opnieuw probeert. Gebruik een directe artiestenlink zonder trackingparameters. |
| Geen gigs, geen fout | Controleer de pagina via ↗, probeer Preview zonder selector en vergelijk HTML met Browser. Controleer ook of de optredens nog moeten plaatsvinden. |
| Sync artist is grijs | Controleer of er minstens één bron in Auto, HTML of Browser staat. |
| Gig ontbreekt op het dashboard | Wis de filters, herlaad het dashboard en controleer de datum, voorstellen, eerder genegeerde vermeldingen en dubbele locaties. |
| Scan geeft een conflict | De gegevens zijn elders gewijzigd. Herlaad de editor voordat je opnieuw scant. |
| Weekrapport ontbreekt | Controleer de externe planning, het Amsterdamse tijdvenster, de weekcode en de Netlify-functielogs. |
| Geen toegang tot beheer | Controleer het geverifieerde e-mailadres en de gepubliceerde Firestore-regels. |

## Wegwijs in de code

- `main.tsx` bevat het dashboard, de editor, de bronvoorvertoning en de Firestore-transacties.
- `modes.mjs`, `extract.mjs`, `partyflock.mjs` en `browser.mjs` bepalen hoe bronnen worden gelezen.
- `scan.ts` vergelijkt vermeldingen en rapporteert voortgang. `manual.ts` verwerkt geplakte tekst.
- `server/manual.mjs`, `server/daily.mjs` en `server/cloud.mjs` verzorgen de drie scanroutes.
- `server/publish.mjs` bepaalt wat gepubliceerd wordt. `review.ts` definieert identiteiten en voorstellen.
- `netlify/functions/` bevat de HTTP-ingangen en de planner. `server/store.mjs` verzorgt opslag namens de worker.

Voeg bij een nieuwe bron een kleine HTML-test toe met een toekomstige gig, een oude datum en waar mogelijk een geannuleerd evenement. Controleer eerst de parser zonder netwerk, daarna de echte bron met Preview en pas daarna de publicatiestap.
