/* =========================================================
   Bilans kiné : contenu clinique, résumé, comparaison, PDF, envoi
   ---------------------------------------------------------
   Le contenu clinique (régions, tests, LR, sources) reste dans
   /bilan-kine/data.js et les fiches de tests dans /bilan-kine/guide.js :
   on les modifie sans toucher au code de l'application.
   ========================================================= */

import { esc, icon, toast, openSheet, KINE, settings, logoSrc, docLogoSrc } from "./app.js";
import { neuroSummary } from "./nerfs-data.js";
import { lignesPlan } from "./bilan-traitement.js";
import { silhouettePNG, vuesUtiles, evaHex } from "./bilan-recap.js";
import * as DOS from "./dossiers.js";

/* ---------- Chargement du contenu clinique ---------- */

const scripts = {};
function loadScript(src){
  return scripts[src] || (scripts[src] = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { delete scripts[src]; reject(new Error("Chargement impossible : " + src)); };
    document.head.appendChild(s);
  }));
}

export let K = null;
export async function loadClinic(){
  if(K) return K;
  await loadScript("/bilan-kine/data.js");
  await loadScript("/bilan-kine/guide.js").catch(() => {});
  await loadScript("/bilan-kine/fonctionnels.js").catch(() => {});
  await loadScript("/bilan-kine/entretien.js").catch(() => {});
  await loadScript("/bilan-kine/traitements.js").catch(() => {});
  K = new Function("return { MES, SEC, TYPES, Z, R, MAPPING, SRC, PROM, REG, MOTIF_REG: typeof MOTIF_REG !== 'undefined' ? MOTIF_REG : { 'Vertiges':'vertiges' }, MOTIFS: typeof MOTIFS !== 'undefined' ? MOTIFS : [], MOTIFS_FREQUENTS: typeof MOTIFS_FREQUENTS !== 'undefined' ? MOTIFS_FREQUENTS : [], MOTIF_INFO: typeof MOTIF_INFO !== 'undefined' ? MOTIF_INFO : {}, GUIDE: typeof GUIDE !== 'undefined' ? GUIDE : {}, TF: typeof TF !== 'undefined' ? TF : [], GUIDE_TF: typeof GUIDE_TF !== 'undefined' ? GUIDE_TF : {}, ENT: typeof ENT !== 'undefined' ? ENT : { G:[], REGQ:{} }, TX: typeof TX !== 'undefined' ? TX : null }")();
  K.sec = key => K.SEC.find(s => s[0] === key) || [key, key, []];
  K0 = { REG:K.REG, GUIDE:K.GUIDE, ENT:K.ENT, TX:K.TX, TF:K.TF, GUIDE_TF:K.GUIDE_TF, SRC:K.SRC, SEC:K.SEC, TYPES:K.TYPES, MOTIFS:K.MOTIFS, MOTIFS_FREQUENTS:K.MOTIFS_FREQUENTS, MOTIF_REG:K.MOTIF_REG };
  appliquerPerso(K, await lirePerso());
  return K;
}

/* ---------- Contenu du bilan modifié par le kiné (page « Contenu du bilan ») ----------
   Rangé dans Firestore (acces/bilan), avec une copie sur l'appareil pour le hors connexion.
   Seules les parties modifiées sont rangées ; le reste vient des fichiers bilan-kine/*.js.
   Forme : { reg:{ genou:{ H, RF, RFm, T, note } }, guide:{ "Lachman":{ t, p, v, r } },
             entG:[…questions générales], entR:{ genou:[…questions de la région] },
             tx:{ HYP:{ "genou:LCA":{…} }, REGION:{ genou:{…} }, MOTIF:{ "Lombalgie":{…} } },
             tf:{ tf_tug:{ nom, u, mid, dir, g:{ t, n, v, src }, m:[motifs], off } } (tests fonctionnels modifiés, ajoutés ou retirés),
             renom:{ genou:{ "ancien nom":"nouveau nom" } }, vieux:{ genou:[tests renommés ou retirés, pour relire les anciens bilans] },
             src:{ clé:"référence" }, listes:{ atcd:[…], medic, obs, obj, plan, types },
             motifs:{ plus:[{ nom, g, r, h, a }], off:[noms], freq:[noms] },
             cp:{ HYP, MOTIF, COMMUN } (fiche conseils remise au patient), course:{ paliers, conseils… } (reprise de course),
             lettre:{ mots, medic, hyp, obj } (formulations de la lettre au médecin) } */
let K0 = null;
const PERSO_LOCAL = "gt_bilan_perso";

export async function lirePerso({ reseau = true } = {}){
  let local = null;
  try{ local = JSON.parse(localStorage.getItem(PERSO_LOCAL) || "null"); }catch(e){}
  if(!reseau) return local;
  try{
    const C = await import("./cloud.js");
    const o = await C.getAccesJSON("bilan");
    try{ if(o) localStorage.setItem(PERSO_LOCAL, JSON.stringify(o)); else localStorage.removeItem(PERSO_LOCAL); }catch(e){}
    return o;
  }catch(e){ return local; }
}

