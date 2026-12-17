// Servidor sin dependencias. Sirve la página y 3 consultas: /api/estado, /api/buscar, /api/parcela.
const http = require('http'), fs = require('fs'), path = require('path');
const { codigo, normSmp } = require('./unidades');
const PORT = process.env.PORT || 3000;
const USIG = 'https://servicios.usig.buenosaires.gob.ar/normalizar/';
const CATASTRO = 'https://epok.buenosaires.gob.ar/catastro/parcela/';
let CUR = null;
try { CUR = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'cur.json'), 'utf8')); console.log('Código Urbanístico cargado:', Object.keys(CUR.d).length, 'parcelas'); }
catch (e) { console.log('Sin data/cur.json: la unidad de edificabilidad no se completará sola.'); }
async function getJSON(url) { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + url); return r.json(); }
const pick = (o, ks) => { for (const k of ks) if (o && o[k] != null && o[k] !== '') return o[k]; };
function unidadDe(smp) {
  const k = normSmp(smp); if (!CUR || !k || CUR.d[k] === undefined) return { raw: null, codigo: null };
  const raw = CUR.unidades[CUR.d[k]]; return { raw, codigo: codigo(raw) };
}
function medidas(p) {
  const n = v => (v == null ? undefined : +String(v).replace(',', '.'));
  return { frente: n(pick(p, ['frente', 'frente_parcela', 'frente_total'])), fondo: n(pick(p, ['fondo', 'fondo_parcela'])), superficie: n(pick(p, ['superficie_total', 'superficie', 'sup_total'])) };
}
async function api(u, res) {
  const q = u.searchParams, send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
  try {
    if (u.pathname === '/api/estado') return send(200, { parcelasConUnidad: CUR ? Object.keys(CUR.d).length : 0, unidades: CUR ? CUR.unidades.map(x => ({ raw: x, codigo: codigo(x) })) : [], fecha: CUR && CUR.fecha });
    if (u.pathname === '/api/buscar') {
      const t = (q.get('q') || '').trim(); if (t.length < 3) return send(200, { resultados: [] });
      if (normSmp(t)) return send(200, { tipo: 'smp', smp: normSmp(t) });
      const d = await getJSON(`${USIG}?direccion=${encodeURIComponent(t)}&geocodificar=true&maxOptions=6`);
      return send(200, { tipo: 'direccion', resultados: (d.direccionesNormalizadas || []).map(x => ({ direccion: x.direccion, calle: x.cod_calle, altura: x.altura })) });
    }
    if (u.pathname === '/api/parcela') {
      let smp = normSmp(q.get('smp')), cat = null, aviso = null;
      try {
        if (smp) cat = await getJSON(`${CATASTRO}?smp=${encodeURIComponent(smp)}`);
        else { cat = await getJSON(`${CATASTRO}?codigo_calle=${encodeURIComponent(q.get('calle'))}&altura=${encodeURIComponent(q.get('altura'))}`); smp = normSmp(cat && cat.smp); }
      } catch (e) { aviso = 'Catastro: ' + e.message; }
      if (!smp) return send(502, { error: aviso || 'No pude determinar el SMP de esa dirección.' });
      const un = unidadDe(smp);
      return send(200, { smp, unidadRaw: un.raw, unidadCodigo: un.codigo, medidas: cat ? medidas(cat) : {}, aviso, catastro: cat });
    }
    send(404, { error: 'No existe' });
  } catch (e) { send(502, { error: e.message }); }
}
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) return api(u, res);
  fs.readFile(path.join(__dirname, 'index.html'), (e, b) => { if (e) { res.writeHead(404); return res.end('No encontré index.html'); } res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(b); });
}).listen(PORT, () => console.log('Listo en el puerto', PORT));
