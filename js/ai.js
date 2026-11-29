import { CATALOG, CATEGORIES, PROTEINS, RARE } from './catalog.js';
import { anyPregnant, PREGNANCY_PROMPT, lunchKcal } from './nutrition.js';

const healthBlock = (s) => {
  const ppl = s.people || [];
  const avg = ppl.length ? Math.round(ppl.reduce((a, p) => a + lunchKcal(p), 0) / ppl.length / 10) * 10 : 600;
  return `- Jedna porce má mít cca ${avg - 50}–${avg + 50} kcal (porce si ještě dopočítáme podle člověka).${anyPregnant(ppl) ? `\n${PREGNANCY_PROMPT}` : ''}`;
};

// ---------- Gemini: společné části ----------
export const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-lite-latest'];

const catalogBlock = () => `Katalog (id = název [jednotka]):
${Object.values(CATALOG).map((c) => `${c.id} = ${c.name} [${c.unit}]`).join('\n')}

Kategorie: ${Object.keys(CATEGORIES).join(', ')}
Protein (hlavní zdroj): ${PROTEINS.join(', ')}`;

const RECIPE_SCHEMA = `{"name":"","cuisine":"","emoji":"jedno emoji","protein":"","time":minuty,"kcal":na porci,"p":bílkoviny g,"c":sacharidy g,"f":tuky g,
"img":"krátký anglický popis jídla pro hledání fotky",
"ingredients":[{"catalogId":"id nebo null","name":"","amount":číslo,"unit":"g|ml|ks","category":"jedna z kategorií"}],
"steps":["krok 1","krok 2"]}`;

const unitRules = (portions) => `- V postupu piš čísla číslicemi a s jednotkami (200 °C, 15 minut, 2 lžíce), aby šel spustit časovač.
- Vše česky. Množství ingrediencí pro ${portions} porce v gramech (g), mililitrech (ml) nebo kusech (ks). Koření v kusech = lžičky.
- Pokud ingredience odpovídá položce z katalogu, vyplň catalogId (a použij jeho jednotku), jinak catalogId = null.`;

// Zkoušíme modely postupně: přetížený (503), zrušený (404) nebo vyčerpaný (429) přeskočíme.
async function callGemini(settings, prompt, temperature = 1.0, tools = null) {
  if (!settings.geminiKey) throw new Error('Chybí Gemini API klíč (Nastavení).');
  if (!navigator.onLine) throw new Error('Jsi offline – Gemini potřebuje internet.');
  const models = [...new Set([settings.geminiModel, ...FALLBACK_MODELS].filter((m) => m && m !== 'auto'))];
  let data, lastErr = '';
  for (const model of models) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }],
          // s nástroji (čtení webu) Gemini neumí vynutit JSON, proto ho pak vytáhneme z textu
          generationConfig: tools ? { temperature } : { responseMimeType: 'application/json', temperature },
          ...(tools ? { tools } : {}),
        }),
      });
      if (res.ok) { data = await res.json(); break; }
      const t = await res.text();
      if (res.status === 400 || res.status === 403) throw new Error(`Gemini odmítl klíč (${res.status}). Zkontroluj ho v Nastavení.`);
      lastErr = res.status === 429 ? 'vyčerpaný bezplatný limit, zkus to za chvíli' : `${model}: ${res.status} ${t.slice(0, 120)}`;
    } catch (e) {
      if (e.message.startsWith('Gemini odmítl')) throw e;
      lastErr = e.name === 'AbortError' ? `${model} neodpověděl včas` : e.message;
    } finally { clearTimeout(timer); }
  }
  if (!data) throw new Error(`Gemini teď nejde použít: ${lastErr}`);
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  try { return JSON.parse(text); } catch {}
  const m = text.match(/[\[{][\s\S]*[\]}]/); // JSON uprostřed textu / v ```json bloku
  try { if (m) return JSON.parse(m[0]); } catch {}
  throw new Error('Gemini vrátil nečitelnou odpověď, zkus znovu.');
}

