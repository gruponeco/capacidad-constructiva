// Traduce el texto de la unidad de edificabilidad (BA Data) a los códigos de la página y normaliza el SMP.
function codigo(raw) {
  if (!raw) return null;
  const s = String(raw).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s === 'CA' || s.includes('CORREDORALTO')) return 'CA';
  if (s === 'CM' || s.includes('CORREDORMEDIO')) return 'CM';
  if (s.includes('USAA') || s.includes('ALTURAALTA')) return 'USAA';
  if (s.includes('USAM') || s.includes('ALTURAMEDIA')) return 'USAM';
  if (s.includes('USAB') || s.includes('ALTURABAJA')) {
    const t = s.replace(/.*(USAB|ALTURABAJA)/, '');
    if (t === '2' || t === 'II') return 'USAB2';
    if (t === '1' || t === 'I') return 'USAB1';
    if (t === '0') return 'USAB0';
  }
  return null;
}
function pad(x) { const m = /^(\d+)([A-ZÑ]*)$/.exec(x); return m ? m[1].padStart(3, '0') + m[2] : x; }
function normSmp(s) {
  const p = String(s || '').trim().toUpperCase().split(/[^0-9A-ZÑ]+/).filter(Boolean);
  return p.length === 3 ? p.map(pad).join('-') : null;
}
module.exports = { codigo, normSmp };
