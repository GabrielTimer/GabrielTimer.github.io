/* =========================================================
   Modifier, ajouter ou retirer un test depuis l'appli (titulaire seul)
   - bouton « Modifier » dans la fiche de chaque test (page Tests, bilan, Recherche IA)
   - bouton « Ajouter un test » (page Tests et étape Tests du bilan)
   Tout est rangé dans acces/bilan (voir bilan-core.js) et s'ajoute par-dessus
   bilan-kine/*.js : on peut toujours revenir au test d'origine.
   Après chaque enregistrement : événement « testschange » sur document.
   ========================================================= */

import { esc, icon, openSheet, toast, confirmDialog } from "./app.js";
import { youtubeId } from "./library.js";
import { tfRecommandes } from "./tests-catalogue.js";

const C = await import("./cloud.js");
const B = await import("./bilan-core.js");

const memes = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const num = v => { const s = String(v).replace(",", ".").trim(); return s !== "" && isFinite(+s) ? +s : null; };
const fr = v => v == null ? "" : String(v).replace(".", ",");
const lienOk = v => !v || /^https?:\/\/\S+$/i.test(v);

export const peutModifier = () => C.estTitulaire();

/* ---------- Règles d'enregistrement (partagées avec la page « Contenu du bilan ») ---------- */

/** Note qu'un test clinique a changé de nom ou a été retiré : les anciens bilans restent lisibles.
    ligne = le test avant changement [nom, hyp, LR+, LR−, source, précision] ; nouveau = "" si retiré. */
export function garderAncien(o, reg, ligne, nouveau = ""){
  const ancien = ligne[0];
  o.vieux ||= {}; o.renom ||= {};
  o.vieux[reg] = (o.vieux[reg] || []).filter(t => t[0] !== ancien && t[0] !== nouveau).concat([ligne]);
  if(!nouveau) return;
  const m = o.renom[reg] ||= {};
  Object.keys(m).forEach(k => { if(m[k] === ancien) m[k] = nouveau; });
  m[ancien] = nouveau;
  delete m[nouveau];
}

/** Avant de remettre une région à l'origine : les tests ajoutés ou renommés restent lisibles dans les anciens bilans. */
export function retourOrigine(o, reg, K, K0){
  const base = K0.REG[reg].T.map(t => t[0]), inverse = Object.fromEntries(Object.entries(o.renom?.[reg] || {}).map(([a, n]) => [n, a]));
  K.REG[reg].T.forEach(l => { if(!base.includes(l[0])) garderAncien(o, reg, l, base.includes(inverse[l[0]]) ? inverse[l[0]] : ""); });
}

/** Enregistre un changement : relit d'abord la dernière version, pour ne rien écraser. */
async function enregistrer(K, changer){
  const o = (await C.getAccesJSON("bilan")) || {};
  changer(o);
  await B.enregistrerPerso(o);
  await B.recharger(K);
  document.dispatchEvent(new CustomEvent("testschange"));
}
function erreur(e){
  console.error(e);
  toast(e?.message?.startsWith("!") ? e.message.slice(1) : "Enregistrement impossible. Vérifiez la connexion et réessayez.", { type:"err", duration:7000 });
}
const lignesDe = (K, o, reg) => structuredClone(o.reg?.[reg]?.T || K.REG[reg].T);
function poserLignes(K, K0, o, reg, T){
  const r = o.reg?.[reg] || {}, base = K0.REG[reg];
  o.reg ||= {};
  const n = { H: r.H || base.H, RF: r.RF || base.RF || [], RFm: r.RFm ?? base.RFm ?? "", T };
  const norm = T => T.map(t => [t[0], t[1] || [], t[2] ?? null, t[3] ?? null, t[4] || null, t[5] || ""]);
  if(memes({ ...n, T:norm(T) }, { H:base.H, RF:base.RF || [], RFm:base.RFm || "", T:norm(base.T) })) delete o.reg[reg];
  else o.reg[reg] = n;
}

/* ---------- Bouton « Modifier » dans la fiche ---------- */

