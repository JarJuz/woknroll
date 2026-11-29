// 🤰 Těhotenství: týden po týdnu, vyšetření, „Můžu tohle jíst?“, nevolnost, klíčové živiny.
// Obecné informace podle běžných doporučení (NHS, česká prenatální péče) – nenahrazují lékaře.
import { dueDateOf, pregDaysNow, pregWeekNow, trimester } from './nutrition.js';

const nrm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ---------- Můžu tohle jíst? (pravidla bez diakritiky; „not“ = výjimka, kdy pravidlo neplatí) ----------
const R = (v, name, re, why, not = null) => ({ v, name, re, why, not });
export const FOOD_RULES = [
  R('ne', 'Alkohol', /alkohol|\bpiv[oa]\b|\bvin[oa]\b|vodk|\brum\b|whisk|\bgin\b|prosecc|\bsekt|slivovic|becherovk|koktejl|spritz|likér|liker|vajecny konak|svarak/, 'Žádné bezpečné množství alkoholu v těhotenství neexistuje – ani na vaření, pokud se úplně nevyvaří.', /nealko|0[,.]0/),
  R('pozor', 'Nealko pivo / víno', /nealko|0[,.]0/, 'Může obsahovat až 0,5 % alkoholu. Varianta 0,0 % je v pořádku.'),
  R('ne', 'Syrové ryby a sushi', /sushi|sashimi|ceviche|nigiri|syrov\w* ryb|syrov\w* losos/, 'Riziko listerií a parazitů. Sushi jde jen tepelně upravené (tempura krevety, pečený úhoř) nebo vegetariánské.', /vegetari|tempur|pecen|okurk|avokad/),
  R('ne', 'Syrové a nedopečené maso', /tatar(?!sk)|carpacc|syrov\w* mas|krvav|\brare\b|medium/, 'Toxoplazma, salmonela, listerie. Maso jen úplně propečené (uvnitř 70 °C).'),
  R('ok', 'Sushi bez syrové ryby', /(vegetari|tempur|pecen|okurk|avokad)\w*.*sushi|sushi.*(vegetari|tempur|pecen|okurk|avokad)/, 'V pořádku – vegetariánské, s okurkou/avokádem nebo s tepelně upravenou rybou či krevetami (tempura, pečený úhoř).', /syrov|sashimi|losos|tunak/),
  R('pozor', 'Steak', /steak|rosten|biftek/, 'Jen úplně propečený (well done, uvnitř 70 °C) – bez růžové uprostřed.', /tatar|carpacc|propec|well/),
  R('ne', 'Uzené ryby (za studena)', /uzen\w* (losos|ryb|makrel|pstruh)|(losos|makrel|pstruh)\w* uzen/, 'Listerie. V teplém jídle, kde se propeče (zapečené, v teplé omáčce), je to v pořádku.', /zapec|pecen|tepl|omack|quiche/),
  R('ne', 'Mečoun, žralok, marlín', /mecoun|zralok|marlin|kralovsk\w* makrel/, 'Obsahují hodně rtuti, která škodí vývoji miminka.'),
  R('pozor', 'Tuňák', /tunak/, 'Rtuť – nejvýš 2 tuňákové steaky nebo 4 konzervy týdně. Syrový (sushi, tatarák) ne.'),
  R('ne', 'Plísňové sýry (modrá plíseň)', /\bniva|gorgonzol|roquefort|stilton|modr\w* syr|plisnov/, 'Riziko listerií. Tepelně upravené, dokud nebublají (omáčka, zapečené), jsou v pořádku.', /zapec|pecen|omack|pizz|grilov/),
  R('ne', 'Měkké sýry s bílou plísní', /hermelin|\bbrie\b|camembert|chevre|kozi\w* syr|plesnivec/, 'Riziko listerií. Pečený nebo zapečený, až je uvnitř celý horký (bublá), je v pořádku.', /pecen|zapec|grilov|smazen|horky/),
  R('pozor', 'Olomoucké tvarůžky', /tvaruz/, 'Zrající sýr – raději jen tepelně upravené (smažené, zapečené).', /smazen|zapec|pecen/),
  R('ok', 'Pečený / smažený sýr', /(pecen|zapec|grilov|smazen)\w* (hermelin|syr|camembert|brie|niva|gorgonzol|tvaruz)|(hermelin|camembert|brie|niva|tvaruz)\w* (pecen|zapec|grilov|smazen)/, 'V pořádku, když je propečený a uvnitř celý horký. Smažený sýr bývá eidam – ten je v pořádku vždy.'),
  R('ne', 'Nepasterizované mléko a sýry', /nepasteriz|syrov\w* mlek|ze statku|farmarsk\w* (syr|mlek)|domaci syr/, 'Listerie a další bakterie. Kupuj výrobky s nápisem „z pasterizovaného mléka“.'),
  R('pozor', 'Bryndza, oštiepok, korbáčiky', /bryndz|ostiepok|korbac|parenic/, 'Zkontroluj na obalu, že je z pasterizovaného mléka. Pokud ne, jen tepelně upravené.'),
  R('ne', 'Paštiky a játra', /pastik|\bjatr|jatern|foie/, 'Paštiky (i zeleninové): riziko listerií. Játra mají tolik vitaminu A, že může miminku uškodit.'),
  R('pozor', 'Salámy a syrové uzeniny', /salam|chorizo|prosciutt|prsut|serrano|parmsk\w* sunk|uherak|lovecak|kabanos|pepperoni|fuet|metsk/, 'Syrové sušené uzeniny můžou přenést toxoplazmu a listerie. Zapečené na pizze nebo propečené jsou v pořádku.', /pizz|pecen|zapec|smazen|grilov/),
  R('pozor', 'Šunka, párky a lahůdky', /sunk|parek|parky|parku|vurt|tlacenk|sekan|lahudk|klobas/, 'Vařená šunka z balíčku je v pořádku – po otevření ji sněz do 1–2 dnů. Párky a klobásy ohřej, až jsou horké skrz naskrz.', /parmsk|prosciut|serrano|syrov|pizz/),
  R('ne', 'Syrová a nedovařená vejce', /syrov\w* vej|namekk|hemenex|domaci majonez|domaci tatar|tiramisu|domaci zmrzlin|syrov\w* test|aioli|bearnaise|hollandaise|mousse/, 'Riziko salmonely. Vejce jen se ztuhlým žloutkem. Kupované majonézy, tatarky a dezerty jsou z pasterizovaných vajec – ty jsou v pořádku.', /kupovan|z obchodu|pasteriz/),
  R('pozor', 'Carbonara', /carbonar/, 'Vejce v omáčce musí být úplně srazené – nebo udělej verzi se smetanou.'),
  R('ok', 'Majonéza / tatarka z obchodu', /majonez|tatarsk/, 'Kupovaná je z pasterizovaných vajec, takže je v pořádku (jen je hodně kalorická). Domácí ze syrových vajec ne.', /domaci/),
  R('ok', 'Vejce natvrdo, omeleta, míchaná', /vejce|vajic|vajec|omelet|michan/, 'V pořádku, když je žloutek úplně ztuhlý.', /syrov|namekk|hemenex|tiramisu/),
  R('pozor', 'Káva a kofein', /\bkav[aeuy]\b|\bkafe|espresso|cappuccin|latte|flat white|kofein|energetick|red ?bull|monster|\bcola\b|\bkola\b|zelen\w* caj|matcha|cern\w* caj/, 'Nejvýš 200 mg kofeinu denně ≈ 2 šálky kávy (počítá se i čaj, kola, čokoláda). Energetické nápoje raději vůbec.'),
  R('pozor', 'Klíčky', /klick|vyhonk|alfalf/, 'Syrové klíčky můžou nést bakterie (salmonela, E. coli). Jen tepelně upravené.'),
  R('pozor', 'Lékořice', /lekoric|pendrek/, 'Větší množství lékořice se v těhotenství nedoporučuje.'),
  R('pozor', 'Hotové saláty a bagety z pultu', /baget|bageteri|hotov\w* salat|chlebicek|chlebick|obloz/, 'Listerie se množí i v lednici. Kupuj čerstvé, sněz hned a vynech ty s uzeným lososem, plísňovým sýrem nebo vejci naměkko.'),
  R('ok', 'Ovoce a zelenina', /salat|ovoce|zelenin|jahod|rajc|okurk|jablk|banan|rukol|spenat|brokolic|mrkev|paprik|boruvk|hrozn/, 'Výborně – jen vždy pořádně omyj (toxoplazma se dostává z hlíny).', /hotov|baget/),
  R('ok', 'Pasterizované mléčné výrobky', /eidam|gouda|cedar|cheddar|emental|parmaz|parmig|grana|pecorin|tvrd\w* syr|taven|lucin|cottage|mozzarel|\bfeta|balkan|ricott|mascarpon|tvaroh|jogurt|skyr|kefir|mlek|\bsyr\b/, 'V pořádku – běžné výrobky z obchodu jsou pasterizované (zkontroluj obal). Tvrdé sýry jsou v pořádku vždy.', /niva|hermelin|brie|camembert|nepasteriz|farmar|statku|plisn/),
  R('ok', 'Ryby (propečené)', /losos|treska|pstruh|makrel|sardin|pangas|tilapi|\bryb/, 'Propečené ryby jsou skvělé (omega-3 pro mozek miminka) – 1–2× týdně, z toho 1× tučná (losos, makrela).', /uzen|syrov|sushi|tatar|sashimi|tunak|mecoun|zralok|ceviche/),
  R('ok', 'Krevety (propečené)', /krevet/, 'V pořádku, když jsou úplně propečené – růžové a neprůhledné v celém průřezu. Syrové ne.', /syrov|sushi|ceviche/),
  R('ok', 'Maso (propečené)', /kurec|kure|vepr|hovez|mlet|kruti|maso|rizek|burger|kebab|gyros|propec\w* steak/, 'V pořádku, když je úplně propečené – bez růžové uprostřed (mleté maso 71 °C, steak well done).', /tatar|carpacc|syrov|krvav|rare|medium/),
  R('ok', 'Med', /\bmed\b|\bmedem\b|\bmedu\b/, 'V těhotenství je v pořádku (botulismus hrozí jen miminkům do 1 roku).'),
  R('ok', 'Ananas', /ananas/, 'V pořádku – že vyvolává porod, je mýtus.'),
  R('ok', 'Čokoláda', /cokolad|kakao/, 'S mírou v pořádku. Hořká obsahuje trochu kofeinu (počítá se do 200 mg denně).'),
  R('ok', 'Pizza', /pizz/, 'V pořádku, když je dobře propečená a horká. Pozor na prosciutto nebo sýry přidané až po upečení.'),
];
const ORDER = { ne: 0, pozor: 1, ok: 2 };
export function checkFood(q) {
  const t = nrm(q);
  if (!t.trim()) return [];
  return FOOD_RULES.filter((r) => r.re.test(t) && !(r.not && r.not.test(t))).sort((a, b) => ORDER[a.v] - ORDER[b.v]);
}
export const foodWarnings = (name) => checkFood(name).filter((r) => r.v !== 'ok');
export const VERDICT = { ok: { icon: '✅', label: 'V pořádku' }, pozor: { icon: '⚠️', label: 'Opatrně' }, ne: { icon: '⛔', label: 'Nedoporučuje se' } };

