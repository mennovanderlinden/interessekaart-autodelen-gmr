# Interessekaart autodelen GMR

Interactieve kaart bij de interessescan autodelen van de Groene Metropoolregio Arnhem-Nijmegen (programma Slim & Schoon Onderweg).

De kaart toont per postcode 4 of 6 hoeveel huishoudens belangstelling hebben voor een deelauto, en groepeert die in clusters op loopafstand: 15 of meer belangstellende huishoudens binnen 800 meter lopen van één standplaats is kansrijk, 5 tot 15 warm houden. Klik op een cluster om de huishoudens te zien die erbij horen.

**Let op: voorbeelddata.** De reacties in `data/antwoorden_interessescan.js` zijn fictief, gegenereerd in de vorm van de vragenlijst van 2 november 2026. Echte reacties bevatten postcode 6 per huishouden en horen niet in een openbare repository.

## Bestanden

- `index.html`, `js/kaart.js`, `js/runtime.js`: de pagina
- `data/pc4_vlakken.js`, `data/pc6_vlakken.js`, `data/gemeenten.js`: grenzen (CBS 2024, via PDOK), vereenvoudigd en omgerekend naar meters
- `data/adressen_pc6.js`: aantal adressen per postcode 6 (BAG)
- `data/antwoorden_interessescan.js`: voorbeeldreacties

Werkt ook lokaal: pak de zip uit en open `index.html`. Een link met een keuze erin werkt ook, bijvoorbeeld `#gebied=Wijchen` of `#cluster=C1`.
