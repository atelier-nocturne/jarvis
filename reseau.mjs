// Aller chercher quelque chose sur internet quand le Wi-Fi est mauvais : essais courts, répétés, puis la dernière réponse connue.
const refus = e => e.code >= 400 && e.code < 500 && e.code !== 408 && e.code !== 429;
/// Une requête coincée n'arrête personne : sans réponse après 1,4 s une deuxième part à côté, puis une troisième. La première qui répond gagne.
export function va(u, { texte, departs = [0, 1400, 4000], fin = 10000, entetes, envoi } = {})  {
  return new Promise((ok, non) => {
    const ac = new AbortController(), minuteries = []; let n = 0, morts = 0, clos = false, erreur;
    const ferme = (f, x) => { if (clos) return; clos = true; minuteries.forEach(clearTimeout); f(x); ac.abort(); };
    const part = async () => {
      if (clos || n >= departs.length) return; n++;
      try {
        const r = await fetch(u, { signal: ac.signal, ...(envoi && { method: 'POST', body: JSON.stringify(envoi) }), headers: { 'user-agent': 'JarvisLocal/1.0', ...(envoi && { 'content-type': 'application/json' }), ...entetes } });
        if (!r.ok) throw Object.assign(new Error(`${new URL(u).host} ${r.status}`), { code: r.status }); ferme(ok, texte ? await r.text() : await r.json());
      } catch (e) { if (clos) return; erreur = e; morts++; if (refus(e) || morts >= departs.length) return ferme(non, e); minuteries.push(setTimeout(part, 300)); }
    };
    departs.forEach((d, i) => minuteries.push(setTimeout(() => { if (n <= i) part(); }, d))); minuteries.push(setTimeout(() => ferme(non, erreur || new Error('délai dépassé')), fin));
  });
}
const garde = new Map();
/// Comme va(), mais garde la réponse : fraîche pendant `frais`, encore utilisable hors ligne pendant `vieux`. Rend { v, age }.
export async function vaGarde(u, { frais = 6e5, vieux = 216e5, ...o } = {}) {
  const g = garde.get(u), age = g ? Date.now() - g.t : Infinity; if (age < frais) return { v: g.v, age: 0 };
  try { const v = await va(u, o); garde.set(u, { t: Date.now(), v }); if (garde.size > 60) garde.delete(garde.keys().next().value); return { v, age: 0 }; } catch (e) { if (age < vieux) return { v: g.v, age }; throw e; }
}