// ---------- miminko týden po týdnu (přibližná délka a váha) ----------
const SIZES = {
  4: ['🌱', 'mák', '0,1 cm'], 5: ['🌱', 'sezamové semínko', '0,2 cm'], 6: ['🫘', 'čočka', '0,5 cm'], 7: ['🫐', 'borůvka', '1 cm'],
  8: ['🍇', 'malina', '1,6 cm · 1 g'], 9: ['🍒', 'třešeň', '2,3 cm · 2 g'], 10: ['🍓', 'jahoda', '3 cm · 4 g'], 11: ['🫒', 'fík', '4 cm · 7 g'],
  12: ['🍋', 'limetka', '5,4 cm · 14 g'], 13: ['🍋', 'citron', '7,4 cm · 23 g'], 14: ['🍑', 'nektarinka', '8,7 cm · 43 g'], 15: ['🍎', 'jablko', '10 cm · 70 g'],
  16: ['🥑', 'avokádo', '11,6 cm · 100 g'], 17: ['🍐', 'hruška', '13 cm · 140 g'], 18: ['🫑', 'paprika', '14 cm · 190 g'], 19: ['🥭', 'mango', '15 cm · 240 g'],
  20: ['🍌', 'banán', '25 cm · 300 g'], 21: ['🥕', 'mrkev', '27 cm · 360 g'], 22: ['🌽', 'kukuřičný klas', '28 cm · 430 g'], 23: ['🍊', 'grapefruit', '29 cm · 500 g'],
  24: ['🍈', 'cukrový meloun', '30 cm · 600 g'], 25: ['🥦', 'květák', '34 cm · 660 g'], 26: ['🥬', 'hlávkový salát', '35 cm · 760 g'], 27: ['🥦', 'brokolice', '36 cm · 875 g'],
  28: ['🍆', 'lilek', '37 cm · 1 kg'], 29: ['🎃', 'dýně hokaido', '38 cm · 1,15 kg'], 30: ['🥬', 'hlávka zelí', '40 cm · 1,3 kg'], 31: ['🥥', 'kokos', '41 cm · 1,5 kg'],
  32: ['🥬', 'čínské zelí', '42 cm · 1,7 kg'], 33: ['🍍', 'ananas', '44 cm · 1,9 kg'], 34: ['🍈', 'medový meloun', '45 cm · 2,1 kg'], 35: ['🍈', 'malý vodní meloun', '46 cm · 2,4 kg'],
  36: ['🥬', 'kapusta', '47 cm · 2,6 kg'], 37: ['🥬', 'mangold', '49 cm · 2,9 kg'], 38: ['🧅', 'pórek', '50 cm · 3,1 kg'], 39: ['🍉', 'meloun', '51 cm · 3,3 kg'],
  40: ['🎃', 'dýně', '51 cm · 3,5 kg'],
};
const STAGES = [
  { to: 8, baby: 'Tvoří se základy všech orgánů, kolem 6. týdne začíná bít srdíčko.', mom: 'Únava, citlivá prsa a nevolnosti jsou teď úplně běžné. Kyselina listová denně (aspoň do 12. týdne).' },
  { to: 13, baby: 'Miminko má všechny orgány, prstíčky a začíná se hýbat (zatím to necítíš).', mom: 'Konec 1. trimestru se blíží – nevolnosti obvykle začnou ustupovat. Čeká tě screening 1. trimestru.' },
  { to: 17, baby: 'Rychle roste, tvoří se kosti a miminko už umí polykat a zívat.', mom: '2. trimestr bývá nejpříjemnější – víc energie, méně nevolností. Bříško začíná být vidět.' },
  { to: 22, baby: 'Slyší zvuky zvenku. Mezi 18. a 22. týdnem obvykle ucítíš první pohyby („bublinky“).', mom: 'Velký ultrazvuk zkontroluje orgány miminka. Pohyb (procházky, plavání, cvičení pro těhotné) je teď skvělý.' },
  { to: 27, baby: 'Plíce se připravují na dýchání, miminko má pravidelný rytmus spánku a bdění.', mom: 'Test na těhotenskou cukrovku (oGTT). Spi radši na boku, víc pij.' },
  { to: 32, baby: 'Začátek 3. trimestru – miminko rychle přibírá, otevírá oči a reaguje na světlo.', mom: 'Častější únava, pálení žáhy a otoky nohou. Menší porce častěji pomáhají i na pálení žáhy.' },
  { to: 36, baby: 'Většina miminek se otočí hlavičkou dolů. Přibírá asi 200 g týdně.', mom: 'Připrav tašku do porodnice a přihlas se v porodnici. Od 36. týdne bývají kontroly každý týden.' },
  { to: 43, baby: 'Miminko je donošené a připravené na svět – porod se může ozvat kdykoli.', mom: 'Při pravidelných kontrakcích, odtoku plodové vody, krvácení nebo když miminko přestane kopat → porodnice.' },
];
export const CHECKUPS = [
  { id: 'first', from: 6, to: 12, name: 'První návštěva u gynekologa', what: 'Potvrzení těhotenství, těhotenská průkazka, krevní testy (krevní skupina, krevní obraz, HIV, syfilis, hepatitida B, cukr), moč.' },
  { id: 'scr1', from: 11, to: 13, name: 'Screening 1. trimestru', what: 'Ultrazvuk (šíjové projasnění) a odběr krve – odhad rizika vrozených vad.' },
  { id: 'dent', from: 12, to: 30, name: 'Prohlídka u zubaře', what: 'V těhotenství máš nárok na 2 preventivní prohlídky – dásně jsou teď citlivější.' },
  { id: 'us20', from: 20, to: 22, name: 'Velký ultrazvuk', what: 'Podrobná kontrola orgánů miminka, placenty a plodové vody.' },
  { id: 'ogtt', from: 24, to: 28, name: 'Test na těhotenskou cukrovku (oGTT)', what: 'Nalačno vypiješ roztok glukózy a 2× ti odeberou krev.' },
  { id: 'blood28', from: 28, to: 30, name: 'Krevní obraz (+ anti-D u Rh−)', what: 'Kontrola chudokrevnosti. Rh negativní maminky můžou dostat injekci anti-D.' },
  { id: 'course', from: 28, to: 34, name: 'Předporodní kurz', what: 'Nepovinné – porod, dýchání, péče o miminko. Často pořádá i porodnice.' },
  { id: 'us30', from: 30, to: 32, name: 'Ultrazvuk 3. trimestru', what: 'Růst a poloha miminka, placenta, plodová voda.' },
  { id: 'gbs', from: 35, to: 37, name: 'Stěr na streptokoky (GBS) + krev', what: 'Výtěr kvůli streptokokům skupiny B; znovu HIV, syfilis, hepatitida B a krevní obraz.' },
  { id: 'birth', from: 36, to: 37, name: 'Přihláška do porodnice', what: 'Některé porodnice chtějí přihlášku mnohem dřív – zjisti si to včas.' },
  { id: 'ctg', from: 40, to: 42, name: 'Kontroly v porodnici po termínu (CTG)', what: 'Monitor ozev miminka obvykle každé 2–3 dny až do porodu.' },
];
export const NAUSEA_TIPS = [
  'Jez málo a často – každé 2–3 hodiny. Prázdný žaludek nevolnost zhoršuje.',
  'Ráno ještě v posteli sněz pár suchých krekrů nebo kousek rohlíku, teprve pak vstávej.',
  'Studená jídla málo voní, takže se snáší líp (jogurt, sendvič, ovoce, studená rýže nebo brambory).',
  'Pij po malých doušcích mezi jídly, ne přímo k jídlu. Pomáhá voda s citronem nebo zázvorový čaj.',
  'Zázvor (čaj, bonbony) a kyselé věci (citron, kyselé bonbony) nevolnost často zmírní.',
  'Vynech tučná, smažená a hodně kořeněná jídla a silné vůně při vaření (větrej, vař víc dopředu).',
  'Bílkoviny ke každému jídlu (jogurt, tvaroh, vejce natvrdo, šunka) drží hladinu cukru stabilní.',
  'Prenatální vitamíny ber večer nebo s jídlem, pokud ti ráno dělají zle.',
];
export const NAUSEA_DOCTOR = 'K lékaři hned, když nic neudržíš (ani tekutiny) déle než 24 hodin, hubneš, močíš málo nebo tmavě, nebo se točí hlava – může jít o hyperemesis, která se léčí.';

