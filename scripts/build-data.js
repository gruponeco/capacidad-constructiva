// Descarga el Código Urbanístico por parcela de BA Data y arma data/cur.json (SMP -> unidad de edificabilidad).
// Si algo falla, avisa en el log y sigue (el servidor arranca igual, sin búsqueda automática de unidad).
const fs = require('fs'), path = require('path'), { Readable } = require('stream');
const { codigo, normSmp } = require('../unidades');
const OUT = path.join(__dirname, '../data', 'cur.json');
async function resolverUrl() {
  if (process.env.CUR_CSV_URL) return process.env.CUR_CSV_URL;
  const r = await fetch('https://data.buenosaires.gob.ar/api/3/action/package_show?id=codigo-urbanistico', { signal: AbortSignal.timeout(30000) });
  const j = await r.json();
  const rs = (j.result.resources || []).filter(x => /csv/i.test(x.format || '') || /\.csv/i.test(x.url || ''));
  console.log('Recursos CSV encontrados:', rs.map(x => `${x.name} | ${x.url} | ${x.last_modified}`));
  if (!rs.length) throw new Error('No hay recurso CSV en el dataset codigo-urbanistico');
  rs.sort((a, b) => String(b.last_modified || '').localeCompare(String(a.last_modified || '')));
  return rs[0].url;
}
async function leerFilas(stream, fila) {
  let campo = '', row = [], q = false, delim = null, primero = true;
  const fin = () => { row.push(campo); campo = ''; };
  for await (let chunk of stream) {
    if (primero) { chunk = chunk.replace(/^\uFEFF/, ''); const h = chunk.slice(0, 3000); delim = (h.split(';').length > h.split(',').length) ? ';' : ','; primero = false; }
    for (let i = 0; i < chunk.length; i++) {
      const c = chunk[i];
      if (q) { if (c === '"') { if (chunk[i + 1] === '"') { campo += '"'; i++; } else q = false; } else campo += c; }
      else if (c === '"') q = true;
      else if (c === delim) fin();
      else if (c === '\n') { fin(); fila(row); row = []; }
      else if (c !== '\r') campo += c;
    }
  }
  if (campo || row.length) { fin(); fila(row); }
}
(async () => {
  try {
    let stream;
    if (process.env.CUR_CSV_FILE) { stream = fs.createReadStream(process.env.CUR_CSV_FILE, 'utf8'); }
    else { const url = await resolverUrl(); console.log('Descargando', url); const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); stream = Readable.fromWeb(r.body); stream.setEncoding('utf8'); }
    let iS = -1, iU = -1, header = null, filas = 0, malas = 0; const unidades = [], idx = new Map(), d = {};
    await leerFilas(stream, row => {
      if (!header) {
        header = row.map(x => x.trim().toLowerCase());
        iS = header.findIndex(h => h === 'smp') ; if (iS < 0) iS = header.findIndex(h => h.includes('smp'));
        iU = header.indexOf('uni_edif_1'); if (iU < 0) iU = header.findIndex(h => /uni.*edif/.test(h));
        console.log('Columnas:', header.join(' | '), '\nsmp ->', header[iS], ' unidad ->', header[iU]);
        if (iS < 0 || iU < 0) throw new Error('No encontré las columnas smp / uni_edif_1');
        return;
      }
      const k = normSmp(row[iS]), raw = (row[iU] || '').trim();
      if (!k || !raw) { malas++; return; }
      if (!idx.has(raw)) { idx.set(raw, unidades.length); unidades.push(raw); }
      d[k] = idx.get(raw); filas++;
    });
    const valores = unidades.map(u => ({ raw: u, codigo: codigo(u) }));
    console.log('Parcelas cargadas:', filas, 'sin dato:', malas); console.log('Unidades distintas:', JSON.stringify(valores));
    fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ fecha: new Date().toISOString(), unidades, d }));
    console.log('Listo:', OUT);
  } catch (e) { console.error('ERROR preparando datos (la app arranca sin ellos):', e.message); }
})();
