// Plays the whole progression without rendering and reports game time per goal.
// Browser console, after the core is awake:  (await import('/tools/playtest.js')).run()
import { BUILDINGS, TECHS } from '../src/data.js';
import { DX, DZ } from '../src/factory.js';

export function run(g = window.game) {
  const f = g.factory, log = [], start = g.played; let feeders = [];
  const tick = s => { g.simulate(s); for (const q of feeders) q(); };
  const wait = (ok, what, max = 1500) => { const t = g.played; while (!ok()) { tick(1); if (g.played - t > max) throw new Error(`stuck: ${what}; goal "${g.goal.title}"; stock ${JSON.stringify(f.stock)}; ${log.join(' | ')}`); } };
  const put = (type, i, j, dir, extra) => {
    if (!f.unlocked(type)) throw new Error(`${type} is locked`);
    const why = f.problem(type, i, j); if (why) throw new Error(`${type} ${i},${j}: ${why}`);
    wait(() => f.canPay(BUILDINGS[type].cost), `pay ${type}`); if (!f.at(i, j)) f.pay(BUILDINGS[type].cost);
    return f.place(type, i, j, dir, extra);
  };
  const path = (pts, last) => { // corner points, inclusive
    let [i, j] = pts[0], dir = 0;
    for (const [a, b] of pts.slice(1)) while (i !== a || j !== b) { dir = i < a ? 1 : i > a ? 3 : j < b ? 0 : 2; put('belt', i, j, dir); i += DX[dir]; j += DZ[dir]; }
    put('belt', i, j, last ?? dir);
  };
  const tech = id => { wait(() => f.canPay(TECHS[id].cost) && !f.research, `cost of ${id}`); if (!f.startResearch(id)) throw new Error(`cannot research ${id}`); wait(() => f.tech.has(id), id); log.push(`${id} ${Math.round((g.played - start) / 60 * 10) / 10}min`); };
  const got = (id, n) => wait(() => (f.delivered[id] || 0) >= n, `${n} ${id}`);

  put('drill', 7, 3, 2); path([[7, 2], [7, -1]]); put('furnace', 7, -2, 2); path([[7, -3], [7, -5], [2, -5]]);
  tech('press');
  put('drill', 5, 3, 2); path([[5, 2], [5, -1]]); put('furnace', 5, -2, 2); put('press', 5, -3, 2); path([[5, -4], [2, -4]]);
  got('plate', 20); tech('outdoor'); tech('splitter');
  put('mast', -16, 4, 0); put('drill', -18, 2, 1); path([[-17, 2], [-9, 2]]); put('furnace', -8, 2, 1); put('press', -7, 2, 1); path([[-6, 2], [0, 2], [0, -3]]);
  got('wire', 20); tech('assembler');
  const need = { plate: 1, wire: 1 };
  put('dispenser', -2, -6, 3, { item: 'plate' }); put('assembler', -3, -6, 2, { recipe: 'gear' }); path([[-3, -7], [-1, -7]], 0);
  put('dispenser', -2, -5, 3, { item: 'plate' }); put('dispenser', -2, -4, 3, { item: 'wire' }); put('belt', -3, -4, 2); put('assembler', -3, -5, 3, { recipe: 'circuit' }); path([[-4, -5], [-4, -1], [-1, -1]]);
  got('gear', 10); got('circuit', 10); tech('coal');
  put('mast', -9, 16, 0); put('drill', -12, 17, 2); put('generator', -12, 16, 0); put('drill', -10, 18, 1); path([[-9, 18], [1, 18], [1, -1]], 3);
  tech('steel');
  put('dispenser', 1, -7, 1, { item: 'iron_ingot' }); put('dispenser', 2, -6, 2, { item: 'coal' }); put('blast', 2, -7, 2); path([[2, -8], [0, -8], [0, -7]]);
  got('steel', 20); tech('crystal');
  put('mast', 15, -10, 0); put('mast', 22, -14, 0); put('drill', 23, -16, 3); path([[22, -16], [13, -16], [13, -1], [9, -1], [9, -5], [8, -5]]);
  got('crystal', 20); tech('motor');
  const d = put('dispenser', -1, -3, 0, { item: 'gear' }), a = put('assembler', -1, -2, 0, { recipe: 'motor' });
  feeders.push(() => { const r = f.recipes('assembler').find(q => q.id === a.recipe), k = Object.keys(r.in).find(q => (a.in[q] || 0) < r.in[q]); if (k) f.setItem(d, k); });
  got('motor', 10); tech('core_cell'); wait(() => (f.stock.motor || 0) >= 10, 'spare motors');
  f.setRecipe(a, 'core_cell'); got('core_cell', 10); tick(2);
  log.push(`all ${Math.round((g.played - start) / 60)}min, goal: ${g.goal.title}`);
  return { log, stock: f.stock, power: f.power, buildings: f.list.length };
}
