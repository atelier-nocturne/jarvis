// Les demandes simples, comprises et faites sur le Mac : aucun token.
import { comprend, cherche, parait } from './musique.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { R } from './reglages.mjs'; import { plus as enPlus, horloge } from './plus.mjs'; import { vaGarde } from './reseau.mjs'; import { parseLine, iso, addDays, dow, toDate } from '../planner-2027/public/parse.js';
export const sans = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, "'");
const cap = t => t[0].toLocaleUpperCase('fr') + t.slice(1), uid = () => crypto.randomUUID().slice(0, 8);
const MOTS = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };
const nombre = s => /^\d/.test(s) ? parseFloat(s.replace(',', '.')) : MOTS[s], N = '(\\d+(?:[.,]\\d+)?|' + Object.keys(MOTS).join('|') + ')';
const heure = m => `${Math.floor(m / 60)} heure${m >= 120 || m < 60 ? 's' : ''}${m % 60 ? ' ' + m % 60 : ''}`.replace(/^0 heures/, 'minuit').replace(/^12 heures/, 'midi'), court = m => `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
const quand = (d, auj) => d === auj ? 'aujourd’hui' : d === addDays(auj, 1) ? 'demain' : toDate(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const s = (n, m) => `${String(n).replace('.', ',')} ${m}${n >= 2 ? 's' : ''}`;

export function planner(base) {
  const lit = async () => { const r = await fetch(base + '/api/state'); if (!r.ok) throw new Error('planner'); return r.json(); };
  const ag = async q => { try { return await (await fetch(base + '/api/agenda', { method: 'POST', headers: { 'x-planner': '1' }, body: JSON.stringify(q) })).json(); } catch { return { auth: 'erreur', error: 'injoignable' }; } };
  const change = async fn => { for (let i = 0; i < 4; i++) { const b = await lit(), r = fn(b.state); if (r === false) return false; const p = await fetch(base + '/api/state', { method: 'PUT', headers: { 'x-planner': '1' }, body: JSON.stringify({ rev: b.rev, state: b.state }) }); if (p.ok) return r; if (p.status !== 409) break; } throw new Error('planner'); };
  const jour = async (d, au = d) => { // tout ce qui est prévu ces jours-là : agenda Apple + Planner 2027
    const [{ state: S }, a] = await Promise.all([lit(), ag({ op: 'liste', du: d, au })]), l = [];
    for (const e of a.events || []) l.push({ d: e.date < d ? d : e.date, titre: e.titre, min: e.date < d ? null : e.min, cal: e.calNom || '' });
    for (let x = d; x <= au; x = addDays(x, 1)) for (const e of S.events) if (e.rec ? x >= e.date && e.rec.includes(dow(x)) && !e.exc?.[x] : e.date === x) l.push({ d: x, titre: e.titre, min: e.min, cal: '' });
    const vus = new Set(); return { S, ok: a.auth === 'ok', pb: a.auth, l: l.filter(e => !/f[ée]ri[ée]|f[êe]tes|holiday/i.test(e.cal) && !vus.has(e.d + sans(e.titre) + e.min) && vus.add(e.d + sans(e.titre) + e.min)).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : (x.min ?? -1) - (y.min ?? -1)) };
  };
  return { lit, ag, change, jour };
}
export const ouvertes = S => { const o = { S: 0, A: 1, B: 2, C: 3 }; return S.taches.filter(t => !t.fait).sort((a, b) => (o[a.rang] ?? 4) - (o[b.rang] ?? 4)); };
export const ressemble = (l, q, k) => { // ce dont les mots ressemblent le plus
  const m = x => sans(x).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(les?|des?|une?|mes|mon|pour|avec|tache)$/.test(w)), a = m(q); let best = null, n = 0;
  for (const t of l) { const b = m(k(t)), c = a.filter(w => b.some(v => v === w || (w.length > 4 && v.length > 4 && v.slice(0, 5) === w.slice(0, 5)))).length / Math.max(1, Math.min(a.length, b.length)); if (c > n) { n = c; best = t; } } return n >= .6 ? best : null;
};
export const trouve = (S, q) => ressemble(ouvertes(S), q, t => t.t);
// ---------- Ouvrir une appli, un site, une recherche, ou Claude : 0 token ----------
const E = encodeURIComponent, GG = x => 'https://www.google.com/search?q=' + E(x);
const MOTEURS = { google: ['Google', GG], internet: ['Google', GG], 'le web': ['Google', GG], 'mon navigateur': ['Google', GG], dia: ['Dia', GG, 'Dia'], safari: ['Safari', GG, 'Safari'], chrome: ['Chrome', GG, 'Google Chrome'], 'google chrome': ['Chrome', GG, 'Google Chrome'], youtube: ['YouTube', x => 'https://www.youtube.com/results?search_query=' + E(x)], 'google maps': ['Maps', x => 'https://www.google.com/maps/search/' + E(x)], maps: ['Maps', x => 'https://www.google.com/maps/search/' + E(x)], 'google images': ['Images', x => GG(x) + '&udm=2'], amazon: ['Amazon', x => 'https://www.amazon.fr/s?k=' + E(x)], wikipedia: ['Wikipédia', x => 'https://fr.wikipedia.org/w/index.php?search=' + E(x)], perplexity: ['Perplexity', x => 'https://www.perplexity.ai/search?q=' + E(x)], linkedin: ['LinkedIn', x => 'https://www.linkedin.com/search/results/all/?keywords=' + E(x)] };
const SITES = { gmail: 'https://mail.google.com', google: 'https://www.google.com', youtube: 'https://www.youtube.com', linkedin: 'https://www.linkedin.com/feed/', instagram: 'https://www.instagram.com', 'search console': 'https://search.google.com/search-console', 'google drive': 'https://drive.google.com', 'google agenda': 'https://calendar.google.com', hotmail: 'https://outlook.live.com/mail/', perplexity: 'https://www.perplexity.ai', github: 'https://github.com' };
const applis = () => ['/Applications', path.join(process.env.HOME, 'Applications'), '/System/Applications', '/System/Applications/Utilities'].flatMap(d => { try { return fs.readdirSync(d).filter(f => f.endsWith('.app')).map(f => f.slice(0, -4)); } catch { return []; } });
const M = Object.keys(MOTEURS).sort((a, b) => b.length - a.length).join('|'), AVANT = "(?:tu peux |peux-tu |est-ce que tu peux |va |vas |je veux que tu |fais (?:moi )?une )?";
const PROJETS = [[/\b(mon site|le site)\b/, 'site'], [/\b(planner|planner 2027|mon widget)\b/, 'planner'], [/\b(jarvis|toi-meme)\b/, 'jarvis']]; // le profil en ajoute (motsProjets)
/// Une demande toute prête dans l'appli Claude : l’utilisateur n'a plus qu'à l'envoyer.
export const versClaude = (demande, projet) => { const d = R().projets?.[projet]?.replace('~', process.env.HOME); return { url: `claude://code/new?q=${E(demande.slice(0, 8000))}${d ? '&folder=' + E(d) : ''}` }; };
/// Les phrases de l’utilisateur (fenêtre Réglages) : « mode travail » ouvre plusieurs choses, ou devient une autre demande.
export function raccourci(texte) {
  const n = x => sans(x).replace(/^(?:ok |dis |hey )?jarvis\b/, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(), q = n(texte), r = (R().raccourcis || []).find(x => n(x.dit) && n(x.dit) === q); if (!r) return null; if (r.type === 'demande') return { demande: r.v };
  const l = r.v.split(/\s*[,;\n]\s*|\s+et\s+/).filter(Boolean).map(x => [x, ouvrir('ouvre ' + x, sans('ouvre ' + x))]), non = l.filter(([, o]) => !o?.ouvre).map(([x]) => x);
  return { rep: { titre: non.length ? `Introuvable : ${non.join(', ')}` : r.dit, dit: [non.length ? `Je ne trouve pas ${non.join(' ni ')} parmi tes applis. Corrige le nom dans mes réglages.` : 'Voilà.'], court: !non.length, ouvre: l.filter(([, o]) => o?.ouvre).flatMap(([, o]) => o.ouvre) } };
}
const ecart = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; } return p[b.length]; };
const colle = x => sans(x).replace(/[^a-z0-9]/g, '');
/// L'appli dont le nom est dit, même un peu déformé par la dictée (« spotifaille », « spot if i »)
const appli = (n, strict) => { const l = applis(), x = colle(n); return l.find(a => colle(a) === x) || (!strict && x.length > 3 && l.filter(a => colle(a).includes(x)).sort((a, b) => a.length - b.length)[0]) || (x.length > 4 && l.map(a => [ecart(colle(a), x), a]).filter(([d]) => d <= (x.length > 6 ? 2 : 1)).sort((a, b) => a[0] - b[0])[0]?.[1]) || null; };
/// « tu peux m'ouvrir Spotify » se comprend comme « ouvrir Spotify »
export const direct = t => t.replace(/^(?:est-ce que\s+)?(?:tu\s+(?:peux|pourrais|veux\s+bien)|peux[- ]tu|pourrais[- ]tu|je\s+veux\s+que\s+tu|j'aimerais\s+que\s+tu)\s+(?:me\s+|m'|nous\s+)?/i, '').replace(/^(?:me\s+)?(?:dire|dis[- ]moi)\s+(?=quel|il |s'il|on )/i, '').replace(/^rappeler\s+/i, 'rappelle-moi ').replace(/^faire penser\s+/i, 'fais-moi penser ');
async function musique(t, q) {
  const m = q.match(/^(?:mets?|mettre|lance[rz]?)(?:[- ]moi)? (.+)$/), a = m && m[1].length < 25 && appli(m[1], true); if (a) return { titre: a, dit: ['Voilà.'], court: true, ouvre: { app: a } };
  const rep = v => ({ titre: 'Musique', dit: ['Voilà.'], court: true, musique: v }), d = comprend(q, (R().playlists || []).filter(x => x.nom && x.lien)); if (!d) return parait(q) ? rep({ doute: true }) : null;
  if (d.peut) { if (ouvrir(t, q)) return null; const r = await cherche(d).catch(() => null); return r?.uri ? rep(r) : null; } // « lance … » peut vouloir dire autre chose : seulement si le titre existe
  if (d.quoi) return { titre: 'Quelle musique ?', dit: ['Quelle musique ?'], encore: true, attendMusique: true }; if (d.fais) return rep(d);
  try { const r = await cherche(d); return rep(r?.uri || r?.manque ? { ...r, perso: d.perso } : { doute: true, piste: r?.piste }); } catch (e) { console.error('musique', e.message); return rep({ manque: true, panne: true, titre: d.titre || d.ambiance || d.album || d.recent, artiste: '' }); }
}
// La météo, sans Claude : Open-Meteo, gratuit, ne reçoit que le nom de la ville.
const CIEL = c => c === 0 ? 'ciel dégagé' : c < 3 ? 'quelques nuages' : c === 3 ? 'ciel couvert' : c < 50 ? 'brouillard' : c < 60 ? 'bruine' : c < 70 || (c > 79 && c < 83) ? 'pluie' : c < 80 || c < 87 ? 'neige' : 'orages';
export async function meteo(t, q, auj) {
  if (q.length > 90 || !/\b(meteo|quel temps|temps (?:qu'il )?(?:fait|fera|va faire)|pleuvoir|il pleut|il pleuvra|parapluie|temperature|il fait (?:froid|chaud|beau))\b/.test(q) || /pourquoi|comment/.test(q)) return null;
  const m = /(?:^|\s)(?:à|a|au|aux|en|sur|de)\s+(\p{Lu}[\p{L}'-]+(?:\s\p{Lu}[\p{L}'-]+)*)/u.exec(t), lieu = m?.[1] || R().ville || 'Paris', J = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], w = J.findIndex(x => q.includes(x)), sem = /semaine|prochains jours/.test(q); let i = /apres[- ]demain/.test(q) ? 2 : /demain/.test(q) ? 1 : w >= 0 ? (w - toDate(auj).getDay() + 7) % 7 : 0;
  const va = async u => (await vaGarde(u, { fin: 7000 })).v; // hors ligne : la dernière météo connue, six heures au plus
  try { const g = (await va(`https://geocoding-api.open-meteo.com/v1/search?name=${E(lieu)}&count=1&language=fr`)).results?.[0]; if (!g) return { echec: true, titre: 'Ville introuvable', dit: [`Je ne trouve pas ${lieu}. Change ta ville dans mes réglages, page Général.`], reglages: 'general' };
    const d = await va(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`), D = d.daily, r = Math.round, nom = k => k === 0 ? 'Aujourd’hui' : k === 1 ? 'Demain' : cap(J[toDate(D.time[k]).getDay()]);
    const ligne = k => ({ t: nom(k), s: cap(CIEL(D.weather_code[k])) + (D.precipitation_probability_max[k] >= 30 ? `, risque de pluie ${D.precipitation_probability_max[k]} %` : ''), d: `${r(D.temperature_2m_min[k])}° / ${r(D.temperature_2m_max[k])}°` }), eau = D.precipitation_probability_max[i] >= 50 || D.weather_code[i] >= 50;
    return { titre: i || sem ? `${g.name}, ${sem ? '7 jours' : nom(i).toLowerCase()}` : `${r(d.current.temperature_2m)}° à ${g.name}`, src: 'Open-Meteo', lignes: (sem ? [0, 1, 2, 3, 4, 5, 6] : [i, i + 1, i + 2].filter(k => k < 7)).map(ligne), mot: 0, dit: [i ? `${nom(i)} à ${g.name}, ${CIEL(D.weather_code[i])}, entre ${r(D.temperature_2m_min[i])} et ${r(D.temperature_2m_max[i])} degrés.` : `Il fait ${r(d.current.temperature_2m)} degrés à ${g.name}, ${CIEL(d.current.weather_code)}. Maximum ${r(D.temperature_2m_max[0])}.`, eau ? 'Prends un parapluie.' : ''].filter(Boolean) };
  } catch { return null; } // sans réponse, Claude cherche sur le web
}
export function ouvrir(t, q) {
  let m, sur, quoi; const re = x => new RegExp(x, 'i');
  if ((m = q.match(re(`^${AVANT}(?:re)?cherche[rz]?(?:-moi)? (.+?) (?:sur|dans|avec|via) (?:mon |le |la )?(${M}|(?:mon )?moteur(?: de recherche)?.*|navigateur)$`)))) { quoi = m[1]; sur = m[2]; }
  else if ((m = q.match(re(`^${AVANT}(?:re)?cherche[rz]?(?:-moi)? (?:sur|dans) (${M}) (.+)$`)) || q.match(re(`^(?:ouvre|va sur|lance) (${M})(?: et| pour)? (?:re)?cherche[rz]?(?:-moi)? (.+)$`)) || q.match(/^(google) (?!agenda|drive|maps|docs?|sheets?|slides?|images|calendar|analytics|chrome|ads)(.+)$/))) { sur = m[1]; quoi = m[2]; }
  if (quoi) { const n = t.normalize('NFC'), i = sans(n).length === n.length ? q.indexOf(quoi) : -1, mot = (i >= 0 ? n.slice(i, i + quoi.length) : quoi).replace(/^(?:ce que c'est que|le mot|la definition de|la définition de) /i, x => /d[ée]finition/i.test(x) ? 'définition ' : '').replace(/["“”«»]/g, '').trim(), [nom, f, app] = MOTEURS[sur] || MOTEURS.dia; return { titre: mot.length > 34 ? `Recherche sur ${nom}` : `« ${mot} »`, dit: ['Voilà.'], court: true, ouvre: { url: f(mot), app } }; }
  const projet = [...(R().motsProjets || []).map(([m, k]) => { try { return [new RegExp(`\\b(?:${m})\\b`), k]; } catch { return [/$^/, k]; } }), ...PROJETS].find(([r]) => r.test(q))?.[1], parClaude = /\b(claude|cloud|clode)\b/.test(q);
  if (/^(?:ouvre|lance|va sur) (?:l'appli )?(claude|cloud)$/.test(q)) return { titre: 'Claude', dit: ['Voilà.'], court: true, ouvre: { app: 'Claude' } };
  // Toucher au code ou à un projet : c'est le travail de Claude, dans son appli, avec tous ses outils et ton accord
  if (!/\b(taches?|agenda|liste|calendrier|rendez-vous|rappelle|notion|todoist|slack|canva|drive|cloudflare|word|docx|etapes?|objectifs?|mails?)\b/.test(q) && !/referencement|\bseo\b|search console/.test(q) && (projet && /\b(modifi\w+|corrig\w+|chang\w+|ajout\w+|cod\w+|develop\w+|met[sz]? a jour|refai\w+|refaire|amelior\w+|publi\w+|deploi\w+|repar\w+|debug\w*|enlev\w+|supprim\w+)\b/.test(q) || /\b(cod(e|er)|developpe[rz]?|programme[rz]?|cree[rz]?|construi[st]|fabrique[rz]?|fais|faire)\b.*\b(une? (nouvelle )?(appli\w*|site|script|logiciel|extension|bot|widget|page web|landing page))\b/.test(q) || /^(?:lance|ouvre|cree|demarre)\b.{0,20}\bsession\b.*\b(claude|cloud|clode)\b|^(?:envoie|transmets|donne) (?:ca |cela |cette demande )?a (claude|cloud|clode)\b/.test(q))) {
    const d = cap(t.replace(/^(?:tu peux |peux-tu |est-ce que tu peux )/i, '').replace(/^(?:demande[rz]?|envoie|transmets|lance une (?:nouvelle )?session|ouvre une (?:nouvelle )?session|donne)\s*(?:à |a |avec |sur )?(?:claude|cloud|clode)[\s,:]*(?:de |d'|pour |qu'il |et )?/i, '').trim() || t); return { titre: 'Prêt dans Claude', dit: ['C’est prêt dans Claude. Tu n’as plus qu’à l’envoyer.'], ouvre: versClaude(d, projet), court: true }; }
  if ((m = q.match(/^(?:tu peux |peux-tu )?(?:ouvre|ouvrir|lance|lancer|va sur|demarre)(?:-moi)? (?:l'appli(?:cation)? |le site (?:de |d')?|le |la |l'|mes |mon (?!site))?(.+)$/)) && m[1].length < 40) {
    const n = m[1].trim(); if (/^(mails?|e-?mails?|boite mail)$/.test(n)) return { titre: 'Mail', dit: ['Voilà.'], court: true, ouvre: { app: 'Mail' } };
    const a = appli(n), app = { calendrier: 'Calendar', agenda: 'Calendar', reglages: 'System Settings', 'notes apple': 'Notes', musique: 'Music', chrome: 'Google Chrome', word: 'Microsoft Word', excel: 'Microsoft Excel', powerpoint: 'Microsoft PowerPoint' }[n];
    const lien = { ...SITES, ...(R().sites || {}) }[n]; if (lien && /^https:\/\//.test(lien)) return { titre: cap(n), dit: ['Voilà.'], court: true, ouvre: { url: lien } }; if (app || a) return { titre: app || a, dit: ['Voilà.'], court: true, ouvre: { app: app || a } };
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(n)) return { titre: n, dit: ['Voilà.'], court: true, ouvre: { url: 'https://' + n } };
    if (/^(?:tu peux |peux-tu )?ouvr/.test(q) && n.split(' ').length < 3) { const x = cap(n); return { echec: true, titre: `${x} n’est pas sur ton Mac`, dit: [`Je ne trouve pas ${x} parmi tes applis. Installe-la, ou je cherche son site.`], chercher: n }; }
  }
  return null;
}
let defaire = null; export const retiens = f => { defaire = { t: Date.now(), f }; };

/// Rend une réponse prête à afficher, ou null si la demande a besoin de Claude.
export async function simple(brut, P, now = new Date(), sansMusique) {
  const auj = iso(now), min = now.getHours() * 60 + now.getMinutes(); let m;
  let t = brut.replace(/[’]/g, "'").replace(/^[\s,]*(?:(?:hey|ok|dis|salut|bonjour|bonsoir)[\s,]+)*(?:jarvis[\s,.!]*)?/i, '').replace(/[\s.!?]+$/, '').replace(/(?:,?\s*(?:s'il te pla[iî]t|stp))$/i, '').trim(); t = direct(t); const q = sans(t);
  if (!q) return { titre: 'Oui ?', dit: ['Oui ?'], encore: true };
  if (/^(stop|arrete|tais[- ]toi|chut|c'est bon|laisse tomber|rien|merci|non merci|ok|d'accord|parfait|ferme)( jarvis| beaucoup| merci)?$/.test(q)) return { ferme: true };
  if (/^(annule|defais|supprime)( (ca|la|le|cette tache|ce que tu viens de faire|la derniere))?$/.test(q)) {
    if (!defaire || Date.now() - defaire.t > 3e5) return { titre: 'Rien à annuler', dit: ['Je n’ai rien à annuler.'] };
    const d = defaire; defaire = null; await d.f(); return { titre: 'Annulé', dit: ['C’est annulé.'], court: true };
  }
  if (/^(quelle heure|il est quelle heure|tu as l'heure|donne[- ]moi l'heure)/.test(q)) return { titre: `Il est ${court(min)}`, dit: [`Il est ${heure(min)}.`], court: true };
  if (/^(on est quel jour|quel jour (on est|sommes)|quelle date|on est le combien)/.test(q)) { const d = toDate(auj).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return { titre: cap(d), dit: [`On est ${d}.`], court: true }; }

  const x = await enPlus(t, q, P, now); if (x) return x;
  const o = !sansMusique && await musique(t, q) || ouvrir(t, q) || await meteo(t, q, auj); if (o) return o;

  // Suivi du jour
  const suivi = async (k, v, f, titre, dit) => { const avant = await P.change(S => { const j = S.jours[auj] ??= {}, a = j[k] ?? null; j[k] = f(a || 0, v); return { a, n: j[k], S }; });
    defaire = { t: Date.now(), f: () => P.change(S => { const j = S.jours[auj]; avant.a === null ? delete j[k] : j[k] = avant.a; return true; }) }; return { titre: titre(avant.n, avant.S), dit: [dit(avant.n, avant.S)], court: true }; };
  const plus = (a, v) => a + v;
  if ((m = q.match(new RegExp(`^(?:j'ai bu|je viens de boire|ajoute|rajoute|note|mets)\\s+${N}\\s+(?:autres? )?verres?(?: d'eau)?(?: en plus)?$`)))) return suivi('eau', nombre(m[1]), plus, (n, S) => `${s(n, 'verre')} sur ${S.buts.eau}`, (n, S) => n >= S.buts.eau ? `C’est noté. ${s(n, 'verre')}, objectif atteint.` : `C’est noté. Encore ${s(S.buts.eau - n, 'verre')}.`);
  if ((m = q.match(new RegExp(`^j'ai (?:fait|couru|nage|roule)\\s+(?:pendant )?${N}\\s*(minutes?|min|heures?|h)(?:\\s*(?:de |d')?(.*))?$`)))) {
    const txt = q, k = /nag|natation|piscine/.test(txt) ? 'nage' : /velo|roul/.test(txt) ? 'velo' : /cour/.test(txt) ? 'course' : /muscu|salle|sport|fitness|renfo/.test(txt) ? 'autre' : null, v = nombre(m[1]) * (/^h/.test(m[2]) ? 60 : 1);
    if (k) return suivi(k, v, plus, () => `${v} min de ${{ nage: 'natation', velo: 'vélo', course: 'course', autre: 'muscu' }[k]}`, () => 'C’est noté. Bien joué.');
  }
  if ((m = q.match(new RegExp(`^j'ai dormi\\s+${N}\\s*h(?:eures?)?(?:\\s*(et demie|\\d{1,2}))?$`)))) { const v = nombre(m[1]) + (m[2] ? /demie/.test(m[2]) ? .5 : +m[2] / 60 : 0); if (v <= 24) return suivi('sommeil', Math.round(v * 4) / 4, (a, b) => b, n => `${String(n).replace('.', ',')} h de sommeil`, () => 'C’est noté.'); }
  if ((m = q.match(new RegExp(`^j'ai lu\\s+${N}\\s+pages?$`)))) return suivi('lecture', nombre(m[1]), plus, n => `${s(n, 'page')} lue${n >= 2 ? 's' : ''}`, () => 'C’est noté.');

  // Ajouter
  // « crée un Word », « ajoute des étapes à mon objectif », « note ça dans Notion » : pas une simple tâche, c'est pour Claude
  const rap = /^(?:tu peux |peux-tu )?(?:rappelle|fais)/.test(q), liste = /\b(?:a|dans|sur) (?:mes taches|ma liste|ma to-?do)/.test(q), autre = !rap && (/\b(?:etapes?|objectifs?)\b|\b(?:des|les|deux|trois|quatre|cinq|six|dix|\d+|plusieurs|quelques) (?:\w+ )?taches\b/.test(q) || !liste && /\b(?:word|docx|documents?|fichiers?|pdf|powerpoint|notion|todoist|slack|canva|drive|obsidian|whatsapp)\b/.test(q) || /^(?:tu peux |peux-tu )?cree/.test(q) && !/\b(?:tache|rendez-vous|rdv|evenement|reunion|agenda|liste)\b/.test(q));
  if (!autre && (m = t.match(/^(?:tu peux |peux[- ]tu )?(ajoute[rz]?|rajoute[rz]?|note[rz]?|rappelle[- ]moi|fais[- ]moi penser|mets|cr[ée]{1,2}[rz]?|planifie[rz]?)(?:[- ]moi)?\s+(.+)$/i))) {
    let x = m[2].replace(/["“”«»]/g, '').trim(); const rappel = /^(rappelle|fais)/i.test(m[1]); let rang = '', force = false;
    x = x.replace(/[\s,]+en (?:priorit[ée]|rang)\s+(?:le\s+)?([sabc])(?![\p{L}])/iu, (_, r) => { rang = r.toUpperCase(); return ''; }).replace(/[\s,]+(?:en|c'est) (?:urgent|priorit[ée] absolue)/i, () => { rang = 'S'; return ''; });
    x = x.replace(/[\s,]+(?:[àa]|dans|sur|en) (?:mes t[âa]ches|ma liste(?: de t[âa]ches)?|la liste|ma to[- ]?do(?:[- ]?list)?|(?:la |ma )?tier[- ]?list|t[âa]ches?)(?:\s+(?:du jour|d'aujourd'hui))?/i, () => { force = true; return ''; });
    x = x.replace(/[\s,]+(?:[àa]|dans|sur) (?:mon |l')(?:agenda|calendrier)/i, '').replace(/^(?:(?:la|une|cette) )?t[âa]che\s*[:,]?\s+/i, () => { force = true; return ''; }).replace(/^(?:dans|[àa]) (?:mes t[âa]ches|ma liste)\s*[:,]?\s+/i, () => { force = true; return ''; });
    x = x.replace(rappel ? /^(?:de |d'|que |qu')/i : /^(?:que (?:je dois|j'ai) |qu'il faut |de |d'|un |une )/i, '').replace(/(\d{1,2})\s*heures?(?:\s*(\d{2}))?/gi, (_, a, b) => a + 'h' + (b || '')).replace(/(\d{1,2}h) et demie/gi, '$130').trim();
    if (!x) return null; const p = force ? { type: 'liste', titre: cap(x) } : parseLine(x, auj, min); if (!p) return null;
    if (p.type === 'liste') { const id = uid(); await P.change(S => { S.taches.push({ id, t: p.titre, rang, fait: '' }); return true; });
      defaire = { t: Date.now(), f: () => P.change(S => { S.taches = S.taches.filter(k => k.id !== id); return true; }) }; return { genre: 'tache', tache: p.titre, rang, titre: rang ? `Ajouté en priorité ${rang}` : 'Ajouté à tes tâches', dit: ['C’est noté.'], court: true }; }
    const { state: S } = await P.lit(), r = await P.ag({ op: 'creer', titre: p.titre, date: p.date, min: p.min, duree: p.duree, rec: p.rec, cal: S.agenda?.cal || null }); let ou = 'Agenda';
    if (r.event) defaire = { t: Date.now(), f: () => P.ag({ op: 'supprimer', id: r.event.id, occ: r.event.occ, suite: !!p.rec }) };
    else { ou = 'Planner 2027'; const id = uid(); await P.change(S => { S.events.push({ id, titre: p.titre, date: p.date, min: p.min, duree: p.duree, rec: p.rec, exc: {} }); return true; }); defaire = { t: Date.now(), f: () => P.change(S => { S.events = S.events.filter(e => e.id !== id); return true; }) }; }
    let dirai = null; if (rappel && p.min !== null && !p.rec) { const k = new Date(`${p.date}T00:00`); k.setMinutes(p.min); if (k > now && k - now < 864e5) { dirai = horloge.ajoute('rappel', p.titre, +k); const av = defaire; defaire = { t: Date.now(), f: async () => { horloge.enleve(dirai.id); await av?.f(); } }; } }
    const J = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'], d = p.rec ? p.rec.length === 7 ? 'tous les jours' : 'chaque ' + p.rec.map(i => J[i]).join(', ') : quand(p.date, auj);
    return { titre: cap(d) + (p.min === null ? '' : ` à ${court(p.min)}`), src: ou, lignes: [{ t: p.titre, d: p.min === null ? 'Journée' : court(p.min) }], dit: [`C’est noté, ${d}${p.min === null ? '' : ` à ${heure(p.min)}`}.${dirai ? ' Je te le dirai.' : ''}`], court: true };
  }
  // Cocher
  if ((m = t.match(/^(?:coche[rz]?|valide[rz]?|termine[rz]?)\s+(.+)$/i) || t.match(/^j'ai (?:fini|termin[ée])\s+(?:de |d')?(.+)$/i) || t.match(/^(.+?)[\s,]+c'est (?:fait|fini|bon)$/i))) {
    const b = await P.lit(), x = trouve(b.state, m[1]); if (!x) return { titre: 'Je ne trouve pas cette tâche', dit: ['Je ne trouve pas cette tâche.'] };
    const bascule = on => P.change(S => { const k = S.taches.find(y => y.id === x.id); if (!k) return true; k.fait = on ? auj : ''; S.journal = S.journal.filter(y => y.id !== x.id); if (on) S.journal.push({ id: x.id, d: auj, k: 'tache', t: k.t }); return true; });
    await bascule(true); defaire = { t: Date.now(), f: () => bascule(false) }; return { titre: 'C’est coché', lignes: [{ t: x.t, d: x.rang }], dit: ['C’est coché.'], court: true };
  }
  // Lire la journée
  const mail = /\b(mails?|e-?mails?|gmail|messages?)\b/.test(q), site = /search console|\bclics?\b|referencement|\bseo\b|\b(notion|obsidian|todoist|slack|canva|drive|mes notes|claude)\b/.test(q);
  const agir = /\b(?:redefini\w*|prioris\w+|class\w+|rang\w+|trie\w*|modifi\w+|chang\w+|applique\w*|rempli\w*|complet\w+|ajout\w+|enlev\w+|suppri\w+|decal\w+|deplac\w+|cree\w*|renomm\w+|word|fichier|redige\w*|ecri\w+)\b/.test(q);
  if (!mail && !site && !agir && q.length < 90) {
    if (/\b(mes taches|ma liste|ma to-?do|quoi faire|que faire|j'ai a faire|je dois faire|mes priorites)\b/.test(q) && !/\b(pourquoi|comment|organise|conseil|aide|propose|ordre)\b/.test(q)) {
      const l = ouvertes((await P.lit()).state), v = l.slice(0, 4); if (!l.length) return { titre: 'Rien à faire', dit: ['Ta liste est vide.'], court: true };
      return { titre: s(l.length, 'tâche'), src: 'Planner 2027', lignes: v.map(x => ({ t: x.t, d: x.rang })), dit: [`Tu as ${s(l.length, 'tâche')}. D’abord, ${v[0].t}.`, ...v.slice(1, 3).map((x, i) => (i ? 'Et ' : 'Ensuite, ') + x.t + '.')], mot: 1 };
    }
    if (/\b(programme|agenda|planning|journee|prevu|rendez-vous|rdv|calendrier|qu'est-ce que j'ai|j'ai quoi)\b/.test(q) && !/\b(pourquoi|comment|organise|conseil|aide|prepare|deplace|annule|supprime)\b/.test(q)) {
      let d = auj, au; const j = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'].findIndex(x => q.includes(x));
      if (/apres[- ]demain/.test(q)) d = addDays(auj, 2); else if (/demain/.test(q)) d = addDays(auj, 1); else if (/week-?end/.test(q)) { d = dow(auj) >= 6 ? auj : addDays(auj, 6 - dow(auj)); au = addDays(d, 7 - dow(d)); } else if (/semaine/.test(q)) { if (/prochaine/.test(q)) { d = addDays(auj, 8 - dow(auj)); au = addDays(d, 6); } else au = addDays(auj, 7 - dow(auj)); } else if (j >= 0) d = addDays(auj, (j - now.getDay() + 7) % 7);
      const { l: tout, ok, pb } = await P.jour(d, au), l = tout.filter(e => e.d > auj || e.min === null || e.min >= min - 15), nom = au && au !== d ? /week/.test(q) ? 'ce week-end' : 'cette semaine' : quand(d, auj); if (!ok && !l.length) return /erreur/.test(pb || 'erreur') ? { echec: true, titre: 'Planner 2027 ne lit plus l’agenda', dit: ['Planner 2027 n’arrive pas à lire l’agenda Apple. Quitte-le, rouvre-le, puis redemande-moi.'] } : { echec: true, titre: 'Agenda pas autorisé', dit: ['Ton Mac n’autorise pas Planner 2027 à lire l’agenda. Active-le dans les réglages de confidentialité, à Calendriers.'], agenda: true };
      if (!l.length) return { titre: `Rien ${nom}`, dit: [`Tu n’as rien de prévu ${nom}.`], court: true };
      const v = l.slice(0, 5), nj = e => au && au !== d ? toDate(e.d).toLocaleDateString('fr-FR', { weekday: 'long' }) + ' ' : '';
      return { titre: `${cap(nom)}, ${s(l.length, 'événement')}`, src: 'Agenda', lignes: v.map(e => ({ t: e.titre, d: (nj(e) && cap(nj(e))) + (e.min === null ? 'Journée' : court(e.min)) })), dit: v.slice(0, 4).map((e, i) => `${i ? '' : cap(nom) + ', '}${nj(e)}${e.min === null ? '' : 'à ' + heure(e.min) + ', '}${e.titre}.`), mot: 0 };
    }
  }
  return null;
}