export async function enregistrerPerso(o){
  const C = await import("./cloud.js");
  /* On retire les parties vides (après « Revenir au contenu d'origine ») */
  const net = x => { if(x && typeof x === "object" && !Array.isArray(x)) for(const k of Object.keys(x)){ net(x[k]); if(x[k] && typeof x[k] === "object" && !Array.isArray(x[k]) && !Object.keys(x[k]).length) delete x[k]; } return x; };
  net(o);
  const vide = !o || !Object.values(o).some(v => v && (Array.isArray(v) ? v.length : Object.keys(v).length));
  await C.saveAccesJSON("bilan", vide ? null : o);
  try{ if(vide) localStorage.removeItem(PERSO_LOCAL); else localStorage.setItem(PERSO_LOCAL, JSON.stringify(o)); }catch(e){}
  K = null;   // le prochain loadClinic() relit tout
}

/** Remet à jour un contenu clinique déjà affiché (même objet) après un enregistrement. */
export async function recharger(cible){ return Object.assign(cible, await loadClinic()); }

/** Contenu d'origine (fichiers bilan-kine), sans les modifications du kiné. */
export async function contenuOrigine(){ await loadClinic(); return K0; }

/** Résultats de tests d'un bilan ({ nom:1 ou -1 }) avec les noms de tests actuels (tests renommés depuis). */
export function nomsActuels(t, reg){
  const m = K?.RENOM?.[reg];
  if(!m || !t) return t || {};
  return Object.fromEntries(Object.entries(t).map(([n, v]) => [m[n] || n, v]));
}
/** Tests d'une région, y compris ceux renommés ou retirés depuis : pour relire tous les bilans. */
export const testsTous = r => r.T.concat((r.V || []).filter(v => !r.T.some(t => t[0] === v[0])));

function appliquerTF(K, tf){
  const tous = K0.TF.map(t => { const x = tf[t[0]]; return x?.nom ? [t[0], x.nom, x.u, x.mid, x.dir] : t; });
  for(const [id, x] of Object.entries(tf)) if(x.nom && !K0.TF.some(t => t[0] === id)) tous.push([id, x.nom, x.u, x.mid, x.dir]);
  K.TF_TOUS = tous;
  K.TF = tous.filter(t => !tf[t[0]]?.off);
  K.GUIDE_TF = { ...K0.GUIDE_TF };
  tous.forEach(([id, nom]) => { if(tf[id]?.g) K.GUIDE_TF[nom] = tf[id].g; });
  K.TF_MOTIFS = Object.fromEntries(Object.entries(tf).filter(([, x]) => Array.isArray(x.m)).map(([id, x]) => [id, x.m]));
  // Même format que les mesures pour la comparaison [id, libellé, MID, sens] ; les tests retirés restent lisibles dans les anciens bilans
  K.TFM = tous.map(([k, nom, u, mid, dir]) => [k, u ? `${nom} (${u})` : nom, mid, dir]);
}

function appliquerMotifs(K, m){
  const off = new Set(m.off || []), plus = m.plus || [];
  K.MOTIFS = K0.MOTIFS.map(([g, l]) => [g, l.filter(x => !off.has(x[0]))]);
  K.MOTIF_REG = { ...K0.MOTIF_REG };
  plus.forEach(p => {
    let g = K.MOTIFS.find(x => x[0] === p.g);
    if(!g) K.MOTIFS.push(g = [p.g || "Autres", []]);
    g[1].push([p.nom, p.r || null, p.h || null, p.a || []]);
    K.MOTIF_INFO[p.nom] = { g:p.g, r:p.r || null, h:p.h || null, a:p.a || [] };   // même objet que dans data.js : lu aussi par motifsEffectifs()
    if(p.r) K.MOTIF_REG[p.nom] = p.r;
  });
  K.MOTIFS = K.MOTIFS.filter(x => x[1].length);
  const noms = new Set(K.MOTIFS.flatMap(([, l]) => l.map(x => x[0])));
  K.MOTIFS_FREQUENTS = (m.freq || K0.MOTIFS_FREQUENTS).filter(n => noms.has(n));
}

export function appliquerPerso(K, o){
  o = o || {};
  appliquerTF(K, o.tf || {});
  K.RENOM = o.renom || {};
  K.CP_PERSO = o.cp || {};
  K.LETTRE = o.lettre || {};
  if(o.src) K.SRC = { ...K0.SRC, ...o.src };
  if(o.motifs) appliquerMotifs(K, o.motifs);
  if(o.motifs || o.listes){
    const l = { ...(o.listes || {}), patho: K.MOTIFS.flatMap(([, x]) => x.map(y => y[0])) };
    K.SEC = K0.SEC.map(s => l[s[0]] ? [s[0], s[1], l[s[0]]] : s);
    if(o.listes?.types) K.TYPES = o.listes.types;
  }
  if(o.reg || o.vieux || o.renom){
    K.REG = { ...K0.REG };
    for(const [r, v] of Object.entries(o.reg || {})) if(K0.REG[r]) K.REG[r] = { ...K0.REG[r], ...v };
    for(const [r, v] of Object.entries(o.vieux || {})) if(K0.REG[r]) K.REG[r] = { ...K.REG[r], V:v };
    for(const [r, m] of Object.entries(o.renom || {})) if(K0.REG[r]?.CL) K.REG[r] = { ...K.REG[r], CL: { ...K0.REG[r].CL, items: K0.REG[r].CL.items.map(x => m[x] || x) } };
  }
  if(o.guide) K.GUIDE = { ...K0.GUIDE, ...o.guide };
  if(o.entG || o.entR) K.ENT = { ...K0.ENT, G: o.entG || K0.ENT.G, REGQ: { ...K0.ENT.REGQ, ...(o.entR || {}) } };
  if(o.tx && K0.TX){
    K.TX = { ...K0.TX };
    for(const sec of ["HYP", "REGION", "MOTIF"]) if(o.tx[sec]) K.TX[sec] = { ...K0.TX[sec], ...o.tx[sec] };
  }
  return K;
}

