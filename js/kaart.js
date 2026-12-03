  window.ik = {
    KANSRIJK: 15, WARM: 5, LOOP_M: 800, IDEAAL_M: 400, OMRIJ: 1.41,
    GEMEENTEN: ['Overbetuwe', 'Wijchen', 'Druten', 'Beuningen', 'Mook en Middelaar', 'Doesburg', 'Westervoort', 'Duiven'],
    nf: new Intl.NumberFormat('nl-NL'),
    rf: new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    niveau: () => dash.params().niveau || 'pc4',
    gebied: () => dash.params().gebied || null,
    resolve(c, host) {
      const s = document.createElement('span');
      s.style.color = c; host.appendChild(s);
      const v = getComputedStyle(s).color; s.remove(); return v;
    },
    ontwar(sel) {
      const geplaatst = [];
      sel.each(function () {
        if (this.getAttribute('display') === 'none') return;
        const b = this.getBBox();
        const raakt = geplaatst.some((p) => b.x < p.x + p.width && p.x < b.x + b.width && b.y < p.y + p.height && p.y < b.y + b.height);
        if (raakt) this.setAttribute('display', 'none'); else geplaatst.push(b);
      });
    },
    schaalMax(rows) {
      const niv = dash.params().niveau || 'pc4', geb = dash.params().gebied || null;
      return Math.max(1, d3.max(rows.filter((r) => r.niveau === niv && (!geb || r.gemeente === geb)), (r) => r.belangstellend) || 0);
    },
    toon(pc) { return pc && pc.length === 6 ? pc.slice(0, 4) + ' ' + pc.slice(4) : pc; },
    tip(tip, el, e, lines) {
      tip.replaceChildren();
      lines.forEach((t, i) => { const x = document.createElement('div'); if (i === 0) x.className = 't'; x.textContent = t; tip.appendChild(x); });
      tip.hidden = false;
      const box = el.getBoundingClientRect();
      let lx = e.clientX - box.left + 12, ly = e.clientY - box.top + 12;
      if (lx + tip.offsetWidth > box.width) lx = e.clientX - box.left - tip.offsetWidth - 12;
      if (ly + tip.offsetHeight > box.height) ly = e.clientY - box.top - tip.offsetHeight - 12;
      tip.style.left = Math.max(0, lx) + 'px'; tip.style.top = Math.max(0, ly) + 'px';
    },
  };

  dash.calc('per_postcode', {
    inputs: ['antwoorden', 'adressen'],
    fn: (antwoorden, adressen) => {
      const out = [];
      for (const niveau of ['pc4', 'pc6']) {
        const key = (d) => String(d[niveau]);
        const resp = d3.group(antwoorden, (d) => String(niveau === 'pc6' ? d.v2_postcode : d.pc4));
        for (const [postcode, v] of d3.groups(adressen, key)) {
          const a = resp.get(postcode) || [];
          const meest = (k) => d3.greatest(d3.rollups(v, (w) => d3.sum(w, (d) => +d.adressen), (d) => d[k]), (d) => d[1])[0];
          out.push({
            niveau, postcode, gemeente: meest('gemeente'), woonplaats: meest('woonplaats'),
            adressen: d3.sum(v, (d) => +d.adressen), respondenten: a.length,
            belangstellend: a.filter((d) => d.v6_gebruiken.startsWith('Ja')).length,
            ja_zeker: a.filter((d) => d.v6_gebruiken === 'Ja, zeker').length,
            kartrekkers: a.filter((d) => d.v12_rol === 'Ja, ik wil graag meehelpen bij het opzetten').length,
          });
        }
      }
      return out;
    },
  });

  // Clusters: steeds het punt met de meeste belangstellenden binnen 800 m lopen
  // (circa 565 m hemelsbreed bij omrijfactor 1,41) wordt een cluster; die huishoudens
  // tellen daarna niet meer mee. Vanaf 5 huishoudens; 15 of meer is kansrijk.
  dash.calc('clusters', {
    inputs: ['antwoorden', 'adressen'],
    fn: (antwoorden, adressen) => {
      const R = 800 / 1.41;
      const pos = new Map(adressen.map((a) => [a.pc6, a]));
      let open = antwoorden.filter((d) => d.v6_gebruiken.startsWith('Ja') && pos.has(d.v2_postcode)).map((d) => ({ ...d, x: +pos.get(d.v2_postcode).x, y: +pos.get(d.v2_postcode).y }));
      const out = [];
      while (open.length) {
        const binnen = (p) => open.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) <= R);
        const midden = d3.greatest(open, (p) => binnen(p).length);
        const leden = binnen(midden);
        if (leden.length < 5) break;
        out.push({
          cluster: 'C' + (out.length + 1), gemeente: midden.v1_gemeente, kern: midden.woonplaats, midden_pc6: midden.v2_postcode,
          x: midden.x, y: midden.y, straal: R,
          belangstellend: leden.length,
          ja_zeker: leden.filter((d) => d.v6_gebruiken === 'Ja, zeker').length,
          kartrekkers: leden.filter((d) => d.v12_rol === 'Ja, ik wil graag meehelpen bij het opzetten').length,
          komen: leden.filter((d) => d.v13_bijeenkomst === 'Ja').length,
          misschien: leden.filter((d) => d.v13_bijeenkomst === 'Misschien').length,
          status: leden.length >= 15 ? 'Kansrijk' : 'Warm houden',
          leden: leden.map((d) => d.respondent),
        });
        const ids = new Set(leden.map((d) => d.respondent));
        open = open.filter((d) => !ids.has(d.respondent));
      }
      return out;
    },
  });

  dash.calc('opkomst_kern', {
    inputs: ['antwoorden'],
    fn: (antwoorden) => {
      const bel = antwoorden.filter((d) => d.v6_gebruiken.startsWith('Ja'));
      const tel = (v) => ({
        belangstellend: v.length,
        komen: v.filter((d) => d.v13_bijeenkomst === 'Ja').length,
        misschien: v.filter((d) => d.v13_bijeenkomst === 'Misschien').length,
        kartrekkers: v.filter((d) => d.v12_rol === 'Ja, ik wil graag meehelpen bij het opzetten').length,
      });
      const out = [];
      for (const [gemeente, v] of d3.groups(bel, (d) => d.v1_gemeente)) {
        out.push({ gemeente, kern: gemeente + ' totaal', totaal: true, ...tel(v) });
        for (const [kern, w] of d3.groups(v, (d) => d.woonplaats)) out.push({ gemeente, kern: kern.replace(/ Gld$/, ''), totaal: false, ...tel(w) });
      }
      return out;
    },
  });

  dash.calc('totaal', {
    inputs: ['antwoorden', 'clusters'],
    fn: (antwoorden, clusters) => ['Alle', ...new Set(antwoorden.map((d) => d.v1_gemeente))].map((gebied) => {
      const a = gebied === 'Alle' ? antwoorden : antwoorden.filter((d) => d.v1_gemeente === gebied);
      const c = gebied === 'Alle' ? clusters : clusters.filter((d) => d.gemeente === gebied);
      const top = c[0] || {};
      return {
        gebied, respondenten: a.length,
        belangstellend: a.filter((d) => d.v6_gebruiken.startsWith('Ja')).length,
        kartrekkers: a.filter((d) => d.v12_rol === 'Ja, ik wil graag meehelpen bij het opzetten').length,
        kansrijk: c.filter((d) => d.status === 'Kansrijk').length,
        warm: c.filter((d) => d.status === 'Warm houden').length,
        top_kern: top.kern ?? null, top_belangstellend: top.belangstellend ?? 0, top_kartrekkers: top.kartrekkers ?? 0, top_komen: top.komen ?? 0,
      };
    }),
  });

  document.querySelectorAll('.ik-toggle button[data-niveau]').forEach((b) => b.addEventListener('click', () => dash.setParams({ niveau: b.dataset.niveau, postcode: null })));
  document.querySelectorAll('.ik-select').forEach((sel) => sel.addEventListener('change', () => dash.setParams({ gebied: sel.value || null, postcode: null, cluster: null })));
  document.querySelectorAll('.ik-picked').forEach((b) => b.addEventListener('click', () => dash.setParams({ postcode: null, cluster: null })));
  dash.onData(() => {
    const niv = ik.niveau(), geb = ik.gebied() || '';
    document.querySelectorAll('.ik-toggle button[data-niveau]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.niveau === niv)));
    document.querySelectorAll('.ik-select').forEach((sel) => { if (sel !== document.activeElement) sel.value = geb; });
    document.querySelectorAll('.ik-picked').forEach((b) => { b.hidden = !dash.params().postcode && !dash.params().cluster; });
    document.querySelectorAll('#huishoudens').forEach((b) => { b.hidden = !dash.params().cluster; });
  });

  const tot = (field, fmt) => (el) => {
    const g = dash.data('totaal');
    const key = ik.gebied() || 'Alle';
    const row = g.status === 'ok' ? g.data.find((r) => r.gebied === key) : null;
    el.textContent = row && row[field] != null ? fmt(row[field]) : '—';
  };
  const n = (v) => ik.nf.format(v);
  dash.draw('gebied-naam', (el) => { el.textContent = ik.gebied() || 'de acht gemeenten'; });
  dash.draw('top-kern', tot('top_kern', (v) => v.replace(/ Gld$/, '')));
  dash.draw('top-bel', tot('top_belangstellend', n));
  dash.draw('top-kar', tot('top_kartrekkers', n));
  dash.draw('top-kans', tot('kansrijk', n));
  dash.draw('top-komen', tot('top_komen', n));
  dash.draw('kpi-resp', tot('respondenten', n));
  dash.draw('kpi-bel', tot('belangstellend', n));
  dash.draw('kpi-kar', tot('kartrekkers', n));
  dash.draw('kpi-kans', tot('kansrijk', n));
  dash.draw('kpi-warm', tot('warm', n));
  dash.draw('regel', (el) => { el.textContent = n(ik.KANSRIJK) + ' of meer belangstellende huishoudens binnen ' + n(ik.LOOP_M) + ' meter lopen (circa ' + n(Math.round(ik.LOOP_M / ik.OMRIJ / 5) * 5) + ' m hemelsbreed) van één standplaats is kansrijk, ' + n(ik.WARM) + ' tot ' + n(ik.KANSRIJK) + ' warm houden. Het procesvoorstel rekent op ' + n(ik.IDEAAL_M) + ' tot ' + n(ik.LOOP_M) + ' meter'; });
  dash.draw('picked', (el) => { const p = dash.params(); el.textContent = p.cluster ? 'Cluster ' + p.cluster : p.postcode ? ik.toon(p.postcode) : '—'; });
  dash.draw('scope', (el) => { const p = dash.params(); el.textContent = p.cluster ? 'cluster ' + p.cluster : p.postcode ? 'postcode ' + ik.toon(p.postcode) : (ik.gebied() || 'alle acht gemeenten'); });

  window.ik.ramp = () => d3.interpolateRgbBasis(['#eaf2fb', '#a9cbe8', '#4f8fcc', '#1c5a9e', '#0b2f5c']);

  dash.draw('tabel', (tb) => {
    const g = dash.data('clusters');
    tb.replaceChildren();
    if (g.status !== 'ok') return;
    const sel = dash.params().cluster, geb = ik.gebied();
    const cls = { 'Kansrijk': 'k', 'Warm houden': 'w' };
    for (const c of g.data.filter((c) => !geb || c.gemeente === geb)) {
      const tr = document.createElement('tr');
      if (c.cluster === sel) tr.className = 'sel';
      [c.cluster, c.kern.replace(/ Gld$/, ''), ik.nf.format(c.belangstellend), ik.nf.format(c.ja_zeker), ik.nf.format(c.kartrekkers), ik.nf.format(c.komen)].forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = v; if (i > 1) td.className = 'n'; tr.appendChild(td);
      });
      const td = document.createElement('td'); const sp = document.createElement('span'); sp.className = 'ik-status ' + cls[c.status]; sp.textContent = c.status; td.appendChild(sp); tr.appendChild(td);
      tr.addEventListener('click', () => { dash.setParams({ postcode: null, cluster: sel === c.cluster ? null : c.cluster }); document.getElementById('map').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      tb.appendChild(tr);
    }
  });

  dash.draw('opkomst', (tb) => {
    const g = dash.data('opkomst_kern');
    tb.replaceChildren();
    if (g.status !== 'ok') return;
    const geb = ik.gebied();
    const rows = g.data.filter((r) => !geb || r.gemeente === geb);
    const groepen = d3.groups(rows, (r) => r.gemeente).sort((a, b) => b[1][0].komen - a[1][0].komen);
    for (const [, v] of groepen) {
      const t = v.find((r) => r.totaal);
      const kernen = v.filter((r) => r !== t).sort((a, b) => b.komen - a.komen || b.belangstellend - a.belangstellend);
      for (const r of [t, ...kernen]) {
        const tr = document.createElement('tr');
        if (r === t) tr.className = 'tot';
        [r.kern, ik.nf.format(r.belangstellend), ik.nf.format(r.komen), ik.nf.format(r.misschien), ik.nf.format(r.kartrekkers)].forEach((x, i) => {
          const td = document.createElement('td'); td.textContent = x; if (i > 0) td.className = 'n'; if (i === 0 && r !== t) td.style.paddingLeft = '1rem'; tr.appendChild(td);
        });
        tb.appendChild(tr);
      }
    }
  });

  dash.draw('vragen', (el) => {
    const g = dash.data('antwoorden');
    if (g.status !== 'ok') { el.textContent = ''; return; }
    el.replaceChildren();
    const p = dash.params().postcode, c = dash.params().cluster, geb = ik.gebied();
    const cd = dash.data('clusters');
    const ids = c && cd.status === 'ok' ? new Set((cd.data.find((x) => x.cluster === c) || { leden: [] }).leden) : null;
    const rows = ids ? g.data.filter((d) => ids.has(d.respondent))
      : p ? g.data.filter((d) => (p.length === 4 ? String(d.pc4) : d.v2_postcode) === p)
      : geb ? g.data.filter((d) => d.v1_gemeente === geb) : g.data;
    const vragen = [
      ['v6_gebruiken', '6. Zou je gebruik willen maken van een deelauto in je buurt?', ['Ja, zeker', 'Ja, misschien, ik wil er meer over weten', 'Nee'], false],
      ['v12_rol', '12. Zou je zelf iets willen betekenen bij het opzetten?', ['Ja, ik wil graag meehelpen bij het opzetten', 'Ja, ik wil meedenken, maar niet trekken', 'Nee, ik wil er alleen gebruik van maken', 'Nee'], false],
      ['v13_bijeenkomst', '13. Als er een bijeenkomst komt, ga je daar naartoe?', ['Ja', 'Misschien', 'Nee'], false],
      ['v10_vorm', '10. Welke vorm spreekt je het meest aan?', ['Een auto die samen met buurtgenoten wordt beheerd', 'Een auto van een aanbieder op een vaste plek in de buurt', "Het delen van auto's die buurtgenoten al bezitten", 'Maakt mij niet uit, als het goed geregeld is'], false],
      ['v11_bepalend', '11. Wat is bepalend om mee te doen? (meer antwoorden mogelijk)', ['de kosten per maand', 'de loopafstand tot de auto', 'de zekerheid dat hij vrij is als ik hem nodig heb', 'wie het beheert en of afspraken worden nagekomen', 'het type auto', 'dat ik het ook zonder app kan gebruiken', 'iets anders, namelijk'], true],
      ['v7_betekenis', '7. Wat zou een deelauto voor je huishouden betekenen? (meer antwoorden mogelijk)', ['ik zou geen tweede auto hoeven aanschaffen', 'ik zou onze tweede auto kunnen wegdoen', 'ik zou onze enige auto kunnen wegdoen', 'ik zou hem naast onze eigen auto gebruiken, als extra auto', 'ik zou een auto kunnen gebruiken zonder er een te bezitten', 'ik weet het nog niet'], true],
      ['v8_frequentie', '8. Hoe vaak denk je een deelauto te gebruiken?', ['Minder dan een keer per jaar', 'Een tot elf keer per jaar', 'Eén tot drie keer per maand', 'Eén keer per week of vaker'], false],
      ['v9_duur', '9. Hoe lang duurt zo’n rit meestal?', ['Korter dan een uur', 'Eén tot vier uur', 'Een dagdeel', 'Een hele dag', 'Meerdere dagen'], false],
    ];
    const W = el.clientWidth || 360, fg = ik.resolve('var(--color-fg)', el), muted = ik.resolve('var(--color-fg-muted)', el);
    for (const [veld, titel, opties, meer] of vragen) {
      const blok = document.createElement('div'); blok.className = 'ik-q';
      const h = document.createElement('h3'); h.textContent = titel; blok.appendChild(h); el.appendChild(blok);
      const telling = opties.map((o) => ({ o, n: rows.filter((d) => (meer ? String(d[veld] || '').split('; ').includes(o) : d[veld] === o)).length }));
      const rij = 30, H = telling.length * rij;
      const svg = d3.select(blok).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`);
      const probe = svg.append('text').attr('font-size', 11);
      probe.text(n(d3.max(telling, (t) => t.n) || 0)); const vw = probe.node().getComputedTextLength() + 10; probe.remove();
      const x = d3.scaleLinear([0, d3.max(telling, (t) => t.n) || 1], [0, Math.max(10, W - vw)]);
      const gs = svg.selectAll('g').data(telling).join('g').attr('transform', (t, i) => `translate(0,${i * rij})`);
      gs.append('text').attr('x', 0).attr('y', 11).attr('font-size', 11).attr('fill', fg).text((t) => t.o)
        .each(function () { let t = this.textContent; while (this.getComputedTextLength() > W && t.length > 4) { t = t.slice(0, -2); this.textContent = t + '…'; } });
      gs.append('rect').attr('x', 0).attr('y', 15).attr('height', 10).attr('rx', 3).attr('width', (t) => x(t.n)).style('fill', dash.colors[0]);
      gs.append('text').attr('x', (t) => x(t.n) + 5).attr('y', 20).attr('dy', '.35em').attr('font-size', 11).attr('fill', muted).text((t) => n(t.n));
    }
  });