function normalizeRecipe(r, settings, id, source) {
  return {
    id, source,
    name: String(r.name || 'Recept'),
    cuisine: String(r.cuisine || ''),
    emoji: r.emoji || '🍽️',
    protein: PROTEINS.includes(r.protein) ? r.protein : 'vege',
    time: +r.time || 30, kcal: +r.kcal || 0, p: +r.p || 0, c: +r.c || 0, f: +r.f || 0,
    img: r.img || r.name,
    servings: settings.portions,
    ingredients: (r.ingredients || []).map((x) => {
      let cat = CATALOG[x.catalogId];
      // AI občas dá jinou jednotku než katalog (vejce v gramech) – převeď kg/l, při nesouladu hmotnost/kusy katalog nepoužij
      const kind = (u) => (/^(g|kg|gram)/i.test(u || '') ? 'm' : /^(ml|l|litr)/i.test(u || '') ? 'v' : 'c');
      if (cat && x.unit && kind(x.unit) !== kind(cat.unit)) { x = { ...x, name: x.name || cat.name, category: x.category || cat.cat }; cat = null; }
      if (cat && /^(kg|l|litr)/i.test(x.unit || '') && /^(g|ml)$/.test(cat.unit)) x = { ...x, amount: (+x.amount || 0) * 1000 };
      return {
        catalogId: cat ? cat.id : null,
        name: cat ? cat.name : String(x.name || ''),
        amount: +x.amount || 0,
        unit: cat ? cat.unit : (x.unit || 'ks'),
        label: cat ? cat.label : (x.unit || 'ks'),
        category: cat ? cat.cat : (CATEGORIES[x.category] ? x.category : 'konzervy'),
      };
    }),
    steps: (r.steps || []).map(String),
  };
}
// Gemini vymýšlí na celý počet porcí (2), na naše velikosti porcí přepočítává appka.
const base = (s) => ({ ...s, portions: Math.max(1, Math.round(+s.portions || 2)) });
// Co je v ČR v sezóně (levnější a chutnější). Měsíc 1–12.
export function seasonal(month = new Date().getMonth() + 1) {
  const S = {
    zima: 'zelí (bílé i červené), kapusta, mrkev, petržel, celer, řepa, pórek, cibule, brambory, dýně (prosinec), jablka, hrušky, citrusy',
    jaro: 'špenát, ředkvičky, jarní cibulka, saláty, kedlubny, chřest (květen), pažitka, medvědí česnek, rebarbora',
    leto: 'cukety, rajčata, papriky, okurky, zelené fazolky, brokolice, květák, kukuřice, lilek, nové brambory, bylinky, jahody, meruňky',
    podzim: 'dýně (hokkaido), zelí, kapusta, mrkev, řepa, brokolice, květák, pórek, papriky (září), batáty, jablka, švestky',
  };
  const key = [12, 1, 2].includes(month) ? 'zima' : month <= 5 ? 'jaro' : month <= 8 ? 'leto' : 'podzim';
  return S[key];
}
const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ---------- Gemini: generování nových receptů ----------
// Chuťový profil sestavený z toho, co v appce děláme (hodnocení, oblíbené, uvařené, nahrazené suroviny…).
function tasteBlock(t = {}) {
  const line = (label, arr, n = 12) => (arr && arr.length ? `- ${label}: ${arr.slice(0, n).join('; ')}.` : '');
  const lines = [
    line('Tato jídla nám chutnala nebo je vaříme často – navrhuj jídla v podobném duchu (podobné chutě a suroviny), ale NE stejná jídla', t.liked, 15),
    line('Suroviny, které v oblíbených jídlech používáme nejčastěji – používej je rádi', t.likedIngredients, 15),
    line('Tato jídla nám nechutnala nebo jsme je skryli – vyhni se podobným', t.disliked, 15),
    line('Tyto suroviny jsme v receptech nahrazovali – spíš je nepoužívej', t.replaced, 12),
  ].filter(Boolean);
  return lines.length ? `\nNAŠE CHUTĚ (učíme se z toho, co v appce děláme – ber to vážně):\n${lines.join('\n')}\n` : '';
}

