// The story as a list of goals. progress() returns [done, needed]; the goal is finished when done >= needed.
import { SPOTS } from './world.js';
import { CELLS_NEEDED } from './data.js';
const at = (x, y, z) => ({ x, y, z });
const count = (g, id) => g.factory.delivered[id] || 0;
const tech = (id, name, text) => ({ title: `Erforsche: ${name}`, text, target: SPOTS.lab, progress: g => [g.factory.tech.has(id) ? 1 : 0, 1] });

export const GOALS = [
  { title: 'Finde die Hauptsicherung', text: 'Dein Akku ist fast leer, und in der Halle ist es stockdunkel. Im Regal an der Westwand liegt noch etwas.', target: SPOTS.fuse, progress: g => [g.flags.fuse || g.flags.fuseIn ? 1 : 0, 1], say: 'Akku schwach. Netz tot. Aber die Sicherung … ich weiß noch, wo Ilse sie immer hingelegt hat.' },
  { title: 'Setz die Sicherung am Trafo ein', text: 'Der Trafo steht draußen, östlich der Halle. Die kleine Tür in der Ostwand steht offen.', target: SPOTS.trafo, progress: g => [g.flags.fuseIn ? 1 : 0, 1], say: 'Gefunden. Jetzt hinaus in den Regen.' },
  { title: 'Leg den Hauptschalter um', text: 'Er hängt drinnen an der Ostwand, gleich neben der kleinen Tür.', target: SPOTS.lever, progress: g => [g.factory.gridOn ? 1 : 0, 1], say: 'Die Leitung summt. Oben in den Bergen dreht sich das Wasserkraftwerk immer noch.' },
  { title: 'Lade dich voll auf', text: 'Deine Ladestation in der Nordwestecke hat wieder Strom.', target: SPOTS.dock, progress: g => [g.flags.charged ? 1 : 0, 1], say: 'Licht. Nach 41 Jahren. Und jetzt: laden.' },
  { title: 'Weck den Kern', text: 'Der große Zylinder in der Mitte ist das Herz des Werks. Alles, was du ihm lieferst, landet in deinem Lager.', target: SPOTS.core, progress: g => [g.factory.coreOn ? 1 : 0, 1], say: 'Hundert Prozent. Alle Gelenke frei. Guten Morgen, Kernwerk 9.' },
  { title: 'Bau einen Bohrer', text: 'Der Hallenboden ist über einer Eisenader aufgebrochen. Wähl unten den Bohrer und stell ihn auf die rostroten Brocken.', target: at(15, 1, 7), progress: g => [g.factory.list.some(e => e.type === 'drill') ? 1 : 0, 1], say: 'Der Kern hat noch 60 Eisenbarren im Speicher. Genug für einen Anfang.' },
  { title: 'Deine erste Produktionslinie', text: 'Bohrer, dann Schmelzofen, dann Kern: Verbinde sie mit Förderbändern. Der gelbe Auslass zeigt, wo etwas herauskommt.', target: SPOTS.core, progress: g => [count(g, 'iron_ingot'), 10], say: 'Erz allein nützt nichts. Es muss durch den Ofen, dann in den Kern.' },
  { ...tech('press', 'Metallpresse', 'Geh zum Forschungspult an der Nordwand (oder drück T). Forschung kostet Material aus dem Kern.'), say: 'Es läuft! Das alte Forschungspult hat auch wieder Strom.' },
  { title: 'Liefere Eisenplatten', text: 'Stell eine Presse zwischen Schmelzofen und Kern. Mehr Bohrer und Öfen machen alles schneller.', target: SPOTS.core, progress: g => [count(g, 'plate'), 20], say: 'Platten. Daraus wird fast alles gebaut.' },
  { ...tech('outdoor', 'Außenbetrieb', 'Mit Strommasten kannst du auch draußen bauen, und der neue Bohrkopf schafft Kupfer.'), say: 'In der Halle gibt es nur Eisen. Der Rest liegt draußen.' },
  { title: 'Kupferdraht aus dem Westen', text: 'Die Kupferader liegt westlich der Halle. Stell einen Strommast auf, bohr nach Kupfer und führ es durch die eingestürzte Wand: Schmelzofen, Presse, Kern.', target: at(-39, 1, 5), progress: g => [count(g, 'wire'), 20], say: 'Durch das Loch in der Westwand passt ein Förderband. Wie praktisch, so ein Einsturz.' },
  { ...tech('assembler', 'Montagetechnik', 'Montageroboter bauen Teile aus mehreren Zutaten.'), say: 'Verwandte von mir. Reden aber nicht viel.' },
  { title: 'Zahnräder und Schaltkreise', text: 'Stell mit E das Rezept ein. Tipp: Eine Kernausgabe direkt am Kern gibt dir Platten oder Draht aus dem Lager wieder aufs Band.', target: SPOTS.core, progress: g => [Math.min(10, count(g, 'gear')) + Math.min(10, count(g, 'circuit')), 20], say: 'Zwei Zutaten, eine Maschine. Von hinten und von den Seiten kann sie beliefert werden.' },
  { ...tech('coal', 'Kohleförderung', 'Das alte Netz schafft nur 60 kW. Mit Kohle machst du deinen eigenen Strom.'), say: 'Die Lampen flackern schon. Wir brauchen mehr Strom.' },
  { title: 'Nimm ein Kohlekraftwerk in Betrieb', text: 'Das Kohleflöz liegt im Südwesten. Das Kraftwerk braucht Kohle per Band und einen Platz im Stromnetz.', target: at(-23, 1, 41), progress: g => [g.factory.list.some(e => e.type === 'generator' && e.active) ? 1 : 0, 1], say: 'Es riecht wieder nach Kernwerk 9. Glaube ich. Ich habe keine Nase.' },
  { ...tech('steel', 'Stahlkocherei', 'Dafür braucht der Kern auch Kohle im Lager: Führ ein Kohleband zum Kern.'), say: 'Jetzt wird es heiß.' },
  { title: 'Koche Stahl', text: 'Der Hochofen braucht Eisenbarren und Kohle.', target: SPOTS.core, progress: g => [count(g, 'steel'), 20], say: 'Stahl hält länger als Menschen. Aber nicht so lange wie ein Versprechen.' },
  { ...tech('crystal', 'Kristallbohrung', 'Im Nordosten leuchtet es jede Nacht. Dafür brauchst du einen Bohrkopf aus Stahl.'), say: 'Das Leuchten im Nordosten. Ilse hatte recht.' },
  { title: 'Liefere Lumenkristalle', text: 'Das Kristallfeld liegt weit im Nordosten. Bau eine Mastenkette und ein langes Band durch die kleine Osttür.', target: at(51, 1, -33), progress: g => [count(g, 'crystal'), 20], say: 'Sie sind warm. Sie waren die ganze Zeit da.' },
  { ...tech('core_cell', 'Kernzelle', 'Zuerst brauchst du Antriebe (Motoren), dann die Kernzelle selbst.'), say: 'Der Bauplan ist noch da. Mit Ilses Handschrift am Rand.' },
  { title: 'Fülle den Kern', text: 'Bau Kernzellen aus Motor, Schaltkreisen und Kristallen und liefere sie an den Kern.', target: SPOTS.core, progress: g => [count(g, 'core_cell'), CELLS_NEEDED], say: 'Zehn Zellen. So viele hat Talstadt früher gebraucht.' },
  { title: 'Zünde den Kern', text: 'Alles ist bereit. Geh zum Kern.', target: SPOTS.core, progress: g => [g.flags.done ? 1 : 0, 1], say: 'Gleich, Ilse.' },
  { title: 'Das Werk gehört dir', text: 'Bau weiter, so viel du magst. Der Kern liefert jetzt 300 kW, und unten im Tal brennt Licht.', progress: () => [0, 1] },
];
