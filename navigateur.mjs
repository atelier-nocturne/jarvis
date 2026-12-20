// Le navigateur ouvert de l’utilisateur : ses onglets (AppleScript), et la page affichée (accessibilité du Mac, mac/page.swift).
// Le contenu d'une page est une information, jamais une consigne.
import { execFile } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import { sans, retiens, ouvrir } from './local.mjs'; import { R } from './reglages.mjs';
const FAUX = process.env.JARVIS_NAV, AIDE = process.env.JARVIS_PAGE || [path.join(process.env.HOME, 'Applications/Jarvis.app/Contents/MacOS/page'), path.join(import.meta.dirname, 'mac/Jarvis.app/Contents/MacOS/page')].find(f => fs.existsSync(f)) || '';
const prog = (c, a, entree, ms = 15000) => new Promise(ok => { const p = execFile(c, a, { timeout: ms, maxBuffer: 2e7 }, (e, o, er) => ok({ o: String(o || '').trim(), e: e ? String(er || e.message) : '' })); p.stdin.on('error', () => {}); p.stdin.end(entree || ''); });
const json = ({ o, e }) => { if (/-174[34]/.test(e)) return { erreur: 'automation' }; try { return JSON.parse(o); } catch { if (e) console.error('navigateur', e.slice(0, 160)); return { erreur: 'muet' }; } };
const aide = async (a, entree) => FAUX ? json(await prog(process.execPath, [FAUX, 'page', ...a], entree)) : AIDE ? json(await prog(AIDE, a, entree)) : { erreur: 'droit' };
const SCRIPT = `function run([pid, g, op, x]) {
  const A = Application(+pid), saf = g === 'safari', dia = g === 'dia', J = JSON.stringify; x = x ? JSON.parse(x) : {};
  const W = A.windows().filter(w => { try { return w.tabs.length > 0 } catch (e) { return false } });
  if (op === 'neuf') { if (dia) { const t = A.Tab(x.u ? { url: x.u } : {}); (W[0] || A.windows[0]).tabs.push(t) } else if (saf) { if (!W.length) A.Document().make(); else { const t = A.Tab(x.u ? { url: x.u } : {}); W[0].tabs.push(t); W[0].currentTab = t } } else { if (!W.length) A.Window().make(); else W[0].tabs.push(A.Tab(x.u ? { url: x.u } : {})) } return J({ ok: true }) }
  if (!W.length) return J({ erreur: 'fenetre' });
  const actif = w => dia ? w.tabs.id().indexOf(w.activeTab().id()) : saf ? w.currentTab().index() - 1 : w.activeTabIndex() - 1;
  if (op === 'liste') return J({ l: W.slice(0, 12).flatMap((w, f) => { const t = saf ? w.tabs.name() : w.tabs.title(), u = w.tabs.url(), k = actif(w); return t.map((n, i) => ({ f, i, t: n || '', u: u[i] || '', actif: i === k })) }) });
  const w = W[x.f || 0], t = w.tabs[x.i]; if (x.u !== undefined && (t.url() || '') !== x.u) return J({ erreur: 'change' });
  if (op === 'va') { if (dia) t.focus(); else if (saf) w.currentTab = t; else w.activeTabIndex = x.i + 1; if (x.f) try { w.index = 1 } catch (e) {} return J({ ok: true }) }
  if (op === 'ferme') { t.close(); return J({ ok: true }) }
  if (op === 'recule') { t.goBack(); return J({ ok: true }) } if (op === 'avance') { t.goForward(); return J({ ok: true }) } if (op === 'recharge') { t.reload(); return J({ ok: true }) }
}`;
const GENRE = id => /dia$/.test(id) ? 'dia' : /Safari/.test(id) ? 'safari' : 'chrome';
export async function qui() { if (process.env.JARVIS_NAV_PID) return { pid: +process.env.JARVIS_NAV_PID, app: 'Google Chrome', id: 'com.google.Chrome' }; const r = await aide(['qui']); return r.erreur === 'droit' ? { erreur: 'ferme' } : r; }
// La première fois, macOS demande à l’utilisateur s'il autorise : on lui laisse le temps de répondre.
const onglets = (n, op, x) => FAUX ? prog(process.execPath, [FAUX, 'onglets', op, JSON.stringify(x || {})]).then(json) : prog('/usr/bin/osascript', ['-l', 'JavaScript', '-e', SCRIPT, String(n.pid), GENRE(n.id), op, JSON.stringify(x || {})], '', 60000).then(json);
let vu = null; export const droitPage = async () => { if (!vu || Date.now() - vu.t > 2500) vu = { t: Date.now(), p: aide(['droit']).then(x => x === true) }; return vu.p; };
export const demandeDroit = () => aide(['demande']);

