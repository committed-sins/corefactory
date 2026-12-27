// Game data: items, recipes, buildings, research, story texts.
// Everything the player reads is German; ids and comments are English.

export const CELL = 2; // metres per grid cell

export const ITEMS = {
  iron_ore: { name: 'Eisenerz' },
  copper_ore: { name: 'Kupfererz' },
  coal: { name: 'Kohle' },
  crystal: { name: 'Lumenkristall' },
  iron_ingot: { name: 'Eisenbarren' },
  copper_ingot: { name: 'Kupferbarren' },
  plate: { name: 'Eisenplatte' },
  wire: { name: 'Kupferdraht' },
  gear: { name: 'Zahnrad' },
  circuit: { name: 'Schaltkreis' },
  steel: { name: 'Stahl' },
  motor: { name: 'Motor' },
  core_cell: { name: 'Kernzelle' },
};

// Recipes: machine type -> list. `tech` hides a recipe until it is researched.
export const RECIPES = {
  furnace: [
    { id: 'iron_ingot', in: { iron_ore: 1 }, out: { iron_ingot: 1 }, time: 2 },
    { id: 'copper_ingot', in: { copper_ore: 1 }, out: { copper_ingot: 1 }, time: 2 },
  ],
  press: [
    { id: 'plate', in: { iron_ingot: 1 }, out: { plate: 1 }, time: 2 },
    { id: 'wire', in: { copper_ingot: 1 }, out: { wire: 2 }, time: 2 },
  ],
  blast: [{ id: 'steel', in: { iron_ingot: 1, coal: 1 }, out: { steel: 1 }, time: 3 }],
  assembler: [
    { id: 'gear', in: { plate: 2 }, out: { gear: 1 }, time: 2 },
    { id: 'circuit', in: { wire: 2, plate: 1 }, out: { circuit: 1 }, time: 3 },
    { id: 'motor', in: { gear: 2, wire: 2, steel: 1 }, out: { motor: 1 }, time: 4, tech: 'motor' },
    { id: 'core_cell', in: { motor: 1, circuit: 2, crystal: 2 }, out: { core_cell: 1 }, time: 6, tech: 'core_cell' },
  ],
};

// power: kW used (positive) or produced (negative). h: collider height.
export const BUILDINGS = {
  belt: { name: 'Förderband', cost: { iron_ingot: 1 }, h: 0.38, desc: 'Transportiert alles in Pfeilrichtung. Gedrückt halten und ziehen baut eine ganze Strecke.' },
  drill: { name: 'Bohrer', cost: { iron_ingot: 10 }, power: 5, h: 2.5, desc: 'Muss auf einer Erzader stehen. Fördert 30 Erz pro Minute.' },
  furnace: { name: 'Schmelzofen', cost: { iron_ingot: 10 }, power: 6, h: 2.1, desc: 'Schmilzt Erz zu Barren. Erz kommt durch eine der drei blauen Öffnungen hinein, Barren kommen am orangen Auslass heraus.' },
  exporter: { name: 'Exporter', cost: { iron_ingot: 10 }, power: 2, h: 2.9, desc: 'Schickt alles, was ankommt, per Rohrpost in dein Lager. Nimmt Bänder von allen vier Seiten an und braucht nur Strom.' },
  press: { name: 'Presse', cost: { iron_ingot: 15 }, power: 8, h: 2.4, tech: 'press', desc: 'Eisenbarren werden zu Platten, Kupferbarren zu Draht.' },
  splitter: { name: 'Verteiler', cost: { iron_ingot: 5 }, h: 0.6, desc: 'Teilt ein Band gleichmäßig auf bis zu drei Richtungen auf. Setz ihn einfach auf ein Band: blau geht es hinein, orange heraus.' },
  cross: { name: 'Kreuzung', cost: { plate: 4 }, h: 0.6, tech: 'splitter', desc: 'Zwei Bänder kreuzen sich, ohne dass sich etwas vermischt.' },
  mast: { name: 'Strommast', cost: { plate: 4 }, h: 5, tech: 'outdoor', desc: 'Bringt Strom nach draußen. Versorgt 12 m rundherum, höchstens 20 m bis zum nächsten Mast. Direkt daneben lädt sich dein Akku auf.' },
  assembler: { name: 'Montageroboter', cost: { iron_ingot: 10, plate: 15, wire: 10 }, power: 12, h: 2.2, tech: 'assembler', desc: 'Baut Teile aus mehreren Zutaten. Schau ihn an und öffne ihn, um das Rezept zu wählen.' },
  dispenser: { name: 'Kernausgabe', cost: { plate: 10, wire: 10 }, power: 2, h: 1.7, tech: 'assembler', desc: 'Direkt an den Kern stellen: gibt ein Material aus dem Lager wieder aufs Band. 40 Stück bleiben immer für dich zum Bauen übrig.' },
  generator: { name: 'Kohlekraftwerk', cost: { plate: 20, gear: 10 }, power: -50, h: 2.2, tech: 'coal', desc: 'Verbrennt Kohle und liefert 50 kW. Braucht ein Band mit Kohle.' },
  blast: { name: 'Hochofen', cost: { plate: 20, gear: 10, circuit: 5 }, power: 18, h: 4.2, tech: 'steel', desc: 'Macht aus Eisenbarren und Kohle Stahl.' },
  solar: { name: 'Solarfeld', cost: { steel: 4, circuit: 4 }, power: -12, h: 1.3, tech: 'solar', desc: 'Liefert tagsüber bis zu 12 kW, ganz ohne Brennstoff.' },
};
export const INTAKE = new Set(['furnace', 'press', 'assembler', 'blast']); // take items on every side except the output chute
export const SINK = new Set(['generator', 'exporter']); // take items on all four sides, no output
export const BUILD_ORDER = ['belt', 'drill', 'furnace', 'exporter', 'splitter', 'press', 'cross', 'mast', 'assembler', 'dispenser', 'generator', 'blast', 'solar'];