/* ---------- Types de bilan et état vide ---------- */

export const BTYPES = [
  ["initial", "Bilan initial"],
  ["intermediaire", "Bilan intermédiaire"],
  ["final", "Bilan de fin de traitement"]
];
export const typeLabel = t => (BTYPES.find(x => x[0] === t) || BTYPES[0])[1];

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const fmtISO = iso => {
  if(!iso) return "";
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("fr-FR");
};
export const fmtISOLong = iso => {
  if(!iso) return "";
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("fr-FR", { day:"numeric", month:"long", year:"numeric" });
};

export function blankState(type = "initial"){
  return { type, date: todayISO(), f:{}, c:{}, pain:{}, cl:{}, view:"face" };
}

/** Pour un nouveau bilan (suivi) : reprend le bilan précédent, il ne reste qu'à modifier ce qui a changé.
    Repris : contexte, antécédents, médecin, zones douloureuses (EVA de départ = la précédente), hypothèse,
    objectifs, plan et programme. Non repris : résultats des tests et mesures (à refaire). */
export function carryOver(prev){
  const S = blankState("intermediaire");
  if(!prev) return S;
  S.q = {};
  ["duree", "debut", "recid", "imag", "ttt", "horaire", "irrad", "pares", "soulag", "sommeil", "avq", "metier", "sport", "travail", "jaunes"]
    .forEach(k => { if(prev.q?.[k] !== undefined) S.q[k] = structuredClone(prev.q[k]); });
  ["prof", "naiss", "med", "medmail", "patho", "atcd", "medic", "concl"].forEach(k => { if(prev.f?.[k]) S.f[k] = prev.f[k]; });
  ["patho", "atcd", "medic", "hyp", "obj", "plan"].forEach(k => { if(prev.c?.[k]?.length) S.c[k] = [...prev.c[k]]; });
  Object.entries(prev.pain || {}).forEach(([n, p]) => { S.pain[n] = { eva: p.eva, types: [...(p.types || [])] }; });
  if(prev.tx?.init){
    const { avis, decision, ...tx } = prev.tx;
    S.tx = structuredClone(tx);
  }
  S.suivi = true;   // entretien guidé court (bilan de suivi)
  return S;
}

/* ---------- Zones, régions, tests ---------- */

export function zones(view){
  const d = K.Z[view], out = [];
  d.mid.forEach(z => out.push([z[0], ...z.slice(1)]));
  d.side.forEach(z => {
    out.push([z[0] + " " + d.L, ...z.slice(1)]);
    out.push([z[0] + " " + K.R[d.L], 200 - z[1] - z[3], ...z.slice(2)]);
  });
  return out;
}

export const regionOf = n => {
  const b = String(n).replace(/ [DG]$/, "");
  const m = K.MAPPING.find(([re]) => re.test(b));
  return m ? m[1] : null;
};

export const zoneState = (S, n) => {
  S.cl = S.cl || {};
  return S.cl[n] = S.cl[n] || { s:[], t:{} };
};
const zoneRead = (S, n) => (S.cl && S.cl[n]) || { s:[], t:{} };

export const f1 = x => x == null ? "–" : String(x).replace(".", ",");
export const verdict = (p, m) => p != null && p >= 5 ? "confirm" : m != null && m <= 0.2 ? "exclure" : "limite";
export const VERDICT = { confirm:"aide à confirmer", exclure:"aide à exclure", limite:"apport limité" };

export function clusterText(r, c){
  const k = r.CL;
  if(!k) return "";
  const p = k.items.filter(x => c.t[x] === 1).length;
  if(!p) return "";
  const u = [...k.rules].reverse().find(x => p >= x[0]);
  return p + "/" + k.items.length + " positifs" + (u ? " → LR+ " + f1(u[1]) : " (seuil de " + k.rules[0][0] + " non atteint)");
}

export const regionSources = r => [...new Set(r.T.map(t => t[4]).concat(r.src || []))];

/* ---------- Entretien guidé : régions concernées et orientation ---------- */

/** Régions du bilan : zones douloureuses reliées à une région + régions ouvertes par le motif
    (Vertiges, Neurologie, Mâchoire, Dorsalgie : voir MOTIF_REG dans data.js). */
