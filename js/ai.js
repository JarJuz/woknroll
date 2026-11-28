import { CATALOG, CATEGORIES, PROTEINS } from './catalog.js';

// ---------- Gemini: generování nových receptů ----------
export const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-lite-latest'];
export async function generateRecipes({ settings, count = 4, ingredients = '', cuisine = '', existingNames = [] }) {
  if (!settings.geminiKey) throw new Error('Chybí Gemini API klíč (Nastavení).');

  const catalogList = Object.values(CATALOG).map((c) => `${c.id} = ${c.name} [${c.unit}]`).join('\n');
  const prompt = `Jsi kuchař a výživový poradce. Vymysli ${count} NOVÝCH receptů na OBĚD pro ${settings.portions} osoby.

Pravidla:
- FIT styl: hodně bílkovin (ideálně 35+ g na porci), přiměřeně sacharidů, žádná bílá mouka, cukr jen minimálně (med po lžičkách je ok).
- Žádná těžká česká jídla (knedlíky, svíčková, smažené řízky, ovocné knedlíky…).
- Málo omáček – spíš glazury, dresinky, marinády.
- Máme rádi: ${settings.likes}.
- NIKDY nepoužívej: ${settings.avoid}.
- SNADNÉ na doma: max. 40 minut, běžné nádobí (pánev/wok, hrnec, trouba), žádné speciální techniky ani vybavení, max. cca 12 ingrediencí.
- Jen OBVYKLÉ suroviny, které jsou běžně k dostání v supermarketech v malém českém městě (Kralupy nad Vltavou: ${settings.shops.join(', ')}). Žádné exotické suroviny ze specializovaných asijských obchodů – asijské chutě stav ze sójovky, zázvoru, česneku, limetky, chilli, sezamu, rýžového octa, rybí omáčky.
- Přednostně používej suroviny z katalogu níže.
${ingredients ? `- Recepty musí využít tyto suroviny: ${ingredients}.` : ''}
${cuisine ? `- Kuchyně: ${cuisine}.` : '- Střídej kuchyně z celého světa (asijské častěji).'}
- Nesmí se opakovat tato jídla: ${existingNames.slice(-80).join('; ') || '(zatím žádná)'}.
- Vše česky. Množství ingrediencí pro ${settings.portions} porce v gramech (g), mililitrech (ml) nebo kusech (ks). Koření v kusech = lžičky.
- Pokud ingredience odpovídá položce z katalogu, vyplň catalogId (a použij jeho jednotku), jinak catalogId = null.

Katalog (id = název [jednotka]):
${catalogList}

Kategorie: ${Object.keys(CATEGORIES).join(', ')}
Protein (hlavní zdroj): ${PROTEINS.join(', ')}

Vrať POUZE JSON pole objektů:
[{"name":"","cuisine":"","emoji":"jedno emoji","protein":"","time":minuty,"kcal":na porci,"p":bílkoviny g,"c":sacharidy g,"f":tuky g,
"img":"krátký anglický popis jídla pro hledání fotky",
"ingredients":[{"catalogId":"id nebo null","name":"","amount":číslo,"unit":"g|ml|ks","category":"jedna z kategorií"}],
"steps":["krok 1","krok 2"]}]`;

  // Zkoušíme modely postupně: přetížený (503), zrušený (404) nebo vyčerpaný (429) přeskočíme.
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
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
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
  let arr;
  try { arr = JSON.parse(text); } catch { throw new Error('Gemini vrátil nečitelnou odpověď, zkus znovu.'); }
  if (!Array.isArray(arr)) arr = [arr];

  const avoid = settings.avoid.toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  const stamp = Date.now().toString(36);
  return arr
    .map((r, i) => ({
      id: `ai-${stamp}-${i}`,
      source: 'ai',
      name: String(r.name || 'Recept'),
      cuisine: String(r.cuisine || ''),
      emoji: r.emoji || '🍽️',
      protein: PROTEINS.includes(r.protein) ? r.protein : 'vege',
      time: +r.time || 30, kcal: +r.kcal || 0, p: +r.p || 0, c: +r.c || 0, f: +r.f || 0,
      img: r.img || r.name,
      servings: settings.portions,
      ingredients: (r.ingredients || []).map((x) => {
        const cat = CATALOG[x.catalogId];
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
    }))
    // pojistka: vyhoď recepty se zakázanou surovinou
    .filter((r) => !avoid.some((a) => (r.name + ' ' + r.ingredients.map((i) => i.name).join(' ')).toLowerCase().includes(a)));
}

// ---------- Fotky jídel ----------
// Výchozí: Openverse (zdarma, bez klíče, fotky pod licencí Creative Commons).
// Volitelně Pexels, pokud máš starší klíč.
const pending = new Map();
let queue = Promise.resolve();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function openverse(query, nth = 0) {
  // řadíme dotazy za sebe, ať nepřekročíme limit anonymního API
  const run = async () => {
    for (const q of [query, query.split(' ').slice(0, 2).join(' ')]) {
      try {
        const r = await fetch(`https://api.openverse.org/v1/images/?page_size=10&mature=false&category=photograph&q=${encodeURIComponent(q)}`);
        if (!r.ok) return null;
        const d = await r.json();
        const res = d.results || [];
        const wide = res.filter((x) => (x.width || 999) >= (x.height || 0));
        const pool = wide.length ? wide : res;
        const hit = pool[nth % (pool.length || 1)];
        if (hit) return { url: hit.url || hit.thumbnail, alt: hit.thumbnail, credit: `${hit.creator || 'autor'} / ${hit.source || 'Openverse'} (CC ${String(hit.license || '').toUpperCase()})`, link: hit.foreign_landing_url };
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
        .then((d) => (d?.photos?.[0] ? { url: d.photos[0].src.medium, credit: `${d.photos[0].photographer} / Pexels`, link: d.photos[0].url } : openverse(query)))
        .catch(() => openverse(query))
    : openverse(query, nth);
  pending.set(ck, p);
  return p;
}