// ---------- klíčové živiny (denní doporučení; těhotné podle EFSA/DACH, zaokrouhleno) ----------
export const NUTRIENTS = [
  { k: 'folat', label: 'Kyselina listová', unit: 'µg', preg: 600, f: 300, m: 300, src: 'listová zelenina, brokolice, luštěniny, celozrnné pečivo' },
  { k: 'jod', label: 'Jód', unit: 'µg', preg: 220, f: 150, m: 150, src: 'jodidovaná sůl, mléko a jogurt, vejce, ryby' },
  { k: 'zelezo', label: 'Železo', unit: 'mg', preg: 27, f: 15, m: 10, src: 'hovězí, luštěniny, špenát – s vitaminem C (paprika, citrusy) se vstřebá líp' },
  { k: 'vapnik', label: 'Vápník', unit: 'mg', preg: 1000, f: 1000, m: 1000, src: 'mléko, jogurt, tvrdý sýr, minerálka, mák, mandle' },
  { k: 'omega3', label: 'Omega-3 (DHA)', unit: 'mg', preg: 200, f: 250, m: 250, src: 'losos, makrela, sardinky (1–2× týdně), vlašské ořechy' },
  { k: 'vitd', label: 'Vitamin D', unit: 'µg', preg: 20, f: 20, m: 20, src: 'ryby, vejce, slunce; v zimě často doplněk (bezpečný limit 100 µg = 4000 IU denně)' }, // 20 µg = 800 IU (DACH, bez slunce)
  { k: 'vlaknina', label: 'Vláknina', unit: 'g', preg: 30, f: 30, m: 30, src: 'zelenina, ovoce, luštěniny, ovesné vločky, celozrnné' },
];
export const nutrientTarget = (n, p) => (pregWeekNow(p) != null ? n.preg : n[p.sex === 'f' ? 'f' : 'm']);