export function boutonModifier(fiche, K, ref){
  const foot = fiche.el.querySelector(".sheet-foot");
  if(!peutModifier() || !foot) return;
  const b = document.createElement("button");
  b.className = "btn"; b.type = "button"; b.dataset.modifTest = "";
  b.innerHTML = `${icon("edit")}Modifier`;
  b.onclick = () => { fiche.close(); editer(K, ref); };
  foot.prepend(b);
}

/* ---------- Ajouter ---------- */

export function ajouterTest(K, { motifs = [], region = "" } = {}){
  if(!peutModifier()){ toast("Seul le titulaire du cabinet peut ajouter un test."); return; }
  const s = openSheet({ title:"Ajouter un test",
    body:`<div class="list">
      <button class="list-item" type="button" data-k="fonctionnel"><span class="li-ico">${icon("clock")}</span><span class="li-main"><span class="li-title">Test fonctionnel</span><span class="li-sub">Le résultat est un chiffre : temps, distance, score… (ex. TUG, Tinetti)</span></span></button>
      <button class="list-item" type="button" data-k="clinique"><span class="li-ico">${icon("stethoscope")}</span><span class="li-main"><span class="li-title">Test clinique</span><span class="li-sub">Le résultat est positif ou négatif (ex. Lachman, Jobe)</span></span></button>
    </div>` });
  s.el.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { s.close(); editer(K, { kind:b.dataset.k, region, motifs, nouveau:true }); });
}

/* ---------- Formulaire ---------- */

const champ = (id, label, v, { ph = "", hint = "", mode = "" } = {}) => `<div class="field"><label for="te-${id}">${label}</label><input class="input" id="te-${id}" value="${esc(v ?? "")}" placeholder="${esc(ph)}" ${mode ? `inputmode="${mode}"` : ""} autocomplete="off">${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
const zone = (id, label, v, rows = 4) => `<div class="field"><label for="te-${id}">${label}</label><textarea class="textarea" id="te-${id}" rows="${rows}">${esc(v || "")}</textarea></div>`;
const coches = (cls, l, on) => l.map(([v, t]) => `<label class="te-c"><input type="checkbox" class="${cls}" value="${esc(v)}" ${on.includes(v) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("");

const CSS = `.te-form{ display:flex; flex-direction:column; gap:14px; }
.te-duo{ display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:12px; align-items:start; }
.te-cs{ display:flex; flex-wrap:wrap; gap:6px; margin:6px 0 10px; }
.te-c{ display:inline-flex; align-items:center; gap:6px; padding:6px 12px; border:1px solid var(--line); border-radius:999px; font-size:var(--fs-sm); cursor:pointer; }
.te-c input{ accent-color:var(--lagon); }
.te-form summary{ cursor:pointer; font-weight:700; color:var(--lagon-strong); }
.te-form details h3{ font-size:var(--fs-sm); margin:10px 0 0; }
.te-vid{ position:relative; aspect-ratio:16/9; border-radius:var(--r-md); overflow:hidden; background:#000; margin-top:6px; }
.te-vid iframe{ position:absolute; inset:0; width:100%; height:100%; border:0; }
.te-bas{ display:flex; flex-wrap:wrap; gap:8px; }`;
let cssOk = false;
const css = () => { if(cssOk) return; cssOk = true; const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); };

