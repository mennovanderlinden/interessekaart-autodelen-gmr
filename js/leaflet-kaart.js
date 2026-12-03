// Kaart op Leaflet met de grijze PDOK-achtergrondkaart, net als de mobiliteitskaart GMR.
(function () {
  const C = { gw: '#c8262c', mw: '#2457c5', sn: '#e07b10', ini: '#005f65', ok: '#1d8a4e', warm: '#e3a21a', teal: '#005f65', ink: '#14161a', soft: '#5b6266' };
  const NAAM = { gw: 'Greenwheels', mw: 'MyWheels', sn: 'SnappCar', ini: 'Bewonersinitiatief' };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nl = (v) => Number(v).toLocaleString('nl-NL');
  const afstand = (a, b, c, d) => { const x = (d - b) * Math.PI / 180 * Math.cos((a + c) / 2 * Math.PI / 180), y = (c - a) * Math.PI / 180; return 6371000 * Math.hypot(x, y); };
  const KAR = 'Ja, ik wil graag meehelpen bij het opzetten';
  const CAR = (c) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 11.5 6.3 6.8A2.2 2.2 0 0 1 8.4 5.4h7.2a2.2 2.2 0 0 1 2.1 1.4l1.8 4.7v6a1 1 0 0 1-1 1h-1.6a1 1 0 0 1-1-1V16.4H8.1v1.1a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1z" fill="#fff"/><path d="M7.1 10.8 8.3 7.6h7.4l1.2 3.2z" fill="${c}"/><circle cx="8" cy="13.6" r="1.2" fill="${c}"/><circle cx="16" cy="13.6" r="1.2" fill="${c}"/></svg>`;
  window.ikCar = CAR; window.ikC = C;

  let map, ren, laagVlak, laagGrens, laagClusters, laagHuis, laagAuto = {}, laagAdres, gebouwdAutos = false, laatsteSleutel = '';
  const zicht = { gw: true, mw: true, ini: true, sn: false };
  window.ikZicht = zicht;

  function maakKaart(el) {
    el.replaceChildren();
    map = L.map(el, { zoomSnap: 0.25, minZoom: 9, maxZoom: 19, preferCanvas: false });
    L.tileLayer('https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png', { maxZoom: 19, attribution: 'Kaart: <a href="https://www.pdok.nl/">PDOK</a> (Kadaster) · grenzen CBS' }).addTo(map);
    ren = L.canvas({ padding: 0.3, tolerance: 3 });
    map.createPane('vlak'); map.getPane('vlak').style.zIndex = 400;
    map.createPane('clus'); map.getPane('clus').style.zIndex = 430;
    map.createPane('auto'); map.getPane('auto').style.zIndex = 460;
    map.createPane('huis'); map.getPane('huis').style.zIndex = 470;
    map.createPane('lab'); map.getPane('lab').style.zIndex = 480;
    map.createPane('adres'); map.getPane('adres').style.zIndex = 650;
    laagVlak = L.layerGroup().addTo(map);
    laagClusters = L.layerGroup().addTo(map);
    laagHuis = L.layerGroup().addTo(map);
    laagAdres = L.layerGroup().addTo(map);
    const G = dash.data('gemeenten').data;
    laagGrens = L.geoJSON({ type: 'FeatureCollection', features: G.map((g) => ({ type: 'Feature', properties: { name: g.name }, geometry: g.geom })) }, {
      style: (f) => ({ color: C.teal, weight: ik.GEMEENTEN.includes(f.properties.name) ? 2 : 1.2, opacity: ik.GEMEENTEN.includes(f.properties.name) ? 0.8 : 0.45, fill: false, dashArray: '4 4' }), interactive: false,
    }).addTo(map);
    map.setMaxBounds(laagGrens.getBounds().pad(0.6));
    const lowZ = () => el.classList.toggle('lowz', map.getZoom() < 12.5);
    map.on('zoomend', lowZ); lowZ();
    window.ikMap = map;
  }

  function kleurschaal() {
    const pp = dash.data('per_postcode').data;
    return d3.scaleSequentialSqrt(ik.ramp()).domain([0, ik.schaalMax(pp)]).clamp(true);
  }

  function tekenVlakken() {
    laagVlak.clearLayers();
    const niv = ik.niveau(), geb = ik.gebied(), picked = dash.params().postcode, selC = dash.params().cluster;
    const info = new Map(dash.data('per_postcode').data.map((r) => [r.niveau + r.postcode, r]));
    const kleur = kleurschaal();
    const pos = new Map(dash.data('adressen').data.map((a) => [a.pc6, a]));
    const lijst = niv === 'pc4' ? dash.data('pc4_vlakken').data.map((v) => ({ id: v.pc4, gem: v.gemeente, p: v.p }))
      : dash.data('pc6_vlakken').data.map((v) => ({ id: v.pc6, gem: (pos.get(v.pc6) || {}).gemeente, p: v.p }));
    for (const v of lijst) {
      if (geb && v.gem !== geb) continue;
      const r = info.get(niv + v.id), n = r ? r.belangstellend : 0;
      const dim = selC ? 0.25 : picked && picked !== v.id ? 0.2 : n ? 0.62 : 0.18;
      const poly = L.polygon(v.p, { renderer: ren, pane: 'vlak', color: picked === v.id ? C.ink : '#fff', weight: picked === v.id ? 2.5 : niv === 'pc6' ? 0.3 : 0.8, fillColor: kleur(n), fillOpacity: dim, smoothFactor: 0.5 });
      poly.bindTooltip(r ? `<b>${esc(ik.toon(v.id))}</b> · ${esc(r.woonplaats.replace(/ Gld$/, ''))}<br>${nl(n)} belangstellend, ${nl(r.kartrekkers)} kartrekkers` : esc(ik.toon(v.id)), { sticky: true, direction: 'top' });
      poly.on('click', () => dash.setParams({ cluster: null, postcode: picked === v.id ? null : v.id }));
      poly.addTo(laagVlak);
    }
  }

  function tekenClusters() {
    laagClusters.clearLayers(); laagHuis.clearLayers();
    const cl = dash.data('clusters').data, selC = dash.params().cluster, geb = ik.gebied();
    const pos = new Map(dash.data('adressen').data.map((a) => [a.pc6, a]));
    for (const c of cl) {
      if (geb && c.gemeente !== geb) continue;
      const a = pos.get(c.midden_pc6); if (!a) continue;
      const kl = c.status === 'Kansrijk' ? C.ok : C.warm;
      const actief = !selC || selC === c.cluster;
      L.circle([a.lat, a.lng], { radius: c.straal, pane: 'clus', color: kl, weight: selC === c.cluster ? 3 : 2, dashArray: c.status === 'Kansrijk' ? null : '6 5', fillColor: kl, fillOpacity: actief ? 0.14 : 0.04, opacity: actief ? 1 : 0.35 })
        .on('click', () => kiesCluster(c.cluster)).addTo(laagClusters);
      const sz = c.belangstellend >= 100 ? 34 : 28;
      L.marker([a.lat, a.lng], { pane: 'lab', icon: L.divIcon({ className: '', html: `<div class="cl-n" style="background:${kl};width:${sz}px;height:${sz}px;opacity:${actief ? 1 : 0.45}">${c.belangstellend}</div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] }) })
        .bindTooltip(`<b>Cluster ${esc(c.cluster)} · ${esc(c.kern.replace(/ Gld$/, ''))}</b><br>${nl(c.belangstellend)} belangstellende huishoudens<br>${nl(c.kartrekkers)} kartrekkers · ${nl(c.komen)} komen naar een avond<br>${esc(c.status)}`, { direction: 'top', offset: [0, -sz / 2] })
        .on('click', () => kiesCluster(c.cluster)).addTo(laagClusters);
    }
    const gekozen = selC ? cl.find((c) => c.cluster === selC) : null;
    if (gekozen) {
      const m = pos.get(gekozen.midden_pc6);
      const leden = new Set(gekozen.leden);
      const huis = dash.data('antwoorden').data.filter((d) => leden.has(d.respondent) && pos.has(d.v2_postcode));
      for (const [pc, v] of d3.group(huis, (d) => d.v2_postcode)) {
        const a = pos.get(pc);
        v.forEach((d, i) => {
          const h = (2 * Math.PI * i) / v.length, r = v.length > 1 ? 0.00012 : 0;
          const ll = [a.lat + r * Math.sin(h), a.lng + r * 1.6 * Math.cos(h)];
          L.polyline([[m.lat, m.lng], ll], { pane: 'huis', color: C.soft, weight: 1, opacity: 0.35, interactive: false }).addTo(laagHuis);
          const kl = d.v13_bijeenkomst === 'Ja' ? C.ok : d.v13_bijeenkomst === 'Misschien' ? C.warm : '#8c9497';
          L.circleMarker(ll, { pane: 'huis', radius: d.v12_rol === KAR ? 6.5 : 5, color: d.v12_rol === KAR ? C.ink : '#fff', weight: d.v12_rol === KAR ? 2.5 : 1.5, fillColor: kl, fillOpacity: 1 })
            .bindTooltip(`<b>${esc(ik.toon(d.v2_postcode))}</b> · ${esc(d.woonplaats.replace(/ Gld$/, ''))}<br>Deelauto: ${esc(d.v6_gebruiken)}<br>Rol: ${esc(d.v12_rol)}<br>Bijeenkomst: ${esc(d.v13_bijeenkomst)}`, { direction: 'top' }).addTo(laagHuis);
        });
      }
    }
  }

  function kiesCluster(id) {
    const nieuw = dash.params().cluster === id ? null : id;
    dash.setParams({ postcode: null, cluster: nieuw });
  }

  function autoLijst() {
    const D = dash.data('deelautos');
    if (D.status !== 'ok' || D.data.fout) return [];
    const out = [];
    (D.data.gw || []).forEach((x) => out.push({ ...x, t: 'gw', titel: x.addr + ', ' + x.city }));
    (D.data.mw || []).forEach((x) => out.push({ ...x, t: 'mw', titel: x.addr + ', ' + x.city }));
    (D.data.sn || []).forEach((x) => out.push({ ...x, t: 'sn', titel: x.straat + ', ' + x.wp, model: x.model + (x.jaar ? ' (' + x.jaar + ')' : '') }));
    (D.data.ini || []).forEach((x) => out.push({ ...x, t: 'ini', titel: x.name, model: x.kern + ' · ' + x.status + ' · ' + x.autos }));
    return out;
  }
  window.ikAutoLijst = autoLijst;

  function tekenAutos() {
    const lijst = autoLijst();
    if (!lijst.length || gebouwdAutos) return;
    gebouwdAutos = true;
    for (const t of ['gw', 'mw', 'sn', 'ini']) {
      const lg = L.layerGroup();
      const groepen = d3.groups(lijst.filter((x) => x.t === t), (x) => x.lat.toFixed(5) + ',' + x.lng.toFixed(5)).map((g) => g[1]);
      for (const xs of groepen) {
        const x = xs[0];
        const pop = `<div class="pop"><span class="tag" style="background:${C[t]}">${NAAM[t]}${xs.length > 1 ? ' · ' + xs.length + ' auto’s' : ''}</span><h3>${esc(x.titel)}</h3><p class="k">${xs.map((y) => esc(y.model)).join(', ')}</p>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener" style="color:${C[t]};font-weight:600">${t === 'ini' ? 'Naar de website' : 'Bekijk bij ' + NAAM[t]} →</a>` : ''}</div>`;
        let mk;
        if (t === 'ini') mk = L.marker([x.lat, x.lng], { pane: 'auto', icon: L.divIcon({ className: '', html: `<div class="ini-ic${/actief/i.test(x.status) ? '' : ' open'}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 500 });
        else { const sz = 18 + Math.min(6, (xs.length - 1) * 2); mk = L.marker([x.lat, x.lng], { pane: 'auto', icon: L.divIcon({ className: '', html: `<div class="ic car" style="background:${C[t]};width:${sz}px;height:${sz}px">${CAR(C[t])}</div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2], popupAnchor: [0, -sz / 2] }) }); }
        mk.bindPopup(pop, { maxWidth: 300 }).bindTooltip(`${NAAM[t]}: ${esc(xs.length > 1 ? xs.length + ' auto’s' : t === 'ini' ? x.name : x.model)}`, { direction: 'top', offset: [0, -6] }).addTo(lg);
      }
      laagAuto[t] = lg;
      if (zicht[t]) lg.addTo(map);
    }
    window.ikZetLaag = (t, aan) => { zicht[t] = aan; if (!laagAuto[t]) return; aan ? laagAuto[t].addTo(map) : map.removeLayer(laagAuto[t]); };
    document.dispatchEvent(new Event('ik-autos'));
  }

  function kader() {
    const selC = dash.params().cluster, geb = ik.gebied();
    const sleutel = (selC || '') + '|' + (geb || '');
    if (sleutel === laatsteSleutel) return;
    laatsteSleutel = sleutel;
    const pos = new Map(dash.data('adressen').data.map((a) => [a.pc6, a]));
    if (selC) {
      const c = dash.data('clusters').data.find((x) => x.cluster === selC); const a = c && pos.get(c.midden_pc6);
      if (a) { map.fitBounds(L.latLng(a.lat, a.lng).toBounds(c.straal * 2.6), { animate: true }); return; }
    }
    if (geb) {
      const b = L.latLngBounds(dash.data('adressen').data.filter((a) => a.gemeente === geb).map((a) => [a.lat, a.lng]));
      map.fitBounds(b, { padding: [20, 20] }); return;
    }
    const b = L.latLngBounds(dash.data('adressen').data.map((a) => [a.lat, a.lng]));
    map.fitBounds(b.pad(0.05));
  }

  dash.draw('kaart', (el) => {
    const nodig = ['gemeenten', 'per_postcode', 'clusters', 'adressen', 'pc4_vlakken', 'pc6_vlakken', 'antwoorden'];
    if (nodig.some((id) => dash.data(id).status !== 'ok')) return;
    if (!map) maakKaart(el); else map.invalidateSize();
    tekenVlakken();
    tekenClusters();
    tekenAutos();
    kader();
  });

  dash.draw('legenda', (el) => {
    const g = dash.data('per_postcode');
    if (g.status !== 'ok') { el.textContent = ''; return; }
    el.replaceChildren();
    const ramp = ik.ramp(), max = ik.schaalMax(g.data);
    const a = document.createElement('span'); a.textContent = '0'; el.appendChild(a);
    const bar = document.createElement('i'); bar.style.background = 'linear-gradient(90deg,' + d3.range(0, 1.01, 0.1).map((t) => ramp(Math.pow(t, 2))).join(',') + ')'; el.appendChild(bar);
    const b = document.createElement('span'); b.textContent = ik.nf.format(max) + ' belangstellenden, het hoogste aantal per postcode ' + (ik.niveau() === 'pc6' ? '6' : '4') + (ik.gebied() ? ' in ' + ik.gebied() : ''); el.appendChild(b);
  });

  // ---------- adreszoeker ----------
  window.ikToonAdres = function (doc) {
    const m = /POINT\(([\d.]+) ([\d.]+)\)/.exec(doc.centroide_ll); if (!m) return;
    const lat = +m[2], lng = +m[1];
    laagAdres.clearLayers();
    L.circle([lat, lng], { radius: ik.LOOP_M / ik.OMRIJ, pane: 'adres', color: C.ink, weight: 2, dashArray: '2 6', fill: false, interactive: false }).addTo(laagAdres);
    L.marker([lat, lng], { pane: 'adres', icon: L.divIcon({ className: '', html: '<div class="huis-ic"></div>', iconSize: [22, 22], iconAnchor: [11, 22] }), zIndexOffset: 2000 })
      .bindTooltip(esc(doc.weergavenaam), { direction: 'top', offset: [0, -20] }).addTo(laagAdres);
    map.fitBounds(L.latLng(lat, lng).toBounds(2400), { animate: true });
    // dichtstbijzijnde deelauto's
    const autos = autoLijst().map((x) => ({ ...x, m: afstand(lat, lng, x.lat, x.lng) })).sort((a, b) => a.m - b.m);
    const pos = new Map(dash.data('adressen').data.map((a) => [a.pc6, a]));
    const cl = dash.data('clusters').data.map((c) => { const a = pos.get(c.midden_pc6); return a ? { ...c, m: afstand(lat, lng, a.lat, a.lng) } : null; }).filter(Boolean).sort((a, b) => a.m - b.m)[0];
    return { lat, lng, autos, cluster: cl };
  };
  window.ikAfstand = afstand;
})();
