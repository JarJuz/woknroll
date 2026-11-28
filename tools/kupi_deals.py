#!/usr/bin/env python3
"""Stáhne aktuální akce z Kupi.cz pro suroviny z katalogu a uloží je do data/deals.json.

Spuštění:  python3 tools/kupi_deals.py
Jen standardní knihovna Pythonu, takže poběží i v GitHub Actions.
Prochází jen potravinové kategorie (/slevy/<kategorie>?page=N), mezi požadavky dělá pauzu.
"""
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'deals.json'
BASE = 'https://www.kupi.cz/slevy/'
UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) WoknRoll-planovac-obedu/1.0'
DELAY = 1.2
MAX_PAGES = 10

# Ceny z katalogu (Kč za kg / l / ks) – pro kontrolu nesmyslných shod. Načteme je přímo z js/catalog.js.
CAT_PRICE = {m[0]: (m[1], float(m[2])) for m in re.findall(r"'([a-z0-9-]+)': \['[^']*', '(g|ml|ks)', ([\d.]+)", (ROOT / 'js' / 'catalog.js').read_text('utf-8'))}

MEAT_X = r'uzen|šunk|párk|salám|marin|obal|nugget|krmiv|pro ps|pro koč|paštik|konzerv|hotov|polévk|vývar|bujón|grilovan|pečen|sous|kebab|gyros|klobás|burger'
FRESH_X = r'sterilov|konzerv|nakládan|sušen|mlet|polévk|džus|šťáv|chips|lupín|omáčk|pesto|čaj|sirup'