export function bilanRegions(S){
  const out = [];
  Object.keys(S.pain || {}).forEach(n => { const r = regionOf(n); if(r && !out.includes(r)) out.push(r); });
  motifs(S).forEach(m => { const r = (K.MOTIF_REG || {})[m]; if(r && K.REG[r] && !out.includes(r)) out.push(r); });
  return out;
}
/** Motifs cochés + motifs parents (ex. « Post-op : prothèse de genou » → aussi « Post-opératoire ») : base de tous les filtres. */
export function motifs(S){
  const list = S?.c?.patho || [];
  return typeof globalThis.motifsEffectifs === "function" ? globalThis.motifsEffectifs(list) : list.slice();
}
/** Zones « virtuelles » à tester : régions ouvertes par le motif sans zone notée sur le schéma (nom = REG[région].n). */
export function pseudoZones(S){
  const notees = Object.keys(S.pain || {}).map(regionOf);
  return bilanRegions(S).filter(r => !notees.includes(r)).map(r => K.REG[r].n);
}
/** Noms des zones virtuelles possibles (pour relire un bilan enregistré). */
export const nomsVirtuels = () => Object.values(K.MOTIF_REG || {}).map(r => K.REG[r]?.n).filter(Boolean);
/** Zones du schéma rattachées à une région (pour les drapeaux rouges et les tests). */
export function zonesOfRegion(S, reg){
  const z = Object.keys(S.pain || {}).filter(n => regionOf(n) === reg);
  return z.length ? z : [K.REG[reg]?.n || reg];
}
/** Hypothèses classées d'après les réponses « Oui » de l'entretien : [{ k, label, score, pour:[questions] }]. */
export function orientation(S, reg){
  const r = K.REG[reg], qs = K.ENT?.REGQ?.[reg] || [];
  if(!r) return [];
  const sc = {};
  Object.keys(r.H).forEach(k => sc[k] = { k, label:r.H[k], score:0, pour:[] });
  qs.forEach(([id, q, hint]) => {
    if(S.q?.[reg + ":" + id] !== "Oui") return;
    Object.entries(hint || {}).forEach(([k, w]) => { if(sc[k]){ sc[k].score += w; sc[k].pour.push(q); } });
  });
  /* Le motif précis oriente d'office (ex. « Gonarthrose » → hypothèse Gonarthrose du genou) */
  (S.c?.patho || []).forEach(m => {
    const i = K.MOTIF_INFO?.[m];
    if(i && i.r === reg && i.h && sc[i.h]){ sc[i.h].score += 3; sc[i.h].pour.push("Motif : " + m); }
  });
  return Object.values(sc).sort((a, b) => b.score - a.score);
}

/* ---------- Comparaison avec un bilan précédent ---------- */

export function compare(prev, cur){
  const out = [];
  if(!prev || !cur) return out;
  K.MES.concat(K.TFM || []).forEach(([k, l, mid, dir]) => {
    const x = parseFloat(String(prev.f?.[k] ?? "").replace(",", ".")), y = parseFloat(String(cur.f?.[k] ?? "").replace(",", "."));
    if(isNaN(x) || isNaN(y)) return;
    const d = Math.round((y - x) * 10) / 10;
    const sens = mid && Math.abs(d) >= mid ? (d * dir > 0 ? "mieux" : "moins") : null;
    out.push({ label:l, from:x, to:y, delta:d, sens, texte:`${l} : ${f1(x)} → ${f1(y)} (${d > 0 ? "+" : ""}${f1(d)})${sens === "mieux" ? " — amélioration ≥ MID" : sens === "moins" ? " — aggravation ≥ MID" : ""}` });
  });
  Object.keys({ ...(prev.pain || {}), ...(cur.pain || {}) }).forEach(n => {
    const x = prev.pain?.[n]?.eva, y = cur.pain?.[n]?.eva;
    const d = x != null && y != null ? y - x : null;
    out.push({ label:"EVA " + n, from:x, to:y, delta:d, sens: d != null && Math.abs(d) >= 2 ? (d < 0 ? "mieux" : "moins") : null, texte:`EVA ${n} : ${x == null ? "–" : x} → ${y == null ? "–" : y}` });
  });
  return out;
}

/* ---------- Contenu du bilan (pour le résumé et le PDF) ---------- */

const joinSec = (S, key) => {
  const a = [...(S.c?.[key] || [])], x = String(S.f?.[key] || "").trim();
  if(x) a.push(x);
  return a.join(", ");
};

/**
 * Le bilan mis en forme : { titre, date, patient:[[libellé, valeur]], sections:[{ h, rows:[[libellé, valeur]], alerte }] }
 * prev : état du bilan précédent (pour l'évolution), prevDate : sa date.
 */