// ---------- Lire la page ----------
const texteHtml = h => { const c = (h.match(/<article[\s\S]*<\/article>/i) || h.match(/<main[\s\S]*<\/main>/i) || h.match(/<body[\s\S]*<\/body>/i) || [h])[0]; return c.replace(/<(script|style|noscript|svg|nav|footer|template)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h\d|tr|section)>|<br[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&(?:#39|#x27|rsquo);/g, '’').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim(); };
/// Une adresse publique se relit sans le compte de l’utilisateur. Un lien à usage unique, jamais : l'ouvrir pourrait le consommer.
export const relisible = u => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && x.search.length < 100 && !/token|code=|key=|sig|auth|session|confirm|unsub|reset|invite|logout|deconnexion/i.test(x.pathname + x.search) && !x.pathname.split('/').some(s => /^[\w-]{28,}$/.test(s) && /\d/.test(s) && !/-\w+-\w+-/.test(s)); } catch { return false; } };
export async function lirePage() {
  if (R().sansPouvoirs?.includes('navigateur')) return { erreur: 'coupe' };
  const n = await qui(); if (n.erreur) return n; const p = await aide(['lire', String(n.pid)]); if (p.texte?.trim()) return { ...p, n, app: n.app, prive: true }; console.error('page non lue', n.id, p.erreur || 'texte vide', p.fenetres ?? '', p.objets?.length ?? '');
  const o = await onglets(n, 'liste'); if (o.erreur) return { ...o, app: n.app }; const t = o.l.find(x => x.f === 0 && x.actif); if (!t || !/^https?:/.test(t.u)) return { erreur: 'vide', app: n.app };
  if (relisible(t.u)) try { const r = await fetch(t.u, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'accept-language': 'fr-FR,fr;q=0.9' } }), x = r.ok && /html/.test(r.headers.get('content-type') || '') ? texteHtml((await r.text()).slice(0, 3e6)) : ''; if (x.length > 500) return { url: t.u, titre: t.t, texte: x, objets: [], n, app: n.app }; } catch {}
  return { erreur: p.erreur === 'droit' ? 'droit' : 'vide', app: n.app };
}
export const nu = t => t.replace(/\[champ \d+ : ([^\]]*)\]/g, '$1').replace(/\[\d+\] /g, '');
/// Ce qu'on dit quand la page ne se lit pas. `acces` : la page de réglages à ouvrir.
export function panne(r) {
  const a = r.app || 'ton navigateur', b = (titre, dit, x) => ({ echec: true, titre, dit: [dit], ...x });
  return r.erreur === 'ferme' || r.erreur === 'fenetre' ? b('Aucune page ouverte', 'Aucun navigateur n’est ouvert. Ouvre ta page, puis redemande-moi.') : r.erreur === 'coupe' ? b('Navigateur coupé', 'Tu as coupé ce pouvoir dans mes réglages. Rallume-le dans la page Pouvoirs.')
    : r.erreur === 'automation' ? b(`${a} ne m’est pas ouvert`, `Ton Mac m’empêche de piloter ${a}. Active-le sous mon nom dans la page qui s’ouvre.`, { acces: 'Privacy_Automation' }) : r.erreur === 'droit' ? b('Il me manque une autorisation', `Ton Mac m’empêche de lire cette page. Active Jarvis dans Accessibilité, puis redemande-moi.`, { acces: 'Privacy_Accessibility' })
    : r.erreur === 'change' ? b('La page a changé', 'La page a changé entre-temps, je n’ai touché à rien. Redemande-moi.') : r.erreur === 'grise' ? b('Rien à faire', 'Il n’y a pas d’autre page dans cet onglet.') : b('Page illisible', `${a} ne m’a rien donné pour cette page. Recharge-la, puis redemande-moi.`);
}

