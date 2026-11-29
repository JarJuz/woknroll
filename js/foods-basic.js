// Základní potraviny – obecné průměrné hodnoty na 100 g (syrové, pokud není uvedeno jinak).
// [název, kcal, bílkoviny, sacharidy, tuky, g na kus/porci (nepovinné), popis kusu]
// Orientační údaje z běžných nutričních tabulek; konkrétní výrobky se mohou lišit.
const F = [
  // maso, ryby
  ['Kuřecí prsa (syrová)', 110, 23, 0, 1.5], ['Kuřecí prsa (pečená)', 165, 31, 0, 3.6], ['Kuřecí stehno bez kůže', 120, 20, 0, 4.3],
  ['Kuřecí stehno s kůží (pečené)', 230, 24, 0, 15], ['Krůtí prsa', 105, 24, 0, 1], ['Krůtí šunka', 95, 18, 1.5, 2, 15, 'plátek'],
  ['Hovězí zadní', 130, 22, 0, 4.5], ['Hovězí steak (rumpsteak)', 155, 22, 0, 7.5], ['Hovězí mleté', 215, 18, 0, 16],
  ['Vepřová panenka', 120, 22, 0, 3.5], ['Vepřová kýta', 140, 21, 0, 6], ['Vepřová krkovice', 250, 17, 0, 20], ['Vepřový bůček', 520, 9, 0, 53],
  ['Mleté maso mix', 260, 17, 0, 21], ['Šunka nejvyšší jakosti', 110, 19, 1, 3.5, 15, 'plátek'], ['Salám (typ Vysočina)', 430, 18, 1, 39, 10, 'plátek'],
  ['Párky', 270, 12, 2, 24, 50, 'kus'], ['Slanina', 450, 15, 0.5, 43, 10, 'plátek'], ['Klobása', 320, 14, 2, 28],
  ['Losos', 205, 20, 0, 13], ['Treska', 80, 18, 0, 0.7], ['Pangasius', 90, 15, 0, 3], ['Tuňák ve vlastní šťávě', 110, 25, 0, 1, 130, 'plechovka (sl.)'],
  ['Tuňák v oleji (scezený)', 190, 26, 0, 9], ['Krevety', 85, 19, 0.5, 1], ['Makrela uzená', 300, 19, 0, 25],
  // vejce, mléčné
  ['Vejce', 145, 12.5, 0.7, 10, 55, 'kus (M)'], ['Vaječný bílek', 50, 11, 0.7, 0.2, 33, 'bílek'],
  ['Mléko polotučné 1,5 %', 47, 3.4, 4.8, 1.5, 250, 'hrnek'], ['Mléko plnotučné 3,5 %', 64, 3.3, 4.7, 3.5, 250, 'hrnek'],
  ['Bílý jogurt 3 %', 65, 4.5, 5, 3], ['Bílý jogurt 0 %', 45, 5, 6, 0.1], ['Řecký jogurt 0 %', 60, 10, 4, 0.2], ['Řecký jogurt 10 %', 130, 4, 4, 10],
  ['Skyr', 63, 11, 4, 0.2], ['Ovocný jogurt', 100, 3.5, 15, 3, 150, 'kelímek'], ['Kefír', 50, 3.3, 4.5, 2],
  ['Tvaroh polotučný', 120, 15, 4, 4.5], ['Tvaroh odtučněný', 75, 13, 4, 0.5], ['Cottage', 100, 12, 3, 4.5],
  ['Eidam 30 %', 260, 29, 0, 16, 20, 'plátek'], ['Eidam 45 %', 330, 25, 0, 26, 20, 'plátek'], ['Gouda', 360, 25, 0, 28, 20, 'plátek'],
  ['Mozzarella', 250, 18, 1, 19, 125, 'kulička'], ['Mozzarella light', 160, 19, 1, 9, 125, 'kulička'], ['Parmazán', 400, 33, 0, 29],
  ['Feta / balkánský sýr', 265, 15, 1, 22], ['Lučina', 240, 8, 3, 22], ['Tavený sýr', 230, 11, 6, 18, 20, 'trojúhelník'],
  ['Máslo', 740, 0.6, 0.6, 82, 10, 'lžička'], ['Smetana na vaření 12 %', 135, 3, 4, 12], ['Smetana ke šlehání 31 %', 300, 2, 3, 31],
  ['Zakysaná smetana', 190, 3, 3.5, 18],
  // pečivo, přílohy
  ['Rohlík', 300, 9.5, 57, 3.5, 43, 'kus'], ['Chléb kmínový', 240, 8, 48, 1.5, 50, 'krajíc'], ['Chléb celozrnný', 230, 9, 42, 3, 50, 'krajíc'],
  ['Toustový chléb', 270, 8, 50, 4, 25, 'plátek'], ['Bageta', 270, 9, 55, 1.5], ['Houska', 290, 9, 56, 3, 50, 'kus'],
  ['Tortilla pšeničná', 300, 8, 50, 7, 60, 'kus'], ['Knäckebrot', 350, 10, 66, 2, 10, 'plátek'], ['Rýžové chlebíčky', 380, 8, 80, 3, 8, 'kus'],
  ['Rýže (suchá)', 350, 7, 78, 0.7], ['Rýže vařená', 130, 2.7, 28, 0.3, 150, 'porce'], ['Basmati vařená', 120, 2.8, 26, 0.4, 150, 'porce'],
  ['Těstoviny (suché)', 355, 12, 72, 1.5], ['Těstoviny vařené', 150, 5, 30, 0.9, 200, 'porce'], ['Celozrnné těstoviny vařené', 140, 6, 27, 1.2, 200, 'porce'],
  ['Brambory vařené', 80, 2, 17, 0.1, 200, 'porce'], ['Bramborová kaše', 105, 2, 15, 4, 200, 'porce'], ['Hranolky (pečené)', 160, 2.5, 24, 6],
  ['Hranolky (smažené)', 310, 3.5, 40, 15], ['Batáty pečené', 90, 2, 21, 0.2], ['Bulgur vařený', 85, 3, 19, 0.2], ['Kuskus vařený', 112, 3.8, 23, 0.2],
  ['Quinoa vařená', 120, 4.4, 21, 1.9], ['Ovesné vločky', 370, 13, 60, 7, 50, 'porce'], ['Müsli s ovocem', 360, 9, 65, 6, 50, 'porce'],
  ['Knedlík houskový', 230, 6, 45, 2.5, 40, 'plátek'], ['Knedlík bramborový', 160, 3, 34, 1, 50, 'plátek'], ['Rýžové nudle vařené', 110, 1.8, 25, 0.2],
  ['Pizza (průměr)', 260, 11, 32, 10, 120, 'dílek'], ['Palačinka', 220, 6, 28, 9, 60, 'kus'],
  // luštěniny, ořechy
  ['Čočka vařená', 115, 9, 20, 0.4], ['Cizrna vařená', 165, 9, 27, 2.6], ['Fazole vařené', 125, 8.5, 22, 0.5], ['Hrách vařený', 120, 8, 21, 0.4],
  ['Tofu', 130, 13, 2, 8], ['Hummus', 270, 8, 14, 20], ['Arašídy', 590, 26, 13, 49, 30, 'hrst'], ['Mandle', 590, 21, 9, 52, 30, 'hrst'],
  ['Vlašské ořechy', 680, 15, 7, 65, 30, 'hrst'], ['Kešu', 580, 18, 30, 44, 30, 'hrst'], ['Arašídové máslo', 600, 25, 15, 50, 15, 'lžíce'],
  ['Chia semínka', 490, 17, 42, 31], ['Slunečnicová semínka', 580, 21, 20, 51],
  // zelenina
  ['Brokolice', 35, 2.8, 4, 0.4], ['Květák', 25, 2, 3.5, 0.3], ['Mrkev', 40, 0.9, 8, 0.2, 80, 'kus'], ['Paprika', 30, 1, 5, 0.3, 160, 'kus'],
  ['Rajče', 20, 0.9, 3.5, 0.2, 120, 'kus'], ['Cherry rajčata', 25, 1, 4, 0.3], ['Okurka', 13, 0.7, 2, 0.1, 350, 'kus'], ['Cuketa', 17, 1.2, 2.7, 0.3, 300, 'kus'],
  ['Cibule', 40, 1.1, 8, 0.1, 120, 'kus'], ['Česnek', 150, 6, 30, 0.5, 4, 'stroužek'], ['Salát ledový', 14, 0.9, 2, 0.1], ['Špenát', 23, 2.9, 1.5, 0.4],
  ['Zelené fazolky', 31, 1.8, 5, 0.2], ['Hrášek mražený', 80, 5.4, 12, 0.4], ['Kukuřice (konzerva)', 85, 2.7, 16, 1.2], ['Zelí bílé', 25, 1.3, 4.5, 0.1],
  ['Kysané zelí', 20, 1, 3, 0.2], ['Červená řepa', 43, 1.6, 8, 0.2], ['Lilek', 25, 1, 4, 0.2], ['Žampiony', 22, 3.1, 1, 0.3], ['Avokádo', 160, 2, 2, 15, 140, 'dužina kusu'],
  ['Kedlubna', 27, 1.7, 4, 0.1], ['Ředkvičky', 16, 0.7, 2, 0.1], ['Pórek', 30, 1.5, 6, 0.3], ['Celer', 20, 1, 3, 0.2], ['Dýně hokkaido', 40, 1.5, 8, 0.2],
  // ovoce
  ['Jablko', 52, 0.3, 12, 0.2, 180, 'kus'], ['Banán', 89, 1.1, 21, 0.3, 120, 'kus (bez slupky)'], ['Pomeranč', 47, 0.9, 10, 0.1, 180, 'kus'],
  ['Mandarinka', 53, 0.8, 12, 0.3, 80, 'kus'], ['Hruška', 57, 0.4, 13, 0.1, 170, 'kus'], ['Kiwi', 61, 1.1, 13, 0.5, 75, 'kus'],
  ['Hroznové víno', 70, 0.7, 17, 0.2], ['Jahody', 32, 0.7, 6, 0.3], ['Borůvky', 57, 0.7, 12, 0.3], ['Maliny', 52, 1.2, 6, 0.7],
  ['Meloun vodní', 30, 0.6, 7, 0.2], ['Ananas', 50, 0.5, 12, 0.1], ['Mango', 60, 0.8, 14, 0.4], ['Švestky', 46, 0.7, 10, 0.3],
  ['Rozinky', 300, 3, 72, 0.5], ['Datle sušené', 280, 2.5, 66, 0.4, 8, 'kus'],
  // oleje, omáčky, sladidla
  ['Olivový olej', 884, 0, 0, 100, 10, 'lžíce'], ['Řepkový olej', 884, 0, 0, 100, 10, 'lžíce'], ['Majonéza', 680, 1, 2, 75, 15, 'lžíce'],
  ['Kečup', 110, 1.5, 24, 0.3, 15, 'lžíce'], ['Hořčice', 90, 6, 6, 5, 10, 'lžička'], ['Sójová omáčka', 55, 8, 5, 0.1, 15, 'lžíce'],
  ['Med', 320, 0.3, 80, 0, 10, 'lžička'], ['Cukr', 400, 0, 100, 0, 5, 'lžička'], ['Džem', 250, 0.4, 60, 0.1, 20, 'lžíce'],
  ['Nutella', 540, 6, 57, 31, 15, 'lžíce'], ['Hladká mouka', 350, 10, 74, 1.5],
  // sladkosti, snacky
  ['Hořká čokoláda 70 %', 580, 8, 33, 43, 10, 'čtvereček'], ['Mléčná čokoláda', 540, 7, 57, 31, 10, 'čtvereček'], ['Sušenky (průměr)', 480, 6, 66, 21, 10, 'kus'],
  ['Chipsy', 540, 6, 52, 34], ['Popcorn (solený)', 470, 9, 60, 21], ['Zmrzlina', 210, 3.5, 25, 11, 70, 'kopeček'], ['Koláč / buchta', 360, 6, 50, 15, 80, 'kus'],
  ['Proteinová tyčinka', 360, 33, 35, 11, 55, 'kus'], ['Müsli tyčinka', 420, 6, 65, 15, 25, 'kus'], ['Rohlík s máslem (1 ks)', 370, 8, 46, 17, 48, 'kus'],
  // nápoje
  ['Coca-Cola', 42, 0, 10.6, 0, 330, 'plechovka'], ['Cola Zero', 0.3, 0, 0, 0, 330, 'plechovka'], ['Pomerančový džus', 45, 0.7, 10, 0.2, 250, 'sklenice'],
  ['Pivo 10°', 35, 0.4, 3, 0, 500, 'půllitr'], ['Pivo 12°', 45, 0.5, 4, 0, 500, 'půllitr'], ['Víno bílé', 82, 0.1, 2.6, 0, 200, 'deci ×2'],
  ['Káva s mlékem (latte)', 50, 3, 4.5, 2, 250, 'hrnek'], ['Káva černá', 2, 0.1, 0, 0, 150, 'šálek'], ['Kakao s mlékem', 75, 3.5, 10, 2, 250, 'hrnek'],
  ['Protein (syrovátkový prášek)', 390, 78, 7, 6, 30, 'odměrka'],
];
export const BASIC_FOODS = F.map(([name, kcal, p, c, f, unitG, unitLabel], i) => ({
  id: 'basic-' + i, src: 'basic', name, brand: '', per100: { kcal, p, c, f }, unitG: unitG || null, unitLabel: unitLabel || null,
}));