# catalogId: (kategorie Kupi, regex na název, regex k vyloučení, dodatečné volby)
#   kg  = kolik váží 1 kus (převod ks <-> kg)
#   pack = cena za balení = cena za 1 ks v katalogu (plechovky apod.)
RULES = {
    'kureci-prsa': (['drubez', 'mrazene-maso-drubez-a-ryby'], r'kuřecí prs|kuřecí řízk|kuřecí plátk|kuřecí filet|kuřecí prsní', r'kost|kůž|' + MEAT_X, {}),
    'kureci-stehna': (['drubez'], r'kuřecí.*(stehenní řízk|steh.*bez kost)|vykostěn.*kuřecí steh', MEAT_X, {}),
    'hovezi-steak': (['hovezi-maso'], r'steak|rumpsteak|roštěn|entrecote|ribeye|rib eye|sirloin|svíčkov', r'mlet|plec|falešn|' + MEAT_X, {}),
    'hovezi-platky': (['hovezi-maso'], r'hovězí.*(zadní|kýta|plátk|nudl|na guláš)|zadní hovězí', r'mlet|steak|kost|' + MEAT_X, {}),
    'mlete-hovezi': (['hovezi-maso'], r'mlet.*hově|hově.*mlet', r'vepř|' + MEAT_X, {}),
    'vepr-panenka': (['veprove-maso'], r'panenk', MEAT_X, {}),
    'vepr-kyta': (['veprove-maso'], r'vepř.*(kýta|řízk)|kýta vepř', r'kost|' + MEAT_X, {}),
    'kruti-prsa': (['drubez'], r'krůtí prs|krůtí řízk|krůtí plátk|krůtí filet', MEAT_X, {}),
    'mlete-kruti': (['drubez'], r'krůtí.*mlet|mlet.*krůtí', MEAT_X, {}),
    'krevety': (['ryby-a-morske-plody', 'mrazene-maso-drubez-a-ryby'], r'kreve', r'surimi|tyčink|chips|krekr|omáčk|salát|pomazán', {}),
    'losos': (['ryby-a-morske-plody', 'mrazene-maso-drubez-a-ryby'], r'losos', r'uzen|pomazán|konzerv|salát|pašt|tyčink', {}),

    'vejce': (['vejce-a-drozdi'], r'vejce', r'čokol|křepel|kinder|vaječn|likér', {'kg': 0.06}),
    'recky-jogurt': (['jogurty'], r'řeck|skyr', r'ovoc|jahod|vanil|med|broskv|čokol|müsli|lesní|třešň|malin|borův|mang|kokos|ochucen|nápoj|citron|kávov', {}),
    'bily-jogurt': (['jogurty'], r'bílý jogurt|jogurt bílý|jogurt bílý|selský jogurt|bio jogurt bílý', r'ovoc|řeck|nápoj', {}),
    'tvaroh': (['tvaroh'], r'tvaroh', r'dezert|ochucen|vanil|ovoc|čokol|kakao|tyčink|kapsičk|krém|pomazán|jahod|meruň|kokos|sýr|koláč|knedl|lívan', {}),
    'feta': (['syry'], r'feta|balkán|salátový sýr|sýr salát', r'olivy v', {}),
    'parmazan': (['syry'], r'parmazán|parmigiano|grana padano', r'', {}),
    'mozzarella': (['syry'], r'mozzarell', r'pizza|strouhan|tyčink', {}),
    'mleko': (['mleko'], r'mléko', r'kondenz|zahušť|sušen|rostlin|ovesn|sójov|mandl|kokos|čokol|kakao|kávov|dětsk|kojen|jahod|vanil|nápoj', {}),

    'ryze-jasmin': (['ryze'], r'jasmín', r'hotov|varné sáčk', {}),
    'ryze-basmati': (['ryze'], r'basmati', r'hotov', {}),
    'ryzove-nudle': (['testoviny', 'ryze', 'instantni-jidla'], r'rýžové nudle|nudle rýžov', r'instant|polévk', {}),
    'nudle-celozrnne': (['testoviny'], r'soba|ramen|udon|wok nudle|nudle wok|celozrnné nudle', r'instant|polévk|hotov', {}),
    'spagety-celozrnne': (['testoviny'], r'celozrn', r'plněn|hotov|instant|kuskus|rýže', {}),
    'testoviny': (['testoviny'], r'penne|fusilli|těstovin|spaghetti|špaget|tortiglioni|farfalle|rigatoni|kolínk|vřetén', r'plněn|tortellin|ravioli|gnocch|hotov|salát|lasagn|instant|polévk|celozrn|bezlep|čerstv', {}),
    'brambory': (['brambory'], r'brambor', r'hranol|chips|lupín|kaše|knedl|kroket|plack|salát|škrob|vločk|sladk|batát|těsto|šulánk', {}),
    'bataty': (['brambory', 'ostatni-zelenina'], r'batát|sladké brambor', r'hranol|chips', {}),
    'bulgur': (['obiloviny-lusteniny'], r'bulgur', r'hotov', {}),
    'quinoa': (['obiloviny-lusteniny'], r'quino', r'hotov|chips', {}),

    'brokolice': (['ostatni-zelenina'], r'brokolic', r'mražen|' + FRESH_X, {'kg': 0.4}),
    'paprika': (['rajcata-a-papriky'], r'paprik', r'chilli|pálivá|kořen|' + FRESH_X, {'kg': 0.17}),
    'cuketa': (['ostatni-zelenina'], r'cuket', FRESH_X, {'kg': 0.3}),
    'okurka': (['okurky-a-salaty'], r'okurk|hadovk', r'nakládan|sterilov|kyselé|lusk|' + FRESH_X, {'kg': 0.4}),
    'rajcata': (['rajcata-a-papriky'], r'rajč', r'cherry|koktejl|datlov|protlak|pasír|loupan|kečup|' + FRESH_X, {}),
    'cherry-rajcata': (['rajcata-a-papriky'], r'cherry|koktejlov|datlov', FRESH_X, {}),
    'cibule': (['cibule-a-cesnek'], r'cibul', r'červen|jarní|šalot|smažen|' + FRESH_X, {'kg': 0.12}),
    'cervena-cibule': (['cibule-a-cesnek'], r'červená cibul|cibule červen', FRESH_X, {'kg': 0.12}),
    'jarni-cibulka': (['cibule-a-cesnek', 'ostatni-zelenina'], r'jarní cibul|cibulka', FRESH_X, {'kg': 0.1}),
    'zazvor': (['ostatni-zelenina'], r'zázvor', r'shot|nápoj|' + FRESH_X, {}),
    'mrkev': (['mrkev-a-korenova-zelenina'], r'mrkev', r'mražen|baby|salát|' + FRESH_X, {}),
    'zeli-cinske': (['ostatni-zelenina'], r'čínské zelí|pak choi|pekingské zelí', FRESH_X, {'kg': 0.8}),
    'zeli-cervene': (['ostatni-zelenina'], r'červené zelí|zelí červen', r'kysan|' + FRESH_X, {'kg': 1.0}),
    'fazolky': (['ostatni-zelenina', 'mrazena-zelenina'], r'fazolk|zelené fazol', FRESH_X, {}),
    'chrest': (['ostatni-zelenina'], r'chřest', r'bílý|' + FRESH_X, {}),
    'spenat': (['ostatni-zelenina', 'okurky-a-salaty'], r'špenát', r'mražen|protlak|krém|' + FRESH_X, {}),
    'rukola': (['okurky-a-salaty'], r'rukol', FRESH_X, {}),
    'salat': (['okurky-a-salaty'], r'římsk|romaine|ledový salát|hlávkový salát', FRESH_X, {'kg': 0.4}),
    'limetka': (['citrusove-plody'], r'limet', FRESH_X, {'kg': 0.08}),
    'citron': (['citrusove-plody'], r'citron', r'tráva|limon|' + FRESH_X, {'kg': 0.12}),
    'koriandr': (['bylinky'], r'koriandr', FRESH_X, {'kg': 0.03}),
    'bazalka': (['bylinky'], r'bazalk', FRESH_X, {'kg': 0.03}),
    'mata': (['bylinky'], r'máta|mátа', FRESH_X, {'kg': 0.03}),
    'petrzel': (['bylinky'], r'petržel', r'kořen|' + FRESH_X, {'kg': 0.03}),
    'rozmaryn': (['bylinky'], r'rozmarýn', FRESH_X, {'kg': 0.03}),
    'avokado': (['banany-a-exoticke-ovoce', 'ostatni-zelenina'], r'avokád', r'guacamole|olej|' + FRESH_X, {'kg': 0.2}),

    'edamame': (['mrazena-zelenina'], r'edamame|sójové boby', r'', {}),
    'hrasek': (['mrazena-zelenina'], r'hrášek|hrách', r'sterilov|konzerv|lusk|polévk', {}),
    'cerne-fazole': (['konzervovana-a-nakladana-zelenina', 'obiloviny-lusteniny'], r'černé fazole|fazole černé', r'', {'pack': True}),
    'kukurice': (['konzervovana-a-nakladana-zelenina'], r'kukuřic', r'pukanc|popcorn|lupín|klas|mražen|škrob|mouk|chips', {'pack': True}),
    'cizrna': (['konzervovana-a-nakladana-zelenina', 'obiloviny-lusteniny'], r'cizrn', r'chips|hummus|mouk', {'pack': True}),
    'susena-rajcata': (['konzervovana-a-nakladana-zelenina'], r'sušená rajčata|rajčata sušen', r'', {}),
    'olivy': (['konzervovana-a-nakladana-zelenina'], r'oliv', r'olej|pasta', {}),
    'arasidy': (['orisky-a-popcorn', 'susene-ovoce-a-orechy'], r'arašíd', r'máslo|krém|čokol|těstíčk|tyčink|chips|wasabi|' , {}),
    'kesu': (['orisky-a-popcorn', 'susene-ovoce-a-orechy'], r'kešu', r'čokol|tyčink|směs|arašíd|mandl', {}),

    'olivovy-olej': (['tuky-a-oleje'], r'olivový olej', r'sprej', {}),
    'sojova-omacka': (['dresinky-a-omacky', 'koreni-a-ochucovadla'], r'sójov', r'', {}),
    'med': (['medy'], r'\bmed\b|medu', r'medvěd|medovn|perník|bonbon', {}),
    'arasidove-maslo': (['pomazanky-a-zerve', 'cokokremy', 'susene-ovoce-a-orechy'], r'arašídové máslo|arašídový krém', r'', {}),
    'dijon': (['horcice'], r'dijon', r'', {}),
    'sriracha': (['dresinky-a-omacky'], r'sriracha', r'', {}),
}

