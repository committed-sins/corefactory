// DOM interface: visor read-outs, build bar, research, machine and pause panels.
import { ORE_TECH, PASSIVE, ITEMS, BUILDINGS, TECHS, RECIPES, REPAIRS, EXTENSIONS, JOBS } from './data.js';
import { ACTIONS, SLOTS } from './controls.js';
const $ = s => document.querySelector(s);
const STATUS = { ok: 'läuft', noinput: 'wartet auf Material', full: 'Ausgang voll', nopower: 'kein Strom', idle: 'bereit' };

export class Hud {
  constructor(game, icons) {
    this.g = game; this.icons = icons; this.cache = {}; this.fresh = new Set(); this.last = {}; this.panelId = null; this.sel = null; this.goalOpen = 0;
    $('.cells').innerHTML = '<i></i>'.repeat(10); this.stockEls = {};
    $('#bar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.dataset.t ? game.select(b.dataset.t) : game.key('KeyQ'); });
    $('#panel').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) game.command(b.dataset.do, b.dataset.arg); });
    $('#panel').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'key') game.command('world-do', 'unlock'); });
    $('#panel').addEventListener('input', e => { if (e.target.dataset.set) game.setting(e.target.dataset.set, e.target.type === 'checkbox' ? e.target.checked : e.target.value); });
  }
  set(sel, html) { if (this.cache[sel] === html) return; this.cache[sel] = html; $(sel).innerHTML = html; }
  img(id) { return `<img src="${this.icons[id]}" alt="">`; }
  cost(cost, n = 1) { return Object.entries(cost).map(([k, v]) => `<span class="cost${(this.g.factory.stock[k] || 0) < v * n ? ' no' : ''}" title="${ITEMS[k].name}">${this.img(k)}${v * n}</span>`).join(''); }
  show(on) { $('#hud').hidden = !on; $('#touch').toggleAttribute('data-off', !on); }
  toast(text, bad) { const d = document.createElement('div'); d.textContent = text; if (bad) d.className = 'bad'; const t = $('#toasts'); if (t.lastChild?.textContent === text) return; t.append(d); while (t.children.length > 4) t.firstChild.remove(); setTimeout(() => d.remove(), 3600); }
  say(text) { $('#say').textContent = text; $('#say').classList.add('on'); clearTimeout(this.sayT); this.sayT = setTimeout(() => $('#say').classList.remove('on'), 2600 + text.length * 55); this.g.audio.voice(text.length); }

  bar() {
    const g = this.g, f = g.factory, all = g.buildList(), list = g.input.touch ? all : all.slice(0, 13); if (g.build && !list.includes(g.build)) list.push(g.build); // the rest is in the catalogue
    this.set('#bar', !f.coreOn ? '' : list.map((t, n) => `<button data-t="${t}" class="${g.build === t ? 'sel' : ''}${f.canPay(BUILDINGS[t].cost) ? '' : ' poor'}${this.fresh.has(t) ? ' fresh' : ''}" title="${BUILDINGS[t].name}"><span>${g.input.name(SLOTS[n] || 'KeyQ')}</span>${this.img(t)}</button>`).join('') + (g.input.touch || all.length < 14 || g.build ? '' : '<button data-t="" class="more" title="Alle Gebäude"><span>' + g.input.name('KeyQ') + '</span><b>alle</b></button>'));
    let hint = '';
    if (g.build) { const b = BUILDINGS[g.build], n = Math.max(1, g.cells?.length || 1); hint = `<b>${b.name}</b>${n > 1 ? ` × ${n}` : ''} ${this.cost(b.cost, n)}${b.power ? (b.power > 0 ? `braucht ${b.power} kW` : `liefert ${-b.power} kW`) : ''}${g.input.touch ? '' : `<br>${b.desc}<br><kbd>${g.input.name('KeyR')}</kbd> oder ${g.input.binds.code('WheelUp').startsWith('Wheel') ? 'Mausrad' : `<kbd>${g.input.name('WheelDown')}</kbd>`} dreht, <kbd>${g.input.name('Mouse2')}</kbd> beendet`}`; } else if (g.removing) hint = `<b>Abbau</b><br>${g.input.touch ? 'Der große Knopf' : `<kbd>${g.input.name('Mouse0')}</kbd>`} reißt das Gebäude vor dir ab. Du bekommst alles Material zurück.` + (g.input.touch ? '' : ` <kbd>${g.input.name('KeyX')}</kbd> beendet.`);
    this.set('#hint', hint);
  }
  update() {
    const g = this.g, f = g.factory, p = g.player, pct = Math.ceil(p.battery / p.max * 100);
    const goal = g.goal, [a, n] = goal.progress(g);
    if (this.goalWas !== goal) { this.goalWas = goal; this.goalOpen = g.t + 14; } $('#goal').classList.toggle('open', this.goalOpen > g.t);
    this.set('#goal h2', goal.title); this.set('#goal p', this.text((g.input.touch && goal.touch) || goal.text)); this.touchUi(); this.set('#goal span', n > 1 ? `${Math.min(a, n)} von ${n}` : ''); $('#goal .meter').style.display = n > 1 ? '' : 'none'; $('#goal .meter i').style.width = `${Math.min(1, a / n) * 100}%`;
    this.set('#bat b', `${pct} %`); const on = Math.ceil(pct / 10); if (this.cache.cells !== on) { this.cache.cells = on; document.querySelectorAll('.cells i').forEach((e, k) => e.classList.toggle('on', k < on)); }
    $('#energy').classList.toggle('low', pct <= 15); $('#energy').classList.toggle('charging', !!p.charging && pct < 100); $('#visor').classList.toggle('low', g.state === 'play' && (!g.flags.charged || pct <= 10));
    const pw = f.power; this.set('#grid', f.gridOn ? `Netz ${Math.round(pw.demand)} von ${Math.round(pw.supply)} kW${pw.ratio < 0.99 ? ', überlastet!' : ''}${pw.cap ? `, Speicher ${Math.round(pw.stored / pw.cap * 100)} %` : ''}` : ''); $('#grid').classList.toggle('bad', f.gridOn && pw.ratio < 0.99);
    if (f.coreOn) for (const id in ITEMS) {
      const v = f.stock[id] || 0; if (!v && !this.stockEls[id]) continue;
      let e = this.stockEls[id]; if (!e) { e = this.stockEls[id] = document.createElement('div'); e.title = ITEMS[id].name; e.innerHTML = `${this.img(id)}<span></span>`; const ids = Object.keys(ITEMS), next = ids.slice(ids.indexOf(id) + 1).find(q => this.stockEls[q]); $('#stock').insertBefore(e, next ? this.stockEls[next] : null); }
      if (this.last[id] !== v) { e.lastChild.textContent = v; e.classList.toggle('up', v > (this.last[id] ?? 0)); clearTimeout(e.t); e.t = setTimeout(() => e.classList.remove('up'), 350); this.last[id] = v; }
    }
    this.bar();
    if (this.panelId === 'lab') this.lab(); else if (this.panelId === 'machine') this.machine(); else if (this.panelId === 'repair') this.restore(); else if (this.panelId === 'catalog') this.catalog();
  }
  touchUi() { // which buttons a phone shows, and what the big one does right now
    const g = this.g, c = document.body.classList, a = g.aim; c.toggle('core', g.factory.coreOn); c.toggle('building', !!g.build); c.toggle('placing', !!g.build || g.removing); c.toggle('tray', !!g.tray && !g.build && !g.removing);
    if (!g.input.touch) return;
    this.set('#tAct span', g.build ? (g.build === 'belt' ? 'Halten,<br>ziehen' : 'Setzen') : g.removing ? 'Abreißen' : a?.kind === 'ore' ? 'Abbauen' : a?.kind === 'machine' ? 'Öffnen' : 'Benutzen');
    $('#tAct').classList.toggle('idle', !g.build && !g.removing && !a);
  }
  prompt(html, hot) { this.set('#prompt', html); $('#cross').classList.toggle('hot', !!hot); }
  waypoint(x, y, dist, show) { const w = $('#wp'); w.style.display = show ? '' : 'none'; if (show) { w.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`; this.set('#wp span', `${Math.round(dist)} m`); } }

  panel(id, html, cls = '') { this.panelId = id; const p = $('#panel'); p.hidden = !id; p.className = cls; if (id) { this.cache['#panel'] = html; p.innerHTML = html; } }
  menu(hasSave) {
    const v = document.querySelector('meta[name="version"]')?.content || 'dev'; // the image build puts the release tag there
    this.panel('menu', `<div><h1>Core<br>Factory</h1><p>Du bist K-17, ein vergessener Roboter in einer vergessenen Fabrik. Heute Nacht zieht ein Gewitter auf.</p>
      ${hasSave ? '<button class="btn" data-do="continue">Weiterspielen</button><button class="btn alt" data-do="ask-new">Neues Spiel</button>' : '<button class="btn" data-do="new">Spiel starten</button>'}${this.g.shared?.on ? '<button class="btn alt" data-do="world">Gemeinsame Welt</button>' : ''}<button class="btn alt" data-do="controls">Steuerung</button><button class="btn alt" data-do="saves">Spielstand sichern</button><small>${v === 'dev' ? 'Entwicklungsversion' : `Version ${v.replace(/^v/, '')}`}</small></div>`, 'menu');
  }
  askNew() { this.panel('ask', '<div class="card"><h1>Neu anfangen?</h1><p>Dein gespeichertes Werk wird dabei gelöscht.</p><button class="btn" data-do="new">Neues Spiel</button><button class="btn alt" data-do="menu">Zurück</button></div>'); }
  // The special world on the server: with its password it can be played, replaced and restarted
  world({ note = '' } = {}) {
    const S = this.g.shared, i = S.info, time = t => new Date(t).toLocaleString('de', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }), facts = c => `${+c.buildings || 0} Gebäude, ${+c.tech || 0} Forschungen, ${Math.round((+c.played || 0) / 60)} min gespielt`;
    const body = !S.editor ? '<p>Diese Welt liegt auf dem Server. Mit dem Passwort kannst du sie von jedem Gerät aus spielen.</p><input id="key" type="password" autocomplete="current-password" aria-label="Passwort"><button class="btn" data-do="world-do" data-arg="unlock">Öffnen</button>'
      : `<p>${!i ? 'Der Stand wird geladen …' : i.empty ? 'Die Welt ist noch leer.' : `Stand vom ${time(i.at)}: ${facts(i)}.`}</p><p>Was du hier baust, wird auf dem Server gespeichert. Am besten spielt immer nur einer gleichzeitig.</p><button class="btn" data-do="world-do" data-arg="play">${i?.empty ? 'Welt beginnen' : 'Welt spielen'}</button>${S.spare ? '<button class="btn alt" data-do="world-do" data-arg="copy">Meine Kopie weiterspielen</button>' : ''}
        <h2>Spielstand hineinladen</h2><p>Er ersetzt die Welt. Der bisherige Stand bleibt unten als Sicherung.</p><textarea id="code" rows="3" spellcheck="false" aria-label="Kopierter Spielstand"></textarea><button class="btn alt" data-do="world-do" data-arg="text">Text hineinladen</button>${this.g.hasSave() ? '<button class="btn alt" data-do="world-ask" data-arg="own">Mein eigenes Spiel hineinladen</button>' : ''}
        <h2>Verwalten</h2>${i?.empty ? '' : '<button class="btn alt" data-do="world-ask" data-arg="restart">Welt neu starten</button>'}<button class="btn alt" data-do="world-do" data-arg="lock">Abmelden</button><div id="copies"></div>`;
    this.panel('world', `<div class="card"><h1>Gemeinsame Welt</h1>${body}<div class="foot"><p>${note}</p><button class="btn" data-do="back">Zurück</button></div></div>`);
    if (!S.editor) return;
    S.copies().then(l => {
      if (this.panelId !== 'world' || !l.length) return; $('#copies').innerHTML = '<h2>Ältere Stände</h2>';
      for (const c of l) { const e = document.createElement('div'), t = document.createElement('span'), k = document.createElement('button'); e.className = 'copy'; t.textContent = `${time(c.at)}, ${facts(c)}`; k.className = 'btn alt'; k.dataset.do = 'world-ask'; k.dataset.arg = `restore:${+c.rev}`; k.textContent = 'Zurückholen'; e.append(t, k); $('#copies').append(e); }
    }).catch(() => { if (this.panelId === 'world') $('#copies').textContent = 'Die älteren Stände sind gerade nicht erreichbar.'; });
  }
  askWorld(what) {
    const [title, text, yes] = { restart: ['Welt neu starten?', 'Die Welt beginnt von vorne, für alle mit dem Passwort. Der bisherige Stand bleibt als Sicherung und lässt sich zurückholen.', 'Neu starten'], own: ['Eigenes Spiel hineinladen?', 'Dein eigenes Spiel ersetzt die gemeinsame Welt. Der bisherige Stand bleibt als Sicherung.', 'Hineinladen'], restore: ['Älteren Stand zurückholen?', 'Er ersetzt die Welt. Der jetzige Stand bleibt als Sicherung.', 'Zurückholen'] }[what.split(':')[0]];
    this.panel('ask', `<div class="card"><h1>${title}</h1><p>${text}</p><button class="btn" data-do="world-do" data-arg="${what}">${yes}</button><button class="btn alt" data-do="world">Zurück</button></div>`);
  }
  text(s) { return s.replace(/\{(\w+)\}/g, (_, a) => this.g.input.name(a)); } // {KeyT} becomes the key the player chose
  // Controls: every key can be clicked and replaced; phones get their own options
  controls({ wait, note } = {}) {
    const g = this.g, s = g.prefs, touch = g.input.touch, top = this.panelId === 'controls' ? $('#panel .card')?.scrollTop : 0;
    const range = (k, name, a, b, st) => `<label class="row"><span>${name}</span><input type="range" min="${a}" max="${b}" step="${st}" value="${s[k]}" data-set="${k}"></label>`;
    const check = (k, name) => `<label class="row"><input type="checkbox" data-set="${k}"${s[k] ? ' checked' : ''}><span>${name}</span></label>`;
    const rows = list => `<div class="keys">${list.map(([a, b]) => `<span><b>${a}</b></span><span>${b}</span>`).join('')}</div>`;
    this.waiting = wait; const all = Object.keys(ACTIONS), build = ['Mouse0', 'Mouse2', 'WheelUp', 'WheelDown', 'KeyR', 'KeyB', 'KeyX', 'KeyQ'], rest = all.filter(a => !build.includes(a) && !SLOTS.includes(a));
    const binds = list => `<div class="binds">${list.map(a => `<button data-do="bind" data-arg="${a}"${wait === a ? ' class="wait"' : ''}>${wait === a ? 'Taste drücken …' : g.input.name(a)}</button><span>${ACTIONS[a]}</span>`).join('')}</div>`;
    const body = touch
      ? `<button class="btn" data-do="arrange">Knöpfe verschieben</button>${range('size', 'Knopfgröße', 0.8, 1.2, 0.05)}${range('alpha', 'Deckkraft der Knöpfe', 0.3, 1, 0.05)}${range('sens', 'Blicktempo', 0.3, 2.5, 0.1)}${check('lefty', 'Für Linkshänder spiegeln')}${check('inv', 'Hoch und runter beim Umsehen umkehren')}
        <h2>So geht es</h2>${rows([[s.lefty ? 'Rechter Daumen' : 'Linker Daumen', 'laufen, ganz nach vorne schieben: rennen'], [s.lefty ? 'Links wischen' : 'Rechts wischen', 'umsehen'], ['Großer Knopf', 'benutzen, Maschine öffnen, auf Erz halten: von Hand abbauen'], ['Bauen', 'Gebäude aussuchen, zielen, großer Knopf setzt es'], ['Förderband', 'großen Knopf halten und dabei wischen, loslassen baut die Strecke'], ['Drehen, Fertig', 'Richtung ändern, Bauen beenden'], ['Abriss', 'Gebäude entfernen, Material kommt zurück'], ['Halle', 'das Fabrikgebäude restaurieren und erweitern'], ['Ziel oben', 'antippen zeigt die Beschreibung']])}`
      : `<p>Klick auf ein Feld und drück dann die neue Taste oder Maustaste. Für Linksklick oder Mausrad: noch einmal auf das Feld klicken oder darauf drehen.</p><h2>Laufen und Benutzen</h2>${binds(rest)}<h2>Bauen</h2>${binds(build)}<h2>Bauleiste</h2>${binds(SLOTS)}
        <h2>Maus und Rennen</h2>${range('sens', 'Mausempfindlichkeit', 0.3, 2.5, 0.1)}${check('inv', 'Hoch und runter beim Umsehen umkehren')}${check('run', 'Rennen: einmal drücken statt halten')}<p>Esc öffnet zusätzlich immer die Pause, weil der Browser damit die Maus freigibt.</p>`;
    this.panel('controls', `<div class="card"><h1>Steuerung</h1>${body}<div class="foot"><p>${note || (wait === 'Escape' ? 'Drück eine freie Taste oder Esc.' : wait ? 'Esc bricht ab.' : '')}</p><button class="btn" data-do="back">Zurück</button><button class="btn alt" data-do="reset-controls">Zurücksetzen</button></div></div>`);
    $('#panel .card').scrollTop = top || 0;
  }
  saves({ code = '', note = '' } = {}) {
    const b = this.g.backup, time = t => new Date(t).toLocaleString('de', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }), has = this.g.hasSave(this.g.slot), shared = this.g.slot !== 'corefactory-save-v1' && this.g.state !== 'menu';
    this.panel('saves', `<div class="card"><h1>Spielstand sichern</h1><p id="cloud">${shared ? (this.g.shared.live ? 'Du spielst in der gemeinsamen Welt. Sie wird auf dem Server gespeichert.' : 'Du spielst auf einer Kopie der gemeinsamen Welt. Sie liegt nur in diesem Browser.') : b.db ? 'Dein Werk wird jede Minute zusätzlich außerhalb dieses Browsers gesichert.' : 'Dein Werk liegt nur in diesem Browser. Kopier es, bevor du Browserdaten löschst.'}</p>
      <button class="btn" data-do="copy-save"${has ? '' : ' disabled'}>Spielstand kopieren</button><h2>Spielstand laden</h2><p>Füge hier einen kopierten Spielstand ein. Er ersetzt den aktuellen.</p><textarea id="code" rows="3" spellcheck="false" aria-label="Kopierter Spielstand"></textarea>
      <button class="btn alt" data-do="load-save">Text laden</button><div id="copies"></div><div class="foot"><p>${note}</p><button class="btn" data-do="back">Zurück</button></div></div>`);
    $('#code').value = code; if (code) $('#code').select(); if (!b.db) return;
    b.list().then(l => {
      if (this.panelId !== 'saves' || !l.length) return; this.copies = l; $('#copies').innerHTML = '<h2>Automatische Sicherungen</h2>';
      for (const c of l) { const e = document.createElement('div'), t = document.createElement('span'), k = document.createElement('button'); e.className = 'copy'; t.textContent = `${time(c.at)}, ${+c.buildings || 0} Gebäude, ${+c.tech || 0} Forschungen, ${Math.round((+c.played || 0) / 60)} min gespielt`; k.className = 'btn alt'; k.dataset.do = 'load-copy'; k.dataset.arg = c.id; k.textContent = 'Laden'; e.append(t, k); $('#copies').append(e); }
    }).catch(() => { if (this.panelId === 'saves') $('#copies').textContent = 'Die Sicherungen sind gerade nicht erreichbar.'; });
  }
  pause(s) {
    this.panel('pause', `<div class="card"><h1>Pause</h1><p>${this.g.slot === 'corefactory-save-v1' ? 'Dein Werk wird automatisch gespeichert.' : this.g.shared.live ? 'Gemeinsame Welt: Sie wird automatisch auf dem Server gespeichert.' : 'Kopie der gemeinsamen Welt: Sie wird nur in diesem Browser gespeichert.'}</p><button class="btn" data-do="resume">Weiterspielen</button><button class="btn alt" data-do="menu">Hauptmenü</button><button class="btn alt" data-do="controls">Steuerung anpassen</button><button class="btn alt" data-do="saves">Spielstand sichern</button><h2>Einstellungen</h2>
      <label class="row"><span>Lautstärke</span><input type="range" min="0" max="1" step=".05" value="${s.vol}" data-set="vol"></label>
      <label class="row"><span>Musik</span><input type="range" min="0" max="1" step=".05" value="${s.music}" data-set="music"></label>
      <label class="row"><span>Regen</span><input type="range" min="0" max="2" step=".1" value="${s.rain}" data-set="rain"></label>
      <label class="row"><span>Grafik</span><select data-set="q">${['Einfach', 'Mittel', 'Hoch'].map((n, k) => `<option value="${k}"${s.q === k ? ' selected' : ''}>${n}</option>`).join('')}</select><small>gilt nach dem Neuladen</small></label></div>`);
  }
  lab() {
    const f = this.g.factory, sel = this.sel ||= Object.keys(TECHS).find(t => f.techState(t) === 'open') || 'press', t = TECHS[sel], st = f.techState(sel);
    const node = id => { const q = TECHS[id], s = f.techState(id); return `<button class="tech ${s}${id === sel ? ' sel' : ''}" style="grid-column:${q.x + 1};grid-row:${q.y + 1}" data-do="tech" data-arg="${id}"><b>${q.name}</b><span>${s === 'done' ? '<i>erforscht</i>' : s === 'active' ? `<i>${Math.floor(f.research.t / q.time * 100)} %</i>` : this.cost(q.cost)}</span></button>`; };
    const need = (t.req || []).filter(r => !f.tech.has(r)).map(r => TECHS[r].name).join(' und ');
    const html = `<div class="card lab"><h1>Forschungspult</h1><p>${f.tech.size} von ${Object.keys(TECHS).length} erforscht</p><div class="tree">${Object.keys(TECHS).map(node).join('')}</div><div class="detail"><div><b>${t.name}</b><p>${this.text(t.desc)}</p>${need ? `<p>Zuerst nötig: ${need}</p>` : ''}</div><div>
      ${st === 'open' ? `<button class="btn" data-do="research" data-arg="${sel}"${f.research || !f.canPay(t.cost) ? ' disabled' : ''}>${f.research ? 'Pult ist beschäftigt' : f.canPay(t.cost) ? 'Erforschen' : 'Material fehlt'}</button>` : ''}<button class="btn alt" data-do="resume">Schließen</button></div></div></div>`;
    if (this.panelId !== 'lab') return this.panel('lab', html);
    if (this.cache['#panel'] !== html) { const s = $('.tree').scrollLeft, y = $('.card').scrollTop, had = document.activeElement?.dataset?.arg; this.panel('lab', html); $('.tree').scrollLeft = s; $('.card').scrollTop = y; if (had) $(`.tech[data-arg="${had}"]`)?.focus(); }
  }
  restore() {
    const r = this.g.flags.repair, count = o => Object.keys(o).filter(id => r[id] >= 1).length, done = count(REPAIRS), ids = Object.keys(REPAIRS), ext = Object.keys(EXTENSIONS);
    const job = id => { const j = JOBS[id], v = r[id], why = v === undefined && this.g.jobProblem(id); return `<div class="job${v >= 1 ? ' done' : ''}"><div><b>${j.name}</b><p>${j.desc}</p>${v === undefined ? this.cost(j.cost) : ''}</div><div>${v === undefined ? `<button class="btn" data-do="repair" data-arg="${id}"${why ? ' disabled' : ''}>${why ? 'Noch nicht möglich' : 'Beauftragen'}</button>${why ? `<small>${why}</small>` : ''}` : v < 1 ? `in Arbeit, ${Math.floor(v * 100)} %<div class="meter"><i style="width:${Math.floor(v * 100)}%"></i></div>` : '<i>fertig</i>'}</div></div>`; };
    const html = `<div class="card" style="max-width:760px"><h1>Halle restaurieren und erweitern</h1><p>Bezahlt wird aus deinem Lager, gearbeitet wird von allein, auch während du weiterbaust.</p><h2>Restaurieren (${done} von ${ids.length})</h2><div class="jobs">${ids.map(job).join('')}</div><h2>Erweitern (${count(EXTENSIONS)} von ${ext.length})</h2><div class="jobs">${ext.map(job).join('')}</div><button class="btn alt" data-do="resume">Schließen</button></div>`;
    if (this.panelId !== 'repair') return this.panel('repair', html);
    if (this.cache['#panel'] !== html) { const s = $('.card').scrollTop, had = document.activeElement?.dataset?.arg; this.panel('repair', html); $('.card').scrollTop = s; if (had) $(`.job [data-arg="${had}"]`)?.focus(); }
  }
  catalog() {
    const g = this.g, f = g.factory, html = `<div class="card" style="max-width:980px"><h1>Gebäude</h1><div class="cat">${g.buildList().map(t => { const b = BUILDINGS[t]; return `<button data-do="pick" data-arg="${t}">${this.img(t)}<span><b>${b.name}</b><small>${b.desc}</small><span>${this.cost(b.cost)}${b.power ? (b.power > 0 ? `braucht ${b.power} kW` : `liefert ${-b.power} kW`) : ''}</span></span></button>`; }).join('')}</div><button class="btn alt" data-do="resume">Schließen</button></div>`;
    if (this.panelId !== 'catalog') return this.panel('catalog', html);
    if (this.cache['#panel'] !== html) { const s = $('.card').scrollTop, had = document.activeElement?.dataset?.arg; this.panel('catalog', html); $('.card').scrollTop = s; if (had) $(`.cat [data-arg="${had}"]`)?.focus(); }
  }
  machine() {
    const e = this.g.open, f = this.g.factory, b = BUILDINGS[e.type], bag = o => Object.entries(o).filter(q => q[1]).map(([k, v]) => `<span class="cost">${this.img(k)}${v} ${ITEMS[k].name}</span>`).join('') || 'leer';
    let body = '';
    if (e.type === 'assembler') body = `<h2>Rezept</h2>${f.recipes('assembler').map(r => `<button class="opt${r.id === e.recipe ? ' sel' : ''}" data-do="recipe" data-arg="${r.id}">${this.img(r.id)}${ITEMS[r.id].name}</button>`).join('')}<p>Braucht: ${this.need(RECIPES.assembler.find(r => r.id === e.recipe))}</p>`;
    if (e.type === 'dispenser' || e.type === 'sorter') body = `<h2>${e.type === 'sorter' ? 'Geradeaus durchlassen' : 'Ausgeben'}</h2>${Object.keys(ITEMS).filter(i => i === e.item || (e.type === 'sorter' && f.has(ORE_TECH[i])) || f.stock[i] !== undefined).map(i => `<button class="opt${i === e.item ? ' sel' : ''}" data-do="item" data-arg="${i}">${this.img(i)}${ITEMS[i].name}${e.type === 'sorter' ? '' : ` (${f.stock[i] || 0})`}</button>`).join('')}`;
    if (RECIPES[e.type] && e.type !== 'assembler') body = `<h2>Kann herstellen</h2>${f.recipes(e.type).map(r => `<p>${this.need(r)} wird zu ${bag(r.out)}</p>`).join('')}`;
    const html = `<div class="card"><h1>${b.name}</h1><p>${b.desc}</p><p>Zustand: <b>${STATUS[e.status]}</b></p>${body}${e.type === 'exporter' ? `<h2>Gutgeschrieben</h2><p>${e.sent || 0} Teile${e.last ? `, zuletzt ${ITEMS[e.last].name}` : ''}</p>` : e.type === 'accu' ? `<h2>Ladung</h2><p>Alle Speicher zusammen: ${Math.round(f.charge)} von ${Math.round(f.power.cap || 0)} kWs</p>` : e.type === 'store' ? `<h2>Inhalt</h2>${bag(e.out)}` : PASSIVE.has(e.type) || e.type === 'sorter' ? '' : `<h2>Eingang</h2>${bag(e.in)}<h2>Ausgang</h2>${bag(e.out)}`}<p><button class="btn" data-do="resume">Schließen</button><button class="btn alt" data-do="scrap">Abreißen</button></p></div>`;
    if (this.panelId !== 'machine' || this.cache['#panel'] !== html) this.panel('machine', html);
  }
  need(r) { return Object.entries(r.in).map(([k, v]) => `<span class="cost">${this.img(k)}${v} ${ITEMS[k].name}</span>`).join(''); }
  tape(l) { this.panel('tape', `<div class="card"><h1>${l.title}</h1><p style="font-size:18px;line-height:1.6">${l.text}</p><button class="btn" data-do="resume">Weiter</button></div>`); }
  tapes(all, found) { this.panel('tapes', `<div class="card"><h1>Ilses Tonbänder</h1><p>${found.length} von ${all.length} gefunden</p>${all.filter(l => found.includes(l.id)).map(l => `<h2>${l.title}</h2><p>${l.text}</p>`).join('')}<button class="btn" data-do="resume">Schließen</button></div>`); }
  ending(time, tapes) { this.panel('end', `<div class="card"><h1>Das Licht ist wieder an</h1><p>Du hast Kernwerk 9 in ${Math.max(1, Math.round(time / 60))} Minuten Spielzeit zurück ins Leben geholt und ${tapes} von 7 Tonbändern gefunden.</p><p>Der Kern liefert jetzt 300 kW, und Talstadt hat neue Aufträge. Es gibt noch viel zu erforschen und auszubauen.</p><button class="btn" data-do="resume">Weiterbauen</button></div>`); }
  caption(text) { const p = $('#cine p'); if (text) p.textContent = text; p.classList.toggle('on', !!text); }
  cine(on) { $('#cine').classList.toggle('on', on); if (!on) this.caption(''); }
  boot(text) { $('#boot').textContent = text; }
  fade(v) { $('#fade').style.opacity = v; } flash(v) { $('#flash').style.opacity = v; }
}