// x/y: position in the research tree (columns/rows).
export const TECHS = {
  press: { name: 'Metallpresse', x: 0, y: 1, time: 6, cost: { iron_ingot: 20 }, desc: 'Schaltet die Presse frei: Platten aus Eisen, Draht aus Kupfer.' },
  splitter: { name: 'Bandtechnik', x: 1, y: 0, time: 6, req: ['press'], cost: { plate: 15 }, desc: 'Kreuzungen führen zwei Bänder übereinander, ohne dass sich etwas vermischt.' },
  outdoor: { name: 'Außenbetrieb', x: 1, y: 1, time: 8, req: ['press'], cost: { iron_ingot: 20, plate: 20 }, desc: 'Strommasten und ein Bohrkopf für Kupfer. Die Ader liegt westlich der Halle.' },
  battery: { name: 'Großakku', x: 2, y: 2, time: 8, req: ['outdoor'], cost: { plate: 10, wire: 20 }, desc: 'Dein Akku hält doppelt so lange.' },
  assembler: { name: 'Montagetechnik', x: 2, y: 1, time: 10, req: ['outdoor'], cost: { plate: 30, wire: 40 }, desc: 'Montageroboter für Zahnräder und Schaltkreise, dazu die Kernausgabe.' },
  fastbelt: { name: 'Schnelle Bänder', x: 3, y: 0, time: 10, req: ['assembler'], cost: { gear: 25 }, desc: 'Alle Förderbänder laufen fast doppelt so schnell.' },
  coal: { name: 'Kohleförderung', x: 3, y: 1, time: 10, req: ['assembler'], cost: { gear: 20, circuit: 10 }, desc: 'Bohrkopf für Kohle und das Kohlekraftwerk. Die Ader liegt im Südwesten.' },
  jets: { name: 'Sprungdüsen', x: 3, y: 2, time: 10, req: ['battery', 'assembler'], cost: { gear: 15, circuit: 15 }, desc: 'Leertaste in der Luft halten: Du schwebst nach oben. Kostet Akku.' },
  steel: { name: 'Stahlkocherei', x: 4, y: 1, time: 12, req: ['coal'], cost: { coal: 20, gear: 20, circuit: 20 }, desc: 'Der Hochofen macht aus Eisen und Kohle Stahl.' },
  solar: { name: 'Sonnenstrom', x: 5, y: 0, time: 12, req: ['steel'], cost: { steel: 10, circuit: 20 }, desc: 'Solarfelder für sauberen Strom.' },
  drill2: { name: 'Stahlbohrköpfe', x: 5, y: 2, time: 12, req: ['steel'], cost: { steel: 20, gear: 20 }, desc: 'Alle Bohrer arbeiten 60 % schneller.' },
  crystal: { name: 'Kristallbohrung', x: 5, y: 1, time: 14, req: ['steel'], cost: { steel: 30, circuit: 20 }, desc: 'Bohrkopf für Lumenkristalle. Sie leuchten nachts im Nordosten.' },
  motor: { name: 'Antriebe', x: 6, y: 0, time: 14, req: ['steel'], cost: { steel: 20, gear: 30, wire: 30 }, desc: 'Rezept für Motoren im Montageroboter.' },
  core_cell: { name: 'Kernzelle', x: 7, y: 1, time: 18, req: ['crystal', 'motor'], cost: { crystal: 20, motor: 10, circuit: 30 }, desc: 'Das alte Geheimnis des Werks: Zellen, die eine ganze Stadt erhellen.' },
};

