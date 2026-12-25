/* Mots de la lettre au médecin : comment chaque choix du bilan s'écrit dans une phrase.
   Textes d'origine ; modifiables depuis l'appli (Outils → Contenu du bilan → « Lettre au médecin »),
   rangés dans acces/bilan → lettre : { mots:{…}, hyp:{…}, obj:{…} } (seulement ce qui est modifié). */

export const low = s => { s = String(s || ""); return /^.[A-ZÀ-Ý0-9]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); };   // garde les sigles (HTA, LCA, IRM)
export const ART = {
  /* observation */ "Boiterie":"une boiterie", "Attitude antalgique":"une attitude antalgique", "Raideur":"une raideur", "Œdème":"un œdème", "Contracture":"une contracture", "Amplitude limitée":"une limitation des amplitudes", "Force diminuée":"une diminution de la force", "Troubles sensitifs":"des troubles sensitifs",
  /* antécédents */ "HTA":"une HTA", "Diabète":"un diabète", "Cardiopathie":"une cardiopathie", "Chirurgie":"une chirurgie", "Traumatisme":"un traumatisme", "Asthme":"un asthme", "Grossesse":"une grossesse", "Ostéoporose":"une ostéoporose", "Cancer":"un cancer",
  /* examens */ "Radiographie":"une radiographie", "Échographie":"une échographie", "IRM":"une IRM", "Scanner":"un scanner", "EMG":"un EMG",
  /* traitements */ "Médicaments":"un traitement médicamenteux", "Kinésithérapie":"de la kinésithérapie", "Infiltration":"une infiltration", "Ostéopathie":"de l'ostéopathie"
};
export const PATHO = { "Lombalgie":"une lombalgie", "Cervicalgie":"une cervicalgie", "Dorsalgie":"une dorsalgie", "Sciatique":"une sciatique", "Gonalgie":"une gonalgie", "Entorse":"une entorse", "Tendinopathie":"une tendinopathie", "Post-opératoire":"une rééducation post-opératoire", "Fracture":"une fracture", "Trouble de l’équilibre":"des troubles de l'équilibre", "Chutes / personne âgée":"un risque de chute", "Neurologie (AVC, Parkinson, SEP…)":"une pathologie neurologique", "Vertiges":"des vertiges", "Respiratoire":"une rééducation respiratoire", "Reprise du sport":"une reprise du sport", "Remise en forme / reconditionnement":"un reconditionnement à l'effort" };
export const OBJ = { "Réduire la douleur":"réduire la douleur", "Récupérer la mobilité":"récupérer la mobilité", "Renforcement":"renforcer la musculature", "Reprise du sport":"permettre la reprise du sport", "Reprise du travail":"permettre la reprise du travail", "Autonomie":"retrouver l'autonomie" };

/** Formulations d'origine, par famille. */
export const ORIGINE = {
  mots: x => ART[x] || PATHO[x] || low(x),
  medic: x => low(x),
  hyp: h => (/^(Conflit|Syndrome|VPPB)/.test(h) ? "un " : "une ") + low(h),
  obj: o => OBJ[o] || low(o)
};
/** Formulation en vigueur : celle du kiné si elle existe, sinon celle d'origine. */
export const formule = (perso, famille, x) => perso?.[famille]?.[x] || ORIGINE[famille](x);
