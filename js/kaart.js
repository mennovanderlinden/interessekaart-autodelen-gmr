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

  dash.draw('kaart', (el) => {
    const pv = dash.data('pc4_vlakken'), p6v = dash.data('pc6_vlakken'), gv = dash.data('gemeenten'), pp = dash.data('per_postcode'), cl = dash.data('clusters'), ad = dash.data('adressen'), an = dash.data('antwoorden');
    if ([pv, p6v, gv, pp, cl, ad, an].some((x) => x.status !== 'ok')) { el.textContent = 'Kaart laden…'; return; }
    el.replaceChildren();
    const niv = ik.niveau(), geb = ik.gebied(), picked = dash.params().postcode, selC = dash.params().cluster;
    const info = new Map(pp.data.map((r) => [r.niveau + r.postcode, r]));
    const vlakken = pv.data, doet = new Set(ik.GEMEENTEN);
    const bron = geb ? vlakken.filter((v) => v.gemeente === geb) : gv.data.filter((g) => g.deelname);
    const nums = (p) => p.match(/-?\d+/g).map(Number);
    let xs = [], ys = [];
    for (const b of bron) { const v = nums(b.pad); for (let i = 0; i < v.length; i += 2) { xs.push(v[i]); ys.push(v[i + 1]); } }
    const pad = geb ? 600 : 1500;
    let x0 = d3.min(xs) - pad, x1 = d3.max(xs) + pad, y0 = d3.min(ys) - pad, y1 = d3.max(ys) + pad;
    const gekozen = selC ? cl.data.find((c) => c.cluster === selC) : null;
    if (gekozen) {
      const m = gekozen.straal * 1.9, bw = el.clientWidth || 600, bh = Math.max(bw * 0.6, 320);
      const half = Math.max(m, m * (bw / bh));
      x0 = gekozen.x - half; x1 = gekozen.x + half; y0 = -gekozen.y - m; y1 = -gekozen.y + m;
    }
    const W = x1 - x0, H = y1 - y0, px = (el.clientWidth || 600) / W;
    const ramp = ik.ramp();
    const color = d3.scaleSequentialSqrt(ramp).domain([0, ik.schaalMax(pp.data)]).clamp(true);
    const panel = ik.resolve('var(--color-panel)', el), fg = ik.resolve('var(--color-fg)', el);
    const muted = ik.resolve('var(--color-fg-muted)', el), vlak = ik.resolve('var(--color-border-line)', el);
    const okC = ik.resolve('var(--color-ok)', el), warmC = ik.resolve('var(--color-warn)', el);

    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `${x0} ${y0} ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Kaart van de GMR met belangstellenden per postcode en clusters op loopafstand');
    const tip = document.createElement('div'); tip.className = 'ik-tip'; tip.hidden = true;

    // postcode 4-vlakken
    svg.append('g').selectAll('path').data(vlakken).join('path')
      .attr('class', (v) => (v.deelname ? 'hx' : null)).attr('d', (v) => v.pad).attr('fill-rule', 'evenodd')
      .attr('fill', (v) => {
        if (!v.deelname) return vlak;
        if (niv === 'pc6') return ramp(0.04);
        const r = info.get('pc4' + v.pc4); return color(r ? r.belangstellend : 0);
      })
      .attr('fill-opacity', (v) => (!v.deelname ? 0.45 : selC ? 0.3 : picked && niv === 'pc4' && v.pc4 !== picked ? 0.35 : 1))
      .attr('stroke', panel).attr('stroke-width', 1).attr('vector-effect', 'non-scaling-stroke')
      .on('click', (e, v) => { if (v.deelname && niv === 'pc4') dash.setParams({ cluster: null, postcode: picked === v.pc4 ? null : v.pc4 }); })
      .on('pointermove', (e, v) => {
        const r = info.get('pc4' + v.pc4);
        ik.tip(tip, el, e, v.deelname && r ? [v.pc4 + ' · ' + r.woonplaats, ik.nf.format(r.belangstellend) + ' belangstellenden in deze postcode', ik.nf.format(r.ja_zeker) + ' ja zeker, ' + ik.nf.format(r.kartrekkers) + ' kartrekkers'] : [v.pc4 + ' · ' + v.gemeente, doet.has(v.gemeente) ? 'Geen reacties' : 'Doet (nog) niet mee']);
      })
      .on('pointerleave', () => { tip.hidden = true; });

    // gemeentegrenzen
    svg.append('g').attr('pointer-events', 'none').selectAll('path').data(gv.data).join('path')
      .attr('d', (g) => g.pad).attr('fill', 'none').attr('stroke', (g) => (g.deelname ? fg : muted))
      .attr('stroke-width', (g) => (g.deelname ? 1.5 : 0.75)).attr('stroke-opacity', 0.7).attr('vector-effect', 'non-scaling-stroke');

    // postcode 6-vlakken, met stippen voor postcodes zonder CBS-vlak
    if (niv === 'pc6') {
      const pos = new Map(ad.data.map((a) => [a.pc6, a]));
      const zes = p6v.data.filter((v) => { const a = pos.get(v.pc6); return a && (!geb || a.gemeente === geb); });
      const tip6 = (e, pc) => {
        const r = info.get('pc6' + pc), a = pos.get(pc);
        ik.tip(tip, el, e, r && r.belangstellend ? [ik.toon(pc) + ' · ' + r.woonplaats, ik.nf.format(r.belangstellend) + ' belangstellenden in deze postcode', ik.nf.format(r.ja_zeker) + ' ja zeker, ' + ik.nf.format(r.kartrekkers) + ' kartrekkers'] : [ik.toon(pc) + ' · ' + (a ? a.woonplaats : ''), 'Geen belangstellenden']);
      };
      svg.append('g').selectAll('path').data(zes).join('path').attr('class', 'hx')
        .attr('d', (v) => v.pad).attr('fill-rule', 'evenodd')
        .attr('fill', (v) => { const r = info.get('pc6' + v.pc6); return color(r ? r.belangstellend : 0); })
        .attr('opacity', (v) => (picked && v.pc6 !== picked ? 0.35 : 1))
        .attr('stroke', panel).attr('stroke-width', 0.4).attr('vector-effect', 'non-scaling-stroke')
        .on('click', (e, v) => dash.setParams({ cluster: null, postcode: picked === v.pc6 ? null : v.pc6 }))
        .on('pointermove', (e, v) => tip6(e, v.pc6))
        .on('pointerleave', () => { tip.hidden = true; });
      const metVlak = new Set(p6v.data.map((v) => v.pc6));
      const stip = pp.data.filter((r) => r.niveau === 'pc6' && r.belangstellend > 0 && !metVlak.has(r.postcode) && pos.has(r.postcode) && (!geb || r.gemeente === geb));
      svg.append('g').selectAll('circle').data(stip).join('circle').attr('class', 'hx')
        .attr('cx', (r) => +pos.get(r.postcode).x).attr('cy', (r) => -pos.get(r.postcode).y).attr('r', 4 / px)
        .attr('fill', (r) => color(r.belangstellend)).attr('stroke', fg).attr('stroke-width', 0.75).attr('vector-effect', 'non-scaling-stroke')
        .on('click', (e, r) => dash.setParams({ cluster: null, postcode: picked === r.postcode ? null : r.postcode }))
        .on('pointermove', (e, r) => tip6(e, r.postcode))
        .on('pointerleave', () => { tip.hidden = true; });
      if (picked) {
        svg.append('g').attr('pointer-events', 'none').selectAll('path').data(zes.filter((v) => v.pc6 === picked)).join('path')
          .attr('d', (v) => v.pad).attr('fill', 'none').attr('stroke', fg).attr('stroke-width', 2.5).attr('vector-effect', 'non-scaling-stroke');
      }
    } else if (picked) {
      svg.append('g').attr('pointer-events', 'none').selectAll('path').data(vlakken.filter((v) => v.pc4 === picked)).join('path')
        .attr('d', (v) => v.pad).attr('fill', 'none').attr('stroke', fg).attr('stroke-width', 2.5).attr('vector-effect', 'non-scaling-stroke');
    }

    // clusters op loopafstand
    const kleur = (c) => (c.status === 'Kansrijk' ? okC : warmC);
    const cg = svg.append('g').selectAll('g').data(cl.data).join('g').attr('transform', (c) => `translate(${c.x},${-c.y})`).style('cursor', 'pointer')
      .on('click', (e, c) => { e.stopPropagation(); dash.setParams({ postcode: null, cluster: selC === c.cluster ? null : c.cluster }); })
      .on('pointermove', (e, c) => ik.tip(tip, el, e, ['Cluster ' + c.cluster + ' · ' + c.kern.replace(/ Gld$/, '') + ' (' + c.gemeente + ')', ik.nf.format(c.belangstellend) + ' belangstellende huishoudens op loopafstand', ik.nf.format(c.ja_zeker) + ' ja zeker, ' + ik.nf.format(c.kartrekkers) + ' kartrekkers', ik.nf.format(c.komen) + ' komen naar een bijeenkomst, ' + ik.nf.format(c.misschien) + ' misschien', c.status]))
      .on('pointerleave', () => { tip.hidden = true; });
    cg.append('circle').attr('r', (c) => c.straal)
      .attr('fill', kleur).attr('fill-opacity', (c) => (selC && selC !== c.cluster ? 0.05 : 0.2))
      .attr('stroke', kleur).attr('stroke-width', (c) => (selC === c.cluster ? 3 : 1.75)).attr('vector-effect', 'non-scaling-stroke')
      .attr('stroke-dasharray', (c) => (c.status === 'Kansrijk' ? null : '4 3'));
    const kr = Math.min(13 / px, 600);
    const bx = (c) => c.x, by = (c) => -c.y - (c.cluster === selC ? c.straal : 0);
    const tel = svg.append('g').attr('pointer-events', 'none').selectAll('g').data(cl.data).join('g');
    tel.append('circle').attr('cx', bx).attr('cy', by).attr('r', kr).attr('fill', kleur).attr('stroke', panel).attr('stroke-width', 1.5).attr('vector-effect', 'non-scaling-stroke');
    tel.append('text').attr('x', bx).attr('y', by).attr('text-anchor', 'middle').attr('dy', '.35em').attr('font-size', kr * 1.05).attr('font-weight', 700)
      .attr('font-family', 'var(--font-sans)').attr('fill', panel).text((c) => ik.nf.format(c.belangstellend));

    // huishoudens van het gekozen cluster
    if (gekozen) {
      const pos = new Map(ad.data.map((a) => [a.pc6, a]));
      const leden = new Set(gekozen.leden);
      const huis = an.data.filter((d) => leden.has(d.respondent) && pos.has(d.v2_postcode));
      const perPc = d3.group(huis, (d) => d.v2_postcode);
      const stip = [];
      for (const [pc, v] of perPc) {
        const a = pos.get(pc), ring = v.length > 1 ? 9 / px : 0;
        v.forEach((d, i) => { const h = (2 * Math.PI * i) / v.length; stip.push({ d, x: +a.x + ring * Math.cos(h), y: -a.y + ring * Math.sin(h) }); });
      }
      const kleurHuis = (d) => (d.v13_bijeenkomst === 'Ja' ? okC : d.v13_bijeenkomst === 'Misschien' ? warmC : muted);
      const isKar = (d) => d.v12_rol === 'Ja, ik wil graag meehelpen bij het opzetten';
      svg.append('g').attr('pointer-events', 'none').selectAll('line').data(stip).join('line')
        .attr('x1', gekozen.x).attr('y1', -gekozen.y).attr('x2', (p) => p.x).attr('y2', (p) => p.y)
        .attr('stroke', muted).attr('stroke-opacity', 0.35).attr('stroke-width', 0.75).attr('vector-effect', 'non-scaling-stroke');
      svg.append('g').selectAll('circle').data(stip).join('circle')
        .attr('cx', (p) => p.x).attr('cy', (p) => p.y).attr('r', (p) => (isKar(p.d) ? 5.5 : 4.5) / px)
        .attr('fill', (p) => kleurHuis(p.d)).attr('stroke', (p) => (isKar(p.d) ? fg : panel)).attr('stroke-width', (p) => (isKar(p.d) ? 2 : 1)).attr('vector-effect', 'non-scaling-stroke')
        .on('pointermove', (e, p) => ik.tip(tip, el, e, [ik.toon(p.d.v2_postcode) + ' · ' + p.d.woonplaats.replace(/ Gld$/, ''), 'Deelauto gebruiken: ' + p.d.v6_gebruiken, 'Rol: ' + p.d.v12_rol, 'Bijeenkomst: ' + p.d.v13_bijeenkomst]))
        .on('pointerleave', () => { tip.hidden = true; });
      svg.append('circle').attr('pointer-events', 'none').attr('cx', gekozen.x).attr('cy', -gekozen.y).attr('r', 3 / px).attr('fill', fg);
    }

    // namen
    const namen = geb
      ? d3.rollups(ad.data.filter((a) => a.gemeente === geb), (v) => ({ x: d3.sum(v, (a) => a.x * a.adressen) / d3.sum(v, (a) => a.adressen), y: d3.sum(v, (a) => a.y * a.adressen) / d3.sum(v, (a) => a.adressen), n: d3.sum(v, (a) => a.adressen) }), (a) => a.woonplaats)
        .filter(([, k]) => k.n >= 100).map(([naam, k]) => ({ naam: naam.replace(/ Gld$/, ''), x: k.x, y: -k.y + 450 }))
      : gv.data.slice().sort((a, b) => b.deelname - a.deelname).map((g) => ({ naam: g.gemeente, x: g.lx, y: -g.ly, sterk: g.deelname }));
    const lt = svg.append('g').attr('pointer-events', 'none').selectAll('text').data(namen).join('text')
      .attr('x', (k) => k.x).attr('y', (k) => k.y).attr('text-anchor', 'middle').attr('dy', '.35em')
      .attr('font-size', (geb ? 12 : 11) / px).attr('font-weight', (k) => (k.sterk || geb ? 600 : 400)).attr('font-family', 'var(--font-sans)')
      .attr('fill', (k) => (k.sterk || geb ? fg : muted)).attr('stroke', panel).attr('stroke-width', 3 / px).attr('paint-order', 'stroke')
      .text((k) => k.naam);
    const binnen = function () { const b = this.getBBox(); if (b.x < x0 || b.y < y0 || b.x + b.width > x1 || b.y + b.height > y1) this.setAttribute('display', 'none'); };
    lt.each(binnen);
    tel.each(binnen);
    ik.ontwar(tel);
    ik.ontwar(lt);
    el.appendChild(tip);
  });

  dash.draw('legenda', (el) => {
    const g = dash.data('per_postcode');
    if (g.status !== 'ok') { el.textContent = ''; return; }
    el.replaceChildren();
    const ramp = ik.ramp(), max = ik.schaalMax(g.data);
    const a = document.createElement('span'); a.textContent = '0'; el.appendChild(a);
    const bar = document.createElement('i'); bar.style.background = 'linear-gradient(90deg,' + d3.range(0, 1.01, 0.1).map((t) => ramp(t)).join(',') + ')'; el.appendChild(bar);
    const b = document.createElement('span'); b.textContent = ik.nf.format(max) + ' belangstellenden, het hoogste aantal per postcode ' + (ik.niveau() === 'pc6' ? '6' : '4') + (ik.gebied() ? ' in ' + ik.gebied() : ''); el.appendChild(b);
  });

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
      tr.addEventListener('click', () => { dash.setParams({ postcode: null, cluster: sel === c.cluster ? null : c.cluster }); document.getElementById('kaart').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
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