// ---------- obrazovka 🤰 Těhotenství ----------
const pv = { q: '', res: null, ai: null, busy: false, err: '' };
const fmtDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });

export function viewPregnancy(p, ctx) {
  const { esc, S } = ctx;
  const days = pregDaysNow(p);
  if (days == null) return '<p class="empty">Těhotenství není v Nastavení zapnuté.</p>';
  const w = Math.floor(days / 7), d = days % 7, tri = trimester(w);
  const due = dueDateOf(p);
  const toDue = Math.round((new Date(`${due}T12:00:00`) - new Date(`${ctx.todayISO()}T12:00:00`)) / 864e5);
  const size = SIZES[Math.min(40, Math.max(4, w))];
  const stage = STAGES.find((s) => w <= s.to) || STAGES[STAGES.length - 1];
  const checks = S().pregnancy?.[p.id]?.checks || {};
  const pct = Math.min(100, (days / 280) * 100);
  const verdictHtml = (r) => `<div class="pg-res ${r.v}"><b>${VERDICT[r.v].icon} ${esc(r.name)}</b> <span class="muted small">· ${VERDICT[r.v].label}</span><p class="small">${esc(r.why)}</p></div>`;
  return `
  <section class="diary-card pg-head">
    <div class="pg-week"><b>${w}+${d}</b><span>týden</span></div>
    <div><h3>${tri}. trimestr · ${w}. týden a ${d} ${d === 1 ? 'den' : d >= 2 && d <= 4 ? 'dny' : 'dní'}</h3>
      <p class="small">Termín porodu ≈ <b>${fmtDate(due)}</b>${toDue > 0 ? ` · zbývá ${toDue} dní` : ''}</p>
      <div class="mbar-track"><div class="mbar-fill" style="width:${pct}%"></div></div></div>
  </section>
  <details class="pg-due"><summary class="muted small">${p.dueDate ? 'Termín porodu zadaný z průkazky – změnit' : 'Znáš termín porodu z těhotenské průkazky? Zadej ho pro přesný týden'}</summary>
    <div class="inline"><input id="d-pg-due" type="date" value="${esc(p.dueDate || '')}"><button class="btn" data-action="d-pg-due-save">Uložit</button>${p.dueDate ? '<button class="btn ghost" data-action="d-pg-due-clear">Zrušit</button>' : ''}</div></details>

  <section class="diary-card">
    <h3>${size[0]} Miminko je velké asi jako ${esc(size[1])}</h3>
    <p class="small muted">${esc(size[2])} (přibližně)</p>
    <p class="small">👶 ${esc(stage.baby)}</p>
    <p class="small">🤰 ${esc(stage.mom)}</p>
  </section>

  <section class="diary-card">
    <h3>🍽️ Můžu tohle jíst?</h3>
    <div class="inline"><input id="d-pg-q" type="search" placeholder="např. hermelín, sushi, tiramisu, káva" value="${esc(pv.q)}"><button class="btn primary" data-action="d-pg-check">Zjistit</button></div>
    ${pv.res ? (pv.res.length ? pv.res.map(verdictHtml).join('') : '<p class="muted small">V rychlém seznamu to není – ptám se AI…</p>') : '<p class="muted small">Rychlá odpověď funguje i bez internetu. U ostatního se zeptá AI.</p>'}
    ${pv.busy ? '<p class="muted small"><span class="spin dark"></span> Ptám se AI…</p>' : ''}
    ${pv.err ? `<p class="err">${esc(pv.err)}</p>` : ''}
    ${pv.ai ? `<div class="pg-res ${pv.ai.v}"><b>${VERDICT[pv.ai.v].icon} ${esc(pv.q)}</b> <span class="muted small">· ${VERDICT[pv.ai.v].label} · ✨ AI</span><p class="small">${esc(pv.ai.why)}</p>${pv.ai.tip ? `<p class="small">💡 ${esc(pv.ai.tip)}</p>` : ''}</div>` : ''}
    ${pv.res?.length && !pv.ai && !pv.busy ? '<button class="btn small ghost" data-action="d-pg-ai">✨ Zeptat se AI podrobněji</button>' : ''}
  </section>

  <section class="diary-card">
    <h3>🤢 Nevolnosti</h3>
    <label class="toggle"><input type="checkbox" data-action="d-pg-nausea" ${p.nausea ? 'checked' : ''}> Teď mám nevolnosti <span class="muted small">(návrhy jídel „Co ještě sníst?“ budou šetrnější)</span></label>
    ${p.nausea || w <= 14 ? `<ul class="pg-tips">${NAUSEA_TIPS.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><p class="small err-soft">🩺 ${esc(NAUSEA_DOCTOR)}</p>` : '<p class="muted small">Tipy se ukážou, když zaškrtneš nevolnosti.</p>'}
  </section>

  <section class="diary-card">
    <h3>🩺 Vyšetření</h3>
    <p class="muted small">Prohlídky u gynekologa bývají zhruba 1× za 4 týdny, od 36. týdne každý týden. Přesné termíny určuje lékař – tohle je orientační přehled.</p>
    <ul class="pg-checks">${CHECKUPS.map((c) => {
    const st = checks[c.id] || {};
    const cls = st.done ? 'done' : w > c.to ? 'late' : w >= c.from - 1 ? 'now' : '';
    return `<li class="${cls}">
        <label class="pg-ck"><input type="checkbox" data-action="d-pg-check-done" data-id="${c.id}" ${st.done ? 'checked' : ''}>
          <span><b>${esc(c.name)}</b> <span class="muted small">${c.from}.–${c.to}. týden${cls === 'now' ? ' · teď' : ''}</span><br><span class="small">${esc(c.what)}</span></span></label>
        <input type="date" class="pg-date" id="d-pgdate-${c.id}" value="${esc(st.date || '')}" aria-label="Termín: ${esc(c.name)}">
      </li>`;
  }).join('')}</ul>
  </section>
  <p class="muted small">Obecné informace podle běžných doporučení (NHS, česká prenatální péče). Při jakýchkoli pochybnostech rozhoduje lékař nebo porodní asistentka.</p>`;
}

export async function pregnancyAction(a, el, p, ctx) {
  const { render, update } = ctx;
  const setPerson = (fn) => update((s) => { const me = s.settings.people.find((x) => x.id === p.id); if (me) fn(me); });
  const setCheck = (id, patch) => update((s) => {
    s.pregnancy = s.pregnancy || {};
    const mine = s.pregnancy[p.id] = s.pregnancy[p.id] || { checks: {} };
    mine.checks = mine.checks || {};
    mine.checks[id] = { ...(mine.checks[id] || {}), ...patch };
  });
  switch (a) {
    case 'd-pg-check': {
      pv.q = document.getElementById('d-pg-q').value.trim();
      pv.ai = null; pv.err = '';
      if (!pv.q) { pv.res = null; render(); return true; }
      pv.res = checkFood(pv.q);
      render();
      if (!pv.res.length) return pregnancyAction('d-pg-ai', el, p, ctx);
      return true;
    }
    case 'd-pg-ai': {
      if (!pv.q) return true;
      pv.busy = true; pv.err = ''; render();
      try { pv.ai = await ctx.canEat({ food: pv.q, week: pregWeekNow(p) }); } catch (e) { pv.err = e.message; }
      pv.busy = false; render(); return true;
    }
    case 'd-pg-nausea': setPerson((me) => { me.nausea = el.checked; }); return true;
    case 'd-pg-due-save': {
      const v = document.getElementById('d-pg-due').value;
      if (!v) return true;
      const probe = { preg: true, dueDate: v };
      if (pregDaysNow(probe) == null) { ctx.toast('Tohle datum nesedí – zadej termín porodu z průkazky.'); return true; }
      setPerson((me) => { me.dueDate = v; me.pregWeek = pregDaysNow(probe) / 7; me.pregDate = ctx.todayISO(); }); // přesně i se dny (pro případ zrušení termínu)
      ctx.toast(`Termín porodu uložen – teď ${pregWeekNow(probe)}. týden`); return true;
    }
    case 'd-pg-due-clear': setPerson((me) => { me.dueDate = null; }); return true;
    case 'd-pg-check-done': setCheck(el.dataset.id, { done: el.checked }); return true;
  }
  return false;
}
export function pregnancyChange(e, p, ctx) {
  const m = e.target.id?.match(/^d-pgdate-(\w+)$/);
  if (!m) return false;
  ctx.update((s) => {
    s.pregnancy = s.pregnancy || {};
    const mine = s.pregnancy[p.id] = s.pregnancy[p.id] || { checks: {} };
    mine.checks = mine.checks || {};
    mine.checks[m[1]] = { ...(mine.checks[m[1]] || {}), date: e.target.value };
  });
  return true;
}
export const pregnancyKeydown = (e) => { if (e.key === 'Enter' && e.target.id === 'd-pg-q') { e.preventDefault(); document.querySelector('[data-action=d-pg-check]')?.click(); return true; } return false; };

// ---------- doplňky stravy (u osoby: p.supps = [{id, name, n: {folat, jod, …}, qty}]) ----------
// Hodnoty předvoleb podle běžného složení na obalu – v appce jdou upravit (výrobci složení občas mění).
export const SUPP_PRESETS = [
  { name: 'Femibion 1', n: { folat: 800, jod: 150, vitd: 20 }, note: 'kyselina listová 400 µg + metafolin, jód, vitamin D, B a C, E' },
  { name: 'Femibion 2 (tableta + kapsle)', n: { folat: 800, jod: 150, vitd: 20, omega3: 200 }, note: 'jako Femibion 1 + kapsle s DHA' },
  { name: 'Vitamin D3 2000 IU', n: { vitd: 50 }, note: '2000 IU = 50 µg' },
  { name: 'Vitamin D3 1000 IU', n: { vitd: 25 }, note: '1000 IU = 25 µg' },
  { name: 'Omega-3 / DHA (1 kapsle)', n: { omega3: 250 }, note: 'zkontroluj EPA+DHA na obalu' },
  { name: 'Železo (1 tableta)', n: { zelezo: 20 }, note: 'množství železa podle obalu' },
  { name: 'Hořčík + vápník (1 tableta)', n: { vapnik: 300 }, note: 'vápník podle obalu' },
];
// Horní bezpečné limity pro příjem z doplňků (EFSA) – upozorníme, když je doplňky přesáhnou
export const SUPP_UL = { folat: 1000, vitd: 100, jod: 600, zelezo: 45 };
export const suppsOf = (p) => (Array.isArray(p.supps) ? p.supps : []);
// Součet živin z doplňků za den (vynechané v daný den se nepočítají)
export function suppTotals(p, skip = {}) {
  const out = {};
  for (const s of suppsOf(p)) {
    if (skip[s.id]) continue;
    for (const [k, v] of Object.entries(s.n || {})) out[k] = (out[k] || 0) + (+v || 0) * (+s.qty || 1);
  }
  return out;
}
export const suppText = (s) => NUTRIENTS.filter((n) => +s.n?.[n.k]).map((n) => `${n.label} ${s.n[n.k]} ${n.unit}`).join(', ');