export async function generateRecipes({ settings: rawSettings, count = 4, ingredients = '', cuisine = '', existingNames = [], dealItems = [], taste = {} }) {
  const settings = base(rawSettings);
  const rareNames = [...RARE].map((id) => CATALOG[id]?.name).filter(Boolean).join(', ');
  const prompt = `Jsi kuchař a výživový poradce. Vymysli ${count} NOVÝCH receptů na OBĚD pro ${settings.portions} osoby.

Pravidla:
- FIT styl: hodně bílkovin (ideálně 35+ g na porci), přiměřeně sacharidů, žádná bílá mouka, cukr jen minimálně (med po lžičkách je ok).
- Žádná těžká česká jídla (knedlíky, svíčková, smažené řízky, ovocné knedlíky…).
- Málo omáček – spíš glazury, dresinky, marinády.
- Máme rádi: ${settings.likes}.
- NIKDY nepoužívej: ${settings.avoid}.
${healthBlock(settings)}
- Když je potřeba něco připravit předem (marináda přes noc, rýže den předem), napiš to v kroku výslovně slovy „den předem“ nebo „přes noc“.
- SNADNÉ na doma: max. 40 minut, žádné speciální techniky, max. cca 12 ingrediencí.
- VYBAVENÍ kuchyně: ${settings.equipment || 'trouba, sporák'}. Kde to dává smysl (maso, brambory, hranolky, zelenina, špízy, ryba, kuře), připravuj v HORKOVZDUŠNÉ FRITÉZE – méně tuku. V kroku vždy uveď teplotu a čas, např. „Vlož do horkovzdušné fritézy na 200 °C na 12–15 minut, v polovině otoč.“ Ostatní (těstoviny, omáčky, wok) na sporáku. Jasmínovou/basmati rýži vař vždy v RÝŽOVARU – v kroku jen napiš „Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).“, nepopisuj vaření rýže v hrnci.
- Jen OBVYKLÉ suroviny, které jsou běžně k dostání v supermarketech v malém českém městě (${settings.city ? `${settings.city}: ` : ''}${settings.shops.join(', ')}). Žádné exotické suroviny ze specializovaných asijských obchodů – asijské chutě stav ze sójovky, zázvoru, česneku, limetky, chilli, sezamu, rýžového octa, rybí omáčky.
- Přednostně používej suroviny z katalogu níže.
- SEZÓNA: teď je v sezóně ${seasonal()}. Zeleninu vybírej přednostně z nich (je levnější a chutnější).
${ingredients ? `- Recepty musí využít tyto suroviny: ${ingredients}.` : ''}
${dealItems.length ? `- ŠETŘÍME: postav recepty hlavně na surovinách, které jsou tento týden v akci (hlavní bílkovina má být z tohoto seznamu): ${dealItems.join('; ')}.` : ''}
${cuisine ? `- Kuchyně: ${cuisine}.` : '- Střídej kuchyně (asijské častěji), ale vždy v podobě, kterou zvládne a ocení běžná česká domácnost.'}
- Většinou ZNÁMÁ a oblíbená jídla (kuře na různé způsoby, steaky, smažená rýže, teriyaki, kung pao, těstoviny, pečené brambory, špízy…), občas něco nového.
- SUROVINY: hlavně BĚŽNÉ, které zná každá česká domácnost a jsou vždy v Lidlu, Tesku, Bille i Penny (kuřecí a krůtí maso, hovězí, vepřové, rýže, brambory, těstoviny, běžná zelenina, jogurt, tvaroh, vejce, sójovka, česnek, zázvor…).
- Méně obvyklé suroviny (${rareNames} apod.) použij jen výjimečně: nejvýš v jednom z ${count} receptů a jen jednu. Ne jako samozřejmou přílohu.
${tasteBlock(taste)}
- Nesmí se opakovat tato jídla: ${existingNames.slice(-80).join('; ') || '(zatím žádná)'}.
${unitRules(settings.portions)}

${catalogBlock()}

Vrať POUZE JSON pole objektů:
[${RECIPE_SCHEMA}]`;

  let arr = await callGemini(settings, prompt, 1.0);
  if (!Array.isArray(arr)) arr = [arr];
  const avoid = settings.avoid.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return arr
    .map((r) => normalizeRecipe(r, settings, newId('ai'), 'ai'))
    // pojistka: vyhoď recepty se zakázanou surovinou
    .filter((r) => !avoid.some((a) => (r.name + ' ' + r.ingredients.map((i) => i.name).join(' ')).toLowerCase().includes(a)));
}

// ---------- Gemini: vlastní recept z vloženého textu ----------
export async function parseRecipe({ settings: rawSettings, text }) {
  const settings = base(rawSettings);
  const prompt = `Převeď tento recept do strukturované podoby. Text může být zkopírovaný z webu, z poznámek, nebo NADIKTOVANÝ hlasem –
pak bývá bez interpunkce, s čísly slovy („dvě stě gramů“, „půl kila“, „lžička“) a s chybami rozpoznávání řeči. Domysli správný význam.
- Zachovej jídlo i postup, jen ho přehledně rozděl do kroků. Nic si nevymýšlej navíc.
- Přepočítej množství na ${settings.portions} porce. Chybějící údaje (čas, makra na porci, kuchyni, emoji) rozumně odhadni.
${unitRules(settings.portions)}

${catalogBlock()}

RECEPT:
"""
${text.slice(0, 12000)}
"""

Vrať POUZE jeden JSON objekt:
${RECIPE_SCHEMA}`;
  const r = await callGemini(settings, prompt, 0.2);
  return normalizeRecipe(Array.isArray(r) ? r[0] : r, settings, newId('own'), 'own');
}

