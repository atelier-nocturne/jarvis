// « Mets Blinding Lights » : trouve le titre et le lance dans Spotify, sans Claude, sans clé et sans compte développeur.
// Deezer trouve le titre (recherche publique, classée par popularité), ListenBrainz donne son lien Spotify, l'appli Spotify le joue. Seul le nom demandé sort du Mac.
import { va as encore } from './reseau.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process';
const DATA = process.env.JARVIS_DATA || path.join(import.meta.dirname, 'data'), CACHE = path.join(DATA, 'musique.json'), E = encodeURIComponent;
const sans = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").replace(/œ/g, 'oe');
const net = s => sans(s).replace(/\(.*?\)|\[.*?\]|\bfeat\b.*| - .*$/g, '').replace(/&/g, ' et ').replace(/[^a-z0-9]+/g, ' ').trim(), serre = s => net(s).replace(/ /g, '');
const ecart = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; } return p[b.length]; };
const proche = (a, b) => { a = serre(a); b = serre(b); return a === b || Math.min(a.length, b.length) > 4 && ecart(a, b) <= (Math.min(a.length, b.length) > 7 ? 2 : 1); };
// Comme ça se prononce : « balance ton croix » et « Balance ton quoi » se ressemblent à l'oreille
const son = s => serre(s).replace(/ph/g, 'f').replace(/qu|ck|c(?![eih])|q/g, 'k').replace(/wh?/g, 'ou').replace(/y/g, 'i').replace(/eau|au/g, 'o').replace(/oo/g, 'u').replace(/ai|ei|ee/g, 'e').replace(/([a-z])\1/g, '$1').replace(/h/g, '').replace(/[estxdp]+$/, '') || serre(s);
const pareil = (a, b) => { const r = (x, y) => 1 - ecart(x, y) / Math.max(x.length, y.length, 1); return Math.max(r(serre(a), serre(b)), r(son(a), son(b))); };
const lis = () => { try { return JSON.parse(fs.readFileSync(CACHE)); } catch { return {}; } };
const garde = (k, v) => { const c = lis(); delete c[k]; c[k] = v; fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(Object.fromEntries(Object.entries(c).slice(-500)))); return v; };

