// Adreszoeker: straat en huisnummer plus plaats, via de PDOK Locatieserver (Kadaster).
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nl = (v) => Number(v).toLocaleString('nl-NL');
  const NAAM = { gw: 'Greenwheels', mw: 'MyWheels', sn: 'SnappCar', ini: 'Bewonersinitiatief' };
  const form = document.getElementById('zoek');
  const uit = document.getElementById('zoek-uit');
  let laatste = null;

  async function zoek(q) {
    const u = 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?fq=type:adres&rows=6&fl=weergavenaam,centroide_ll,gemeentenaam&q=' + encodeURIComponent(q);
    const r = await fetch(u); if (!r.ok) throw new Error('zoeken mislukt');
    return (await r.json()).response.docs;
  }

  function looptijd(m) { return Math.max(1, Math.round(m * 1.41 / 80)); }
  function afst(m) { return m < 1000 ? nl(Math.round(m / 10) * 10) + ' m' : (m / 1000).toLocaleString('nl-NL', { maximumFractionDigits: 1 }) + ' km'; }

  function toon(doc) {
    if (!window.ikToonAdres) return;
    const res = window.ikToonAdres(doc); if (!res) return;
    laatste = doc;
    const zicht = window.ikZicht || {};
    const autos = res.autos.filter((a) => zicht[a.t]);
    const binnen = autos.filter((a) => a.m <= ik.LOOP_M / ik.OMRIJ);
    const top = (binnen.length > 3 ? binnen : autos).slice(0, binnen.length > 3 ? 8 : 3);
    let h = `<p class="adr-kop"><b>${esc(doc.weergavenaam)}</b> · gemeente ${esc(doc.gemeentenaam)}</p>`;
    if (!res.autos.length) h += `<p class="k">De deelauto's worden nog geladen of konden niet worden opgehaald.</p>`;
    else {
      h += `<p class="adr-sam">${binnen.length ? `<b>${nl(binnen.length)}</b> deelauto${binnen.length === 1 ? '' : '’s'} binnen ${nl(ik.LOOP_M)} meter lopen (de stippellijn op de kaart).` : `Geen deelauto binnen ${nl(ik.LOOP_M)} meter lopen. De dichtstbijzijnde staat op ${afst(autos[0] ? autos[0].m : 0)}${autos[0] && autos[0].m > 2500 ? ', te ver om te lopen' : ''}.`}</p>`;
      h += '<ol class="adr-lijst">' + top.map((a) => `<li><span class="adr-sw ${a.t}"></span><span><b>${NAAM[a.t]}</b> · ${esc(a.titel)}<small>${esc(a.model || '')}</small></span><span class="adr-m">${afst(a.m)}${a.m <= 2500 ? `<small>± ${looptijd(a.m)} min lopen</small>` : ''}</span></li>`).join('') + '</ol>';
    }
    const c = res.cluster;
    if (c && c.m <= c.straal) h += `<p class="adr-cl">Dit adres ligt in <b>cluster ${esc(c.cluster)}</b> (${esc(c.kern.replace(/ Gld$/, ''))}): ${nl(c.belangstellend)} buren hebben belangstelling voor een deelauto. <button type="button" class="linkknop" data-cl="${esc(c.cluster)}">Toon dit cluster</button></p>`;
    else if (c && c.m <= 2000) h += `<p class="adr-cl">Dichtstbijzijnd cluster van belangstellenden: <b>${esc(c.cluster)}</b> in ${esc(c.kern.replace(/ Gld$/, ''))}, op ${afst(c.m)}. <button type="button" class="linkknop" data-cl="${esc(c.cluster)}">Toon dit cluster</button></p>`;
    h += `<p class="adr-noot">Afstanden hemelsbreed, looptijd geschat met omrijfactor 1,41 en 4,8 km/u. Het adres gaat alleen naar de zoekdienst van PDOK en wordt niet bewaard.</p>`;
    uit.innerHTML = h; uit.hidden = false;
    const kaart = document.getElementById('map').getBoundingClientRect();
    if (kaart.top > window.innerHeight * 0.75) window.scrollBy({ top: kaart.top - window.innerHeight * 0.45, behavior: 'smooth' });
  }

  uit.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cl]'); if (b) { dash.setParams({ postcode: null, cluster: b.dataset.cl }); return; }
    const k = e.target.closest('[data-i]'); if (k && keuzes) toon(keuzes[+k.dataset.i]);
  });
  let keuzes = null;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const straat = form.straat.value.trim(), plaats = form.plaats.value.trim();
    if (!straat || !plaats) { uit.hidden = false; uit.innerHTML = '<p class="k">Vul straat met huisnummer en plaats in.</p>'; return; }
    uit.hidden = false; uit.innerHTML = '<p class="k">Zoeken…</p>';
    try {
      const docs = await zoek(straat + ' ' + plaats);
      if (!docs.length) { uit.innerHTML = '<p class="k">Geen adres gevonden. Controleer straat, huisnummer en plaats.</p>'; return; }
      const pl = plaats.toLowerCase();
      const passend = docs.filter((d) => d.weergavenaam.toLowerCase().includes(pl));
      const eerste = (passend.length ? passend : docs);
      const nr = (straat.match(/\d+\s*\w?$/) || [''])[0].replace(/\s/g, '').toLowerCase();
      const exact = eerste.find((d) => nr && d.weergavenaam.toLowerCase().replace(/\s/g, '').includes(nr + ','));
      if (exact || eerste.length === 1) { toon(exact || eerste[0]); return; }
      keuzes = eerste;
      uit.innerHTML = '<p class="adr-kop">Bedoel je een van deze adressen?</p><ul class="adr-keus">' + eerste.map((d, i) => `<li><button type="button" class="linkknop" data-i="${i}">${esc(d.weergavenaam)}</button></li>`).join('') + '</ul>';
    } catch (err) {
      uit.innerHTML = '<p class="k">Het zoeken lukte niet. Probeer het later opnieuw.</p>';
    }
  });

  // als lagen aan/uit gaan of de auto's binnenkomen, de lijst bijwerken
  document.addEventListener('ik-autos', () => { if (laatste) toon(laatste); });
  document.addEventListener('ik-lagen', () => { if (laatste) toon(laatste); });
})();
