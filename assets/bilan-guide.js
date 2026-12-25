/* =========================================================
   Bilan : entretien guidé, face au patient (pensé pour la tablette)
   ---------------------------------------------------------
   Une étape à la fois, presque tout en clics :
   motif → zones → histoire → douleur → questions ciblées
   → contexte → tests (à la fin, choisis d'après l'entretien) → synthèse.
   Même état S que la vue complète : résumé, PDF, comparaison inchangés.
   Questions modifiables dans /bilan-kine/entretien.js.
   ========================================================= */

import { esc, icon, toast, openSheet, evaColor } from "./app.js";
import * as TX from "./bilan-traitement.js";
import { exerciseImage } from "./library.js";
import { nomAffiche } from "./noms.js";
import { fichesPour } from "./manuel.js";

const STEPS = [
  ["motif", "Motif"],
  ["zones", "Zones"],
  ["histoire", "Histoire"],
  ["douleur", "Douleur"],
  ["cible", "Questions ciblées"],
  ["vie", "Contexte"],
  ["tests", "Tests"],
  ["synthese", "Synthèse"],
  ["traitement", "Traitement"]
];

/* Bilan rapide : l'essentiel en 5 étapes (motif, patient, douleur, objectifs, traitement avec les modèles) */
const STEPS_RAPIDE = [
  ["motif", "Motif"],
  ["patient", "Patient"],
  ["zones", "Douleur"],
  ["objectifs", "Objectifs"],
  ["traitement", "Traitement"]
];

/* Bilan de suivi (intermédiaire ou final, avec un bilan précédent) : entretien court,
   tout est pré-rempli d'après le bilan précédent, on ne touche qu'à ce qui a changé. */
const STEPS_SUIVI = [
  ["motif", "Type"],
  ["zones", "Douleur"],
  ["evolution", "Évolution"],
  ["tests", "Tests"],
  ["synthese", "Synthèse"],
  ["traitement", "Suite"]
];
const DECISIONS = ["Poursuivre", "Faire progresser", "Alléger", "Fin de traitement"];