// ---------- Gemini: recept z webové stránky (recepty.cz, toprecepty.cz, vareni.cz…) ----------
export async function importRecipeUrl({ settings: rawSettings, url }) {
  const settings = base(rawSettings);
  const prompt = `Přečti recept na stránce ${url} a převeď ho VĚRNĚ do strukturované podoby – je to recept od skutečného autora, nic nevymýšlej ani neupravuj na FIT.
- Přepočítej množství na ${settings.portions} porce (podle počtu porcí v originále). Chybějící údaje (čas, makra na porci, kuchyni, emoji, protein) rozumně odhadni.
- Pokud stránku nejde načíst nebo na ní není recept, vrať jen {"error":"krátký důvod"}.
${unitRules(settings.portions)}

${catalogBlock()}

Vrať POUZE jeden JSON objekt (bez dalšího textu):
${RECIPE_SCHEMA}`;
  const r0 = await callGemini(settings, prompt, 0.1, [{ url_context: {} }]);
  const r = Array.isArray(r0) ? r0[0] : r0;
  if (!r || r.error || !(r.ingredients || []).length) throw new Error(`Recept se nepodařilo načíst${r?.error ? `: ${String(r.error).replace(/[.\s]+$/, '')}` : ''}. Některé weby automatické čtení blokují – zkopíruj text receptu a vlož ho do pole níže.`);
  const out = normalizeRecipe(r, settings, newId('web'), 'web');
  out.sourceUrl = url;
  out.sourceSite = new URL(url).hostname.replace(/^www\./, '');
  return out;
}

// ---------- Gemini: odhad výživových hodnot snědeného jídla (deník) ----------
export async function estimateNutrition({ settings, text }) {
  const prompt = `Odhadni výživové hodnoty jídla, které člověk snědl: „${text}“.
- Rozděl to na jednotlivé položky. U každé odhadni běžné české množství v gramech (pokud není uvedeno) a kalorie, bílkoviny, sacharidy a tuky pro TO množství.
- Používej typické hodnoty českých potravin (rohlík 43 g ≈ 130 kcal apod.). Názvy česky.
- Jídla z řetězců (McDonald's, KFC, Burger King, Starbucks, Bageterie Boulevard, Subway…): použij jejich OFICIÁLNÍ nutriční hodnoty pro ČR, pokud je znáš (velikost porce podle menu – malé/střední/velké hranolky, nápoje…). Do názvu dej značku.
- Jídlo v restauraci nebo v jídelně: počítej s většími porcemi a více tuku než doma (typický hlavní chod 700–1100 kcal).
Vrať POUZE JSON pole: [{"name":"","grams":číslo,"kcal":číslo,"p":číslo,"c":číslo,"f":číslo}]`;
  let r = await callGemini(settings, prompt, 0.2);
  if (!Array.isArray(r)) r = r.items || [r];
  return r.filter((x) => x && x.name).map((x) => ({ name: String(x.name), grams: +x.grams || 0, kcal: +x.kcal || 0, p: +x.p || 0, c: +x.c || 0, f: +x.f || 0 }));
}

// ---------- Gemini: přečtení nutriční tabulky z fotky obalu ----------
export async function readNutritionLabel({ settings, imageB64, mime = 'image/jpeg' }) {
  const r = await callGemini(settings, [
    { inline_data: { mime_type: mime, data: imageB64 } },
    { text: `Na fotce je obal potraviny. Přečti název výrobku, značku a výživové hodnoty NA 100 g (nebo 100 ml).
Pokud je tabulka jen na porci, přepočítej na 100 g. Pokud něco nejde přečíst, dej null. Hmotnost balení v gramech, pokud je vidět.
Vrať POUZE JSON {"name":"","brand":"","kcal":číslo,"p":číslo,"c":číslo,"f":číslo,"packageG":číslo|null,"readable":true|false}` },
  ], 0);
  const o = Array.isArray(r) ? r[0] : r;
  if (!o || o.readable === false || !(+o.kcal > 0)) throw new Error('Z fotky se nepodařilo přečíst hodnoty – vyfoť tabulku zblízka a ostře, nebo je opiš ručně.');
  return { name: String(o.name || ''), brand: String(o.brand || ''), kcal: +o.kcal || 0, p: +o.p || 0, c: +o.c || 0, f: +o.f || 0, packageG: +o.packageG || null };
}

// ---------- Gemini: odhad z fotky talíře ----------
const ITEMS_JSON = 'Vrať POUZE JSON pole: [{"name":"","grams":číslo,"kcal":číslo,"p":číslo,"c":číslo,"f":číslo}]';
const cleanItems = (r) => (Array.isArray(r) ? r : r?.items || [r]).filter((x) => x && x.name)
  .map((x) => ({ name: String(x.name), grams: +x.grams || 0, kcal: +x.kcal || 0, p: +x.p || 0, c: +x.c || 0, f: +x.f || 0 }));
