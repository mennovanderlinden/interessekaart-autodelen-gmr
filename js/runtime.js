// Kleine runtime die de pagina laat werken zoals in het Claude-dashboard:
// datasets laden, berekeningen (calc) uitvoeren en tekeningen (draw) bijwerken.
(function () {
  const BRON = {
    antwoorden: 'data/antwoorden_interessescan.json',
    adressen: 'data/adressen_pc6.json',
    pc4_vlakken: 'data/pc4_vlakken.json',
    pc6_vlakken: 'data/pc6_vlakken.json',
    gemeenten: 'data/gemeenten.json',
  };
  const ruw = {}, calcs = {}, draws = {}, onDatas = [];
  let cache = {};
  let geladen = false;
  const params = { niveau: 'pc4', postcode: null, cluster: null, gebied: null };

  window.dash = {
    colors: ['#2f6fb3', '#d97a2b', '#3f9a6b', '#8a5cc2', '#c2475a', '#6b8a2f', '#2fa3b3', '#a3742f'],
    calc(id, o) { calcs[id] = o; },
    loader() {},
    data(id) {
      if (!geladen) return { status: 'loading', data: [] };
      if (cache[id]) return cache[id];
      let d;
      if (ruw[id]) d = ruw[id];
      else if (calcs[id]) d = calcs[id].fn(...calcs[id].inputs.map((i) => dash.data(i).data));
      else return { status: 'missing', data: [] };
      return (cache[id] = { status: 'ok', data: d, meta: [] });
    },
    onData(fn) { onDatas.push(fn); },
    draw(name, fn) { draws[name] = fn; },
    params() { return params; },
    setParams(p) { Object.assign(params, p); schrijfHash(); run(); },
    resetParams() {}, setLink() {}, refresh() {},
  };

  function run() {
    onDatas.forEach((f) => f());
    for (const [name, fn] of Object.entries(draws)) {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { if (!el.closest('[hidden]')) fn(el); });
    }
  }

  // Keuzes in de link bewaren, zodat je een gemeente of cluster kunt doorsturen.
  function schrijfHash() {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && !(k === 'niveau' && v === 'pc4')) q.set(k, v);
    const h = q.toString();
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
  }
  function leesHash() {
    const q = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(params)) if (q.get(k)) params[k] = q.get(k);
  }

  let breedte = 0;
  window.addEventListener('resize', () => {
    if (!geladen || Math.abs(window.innerWidth - breedte) < 40) return;
    breedte = window.innerWidth; run();
  });

  window.addEventListener('DOMContentLoaded', async () => {
    leesHash();
    run();
    try {
      const D = window.__DATA || {};
      for (const id of Object.keys(BRON)) {
        if (!D[id]) throw new Error('data/' + BRON[id].split('/').pop().replace('.json', '.js') + ' ontbreekt');
        ruw[id] = D[id];
      }
      geladen = true; cache = {}; breedte = window.innerWidth;
      document.documentElement.classList.add('geladen');
      run();
      // Deelauto's live uit de deelautokaart GMR (zelfde bron als de mobiliteitskaart)
      const v = new Date().toISOString().slice(0, 13);
      for (const u of ['https://mennovanderlinden.github.io/Deelautogmr/data.json', 'https://raw.githubusercontent.com/mennovanderlinden/Deelautogmr/main/data.json']) {
        try { const r = await fetch(u + '?v=' + v, { cache: 'no-cache' }); if (r.ok) { ruw.deelautos = await r.json(); break; } } catch (e) {}
      }
      if (!ruw.deelautos) ruw.deelautos = { fout: true };
      cache = {}; run();
    } catch (e) {
      document.querySelectorAll('.ik-map').forEach((el) => { el.textContent = 'De kaartgegevens konden niet worden geladen (' + e.message + ').'; });
    }
  });
})();
