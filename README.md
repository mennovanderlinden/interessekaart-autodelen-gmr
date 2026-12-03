# Interesse in autodelen en deelauto's GMR

Kaart bij de interessescan autodelen van de Groene Metropoolregio Arnhem-Nijmegen (programma Slim & Schoon Onderweg).
Live op https://mennovanderlinden.github.io/interessekaart-autodelen-gmr/

- Belangstelling per postcode 4 of 6, en clusters op loopafstand: 15 of meer belangstellende huishoudens binnen 800 meter lopen van één standplaats is kansrijk, 5 tot 15 warm houden. Klik op een cluster om de huishoudens te zien.
- Bestaande deelauto's (Greenwheels, MyWheels, SnappCar en bewonersinitiatieven), live uit de repository `Deelautogmr`, dezelfde bron als de mobiliteitskaart.
- Adreszoeker: straat met huisnummer en plaats, via de PDOK Locatieserver. Toont de deelauto's in de buurt en het cluster waar het adres in ligt.
- Achtergrondkaart: PDOK grijs, net als de mobiliteitskaart GMR (Leaflet).

**Let op: voorbeelddata.** De reacties in `data/antwoorden_interessescan.js` zijn fictief, gemaakt in de vorm van de vragenlijst van 2 november 2026. Echte reacties bevatten postcode 6 per huishouden en horen niet in een openbare repository.

## Bestanden

- `index.html`, `js/`: de pagina (`leaflet-kaart.js` kaart, `adres.js` adreszoeker, `kaart.js` cijfers en tabellen, `runtime.js` laden van de data)
- `data/pc4_vlakken.js`, `data/pc6_vlakken.js`: postcodegrenzen (CBS 2024, via PDOK), vereenvoudigd
- `data/gemeenten.js`: gemeentegrenzen (PDOK, zelfde als de mobiliteitskaart)
- `data/adressen_pc6.js`: aantal adressen per postcode 6 met middelpunt (BAG)
- `data/antwoorden_interessescan.js`: voorbeeldreacties

Een link met een keuze erin werkt ook, bijvoorbeeld `#gebied=Wijchen` of `#cluster=C1`.