export const ORE_TECH = { iron_ore: null, copper_ore: 'outdoor', coal: 'coal', crystal: 'crystal' };

// Ore veins as circles in cell coordinates.
export const DEPOSITS = [
  { ore: 'iron_ore', i: 7, j: 3, r: 2.6, name: 'Eisenader in der Halle' },
  { ore: 'iron_ore', i: 13, j: 16, r: 3.2, name: 'Eisenader im Hof' },
  { ore: 'copper_ore', i: -20, j: 2, r: 3.4, name: 'Kupferader' },
  { ore: 'coal', i: -12, j: 20, r: 3.4, name: 'Kohleflöz' },
  { ore: 'crystal', i: 25, j: -17, r: 3.2, name: 'Kristallfeld' },
];

export const START_STOCK = { iron_ingot: 60 };
// Restoring the hall: paid from the stock, then the work runs by itself for `time` seconds.
export const REPAIRS = {
  roof: { name: 'Dach abdichten', time: 24, cost: { plate: 40 }, desc: 'Neue Bleche und Oberlichter. In der Halle regnet es nicht mehr, und die Pfützen trocknen.', say: 'Es tropft nicht mehr. Ich habe das Geräusch 41 Jahre lang gezählt.' },
  windows: { name: 'Fenster verglasen', time: 20, cost: { plate: 20, wire: 40 }, desc: 'Jede fehlende Scheibe wird ersetzt, die alten werden geputzt.', say: 'Man kann wieder hinaussehen. Und hinein.' },
  floor: { name: 'Boden erneuern', time: 20, cost: { iron_ingot: 80, plate: 20 }, desc: 'Risse und Flecken verschwinden unter einem glatten Industrieboden.', say: 'Glatt. Keine Risse, über die man stolpert.' },
  walls: { name: 'Wände und Stahlbau', time: 28, cost: { plate: 60, gear: 20 }, desc: 'Rost runter, Farbe drauf: Mauern, Blechwände, Träger und Säulen, innen und außen.', say: 'So sah das Werk an meinem ersten Tag aus.' },
  light: { name: 'Licht und Leitungen', time: 16, cost: { wire: 60, circuit: 20 }, desc: 'Hellere Lampen und neue Kabel. Das alte Netz liefert dadurch 20 kW mehr.', say: 'Hell. Fast wie zur Frühschicht.' },
  crane: { name: 'Hallenkran', time: 18, cost: { steel: 30, motor: 4 }, desc: 'Der Kran unter dem Dach fährt wieder und dreht seine Runden.', say: 'Der alte Kran. Er quietscht noch genauso.' },
};
export const WIRING_POWER = 20;

export const GRID_POWER = 60;
export const CORE_POWER = 300;
// Dispensers never touch the last RESERVE pieces of these, so the player can always build and research.
export const RESERVE = { iron_ingot: 40, plate: 40, wire: 40, gear: 40, circuit: 40, steel: 40 };
export const CELLS_NEEDED = 10;

