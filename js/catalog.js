// Katalog surovin: id -> [název, jednotka pro cenu ('g' | 'ml' | 'ks'), průměrná cena (Kč za kg/l nebo za kus), kategorie, popisek jednotky]
// Ceny jsou orientační průměr; akční ceny přepíše data/deals.json.

// Pořadí = typická trasa supermarketem: ovoce a zelenina u vchodu → maso → mléčné → trvanlivé → mražené.
export const CATEGORIES = {
  zelenina: 'Ovoce, zelenina, bylinky',
  maso: 'Maso a ryby',
  mlecne: 'Mléčné a vejce',
  prilohy: 'Rýže, těstoviny, obiloviny',
  konzervy: 'Trvanlivé a mražené',
  spiz: 'Spíž (zkontroluj doma)',
};

const C = {
  'kureci-prsa': ['Kuřecí prsa', 'g', 220, 'maso'],
  'kureci-stehna': ['Kuřecí stehenní řízky', 'g', 190, 'maso'],
  'hovezi-steak': ['Hovězí steak (rumpsteak)', 'g', 650, 'maso'],
  'hovezi-platky': ['Hovězí zadní na nudličky', 'g', 420, 'maso'],
  'mlete-hovezi': ['Mleté hovězí', 'g', 260, 'maso'],
  'vepr-panenka': ['Vepřová panenka', 'g', 260, 'maso'],
  'vepr-kyta': ['Vepřová kýta', 'g', 170, 'maso'],
  'kruti-prsa': ['Krůtí prsa', 'g', 260, 'maso'],
  'mlete-kruti': ['Mleté krůtí', 'g', 220, 'maso'],
  'krevety': ['Krevety loupané', 'g', 450, 'maso'],
  'losos': ['Losos filet', 'g', 520, 'maso'],

  'vejce': ['Vejce', 'ks', 5, 'mlecne'],
  'recky-jogurt': ['Řecký jogurt bílý', 'g', 90, 'mlecne'],
  'bily-jogurt': ['Bílý jogurt', 'g', 50, 'mlecne'],
  'tvaroh': ['Tvaroh polotučný', 'g', 100, 'mlecne'],
  'feta': ['Feta / balkánský sýr', 'g', 220, 'mlecne'],
  'parmazan': ['Parmazán', 'g', 450, 'mlecne'],
  'mozzarella': ['Mozzarella light', 'g', 180, 'mlecne'],
  'mleko': ['Mléko', 'ml', 25, 'mlecne'],

  'ryze-jasmin': ['Jasmínová rýže', 'g', 60, 'prilohy'],
  'ryze-basmati': ['Basmati rýže', 'g', 75, 'prilohy'],
  'ryzove-nudle': ['Rýžové nudle', 'g', 130, 'prilohy'],
  'nudle-celozrnne': ['Celozrnné nudle (soba/ramen)', 'g', 140, 'prilohy'],
  'spagety-celozrnne': ['Celozrnné špagety', 'g', 70, 'prilohy'],
  'testoviny': ['Těstoviny penne/fusilli', 'g', 50, 'prilohy'],
  'brambory': ['Brambory', 'g', 25, 'zelenina'],
  'bataty': ['Batáty', 'g', 60, 'zelenina'],
  'bulgur': ['Bulgur', 'g', 70, 'prilohy'],
  'quinoa': ['Quinoa', 'g', 180, 'prilohy'],

  'brokolice': ['Brokolice', 'ks', 35, 'zelenina'],
  'paprika': ['Paprika', 'ks', 15, 'zelenina'],
  'cuketa': ['Cuketa', 'ks', 20, 'zelenina'],
  'okurka': ['Okurka salátová', 'ks', 20, 'zelenina'],
  'rajcata': ['Rajčata', 'g', 60, 'zelenina'],
  'cherry-rajcata': ['Cherry rajčata', 'g', 120, 'zelenina'],
  'cibule': ['Cibule', 'ks', 5, 'zelenina'],
  'cervena-cibule': ['Červená cibule', 'ks', 7, 'zelenina'],
  'jarni-cibulka': ['Jarní cibulka', 'ks', 20, 'zelenina', 'svazek'],
  'cesnek': ['Česnek', 'ks', 3, 'zelenina', 'stroužek'],
  'zazvor': ['Zázvor', 'g', 120, 'zelenina'],
  'chilli': ['Chilli paprička', 'ks', 5, 'zelenina'],
  'mrkev': ['Mrkev', 'g', 25, 'zelenina'],
  'zeli-cinske': ['Čínské zelí / pak choi', 'g', 40, 'zelenina'],
  'zeli-cervene': ['Červené zelí', 'g', 30, 'zelenina'],
  'fazolky': ['Zelené fazolky', 'g', 120, 'zelenina'],
  'chrest': ['Zelený chřest', 'g', 260, 'zelenina'],
  'spenat': ['Baby špenát', 'g', 200, 'zelenina'],
  'rukola': ['Rukola', 'g', 250, 'zelenina'],
  'salat': ['Římský salát', 'ks', 30, 'zelenina'],
  'limetka': ['Limetka', 'ks', 8, 'zelenina'],
  'citron': ['Citron', 'ks', 8, 'zelenina'],
  'koriandr': ['Koriandr', 'ks', 25, 'zelenina', 'svazek'],
  'bazalka': ['Bazalka', 'ks', 30, 'zelenina', 'svazek'],
  'mata': ['Máta', 'ks', 25, 'zelenina', 'svazek'],
  'petrzel': ['Petrželka', 'ks', 20, 'zelenina', 'svazek'],
  'rozmaryn': ['Rozmarýn', 'ks', 25, 'zelenina', 'svazek'],
  'avokado': ['Avokádo', 'ks', 30, 'zelenina'],

  'edamame': ['Edamame mražené', 'g', 160, 'konzervy'],
  'hrasek': ['Hrášek mražený', 'g', 60, 'konzervy'],
  'cerne-fazole': ['Černé fazole', 'ks', 28, 'konzervy', 'plechovka'],
  'kukurice': ['Kukuřice', 'ks', 25, 'konzervy', 'plechovka'],
  'cizrna': ['Cizrna', 'ks', 25, 'konzervy', 'plechovka'],
  'susena-rajcata': ['Sušená rajčata', 'g', 300, 'konzervy'],
  'olivy': ['Olivy', 'g', 200, 'konzervy'],
  'arasidy': ['Arašídy nesolené', 'g', 150, 'konzervy'],
  'kesu': ['Kešu', 'g', 350, 'konzervy'],
  'gochujang': ['Gochujang pasta', 'g', 300, 'konzervy'],

  'olivovy-olej': ['Olivový olej', 'ml', 220, 'spiz'],
  'sezamovy-olej': ['Sezamový olej', 'ml', 400, 'spiz'],
  'sojova-omacka': ['Sójová omáčka', 'ml', 150, 'spiz'],
  'rybi-omacka': ['Rybí omáčka', 'ml', 200, 'spiz'],
  'ryzovy-ocet': ['Rýžový ocet', 'ml', 150, 'spiz'],
  'balsamico': ['Balsamico', 'ml', 200, 'spiz'],
  'med': ['Med', 'g', 220, 'spiz'],
  'arasidove-maslo': ['Arašídové máslo', 'g', 200, 'spiz'],
  'dijon': ['Dijonská hořčice', 'g', 200, 'spiz'],
  'sriracha': ['Sriracha', 'ml', 200, 'spiz'],
  'sezam': ['Sezamová semínka', 'g', 150, 'spiz'],
  'paprika-mleta': ['Mletá paprika', 'ks', 2, 'spiz', 'lžička'],
  'kmin': ['Mletý kmín', 'ks', 2, 'spiz', 'lžička'],
  'garam-masala': ['Garam masala', 'ks', 3, 'spiz', 'lžička'],
  'kurkuma': ['Kurkuma', 'ks', 2, 'spiz', 'lžička'],
  'oregano': ['Oregano', 'ks', 2, 'spiz', 'lžička'],
  'chilli-vlocky': ['Chilli vločky', 'ks', 2, 'spiz', 'lžička'],
};

export const CATALOG = Object.fromEntries(
  Object.entries(C).map(([id, [name, unit, price, cat, label]]) => [id, { id, name, unit, price, cat, label: label || unit }])
);

// Méně obvyklé suroviny: nezakazujeme je, ale Gemini je dává jen výjimečně a losování je nepreferuje.
export const RARE = new Set(['edamame', 'quinoa', 'bulgur', 'cizrna', 'gochujang', 'rybi-omacka', 'sriracha', 'koriandr', 'mata', 'nudle-celozrnne', 'zeli-cinske', 'chrest', 'susena-rajcata']);
export const RARE_WORDS = /edamame|quinoa|quinoy|bulgur|cizrn|gochujang|rybí omáčk|sriracha|koriandr|máta|soba|pak choi|tahini|miso|kimchi|tofu|tempeh|nori|wasabi|mirin|harissa|tamarind|kokosov|lemongrass|citronová tráva|galangal|chia|kuskus/i;

export const PROTEINS = ['kuře', 'hovězí', 'vepřové', 'krůtí', 'krevety', 'ryba', 'vejce', 'vege'];