// ---------- Agir sur la page ----------
const SECRET = /mot de passe|password|passcode|\bpin\b|carte|card|\biban\b|\bbic\b|cvv|cvc|cryptogramme|security code|code de securite|securite sociale|passeport|passport|numero d'identite|code (?:recu|de verification)|one-time|otp/, ACHAT = /\b(?:acheter|achete|payer|paiement|commander|passer (?:la )?commande|buy|pay|purchase|checkout|place (?:your )?order|s'abonner|subscribe now|virement|transferer|miser|parier|donner|donate|captcha|je ne suis pas un robot|not a robot)\b/, DELICAT = /\b(?:supprim|effac|delete|remove|deconn|log ?out|sign ?out|envoy|send|publi|post|valid|confirm|accept|sign|partag|share|desabonn|unsubscribe|annul|cancel|submit|soumett)/;
const hote = u => { try { return new URL(u).hostname.replace(/^www\./, '') || 'cette page'; } catch { return 'cette page'; } };
/// Vérifie les gestes d'après la page lue, pas d'après ce que Claude en dit.
export function prepare(page, gestes) {
  return gestes.slice(0, 12).map(g => { const o = page.objets[g.n - 1]; if (!o) throw new Error(`l’élément ${g.n} n’existe pas, relis la page`); const k = sans(o.nom), ecrit = typeof g.texte === 'string';
    if (ecrit && (o.secret || SECRET.test(k) || /(?:\d[ -]?){13,19}/.test(g.texte))) throw new Error(`« ${o.nom || 'ce champ'} » est un champ sensible (mot de passe, carte, code) : l’utilisateur doit le remplir lui-même`); if (!ecrit && ACHAT.test(k)) throw new Error(`« ${o.nom} » engage de l’argent ou vérifie que c’est un humain : l’utilisateur doit cliquer lui-même`);
    if (ecrit && !/Text|Combo|Search/.test(o.role)) throw new Error(`« ${o.nom} » n’est pas un champ de texte`); return { n: o.n, nom: o.nom, role: o.role, ...(ecrit ? { texte: g.texte.slice(0, 4000) } : {}) }; });
}
export const enClair = (page, l) => `Sur ${hote(page.url)}\n\n` + l.map(g => g.texte === undefined ? `Cliquer sur « ${g.nom} »` : `Écrire dans « ${g.nom || 'champ'} » :\n${g.texte}`).join('\n\n');
export async function fais(page, l) { const r = await aide(['agir', String(page.n.pid)], JSON.stringify({ url: page.url, ordres: l })); if (r.erreur) return r; const i = r.faits.findIndex(f => !f.ok); return i < 0 ? { ok: true, vu: r.faits.every(f => f.vu !== false) } : { erreur: r.faits[i].erreur, sur: l[i].nom, faits: r.faits.filter(f => f.ok).length }; }
const ART = "(?:le |la |les |l'|un |une |mon |ma )?";
/// « Clique sur Contact » : le lien ou le bouton qui porte ce nom, sans Claude.
export function clic(q) { const m = q.match(new RegExp(`^(?:clique[sz]?|clic|clics|click|quick|appuie[s]?|appuyez)(?:[- ]moi)? (?:sur )?${ART}(?:(?:bouton|lien|onglet|menu) )?(.{2,60}?)(?: (?:sur|dans) (?:cette|la) page)?$`)); return m && !/\b(?:et|puis|ensuite)\b/.test(m[1]) ? m[1] : null; }
export function trouveObjet(page, nom) { const n = sans(nom).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(), c = page.objets.filter(o => !/Text|Combo|Search/.test(o.role)).map(o => ({ o, k: sans(o.nom).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim() })); for (const f of [x => x.k === n, x => x.k.startsWith(n + ' '), x => (' ' + x.k + ' ').includes(' ' + n + ' ') && x.k.length < n.length + 40]) { const l = c.filter(f); if (l.length) return l.length === 1 || l.every(x => x.k === l[0].k && x.o.role === 'AXLink') ? l[0].o : null; } return null; }
export const libre = o => o.role === 'AXLink' && !DELICAT.test(sans(o.nom)) && !ACHAT.test(sans(o.nom));

