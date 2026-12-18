/* =========================================================
   Émoticônes pour la messagerie (comme dans MusiMix) : un bouton 🙂
   ouvre une fenêtre avec des onglets (Récents, Smileys, Gestes, Cœurs
   et symboles, Musique, À table, Loisirs, Voyage et nature).
   Toucher une émoticône l'insère à l'endroit du curseur ; la fenêtre
   reste ouverte pour en mettre plusieurs. Sur téléphone, elle s'ouvre
   en bas de l'écran.
   Pour ajouter une émoticône : la coller dans la bonne liste ci-dessous,
   séparée des autres par un espace.
   ========================================================= */

export const CATEGORIES = [
  { ico:"😀", nom:"Smileys", liste:"😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊" },
  { ico:"👍", nom:"Gestes", liste:"👍 👎 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🦵 🦶 👂 👃 🧠 🫀 🫁 🦴 🦷 👀 👁️ 👅 👄 👶 🧒 👦 👧 🧑 👨 👩 🧓 👴 👵 🙋 🙆 🙅 🤷 🤦 🙇 💁 🧘 🏃 🚶 🧍 🧎 👨‍⚕️ 👩‍⚕️ 👪" },
  { ico:"❤️", nom:"Cœurs & symboles", liste:"❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ✨ ⭐ 🌟 💫 🔥 💥 💯 ✅ ☑️ ✔️ ❌ ❎ ➕ ➖ ❓ ❗ ⁉️ ‼️ ⚠️ 🚫 ⛔ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🔺 🔻 ⬆️ ⬇️ ➡️ ⬅️ 🔄 ⏰ ⏳ ⌛ 📅 📌 📍 📎 📝 📞 📱 💬 💭 🗓️ 🔔 🔕 💡 🎯 🏁 🆗 🆕 🆘 ♻️" },
  { ico:"🎶", nom:"Musique", liste:"🎶 🎵 🎼 🎤 🎧 📻 🎷 🎸 🎹 🎺 🎻 🪕 🥁 🪘 🪗 🪈 🔊 🔉 🔈 🔇 📢 📣 💃 🕺 🪩 🎙️ 🎚️ 🎛️" },
  { ico:"🍕", nom:"À table", liste:"🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🥦 🥬 🥒 🌶️ 🌽 🥕 🧄 🧅 🥔 🍞 🥐 🥖 🧀 🥚 🍳 🥞 🥓 🥩 🍗 🍔 🍟 🍕 🌭 🥪 🌮 🥗 🍝 🍜 🍲 🍣 🍱 🍚 🍰 🎂 🧁 🍫 🍬 🍭 🍪 🍩 🍦 🥛 ☕ 🍵 🧃 🥤 🍷 🍺 🥂 🍾 💧 🍽️" },
  { ico:"⚽", nom:"Loisirs", liste:"⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🥏 🎱 🏓 🏸 🏒 🏑 🏏 ⛳ 🏹 🎣 🥊 🥋 ⛸️ 🎿 🛷 🏂 🏋️ 🤸 🤼 🤽 🤾 🧗 🚴 🚵 🏊 🏄 🚣 🧘‍♀️ 🧘‍♂️ 🏃‍♀️ 🏃‍♂️ 🚶‍♀️ 🚶‍♂️ 🏆 🥇 🥈 🥉 🏅 🎖️ 🎮 🎲 🧩 ♟️ 🎨 🧶 🪡 📚 📖 🎬 📷 🎉 🎊 🎈 🎁 🎄" },
  { ico:"🌍", nom:"Voyage & nature", liste:"🌍 🌎 🌏 🏠 🏡 🏥 🏢 🏫 ⛪ 🏖️ 🏝️ ⛰️ 🏔️ 🌋 🏕️ 🚗 🚕 🚌 🚑 🚲 🛴 🦽 🦼 🩼 🚆 ✈️ 🚀 ⛵ 🚢 ☀️ 🌤️ ⛅ 🌥️ ☁️ 🌧️ ⛈️ 🌩️ ❄️ ☃️ ⛄ 🌈 ☔ 🌙 🌛 🌊 🌸 🌼 🌻 🌺 🌹 🌷 🌱 🌿 🍀 🍁 🍂 🌳 🌲 🌵 🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🐴 🦄 🐝 🦋 🐌 🐢 🐬 🐳 🐟" }
].map(c => ({ ...c, liste: c.liste.split(" ").filter(Boolean) }));

/* Ancienne liste courte, gardée pour compatibilité */
export const SMILEYS = CATEGORIES.flatMap(c => c.liste);

const RECENTS = "gt_smileys_recents";
const lireRecents = () => { try{ return JSON.parse(localStorage.getItem(RECENTS) || "[]").filter(s => typeof s === "string").slice(0, 24); }catch(e){ return []; } };
const noterRecent = s => { try{ localStorage.setItem(RECENTS, JSON.stringify([s, ...lireRecents().filter(x => x !== s)].slice(0, 24))); }catch(e){} };