export function report(S, patient = {}, { prev = null, prevDate = "", initial = null, initialDate = "" } = {}){
  const f = S.f || {};
  const R = { titre: typeLabel(S.type), date: fmtISO(S.date), patient:[], sections:[] };
  const add = (h, rows, extra = {}) => { rows = rows.filter(r => r && r[1]); if(rows.length || extra.texte) R.sections.push({ h, rows, ...extra }); };

  R.patient.push(["Patient", patient.nom || ""]);
  if(f.naiss) R.patient.push(["Naissance", f.naiss]);
  if(f.prof) R.patient.push(["Profession", f.prof]);
  if(f.med) R.patient.push(["Prescripteur", f.med]);

  add("Motif et contexte", [
    ["Motif", joinSec(S, "patho")],
    ["Antécédents", joinSec(S, "atcd")],
    ["Médication", joinSec(S, "medic")]
  ]);

  /* Entretien guidé (questions fermées) */
  const G = K.ENT?.G || [];
  const ans = id => { const v = S.q?.[id]; return Array.isArray(v) ? v.join(", ") : (v || ""); };
  const hist = G.filter(g => g[1] === "histoire").map(([id, , q]) => [q.replace(/ \?$|…$/, ""), ans(id)]);
  if(hist.some(r => r[1])) add("Histoire", hist);
  bilanRegions(S).forEach(reg => {
    const qs = K.ENT?.REGQ?.[reg] || [];
    const oui = qs.filter(([id]) => S.q?.[reg + ":" + id] === "Oui").map(x => x[1]);
    const non = qs.filter(([id]) => S.q?.[reg + ":" + id] === "Non").map(x => x[1]);
    const o = orientation(S, reg).filter(h => h.score > 0);
    if(oui.length || non.length) add("Interrogatoire · " + (K.REG[reg]?.n || reg), [
      ["Oui", oui.join(" ; ")],
      ["Non", non.join(" ; ")],
      ["Orientation", o.map(h => h.label).join(", ")]
    ]);
  });

  const pz = Object.entries(S.pain || {}).map(([n, p]) => n + " : EVA " + p.eva + "/10" + (p.types?.length ? " (" + p.types.join(", ").toLowerCase() + ")" : ""));
  const d4 = (S.c?.dn4 || []).length;
  add("Douleur et examen", [
    ["Douleur", pz.join(" ; ")],
    ["Points précis", (S.pts || []).length ? `${S.pts.length} point${S.pts.length > 1 ? "s" : ""} marqué${S.pts.length > 1 ? "s" : ""} d'une croix sur le schéma (${["face", "dos"].filter(v => S.pts.some(q => q.v === v)).join(" et ")})` : ""],
    ...G.filter(g => g[1] === "douleur").map(([id, , q]) => [q.replace(/ \?$|…$/, ""), ans(id)]),
    ["Observation", joinSec(S, "obs")],
    ["DN4", d4 ? `${d4}/10 ${d4 >= 4 ? "(douleur neuropathique probable, seuil ≥ 4)" : "(seuil ≥ 4 non atteint)"}` + (S.c.dn4.length ? " : " + S.c.dn4.join(", ").toLowerCase() : "") : ""]
  ]);

  const neuro = neuroSummary(S.neuro || {});
  if(neuro.length) add("Examen neurologique", neuro.map(l => { const i = l.indexOf(" : "); return [l.slice(0, i), l.slice(i + 3)]; }));

  Object.keys(S.pain || {}).filter(regionOf).concat(nomsVirtuels().filter(n => S.cl?.[n] && !(n in (S.pain || {})))).forEach(n => {
    const r = K.REG[regionOf(n) || "vertiges"], c = zoneRead(S, n);
    const rf = c.s.filter(x => r.RF.includes(x));
    const tests = testsTous(r).filter(t => c.t[t[0]]).map(t => t[0] + (c.t[t[0]] > 0 ? " positif (LR+ " + f1(t[2]) + ")" : " négatif (LR− " + f1(t[3]) + ")"));
    const k = clusterText(r, { ...c, t: nomsActuels(c.t, regionOf(n) || "vertiges") });
    add("Analyse · " + n, [
      ["Drapeaux rouges", rf.join(", ")],
      ["Tests", tests.join(" ; ")],
      ["Cluster", k ? r.CL.n + " : " + k : ""]
    ], rf.length ? { alerte: r.RFm } : {});
  });

  if(S.q?.ressenti || S.q?.observance) add("Depuis le dernier bilan", [
    ["Ressenti du patient", S.q.ressenti || ""],
    ["Exercices à la maison", S.q.observance || ""]
  ]);

  const vie = G.filter(g => g[1] === "vie").map(([id, , q]) => [q, ans(id)]);
  if(vie.some(r => r[1])) add("Retentissement et contexte", vie, (S.q?.jaunes || []).length >= 2 ? { alerte:"Plusieurs drapeaux jaunes : facteurs psychosociaux à prendre en compte (éducation, approche active)." } : {});

  const mes = K.MES.filter(([k]) => String(f[k] ?? "").trim() !== "").map(([k, l]) => [l, String(f[k])]);
  if(mes.length) add("Mesures", mes);
  const tf = (K.TFM || []).filter(([k]) => String(f[k] ?? "").trim() !== "").map(([k, l]) => [l, String(f[k])]);
  if(tf.length) add("Tests fonctionnels", tf);

  if(prev){
    const ev = compare(prev, S);
    if(ev.length) add("Évolution depuis le " + fmtISO(prevDate), ev.map(e => [e.label, e.texte.replace(e.label + " : ", "")]));
  }
  /* Bilan de sortie : comparaison avec le bilan initial (en plus du précédent, s'il y a eu un intermédiaire) */
  if(S.type === "final" && initial && (!prev || initialDate !== prevDate)){
    const ev = compare(initial, S);
    if(ev.length){
      const mieux = ev.filter(e => e.sens === "mieux").length, moins = ev.filter(e => e.sens === "moins").length;
      const resume = `${mieux} amélioration${mieux > 1 ? "s" : ""} nette${mieux > 1 ? "s" : ""}${moins ? `, ${moins} aggravation${moins > 1 ? "s" : ""}` : ""}`;
      add("Bilan de sortie : évolution depuis le bilan initial du " + fmtISO(initialDate),
        [["En résumé", resume], ...ev.map(e => [e.label, e.texte.replace(e.label + " : ", "")])],
        { barres: ev.filter(e => e.from != null && e.to != null) });
    }
  }

  add("Conclusion et projet", [
    ["Hypothèse retenue", (S.c?.hyp || []).join(", ")],
    ["Diagnostic kiné", String(f.concl || "").trim()],
    ["Objectifs", joinSec(S, "obj")],
    ["Traitement prévu", joinSec(S, "plan")],
    ["Repères retenus", (S.c?.prog || []).join(" ; ")]
  ]);
  const plan = lignesPlan(S, K);
  if(plan.length) add("Plan de traitement", plan, S.tx?.avis?.length ? { alerte: S.tx.avis.join(" ") } : {});
  return R;
}