const VERBE = /^(mets?|mettre|mettez|remets?|rejoue|jou(?:e|es|er|ez)|lance[rsz]?|ecoute[rsz]?|balance[rz]?|envoie|envoyer|passe[rz]?|fais(?:[- ]moi)? (?:ecouter|entendre|tourner)|fai(?:s|t|tes|re) tourner|(?:tu )?me mets?|(?:je (?:veux|voudrais|veut|vais)|j'ai (?:envie|besoin) (?:d'|de )|j'aimerais(?: bien)?) ?(?:ecouter|entendre|que tu (?:me )?(?:mettes|lances|joues)))(?:[- ]?(?:moi|nous))? /;
const GENRES = /^(jazz|rap|rock|pop|classique|electro|techno|house|reggae|reggaeton|blues|metal|soul|funk|disco|r ?(?:&|n|and)? ?b|lo-?fi|variete|zouk|kompa|afro\w*|k-?pop|drill|phonk|country|folk|salsa|piano|bossa nova|punk|hip[- ]?hop|trap|gospel|ambient|musique)\b/;
const PASMUSIQUE = /\b(taches?|agenda|calendrier|listes?|rappels?|rendez|rdv|reunions?|objectifs?|etapes?|notes?|mails?|message|priorites?|rangs?|minuteur|minutes?|alarme|reveil|mode|volume|lumiere|ecran|demain|apres[- ]demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d+ ?h(?:\d\d)?|verres?|notion|word|fichier|a jour|session|navigateur|site|google|recherche)\b|^(?:a|en|dans|au (?:propre|point|clair)) |^\w{3,}(?:er|ir|dre)(?: |$)/;
/// Ce que l’utilisateur demande, ou null si ce n'est pas de la musique. `sur` : il a dit que c'était de la musique ; sinon le titre doit être connu.
export function comprend(q, listes = []) {
  q = q.replace(/["«»,;:!?]|\.(?= |$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/ (?:la|stp|vas-y|maintenant|tout de suite|merci)$/, x => x === ' la' && !/petit|un peu/.test(q) ? x : '');
  if (/^(?:mets?|joue|lance|balance|ecoute)(?:[- ]moi)?(?: (?:ca|de la musique de|une chanson|(?:une|la) (?:musique|chanson) de))?$/.test(q)) return { quoi: true };
  q = q.replace(/^(?:mes|mais|met) (?=.+ (?:de |d'|des |du ))(?!.*\b(?:moi|projets?|series?|cours|habitudes?)\b)/, 'mets ').replace(/^joue a (?=la )/, 'joue ').replace(/^ecoute (?:mes|mais|met) /, 'mets ');
  let force = false; const ap = q.match(/^(?:(?:ouvre|lance|va sur|sur) )?(?:mon |l'appli )?spotify (?:et |puis |pour )?(?:(?:tu )?(?:me )?)?(.+)$/); if (ap && !/^(?:en )?pause|^(?:est|c'est|ne|marche)\b/.test(ap[1])) { ap[1] = ap[1].replace(/^(?:mes|mais|met) /, 'mets ').replace(/^me(?=st)/, 'mets '); q = VERBE.test(ap[1] + ' ') ? ap[1] : 'mets ' + ap[1]; force = true; }
  if (/^(?:cette |la )(?:musique|chanson) (?!suivante|precedente|d'apres|d'avant|en pause|est\b|ne\b)/.test(q)) { q = 'mets ' + q; force = true; } q = q.replace(/^(?:ecoute|vas-y|bon|alors|euh|et)[ ,]+(?=(?:mets?|joue|lance|balance|envoie|passe)\b)/, '');
  const pl = n => { n = serre(n); return n && listes.find(l => serre(l.nom) === n || n.length > 4 && ecart(serre(l.nom), n) < 2); };
  if (/^(?:mets?|mettre|lance[rz]?|jou(?:e|er)|remets?|reprends?|reprendre|relance)(?:[- ]moi)? (?:de la |la |ma |une |un peu de |un )?(?:musique|son|chanson|spotify)$|^(?:play|lecture|musique)$/.test(q) && !/spotify$/.test(q)) return { fais: 'play' };
  if (/^(?:mets? |mettre )?(?:la musique |spotify |la chanson )?(?:en |sur )?pause$|^(?:coupe|couper|arrete|arreter|stoppe|stop|eteins)[rz]? (?:la |cette |le )?(?:musique|spotify|son|chanson)$/.test(q)) return { fais: 'pause' };
  if (/^(?:mets?|passe|passer|change)?(?:[- ]moi)? ?(?:de |a |au |la |le |une |un )*(?:autre |prochaine? )?(?:chanson|musique|morceau|piste|titre|son)(?: suivante?| d'apres)?$/.test(q) && /autre|prochain|suivant|apres|^change|^passe/.test(q) || /^(?:suivante?|mets? autre chose|change(?:-la)?|passe(?:-la)?)$/.test(q)) return { fais: 'next track' };
  if (/^(?:(?:mets?|remets?|passe|reviens) )?(?:a )?(?:la |le |au )?(?:chanson|musique|morceau|piste|titre) (?:precedente?|d'avant)$/.test(q)) return { fais: 'previous track' };
  let m = q.match(/^(monte|augmente|baisse|diminue|mets? (?:plus|moins) fort)(?:[- ]moi)?(?: un peu)?(?: (?:le |la )?(?:son|volume|musique)(?: de (?:la musique|spotify))?)?$/); if (m) return { fais: /monte|augmente|plus/.test(m[1]) ? 'plus' : 'moins' };
  if (/^(?:c'est quoi|quelle est|qu'est-ce que c'est que|comment s'appelle) (?:cette|la|le|ce) (?:chanson|musique|morceau|titre|son)\b/.test(q)) return { fais: 'quoi' };
  m = q.match(VERBE); if (!m) return null; const v = m[1]; let x = q.slice(m[0].length).trim(), sur = force || !/^(?:(?:tu )?me mets?|mets?|mettre|mettez|remets?|lance[rsz]?|passe[rz]?|balance[rz]?|ecoute[rsz]?|envoie|envoyer)$/.test(v);
  x = x.replace(/^sur (?:mon )?spotify /, () => { sur = true; return ''; }).replace(/^(?:ca|celle-la|celui-la)(?: (?=\S)|$)/, () => { sur = true; return ''; }).replace(/^un petit (?:peu (?:de |d')|son (?:de |d')|morceau (?:de |d')|coup de )?/, 'du ').replace(/^(?:cette |la )?(?:musique|chanson|son)$/, '');
  x = x.replace(/^de (?!la |l')(?=\S)/, ''); if (!x) return { quoi: true };
  const y = x.replace(/ (?:sur|dans|avec|via|depuis) (?:mon |l'appli )?spotify$/, ''); if (y !== x) { sur = true; x = y; } if (!x) return { quoi: true }; if (x === 'spotify') return null;
  if (!sur && PASMUSIQUE.test(x)) return null;
  if ((m = x.match(/^(?:ma |la |une |mon |le )?play ?list[es]*(?: (?:de |du |d'|des ))?\s*(.*)$/))) { const l = pl(m[1]) || !m[1] && listes[0]; return l ? { liste: l } : m[1] ? { ambiance: m[1], perso: /^ma /.test(x) } : { ambiance: 'hits' }; }
  const l = pl(x.replace(/^(?:ma|mon|mes|la|le) /, '')); if (l) return { liste: l };
  if ((m = x.match(/^(?:le |la |un |une |les |l'|des )?(?:tout |toute )?(?:dernier|derniere|nouveau|nouvel|nouvelle|derniers|dernieres)s? (musique|chanson|titre|son|morceau|single|album|truc)s? (?:de |d'|du |des )(.+)$/))) return { recent: m[2], album: m[1] === 'album' };
  if (/ (?:de|du|des|d'|par|la|le|les|un|une)$/.test(' ' + x)) { if (x.split(' ').length < 4) return { quoi: true }; x = x.replace(/ \S+$/, ''); }
  if ((m = x.match(/^(?:l'|un |le dernier |le nouvel )?album (?:de |d'|du )?(.+)$/))) return { album: m[1] };
  if ((m = x.match(/^(?:de la |la |une |un peu de |le |un |du |des )?(?:musiques?|chansons?|morceaux?|titres?|sons?) (?:de |d'|du |des )(.+)$/)) || (m = x.match(/^(?:du |de la |des |de l'|un peu de |un peu d')(?!musique|chanson|son )(.+)$/))) return GENRES.test(m[1]) || /^(?:noel|ete|soiree|fete|sport|concentration)\b/.test(m[1]) ? { ambiance: m[1] } : { titre: m[1], artiste: true, sur: true };
  if ((m = x.match(/^(la |le |ce |cette )?(?:de la |une |un |du )?(?:musique|chanson|morceau|titre|son) (?:qui s'appelle |qui fait |intitulee? |c'est )?(.+)$/))) return m[1] ? { titre: m[2], sur: true } : /^(?:pour|quand|tranquille|calme|triste|joyeu|douce?|cool|zen|relax|motivant|festi|entrainante?|romantique|chill)/.test(m[2]) || GENRES.test(m[2]) ? { ambiance: m[2] } : { titre: m[2], sur: true };
  if (GENRES.test(x) && x.split(' ').length < 3) return { ambiance: x };
  return x.length < 80 ? { titre: x, sur: sur || /^balance/.test(v), ...(/^lance/.test(v) && !sur ? { peut: true } : {}) } : null;
}

/// Phrase qui parle d'entendre de la musique, même dite autrement que prévu : Claude dira ce que c'est
export const parait = q => /\b(spotify|ecouter|entendre|playlist|musiques?|chansons?|morceaux?|rappeurs?|chanteu\w+|joue|jouer)\b|\b(?:du|un) son\b/.test(q) && !/^(?:c'est (?:quoi|qui)|qu'est|qui |pourquoi|comment|quand|combien|quel|ecri|redige|compose|resume|ajoute|rappelle|cree|ouvr|cherche|note)|^(?:lance[rz]?|demarre[rz]?|va sur|quitte[rz]?|ferme[rz]?) (?:l'appli )?spotify$/.test(q) && !/\b(taches?|agenda|mails?|calendrier|rendez-vous|rappel|word|notion)\b/.test(q);
const va = (u, brut) => encore(u, { texte: brut }); // trois essais : le Wi-Fi n'est pas toujours bon
const dz = async (genre, q, n = 8) => (await va(`https://api.deezer.com/search${genre}?q=${E(q)}&limit=${n}`)).data || [];
/// Page publique d'intégration de Spotify : dit si un titre est jouable et qui le chante
const page = async (genre, id) => { const m = (await va(`https://open.spotify.com/embed/${genre}/${id}`, true)).match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s); return m && JSON.parse(m[1]).props?.pageProps?.state?.data?.entity || {}; };
/// Les liens Spotify de plusieurs titres en une seule demande : { titre → ses liens }, avec l'album puis sans
async function liens(l) {
  const r = await encore('https://labs.api.listenbrainz.org/spotify-id-from-metadata/json', { envoi: l.flatMap(t => [t.album?.title || '', ''].map(a => ({ artist_name: t.artist.name, track_name: t.title_short || t.title, release_name: a }))) }).catch(() => []);
  return l.map((t, i) => [r[2 * i], r[2 * i + 1]].map(x => x?.spotify_track_ids || []).find(x => x.length) || []);
}
/// Parmi ces liens, le premier que Spotify peut jouer
async function jouable(ids) { const p = await Promise.all(ids.slice(0, 4).map(async id => ({ id, e: await page('track', id).catch(() => null) }))), ok = p.find(x => x.e?.isPlayable) || p.find(x => !x.e); return ok ? { uri: `spotify:track:${ok.id}`, chante: ok.e?.artists || [] } : null; }
const spotify = async t => jouable((await liens([t]))[0]);
const premier = async l => { const r = await Promise.all((await liens(l)).map(x => x.length ? jouable(x).catch(() => null) : null)), i = r.findIndex(Boolean); return i < 0 ? null : { t: l[i], s: r[i] }; };
/// « titre écorché de artiste » : le titre de cet artiste qui sonne le plus pareil. Gratuit, et Claude reçoit la liste s'il faut trancher.
async function approche(q) {
  const l = [...q.matchAll(/ (?:de |du |des |d'|par |the )/g)].map(m => [q.slice(0, m.index), q.slice(m.index + m[0].length)]).filter(([t, a]) => t && a).reverse().slice(0, 3); let piste;
  for (const [t, a] of l) { const g = (await dz('/artist', net(a), 6)).map(g => ({ g, p: pareil(g.name, a) })).filter(x => x.p >= .7 && x.g.nb_fan > 5e4).sort((x, y) => y.p - x.p || y.g.nb_fan - x.g.nb_fan)[0]?.g; if (!g) continue;
    const tops = (await va(`https://api.deezer.com/artist/${g.id}/top?limit=100`)).data || [], vus = new Set(), n = tops.filter(x => { const k = serre(x.title_short || x.title); return !vus.has(k) && vus.add(k); }).map(x => ({ x, p: pareil(x.title_short || x.title, t) })).sort((x, y) => y.p - x.p);
    if (n[0]?.p >= .6 && n[0].p - (n[1]?.p || 0) >= .08) { const s = await spotify({ ...n[0].x, artist: g }) || await spotify(n[0].x); if (s) return rendu({ ...n[0].x, artist: g }, s); } piste ||= { artiste: g.name, titres: tops.slice(0, 40).map(x => x.title_short || x.title) }; }
  return { doute: true, piste };
}
async function artiste(a) {
  const tops = (await va(`https://api.deezer.com/artist/${a.id}/top?limit=6`)).data || [];
  const ids = (await liens(tops)).flatMap(x => x.slice(0, 1)).slice(0, 4); if (!ids.length) return null;
  return Promise.any(ids.map(async id => { const x = (await jouable([id]))?.chante.find(y => proche(y.name, a.name)); if (!x) throw 0; return { uri: x.uri, titre: a.name, artiste: '' }; })).catch(() => null);
}
const melange = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const rendu = (t, s) => ({ uri: s.uri, titre: t.title_short || t.title, artiste: t.artist.name });

/// { uri, titre, artiste } ; { manque, … } quand Spotify ne l'a pas ; null quand ce n'est pas un titre connu
export async function cherche(d) {
  if (d.liste) return { uri: d.liste.lien, titre: d.liste.nom, artiste: '' };
  if (d.perso) return { manque: true, titre: d.ambiance, artiste: '' }; // sa playlist à lui : on ne devine pas
  if (d.ambiance) { // au hasard dans de vraies playlists : jamais deux fois la même chose
    const mot = net(d.ambiance).split(' ').filter(x => x.length > 2 && !/^(pour|quand|une|des|les)$/.test(x)), tout = (await dz('/playlist', d.ambiance, 25)).filter(p => p.nb_tracks >= 20 && p.nb_tracks < 1500), bien = tout.filter(p => mot.every(m => net(p.title).includes(m))), l = (bien.length ? bien : tout).slice(0, 6); for (const p of melange(l).slice(0, 3)) { const t = melange(((await va(`https://api.deezer.com/playlist/${p.id}/tracks?limit=100`)).data || []).filter(x => x.readable !== false).sort((x, y) => y.rank - x.rank).slice(0, 40)).slice(0, 4), r = await premier(t); if (r) return rendu(r.t, r.s); }
    return { manque: true, titre: d.ambiance, artiste: '' };
  }
  if (d.recent) { // « la dernière chanson d'Angèle » : la sortie la plus récente, au catalogue
    const a = (await dz('/artist', net(d.recent), 5)).filter(g => proche(g.name, d.recent) && (d.force || g.nb_fan > 5000)).sort((x, y) => y.nb_fan - x.nb_fan)[0]; if (!a) return d.force ? { manque: true, titre: d.recent, artiste: '' } : { doute: true };
    const r = await artiste(a); if (!r) return { manque: true, titre: a.name, artiste: '' };
    // La page publique de l'artiste nomme sa dernière sortie
    try { const h = await va(`https://open.spotify.com/artist/${r.uri.split(':')[2]}`, true), o = Object.values(JSON.parse(Buffer.from(h.match(/id="initialState"[^>]*>([^<]+)</)[1], 'base64').toString()).entities.items)[0].discography, x = d.album ? o.albums?.items?.map(i => i.releases?.items?.[0] || i).sort((x, y) => (y.date?.isoString || String(y.date?.year)).localeCompare(x.date?.isoString || String(x.date?.year)))[0] : o.latest; if (x?.uri) return { uri: x.uri, titre: x.name.split(' | ')[0], artiste: a.name }; } catch (e) { console.error('dernière sortie', e.message); }
    return r;
  }
  const q = d.album || d.titre, k = (d.album ? 'album ' : d.artiste ? 'artiste ' : '') + sans(q), c = lis()[k]; if (c) return c; const n = net(q), recherche = n.replace(/ (?:de|du|des|d|par) /g, ' ');
  if (d.album) { // un titre de l'album, puis la page publique de ce titre, qui nomme son album
    const a = (await dz('/album', recherche, 3))[0] || (await dz('/album', n, 3))[0]; if (!a) return d.force ? { manque: true, titre: q, artiste: '' } : { doute: true }; if (!d.force && !net(q).split(' ').filter(x => x.length > 2).every(x => net(`${a.title} ${a.artist.name}`).split(' ').some(y => y === x || x.length > 4 && ecart(x, y) < 2))) return { doute: true }; const t = ((await va(`https://api.deezer.com/album/${a.id}/tracks?limit=4`)).data || []);
    const un = async x => { const s = await spotify({ ...x, artist: a.artist, album: a }), h = await va(`https://open.spotify.com/track/${s.uri.split(':')[2]}`, true), id = /<meta (?:name|property)="music:album" content="https:\/\/open\.spotify\.com\/album\/(\w+)/.exec(h)[1], p = await page('album', id); if (!proche(p.name || p.title, a.title)) throw 0; return { uri: `spotify:album:${id}`, titre: a.title, artiste: a.artist.name }; };
    const r = await Promise.any(t.map(un)).catch(() => null); return r ? garde(k, r) : { manque: true, titre: a.title, artiste: a.artist.name };
  }
  const [t1, t2, gens] = await Promise.all([dz('', recherche, 10), recherche === n ? [] : dz('', n, 10), dz('/artist', n, 5)]), titres = [...t1, ...t2];
  // Un artiste (« Daft Punk », « the weekend ») ou un titre ? L'artiste gagne s'il est connu et que son nom est dit en entier.
  const exact = titres.some(t => serre(t.title_short || t.title) === serre(q)), a = gens.filter(g => serre(g.name) === serre(q) && g.nb_fan > (d.force ? 20 : d.artiste ? 5000 : 1e5)).sort((x, y) => y.nb_fan - x.nb_fan)[0] || gens.filter(g => (d.artiste || !exact) && proche(g.name, q) && g.nb_fan > (d.force ? 2e4 : 3e5)).sort((x, y) => y.nb_fan - x.nb_fan)[0];
  const connu = !d.artiste && a?.nb_fan < 1e6 && titres.some(t => t.rank > 6e5 && serre(t.title_short || t.title) === serre(q)); // « Starboy » est un tube avant d'être un petit artiste
  if (a && !connu) { const r = await artiste(a); if (r) return garde(k, r); }
  const mots = recherche.split(' ').filter(x => x.length > 1 || /\d/.test(x)), dits = t => { const s = net(`${t.title} ${t.artist.name}`).split(' '), tout = serre(`${t.title_short || t.title}${t.artist.name}`); if (serre(t.title_short || t.title) === serre(recherche)) return 1; return mots.filter(m => s.includes(m) || tout.includes(m) && m.length > 3 || m.length > 4 && s.some(y => ecart(y, m) < 2)).length / (mots.length || 1); };
  const loin = async () => { const r = await approche(sans(q)); return r.uri ? garde(k, r) : r; };
  const bons = titres.map(t => ({ t, n: dits(t) })).filter(x => x.n >= (d.force ? .6 : 1) && !/karaoke|tribute|made famous|lullab/i.test(`${x.t.title} ${x.t.artist.name} ${x.t.album?.title}`)).map(x => ({ ...x, e: [recherche, n].some(y => ` ${y} `.includes(` ${net(x.t.title_short || x.t.title)} `)) || pareil(x.t.title_short || x.t.title, recherche) > .85 ? 1 : 0, p: Math.max(pareil(x.t.title_short || x.t.title, recherche), pareil(`${x.t.title_short || x.t.title} ${x.t.artist.name}`, recherche)) })).sort((x, y) => y.n - x.n || y.e - x.e || (Math.abs(y.p - x.p) > .04 && Math.max(x.p, y.p) > .85 ? y.p - x.p : 0) || y.t.rank - x.t.rank);
  if (!bons.length || !d.force && mots.length < 2 && !titres.some(t => serre(t.title_short || t.title) === serre(q)) || !d.force && !(bons[0].t.rank > (d.sur ? 5e4 : 2e5))) return d.force ? { manque: true, titre: d.nom || q, artiste: d.par || '' } : loin();
  const b = bons[0].t, meme = bons.map(x => x.t).filter(t => t === b || serre(t.title_short || t.title) === serre(b.title_short || b.title)).slice(0, 4);
  const s = await spotify(b); if (s) return garde(k, rendu(b, s));
  // Trois pistes en même temps : un titre à plusieurs rangé sous un autre nom ; les titres phares sur la page Spotify de l'artiste ; une autre version
  const pistes = [
    (async () => { const c = ((await va(`https://api.deezer.com/track/${b.id}`)).contributors || []).filter(x => x.id !== b.artist.id).slice(0, 5), r = c.length && await premier(c.map(x => ({ ...b, artist: x }))); return r && rendu(r.t, r.s); })(),
    (async () => { const r = await artiste(b.artist), p = r && await page('artist', r.uri.split(':')[2]), t = p?.trackList?.find(y => serre(y.title) === serre(b.title_short || b.title)); return t && { uri: t.uri, titre: b.title_short || b.title, artiste: b.artist.name }; })(),
    (async () => { const r = meme.length > 1 && await premier(meme.slice(1)); return r && rendu(r.t, r.s); })(),
  ].map(p => p.catch(() => null)); for (const p of pistes) { const r = await p; if (r) return garde(k, r); }
  const juste = net(b.title_short || b.title); if (!d.encore && juste !== recherche) { const r = await cherche({ titre: juste, force: true, encore: true }); if (r?.uri && pareil(r.titre, juste) > .9) return garde(k, r); } // le bon titre était écorché : on le recherche bien écrit
  return { manque: true, titre: b.title_short || b.title, artiste: b.artist.name };
}

const OSA = (script, ...a) => new Promise(ok => execFile('/usr/bin/osascript', ['-e', script, ...a], { timeout: 60000 }, (e, o, err) => ok(e ? { erreur: String(err || e.message) } : { dit: o.trim() })));
const JOUE = `on run a
set u to item 1 of a
tell application "Spotify"
repeat 20 times
try
set avant to player state as string
exit repeat
end try
delay 0.3
end repeat
set v to ""
try
set v to spotify url of current track
end try
repeat 3 times
play track u
repeat 12 times
delay 0.25
try
set n to spotify url of current track
if (player state as string) is "playing" and (n is u or n is not v or player position < 3) then return (name of current track) & tab & (artist of current track)
end try
end repeat
end repeat
end tell
return "muet"
end run`;
/// Lance et vérifie que le son part vraiment : { dit: 'titre\\tartiste' }, { dit: 'muet' } ou { erreur }
export const joue = uri => OSA(JOUE, uri);
export const commande = async (f, app = 'Spotify') => f === 'quoi' ? OSA(`tell application "${app}" to return (name of current track) & tab & (artist of current track)`)
  : f === 'plus' || f === 'moins' ? OSA(`tell application "${app}" to set sound volume to (sound volume ${f === 'plus' ? '+' : '-'} 20)`)
  : f === 'play' ? OSA(`tell application "${app}"\nplay\ndelay 0.8\nreturn player state as string\nend tell`) : OSA(`tell application "${app}" to ${f}`);

/// Ce que Claude a compris d'une phrase mal dictée, gardé pour ne payer qu'une fois
export const souvenir = (k, v) => v ? garde('dit ' + net(k), v) : lis()['dit ' + net(k)];
/// Les artistes déjà écoutés, pour aider à reconnaître les noms
export const artistes = () => [...new Set(Object.values(lis()).reverse().map(x => x.uri && (x.artiste || x.titre)).filter(Boolean))].slice(0, 25);
