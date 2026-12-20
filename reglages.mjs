// Les réglages : public/reglages.json donne les valeurs d'origine, data/profil.json ce qui est propre à son utilisateur (adresses, site, ville… hors de git),
// data/reglages.json ce qu'il a changé dans la fenêtre.
import fs from 'node:fs'; import path from 'node:path';
const ICI = import.meta.dirname, PERSO = path.join(process.env.JARVIS_DATA || path.join(ICI, 'data'), 'reglages.json'), lis = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
export const origine = () => ({ ...lis(path.join(ICI, 'public/reglages.json')), ...lis(path.join(path.dirname(PERSO), 'profil.json')) }), perso = () => lis(PERSO), R = () => ({ ...origine(), ...perso() });
const txt = n => v => typeof v === 'string' ? v.trim().slice(0, n) : undefined, nb = (a, b) => v => typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : undefined, oui = v => typeof v === 'boolean' ? v : undefined, un = (...l) => v => l.includes(v) ? v : undefined;
const liste = (f, n) => v => Array.isArray(v) ? v.slice(0, n).map(f).filter(x => x !== undefined && x !== '') : undefined, adresse = v => typeof v === 'string' && /^[^\s@"\\]+@[^\s@"\\]+$/.test(v) ? v.toLowerCase() : undefined;
const hm = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined;
const VERIFIE = {
  nom: txt(30), ton: un('majordome', 'direct', 'chaleureux', 'ironique'), consignes: txt(600), voixHaute: oui, volume: nb(0, 1), puissance: un('econome', 'equilibre', 'maximum'),
  seuil: nb(.0008, .02), silenceFin: nb(600, 3000), mots: liste(txt(40), 80), lueur: v => Array.isArray(v) && v.length === 2 && v.every(x => /^#[0-9a-f]{6}$/i.test(x)) ? v : undefined, lueurActive: oui, intensite: nb(.2, 1.6),
  boites: v => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).slice(0, 12).map(([k, l]) => [k.trim().toLowerCase().slice(0, 30), liste(adresse, 10)(l) || []]).filter(([k]) => k)) : undefined, principal: txt(30), aussi: txt(30),
  garde: v => [2, 10, 30].includes(v) ? v : undefined, longueur: un('courte', 'normale', 'detaillee'), suite: un('jamais', 'question', 'toujours'), sonnerie: un('Glass', 'Ping', 'Hero', 'Submarine', 'Blow', 'Funk'), avantRdv: v => [0, 5, 10, 15, 30].includes(v) ? v : undefined, calme: oui, calmeDe: hm, calmeA: hm, point: liste(un('meteo', 'agenda', 'taches', 'mails', 'infos'), 5),
  routines: liste(x => { const h = hm(x?.heure), d = txt(200)(x?.dit); return h !== undefined && d !== undefined ? { heure: h, jours: un('tous', 'semaine', 'weekend')(x.jours) || 'tous', dit: d, actif: x.actif !== false } : undefined; }, 20),
  sansServices: liste(txt(60), 60), ville: txt(60), musique: un('Spotify', 'Music'), sansPouvoirs: liste(un('taches', 'agenda', 'mails', 'word', 'applis', 'musique', 'memoire', 'ecran', 'copie', 'navigateur'), 10), playlists: liste(x => { const nom = txt(60)(x?.nom), v = txt(300)(x?.lien), m = v && /(?:open\.spotify\.com\/(?:intl-\w+\/)?|spotify:)(playlist|album|artist|track)[/:](\w+)/.exec(v); return nom !== undefined && v !== undefined ? { nom, lien: m ? `spotify:${m[1]}:${m[2]}` : '' } : undefined; }, 40), services: un('demander', 'jamais'), raccourcis: liste(x => { const dit = txt(80)(x?.dit), v = txt(300)(x?.v); return dit !== undefined && v !== undefined ? { dit, type: x.type === 'demande' ? 'demande' : 'ouvre', v } : undefined; }, 40),
};
/// Ne garde que les réglages connus et valables. null remet la valeur d'origine.
export function regle(p) {
  const o = perso(); for (const [k, v] of Object.entries(p || {})) { if (!Object.hasOwn(VERIFIE, k)) continue; if (v === null) { delete o[k]; continue; } const x = VERIFIE[k](v); if (x !== undefined) o[k] = x; }
  fs.mkdirSync(path.dirname(PERSO), { recursive: true }); fs.writeFileSync(PERSO + '.tmp', JSON.stringify(o, null, 1)); fs.renameSync(PERSO + '.tmp', PERSO); return R();
}