/** Texte à coller dans Maiia. */
export function summaryText(S, patient, opts){
  const R = report(S, patient, opts);
  const L = [`${R.titre.toUpperCase()} — ${R.date}`, R.patient.map(([l, v]) => l === "Patient" ? v : `${l.toLowerCase()} : ${v}`).join(" · ")];
  R.sections.forEach(s => {
    L.push("");
    L.push(s.h.toUpperCase());
    if(s.alerte) L.push("! " + s.alerte);
    s.rows.forEach(([l, v]) => L.push(`${l} : ${v}`));
  });
  return L.join("\n");
}

/** Une ligne de description pour les listes : « Genou D EVA 6 · Gonalgie ». */
export function shortLine(S){
  const z = Object.entries(S?.pain || {}).map(([n, p]) => `${n} ${p.eva}/10`).slice(0, 3).join(", ");
  const m = [...(S?.c?.patho || [])].concat(S?.f?.patho ? [S.f.patho] : []).join(", ");
  return [m, z].filter(Boolean).join(" · ") || "Bilan vide";
}

/* ---------- PDF (texte sélectionnable, pagination automatique) ---------- */

const PDF_MAP = { "≥":">=", "≤":"<=", "→":"->", "≈":"~", "−":"-", "–":"-", "—":"-", "‘":"'", "’":"'", "“":"\"", "”":"\"", "…":"...", " ":" ", " ":" ", "œ":"oe", "Œ":"OE", "•":"-" };
const pdfSafe = s => String(s ?? "").replace(/[^\x00-\xFF]/g, ch => PDF_MAP[ch] ?? "");