let styleAjoute = false;
function ajouterStyle(){
  if(styleAjoute) return;
  styleAjoute = true;
  const st = document.createElement("style");
  st.textContent = `
    .smil-wrap{ position:relative; display:inline-flex; }
    .smil-btn{ font-size:20px; line-height:1; }
    .smil-pop{ position:absolute; bottom:calc(100% + 8px); left:0; z-index:60; width:336px; display:flex; flex-direction:column; background:var(--surface); border:1px solid var(--line); border-radius:14px; box-shadow:0 12px 32px rgba(0,0,0,.18); overflow:hidden; }
    .smil-pop[hidden]{ display:none; }
    .smil-tabs{ display:flex; gap:2px; padding:6px; border-bottom:1px solid var(--line); overflow-x:auto; scrollbar-width:none; flex:none; }
    .smil-tabs::-webkit-scrollbar{ display:none; }
    .smil-tabs button{ flex:none; width:38px; height:34px; border:0; background:none; border-radius:8px; font-size:20px; line-height:1; cursor:pointer; padding:0; }
    .smil-tabs button[aria-pressed="true"]{ background:var(--surface-2); }
    .smil-body{ height:260px; overflow-y:auto; padding:4px 8px 10px; overscroll-behavior:contain; }
    .smil-cat{ font-size:var(--fs-xs); font-weight:800; color:var(--ink-3); margin:8px 2px 4px; }
    .smil-grid{ display:grid; grid-template-columns:repeat(8, 1fr); gap:2px; }
    .smil-grid button{ aspect-ratio:1; border:0; background:none; border-radius:8px; font-size:22px; line-height:1; cursor:pointer; padding:0; }
    .smil-grid button:hover, .smil-grid button:focus-visible, .smil-tabs button:hover{ background:var(--surface-2); }
    @media (max-width:640px){
      .smil-pop{ position:fixed; left:0; right:0; bottom:0; top:auto; width:auto; border-radius:18px 18px 0 0; z-index:1000; padding-bottom:env(safe-area-inset-bottom); }
      .smil-body{ height:min(300px, 45vh); }
      .smil-grid button{ font-size:24px; }
    }
  `;
  document.head.appendChild(st);
}

/** Insère du texte à la position du curseur dans un champ. */
export function insererTexte(champ, texte){
  const debut = champ.selectionStart ?? champ.value.length;
  const fin = champ.selectionEnd ?? champ.value.length;
  champ.value = champ.value.slice(0, debut) + texte + champ.value.slice(fin);
  const pos = debut + texte.length;
  try{ champ.setSelectionRange(pos, pos); }catch(e){}
  champ.dispatchEvent(new Event("input", { bubbles:true }));
}

const grille = liste => `<div class="smil-grid">${liste.map(s => `<button type="button" data-s="${s}" aria-label="${s}">${s}</button>`).join("")}</div>`;

/**
 * Ajoute un bouton « émoticônes » relié au champ de texte.
 * place : élément après lequel (ou dans lequel, si dedans=true) le bouton est mis.
 * vers : "haut" (par défaut) ou "bas" pour l'ouverture de la fenêtre (ordinateur).
 */
export function ajouterSmileys(champ, place, { dedans = false, vers = "haut" } = {}){
  if(!champ || !place) return null;
  ajouterStyle();
  const wrap = document.createElement("span");
  wrap.className = "smil-wrap";
  wrap.innerHTML = `<button class="icon-btn smil-btn" type="button" aria-label="Ajouter une émoticône" aria-expanded="false">🙂</button>
    <div class="smil-pop" role="dialog" aria-label="Émoticônes" hidden><div class="smil-tabs" role="tablist"></div><div class="smil-body"></div></div>`;
  const btn = wrap.querySelector(".smil-btn");
  const pop = wrap.querySelector(".smil-pop");
  const tabs = wrap.querySelector(".smil-tabs");
  const body = wrap.querySelector(".smil-body");
  if(vers === "bas"){ pop.style.bottom = "auto"; pop.style.top = "calc(100% + 8px)"; }

  const remplir = () => {
    const rec = lireRecents();
    const cats = [...(rec.length ? [{ ico:"🕘", nom:"Récents", liste:rec }] : []), ...CATEGORIES];
    tabs.innerHTML = cats.map((c, i) => `<button type="button" data-cat="${i}" aria-label="${c.nom}" title="${c.nom}" aria-pressed="${i === 0}">${c.ico}</button>`).join("");
    body.innerHTML = cats.map((c, i) => `<div class="smil-cat" data-titre="${i}">${c.nom}</div>${grille(c.liste)}`).join("");
    body.scrollTop = 0;
  };
  const surligner = () => {
    const titres = [...body.querySelectorAll("[data-titre]")];
    let cur = 0;
    titres.forEach((t, i) => { if(t.offsetTop - body.offsetTop <= body.scrollTop + 8) cur = i; });
    tabs.querySelectorAll("[data-cat]").forEach((b, i) => b.setAttribute("aria-pressed", String(i === cur)));
  };
  const fermer = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); };

  btn.addEventListener("click", e => {
    e.preventDefault();
    if(pop.hidden) remplir();
    pop.hidden = !pop.hidden;
    btn.setAttribute("aria-expanded", String(!pop.hidden));
  });
  tabs.addEventListener("click", e => {
    const b = e.target.closest("[data-cat]");
    if(!b) return;
    const t = body.querySelector(`[data-titre="${b.dataset.cat}"]`);
    if(t) body.scrollTo({ top: t.offsetTop - body.offsetTop - 4, behavior:"smooth" });
  });
  body.addEventListener("scroll", surligner, { passive:true });
  /* Le champ garde le curseur : pas de clavier qui se ferme sur téléphone */
  pop.addEventListener("mousedown", e => e.preventDefault());
  pop.addEventListener("click", e => {
    const b = e.target.closest("[data-s]");
    if(!b) return;
    insererTexte(champ, b.dataset.s);
    noterRecent(b.dataset.s);
  });
  document.addEventListener("click", e => { if(!wrap.contains(e.target)) fermer(); });
  wrap.addEventListener("keydown", e => { if(e.key === "Escape"){ fermer(); btn.focus(); } });
  if(dedans) place.appendChild(wrap); else place.after(wrap);
  return wrap;
}
