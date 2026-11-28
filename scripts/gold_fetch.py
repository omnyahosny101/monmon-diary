#!/usr/bin/env python3
"""Daily 18-karat gold price in Egypt (EGP per gram) -> data/gold.json

From Omnya's side:
  pay = what a shop charges when she BUYS   (the shop's «بيع» price)
  get = what a shop pays when she SELLS     (the shop's «شراء» price)
Both are the raw gram price with no workmanship (مصنعية) or stamp fee.

Sources, tried in order: iSagha, eDahab, gold-price-today.
Run with --backfill to fill missing past days from gold-price-today's
30-day archive (that archive only has the shop's selling price -> 'pay')."""
import json, re, sys, html, datetime, urllib.request, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'gold.json'
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'
CAIRO = datetime.timezone(datetime.timedelta(hours=2))  # Egypt has no DST in winter; close enough for a date key
MONTHS = {'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7,
          'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9, 'أكتوبر': 10, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12}


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.8'})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode('utf-8', 'ignore')


def num(s):
    return float(s.replace(',', '').replace('٬', ''))


def sane(pay, get_):
    return 500 < get_ <= pay < 100000 and (pay - get_) / pay < 0.08


EXTRA = {}


def isagha_unit(s, unit):
    row = re.search(r'data-unit="' + unit + r'".*?</tr>', s, re.S).group(0)
    buy = re.search(r'board-buy.*?price-figure[^>]*>([\d.,]+)<', row, re.S).group(1)   # shop buys  -> she gets
    sell = re.search(r'board-sell.*?price-figure[^>]*>([\d.,]+)<', row, re.S).group(1)  # shop sells -> she pays
    return num(sell), num(buy)


def from_isagha():
    s = get('https://isagha.com/')
    try:
        p21, g21 = isagha_unit(s, '21')
        if sane(p21, g21):
            EXTRA['k21'] = {'pay': p21, 'get': g21}
    except Exception as e:
        print('21K failed:', e)
    return isagha_unit(s, '18')


def from_edahab():
    t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', get('https://edahabapp.com/'))))
    m = re.search(r'عيار 18:\s*بيع:\s*([\d.,]+)\s*جنيه\s*شراء:\s*([\d.,]+)', t)
    return num(m.group(1)), num(m.group(2))


def from_gpt():
    t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', get('https://egypt.gold-price-today.com/'))))
    m = re.search(r'سعر البيع سعر الشراء.*?عيار 18 ([\d.,]+) جنيه ([\d.,]+) جنيه', t)
    return num(m.group(1)), num(m.group(2))


def backfill(days, today):
    s = get('https://www.gold-price-today.com/egypt/historical/')
    added = 0
    for tbl in re.findall(r'<table.*?</table>', s, re.S):
        heads = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h))).strip() for h in re.findall(r'<th[^>]*>(.*?)</th>', tbl, re.S)]
        if 'عيار 18' not in heads or not heads or 'التاريخ' not in heads[0]:
            continue
        col = heads.index('عيار 18')
        for tr in re.findall(r'<tr>(.*?)</tr>', tbl, re.S):
            cells = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', c))).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
            if len(cells) <= col:
                continue
            m = re.search(r'(\d{1,2}) (\S+)', cells[0])
            if not m or m.group(2) not in MONTHS:
                continue
            mo, dd = MONTHS[m.group(2)], int(m.group(1))
            yr = today.year if mo <= today.month else today.year - 1
            d = datetime.date(yr, mo, dd).isoformat()
            try:
                pay = num(re.search(r'[\d.,]+', cells[col]).group(0))
            except Exception:
                continue
            if d not in days and 500 < pay < 100000:
                days[d] = {'d': d, 'pay': pay, 'get': None, 'src': 'gold-price-today (archive)'}
                added += 1
    print('backfilled', added, 'days')


def main():
    now = datetime.datetime.now(CAIRO)
    data = json.loads(OUT.read_text()) if OUT.exists() else {'days': []}
    days = {x['d']: x for x in data['days']}
    if '--backfill' in sys.argv:
        try:
            backfill(days, now.date())
        except Exception as e:
            print('backfill failed:', e)
    got = None
    for name, fn in (('iSagha', from_isagha), ('eDahab', from_edahab), ('gold-price-today', from_gpt)):
        try:
            pay, gt = fn()
            print(name, 'pay', pay, 'get', gt)
            if sane(pay, gt):
                got = (name, pay, gt)
                break
            print(name, 'looks wrong, skipping')
        except Exception as e:
            print(name, 'failed:', e)
    if got:
        d = now.date().isoformat()
        prev = days.get(d) or {}
        days[d] = {'d': d, 'pay': got[1], 'get': got[2], 'src': got[0],
                   'hi': max(got[1], prev.get('hi') or 0) if prev.get('get') else got[1],
                   'lo': min(got[1], prev.get('lo') or 1e9) if prev.get('get') else got[1],
                   't': now.strftime('%H:%M')}
        if got[0] == 'iSagha' and 'k21' in EXTRA:
            days[d]['k21'] = EXTRA['k21']
        data['updated'] = now.isoformat(timespec='minutes')
    elif '--backfill' not in sys.argv:
        print('no source worked')
        sys.exit(1)
    data['days'] = sorted(days.values(), key=lambda x: x['d'])
    data['note'] = '18K gold, EGP per gram, no workmanship. pay = shop sells to you; get = shop buys from you.'
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    print('saved', len(data['days']), 'days')


if __name__ == '__main__':
    main()