export async function estimateFromPhoto({ settings, imageB64, note = '' }) {
  const r = await callGemini(settings, [
    { inline_data: { mime_type: 'image/jpeg', data: imageB64 } },
    { text: `Na fotce je jídlo, které člověk snědl${note ? ` (upřesnění: „${note}“)` : ''}. Rozpoznej jednotlivé položky na talíři,
odhadni jejich množství v gramech podle velikosti (běžný talíř má průměr asi 26 cm) a spočítej kalorie, bílkoviny, sacharidy a tuky pro TO množství.
Názvy česky. Pokud na fotce žádné jídlo není, vrať [].
${ITEMS_JSON}` },
  ], 0.2);
  const items = cleanItems(r);
  if (!items.length) throw new Error('Na fotce se nepodařilo rozpoznat jídlo – zkus ji vyfotit shora a celou.');
  return items;
}

// ---------- Gemini: co ještě sníst (podle zbytku denního cíle) ----------
export async function suggestNextMeal({ settings, mealLabel, remaining, eatenToday, person, supps = '', gaps = null }) {
  const r = await callGemini(settings, `Navrhni 3 různé možnosti na ${mealLabel} pro člověka, kterému dnes ještě zbývá ${Math.round(remaining.kcal)} kcal a ${Math.round(remaining.p)} g bílkovin
(sacharidy ${Math.round(remaining.c)} g, tuky ${Math.round(remaining.f)} g). Dnes už snědl/a: ${eatenToday || 'zatím nic'}.
- Jednoduché, z běžných surovin z českého supermarketu, rychlá příprava (do 15 minut), nebo co se dá koupit hotové.
- ${person.goal === 'lose' ? 'Cílem je hubnutí – sytá jídla s hodně bílkovinami a zeleninou.' : 'Vyvážené jídlo.'}
- Máme rádi: ${settings.likes}. Nikdy nepoužívej: ${settings.avoid}.
${anyPregnant([person]) ? PREGNANCY_PROMPT : ''}
${person.nausea ? '- Má teď těhotenské nevolnosti: navrhuj jídla, která se obvykle snáší dobře – menší porce, suchá (krekry, rohlík, rýže, brambory), studená nebo málo voňavá jídla, ne tučná ani kořeněná.\n' : ''}- Vitamíny a minerály: ${supps ? `bere doplňky ${supps} – to, co pokrývají, už jídlem honit nemusí. ` : ''}${gaps ? `Dnes zatím chybí (jídlo + doplňky vs. denní cíl): ${gaps}. Navrhuj jídla, která tyhle živiny doplní.` : `Odhadni z toho, co už snědl/a, které z živin (železo, vápník, vláknina, omega-3, jód, kyselina listová, vitamin D) jsou dnes nízko, a navrhuj jídla, která je doplní.`} Ke každé možnosti napiš do "boost", co hlavně doplňuje.
- Každá možnost ať se vejde do zbývajících kalorií (pokud zbývá málo, navrhni lehkou variantu).
Vrať POUZE JSON pole 3 objektů: [{"title":"krátký název","desc":"1 věta co a jak","boost":"např. železo, vláknina","items":[{"name":"","grams":číslo,"kcal":číslo,"p":číslo,"c":číslo,"f":číslo}]}]`, 0.9);
  const arr = (Array.isArray(r) ? r : r?.options || []).filter((o) => o && o.items);
  return arr.map((o) => ({ title: String(o.title || 'Návrh'), desc: String(o.desc || ''), boost: String(o.boost || ''), items: cleanItems(o.items) }));
}