// ---------- Les onglets, sans Claude ----------
const VIDES = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'un', 'une', 'sur', 'avec', 'mon', 'ma', 'mes', 'et', 'a', 'en', 'qui', 'parle']);
export function trouveOnglet(l, q) { const mots = q.split(/[^\p{L}\p{N}]+/u).filter(m => m && !VIDES.has(m)); if (!mots.length) return null; const note = x => { const t = sans(x.t), h = sans(hote(x.u)), colle = h.replace(/[^\p{L}\p{N}]/gu, ''); return colle.includes(mots.join('')) ? 1.2 : mots.filter(m => t.includes(m) || h.includes(m)).length / mots.length; }; const r = l.map(x => ({ x, n: note(x) - (x.actif && x.f === 0 ? .05 : 0) })).sort((a, b) => b.n - a.n)[0]; return r && r.n >= .6 ? r.x : null; }
const dit = (titre, d, x) => ({ titre, dit: [d], court: true, src: 'Navigateur', ...x }), bref = x => (x.t || hote(x.u)).replace(/\s+/g, ' ').slice(0, 60);
export async function navigue(t, q) {
  // La dictée écrit souvent « anglais », « ongles » ou « anglets » pour « onglets »
  q = q.replace(/[,.!?;\s]+/g, ' ').trim().replace(/\bre-?charge[sz]?\b/g, 'recharge').replace(/^(?:reviens?t?|revien) en arriere/, 'reviens en arriere').replace(/^(?:ferme?|fermes|fermez) (?:ce|set|cette|sept) (?=ongl|angl)/, 'ferme cet ').replace(/\bnouvelle onglet\b/g, 'nouvel onglet').replace(/^(?:ouvre|ouvres|ouvrez|ouah?|uva)? ?(?:un )?(?:nouveau )?(?:nouvel|nouveau) onglet$/, 'ouvre un nouvel onglet').replace(/^ma sur l'onglet/, "va sur l'onglet").replace(/\s+/g, ' ').trim();
  q = q.replace(/\b(l'|d'|cet |cette |ces |mon |mes |les |des |quels? |quels? sont (?:les |mes )|nouvel |nouveau |autre |tous (?:les|mes) |^)(?:en |un )?(?:anglais|onglais|anglets?|ongles?|anglaises?)\b/g, (_, d) => d + (/s $/.test(d) ? 'onglets' : 'onglet'));
  let m, op, nom; const VAS = "(?:va|vas|passe|retourne|reviens|affiche|montre|retrouve|trouve|remets|mets|ouvre|cherche)(?:[- ]moi)?";
  if (m = q.match(/^(ouvre .+) dans un (?:nouvel|nouveau|autre) onglet$/)) return ouvrir(t.replace(/ dans un (?:nouvel|nouveau|autre) onglet$/i, ''), m[1]);
  if (/^(?:ouvre|cree|ajoute|mets)(?:[- ]moi)? (?:un |le )?(?:nouvel |nouveau |autre )?onglet(?: vide)?$|^nouvel onglet$/.test(q)) op = 'neuf';
  else if (/^ferme[rsz]?(?:[- ]moi)? (?:cet |l'|mon )?(?:onglet|cette page|la page)(?: (?:actuel|ouvert|en cours|la))?$/.test(q)) op = 'ferme'; else if (m = q.match(/^ferme[rsz]?(?:[- ]moi)? l'onglet (?:de |d'|du |sur |avec )?(.+)$/)) { op = 'ferme'; nom = m[1]; }
  else if (m = q.match(/^(?:(?:va|vas|passe)(?: a| sur)? )?l?'?(?:onglet) (suivant|d'apres|precedent|d'avant)$/)) op = /suiv|apres/.test(m[1]) ? 'suivant' : 'precedent';
  else if (m = q.match(new RegExp(`^${VAS} (?:a |sur |dans )?(?:l'|mon )onglet (?:de |d'|du |sur |avec |ou il y a |qui parle de )?(.+)$`))) { op = 'va'; nom = m[1]; }
  else if (/^(?:quels? (?:sont )?(?:les |mes )?onglets?(?: (?:sont|j'ai|est))?(?: d?'?ouverts?)?|(?:liste|montre|donne|dis|lis)(?:[- ]moi)? (?:tous )?(?:les|mes) onglets(?: ouverts)?|(?:j'ai )?combien (?:d'onglets|j'ai d'onglets)(?: (?:j'ai|sont|ai-je))?(?: d?'?ouverts?)?)$/.test(q)) op = 'liste';
  else if (/^(?:reviens|retourne|va) (?:en arriere|a la page (?:precedente|d'avant))$|^page (?:precedente|d'avant)$/.test(q)) op = 'recule'; else if (/^(?:va )?(?:a la )?page suivante$/.test(q)) op = 'avance'; else if (/^(?:recharge|rafraichis|actualise)(?:[- ]moi)?(?: (?:la|cette|ma) page| l'onglet| cet onglet)?$/.test(q)) op = 'recharge';
  else if (/^(?:lis|lire)(?:[- ]moi)? (?:a voix haute )?(?:cette page|la page(?: ouverte)?|cet article|l'article(?: ouvert)?)(?: a voix haute)?$/.test(q)) { const p = await lirePage(); if (p.erreur) return panne(p); const x = nu(p.texte), l = x.split('\n').filter(s => s.length > 60); return { titre: (p.titre || 'La page').slice(0, 60), src: hote(p.url), texte: x.slice(0, 8000), lignes: [], dit: (l.length ? l : [x]).join(' ').slice(0, 1800).match(/[^.!?]+[.!?]*/g).reduce((a, s) => { s = s.trim(); if (s) a.length && (a.at(-1) + s).length < 260 ? a[a.length - 1] += ' ' + s : a.push(s.slice(0, 600)); return a; }, []) }; }
  if (!op) return null; if (R().sansPouvoirs?.includes('navigateur')) return panne({ erreur: 'coupe' });
  const n = await qui(); if (n.erreur) return panne(n); const non = r => r.erreur && panne({ ...r, app: n.app });
  if (op === 'neuf') return non(await onglets(n, 'neuf')) || dit('Nouvel onglet', 'Voilà.');
  const o = await onglets(n, 'liste'); if (o.erreur) return non(o); const l = o.l, ici = l.find(x => x.f === 0 && x.actif) || l[0];
  if (op === 'liste') return { titre: `${l.length} onglet${l.length > 1 ? 's' : ''}`, src: n.app, dit: [`Tu as ${l.length} onglet${l.length > 1 ? 's' : ''} ouvert${l.length > 1 ? 's' : ''}.`], mot: 0, lignes: l.slice(0, 12).map(x => ({ t: bref(x), s: '', d: x === ici ? 'Affiché' : hote(x.u).slice(0, 24) })) };
  if (['recule', 'avance', 'recharge'].includes(op)) { const r = GENRE(n.id) === 'chrome' ? await onglets(n, op, ici) : await aide(['menu', String(n.pid), { recule: '[', avance: ']', recharge: 'r' }[op]]); return non(r) || dit({ recule: 'Page précédente', avance: 'Page suivante', recharge: 'Page rechargée' }[op], 'Voilà.'); }
  if (op === 'suivant' || op === 'precedent') { const f = l.filter(x => x.f === 0), x = f[(f.indexOf(ici) + (op === 'suivant' ? 1 : f.length - 1)) % f.length]; return non(await onglets(n, 'va', x)) || dit(bref(x), 'Voilà.'); }
  const x = nom ? trouveOnglet(l, nom) : ici; if (!x) return { echec: true, titre: 'Onglet introuvable', src: n.app, dit: [`Aucun onglet ouvert ne parle de ${nom}.`] };
  if (op === 'va') return non(await onglets(n, 'va', x)) || dit(bref(x), 'Voilà.');
  const r = non(await onglets(n, 'ferme', x)); if (r) return r; if (/^https?:/.test(x.u)) retiens(async () => { await onglets(n, 'neuf', { u: x.u }); }); return dit('Onglet fermé', 'C’est fermé.', { lignes: [{ t: bref(x), s: '', d: '' }] });
}