/* Logo réduit (600 px de large au plus : bien assez pour 28 mm imprimés) */
function imageData(src, maxW = 600){
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try{
        const k = Math.min(1, maxW / (img.naturalWidth || maxW));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve({ data: c.toDataURL("image/png"), ratio: img.naturalWidth / img.naturalHeight || 1 });
      }catch(e){ resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/* Le PDF ne doit jamais dépasser 5 Mo (limite d'import de Maiia) (pièce jointe, dossier patient).
   Images compressées ; au-delà de la limite, nouvel essai avec des images plus légères, puis sans images. */
export const PDF_MAX = 5 * 1024 * 1024;
const PDF_QUALITE = [
  { logo:600, silh:1, jpeg:.85 },
  { logo:300, silh:.6, jpeg:.6 },
  { sansImages:true }
];

export async function bilanPdf(S, patient, opts = {}){
  await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
  let d;
  for(const q of PDF_QUALITE){
    d = await construirePdf(S, patient, opts, q);
    if(d.output("arraybuffer").byteLength <= PDF_MAX) return d;
  }
  return d;
}

async function construirePdf(S, patient, opts, Q){
  const { jsPDF } = window.jspdf;
  const R = report(S, patient, opts);
  const d = new jsPDF({ unit:"mm", format:"a4", compress:true });
  const W = 210, H = 297, M = 18, CW = W - 2 * M, LAB = 40;
  const INK = [20, 48, 58], INK2 = [71, 97, 107], LAGON = [11, 110, 128], LINE = [213, 226, 229], DANGER = [201, 58, 58];
  const t = pdfSafe;
  let y = M;
  const ensure = h => { if(y + h > H - 20){ d.addPage(); y = M; } };

  /* En-tête : logo, praticien, coordonnées */
  const logo = Q.sansImages ? null : await imageData(docLogoSrc(), Q.logo);
  let x0 = M;
  if(logo){ const h = 18, w = Math.min(28, h * logo.ratio); d.addImage(logo.data, "PNG", M, y, w, h, "logo", "FAST"); x0 = M + w + 4; }
  d.setFont("helvetica", "bold"); d.setFontSize(12); d.setTextColor(...INK);
  d.text(t(KINE.nom), x0, y + 7.5);
  d.setFont("helvetica", "normal"); d.setFontSize(9); d.setTextColor(...INK2);
  d.text(t(KINE.titre), x0, y + 12.5);
  const coord = [settings.cabinet?.adresse, settings.cabinet?.telephone, settings.cabinet?.email || KINE.email].filter(Boolean).join("\n");
  if(coord){ d.setFontSize(8.5); d.text(t(coord).split("\n"), W - M, y + 4, { align:"right", lineHeightFactor:1.35 }); }
  y += 20;
  d.setDrawColor(...LINE); d.setLineWidth(.4); d.line(M, y, W - M, y);
  y += 10;

  /* Titre */
  d.setFont("helvetica", "bold"); d.setFontSize(17); d.setTextColor(...LAGON);
  d.text(t(R.titre), M, y);
  d.setFont("helvetica", "normal"); d.setFontSize(10); d.setTextColor(...INK2);
  d.text(t(R.date), W - M, y, { align:"right" });
  y += 7;

  /* Encadré patient */
  const pLines = R.patient.map(([l, v]) => [t(l), d.splitTextToSize(t(v), CW - LAB - 8)]);
  const boxH = pLines.reduce((a, [, v]) => a + v.length * 4.8, 0) + 5;
  d.setFillColor(244, 248, 249); d.setDrawColor(...LINE); d.roundedRect(M, y, CW, boxH, 2.5, 2.5, "FD");
  let py = y + 6.5;
  pLines.forEach(([l, v]) => {
    d.setFont("helvetica", "bold"); d.setFontSize(10); d.setTextColor(...INK2); d.text(l, M + 4, py);
    d.setFont("helvetica", l === "Patient" ? "bold" : "normal"); d.setTextColor(...INK); d.text(v, M + 4 + LAB, py);
    py += v.length * 4.8;
  });
  y += boxH + 8;

  /* Silhouettes avec les zones douloureuses, et la liste des douleurs */
  const zonesP = Object.entries(S.pain || {});
  if(zonesP.length || (S.pts || []).length){
    const vues = vuesUtiles(K, S.pain, S.pts);
    const pngs = Q.sansImages ? [] : await Promise.all(vues.map(v => silhouettePNG(K, v, S.pain, Q.silh, Q.jpeg, S.pts)));
    const fw = 30, fh = fw * 430 / 200;
    ensure(fh + 6);
    let fx = M;
    pngs.forEach((png, i) => { if(png){ d.addImage(png, "JPEG", fx, y, fw, fh, "silh" + i, "FAST"); fx += fw + 4; } });
    const lx = fx + 6;
    let ly = y + 6;
    d.setFont("helvetica", "bold"); d.setFontSize(11.5); d.setTextColor(...LAGON);
    d.text(t("Douleurs"), lx, ly); ly += 8;
    zonesP.forEach(([z, p]) => {
      const rgb = evaHex(p.eva).match(/\w\w/g).map(h => parseInt(h, 16));
      d.setFillColor(...rgb); d.roundedRect(lx, ly - 5, 9, 7, 1.5, 1.5, "F");
      d.setFont("helvetica", "bold"); d.setFontSize(10); d.setTextColor(255, 255, 255);
      d.text(String(p.eva), lx + 4.5, ly, { align:"center" });
      d.setTextColor(...INK); d.text(t(z), lx + 12, ly);
      if((p.types || []).length){ d.setFont("helvetica", "normal"); d.setFontSize(9); d.setTextColor(...INK2); d.text(t(p.types.join(", ")), lx + 12, ly + 4.5); ly += 4.5; }
      ly += 9;
    });
    const hyp = S.c?.hyp || [];
    if(hyp.length){
      ly += 2;
      d.setFont("helvetica", "bold"); d.setFontSize(9); d.setTextColor(...INK2); d.text(t("HYPOTHÈSE RETENUE"), lx, ly); ly += 5.5;
      d.setFontSize(11); d.setTextColor(...LAGON);
      const hl = d.splitTextToSize(t(hyp.join(" · ")), W - M - lx); d.text(hl, lx, ly);
    }
    y += fh + 8;
  }

  /* Sections */
  R.sections.forEach(s => {
    ensure(18);
    d.setFont("helvetica", "bold"); d.setFontSize(11.5); d.setTextColor(...LAGON);
    d.text(t(s.h), M, y);
    y += 2; d.setDrawColor(...LINE); d.setLineWidth(.3); d.line(M, y, W - M, y); y += 5.5;
    if(s.alerte){
      const a = d.splitTextToSize(t(s.alerte), CW - 8);
      ensure(a.length * 4.6 + 5);
      d.setFillColor(251, 227, 225); d.roundedRect(M, y - 4, CW, a.length * 4.6 + 3.5, 1.5, 1.5, "F");
      d.setFont("helvetica", "bold"); d.setFontSize(9.5); d.setTextColor(...DANGER); d.text(a, M + 4, y);
      y += a.length * 4.6 + 3.5;
    }
    s.rows.forEach(([l, v]) => {
      d.setFontSize(10);
      d.setFont("helvetica", "bold");
      const ll = d.splitTextToSize(t(l), LAB - 3);
      d.setFont("helvetica", "normal");
      const vl = d.splitTextToSize(t(v), CW - LAB);
      const n = Math.max(ll.length, vl.length);
      for(let i = 0; i < n; i++){
        ensure(5);
        if(ll[i]){ d.setFont("helvetica", "bold"); d.setTextColor(...INK2); d.text(ll[i], M, y); }
        if(vl[i]){ d.setFont("helvetica", "normal"); d.setTextColor(...INK); d.text(vl[i], M + LAB, y); }
        y += 4.8;
      }
      y += 1.6;
    });
    y += 4;
  });

  /* Signature */
  ensure(22);
  y += 4;
  d.setFont("helvetica", "normal"); d.setFontSize(10); d.setTextColor(...INK);
  d.text(t(`Fait le ${R.date}`), W - M, y, { align:"right" });
  d.setFont("helvetica", "bold"); d.text(t(KINE.nom), W - M, y + 5.5, { align:"right" });

  /* Pied de page */
  const pages = d.getNumberOfPages();
  for(let i = 1; i <= pages; i++){
    d.setPage(i);
    d.setDrawColor(...LINE); d.line(M, H - 14, W - M, H - 14);
    d.setFont("helvetica", "normal"); d.setFontSize(8); d.setTextColor(...INK2);
    d.text(t(`${R.titre} · ${patient.nom || ""} · ${R.date}`), M, H - 9.5);
    d.text(t(`Document confidentiel : données de santé · ${i}/${pages}`), W - M, H - 9.5, { align:"right" });
  }
  return d;
}

export const pdfName = (S, patient) =>
  `${typeLabel(S.type)} ${patient.nom || ""} ${fmtISO(S.date).replace(/\//g, "-")}`.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim() + ".pdf";

export async function downloadPdf(S, patient, opts){
  await DOS.autoriser("bilans");   // tout de suite, pendant que le clic compte encore
  const d = await bilanPdf(S, patient, opts);
  const r = await DOS.enregistrer("bilans", d.output("blob"), pdfName(S, patient));
  if(r.dossier) toast(`PDF enregistré dans le dossier « ${r.dossier} ».`);
}

/* ---------- Fenêtre « Envoyer » ---------- */

export function sendSheet(S, patient, opts = {}){
  const text = summaryText(S, patient, opts);
  const probe = typeof File !== "undefined" ? new File(["x"], "x.pdf", { type:"application/pdf" }) : null;
  const canFiles = !!(probe && navigator.canShare && navigator.canShare({ files:[probe] }));
  const subject = `${typeLabel(S.type)} : ${patient.nom || ""} (${fmtISO(S.date)})`;
  const s = openSheet({
    title:"Envoyer le bilan",
    body:`<div class="stack" style="--gap:16px">
      <div class="field">
        <label for="sb-to">Destinataire</label>
        <input class="input" id="sb-to" type="email" autocomplete="off" placeholder="adresse e-mail du médecin, du patient…" value="${esc(S.f?.medmail || "")}">
      </div>
      <div class="btn-row">
        ${canFiles ? `<button class="btn primary" type="button" id="sb-share">${icon("share")}Partager le PDF</button>` : ""}
        <button class="btn ${canFiles ? "" : "primary"}" type="button" id="sb-mail">${icon("mail")}E-mail</button>
        <button class="btn" type="button" id="sb-pdf">${icon("download")}Télécharger le PDF</button>
        <button class="btn" type="button" id="sb-copy">${icon("copy")}Copier pour Maiia</button>
      </div>
      <p class="hint">« E-mail » ouvre votre messagerie avec le résumé du bilan et télécharge le PDF en même temps : il ne reste qu'à le joindre au message.${canFiles ? " « Partager le PDF » l'envoie directement en pièce jointe (Mail, WhatsApp, Messages…)." : ""}</p>
      <div class="notice warn">${icon("alert")}<span class="small">Données de santé : vérifiez le destinataire. Pour un médecin, une messagerie sécurisée de santé (MSSanté) est préférable à un e-mail classique.</span></div>
    </div>`,
    foot:`<button class="btn" type="button" data-close>Fermer</button>`
  });
  const $s = sel => s.el.querySelector(sel);
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try{ await fn(); }
    catch(err){ if(err?.name !== "AbortError"){ console.error(err); toast("L'opération n'a pas abouti. Réessayez.", { type:"err" }); } }
    finally{ btn.disabled = false; }
  };
  const share = $s("#sb-share");
  if(share) share.onclick = () => busy(share, async () => {
    const d = await bilanPdf(S, patient, opts);
    const file = new File([d.output("blob")], pdfName(S, patient), { type:"application/pdf" });
    await navigator.share({ files:[file], title:subject, text:subject });
  });
  $s("#sb-mail").onclick = () => busy($s("#sb-mail"), async () => {
    const to = $s("#sb-to").value.trim();
    const body = `Bonjour,\n\nVeuillez trouver ci-joint le ${typeLabel(S.type).toLowerCase()} de ${patient.nom || "notre patient"}.\n\n${text}\n\nBien cordialement,\n${KINE.nom}\n${KINE.titre}`;
    await downloadPdf(S, patient, opts);
    location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
  $s("#sb-pdf").onclick = () => busy($s("#sb-pdf"), () => downloadPdf(S, patient, opts));
  $s("#sb-copy").onclick = () => copyText(text);
  return s;
}

export async function copyText(text){
  try{ await navigator.clipboard.writeText(text); }
  catch(e){
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try{ document.execCommand("copy"); }catch(x){}
    ta.remove();
  }
  toast("Résumé copié : collez-le dans Maiia.", { type:"ok" });
}

/** Le bilan précédent (par date) d'une liste, hors celui en cours. */
export function previousOf(list, id, date){
  return list.filter(b => b.id !== id && b.etat && String(b.date || "") <= String(date || "9999") )
    .sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0))[0] || null;
}