// ---------- Gemini: celý den jednou větou ----------
export async function estimateDay({ settings, text, planned }) {
  const r = await callGemini(settings, `Člověk popsal, co dnes snědl: „${text}“.
Rozděl to na jednotlivé položky a každou přiřaď k jídlu dne: snidane, svacina1 (dopolední svačina), obed, svacina2 (odpolední svačina), vecere, jine (ostatní, např. sladkost nebo pití mimo jídla).
- Když jídlo dne není řečeno, odhadni ho podle pořadí a typu jídla.
- U každé položky odhadni běžné české množství v gramech (pokud není uvedeno) a kalorie, bílkoviny, sacharidy a tuky pro TO množství. Názvy česky.
- Jídla z řetězců (McDonald's, KFC…): oficiální hodnoty pro ČR, pokud je znáš.
${planned ? `- Pokud zmíní „oběd z plánu“ / „naplánovaný oběd“, je to: ${planned.name}, porce ${Math.round(planned.kcal)} kcal, B ${Math.round(planned.p)} g, S ${Math.round(planned.c)} g, T ${Math.round(planned.f)} g (grams = 0).` : ''}
Vrať POUZE JSON pole: [{"meal":"snidane","name":"","grams":číslo,"kcal":číslo,"p":číslo,"c":číslo,"f":číslo}]`, 0.2);
  const meals = ['snidane', 'svacina1', 'obed', 'svacina2', 'vecere', 'jine'];
  const arr = Array.isArray(r) ? r : r?.items || [];
  return cleanItems(arr).map((x, i) => ({ ...x, meal: meals.includes(arr.filter((y) => y && y.name)[i]?.meal) ? arr.filter((y) => y && y.name)[i].meal : 'jine' }));
}

// ---------- Gemini: můžu tohle jíst v těhotenství? ----------
export async function canEatPregnant({ settings, food, week }) {
  const r = await callGemini(settings, `Těhotná žena (${week}. týden) se ptá, jestli může jíst: „${food}“.
Odpověz podle běžných doporučení (NHS, česká gynekologická praxe) – listerie, toxoplazma, salmonela, rtuť, vitamin A, kofein, alkohol.
- verdict: "ok" (v pořádku), "pozor" (jen za podmínek nebo s mírou), "ne" (nedoporučuje se).
- why: 1–2 krátké věty proč, česky, bez strašení.
- tip: krátká bezpečná varianta nebo jak to upravit (může být prázdné).
Vrať POUZE JSON: {"verdict":"ok|pozor|ne","why":"","tip":""}`, 0.2);
  const v = ['ok', 'pozor', 'ne'].includes(r?.verdict) ? r.verdict : 'pozor';
  return { v, why: String(r?.why || ''), tip: String(r?.tip || '') };
}

// ---------- Gemini: vitamíny a minerály za den ----------
export async function analyzeNutrients({ settings, items, keys, targets = null, supps = '', pregnant = false }) {
  const r = await callGemini(settings, `Odhadni, kolik níže uvedené jídlo za den obsahuje těchto živin: ${keys.join(', ')}.
Jídlo (název a gramy): ${items.map((x) => `${x.name}${x.grams ? ` ${Math.round(x.grams)} g` : ''}`).join('; ')}.
- Používej typické hodnoty českých potravin; jodidovanou sůl počítej jen tam, kde se běžně solí.
- Jednotky: folat µg (DFE), jod µg, zelezo mg, vapnik mg, omega3 mg (EPA+DHA), vitd µg, vlaknina g.
- tips: 2–3 krátké tipy česky (tykej), čím jednoduše doplnit živiny, kterých bude i po započtení doplňků NEJMÉNĚ vůči cíli. Na živiny, které doplňky už pokrývají, tipy nedávej.
  ${targets ? `Denní cíle: ${targets}.` : ''} ${supps ? `Doplňky stravy dnes dodají navíc: ${supps}.` : 'Žádné doplňky nebere.'}
  Konkrétní běžné potraviny z českého obchodu a ke každé, co doplní (např. „k večeři kus lososa → omega-3 a vitamin D“). Ryby a ořechy nepleť dohromady. Den nemusí být u konce – formuluj to jako tip na zbytek dne nebo na zítra.${pregnant ? ' Je těhotná: jen potraviny bezpečné v těhotenství (žádná játra, tuňák max. občas, ryby propečené).' : ''}
Vrať POUZE JSON: {"folat":0,"jod":0,"zelezo":0,"vapnik":0,"omega3":0,"vitd":0,"vlaknina":0,"tips":[""]}`, 0.2);
  const out = { tips: (Array.isArray(r?.tips) ? r.tips : []).map(String).slice(0, 3) };
  keys.forEach((k) => { out[k] = Math.max(0, +r?.[k] || 0); });
  return out;
}

