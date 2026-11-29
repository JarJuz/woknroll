// Porce podle člověka: denní příjem (Mifflin–St Jeor × aktivita × cíl) → cíl kcal na oběd → násobek porce receptu.
// Orientační výpočet, nenahrazuje lékaře ani nutričního terapeuta.

export const ACTIVITY = [
  { v: 1.2, label: 'Sedavě, skoro bez pohybu' },
  { v: 1.35, label: 'Sedavě + občas procházka' },
  { v: 1.45, label: 'Kancelář + sport 1–3× týdně' },
  { v: 1.55, label: 'Sport 3–5× týdně' },
  { v: 1.725, label: 'Hodně aktivní / fyzická práce' },
];
export const GOALS = { lose: { label: 'Hubnutí (mírný deficit)', f: 0.8 }, keep: { label: 'Udržování', f: 1 }, gain: { label: 'Nabírání', f: 1.1 } };
export const LUNCH_SHARE = 0.3; // oběd ≈ 30 % denního příjmu

const DAY = 864e5;
// Dny těhotenství: podle termínu porodu (je-li zadaný), jinak podle týdne zadaného v Nastavení.
const noon = (d) => new Date(`${d}T12:00:00`).getTime();
const todayNoon = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime(); };
export function pregDaysNow(p) {
  if (!p.preg) return null;
  const d = p.dueDate ? 280 - Math.round((noon(p.dueDate) - todayNoon()) / DAY)
    : (+p.pregWeek || 0) * 7 + Math.floor((Date.now() - new Date(p.pregDate || Date.now()).getTime()) / DAY);
  return d < 0 || d > 43 * 7 - 1 ? null : d;
}
export function pregWeekNow(p) {
  const d = pregDaysNow(p);
  return d == null ? null : Math.floor(d / 7);
}
// Termín porodu = začátek těhotenství (1. den poslední menstruace) + 280 dní
export function dueDateOf(p) {
  if (p.dueDate) return p.dueDate;
  const d = pregDaysNow(p); if (d == null) return null;
  const t = new Date(todayNoon() + (280 - d) * DAY);
  return t.toISOString().slice(0, 10);
}
export const trimester = (w) => (w == null ? null : w <= 13 ? 1 : w <= 27 ? 2 : 3);
// Energie navíc v těhotenství (IOM): 1. trimestr 0, 2. +340, 3. +450 kcal/den
const PREG_EXTRA = { 1: 0, 2: 340, 3: 450 };

export function bmr(p) {
  return 10 * (+p.weight || 70) + 6.25 * (+p.height || 170) - 5 * (+p.age || 30) + (p.sex === 'f' ? -161 : 5);
}
// Když se kalorie z tréninku přičítají zvlášť, nesmí být sport v aktivitě zároveň (počítal by se dvakrát):
// aktivity „se sportem“ (1,45 a 1,55) se pak berou jako sedavá s procházkami (1,35).
export const trainingAdds = (p) => p.addTraining !== false;
export const baseActivity = (p) => { const a = +p.activity || 1.35; return trainingAdds(p) && (a === 1.45 || a === 1.55) ? 1.35 : a; };
const goalF = (p) => (pregWeekNow(p) != null ? 1 : (GOALS[p.goal]?.f ?? 1)); // v těhotenství nikdy deficit
// withSport = průměrný den včetně sportu (pro velikost obědů v plánu), jinak základ bez tréninku (pro deník)
export function dailyKcal(p, { withSport = false } = {}) {
  const w = pregWeekNow(p);
  const act = withSport ? (+p.activity || 1.35) : baseActivity(p);
  return Math.round(bmr(p) * act * goalF(p) + (w != null ? PREG_EXTRA[trimester(w)] : 0));
}
// Kalorie z tréninku do cíle: při hubnutí jen 80 % (odhady i hodinky spálené kalorie spíš nadsazují)
export const trainingBonus = (p, burned) => (trainingAdds(p) && burned > 0 ? Math.round(burned * (p.goal === 'lose' && pregWeekNow(p) == null ? 0.8 : 1)) : 0);
export const lunchKcal = (p) => (+p.lunchKcal > 0 ? +p.lunchKcal : Math.round((dailyKcal(p, { withSport: true }) * LUNCH_SHARE) / 10) * 10);

// Násobek porce receptu pro konkrétního člověka (lehké jídlo → víc, vydatné → méně), v rozumných mezích.
export function personFactor(p, r) {
  if (!r.kcal) return 1;
  return Math.min(1.8, Math.max(0.6, lunchKcal(p) / r.kcal));
}
export const recipeFactor = (people, r) => (people?.length ? people.reduce((a, p) => a + personFactor(p, r), 0) : 2) / (r.servings || 2);

// ---------- těhotenství: bezpečné jídlo ----------
export const anyPregnant = (people) => (people || []).some((p) => pregWeekNow(p) != null);

export const PREGNANCY_PROMPT = `V domácnosti je TĚHOTNÁ žena – recepty musí být bezpečné pro těhotenství:
- Maso, drůbež, mleté maso, ryby, krevety a vejce vždy úplně tepelně upravené (žádný steak rare/medium – piš „propečený, uvnitř 70 °C“; vejce se ztuhlým žloutkem).
- Nepoužívej: syrové a za studena uzené ryby (sushi, uzený losos), tuňák, mečoun, žralok, játra a paštiky, plísňové a nepasterizované sýry (brie, camembert, niva, kozí měkké), syrová vejce (domácí majonéza, tatarka), uzeniny a šunku za studena, alkohol (ani na vaření), velké množství kofeinu.
- Tvrdé sýry (parmazán, eidam) a pasterizované mléčné výrobky jsou v pořádku.`;

const PREG_RULES = [
  { re: /steak|roštěn|rumpsteak|svíčkov/i, msg: 'Steak pro těhotnou propeč úplně (well done, uvnitř 70 °C), syrové nebo růžové maso se nedoporučuje.' },
  { re: /losos|ryb|treska|pangas/i, msg: 'Rybu propeč, až bude neprůhledná a půjde rozdělit na lupínky (63 °C). Uzený losos za studena ne.' },
  { re: /krevet/i, msg: 'Krevety musí být úplně propečené, růžové v celém průřezu.' },
  { re: /\bvejce|vajec/i, msg: 'Vejce s úplně ztuhlým žloutkem, ne naměkko ani syrová.' },
  { re: /feta|balkán|mozzarell|tvaroh|jogurt/i, msg: 'Mléčné výrobky a sýry jen pasterizované (běžné v obchodě jsou).' },
  { re: /mlet/i, msg: 'Mleté maso dobře propeč (71 °C), nesmí zůstat růžové.' },
  { re: /tuňák|tunak|játr|paštik|brie|camembert|niva|uzen/i, msg: 'Obsahuje surovinu, která se v těhotenství nedoporučuje – nahraď ji (⇄).' },
];
export function pregnancyWarnings(r) {
  const text = `${r.name} ${r.ingredients.map((i) => i.name).join(' ')} ${r.steps.join(' ')}`;
  return [...new Set(PREG_RULES.filter((x) => x.re.test(text)).map((x) => x.msg))];
}
