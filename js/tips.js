// Rádce: orientační časy a teploty pro běžné vaření. Časy se liší podle velikosti kusů a konkrétního spotřebiče.
// m = způsob: voda | pánev | trouba | fritéza | pára | hrnec ; min = minuty pro časovač (horní hranice rozsahu)
export const HOW = { voda: '💧 Voda', pánev: '🍳 Pánev', trouba: '♨️ Trouba', fritéza: '🌀 Fritéza', pára: '☁️ Pára', hrnec: '🍲 Hrnec', wok: '🥘 Wok', rýžovar: '🍚 Rýžovar' };

export const TIPS = [
  { cat: 'Přílohy', emoji: '🥔', items: [
    { name: 'Brambory vařené', ways: [
      { m: 'voda', time: '20–25 min', min: 25, note: 'celé, středně velké' },
      { m: 'voda', time: '12–15 min', min: 15, note: 'kousky / na kaši' }],
      tip: 'Dávej do studené osolené vody a vař od varu. Hotové jsou, když nůž projde bez odporu.' },
    { name: 'Brambory pečené (měsíčky)', ways: [
      { m: 'fritéza', temp: '200 °C', time: '18–25 min', min: 25 },
      { m: 'trouba', temp: '220 °C', time: '30–40 min', min: 40 }],
      tip: 'Stačí 1 lžíce oleje na 600 g. Ve fritéze v polovině protřep, v troubě jednou otoč.' },
    { name: 'Domácí hranolky', ways: [
      { m: 'fritéza', temp: '200 °C', time: '15–20 min', min: 20 },
      { m: 'trouba', temp: '220 °C', time: '25–30 min', min: 30 }],
      tip: 'Namoč je na 30 min do studené vody a pak dobře osuš, budou křupavější. 2–3× protřep.' },
    { name: 'Batátové hranolky', ways: [
      { m: 'fritéza', temp: '200 °C', time: '12–15 min', min: 15 },
      { m: 'trouba', temp: '220 °C', time: '20–25 min', min: 25 }],
      tip: 'Batáty se pálí dřív než brambory, hlídej konec. Kukuřičný škrob na povrchu = křupavost.' },
    { name: 'Pečené brambory celé', ways: [
      { m: 'fritéza', temp: '200 °C', time: '35–40 min', min: 40 },
      { m: 'trouba', temp: '200 °C', time: '45–60 min', min: 60 }],
      tip: 'Propíchej vidličkou, potři olejem a osol.' },
    { name: 'Rýže jasmínová / basmati', ways: [
      { m: 'rýžovar', time: '1 šálek rýže : 1,5 šálku vody', note: 'náš poměr' },
      { m: 'hrnec', time: '12 min + 10 min dojít', min: 12, note: 'stejný poměr 1 : 1,5' }],
      tip: 'Rýži před vařením propláchni, bude méně lepivá. Na 2 porce stačí 1 šálek rýže. V hrnci: přiveď k varu, ztlum na minimum pod pokličkou, pak 10 min nech stát a nemíchej.' },
    { name: 'Rýže dlouhozrnná', ways: [{ m: 'rýžovar', time: '1 šálek rýže : 1,5–2 šálky vody' }, { m: 'hrnec', time: '15–18 min', min: 18, note: 'poměr 1 : 2 vody' }],
      tip: 'Na smaženou rýži je nejlepší rýže uvařená den předem a vychlazená.' },
    { name: 'Těstoviny', ways: [{ m: 'voda', time: 'dle obalu', note: 'al dente = o 1 min méně' }],
      tip: '1 l vody a 10 g soli na 100 g těstovin. Před scezením odlož hrnek vody, zahustí a spojí omáčku. 80–100 g na porci.' },
    { name: 'Rýžové nudle', ways: [{ m: 'voda', time: '5–8 min', min: 8, note: 'zalít horkou vodou' }],
      tip: 'Nevař je, jen namoč. Pak propláchni studenou vodou, ať se nelepí.' },
    { name: 'Kuskus', ways: [{ m: 'hrnec', time: '5 min', min: 5, note: 'zalít 1 : 1 vroucí vodou' }],
      tip: 'Přikryj, nech nabobtnat a pak rozčechrej vidličkou s kapkou oleje.' },
    { name: 'Bulgur', ways: [{ m: 'hrnec', time: '10–15 min', min: 15, note: 'zalít 1 : 2 vroucí vodou' }], tip: 'Přikryj a nech nasáknout, nemusí se vařit.' },
    { name: 'Quinoa', ways: [{ m: 'hrnec', time: '15 min', min: 15, note: 'poměr 1 : 2 vody' }], tip: 'Před vařením důkladně propláchni, jinak hořkne.' },
  ] },
  { cat: 'Maso', emoji: '🥩', items: [
    { name: 'Hovězí steak (2–3 cm)', ways: [
      { m: 'pánev', temp: 'rozpálená do kouře', time: '2–3 min z každé strany', min: 3, note: 'medium-rare' },
      { m: 'pánev', time: '3–4 min z každé strany', min: 4, note: 'medium' }],
      tip: 'Vytáhni 30 min předem z lednice, osuš a osol. Pánev rozpal hodně a dej olej s vysokým bodem zakouření (řepkový). Neotáčej pořád. Po upečení nech 5 min odpočinout a krájej napříč vlákny. Uvnitř: rare 50 °C, medium-rare 55 °C, medium 60 °C, well done 70 °C.' },
    { name: 'Kuřecí prsa', ways: [
      { m: 'pánev', temp: 'středně rozpálená', time: '5–7 min z každé strany', min: 7 },
      { m: 'fritéza', temp: '190–200 °C', time: '12–16 min', min: 16, note: 'v polovině otočit' },
      { m: 'trouba', temp: '200 °C', time: '20–25 min', min: 25 }],
      tip: 'Naklepej nebo rozřízni na stejnou tloušťku, propečou se rovnoměrně a nevyschnou. Hotová jsou při 74 °C uvnitř, šťáva je čirá. Po upečení nech 3–5 min odpočinout.' },
    { name: 'Kuřecí nudličky / kostky', ways: [
      { m: 'pánev', temp: 'rozpálená', time: '5–7 min', min: 7 },
      { m: 'fritéza', temp: '200 °C', time: '10–12 min', min: 12 }],
      tip: 'Nepřeplňuj pánev, jinak se maso dusí a nezhnědne. Raději po dávkách.' },
    { name: 'Kuřecí stehna bez kosti', ways: [
      { m: 'pánev', time: '6–8 min z každé strany', min: 8 },
      { m: 'fritéza', temp: '200 °C', time: '15–18 min', min: 18 }],
      tip: 'Jsou šťavnatější než prsa a snesou i delší pečení. Ideálně 80 °C uvnitř.' },
    { name: 'Kuřecí špízy', ways: [
      { m: 'fritéza', temp: '200 °C', time: '10–12 min', min: 12 },
      { m: 'pánev', time: '8–10 min dokola', min: 10 }],
      tip: 'Dřevěné špejle předem namoč na 20 min do vody, ať se nepálí.' },
    { name: 'Celé kuře', ways: [{ m: 'trouba', temp: '190 °C', time: 'cca 45 min na kg + 15 min', min: 75 }],
      tip: 'Hotové je, když šťáva ve stehně je čirá (74 °C v nejtlustším místě). Nech 10 min odpočinout.' },
    { name: 'Krůtí prsa (plátky)', ways: [
      { m: 'pánev', time: '4–5 min z každé strany', min: 5 },
      { m: 'fritéza', temp: '190 °C', time: '12–15 min', min: 15 }],
      tip: 'Krůtí rychle vysychá, nepřepékej. 74 °C uvnitř.' },
    { name: 'Vepřová panenka', ways: [
      { m: 'pánev', time: '4–5 min zatáhnout dokola', min: 5 },
      { m: 'trouba', temp: '200 °C', time: '12–15 min po zatažení', min: 15 },
      { m: 'fritéza', temp: '190 °C', time: '15–18 min', min: 18 }],
      tip: 'Uvnitř 62–63 °C, může být lehce růžová. Odpočinek 5 min a krájej na medailonky.' },
    { name: 'Vepřové / kuřecí řízky (plátky)', ways: [{ m: 'pánev', time: '3–4 min z každé strany', min: 4 }],
      tip: 'Plátky naklepej na stejnou tloušťku asi 1 cm.' },
    { name: 'Mleté maso (rozdrobené)', ways: [{ m: 'pánev', temp: 'rozpálená', time: '6–8 min', min: 8 }],
      tip: 'Nech ho chvíli bez míchání zhnědnout, pak rozdrob vařečkou. Mleté maso musí být propečené (71 °C).' },
    { name: 'Hovězí nudličky do woku', ways: [{ m: 'wok', temp: 'velmi rozpálený', time: '1–2 min po dávkách', min: 2 }],
      tip: 'Krájej napříč vlákny na tenké nudličky. Když je dáš všechny najednou, pustí vodu a ztuhnou.' },
    { name: 'Kofty / karbanátky', ways: [
      { m: 'fritéza', temp: '200 °C', time: '10–12 min', min: 12 },
      { m: 'pánev', time: '8–10 min dokola', min: 10 }], tip: 'Mokrýma rukama se maso nelepí.' },
  ] },
  { cat: 'Ryby a krevety', emoji: '🐟', items: [
    { name: 'Losos (filet)', ways: [
      { m: 'fritéza', temp: '180–190 °C', time: '8–12 min', min: 12 },
      { m: 'trouba', temp: '200 °C', time: '12–15 min', min: 15 },
      { m: 'pánev', time: '4–5 min kůží dolů + 1–2 min', min: 5 }],
      tip: 'Šťavnatý je při 50–55 °C uvnitř, úplně propečený při 63 °C. Hotový je, když se lehce rozpadá na lupínky.' },
    { name: 'Krevety', ways: [
      { m: 'pánev', temp: 'rozpálená', time: '2–3 min', min: 3 },
      { m: 'fritéza', temp: '200 °C', time: '6–8 min', min: 8 }],
      tip: 'Jsou hotové, když zrůžoví a stočí se do „C“. Stočené do „O“ jsou už převařené a gumové. Mražené rozmrazuj v lednici nebo ve studené vodě.' },
    { name: 'Bílá ryba (treska, pangasius)', ways: [
      { m: 'trouba', temp: '200 °C', time: '10–12 min', min: 12 },
      { m: 'fritéza', temp: '190 °C', time: '8–10 min', min: 10 }], tip: 'Je hotová, když je neprůhledná a jde rozdělit vidličkou.' },
  ] },
  { cat: 'Zelenina', emoji: '🥦', items: [
    { name: 'Brokolice', ways: [
      { m: 'pára', time: '4–5 min', min: 5 }, { m: 'voda', time: '3–4 min', min: 4 },
      { m: 'fritéza', temp: '200 °C', time: '8–10 min', min: 10 }, { m: 'trouba', temp: '220 °C', time: '15–20 min', min: 20 }],
      tip: 'Má zůstat sytě zelená a lehce křupavá. Šedá je převařená.' },
    { name: 'Zelené fazolky', ways: [{ m: 'voda', time: '5–7 min', min: 7 }, { m: 'pánev', time: '6–8 min', min: 8 }],
      tip: 'Po uvaření je dej do ledové vody, zůstanou zelené a křupavé.' },
    { name: 'Mrkev pečená', ways: [{ m: 'fritéza', temp: '190 °C', time: '15 min', min: 15 }, { m: 'trouba', temp: '200 °C', time: '25–30 min', min: 30 }], tip: 'Kapka medu na konci ji krásně zkaramelizuje.' },
    { name: 'Cuketa', ways: [{ m: 'pánev', time: '3–4 min', min: 4 }, { m: 'fritéza', temp: '200 °C', time: '8–10 min', min: 10 }], tip: 'Sol až na konci, jinak pustí vodu.' },
    { name: 'Paprika, cibule do woku', ways: [{ m: 'wok', temp: 'rozpálený', time: '3–4 min', min: 4 }], tip: 'Má zůstat křupavá.' },
    { name: 'Chřest', ways: [{ m: 'pánev', time: '4–6 min', min: 6 }, { m: 'fritéza', temp: '200 °C', time: '6–8 min', min: 8 }, { m: 'trouba', temp: '200 °C', time: '10–12 min', min: 12 }], tip: 'Spodní dřevnatou část ulom, sama se zlomí na správném místě.' },
    { name: 'Cibule', ways: [{ m: 'pánev', temp: 'mírný plamen', time: '8–10 min do zlatova', min: 10 }, { m: 'pánev', time: '30+ min karamelizovaná', min: 30 }], tip: 'Špetka soli urychlí změknutí.' },
    { name: 'Česnek', ways: [{ m: 'pánev', time: '30–60 s', note: 'přidávej ke konci' }], tip: 'Když zhnědne, zhořkne. Na rozpálenou pánev ho dávej až s ostatními surovinami.' },
  ] },
  { cat: 'Vejce', emoji: '🥚', items: [
    { name: 'Vejce natvrdo', ways: [{ m: 'voda', time: '9–10 min', min: 10, note: 'od vložení do vroucí vody' }], tip: 'Pak hned do studené vody, lépe se loupou.' },
    { name: 'Vejce naměkko', ways: [{ m: 'voda', time: '6 min (tekutý) / 7 min (krémový žloutek)', min: 6 }], tip: 'Vejce vyndaná z lednice vkládej lžící do vroucí vody.' },
    { name: 'Sázená vejce', ways: [{ m: 'pánev', temp: 'střední plamen', time: '3–4 min', min: 4 }], tip: 'Pod pokličkou se bílek dodělá i nahoře.' },
    { name: 'Míchaná vejce', ways: [{ m: 'pánev', temp: 'nízký plamen', time: '2–3 min', min: 3 }], tip: 'Stáhni z plotny, když jsou ještě lehce vláčná. Dojdou teplem pánve.' },
  ] },
  { cat: 'Obecné tipy', emoji: '💡', items: [
    { name: 'Je pánev rozpálená?', ways: [], tip: 'Kápni do ní vodu: když syčí a kapka „tančí“, je připravená. Maso nikdy nedávej do studené pánve a pánev nepřeplňuj, jinak se maso dusí místo opékání.' },
    { name: 'Který olej na co', ways: [], tip: 'Na vysoké teploty (steak, wok) řepkový nebo slunečnicový. Extra panenský olivový jen na nižší teplotu a do salátů. Sezamový olej jen na dochucení na konci.' },
    { name: 'Horkovzdušná fritéza', ways: [], tip: 'Předehřej 3–5 min. Koš nepřeplňuj, jedna vrstva je ideál. V polovině protřep nebo otoč. Stačí lžička oleje. Převod z trouby: o 20 °C méně a o 20–25 % kratší čas.' },
    { name: 'Odpočinek masa', ways: [], tip: 'Po upečení nech maso 5–10 min odpočinout (volně přikryté alobalem), šťáva se vrátí do masa a nevyteče na prkénko.' },
    { name: 'Bezpečné teploty uvnitř', ways: [], tip: 'Drůbež 74 °C, mleté maso 71 °C, vepřové 63 °C, ryby 63 °C. Teploměr na maso (stovka v obchodě) je nejlepší pomocník.' },
    { name: 'Solení', ways: [], tip: 'Vodu na těstoviny a brambory vždy osol. Steak osol těsně před pečením nebo aspoň 40 min předem. Zeleninu jako cuketu až na konci.' },
    { name: '🤰 Vaření v těhotenství', ways: [], tip: 'Maso, drůbež, mleté maso, ryby, krevety a vejce vždy úplně propečené: drůbež a steak 70–74 °C, mleté 71 °C, ryby 63 °C, vejce se ztuhlým žloutkem. Ne syrové a za studena uzené ryby, tuňák, játra, paštiky, plísňové a nepasterizované sýry, syrová vejce (domácí majonéza), šunka a salámy bez tepelné úpravy. Zeleninu a ovoce důkladně omyj. Tvrdé sýry a pasterizované mléčné výrobky jsou v pořádku. Orientační přehled, rozhoduje doporučení lékaře.' },
    { name: 'Krájení masa', ways: [], tip: 'Vždy napříč vlákny, maso je pak křehčí. Polozmražené maso se krájí na tenké nudličky nejlépe.' },
  ] },
];