// ---------- Gemini: návrh tréninku ----------
export async function suggestWorkout({ settings, person, parts, place, minutes, allowed, recent, pregnant }) {
  const list = allowed.map((e) => `${e.key} = ${e.name} (${e.eq}${e.preg === 'pozor' ? ', v těhotenství opatrně' : ''}${e.cardio ? ', kardio' : ''})`).join('\n');
  const r = await callGemini(settings, `Jsi zkušený trenér. Navrhni trénink na ${minutes} minut: ${parts.join(', ')}. Místo: ${place === 'doma' ? 'doma, jen s vlastní vahou / jednoručkami' : 'posilovna'}.
Cvičenec: ${person.sex === 'f' ? 'žena' : 'muž'}, ${person.age} let, ${person.weight} kg, cíl: ${person.goal === 'lose' ? 'hubnutí a udržení svalů' : person.goal === 'gain' ? 'nabírání svalů' : 'kondice'}.
${pregnant ? `TĚHOTNÁ: jen bezpečné cviky, střední intenzita (zvládne mluvit), žádné zadržování dechu, žádné cviky vleže na zádech od 2. trimestru, žádné cviky na přímé svaly břicha, lehčí váhy, víc opakování. Připomeň pitný režim a konzultaci s lékařem.` : ''}
Poslední dny cvičil/a: ${recent.join(' | ') || 'nic'} – nezatěžuj znovu stejné svaly, pokud cvičil/a včera.
Vyber POUZE z tohoto seznamu (použij přesně klíč před „=“):
${list}
Rozcvičku zmiň v poznámce. 4–7 cviků podle času, od vícekloubových po izolované.
Vrať POUZE JSON: {"note":"1–2 věty (rozcvička, tip)","items":[{"key":"klíč","sets":číslo,"reps":"8–10","min":číslo pouze u kardia,"tip":"krátká rada k technice"}]}`, 0.7);
  const keys = new Set(allowed.map((e) => e.key));
  const items = (r.items || []).filter((x) => keys.has(x.key));
  if (!items.length) throw new Error('Návrh se nepovedl, zkus to znovu.');
  return { note: String(r.note || ''), items };
}

// ---------- Gemini: překlad postupu cviku ----------
export async function translateSteps({ settings, steps }) {
  const r = await callGemini(settings, `Přelož tento postup cviku do přirozené češtiny (tykej, stručně, odborné názvy svalů česky). Zachovej počet kroků.
${JSON.stringify(steps)}
Vrať POUZE JSON pole řetězců.`, 0.2);
  const arr = Array.isArray(r) ? r : r.steps || [];
  if (!arr.length) throw new Error('Překlad se nepovedl.');
  return arr.map(String);
}

// ---------- Gemini: úprava receptu (náhrada suroviny apod.) ----------
export async function adaptRecipe({ settings: rawSettings, recipe, instruction }) {
  const settings = base(rawSettings);
  const src = {
    name: recipe.name, cuisine: recipe.cuisine, emoji: recipe.emoji, protein: recipe.protein, time: recipe.time,
    kcal: recipe.kcal, p: recipe.p, c: recipe.c, f: recipe.f, img: recipe.img,
    ingredients: recipe.ingredients.map((i) => ({ catalogId: i.catalogId, name: i.name, amount: Math.round(i.amount * settings.portions / (recipe.servings || 2)), unit: i.unit, category: i.category })),
    steps: recipe.steps,
  };
  const prompt = `Uprav tento recept podle přání: „${instruction}“.
- Změň jen to, co je potřeba (suroviny, množství, kroky postupu, případně název). Zbytek nech stejný.
- Dodrž FIT styl a nikdy nepoužívej: ${settings.avoid}.
${anyPregnant(settings.people) ? PREGNANCY_PROMPT : ''}
- Vybavení kuchyně: ${settings.equipment || 'trouba, sporák'} (horkovzdušnou fritézu používej přednostně, kde to dává smysl).
- Náhrada musí být běžně dostupná v českém supermarketu. Přepočítej makra na porci.
${unitRules(settings.portions)}

${catalogBlock()}

PŮVODNÍ RECEPT (JSON):
${JSON.stringify(src)}

Vrať POUZE jeden JSON objekt upraveného receptu. Navíc vyplň pole "changes": krátký český popis změn pro uživatele,
např. "Brokolice → zelené fazolky (250 g)" nebo "Med vynechán, sladkost dodá mrkev". Jednotlivé změny odděl středníkem.
${RECIPE_SCHEMA.replace('"steps"', '"changes":"",\n"steps"')}`;
  let r = await callGemini(settings, prompt, 0.4);
  r = Array.isArray(r) ? r[0] : r;
  const out = normalizeRecipe(r, settings, newId('ai'), ['own', 'web'].includes(recipe.source) ? recipe.source : 'ai');
  if (recipe.sourceUrl) { out.sourceUrl = recipe.sourceUrl; out.sourceSite = recipe.sourceSite; }
  out.changes = String(r.changes || '').trim();
  return out;
}