export const LOGS = [
  { id: 'l1', x: -15.2, y: 0.95, z: -14.6, title: 'Tonband 1: Letzter Tag', text: 'Hier spricht Ilse Brandner, Werksmechanikerin, Kernwerk 9. Heute wird abgeschaltet. Sechshundert Leute sind mit den Bussen ins Tal gefahren. Ich bin noch da. Jemand muss ja das Licht ausmachen.' },
  { id: 'l2', x: 19.2, y: 1.12, z: -14.7, title: 'Tonband 2: Warum es still wurde', text: 'Die Konzernleitung sagt, der Kern sei unrentabel. Unrentabel! Unsere Kernzellen haben ganz Talstadt beleuchtet. Aber die Kristalle wurden knapp, und suchen wollte keiner mehr. Dabei leuchtet es im Nordosten jede Nacht.' },
  { id: 'l3', x: 33.2, y: 0.95, z: -9.6, title: 'Tonband 3: Das Wasserkraftwerk', text: 'Oben in den Bergen dreht sich das alte Wasserkraftwerk einfach weiter. Es braucht niemanden. Ich habe hier nur die Hauptsicherung gezogen und ins Regal gelegt. Wer sie findet, hat wieder Strom.' },
  { id: 'l4', x: -35.4, y: 0.95, z: 12.6, title: 'Tonband 4: Der Verschrottungsbefehl', text: 'Auf der Liste steht auch K-17. Mein K-17! Zwölf Jahre hat er mir das Werkzeug gereicht. Er hat mir einmal eine Blume gebracht, weil er dachte, sie sei ein Ersatzteil. Ich habe auf der Liste „erledigt“ angekreuzt. Gelogen.' },
  { id: 'l5', x: -13.4, y: 0.95, z: 32.4, title: 'Tonband 5: Funke', text: 'K-17 ist kein Name. Ich nenne ihn Funke. Er hat darauf gehört, vom ersten Tag an. In den Unterlagen steht, Einheiten dieser Baureihe könnten nichts mögen. Die Unterlagen hat keiner geschrieben, der Funke kennt.' },
  { id: 'l6', x: 41.4, y: 0.95, z: -25.6, title: 'Tonband 6: Der Blitzableiter', text: 'Ich habe die letzte Nacht am Dach gearbeitet. Der Blitzableiter geht jetzt nicht mehr in die Erde. Er geht in Funkes Ladestation. Das Netz kann man abschalten, ein Gewitter nicht. Irgendwann schlägt es ein. Und dann, Funke, wachst du auf.' },
  { id: 'l7', x: -58, y: 0, z: -84, onGround: true, title: 'Tonband 7: Für dich, Funke', text: 'Wenn du das hörst, bist du den ganzen Weg hier heraufgegangen. Von hier siehst du Talstadt. Wenn es dort dunkel ist, dann weißt du, was zu tun ist. Du musst es nicht. Aber ich glaube, du willst. Pass auf dich auf, mein Kleiner. Ende der Aufzeichnung.' },
];

export const INTRO = [
  [0.6, 'Kernwerk 9. Seit 41 Jahren verlassen.'],
  [4.4, 'Kein Strom. Keine Menschen. Nur Regen auf dem Dach.'],
  [8.4, 'Und tief in der Halle eine Maschine, die jemand nicht vergessen wollte.'],
];
export const BOOT = [
  'ÜBERSPANNUNG AN LADESTATION 1',
  'NOTSTART EINHEIT K-17',
  'GELENKE ........ EINGEROSTET',
  'KAMERA ......... ZERKRATZT, OK',
  'NETZSPANNUNG ... KEINE',
  'AKKU ........... 14 %',
  'LETZTER AUFTRAG  „WARTE HIER, FUNKE.“',
  'WARTEZEIT ...... 41 JAHRE, 2 MONATE',
];
export const OUTRO = [
  [1.0, 'Der Kern brennt wieder.'],
  [5.0, 'Zuerst ist es nur ein Fenster, unten im Tal.'],
  [9.5, 'Dann eine Straße. Dann die ganze Stadt.'],
  [15.0, 'Funkspruch: „Kernwerk 9, hier Talstadt. Wir sehen euer Licht! Wer ist da oben?“'],
  [21.0, '„Meine Großmutter hat immer gesagt, dass es eines Tages wieder angeht. Sie hieß Ilse Brandner.“'],
  [27.5, 'K-17 sucht lange nach dem richtigen Wort. Dann funkt er zurück:'],
  [32.0, '„Hier ist Funke.“'],
];