SHOP_NAMES = {'penny market': 'Penny', 'penny': 'Penny', 'billa': 'Billa', 'tesco': 'Tesco', 'lidl': 'Lidl', 'albert': 'Albert',
              'kaufland': 'Kaufland', 'globus': 'Globus', 'norma': 'Norma', 'ratio': 'Ratio', 'makro': 'Makro'}


def shop_name(raw):
    r = raw.strip().lower()
    for k, v in SHOP_NAMES.items():
        if r.startswith(k):
            return v
    return raw.strip()


def fetch(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'cs'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')


def num(s):
    return float(s.replace('\xa0', '').replace(' ', '').replace(',', '.'))


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


QTY = re.compile(r'(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|ks)\b', re.I)


def qty_to_base(s):
    """'500 g' -> (0.5, 'kg'); '2 x 200 g' -> (0.4,'kg'); '10 ks' -> (10,'ks'); '1 l' -> (1,'l')"""
    m = QTY.search(s or '')
    if not m:
        return None
    mult = int(m.group(1) or 1)
    v, u = num(m.group(2)) * mult, m.group(3).lower()
    return {'g': (v / 1000, 'kg'), 'kg': (v, 'kg'), 'ml': (v / 1000, 'l'), 'l': (v, 'l'), 'ks': (v, 'ks')}[u]


DATE = re.compile(r'(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(\d{4}))?')


def parse_validity(t, today):
    def to_date(m):
        d, mo, y = int(m.group(1)), int(m.group(2)), m.group(3)
        y = int(y) if y else today.year + (1 if mo < today.month - 6 else 0) - (1 if mo > today.month + 6 else 0)
        try:
            return dt.date(y, mo, d)
        except ValueError:
            return None
    ds = [to_date(m) for m in DATE.finditer(t)]
    ds = [d for d in ds if d]
    vf = vt = None
    low = t.lower()
    if low.startswith('od') and ds:
        vf = ds[0]
        if len(ds) > 1:
            vt = ds[-1]
    elif len(ds) >= 2:
        vf, vt = ds[0], ds[-1]
    elif ds:
        vt = ds[0]
    return vf, vt


def parse_page(page, today):
    out = []
    for block in page.split('class="product--wrap"')[1:]:
        m = re.search(r'<h2>\s*<a\s+title="([^"]+)"', block)
        if not m:
            continue
        name = html.unescape(m.group(1))
        link = re.search(r'href="(/sleva/[^"]+)"', block)
        for row in block.split('class="discount_row')[1:]:
            shop = re.search(r'class="discounts_shop_name">.*?title="([^"]+)"', row, re.S)
            price = re.search(r'class="discount_price_value">([^<]+)<', row)
            if not shop or not price:
                continue
            amount = re.search(r'class="discount_amount">(.*?)</div>', row, re.S)
            ppu = re.search(r'class="price_per_unit">(.*?)</span>', row, re.S)
            valid = re.search(r'class="discounts_validity[^"]*">(.*?)</div>\s*</div>\s*</div>', row, re.S)
            note = re.search(r'class="discount_note[^"]*">(.*?)</', row, re.S)
            try:
                p = num(re.sub(r'[^\d,.\s]', '', html.unescape(price.group(1))))
            except ValueError:
                continue
            vtxt = text(valid.group(1)) if valid else ''
            vf, vt = parse_validity(vtxt, today)
            out.append({
                'title': name, 'shop': shop_name(html.unescape(shop.group(1))), 'packPrice': p,
                'pack': text(amount.group(1)).lstrip('/ ').strip() if amount else '',
                'ppu': text(ppu.group(1)) if ppu else '',
                'validText': vtxt, 'validFrom': vf.isoformat() if vf else None, 'validTo': vt.isoformat() if vt else None,
                'note': text(note.group(1)) if note else '',
                'url': 'https://www.kupi.cz' + link.group(1) if link else None,
            })
    return out


def normalize(deal, cat_id, opts):
    """Vrátí cenu v jednotce katalogu (Kč/kg pro g, Kč/l pro ml, Kč/ks pro ks), nebo None."""
    unit, ref = CAT_PRICE[cat_id]
    per = {}
    m = re.search(r'([\d\s.,]+)\s*Kč\s*/\s*(.+)', deal['ppu'])
    if m:
        q = qty_to_base(m.group(2))
        if q and q[0]:
            per[q[1]] = num(m.group(1)) / q[0]
    q = qty_to_base(deal['pack'])
    if q and q[0] and q[1] not in per:
        per[q[1]] = deal['packPrice'] / q[0]
    if 'l' in per and 'kg' not in per:
        per['kg'] = per['l']
    if 'kg' in per and 'l' not in per:
        per['l'] = per['kg']

    if unit == 'g':
        v = per.get('kg') or (per['ks'] / opts['kg'] if 'ks' in per and opts.get('kg') else None)
    elif unit == 'ml':
        v = per.get('l')
    else:  # ks
        if opts.get('pack'):
            v = deal['packPrice']
        elif 'ks' in per:
            v = per['ks']
        elif 'kg' in per and opts.get('kg'):
            v = per['kg'] * opts['kg']
        else:
            v = None
    if v is None or not (ref * 0.2 <= v <= ref * 4):
        return None  # pravděpodobně špatná shoda nebo divná jednotka
    # velikost balení v jednotce katalogu (g / ml / ks), ať appka spočítá, kolik balení koupit
    pq = None
    if q and q[0]:
        if unit in ('g', 'ml') and q[1] in ('kg', 'l'):
            pq = q[0] * 1000
        elif unit in ('g', 'ml') and q[1] == 'ks' and opts.get('kg'):
            pq = q[0] * opts['kg'] * 1000
        elif unit == 'ks' and opts.get('pack'):
            pq = 1
        elif unit == 'ks' and q[1] == 'ks':
            pq = q[0]
        elif unit == 'ks' and q[1] == 'kg' and opts.get('kg'):
            pq = max(1, round(q[0] / opts['kg']))
    return round(v, 2), (round(pq, 3) if pq else None)


def main():
    today = dt.date.today()
    cats = sorted({c for r in RULES.values() for c in r[0]})
    raw = []
    for c in cats:
        seen_first = None
        for page in range(1, MAX_PAGES + 1):
            url = BASE + c + (f'?page={page}' if page > 1 else '')
            try:
                h = fetch(url)
            except Exception as e:
                print(f'  ! {url}: {e}', file=sys.stderr)
                break
            deals = parse_page(h, today)
            time.sleep(DELAY)
            if not deals or (seen_first and deals[0]['title'] == seen_first):
                break
            seen_first = deals[0]['title']
            for d in deals:
                d['category'] = c
            raw.extend(deals)
        print(f'{c}: {sum(1 for d in raw if d["category"] == c)} akcí')

    if len(raw) < 100:
        # Kupi.cz nás nejspíš zablokoval (např. z cloudu vrací 403) – stará data radši nepřepisujeme.
        print(f'CHYBA: staženo jen {len(raw)} akcí, deals.json nechávám beze změny.', file=sys.stderr)
        sys.exit(1)

    items, seen = [], set()
    for cat_id, (kcats, inc, exc, opts) in RULES.items():
        for d in raw:
            if d['category'] not in kcats:
                continue
            t = d['title'].lower()
            if not re.search(inc, t) or (exc and re.search(exc, t)):
                continue
            if d['validTo'] and d['validTo'] < today.isoformat():
                continue
            key = (cat_id, d['shop'], d['title'], d['packPrice'], d['validFrom'])
            if key in seen:
                continue
            res = normalize(d, cat_id, opts)
            if res is None:
                continue
            price, pack_qty = res
            seen.add(key)
            items.append({'catalogId': cat_id, 'price': price, 'packQty': pack_qty, **{k: d[k] for k in ('shop', 'title', 'packPrice', 'pack', 'validText', 'validFrom', 'validTo', 'note', 'url')}})

    items.sort(key=lambda x: (x['catalogId'], x['price']))
    OUT.write_text(json.dumps({
        'updated': dt.datetime.now().isoformat(timespec='minutes'),
        'source': 'Kupi.cz', 'items': items,
    }, ensure_ascii=False, indent=1), 'utf-8')
    covered = sorted({i['catalogId'] for i in items})
    print(f'\nHotovo: {len(raw)} akcí staženo, {len(items)} spárováno s {len(covered)} surovinami -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