async function editer(K, ref){
  css();
  const K0 = await B.contenuOrigine().catch(() => null);
  if(!K0){ toast("Contenu du bilan indisponible (connexion ?).", { type:"err" }); return; }
  const fonc = ref.kind === "fonctionnel", neuf = !!ref.nouveau;
  const vide = { nom:"", g:{} };
  let T, reg = ref.region && K.REG[ref.region] ? ref.region : "";
  if(fonc){
    const t = neuf ? null : (K.TF_TOUS || K.TF).find(x => x[1] === ref.nom);
    if(!neuf && !t) return;
    T = t ? { id:t[0], nom:t[1], u:t[2], mid:t[3], dir:t[4], g:{ ...(K.GUIDE_TF[t[1]] || {}) } } : { ...vide, id:"tf_p" + Date.now().toString(36), u:"", mid:0, dir:1 };
  }else{
    if(!neuf && !(reg && K.REG[reg].T.some(t => t[0] === ref.nom))) reg = Object.keys(K.REG).find(r => K.REG[r].T.some(t => t[0] === ref.nom)) || "";
    if(!neuf && !reg) return;
    reg ||= Object.keys(K.REG)[0];
    const t = neuf ? null : K.REG[reg].T.find(x => x[0] === ref.nom);
    T = t ? { nom:t[0], hyp:t[1] || [], lrp:t[2], lrm:t[3], src:t[4] || "", prec:t[5] || "", g:{ ...(K.GUIDE[t[0]] || {}) } } : { ...vide, hyp:[], lrp:null, lrm:null, src:"", prec:"" };
  }
  /* Motifs pour lesquels ce test fonctionnel est proposé d'office */
  const listeMotifs = K.MOTIFS.flatMap(([, l]) => l.map(x => x[0]));
  const motifs0 = !fonc ? [] : neuf ? (ref.motifs || []).filter(m => listeMotifs.includes(m)) : K.TF_MOTIFS?.[T.id] || listeMotifs.filter(m => tfRecommandes({ c:{ patho:[m] } }, K).has(T.id));
  /* Test d'origine correspondant (pour « Revenir au test d'origine ») */
  const nomOrig = fonc ? "" : (K0.REG[reg].T.some(t => t[0] === T.nom) ? T.nom : (Object.entries(K.RENOM?.[reg] || {}).find(([a, n]) => n === T.nom && K0.REG[reg].T.some(t => t[0] === a)) || [])[0] || "");
  const orig = neuf ? null : fonc ? K0.TF.find(t => t[0] === T.id) : K0.REG[reg].T.find(t => t[0] === nomOrig);
  const srcs = Object.entries(K.SRC || {});

  const hypHTML = r => Object.keys(K.REG[r].H).length ? coches("te-hyp", Object.entries(K.REG[r].H), T.hyp) : "";
  const s = openSheet({ title: neuf ? (fonc ? "Nouveau test fonctionnel" : "Nouveau test clinique") : "Modifier le test", tall:true,
    body:`<form class="te-form" autocomplete="off">
      ${champ("nom", "Nom du test", T.nom)}
      ${champ("v", "Lien de la vidéo (YouTube)", T.g.v, { ph:"https://www.youtube.com/watch?v=…", mode:"url", hint:"Dans YouTube : Partager → Copier le lien, puis collez-le ici." })}
      <div id="te-apercu"></div>
      ${fonc ? `
        ${zone("t", "Protocole et consignes", T.g.t, 6)}
        ${zone("n", "Normes et seuils", T.g.n, 5)}
        <div class="te-duo">
          ${champ("u", "Unité du résultat", T.u, { ph:"s, m, kg, /28…" })}
          <div class="field"><label for="te-dir">Un bon résultat est</label><select class="select" id="te-dir"><option value="1" ${T.dir > 0 ? "selected" : ""}>plus haut</option><option value="-1" ${T.dir < 0 ? "selected" : ""}>plus bas</option></select></div>
          ${champ("mid", "Changement important", T.mid ? fr(T.mid) : "", { mode:"decimal", ph:"vide si inconnu", hint:"Écart à partir duquel le bilan annonce une amélioration." })}
        </div>
        ${champ("src", "Références", T.g.src)}
        <details><summary>Proposé d'office pour ces motifs (<span id="te-nm">${motifs0.length}</span>)</summary>
          <p class="hint">Le test s'affiche tout seul dans le bilan quand un de ces motifs est coché. Sinon il reste dans « Autres tests ».</p>
          ${K.MOTIFS.map(([g, l]) => `<h3>${esc(g)}</h3><div class="te-cs">${coches("te-mot", l.map(x => [x[0], x[0]]), motifs0)}</div>`).join("")}</details>` : `
        ${neuf ? `<div class="field"><label for="te-reg">Région</label><select class="select" id="te-reg">${Object.entries(K.REG).map(([k, r]) => `<option value="${esc(k)}" ${k === reg ? "selected" : ""}>${esc(r.n)}</option>`).join("")}</select></div>` : ""}
        ${zone("t", "Technique", T.g.t, 5)}
        ${zone("p", "Positif si…", T.g.p, 3)}
        <div class="field"><span class="label">Ce que le test recherche (${esc("hypothèses")})</span><div class="te-cs" id="te-hyps">${hypHTML(reg)}</div></div>
        <details><summary>Valeurs diagnostiques et source</summary>
          <div class="te-duo" style="margin-top:10px">
            ${champ("lrp", "LR+", fr(T.lrp), { mode:"decimal", ph:"vide si inconnu" })}
            ${champ("lrm", "LR−", fr(T.lrm), { mode:"decimal", ph:"vide si inconnu" })}
            ${champ("prec", "Précision", T.prec, { ph:"Se 80 %, Sp 90 %…" })}
          </div>
          <div class="field" style="margin-top:12px"><label for="te-src">Source</label><select class="select" id="te-src"><option value="">Aucune</option>${srcs.map(([k, t]) => `<option value="${esc(k)}" ${k === T.src ? "selected" : ""}>${esc(t)}</option>`).join("")}<option value="+">+ Ajouter une source…</option></select></div>
          <div class="field" id="te-srcn" hidden style="margin-top:12px"><label for="te-srct">Nouvelle source</label><input class="input" id="te-srct" placeholder="Auteur et al. Revue Année;volume:pages"></div>
          <div style="margin-top:12px">${champ("r", "Lien vers une fiche de référence", T.g.r, { ph:"https://…", mode:"url" })}</div></details>`}
      ${neuf ? "" : `<div class="te-bas">
        <button class="btn sm ghost" type="button" data-suppr>${icon("trash")}Retirer ce test</button>
        ${orig ? `<button class="btn sm ghost" type="button" data-orig>${icon("history")}Revenir au test d'origine</button>` : ""}</div>`}
    </form>`,
    foot:`<button class="btn" type="button" data-annuler>Annuler</button><button class="btn primary" type="button" data-ok>${icon("check")}${neuf ? "Ajouter" : "Enregistrer"}</button>` });
  const q = x => s.el.querySelector(x), qa = x => [...s.el.querySelectorAll(x)];
  const val = id => q("#te-" + id).value.trim();
  let touche = false;
  s.el.addEventListener("input", () => { touche = true; });
  q("form").addEventListener("submit", e => e.preventDefault());

  const quitter = async () => { if(!touche || await confirmDialog({ title:"Quitter sans enregistrer ?", message:"Vos modifications de ce test seront perdues.", confirm:"Quitter", cancel:"Continuer" })) s.close(); };
  q("[data-annuler]").onclick = quitter;
  /* Toucher à côté, la croix ou le bouton retour ne ferment pas une fiche modifiée sans demander */
  s.el.addEventListener("click", e => { if(touche && (e.target === s.el || e.target.closest("[data-close]"))){ e.stopImmediatePropagation(); quitter(); } }, true);
  s.el.addEventListener("cancel", e => { if(touche && e.target === s.el){ e.preventDefault(); e.stopImmediatePropagation(); quitter(); } }, true);

  let vu = null;
  const apercu = () => {
    const v = val("v"), yt = youtubeId(v);
    if(vu === v) return; vu = v;
    q("#te-apercu").innerHTML = yt ? `<div class="te-vid"><iframe src="https://www.youtube-nocookie.com/embed/${yt}?rel=0" title="Aperçu de la vidéo" allowfullscreen></iframe></div>`
      : v ? `<div class="notice ${lienOk(v) ? "" : "warn"}">${icon(lienOk(v) ? "info" : "alert")}<span>${lienOk(v) ? "Ce lien n'est pas une vidéo YouTube : la fiche affichera un bouton pour l'ouvrir." : "Ce lien n'est pas valable : il doit commencer par https://"}</span></div>` : "";
  };
  q("#te-v").addEventListener("input", apercu); apercu();
  q("#te-reg") && (q("#te-reg").onchange = e => { reg = e.target.value; T.hyp = []; q("#te-hyps").innerHTML = hypHTML(reg); });
  q("#te-src")?.tagName === "SELECT" && (q("#te-src").onchange = e => { q("#te-srcn").hidden = e.target.value !== "+"; });
  qa(".te-mot").forEach(c => c.addEventListener("change", () => { q("#te-nm").textContent = qa(".te-mot:checked").length; }));

  const occupe = on => qa("[data-ok], [data-suppr], [data-orig]").forEach(b => b.disabled = on);
  const lancer = async (changer, msg) => {
    occupe(true);
    try{ await enregistrer(K, changer); touche = false; s.close(); toast(msg, { type:"ok" }); }
    catch(e){ erreur(e); occupe(false); }
  };

  q("[data-ok]").onclick = () => {
    const nom = val("nom").replace(/\s+/g, " ");
    if(!nom){ toast("Donnez un nom au test.", { type:"err" }); q("#te-nom").focus(); return; }
    if(!lienOk(val("v")) || (!fonc && !lienOk(val("r")))){ toast("Un lien doit commencer par https://", { type:"err" }); return; }
    const pris = fonc ? (K.TF_TOUS || K.TF).some(t => t[1] === nom && t[0] !== T.id) : K.REG[reg].T.some(t => t[0] === nom && t[0] !== T.nom);
    if(pris){ toast("Un autre test porte déjà ce nom.", { type:"err" }); return; }
    const g = { ...T.g };
    (fonc ? ["t", "n", "v", "src"] : ["t", "p", "v", "r"]).forEach(k => { const v = val(k); if(v) g[k] = v; else delete g[k]; });

    if(fonc){
      const m = qa(".te-mot:checked").map(c => c.value);
      const x = { nom, u:val("u"), mid:num(val("mid")) || 0, dir:+val("dir"), g };
      if(neuf || K.TF_MOTIFS?.[T.id] || !memes([...m].sort(), [...motifs0].sort())) x.m = m;
      lancer(o => { o.tf ||= {}; o.tf[T.id] = x; }, neuf ? "Test ajouté." : "Test enregistré.");
      return;
    }
    const hyp = qa(".te-hyp:checked").map(c => c.value);
    const choix = q("#te-src").value, srcT = val("srct");
    if(choix === "+" && !srcT){ toast("Écrivez la nouvelle source, ou choisissez « Aucune ».", { type:"err" }); return; }
    const src = choix === "+" ? "p" + Date.now().toString(36) : choix;
    const ligne = [nom, hyp, num(val("lrp")), num(val("lrm")), src || null, val("prec")];
    lancer(o => {
      if(choix === "+"){ o.src ||= {}; o.src[src] = srcT; }
      o.guide ||= {};
      const L = lignesDe(K, o, reg);
      if(neuf){
        if(o.vieux?.[reg]) o.vieux[reg] = o.vieux[reg].filter(t => t[0] !== nom);
        poserLignes(K, K0, o, reg, [...L, ligne]);
      }else{
        const i = L.findIndex(t => t[0] === T.nom);
        if(i < 0) throw new Error("!Ce test a été modifié ailleurs entre-temps. Rechargez la page.");
        if(nom !== T.nom){
          /* Même test dans plusieurs régions : la fiche est commune, on garde l'ancienne si une autre région s'en sert */
          const ailleurs = Object.entries(K.REG).some(([r, x]) => r !== reg && x.T.some(t => t[0] === T.nom));
          garderAncien(o, reg, L[i], nom);
          if(!ailleurs) delete o.guide[T.nom];
        }
        L[i] = ligne;
        poserLignes(K, K0, o, reg, L);
      }
      if(memes(g, K0.GUIDE[nom] || {})) delete o.guide[nom]; else o.guide[nom] = g;
    }, neuf ? "Test ajouté." : "Test enregistré.");
  };

  q("[data-suppr]") && (q("[data-suppr]").onclick = async () => {
    if(!(await confirmDialog({ title:`Retirer « ${T.nom} » ?`, message:"Le test ne sera plus proposé. Les bilans déjà faits gardent leur résultat, et vous pourrez le remettre depuis la page Tests.", confirm:"Retirer", danger:true }))) return;
    if(fonc) lancer(o => {
      o.tf ||= {};
      const x = o.tf[T.id] || { nom:T.nom, u:T.u, mid:T.mid, dir:T.dir, g:T.g };
      o.tf[T.id] = { ...x, off:true };
    }, "Test retiré.");
    else lancer(o => {
      const L = lignesDe(K, o, reg), l = L.find(t => t[0] === T.nom);
      if(l) garderAncien(o, reg, l);
      poserLignes(K, K0, o, reg, L.filter(t => t[0] !== T.nom));
    }, "Test retiré.");
  });

  q("[data-orig]") && (q("[data-orig]").onclick = async () => {
    if(!(await confirmDialog({ title:"Revenir au test d'origine ?", message:"Vos changements sur ce test (nom, vidéo, textes, valeurs) seront effacés.", confirm:"Revenir à l'origine", danger:true }))) return;
    if(fonc) lancer(o => { delete o.tf?.[T.id]; }, "Test d'origine rétabli.");
    else lancer(o => {
      const L = lignesDe(K, o, reg), i = L.findIndex(t => t[0] === T.nom);
      if(i < 0) return;
      if(nomOrig !== T.nom){
        if(L.some(t => t[0] === nomOrig)) throw new Error("!Un autre test porte déjà le nom d'origine.");
        garderAncien(o, reg, L[i], nomOrig);
        delete o.guide?.[T.nom];
      }
      L[i] = orig; delete o.guide?.[nomOrig];
      poserLignes(K, K0, o, reg, L);
    }, "Test d'origine rétabli.");
  });
}