export function mountGuide(app, ctx){
  const { S, K, B, BC, TC, patient } = ctx;
  const prevS = () => ctx.opts().prev || null;
  const suivi = () => S.type !== "initial" && !!prevS();
  /* Deux modes (S.mode) : « rapide » (5 étapes, par défaut pour un nouveau bilan) et « complet »
     (entretien, questions ciblées, tests liés au motif, synthèse). Un bilan commencé avant cette version
     s'ouvre en complet. S.approf = afficher aussi les tests sans lien avec le motif (étape Tests). */
  S.q = S.q || {}; S.c = S.c || {}; S.f = S.f || {}; S.pain = S.pain || {}; S.cl = S.cl || {};
  if(!S.mode) S.mode = !S.gstep && !(S.c.patho || []).length && !Object.keys(S.pain).length ? "rapide" : "complet";
  const rapide = () => S.mode === "rapide" && !suivi();
  const ST = () => {
    if(suivi()) return STEPS_SUIVI;
    if(rapide()) return STEPS_RAPIDE;
    const regs = B.bilanRegions(S), douleur = regs.length > 0 || Object.keys(S.pain || {}).length > 0;
    return STEPS.filter(([k]) => (k !== "cible" || regs.length) && (k !== "douleur" || douleur));
  };
  const ui = { key: S.gstep, hypAuto: false, ptMode: false, mq: "", mopen: new Set(), step: Math.max(0, ST().findIndex(s => s[0] === S.gstep)), view: "face", sel: null,
    modeles: null, lib: null, choix: {}, gen: null, seed: 1, loading: false };
  if(ui.step < 0) ui.step = 0;

  const root = document.createElement("div");
  root.className = "g-wrap";
  app.innerHTML = "";
  app.appendChild(root);

  const changed = () => ctx.changed();
  const has = (arr, v) => (arr || []).includes(v);
  const toggle = (arr, v) => { const i = arr.indexOf(v); i < 0 ? arr.push(v) : arr.splice(i, 1); return i < 0; };

  /* ---------- Briques ---------- */

  const chipsMulti = (key, opts, store = "c") => `<div class="g-chips">${opts.map(o =>
    `<button type="button" class="g-chip" data-${store === "c" ? "gc" : "gm"}="${esc(key)}" data-v="${esc(o)}" aria-pressed="${has(store === "c" ? S.c[key] : S.q[key], o)}">${esc(o)}</button>`).join("")}</div>`;

  /* ---------- Motifs : recherche, choisis, fréquents, puis par groupe ---------- */
  const sansAccent = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const chipMotif = m => `<button type="button" class="g-chip" data-gc="patho" data-v="${esc(m)}" aria-pressed="${has(S.c.patho, m)}">${esc(m)}</button>`;
  function motifsListe(){
    const q = sansAccent(ui.mq).trim();
    if(q){
      const mots = q.split(/\s+/);
      const res = K.MOTIFS.flatMap(([g, l]) => l.map(x => [x[0], g])).filter(([m, g]) => mots.every(w => sansAccent(m + " " + g).includes(w)));
      return res.length ? `<div class="g-chips">${res.map(([m]) => chipMotif(m)).join("")}<button type="button" class="g-chip g-chip-ic" data-gautreok="${esc(ui.mq.trim())}">${icon("plus")}Autre : « ${esc(ui.mq.trim())} »</button></div>`
        : `<p class="g-hint">Aucun motif de la liste ne correspond.</p><div class="g-chips"><button type="button" class="g-chip g-chip-ic" data-gautreok="${esc(ui.mq.trim())}">${icon("plus")}Ajouter « ${esc(ui.mq.trim())} » comme motif</button></div>`;
    }
    const choisis = S.c.patho || [];
    const autre = `<button type="button" class="g-chip g-chip-ic" data-gautre aria-pressed="${!!ui.autre}">${icon("edit")}Autre…</button>`;
    return `${K.MOTIFS_FREQUENTS?.length ? `<div class="g-grp-t">Les plus fréquents</div><div class="g-chips">${K.MOTIFS_FREQUENTS.map(chipMotif).join("")}${autre}</div>` : `<div class="g-chips">${autre}</div>`}
      ${ui.autre ? `<div class="g-autre" style="display:flex;gap:8px;margin:8px 0 4px;flex-wrap:wrap"><input class="input" data-gautrein type="text" placeholder="Écrivez le motif (s'il n'est pas dans la liste)" style="flex:1 1 240px" autocomplete="off"><button type="button" class="btn primary" data-gautreok="">${icon("check")}Ajouter</button></div>` : ""}
      ${K.MOTIFS.map(([g, l]) => {
        const n = l.filter(x => choisis.includes(x[0])).length;
        return `<details class="g-grp" data-grp="${esc(g)}" ${n || ui.mopen.has(g) ? "open" : ""}><summary>${esc(g)}${n ? ` <span class="g-auto">${n}</span>` : ""}</summary><div class="g-chips">${l.map(x => chipMotif(x[0])).join("")}</div></details>`;
      }).join("")}`;
  }
  function motifsHTML(){
    const choisis = S.c.patho || [];
    return `${choisis.length ? `<div class="g-grp-t">Choisi${choisis.length > 1 ? "s" : ""}</div><div class="g-chips">${choisis.map(chipMotif).join("")}</div>` : ""}
      <input class="input g-search" type="search" data-gmq placeholder="Rechercher un motif (épaule, prothèse, vertige, entorse…)" value="${esc(ui.mq)}" autocomplete="off">
      <div id="g-motifs">${motifsListe()}</div>
      <p class="g-hint">Le motif précis oriente les questions, les tests et le traitement proposés : choisissez le plus précis possible.</p>`;
  }

  function question([id, , q, opts, multi]){
    const v = S.q[id];
    return `<div class="g-q">
      <div class="g-qt">${esc(q)}${multi ? `<span class="g-multi">plusieurs choix</span>` : ""}</div>
      <div class="g-chips">${opts.map(o => `<button type="button" class="g-chip" data-${multi ? "gm" : "g1"}="${esc(id)}" data-v="${esc(o)}" aria-pressed="${multi ? has(v, o) : v === o}">${esc(o)}</button>`).join("")}</div>
    </div>`;
  }

  const yesNo = (key, label, extra = "") => {
    const v = S.q[key];
    return `<div class="g-yn ${v === "Oui" ? "oui" : ""}">
      <span class="g-ynl">${esc(label)}${extra}</span>
      <span class="g-ynb"><button type="button" data-yn="${esc(key)}" data-v="Oui" aria-pressed="${v === "Oui"}">Oui</button><button type="button" data-yn="${esc(key)}" data-v="Non" aria-pressed="${v === "Non"}">Non</button></span>
    </div>`;
  };

  const regions = () => B.bilanRegions(S);
  const zonesTestees = () => {
    const z = Object.keys(S.pain).filter(n => B.regionOf(n));
    B.pseudoZones(S).forEach(n => { if(!z.includes(n)) z.push(n); });
    return z;
  };
  const regOfZone = n => B.regionOf(n);

  /* Hypothèses possibles par région (indices de l'entretien, tests positifs), en puces à cocher */
  const hypsChips = regs => regs.map(reg => {
    const r = K.REG[reg], o = B.orientation(S, reg);
    const zs = B.zonesOfRegion(S, reg);
    return `<div class="g-q"><div class="g-qt">${esc(r.n)}</div><div class="g-chips">${o.map(h => {
      const pos = r.T.filter(t => t[1].includes(h.k) && zs.some(z => (S.cl[z]?.t || {})[t[0]] === 1)).map(t => t[0]);
      const lab = h.label + (h.score ? ` · ${h.pour.length} indice${h.pour.length > 1 ? "s" : ""}` : "") + (pos.length ? ` · test + : ${pos.join(", ")}` : "");
      return `<button type="button" class="g-chip" data-gc="hyp" data-v="${esc(h.label)}" aria-pressed="${has(S.c.hyp, h.label)}">${esc(lab)}</button>`;
    }).join("")}</div></div>`;
  }).join("");

  /* ---------- Étapes ---------- */

  const views = {
    motif(){
      return `<h2 class="g-h">${suivi() ? "Bilan de suivi" : "Pourquoi venez-vous ?"}</h2>${suivi() ? `<p class="g-hint">Pré-rempli d'après le bilan du ${esc(B.fmtISO(ctx.opts().prevDate))} : on ne note que ce qui a changé.</p>` : ""}
        <div class="g-q"><div class="g-qt">Type de bilan</div>
          <div class="g-chips">${B.BTYPES.map(([v, l]) => `<button type="button" class="g-chip" data-gtype="${v}" aria-pressed="${S.type === v}">${esc(l)}</button>`).join("")}</div></div>
        <div class="g-q"><div class="g-qt">Motif<span class="g-multi">plusieurs choix</span></div>${K.MOTIFS?.length ? motifsHTML() : chipsMulti("patho", K.sec("patho")[2])}</div>`;
    },

    zones(){
      const z = Object.entries(S.pain), n = ui.sel, p = n && S.pain[n];
      return `<h2 class="g-h">Où avez-vous mal ?</h2>
        <div class="g-zones">
          <div class="g-body">
            <div class="g-chips g-seg">${["face", "dos"].map(v => `<button type="button" class="g-chip" data-gview="${v}" aria-pressed="${ui.view === v}">${v === "face" ? "Face" : "Dos"}</button>`).join("")}</div>
            <svg class="body-svg${ui.ptMode ? " pt-mode" : ""}" viewBox="0 0 200 430" role="img" aria-label="Schéma corporel">${BC.bodySVG({ Z:K.Z, R:K.R, view:ui.view, pain:S.pain, sel:ui.ptMode ? null : n, color:evaColor, pts:S.pts || [] })}</svg>
            <div class="g-chips g-seg g-ptsw" role="group" aria-label="Ce que le toucher ajoute">
              <button type="button" class="g-chip" data-gptmode="0" aria-pressed="${!ui.ptMode}">${icon("target")}Zone</button>
              <button type="button" class="g-chip" data-gptmode="1" aria-pressed="${ui.ptMode}">${icon("plus")}Point précis</button>
            </div>
          </div>
          <div class="g-zpanel">
            ${ui.ptMode ? `<p class="g-ori">${icon("plus")}<span>Touchez l'endroit exact sur le schéma : une petite croix numérotée s'ajoute. Touchez une croix pour l'enlever.</span></p>` : ""}
            ${(S.pts || []).length ? `<div class="g-pts"><span>${icon("plus")}<strong>${S.pts.length}</strong> point${S.pts.length > 1 ? "s" : ""} précis (${["face", "dos"].filter(v => S.pts.some(q => q.v === v)).map(v => v === "face" ? "face" : "dos").join(" et ")})</span><button type="button" class="btn ghost sm" data-gptclear>${icon("trash")}Effacer</button></div>` : ""}
            ${p && !ui.ptMode ? `<div class="g-q"><div class="g-qt">${esc(n)} : intensité (EVA)${prevS()?.pain?.[n] ? `<span class="g-multi">au dernier bilan : ${esc(prevS().pain[n].eva)}/10</span>` : ""}</div>
                <div class="g-eva">${[...Array(11).keys()].map(i => `<button type="button" data-geva="${i}" style="--c:${evaColor(i)}" aria-pressed="${p.eva === i}">${i}</button>`).join("")}</div></div>
              <div class="g-q"><div class="g-qt">Type de douleur<span class="g-multi">plusieurs choix</span></div>
                <div class="g-chips">${K.TYPES.map(t => `<button type="button" class="g-chip" data-gptype="${esc(t)}" aria-pressed="${has(p.types, t)}">${esc(t)}</button>`).join("")}</div></div>
              <button type="button" class="btn ghost sm" data-grm>${icon("trash")}Retirer ${esc(n)}</button>`
            : ui.ptMode ? "" : `${!z.length && regions().length ? `<p class="g-ori">${icon("target")}<span>Motif : <strong>${regions().map(r => esc(K.REG[r].n)).join(", ")}</strong>. Touchez la zone et le côté sur le schéma, ou passez à la suite : les questions et tests de cette région seront proposés.</span></p>` : ""}<p class="g-hint">${suivi() && z.length ? "Zones reprises du dernier bilan : touchez chacune pour noter la douleur d'aujourd'hui." : z.length ? "Touchez une zone pour la modifier, ou une autre zone pour l'ajouter." : "Touchez la zone douloureuse sur le schéma."}</p>`}
            ${z.length ? `<div class="g-qt" style="margin-top:18px">Zones notées</div><div class="g-chips">${z.map(([zn, q]) => `<button type="button" class="g-chip" data-gpick="${esc(zn)}" aria-pressed="${zn === n}"><span class="eva-pill" style="--c:${evaColor(q.eva)}"><i></i>${esc(zn)} · ${q.eva}${prevS()?.pain?.[zn] ? ` <span class="faint">(avant ${esc(prevS().pain[zn].eva)})</span>` : ""}</span></button>`).join("")}</div>` : ""}
          </div>
        </div>`;
    },

    evolution(){
      const P = prevS() || {}, d = ctx.opts().prevDate;
      const Q = (id, q, opts, multi) => question([id, "suivi", q, opts, multi]);
      const mes = K.MES.filter(([k]) => k !== "m_nprs");
      return `<h2 class="g-h">Depuis le dernier bilan${d ? ` (${esc(B.fmtISO(d))})` : ""}</h2>
        ${Q("ressenti", "Comment ça va depuis le dernier bilan ?", ["Beaucoup mieux", "Mieux", "Pareil", "Moins bien"])}
        ${Q("observance", "Exercices à la maison", ["Tous les jours ou presque", "Plusieurs fois par semaine", "Rarement", "Pas du tout"])}
        <p class="g-hint">Réponses reprises du dernier bilan : changez seulement ce qui a évolué.</p>
        ${K.ENT.G.filter(g => ["horaire", "sommeil", "avq", "travail", "sport"].includes(g[0])).map(question).join("")}
        <section class="g-card"><h3>Questionnaires</h3>
          <p class="g-hint">Remplissez ceux refaits aujourd'hui. Valeur du dernier bilan en gris.</p>
          <div class="mes-grid">${mes.map(([k, l]) => `<div class="field"><label for="g-${k}">${esc(l)}${String(P.f?.[k] ?? "").trim() !== "" ? ` <span class="faint">· avant ${esc(P.f[k])}</span>` : ""}</label><input class="input" id="g-${k}" data-gf="${k}" inputmode="decimal" value="${esc(S.f[k] ?? "")}"></div>`).join("")}</div>
        </section>`;
    },

    /* ---------- Bilan rapide ---------- */
    patient(){
      const regs = regions();
      const rfs = regs.map(reg => {
        const r = K.REG[reg], zs = B.zonesOfRegion(S, reg);
        const rfOn = r.RF.filter(x => zs.some(z => has(B.zoneState(S, z).s, x)));
        return `<div class="g-q"><div class="g-qt">${esc(r.n)}<span class="g-multi">touchez ceux qui sont présents</span></div>
          <div class="g-chips">${r.RF.map(x => `<button type="button" class="g-chip rf" data-grf="${esc(reg)}" data-v="${esc(x)}" aria-pressed="${rfOn.includes(x)}">${esc(x)}</button>`).join("")}</div>
          ${rfOn.length ? `<div class="notice danger" style="margin-top:12px">${icon("alert")}<span><strong>${esc(r.RFm)}</strong></span></div>` : ""}</div>`;
      }).join("");
      return `<h2 class="g-h">Le patient</h2>
        <section class="g-card"><h3>${icon("heart")}Antécédents</h3>
          ${chipsMulti("atcd", K.sec("atcd")[2])}
          <textarea class="textarea g-txt" data-gf="atcd" rows="2" placeholder="Autres antécédents, opérations, date… (ou dictez avec le micro)">${esc(S.f.atcd || "")}</textarea></section>
        <section class="g-card"><h3>${icon("list")}Traitements en cours</h3>
          ${chipsMulti("medic", K.sec("medic")[2])}
          <textarea class="textarea g-txt" data-gf="medic" rows="2" placeholder="Médicaments, autres soins en cours…">${esc(S.f.medic || "")}</textarea></section>
        <section class="g-card g-rf"><h3>${icon("alert")}Drapeaux rouges</h3>
          ${rfs || `<p class="g-hint" style="margin:0">Choisissez un motif pour voir les drapeaux rouges de la région.</p>`}</section>`;
    },

    objectifs(){
      return `<h2 class="g-h">Objectifs et remarques</h2>
        <section class="g-card"><h3>${icon("target")}Objectifs du patient</h3>
          ${chipsMulti("obj", K.sec("obj")[2])}</section>
        <section class="g-card"><h3>${icon("layers")}Traitement prévu</h3>
          ${chipsMulti("plan", K.sec("plan")[2])}
          <p class="g-hint" style="margin:10px 0 0">Séances par semaine, durée et programme d'exercices : à l'étape suivante.</p></section>
        <section class="g-card"><h3>${icon("edit")}Remarque libre</h3>
          <textarea class="textarea g-txt" data-gf="concl" rows="4" placeholder="Ce qui compte pour la suite : contexte, impression clinique, précision… Touchez le champ puis « Dicter » pour parler au lieu d'écrire.">${esc(S.f.concl || "")}</textarea></section>`;
    },

    histoire(){
      return `<h2 class="g-h">Histoire du problème</h2>${K.ENT.G.filter(g => g[1] === "histoire").map(question).join("")}`;
    },

    douleur(){
      const neuro = S.q.pares === "Oui" || S.q.irrad === "Descend dans le bras ou la jambe" || Object.values(S.pain).some(p => has(p.types, "Neuropathique"));
      const d4 = (S.c.dn4 || []).length;
      return `<h2 class="g-h">La douleur</h2>${K.ENT.G.filter(g => g[1] === "douleur").map(question).join("")}
        ${neuro ? `<div class="g-q g-box"><div class="g-qt">DN4 : douleur neuropathique ? <span class="badge ${d4 >= 4 ? "warn" : ""}">${d4}/10${d4 >= 4 ? " · probable" : ""}</span></div>
          <p class="g-hint">Proposé car la douleur irradie ou s'accompagne de fourmillements. Seuil ≥ 4 (Bouhassira 2005).</p>${chipsMulti("dn4", K.sec("dn4")[2])}</div>` : ""}`;
    },

    cible(){
      const regs = regions();
      if(!regs.length) return `<h2 class="g-h">Questions ciblées</h2><p class="g-hint">Pas de questions ciblées pour l'instant : notez une zone (genou, épaule, dos, nuque, cheville, hanche, coude, main, dorsales, thorax) ou cochez « Vertiges », « Neurologie », « Mâchoire (ATM) » ou « Dorsalgie » dans le motif.</p>`;
      return `<h2 class="g-h">Questions ciblées</h2>` + regs.map(reg => {
        /* Bilan rapide après une opération : les questions d'orientation diagnostique ne servent pas, seuls les drapeaux rouges restent */
        const r = K.REG[reg], qs = !S.approf && TX.isPostOp(S) ? [] : (K.ENT.REGQ[reg] || []);
        const zs = B.zonesOfRegion(S, reg);
        const rfOn = r.RF.filter(x => zs.some(z => has(B.zoneState(S, z).s, x)));
        return `<section class="g-card">
          <h3>${esc(r.n)}</h3>
          ${qs.length ? `<div class="g-yns">${qs.map(([id, q]) => yesNo(reg + ":" + id, q)).join("")}</div>` : ""}
          <div class="g-qt" style="margin-top:16px">Drapeaux rouges<span class="g-multi">touchez ceux qui sont présents</span></div>
          <div class="g-chips">${r.RF.map(x => `<button type="button" class="g-chip rf" data-grf="${esc(reg)}" data-v="${esc(x)}" aria-pressed="${rfOn.includes(x)}">${esc(x)}</button>`).join("")}</div>
          ${rfOn.length ? `<div class="notice danger" style="margin-top:12px">${icon("alert")}<span><strong>${esc(r.RFm)}</strong></span></div>` : ""}
        </section>`;
      }).join("");
    },

    vie(){
      return `<h2 class="g-h">Vie quotidienne et contexte</h2>${K.ENT.G.filter(g => g[1] === "vie").map(question).join("")}
        <div class="g-q"><div class="g-qt">Antécédents<span class="g-multi">plusieurs choix</span></div>${chipsMulti("atcd", K.sec("atcd")[2])}</div>
        <div class="g-q"><div class="g-qt">Médicaments<span class="g-multi">plusieurs choix</span></div>${chipsMulti("medic", K.sec("medic")[2])}</div>`;
    },

    tests(){
      const zs = zonesTestees();
      const reco = TC.tfRecommandes(S, K);
      const tfAvant = prevS()?.f || {};
      const ordre = [...reco], rang = t => { const i = ordre.indexOf(t[0]); return i < 0 ? 99 : i; };
      const tfVu = t => reco.has(t[0]) || (S.f[t[0]] ?? "") !== "" || String(tfAvant[t[0]] ?? "") !== "";
      const tf = (K.TF || []).filter(tfVu).sort((a, b) => rang(a) - rang(b));
      const tfAutres = S.approf ? (K.TF || []).filter(t => !tfVu(t)) : [];
      const postop = TX.isPostOp(S) || (S.c.patho || []).some(m => /Fracture/.test(m));
      const cliniques = zs.map(n => {
        const reg = regOfZone(n), r = K.REG[reg];
        if(!r) return "";
        const o = B.orientation(S, reg), score = Object.fromEntries(o.map(h => [h.k, h.score]));
        const avant = B.nomsActuels(prevS()?.cl?.[n]?.t, reg);
        const pri = t => Math.max(0, ...t[1].map(k => score[k] || 0)) + (avant[t[0]] ? 10 : 0);   // suivi : tests déjà faits d'abord
        const T = r.T.slice().sort((a, b) => pri(b) - pri(a));
        const top = T.filter(t => pri(t) > 0), rest = T.filter(t => !pri(t));
        const c = B.zoneState(S, n);
        const row = ([t, h, lrp, lrm]) => {
          const cur = c.t[t] || 0;
          return `<div class="g-test">
            <button type="button" class="g-tname" data-ginfo="${esc(t)}" data-greg="${esc(reg)}">${esc(t)}${icon("info")}</button>
            <span class="g-tmeta">${avant[t] ? `<span class="badge ${avant[t] > 0 ? "warn" : ""}">avant ${avant[t] > 0 ? "+" : "−"}</span> ` : ""}${esc(h.map(x => r.H[x]).join(", "))}${lrp != null || lrm != null ? ` · LR+ ${B.f1(lrp)} · LR− ${B.f1(lrm)}` : ""}</span>
            <span class="g-ynb g-pm">${[[1, "+", "Positif"], [-1, "−", "Négatif"]].map(([v, l, a]) => `<button type="button" data-gtz="${esc(n)}" data-tn="${esc(t)}" data-v="${v}" aria-pressed="${cur === v}" aria-label="${a}">${l}</button>`).join("")}</span>
          </div>`;
        };
        const ori = o.filter(h => h.score > 0);
        return `<section class="g-card">
          <h3>${esc(n)} <span class="badge lagon">${esc(r.n)}</span></h3>
          ${ori.length ? `<p class="g-ori">${icon("target")}<span>D'après le motif et l'entretien : <strong>${ori.map(h => esc(h.label)).join(", ")}</strong></span></p>` : postop && !S.approf ? `<p class="g-hint">Après une opération ou une fracture : amplitudes, force, œdème, cicatrice et tests fonctionnels ci-dessous suffisent en général.</p>` : `<p class="g-hint">Pas d'hypothèse particulière d'après le motif et l'entretien.</p>`}
          ${top.length ? `<div class="g-qt">${Object.keys(avant).length ? "À refaire (faits au dernier bilan) et prioritaires" : "À faire en priorité"}</div>${top.map(row).join("")}` : ""}
          ${rest.length ? (top.length || (!S.approf && !Object.keys(avant).length)
            ? `<details class="g-more" ${!top.length && rest.some(t => c.t[t[0]]) ? "open" : ""}><summary>${top.length ? "Autres tests" : postop ? "Tests spécifiques (en général inutiles après une opération ou une fracture récente)" : "Tests de dépistage (facultatifs)"} (${rest.length})</summary>${rest.map(row).join("")}</details>`
            : rest.map(row).join("")) : ""}
        </section>`;
      }).join("");
      return `<h2 class="g-h">Tests</h2>
        ${cliniques || `<p class="g-hint">Pas de tests cliniques pour les zones notées.</p>`}
        ${tf.length || tfAutres.length ? `<section class="g-card"><h3>Tests fonctionnels conseillés</h3>
          <p class="g-hint">Remplissez seulement ceux réalisés. Touchez le nom pour le protocole et la vidéo.</p>
          <div class="mes-grid">${tf.map(([k, nom, u]) => `<div class="field"><label for="g-${k}"><button class="t-name" type="button" data-tf="${esc(nom)}" style="font-size:inherit">${icon("info")}${esc(nom)}</button> <span class="faint">(${esc(u)})${String(tfAvant[k] ?? "") !== "" ? ` · avant ${esc(tfAvant[k])}` : ""}</span>${/\(LSI\)/.test(nom) ? ` <button class="btn sm ghost" type="button" data-lsi="${esc(nom)}" style="min-height:0;padding:2px 8px">Calculer</button>` : ""}</label><input class="input" id="g-${k}" data-gf="${k}" inputmode="decimal" value="${esc(S.f[k] ?? "")}"></div>`).join("") || `<p class="g-hint">Aucun test fonctionnel particulier pour ce motif.</p>`}</div>
          ${tfAutres.length ? `<details class="g-more"><summary>Autres tests fonctionnels (${tfAutres.length})</summary><div class="mes-grid">${tfAutres.map(([k, nom, u]) => `<div class="field"><label for="g-${k}"><button class="t-name" type="button" data-tf="${esc(nom)}" style="font-size:inherit">${icon("info")}${esc(nom)}</button> <span class="faint">(${esc(u)})</span>${/\(LSI\)/.test(nom) ? ` <button class="btn sm ghost" type="button" data-lsi="${esc(nom)}" style="min-height:0;padding:2px 8px">Calculer</button>` : ""}</label><input class="input" id="g-${k}" data-gf="${k}" inputmode="decimal" value="${esc(S.f[k] ?? "")}"></div>`).join("")}</div></details>` : ""}
        </section>` : ""}
        <button type="button" class="btn ghost sm" data-gapprof>${icon("eye")}${S.approf ? "Ne montrer que les tests liés au motif" : "Voir tous les tests de la région (y compris sans lien avec le motif)"}</button>
        <button type="button" class="btn ghost sm" data-gaddtest>${icon("plus")}Ajouter un test à l'appli</button>`;
    },

    synthese(){
      const regs = regions();
      /* Hypothèse la plus probable (motif + entretien + tests) cochée d'office, une fois */
      if(!ui.hypAuto && !(S.c.hyp || []).length){
        const auto = regs.map(reg => B.orientation(S, reg)[0]).filter(h => h && h.score > 0).map(h => h.label);
        if(auto.length){ S.c.hyp = auto; changed(); }
      }
      ui.hypAuto = true;
      const hyps = hypsChips(regs);
      return `<h2 class="g-h">Synthèse</h2>
        ${hyps ? `<div class="g-q"><div class="g-qt" style="font-size:var(--fs-md)">Hypothèse retenue<span class="g-multi">indices de l'entretien et tests positifs</span></div></div>${hyps}` : ""}
        <div class="g-q"><div class="g-qt">Objectifs<span class="g-multi">plusieurs choix</span></div>${chipsMulti("obj", K.sec("obj")[2])}</div>
        <div class="g-q"><div class="g-qt">Traitement prévu<span class="g-multi">plusieurs choix</span></div>${chipsMulti("plan", K.sec("plan")[2])}</div>
        <details class="g-more" ${S.f.concl ? "open" : ""}><summary>Ajouter une note (facultatif)</summary>
          <textarea class="textarea" data-gf="concl" rows="3" placeholder="Diagnostic kiné, précision…">${esc(S.f.concl || "")}</textarea></details>
        <p class="g-hint" style="margin-top:18px">Étape suivante : la proposition de traitement (plan kiné et programme d'exercices).</p>`;
    },

    traitement(){
      const P = TX.proposition(S, K, B);
      if(!S.tx?.init){ S.tx = { ...(S.tx || {}), init:true, axes: P.axes.slice() }; changed(); }
      S.tx.avis = P.avis;
      const p = P.profil, a = p.auto, t = S.tx;
      const opt = (key, vals, cur, auto, fmt = v => v) => `<div class="g-chips">${vals.map(v => `<button type="button" class="g-chip" data-gtx="${key}" data-v="${esc(String(v))}" aria-pressed="${cur === v}">${esc(fmt(v))}${auto === v ? `<span class="g-auto">proposé</span>` : ""}</button>`).join("")}</div>`;
      const axesTous = [...new Set([...P.axes, ...(t.axes || [])])];
      if(!ui.modeles && !ui.loading) chargerTraitement();

      const lieu = p.lieu;
      const groupes = ui.modeles ? TX.modelesPour(P.modeles, ui.modeles, lieu) : [];
      const autres = ui.modeles ? TX.modelesPour(P.autres, ui.modeles, lieu) : [];
      const carte = (g, gi, zone) => {
        const m = g.items.find(x => x.id === ui.choix[g.nom]) || TX.choisirModele(g.items, p.niveau, p.aide);
        const aides = [...new Set(g.items.map(x => x.aide || ""))];
        const memeAide = g.items.filter(x => (x.aide || "") === (m.aide || ""));
        const pAide = p.aide && p.aide !== "Sans aide" ? p.aide : "";
        const lAides = aides.length > 1 ? `<div class="g-chips g-lv">${aides.map(a => { const c = g.items.filter(x => (x.aide || "") === a); const x = c.find(y => y.niveau === m.niveau) || c[0]; return `<button type="button" class="g-chip" data-gmodlv="${esc(g.nom)}" data-v="${esc(x.id)}" aria-pressed="${a === (m.aide || "")}">${esc(a || "Sans aide")}${a === pAide ? `<span class="g-auto">proposé</span>` : ""}</button>`; }).join("")}</div>` : "";
        const imgs = m.exercices.slice(0, 5).map(e => exerciseImage(e)).filter(Boolean);
        const pris = t.prog?.nom === m.titre;
        return `<div class="g-model ${pris ? "pris" : ""}">
          <div class="g-mtop"><strong>${esc(g.nom)}</strong>${m.mine ? `<span class="badge">votre modèle</span>` : ""}${pris ? `<span class="badge ok">${icon("check")}choisi</span>` : ""}</div>
          ${lAides}<div class="g-chips g-lv">${memeAide.map(x => `<button type="button" class="g-chip" data-gmodlv="${esc(g.nom)}" data-v="${esc(x.id)}" aria-pressed="${x.id === m.id}">${esc(x.niveau ? "Niveau " + x.niveau : "Sans niveau")}${x.doublon ? ` (${x.doublon})` : ""}${x.niveau === p.niveau ? `<span class="g-auto">proposé</span>` : ""}</button>`).join("")}</div>
          <div class="g-thumbs">${imgs.map(src => `<img src="${esc(src)}" alt="" loading="lazy">`).join("")}<span class="g-nb">${m.exercices.length} exercices</span></div>
          <button type="button" class="btn primary" data-gusemod="${esc(zone)}" data-i="${gi}" data-id="${esc(m.id)}">${icon("check")}Utiliser ce modèle</button>
        </div>`;
      };
      /* Meilleur modèle : celui de l'hypothèse, sinon le plus proche de la région */
      const best = groupes[0] || autres[0] || null;
      const proche = !groupes.length && !!autres.length;
      const reste = [...groupes, ...autres].filter(g => g !== best);
      /* Sur mesure composé d'office, à côté du modèle ; recomposé si l'hypothèse, la zone, le lieu ou le niveau changent */
      const cleGen = JSON.stringify([P.pathos, P.zones, lieu, p.niveau, P.post, p.aide]);
      if(ui.genCle !== cleGen){ ui.gen = null; ui.genCle = cleGen; }
      if(ui.lib && !ui.gen && !P.stop){
        ui.gen = TX.composer(ui.lib.list, { pathos:P.pathos, zones:P.zones, lieu, niveau:p.niveau, seed:ui.seed, visible:ui.lib.visible, postop:P.post, aide:p.aide });
      }
      const gen = ui.gen;
      const titreSM = (P.hyps[0]?.label || P.pathos[0] || "Programme") + " · sur mesure";
      return `<h2 class="g-h">Proposition de traitement</h2>
        ${P.rf ? `<div class="notice danger" style="margin-bottom:12px">${icon("alert")}<span><strong>${esc(P.rfTexte || "")}</strong></span></div>` : ""}
        ${P.avis.length ? `<div class="notice warn" style="margin-bottom:12px">${icon("alert")}<span>${P.avis.map(esc).join("<br>")}</span></div>` : ""}

        ${suivi() ? `<section class="g-card">
          <h3>Décision</h3>
          <p class="g-hint">${S.q.ressenti ? `Ressenti du patient : <strong>${esc(S.q.ressenti.toLowerCase())}</strong>. ` : ""}${(() => { const ev = B.compare(prevS(), S).filter(e => e.sens); return ev.length ? `Depuis le dernier bilan : ${ev.map(e => esc(e.label.replace(/\s*\([^)]*\)$/, "")) + (e.sens === "mieux" ? " mieux" : " moins bien")).join(", ")}.` : ""; })()}</p>
          <div class="g-chips">${DECISIONS.map(v => `<button type="button" class="g-chip" data-gdec="${esc(v)}" aria-pressed="${S.tx?.decision === v}">${esc(v)}</button>`).join("")}</div>
          ${S.tx?.decision === "Faire progresser" ? `<p class="g-hint" style="margin-top:8px">Choisissez le niveau suivant dans « Programme d'exercices » ci-dessous.</p>` : ""}
        </section>` : ""}
        <section class="g-card">
          <h3>Profil du patient</h3>
          ${rapide() && regions().length ? `<div class="g-q"><div class="g-qt">Hypothèse<span class="g-multi">facultatif : affine les axes et les modèles</span></div></div>${hypsChips(regions())}` : ""}
          <p class="g-hint">${P.hyps.length ? `Hypothèse${P.hyps.length > 1 ? "s" : ""} : <strong>${P.hyps.map(h => esc(h.label)).join(", ")}</strong>${P.hyps.some(h => !h.retenue) ? " (d'après l'entretien, à confirmer dans la synthèse)" : ""}` : "Aucune hypothèse retenue : la proposition s'appuie sur le motif et les zones."}</p>
          ${(() => { const F = fichesPour({ hyps:P.hyps, regions:B.bilanRegions(S), motifs:B.motifs(S), postop:P.post }); return F.length ? `<p class="g-hint">${icon("book")} Manuel des preuves (doses, tests, scores) : ${F.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener"><strong>${esc(f.titre)}</strong></a> <span class="faint">(onglet ${esc(f.nomOnglet)})</span>`).join(", ")}</p>` : ""; })()}
          <div class="g-q"><div class="g-qt">Phase</div>${opt("phase", ["Aiguë", "Subaiguë", "Chronique"], p.phase, a.phase)}</div>
          <div class="g-q"><div class="g-qt">Irritabilité<span class="g-multi">douleur, nuit, repos, évolution, gêne</span></div>${opt("irrit", ["Élevée", "Modérée", "Faible"], p.irrit, a.irrit)}</div>
        </section>

        <section class="g-card">
          <h3>Plan de traitement kiné</h3>
          <div class="g-qt">Axes<span class="g-multi">pré-cochés d'après le bilan, touchez pour retirer ou ajouter</span></div>
          <div class="g-chips g-axes">${axesTous.map(x => `<button type="button" class="g-chip" data-gtxa="${esc(x)}" aria-pressed="${(t.axes || []).includes(x)}">${esc(x)}</button>`).join("") || `<span class="g-hint">${rapide() ? "Choisissez une hypothèse ci-dessus pour des axes ciblés." : "Choisissez une hypothèse dans la synthèse pour des axes ciblés."}</span>`}</div>
          ${P.eviter.length ? `<p class="g-eviter">${icon("alert")}<span><strong>Non recommandé :</strong> ${P.eviter.map(esc).join(" ; ")}</span></p>` : ""}
          <div class="g-q" style="margin-top:18px"><div class="g-qt">Séances au cabinet par semaine</div>${opt("freq", [1, 2, 3, 4], p.freq, a.freq)}</div>
          <div class="g-q"><div class="g-qt">Durée</div>${opt("sem", [4, 6, 8, 12], p.sem, a.sem, v => v + " semaines")}</div>
          <div class="g-q"><div class="g-qt">Bilan intermédiaire dans</div>${opt("reeval", [2, 4, 6, 8], p.reeval, a.reeval, v => v + " semaines")}</div>
          <button type="button" class="btn ghost sm" data-gact="txreset">${icon("repeat")}Recalculer la proposition</button>
        </section>

        <section class="g-card">
          <h3>Programme d'exercices</h3>
          <div class="g-q"><div class="g-qt">Où ?</div><div class="g-chips">${[["HEP", "À la maison · peu de matériel"], ["CABINET", "Au cabinet · tout le matériel"]].map(([v, l]) => `<button type="button" class="g-chip" data-gtx="lieu" data-v="${v}" aria-pressed="${lieu === v}">${l}</button>`).join("")}</div></div>
          <div class="g-q"><div class="g-qt">Niveau de départ</div>${opt("niveau", [1, 2, 3], p.niveau, a.niveau, v => "Niveau " + v)}</div>
          <div class="g-q"><div class="g-qt">Aide à la marche</div>${opt("aide", ["Sans aide", "1 canne", "2 cannes", "Déambulateur", "Au fauteuil", "Alité"], p.aide, p.aideAuto)}</div>
          ${t.prog ? `<p class="g-ori">${icon("check")}<span>Programme choisi : <strong>${esc(t.prog.nom)}</strong></span></p>` : ""}
          ${!ui.modeles ? `<p class="g-hint">${icon("clock")} Recherche des modèles et de la bibliothèque…</p>` : `
          <div class="g-qt">Deux propositions<span class="g-multi">choisissez, puis ajustez dans l'éditeur</span></div>
          <div class="g-duo">
            <div class="g-pick">
              <div class="g-tag">${icon("layers")}Modèle existant${proche ? ` <span class="g-multi">le plus proche pour la région</span>` : ""}</div>
              ${best ? carte(best, 0, "p") : `<div class="g-model"><p class="g-hint" style="margin:0">${P.stop ? "Avis médical d'abord : pas de programme proposé pour cette hypothèse." : `Pas de modèle ${lieu === "HEP" ? "maison" : "cabinet"} pour cette région. Le programme sur mesure est à côté.`}</p></div>`}
            </div>
            <div class="g-pick">
              <div class="g-tag">${icon("sparkle")}Sur mesure</div>
              ${gen && gen.length ? `<div class="g-model">
                <div class="g-mtop"><strong>${esc(titreSM)}</strong><span class="badge">niveau ${p.niveau}</span></div>
                <ol class="g-genlist">${gen.map(e => `<li>${exerciseImage(e) ? `<img src="${esc(exerciseImage(e))}" alt="" loading="lazy">` : ""}<span>${esc(e.nom)}<small>${esc((e.types || []).slice(0, 2).join(", "))}</small></span></li>`).join("")}</ol>
                <button type="button" class="btn" data-gact="gen">${icon("repeat")}Autre proposition</button>
                <button type="button" class="btn primary" data-gact="genuse">${icon("check")}Utiliser ce programme</button>
              </div>`
              : P.stop ? `<div class="g-model"><p class="g-hint" style="margin:0">Avis médical d'abord.</p></div>`
              : ui.lib ? `<div class="g-model"><p class="g-hint" style="margin:0">Pas assez d'exercices trouvés dans la bibliothèque pour cette zone.</p><button type="button" class="btn" data-gact="gen">${icon("repeat")}Réessayer</button></div>`
              : `<div class="g-model"><p class="g-hint" style="margin:0">${icon("clock")} Composition…</p></div>`}
            </div>
          </div>
          <p class="g-hint" style="margin-top:10px">Les deux s'ouvrent dans l'éditeur avec ce patient : vous retirez, ajoutez ou dosez chaque exercice avant l'envoi.</p>
          ${reste.length ? `<details class="g-more"><summary>Autres modèles (${reste.length})</summary><div class="g-models">${reste.map((g, i) => carte(g, i, "a")).join("")}</div></details>` : ""}`}
        </section>

        <div class="g-actions">
          <button class="btn" type="button" data-gact="resume">${icon("file")}Voir le récapitulatif</button>
          <button class="btn" type="button" data-gact="pdf">${icon("pdf")}PDF</button>
          <button class="btn" type="button" data-gact="send">${icon("share")}Envoyer</button>
          <button class="btn" type="button" data-gact="conseils">${icon("book")}Fiche conseils patient</button>
          <button class="btn" type="button" data-gact="courrier">${icon("mail")}Lettre au médecin</button>
        </div>`;
    }
  };

  /* Modèles (fournis + cabinet) et bibliothèque : chargés à l'arrivée sur l'étape Traitement */
  async function chargerTraitement(){
    ui.loading = true;
    try{
      const [mods, lib] = await Promise.all([ctx.loadModeles(), ctx.loadLibrary().catch(() => null)]);
      ui.modeles = mods || []; ui.lib = lib;
    }catch(e){ console.warn(e); ui.modeles = []; }
    ui.loading = false;
    if(ST()[ui.step][0] === "traitement") refresh();
  }

  function utiliser(nom, exercices, series, src, origine = null){
    const p = TX.profil(S);
    S.tx.prog = { nom, src };
    changed();
    ctx.useProgram({ nom, series: series || 1, exercices }, { semaines: p.sem, parSemaine: p.lieu === "HEP" ? 3 : p.freq, origine, ou: p.lieu === "CABINET" ? "cabinet" : "maison" });
  }

  /* ---------- Rendu ---------- */

  function render(){
    const L = ST(), ki = L.findIndex(s => s[0] === ui.key);
    ui.step = ki >= 0 ? ki : Math.min(ui.step, L.length - 1);
    const k = L[ui.step][0];
    ui.key = k;
    S.gstep = k;
    root.innerHTML = `
      <div class="g-top">
        <div class="g-id"><strong>${esc(B.typeLabel(S.type))}</strong><span>${esc(nomAffiche(patient.nom))}</span><span id="st" class="save-st"></span></div>
        <div class="row" style="--gap:8px">${suivi() ? "" : `<div class="g-mode" role="group" aria-label="Type de bilan"><button type="button" data-gmode="rapide" aria-pressed="${rapide()}" title="L'essentiel : motif, patient, douleur, objectifs, traitement">${icon("sparkle")}Rapide</button><button type="button" data-gmode="complet" aria-pressed="${!rapide()}" title="Entretien, questions ciblées, tests liés au motif, synthèse">${icon("layers")}Complet</button></div>`}<button class="btn sm" type="button" data-gact="photos">${icon("camera")}Photos<span class="badge" data-ph-n hidden></span></button>
        <button class="btn sm" type="button" data-gact="full">${icon("list")}Vue complète</button></div>
      </div>
      <nav class="g-steps" aria-label="Étapes du bilan">${ST().map(([sk, l], i) => `<button type="button" data-gstep="${i}" aria-current="${i === ui.step ? "step" : "false"}" class="${stepDone(sk) ? "done" : ""}"><b>${stepDone(sk) && i !== ui.step ? icon("check") : i + 1}</b><span>${esc(l)}</span></button>`).join("")}</nav>
      <div class="g-body-step${ui.anim ? " g-anim" : ""}">${views[k]()}</div>
      <div class="g-foot">
        <button class="btn" type="button" data-gnav="-1" ${ui.step === 0 ? "disabled" : ""}>${icon("back")}Précédent</button>
        <span class="g-count">${ui.step + 1} / ${ST().length}</span>
        ${ui.step < ST().length - 1
          ? `<button class="btn primary" type="button" data-gnav="1">Suivant${icon("chevron")}</button>`
          : `<button class="btn primary" type="button" data-gact="done">${icon("check")}Terminer</button>`}
      </div>`;
    ui.anim = false;
    ctx.majPhotos?.();
    ctx.statusAgain?.();
    root.querySelector('.g-steps [aria-current="step"]')?.scrollIntoView({ block:"nearest", inline:"center" });
  }

  function stepDone(k){
    const g = id => S.q[id] !== undefined && !(Array.isArray(S.q[id]) && !S.q[id].length);
    if(k === "motif") return (S.c.patho || []).length > 0;
    if(k === "evolution") return !!S.q.ressenti;
    if(k === "zones") return Object.keys(S.pain).length > 0;
    if(k === "histoire" || k === "douleur" || k === "vie") return K.ENT.G.filter(x => x[1] === k).some(x => g(x[0]));
    if(k === "cible") return regions().some(reg => (K.ENT.REGQ[reg] || []).some(([id]) => S.q[reg + ":" + id]));
    if(k === "tests") return Object.values(S.cl).some(c => Object.keys(c.t || {}).length) || (K.TF || []).some(t => (S.f[t[0]] ?? "") !== "");
    if(k === "synthese") return (S.c.hyp || []).length > 0 || (S.c.obj || []).length > 0;
    if(k === "traitement") return !!S.tx?.prog;
    if(k === "patient") return (S.c.atcd || []).length > 0 || (S.c.medic || []).length > 0 || !!String(S.f.atcd || S.f.medic || "").trim();
    if(k === "objectifs") return (S.c.obj || []).length > 0 || (S.c.plan || []).length > 0 || !!String(S.f.concl || "").trim();
    return false;
  }

  const go = i => {
    ui.step = Math.max(0, Math.min(ST().length - 1, i));
    ui.key = ST()[ui.step][0];
    ui.anim = true;
    render();
    window.scrollTo({ top:0, behavior:"smooth" });
    changed();
  };

  /* Re-rend seulement le contenu de l'étape (garde le défilement) */
  function refresh(){
    const y = scrollY;
    render();
    window.scrollTo(0, y);
  }

  /* ---------- Interactions ---------- */

  root.addEventListener("click", async e => {
    e.stopPropagation();
    /* Point précis : une croix là où l'on touche le schéma (toucher une croix l'enlève) */
    const svgB = ui.ptMode && e.target.closest("svg.body-svg");
    if(svgB){
      const pt = e.target.closest("[data-pt]");
      S.pts = S.pts || [];
      if(pt) S.pts.splice(Number(pt.dataset.pt), 1);
      else{ const c = BC.pointDuClic(svgB, e); if(c){ S.pts.push({ v:ui.view, ...c }); try{ navigator.vibrate?.(15); }catch(err){} } }
      changed(); refresh(); return;
    }
    const b = e.target.closest("button, [data-zone]");
    if(!b || !root.contains(b)) return;
    const d = b.dataset;

    if(d.gnav){ go(ui.step + Number(d.gnav)); return; }
    if(d.gstep){ go(+d.gstep); return; }
    if(d.gtype){ S.type = d.gtype; ui.step = Math.max(0, ST().findIndex(x => x[0] === S.gstep)); ui.key = ST()[ui.step][0]; changed(); refresh(); return; }
    if(d.gapprof !== undefined){ S.approf = !S.approf; changed(); refresh(); return; }
    if(d.gmode){
      if(S.mode === d.gmode) return;
      S.mode = d.gmode;
      const L = ST(), i = L.findIndex(x => x[0] === ui.key);
      ui.step = i >= 0 ? i : (d.gmode === "complet" ? Math.max(0, L.findIndex(x => x[0] === "histoire")) : Math.min(ui.step, L.length - 1));
      ui.key = L[ui.step][0];
      ui.anim = true; changed(); render(); window.scrollTo({ top:0, behavior:"smooth" });
      toast(d.gmode === "rapide" ? "Bilan rapide : l'essentiel en 5 étapes. Rien de ce qui est déjà noté n'est perdu." : "Bilan complet : entretien, tests liés au motif et synthèse. Ce qui est déjà noté est gardé.");
      return;
    }
    if(d.gptmode !== undefined){ ui.ptMode = d.gptmode === "1"; if(ui.ptMode) ui.sel = null; refresh(); return; }
    if(d.gptclear !== undefined){ S.pts = []; changed(); refresh(); return; }
    if(d.gautre !== undefined){ ui.autre = !ui.autre; refresh(); if(ui.autre) root.querySelector("[data-gautrein]")?.focus(); return; }
    if(d.gautreok !== undefined){
      const v = (d.gautreok || root.querySelector("[data-gautrein]")?.value || "").trim().replace(/\s+/g, " ");
      if(!v){ root.querySelector("[data-gautrein]")?.focus(); return; }
      const m = v.charAt(0).toUpperCase() + v.slice(1);
      S.c.patho = S.c.patho || [];
      if(!S.c.patho.includes(m)) S.c.patho.push(m);
      ui.autre = false; ui.mq = "";
      changed(); refresh(); return;
    }
    if(d.gc){
      const on = toggle(S.c[d.gc] = S.c[d.gc] || [], d.v);
      /* Le motif répond d'office à « Comment est-ce arrivé ? » (modifiable à l'étape Histoire) */
      if(d.gc === "patho" && on && !S.q.debut){
        if(/^Post-op|Après une opération|^Post-opératoire$/.test(d.v)) S.q.debut = "Après une opération";
        else if(/Entorse|Fracture|Luxation|Coup du lapin|Lésion musculaire/.test(d.v)) S.q.debut = "Traumatisme / accident";
      }
      /* Bilan rapide : une hypothèse choisie à l'étape Traitement recalcule les axes */
      if(d.gc === "hyp" && ui.key === "traitement" && S.tx) S.tx.init = false;
      changed(); refresh(); return;
    }
    if(d.gm){ toggle(S.q[d.gm] = Array.isArray(S.q[d.gm]) ? S.q[d.gm] : [], d.v); changed(); refresh(); return; }
    if(d.g1){ S.q[d.g1] === d.v ? delete S.q[d.g1] : (S.q[d.g1] = d.v); changed(); refresh(); return; }
    if(d.yn){ S.q[d.yn] === d.v ? delete S.q[d.yn] : (S.q[d.yn] = d.v); changed(); refresh(); return; }
    if(d.gview){ ui.view = d.gview; ui.sel = null; refresh(); return; }
    if(d.zone){
      if(!S.pain[d.zone]){ S.pain[d.zone] = { eva:5, types:[] }; changed(); }
      ui.sel = d.zone; refresh(); return;
    }
    if(d.gpick){
      ui.sel = d.gpick; ui.ptMode = false;
      if(!B.zones(ui.view).some(z => z[0] === d.gpick)) ui.view = ui.view === "face" ? "dos" : "face";
      refresh(); return;
    }
    if(d.geva !== undefined && ui.sel){ S.pain[ui.sel].eva = +d.geva; changed(); refresh(); return; }
    if(d.gptype && ui.sel){ toggle(S.pain[ui.sel].types = S.pain[ui.sel].types || [], d.gptype); changed(); refresh(); return; }
    if(d.grm !== undefined && ui.sel){ delete S.pain[ui.sel]; delete S.cl[ui.sel]; ui.sel = null; changed(); refresh(); return; }
    if(d.grf){
      const zs = B.zonesOfRegion(S, d.grf).concat(d.grf === "vertiges" ? [] : []);
      const on = zs.some(z => has(B.zoneState(S, z).s, d.v));
      zs.forEach(z => { const a = B.zoneState(S, z).s, i = a.indexOf(d.v); if(on && i >= 0) a.splice(i, 1); if(!on && i < 0) a.push(d.v); });
      changed(); refresh(); return;
    }
    if(d.gtz){
      const t = B.zoneState(S, d.gtz).t, v = +d.v;
      t[d.tn] === v ? delete t[d.tn] : (t[d.tn] = v);
      changed(); refresh(); return;
    }
    if("gaddtest" in d){ import("./tests-editeur.js").then(E => E.ajouterTest(K, { motifs: S.c.patho || [], region: regions()[0] || "" })); return; }
    if(d.ginfo){ TC.ficheTest(K, d.ginfo, "clinique", d.greg); return; }
    if(d.tf){ TC.ficheTest(K, d.tf, "fonctionnel"); return; }

    if(d.gtx){
      const num = ["freq", "sem", "reeval", "niveau"].includes(d.gtx);
      const v = num ? +d.v : d.v;
      S.tx[d.gtx] = S.tx[d.gtx] === v && d.gtx !== "lieu" ? null : v;
      if(d.gtx === "niveau" || d.gtx === "lieu" || d.gtx === "aide"){ ui.choix = {}; ui.gen = null; }
      changed(); refresh(); return;
    }
    if(d.gdec){
      S.tx = S.tx || { init:true };
      S.tx.decision = S.tx.decision === d.gdec ? null : d.gdec;
      const p = TX.profil(S);
      if(S.tx.decision === "Faire progresser") S.tx.niveau = Math.min(3, (p.niveau || 1) + 1);
      if(S.tx.decision === "Alléger") S.tx.niveau = Math.max(1, (p.niveau || 2) - 1);
      if(S.tx.decision === "Fin de traitement") S.type = "final";
      ui.choix = {}; ui.gen = null;
      changed(); refresh(); return;
    }
    if(d.gtxa){ toggle(S.tx.axes = S.tx.axes || [], d.gtxa); changed(); refresh(); return; }
    if(d.gmodlv){ ui.choix[d.gmodlv] = d.v; refresh(); return; }
    if(d.gusemod){
      const m = (ui.modeles || []).find(x => String(x.id) === d.id);
      if(m) import("./modeles.js").then(({ choisirOptions }) => choisirOptions(m)).then(mm => {
        if(mm) utiliser(mm.titre, mm.exercices.map(e => ({ type:"timer", ...e })), mm.series, "modele", { modeleId:String(mm.id), nom:mm.nom, niveau:mm.niveau || null, ...(mm.choix ? { choix:mm.choix } : {}) });
      });
      return;
    }

    const act = d.gact;
    if(act === "txreset"){ const keep = S.tx?.prog; S.tx = { init:false }; if(keep) S.tx.prog = keep; ui.gen = null; ui.choix = {}; refresh(); return; }
    if(act === "gen" && ui.lib){
      const P = TX.proposition(S, K, B), p = P.profil;
      ui.seed++;
      ui.gen = TX.composer(ui.lib.list, { pathos:P.pathos, zones:P.zones, lieu:p.lieu, niveau:p.niveau, seed:ui.seed, visible:ui.lib.visible, postop:P.post, aide:p.aide });
      refresh(); return;
    }
    if(act === "genuse" && ui.gen?.length){
      const P = TX.proposition(S, K, B), p = P.profil, dose = TX.dosage(p.niveau);
      const nom = (P.hyps[0]?.label || P.pathos[0] || "Programme") + ` niveau ${p.niveau}`;
      utiliser(nom, ui.gen.map(e => ctx.toProgramExercise(e, dose)), 1, "sur-mesure");
      return;
    }
    if(act === "conseils" || act === "courrier"){
      const w = window.open("", "_blank");   // ouverte tout de suite (sinon bloquée), adresse après l'enregistrement
      await ctx.save();
      const id = ctx.bilanId?.();
      const url = `/${act === "conseils" ? "conseils-bilan" : "courrier"}.html?patient=${encodeURIComponent(patient.cle)}${id ? `&bilan=${encodeURIComponent(id)}` : ""}`;
      if(w) w.location.href = url; else location.href = url;
      return;
    }
    if(act === "full"){ ctx.onFull(); return; }
    if(act === "photos"){ ctx.photos?.(); return; }
    if(act === "done"){ ctx.leave(); return; }
    if(act === "resume"){
      const RC = await import("./bilan-recap.js");
      const text = B.summaryText(S, patient, ctx.opts());
      const sh = openSheet({ title:"Récapitulatif du bilan", wide:true, tall:true,
        body: RC.recapHTML(B.report(S, patient, ctx.opts()), S, K),
        foot:`<button class="btn" type="button" data-close>Fermer</button><button class="btn" type="button" data-rpdf>${icon("pdf")}PDF</button><button class="btn primary" type="button" data-copy>${icon("copy")}Copier pour Maiia</button>` });
      sh.el.querySelector("[data-copy]").onclick = () => B.copyText(text);
      sh.el.querySelector("[data-rpdf]").onclick = async ev => { const x = ev.currentTarget; x.disabled = true; try{ await B.downloadPdf(S, patient, ctx.opts()); }catch(err){ toast("Le PDF n'a pas pu être créé.", { type:"err" }); } finally{ x.disabled = false; } };
      return;
    }
    if(act === "pdf"){
      b.disabled = true;
      try{ await B.downloadPdf(S, patient, ctx.opts()); }
      catch(err){ console.error(err); toast("Le PDF n'a pas pu être créé. Vérifiez la connexion et réessayez.", { type:"err" }); }
      finally{ b.disabled = false; }
      return;
    }
    if(act === "send"){ B.sendSheet(S, patient, ctx.opts()); ctx.save(); return; }
  });

  root.addEventListener("toggle", e => {
    const g = e.target?.dataset?.grp;
    if(g){ if(e.target.open) ui.mopen.add(g); else ui.mopen.delete(g); }
  }, true);

  /* « Autre motif » : Entrée ajoute le motif écrit */
  root.addEventListener("keydown", e => {
    if(e.key === "Enter" && e.target.dataset && "gautrein" in e.target.dataset){ e.preventDefault(); root.querySelector("button[data-gautreok]")?.click(); }
  });

  root.addEventListener("input", e => {
    e.stopPropagation();
    if(e.target.dataset && "gmq" in e.target.dataset){
      ui.mq = e.target.value;
      const box = root.querySelector("#g-motifs");
      if(box) box.innerHTML = motifsListe();
      return;
    }
    const k = e.target.dataset?.gf;
    if(!k) return;
    S.f[k] = e.target.value;
    changed();
  });

  render();
  return { render };
}
