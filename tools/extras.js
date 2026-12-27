// Checks everything beyond the main story on a fresh, running factory: research, new machines, extensions, saving.
// Browser console, after the core is awake:  (await import('/tools/extras.js')).run()
import { TECHS, ITEMS, BUILDINGS, BUILD_ORDER, RECIPES, JOBS, EXTENSIONS } from '../src/data.js';

export function run(g = window.game) {
  const f = g.factory, out = {}, bad = [], ok = (name, good, info = '') => { out[name] = `${good ? 'ok' : 'FAIL'} ${info}`; if (!good) bad.push(name); };
  const rich = () => { for (const id in ITEMS) f.stock[id] = 5000; };
  const put = (type, i, j, dir, extra) => { const why = f.problem(type, i, j); if (why) throw new Error(`${type} ${i},${j}: ${why}`); return f.place(type, i, j, dir, extra); };
  const belts = (i, j, n, dir, di, dj) => { for (let k = 0; k < n; k++) put('belt', i + di * k, j + dj * k, dir); };
  const clear = () => { while (f.list.length) f.remove(f.list[0]); rich(); };
  const rate = (id, s = 60) => { const a = f.made[id] || 0; g.simulate(s); return ((f.made[id] || 0) - a) * 60 / s; };

  // every technology can be reached, and every id in the data exists
  rich(); let n = 0; for (let again = true; again;) { again = false; for (const id in TECHS) if (f.techState(id) === 'open') { if (!f.startResearch(id)) break; g.simulate(TECHS[id].time + 0.2); rich(); n++; again = true; } }
  ok('research', n === Object.keys(TECHS).length, `${n} of ${Object.keys(TECHS).length}`);
  const places = Object.values(TECHS).map(t => `${t.x},${t.y}`); ok('tree has no overlaps', new Set(places).size === places.length);
  const items = [...Object.values(TECHS), ...Object.values(BUILDINGS), ...Object.values(JOBS)].flatMap(t => Object.keys(t.cost)).concat(Object.values(RECIPES).flat().flatMap(r => [...Object.keys(r.in), ...Object.keys(r.out)]));
  ok('item ids', items.every(i => ITEMS[i])); ok('build order', BUILD_ORDER.length === Object.keys(BUILDINGS).length);
  const all = [...f.tech], only = (...ids) => { f.tech = new Set(ids); };

  // tunnel: iron passes below a crossing belt, nothing gets lost
  clear(); belts(-6, 3, 2, 1, 1, 0); const a = put('tunnel', -4, 3, 1), b = put('tunnel', 1, 3, 1); belts(2, 3, 2, 1, 1, 0); const x = put('exporter', 4, 3, 0); belts(-1, 5, 5, 2, 0, -1);
  for (let k = 0; k < 40; k++) { f.give(-6, 3, 3, 'gear', -12, 7); g.simulate(0.5); } g.simulate(15);
  ok('tunnel', a.role === 'in' && b.role === 'out' && x.sent === 40, `${a.role}/${b.role}, ${x.sent} of 40 arrived`);

  // sorter: the chosen item goes straight, the rest to both sides
  clear(); put('belt', -6, 3, 1); put('sorter', -5, 3, 1, { item: 'gear' }); const s1 = put('exporter', -4, 3, 0), s2 = put('exporter', -5, 4, 0), s3 = put('exporter', -5, 2, 0);
  for (let k = 0; k < 60; k++) { f.give(-6, 3, 3, k % 3 ? 'plate' : 'gear', -12, 7); g.simulate(0.5); } g.simulate(6);
  ok('sorter', s1.sent === 20 && s2.sent === 20 && s3.sent === 20 && s1.last === 'gear' && s2.last === 'plate', `${s1.sent}/${s2.sent}/${s3.sent}`);

  // buffer: fills up while the exit is closed, empties afterwards
  clear(); const st = put('store', -5, 3, 1); for (let k = 0; k < 250; k++) f.give(-5, 3, 3, 'plate', 0, 0); const full = st.out.plate; const e1 = put('exporter', -4, 3, 0); g.simulate(60); ok('store', full === 200 && e1.sent === 200, `${full} stored, ${e1.sent} released`);

  // smelting and drilling speed, with one furnace full of ore
  const smelt = (type, ...tech) => { clear(); only(...tech); const e = put(type, -5, 3, 1); put('exporter', -4, 3, 0); let t = 0; const from = f.made.iron_ingot || 0; while (t++ < 300) { f.give(-5, 3, 3, 'iron_ore', 0, 0); f.give(-5, 3, 3, 'iron_ore', 0, 0); g.simulate(0.2); } return (f.made.iron_ingot || 0) - from; };
  const plain = smelt('furnace'), pure = smelt('furnace', 'yield'), fast = smelt('furnace', 'overclock'), arc = smelt('arc'); ok('furnaces', plain >= 28 && pure >= plain * 1.2 && fast >= plain * 1.4 && arc >= plain * 3, `${plain} plain, ${pure} pure, ${fast} overclocked, ${arc} arc per minute`);
  const dig = (type, ...tech) => { clear(); only(...tech); put(type, 7, 3, 1); put('exporter', 8, 3, 0); g.simulate(3); return rate('iron_ore'); };
  const d1 = dig('drill'), d2 = dig('deepdrill'); ok('drills', Math.abs(d1 - 30) < 2 && Math.abs(d2 - 90) < 4, `${d1} and ${d2} per minute`);
  only(...all); clear(); for (const id of ['chip', 'frame', 'glass']) { const type = id === 'glass' ? 'furnace' : 'assembler', e = put(type, -5, 3, 1, { recipe: id }); put('exporter', -4, 3, 0); const r = RECIPES[type].find(q => q.id === id), was = f.made[id] || 0; for (let k = 0; k < 60; k++) { for (const i in r.in) for (let q = 0; q < r.in[i]; q++) f.give(-5, 3, 3, i, 0, 0); g.simulate(0.5); } ok(`recipe ${id}`, (f.made[id] || 0) > was, `${(f.made[id] || 0) - was} in 30 s`); clear(); }

  // power
  const supply = () => { g.simulate(0.5); return f.power.supply; }; only(); f.daylight = 1; const base = supply();
  put('mast', 10, 9, 0); put('wind', 11, 10, 0); const wind = supply() - base; ok('wind', wind > 15 && wind < 25, `${wind.toFixed(1)} kW`); ok('wind needs open sky', !!f.problem('wind', 0, 3));
  clear(); f.daylight = 1; put('solar', 3, 3, 0); const sun = supply() - base; only('solar2'); const sun2 = supply() - base; ok('solar', Math.abs(sun2 - sun * 2) < 0.5, `${sun.toFixed(1)} and ${sun2.toFixed(1)} kW`);
  clear(); only(); for (const i of [3, 4]) put('accu', i, 3, 0); g.simulate(60); const stored = f.charge; const mach = []; for (let k = 0; k < 6; k++) { const e = put('blast', -10 + k * 2, 3, 0); e.in = { iron_ingot: 900, coal: 900 }; mach.push(e); }
  g.simulate(3); const held = f.power.ratio, before = f.power.demand; ok('accu', stored > 2000 && held === 1 && f.charge < stored, `${Math.round(stored)} kWs stored, ${Math.round(before)} kW drawn at ratio ${held}`); only('lean'); g.simulate(0.5); ok('lean', Math.abs(f.power.demand - before * 0.8) < 1, `${Math.round(f.power.demand)} kW`);

  // extensions
  clear(); only(...all); g.flags.repair = {}; g.applyRepairs(); rich(); g.player.pos.set(0, 0, 5);
  ok('roofsolar waits for the roof', !g.startRepair('roofsolar')); put('belt', 8, -10, 0); ok('plot must be clear', !g.startRepair('labwing')); clear();
  for (const id in JOBS) { rich(); if (!g.startRepair(id)) { bad.push(id); out[id] = `FAIL ${g.jobProblem(id)}`; } g.simulate(JOBS[id].time + 0.5); }
  ok('extensions', f.ext.size === Object.keys(EXTENSIONS).length, `${f.ext.size}`); ok('south hall has power', f.covered(-17, 25) && !f.covered(-17, 40)); ok('plots are blocked', !!f.problem('belt', 8, -10));
  const ore = f.stock.quartz; g.simulate(50); ok('drones', f.stock.quartz - ore >= 9, `${f.stock.quartz - ore} quartz in 50 s`);

  // saving
  clear(); put('tunnel', -4, 3, 1); put('tunnel', 0, 3, 1); f.give(-4, 3, 3, 'gear', 0, 0); put('sorter', 5, -2, 1, { item: 'glass' }); put('store', 6, -2, 1); f.give(6, -2, 3, 'chip', 0, 0); put('accu', 3, 5, 0); f.charge = 500;
  g.save(); g.load(); const t = f.at(-4, 3); ok('save and load', t.role === 'in' && t.q.length === 1 && f.at(5, -2).item === 'glass' && f.at(6, -2).out.chip === 1 && Math.round(f.charge) === 500 && f.ext.size === 6 && f.tech.size === all.length);
  clear(); return { failed: bad, out };
}
