// Základní FIT obědy (množství pro 2 porce). Makra jsou orientační, na 1 porci.
// ing: [catalogId, množství]
export const SEED = [
  { id: 's01', name: 'Kuřecí teriyaki bowl s brokolicí', cuisine: 'Japonská', emoji: '🍱', protein: 'kuře', time: 30, kcal: 560, p: 48, c: 62, f: 11, img: 'chicken teriyaki rice bowl broccoli',
    ing: [['kureci-prsa', 400], ['ryze-jasmin', 150], ['brokolice', 1], ['sojova-omacka', 40], ['med', 15], ['zazvor', 10], ['cesnek', 2], ['sezam', 5], ['jarni-cibulka', 1]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Kuře nakrájej na kostky a orestuj na lžičce oleje dozlatova.', 'Smíchej sójovku, med, nastrouhaný zázvor a česnek. Vlij na kuře a 2 minuty redukuj na lesklou glazuru.', 'Brokolici rozděl na růžičky a 4 minuty vař v páře.', 'Naservíruj do misek, posyp sezamem a jarní cibulkou.'] },

  { id: 's02', name: 'Hovězí steak s pečenými bramborami a fazolkami', cuisine: 'Mezinárodní', emoji: '🥩', protein: 'hovězí', time: 35, kcal: 620, p: 52, c: 45, f: 24, img: 'beef steak roasted potatoes green beans',
    ing: [['hovezi-steak', 400], ['brambory', 600], ['fazolky', 250], ['olivovy-olej', 20], ['rozmaryn', 1], ['cesnek', 3]],
    steps: ['Brambory nakrájej na měsíčky, promíchej s lžící oleje, solí a rozmarýnem a dej do horkovzdušné fritézy na 200 °C na 20–25 minut, v polovině protřep. (V troubě 220 °C, 30–35 minut.)', 'Steak vytáhni 30 minut předem z lednice a osol.', 'Na rozpálené pánvi opékej z každé strany 2–3 minuty (medium), na konci přidej rozmáčknutý česnek.', 'Steak nech 5 minut odpočinout. Mezitím vař fazolky 5 minut v osolené vodě.', 'Steak nakrájej napříč vlákny a podávej.'] },

  { id: 's03', name: 'Česnekové krevety s chilli a celozrnnými špagetami', cuisine: 'Italská', emoji: '🍤', protein: 'krevety', time: 20, kcal: 540, p: 38, c: 66, f: 13, img: 'garlic shrimp spaghetti chili',
    ing: [['krevety', 300], ['spagety-celozrnne', 180], ['cesnek', 4], ['chilli', 1], ['cherry-rajcata', 200], ['rukola', 50], ['olivovy-olej', 20], ['citron', 1], ['parmazan', 20]],
    steps: ['Uvař špagety al dente a odlož si hrnek vody z těstovin.', 'Na oleji krátce osmahni plátky česneku a chilli.', 'Přidej krevety a půlky rajčat a 3 minuty opékej, dokud krevety nezrůžoví.', 'Vmíchej špagety, šťávu z citronu a trochu vody z těstovin.', 'Podávej s rukolou a hoblinkami parmazánu.'] },

  { id: 's04', name: 'Pad thai s kuřetem', cuisine: 'Thajská', emoji: '🍜', protein: 'kuře', time: 30, kcal: 610, p: 45, c: 70, f: 16, img: 'chicken pad thai',
    ing: [['kureci-prsa', 300], ['ryzove-nudle', 160], ['vejce', 2], ['mrkev', 100], ['jarni-cibulka', 1], ['arasidy', 25], ['limetka', 1], ['rybi-omacka', 20], ['sojova-omacka', 20], ['med', 10], ['koriandr', 1]],
    steps: ['Nudle namoč podle návodu do horké vody a sceď.', 'Kuře nakrájej na nudličky a orestuj ve woku.', 'Odsuň ho stranou, rozbij vejce a míchej, dokud se nesrazí.', 'Přidej nudle, nastrouhanou mrkev, rybí omáčku, sójovku, med a šťávu z půlky limetky a vše promíchej.', 'Posyp nasekanými arašídy, jarní cibulkou a koriandrem.'] },

  { id: 's05', name: 'Bulgogi hovězí s rýží a okurkovým salátem', cuisine: 'Korejská', emoji: '🥢', protein: 'hovězí', time: 30, kcal: 590, p: 42, c: 60, f: 18, img: 'beef bulgogi rice bowl',
    ing: [['hovezi-platky', 350], ['ryze-jasmin', 150], ['sojova-omacka', 40], ['med', 15], ['cesnek', 3], ['zazvor', 10], ['sezamovy-olej', 10], ['okurka', 1], ['ryzovy-ocet', 15], ['sezam', 5], ['jarni-cibulka', 1]],
    steps: ['Hovězí nakrájej na tenké plátky a nalož na 15+ minut do sójovky, medu, česneku, zázvoru a sezamového oleje.', 'Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Okurku nakrájej na tenké plátky a zakap rýžovým octem se špetkou soli.', 'Maso orestuj na velmi rozpálené pánvi 2–3 minuty.', 'Podávej s rýží a okurkou, posyp sezamem a cibulkou.'] },

  { id: 's06', name: 'Kuřecí satay špízy s okurkovým salátem', cuisine: 'Indonéská', emoji: '🍢', protein: 'kuře', time: 35, kcal: 580, p: 50, c: 55, f: 18, img: 'chicken satay skewers peanut',
    ing: [['kureci-prsa', 400], ['ryze-jasmin', 140], ['arasidove-maslo', 30], ['sojova-omacka', 20], ['limetka', 1], ['kurkuma', 1], ['okurka', 1], ['cervena-cibule', 1], ['ryzovy-ocet', 15]],
    steps: ['Kuře nakrájej na proužky a obal v kurkumě, soli a lžíci sójovky. Napíchej na špejle.', 'Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Špízy dej do horkovzdušné fritézy na 200 °C na 10–12 minut, v polovině otoč. (Nebo na pánvi 4 minuty z každé strany.)', 'Arašídové máslo rozmíchej se sójovkou, limetkou a trochou horké vody na hustý dip.', 'Okurku a cibuli nakrájej na tenko a zakap octem. Podávej vše společně.'] },

  { id: 's07', name: 'Vepřová panenka s bramborovou kaší a pečenou mrkví', cuisine: 'Česká (lehká)', emoji: '🥔', protein: 'vepřové', time: 40, kcal: 560, p: 46, c: 50, f: 17, img: 'pork tenderloin mashed potatoes roasted carrots',
    ing: [['vepr-panenka', 400], ['brambory', 600], ['mleko', 100], ['mrkev', 300], ['olivovy-olej', 15], ['dijon', 10], ['rozmaryn', 1]],
    steps: ['Troubu rozehřej na 200 °C. Mrkev nakrájej podélně, promíchej s olejem a solí a peč 25 minut.', 'Panenku potři hořčicí, osol, opepři a ze všech stran zatáhni na pánvi.', 'Dej ji k mrkvi do trouby na 12–15 minut (uvnitř 62 °C) a pak nech 5 minut odpočinout.', 'Brambory uvař a rozšťouchej s teplým mlékem a solí.', 'Panenku nakrájej na medailonky a podávej.'] },

  { id: 's08', name: 'Smažené nudle s krevetami a pak choi', cuisine: 'Čínská', emoji: '🍜', protein: 'krevety', time: 20, kcal: 520, p: 36, c: 64, f: 12, img: 'shrimp stir fry noodles bok choy',
    ing: [['krevety', 300], ['nudle-celozrnne', 160], ['zeli-cinske', 200], ['paprika', 1], ['mrkev', 80], ['cesnek', 3], ['zazvor', 10], ['sojova-omacka', 30], ['sezamovy-olej', 10], ['jarni-cibulka', 1]],
    steps: ['Nudle uvař podle návodu a sceď.', 'Ve woku na rozpáleném oleji osmahni česnek a zázvor.', 'Přidej krevety a 2 minuty opékej, pak je vyndej.', 'Orestuj nakrájenou papriku, mrkev a zelí (3 minuty, ať zůstanou křupavé).', 'Vrať krevety, přidej nudle, sójovku a sezamový olej, promíchej a posyp cibulkou.'] },

  { id: 's09', name: 'Kung pao kuře', cuisine: 'Čínská', emoji: '🌶️', protein: 'kuře', time: 25, kcal: 590, p: 48, c: 58, f: 18, img: 'kung pao chicken',
    ing: [['kureci-prsa', 400], ['ryze-jasmin', 140], ['paprika', 1], ['cuketa', 1], ['arasidy', 30], ['chilli', 2], ['cesnek', 3], ['zazvor', 10], ['sojova-omacka', 30], ['ryzovy-ocet', 15], ['med', 10]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Kuře nakrájej na kostičky a orestuj ve woku dozlatova.', 'Přidej chilli, česnek a zázvor a 30 sekund míchej.', 'Přidej kostky papriky a cukety a 3 minuty opékej.', 'Vmíchej sójovku, ocet a med a nakonec arašídy. Podávej s rýží.'] },

  { id: 's10', name: 'Kuřecí fajitas bowl s fazolemi', cuisine: 'Mexická', emoji: '🌮', protein: 'kuře', time: 30, kcal: 610, p: 50, c: 62, f: 16, img: 'chicken fajita burrito bowl',
    ing: [['kureci-prsa', 400], ['ryze-basmati', 130], ['paprika', 2], ['cervena-cibule', 1], ['cerne-fazole', 1], ['kukurice', 1], ['avokado', 1], ['limetka', 1], ['paprika-mleta', 1], ['kmin', 1], ['koriandr', 1], ['recky-jogurt', 80]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody) a zakap ji limetkou.', 'Kuře nakrájej na nudličky, obal v paprice, kmínu a soli a orestuj.', 'Na stejné pánvi orestuj proužky papriky a cibule.', 'Prohřej scezené fazole s kukuřicí.', 'Do misek dej rýži, maso, zeleninu, fazole, avokádo, lžíci jogurtu a koriandr.'] },

  { id: 's11', name: 'Penne s kuřetem, sušenými rajčaty a rukolou', cuisine: 'Italská', emoji: '🍝', protein: 'kuře', time: 25, kcal: 620, p: 50, c: 66, f: 15, img: 'penne chicken sun dried tomatoes arugula',
    ing: [['kureci-prsa', 350], ['testoviny', 180], ['susena-rajcata', 40], ['rukola', 60], ['cesnek', 2], ['parmazan', 25], ['olivovy-olej', 10]],
    steps: ['Uvař těstoviny al dente.', 'Kuře nakrájej na kostky a orestuj na oleji.', 'Přidej česnek a nasekaná sušená rajčata a minutu opékej.', 'Vmíchej těstoviny s trochou vody z vaření.', 'Podávej s rukolou a parmazánem.'] },

  { id: 's12', name: 'Pečený losos s bramborami a chřestem', cuisine: 'Skandinávská', emoji: '🐟', protein: 'ryba', time: 30, kcal: 640, p: 42, c: 45, f: 30, img: 'baked salmon potatoes asparagus',
    ing: [['losos', 350], ['brambory', 500], ['chrest', 250], ['citron', 1], ['recky-jogurt', 100], ['olivovy-olej', 10]],
    steps: ['Brambory uvař ve slupce (20 minut).', 'Lososa a chřest zakap lžičkou oleje, osol a dej do horkovzdušné fritézy na 190 °C na 10–12 minut. (V troubě 200 °C, 12–14 minut.)', 'Jogurt smíchej s citronovou kůrou, šťávou a solí.', 'Podávej s jogurtovým dipem.'] },

  { id: 's13', name: 'Krůtí kofta s bulgurem a tzatziki', cuisine: 'Turecká', emoji: '🧆', protein: 'krůtí', time: 35, kcal: 580, p: 48, c: 55, f: 16, img: 'turkey kofta bulgur tzatziki',
    ing: [['mlete-kruti', 400], ['bulgur', 140], ['cervena-cibule', 1], ['petrzel', 1], ['kmin', 1], ['cesnek', 2], ['recky-jogurt', 150], ['okurka', 1], ['cherry-rajcata', 150]],
    steps: ['Maso smíchej s nastrouhanou půlkou cibule, petrželkou, kmínem, solí a jedním stroužkem česneku.', 'Vytvaruj podlouhlé kofty a dej je do horkovzdušné fritézy na 200 °C na 10–12 minut, v polovině otoč.', 'Bulgur zalij dvojnásobkem vroucí osolené vody a nech 10 minut zakrytý.', 'Na tzatziki smíchej jogurt, nastrouhanou okurku a česnek.', 'Podávej s rajčaty a zbytkem cibule.'] },

  { id: 's14', name: 'Kuřecí souvlaki s brambory a řeckým salátem', cuisine: 'Řecká', emoji: '🫒', protein: 'kuře', time: 40, kcal: 640, p: 52, c: 50, f: 24, img: 'chicken souvlaki greek salad potatoes',
    ing: [['kureci-prsa', 400], ['brambory', 500], ['citron', 1], ['oregano', 1], ['cesnek', 2], ['rajcata', 200], ['okurka', 1], ['cervena-cibule', 1], ['feta', 60], ['olivy', 30], ['olivovy-olej', 20], ['recky-jogurt', 80]],
    steps: ['Kuře nakrájej na kostky a nalož do citronu, oregana, česneku a lžičky oleje.', 'Brambory na měsíčky promíchej s lžičkou oleje a dej do horkovzdušné fritézy na 200 °C na 20 minut.', 'Kuře napíchej na špejle a dej do fritézy na 200 °C na 10–12 minut, v polovině otoč.', 'Nakrájej rajčata, okurku a cibuli a přidej fetu s olivami.', 'Podávej s lžící jogurtu.'] },

  { id: 's15', name: 'Hovězí stir-fry s paprikou a jasmínovou rýží', cuisine: 'Čínská', emoji: '🥡', protein: 'hovězí', time: 25, kcal: 580, p: 44, c: 60, f: 16, img: 'beef pepper stir fry rice',
    ing: [['hovezi-platky', 350], ['ryze-jasmin', 150], ['paprika', 2], ['cibule', 1], ['cesnek', 2], ['zazvor', 10], ['sojova-omacka', 30], ['sezamovy-olej', 10]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Hovězí nakrájej na tenké nudličky a smíchej s lžící sójovky.', 'Na velmi rozpáleném woku opékej maso po dávkách 1–2 minuty a pak ho vyndej.', 'Orestuj papriku, cibuli, česnek a zázvor.', 'Vrať maso, přidej sójovku a sezamový olej a promíchej.'] },

  { id: 's16', name: 'Kuřecí yakitori s rýží a fazolkami', cuisine: 'Japonská', emoji: '🍡', protein: 'kuře', time: 30, kcal: 550, p: 49, c: 60, f: 11, img: 'chicken yakitori skewers rice',
    ing: [['kureci-prsa', 400], ['ryze-jasmin', 140], ['fazolky', 250], ['jarni-cibulka', 2], ['sojova-omacka', 30], ['med', 10], ['ryzovy-ocet', 10], ['sezam', 5]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Kuře nakrájej na kostky a napíchej na špejle střídavě s kousky jarní cibulky.', 'Sójovku, med a ocet svař na hustou glazuru.', 'Špízy opékej 8 minut a během opékání je potírej glazurou.', 'Fazolky vař 5 minut v osolené vodě. Podávej se sezamem.'] },

  { id: 's17', name: 'Vietnamská bun bowl s vepřovým', cuisine: 'Vietnamská', emoji: '🥗', protein: 'vepřové', time: 30, kcal: 570, p: 42, c: 66, f: 14, img: 'vietnamese bun noodle bowl pork',
    ing: [['vepr-kyta', 350], ['ryzove-nudle', 150], ['salat', 1], ['okurka', 1], ['mrkev', 100], ['mata', 1], ['koriandr', 1], ['arasidy', 20], ['rybi-omacka', 20], ['limetka', 2], ['med', 10], ['cesnek', 2], ['chilli', 1]],
    steps: ['Maso nakrájej na tenké plátky a nalož na 10 minut do lžíce rybí omáčky, medu a česneku.', 'Nudle připrav podle návodu a propláchni studenou vodou.', 'Na dresink smíchej zbytek rybí omáčky, limetku, chilli a 3 lžíce vody.', 'Maso orestuj na rozpálené pánvi.', 'Do misek dej salát, nudle, zeleninu, bylinky a maso, zalij dresinkem a posyp arašídy.'] },

  { id: 's18', name: 'Tandoori kuře s basmati a raitou', cuisine: 'Indická', emoji: '🍛', protein: 'kuře', time: 35, kcal: 590, p: 52, c: 62, f: 12, img: 'tandoori chicken basmati raita',
    ing: [['kureci-prsa', 400], ['ryze-basmati', 140], ['bily-jogurt', 200], ['garam-masala', 2], ['paprika-mleta', 1], ['kurkuma', 1], ['cesnek', 2], ['zazvor', 10], ['citron', 1], ['okurka', 1], ['mata', 1]],
    steps: ['Polovinu jogurtu smíchej s kořením, česnekem, zázvorem, citronem a solí a nalož kuře (ideálně přes noc, stačí i 30 minut).', 'Kuře dej do horkovzdušné fritézy na 200 °C na 14–16 minut, v polovině otoč. (V troubě 230 °C, 18–20 minut.)', 'Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Na raitu smíchej zbytek jogurtu s nastrouhanou okurkou a mátou.', 'Kuře nakrájej a podávej s rýží a raitou.'] },

  { id: 's19', name: 'Steak s batátovými hranolky a salátem', cuisine: 'Americká', emoji: '🍟', protein: 'hovězí', time: 30, kcal: 650, p: 48, c: 50, f: 26, img: 'steak sweet potato fries salad',
    ing: [['hovezi-steak', 400], ['bataty', 500], ['salat', 1], ['cherry-rajcata', 150], ['olivovy-olej', 20], ['balsamico', 10], ['paprika-mleta', 1]],
    steps: ['Batáty nakrájej na hranolky, promíchej s lžičkou oleje, paprikou a solí a dej do horkovzdušné fritézy na 200 °C na 15–18 minut, 2× protřep.', 'Steak osol a na rozpálené pánvi opékej 2–3 minuty z každé strany.', 'Nech ho 5 minut odpočinout.', 'Salát s rajčaty zakap balsamicem a zbytkem oleje.', 'Steak nakrájej a podávej.'] },

  { id: 's20', name: 'Smažená rýže s krevetami', cuisine: 'Čínská', emoji: '🍚', protein: 'krevety', time: 20, kcal: 540, p: 38, c: 62, f: 14, img: 'shrimp fried rice',
    ing: [['krevety', 300], ['ryze-jasmin', 140], ['vejce', 2], ['hrasek', 100], ['mrkev', 80], ['jarni-cibulka', 1], ['cesnek', 2], ['sojova-omacka', 30], ['sezamovy-olej', 10]],
    steps: ['Rýži uvař v rýžovaru (1 šálek rýže : 1,5 šálku vody), ideálně den předem, a vychlaď (nebude se lepit).', 'Ve woku orestuj krevety s česnekem a vyndej je.', 'Orestuj kostičky mrkve a hrášek, odsuň je stranou a usmaž vejce.', 'Přidej rýži a na plném plameni ji 3 minuty opékej.', 'Vrať krevety, přidej sójovku a sezamový olej a posyp cibulkou.'] },

  { id: 's21', name: 'Těstoviny s krůtím masem, cuketou a parmazánem', cuisine: 'Italská', emoji: '🍝', protein: 'krůtí', time: 25, kcal: 600, p: 48, c: 64, f: 15, img: 'pasta ground turkey zucchini parmesan',
    ing: [['mlete-kruti', 350], ['testoviny', 180], ['cuketa', 1], ['cherry-rajcata', 200], ['cesnek', 2], ['bazalka', 1], ['parmazan', 25], ['olivovy-olej', 10]],
    steps: ['Uvař těstoviny.', 'Mleté maso orestuj na oleji do zlatova a rozdrob ho vařečkou.', 'Přidej česnek, kostičky cukety a půlky rajčat a 5 minut duste.', 'Vmíchej těstoviny a natrhanou bazalku.', 'Podávej s parmazánem.'] },

  { id: 's22', name: 'Thajský hovězí salát s rýží', cuisine: 'Thajská', emoji: '🥗', protein: 'hovězí', time: 25, kcal: 540, p: 44, c: 55, f: 15, img: 'thai beef salad',
    ing: [['hovezi-steak', 350], ['ryze-jasmin', 120], ['okurka', 1], ['cherry-rajcata', 150], ['cervena-cibule', 1], ['mata', 1], ['koriandr', 1], ['limetka', 2], ['rybi-omacka', 20], ['chilli', 1], ['med', 5]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody).', 'Steak opeč medium a nech ho odpočinout.', 'Na dresink smíchej limetku, rybí omáčku, med a nasekané chilli.', 'Nakrájej okurku, rajčata a cibuli a přidej bylinky.', 'Steak nakrájej na tenké plátky, promíchej se salátem a dresinkem a podávej s rýží.'] },

  { id: 's23', name: 'Pečené brambory plněné tvarohem a kuřetem', cuisine: 'Česká (lehká)', emoji: '🥔', protein: 'kuře', time: 45, kcal: 560, p: 50, c: 55, f: 12, img: 'stuffed baked potato chicken',
    ing: [['brambory', 700], ['kureci-prsa', 300], ['tvaroh', 200], ['jarni-cibulka', 1], ['cesnek', 1], ['paprika-mleta', 1], ['cherry-rajcata', 150]],
    steps: ['Velké brambory propíchej vidličkou a dej do horkovzdušné fritézy na 200 °C na 35–40 minut. (V troubě 200 °C, 45 minut.)', 'Kuře okořeň paprikou a solí, dej na 12 minut do fritézy k bramborám (nebo opeč na pánvi) a nakrájej nadrobno.', 'Tvaroh smíchej s česnekem, jarní cibulkou a solí.', 'Brambory rozřízni a naplň tvarohem a kuřetem.', 'Podávej s rajčaty.'] },

  { id: 's24', name: 'Poke bowl s krevetami', cuisine: 'Havajská', emoji: '🥑', protein: 'krevety', time: 25, kcal: 590, p: 36, c: 66, f: 18, img: 'shrimp poke bowl',
    ing: [['krevety', 300], ['ryze-jasmin', 150], ['edamame', 100], ['avokado', 1], ['okurka', 1], ['mrkev', 80], ['zeli-cervene', 100], ['sojova-omacka', 30], ['ryzovy-ocet', 15], ['sezam', 5], ['sriracha', 10], ['jarni-cibulka', 1]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody) a dochuť ji rýžovým octem.', 'Krevety orestuj 2–3 minuty a zakap lžící sójovky.', 'Edamame uvař, nakrájej avokádo, okurku a mrkev a zelí nakrájej na tenko.', 'Vše naskládej do misek na rýži.', 'Zakap sójovkou se srirachou a posyp sezamem a cibulkou.'] },

  { id: 's25', name: 'Gochujang kuře s rýží a brokolicí', cuisine: 'Korejská', emoji: '🔥', protein: 'kuře', time: 30, kcal: 580, p: 48, c: 64, f: 12, img: 'korean gochujang chicken rice',
    ing: [['kureci-prsa', 400], ['ryze-jasmin', 150], ['brokolice', 1], ['gochujang', 30], ['med', 15], ['sojova-omacka', 15], ['cesnek', 2], ['sezam', 5], ['jarni-cibulka', 1]],
    steps: ['Uvař rýži v rýžovaru (1 šálek rýže : 1,5 šálku vody). Brokolici dej vařit do páry.', 'Kuře nakrájej na kostky a orestuj dozlatova.', 'Gochujang, med, sójovku a česnek rozmíchej se 2 lžícemi vody.', 'Glazuru vlij na kuře a minutu ji redukuj.', 'Podávej s rýží a brokolicí, posyp sezamem a cibulkou.'] },

  { id: 's26', name: 'Kuřecí quinoa salát s fetou', cuisine: 'Středomořská', emoji: '🥗', protein: 'kuře', time: 25, kcal: 560, p: 50, c: 45, f: 19, img: 'chicken quinoa salad feta',
    ing: [['kureci-prsa', 350], ['quinoa', 140], ['okurka', 1], ['cherry-rajcata', 200], ['cervena-cibule', 1], ['feta', 60], ['spenat', 60], ['citron', 1], ['olivovy-olej', 15]],
    steps: ['Quinou propláchni a vař 15 minut v dvojnásobku osolené vody.', 'Kuře osol, opeč a nakrájej na plátky.', 'Nakrájej okurku, rajčata a cibuli.', 'Promíchej quinou se zeleninou, špenátem, citronem a olejem.', 'Navrch dej kuře a rozdrobenou fetu.'] },
];