// ---------- Fotky jídel ----------
// Výchozí: Openverse (zdarma, bez klíče, fotky pod licencí Creative Commons).
// Volitelně Pexels, pokud máš starší klíč.
const pending = new Map();
let queue = Promise.resolve();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Openverse hledá podle názvů a štítků fotek, takže vrací i lidi, zvířata apod. Bereme jen fotky,
// jejichž popis zmiňuje jídlo a aspoň 2 klíčová slova receptu. Radši žádná fotka než nesmyslná.
const FOOD_RE = /food|dish|meal|dinner|lunch|bowl|plate|recipe|cuisine|cooking|cooked|homemade|restaurant|rice|noodle|pasta|spaghetti|penne|salad|steak|chicken|beef|pork|shrimp|prawn|salmon|curry|potato|skewer|stir.?fry/;
const BAD_RE = /\b(woman|women|man|men|girl|boy|people|person|portrait|child|kid|baby|family|selfie|face|squirrel|bird|dog|cat|rooster|hen|cow|pig|animal|farm|zoo|wedding|party|market|street|store|shop|sign|menu|car|building|church|landscape|tree|flower|garden|alive|feather|mushroom|shiitake|squid|octopus|mussel|clam|oyster|crab|lobster|scallop|calamari)s?\b/;
const STOP = new Set(['with', 'and', 'the', 'food', 'dish', 'recipe', 'style', 'healthy', 'fresh', 'asian']);
// Druhy jídel: když fotka ukazuje polévku/pizzu/… a recept ne, je to jiné jídlo.
const DISH_TYPES = ['soup', 'ramen', 'pho', 'noodle', 'pasta', 'spaghetti', 'pizza', 'burger', 'sandwich', 'wrap', 'taco', 'burrito', 'sushi', 'curry', 'salad', 'cake', 'dessert', 'pie', 'bread', 'cookie', 'ice cream', 'drink', 'beer', 'coffee', 'cocktail', 'pancake', 'dumpling', 'stew', 'omelet', 'breakfast', 'sausage', 'hot dog', 'fries'];
const keywords = (q) => [...new Set(q.toLowerCase().match(/[a-z]+/g) || [])].filter((w) => w.length > 2 && !STOP.has(w));

function rank(hits, query) {
  const kw = keywords(query);
  const q = query.toLowerCase();
  const need = Math.min(kw.length, Math.max(2, Math.ceil(kw.length / 2))); // aspoň polovina klíčových slov
  return hits
    .map((h) => {
      const text = `${h.title || ''} ${(h.tags || []).map((t) => t.name).join(' ')}`.toLowerCase();
      const score = kw.filter((w) => text.includes(w)).length;
      const otherDish = DISH_TYPES.some((t) => !q.includes(t) && new RegExp(`\\b${t}(e?s)?\\b`).test(text));
      const ok = !BAD_RE.test(text) && FOOD_RE.test(text) && !otherDish && score >= need && (h.width || 999) >= (h.height || 0) * 0.8;
      return { h, score: ok ? score : -1 };
    })
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.h);
}

function openverse(query, nth = 0) {
  // řadíme dotazy za sebe, ať nepřekročíme limit anonymního API
  const run = async () => {
    const kw = keywords(query);
    for (const q of [query, kw.slice(0, 3).join(' '), kw.slice(0, 2).join(' ')]) {
      try {
        const r = await fetch(`https://api.openverse.org/v1/images/?page_size=20&mature=false&category=photograph&q=${encodeURIComponent(q)}`);
        if (!r.ok) return null;
        const pool = rank((await r.json()).results || [], query);
        const hit = pool[nth % (pool.length || 1)];
        if (hit) return { v: 3, url: hit.url || hit.thumbnail, alt: hit.thumbnail, credit: `${hit.creator || 'autor'} / ${hit.source || 'Openverse'} (CC ${String(hit.license || '').toUpperCase()})`, link: hit.foreign_landing_url };
      } catch { return null; }
      await sleep(300);
    }
    return null;
  };
  const p = queue.then(run);
  queue = p.then(() => sleep(250));
  return p;
}

export function fetchImage(query, pexelsKey, nth = 0) {
  const ck = query + '#' + nth;
  if (pending.has(ck)) return pending.get(ck);
  const p = pexelsKey && !nth
    ? fetch(`https://api.pexels.com/v1/search?per_page=1&orientation=landscape&query=${encodeURIComponent(query + ' food')}`, { headers: { Authorization: pexelsKey } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (d?.photos?.[0] ? { v: 3, url: d.photos[0].src.medium, credit: `${d.photos[0].photographer} / Pexels`, link: d.photos[0].url } : openverse(query)))
        .catch(() => openverse(query))
    : openverse(query, nth);
  pending.set(ck, p);
  return p;
}