/* ---------- Tests retirés ---------- */

/** Tests retirés : [{ kind, nom, region, reg?, id?, ligne? }]. */
export function testsRetires(K){
  const out = (K.TF_TOUS || []).filter(t => !K.TF.includes(t)).map(t => ({ kind:"fonctionnel", id:t[0], nom:t[1], region:"Test fonctionnel" }));
  Object.entries(K.REG).forEach(([reg, r]) => (r.V || []).forEach(l => {
    if(!K.RENOM?.[reg]?.[l[0]] && !r.T.some(t => t[0] === l[0])) out.push({ kind:"clinique", reg, nom:l[0], region:r.n, ligne:l });
  }));
  return out;
}

export async function ouvrirRetires(K){
  const l = testsRetires(K), K0 = await B.contenuOrigine();
  const s = openSheet({ title:"Tests retirés",
    body: l.length ? `<div class="list">${l.map((t, i) => `<div class="list-item"><span class="li-main"><span class="li-title">${esc(t.nom)}</span><span class="li-sub">${esc(t.region)}</span></span><button class="btn sm" type="button" data-remettre="${i}">${icon("history")}Remettre</button></div>`).join("")}</div>` : `<p class="muted">Aucun test retiré.</p>`,
    foot:`<button class="btn primary" type="button" data-close>Fermer</button>` });
  s.el.querySelectorAll("[data-remettre]").forEach(b => b.onclick = async () => {
    const t = l[+b.dataset.remettre]; b.disabled = true;
    try{
      await enregistrer(K, o => {
        if(t.kind === "fonctionnel"){
          const x = o.tf?.[t.id]; if(!x) return;
          delete x.off;
          const u = K0.TF.find(y => y[0] === t.id);
          if(u && !x.m && memes([x.nom, x.u, x.mid, x.dir], u.slice(1)) && memes(x.g, K0.GUIDE_TF[u[1]] || {})) delete o.tf[t.id];
          return;
        }
        o.vieux[t.reg] = (o.vieux[t.reg] || []).filter(v => v[0] !== t.nom);
        if(!o.vieux[t.reg].length) delete o.vieux[t.reg];
        const L = lignesDe(K, o, t.reg);
        if(!L.some(x => x[0] === t.nom)){
          /* À sa place d'origine si c'est un test fourni, sinon à la fin */
          const ordre = K0.REG[t.reg].T.map(x => x[0]), p = ordre.indexOf(t.nom);
          const i = p < 0 ? -1 : L.findIndex(x => ordre.indexOf(x[0]) > p);
          L.splice(i < 0 ? L.length : i, 0, t.ligne);
        }
        poserLignes(K, K0, o, t.reg, L);
      });
      s.close(); toast("Test remis.", { type:"ok" });
    }catch(e){ erreur(e); b.disabled = false; }
  });
}
