/* ============ GOLD PRICE (Money › Gold) ============
   data/gold.json is refreshed by .github/workflows/gold.yml four times a day.
   days = [{d, pay, get, src}]  18K, EGP per gram, no workmanship
     pay = what a shop charges when I buy   (shop's «بيع»)
     get = what a shop pays when I sell     (shop's «شراء»; null on archive days)
   S.goldGrams = how many grams of 18K I own (for the calculator). */
let GOLD = null, GOLD_LOADING = false, GOLD_AT = 0;
try { GOLD = JSON.parse(localStorage.getItem('monmon-gold') || 'null'); } catch (e) {}
function goldLoad(done){
  if (GOLD_LOADING) return; GOLD_LOADING = true;
  const base = location.protocol.startsWith('http') ? '' : LIVE;
  fetch(base + 'data/gold.json?t=' + Date.now()).then(r => r.ok ? r.json() : null).then(j => {
    GOLD_LOADING = false; if (!j || !j.days) return;
    GOLD = j; try { localStorage.setItem('monmon-gold', JSON.stringify(j)); } catch (e) {}
    done && done();
  }).catch(() => { GOLD_LOADING = false; });
}
const gDM = d => { const p = d.split('-'); return +p[2] + '/' + +p[1]; };
const gNum = v => v == null ? '—' : fmt(v);

function goldSVG(rows, sel){
  const W = 340, H = 180, pl = 44, pr = 8, pt = 12, pb = 24, n = rows.length;
  const vals = []; rows.forEach(r => { vals.push(r.pay); if (r.get != null) vals.push(r.get); });
  let mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
  const pad = Math.max(20, (mx - mn) * 0.12); mn -= pad; mx += pad;
  const step = n > 1 ? (W - pl - pr) / (n - 1) : 0;
  const X = i => n > 1 ? pl + i * step : (pl + W - pr) / 2, Y = v => pt + (mx - v) / (mx - mn) * (H - pt - pb);
  const line = k => { let d = '', on = false; rows.forEach((r, i) => { if (r[k] == null) { on = false; return; } d += (on ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(r[k]).toFixed(1); on = true; }); return d; };
  const payD = line('pay'), getD = line('get');
  const area = n > 1 ? payD + 'L' + X(n - 1).toFixed(1) + ' ' + (H - pb) + 'L' + X(0).toFixed(1) + ' ' + (H - pb) + 'Z' : '';
  let g = '';
  for (let k = 0; k < 4; k++){ const v = mn + (mx - mn) * (k + 0.5) / 4, y = Y(v).toFixed(1);
    g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" class="ggrid"/><text x="' + (pl - 6) + '" y="' + y + '" class="gax" text-anchor="end" dominant-baseline="middle">' + fmt(v) + '</text>'; }
  const ticks = n > 1 ? [0, Math.round((n - 1) / 2), n - 1] : [0];
  ticks.forEach((i, j) => { g += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 6) + '" class="gax" text-anchor="' + (n > 1 ? ['start', 'middle', 'end'][j] : 'middle') + '">' + gDM(rows[i].d) + '</text>'; });
  const s = rows[sel];
  const mark = s ? '<line x1="' + X(sel).toFixed(1) + '" x2="' + X(sel).toFixed(1) + '" y1="' + pt + '" y2="' + (H - pb) + '" class="gsel"/>' +
    '<circle cx="' + X(sel).toFixed(1) + '" cy="' + Y(s.pay).toFixed(1) + '" r="4.5" class="gdot gpay"/>' +
    (s.get != null ? '<circle cx="' + X(sel).toFixed(1) + '" cy="' + Y(s.get).toFixed(1) + '" r="4.5" class="gdot gget"/>' : '') : '';
  const lone = (k, cls) => rows.map((r, i) => r[k] != null && (i === 0 || rows[i - 1][k] == null) && (i === n - 1 || rows[i + 1][k] == null) ? '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(r[k]).toFixed(1) + '" r="3" class="gdot ' + cls + '"/>' : '').join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="gchart" role="img" aria-label="' + A2('18K gold price chart', 'رسم سعر الدهب عيار ١٨') + '">' +
    '<defs><linearGradient id="gfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--gold)" stop-opacity=".28"/><stop offset="1" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>' +
    g + (area ? '<path d="' + area + '" fill="url(#gfill)"/>' : '') +
    '<path d="' + payD + '" class="gline gpay"/><path d="' + getD + '" class="gline gget"/>' + lone('pay', 'gpay') + lone('get', 'gget') + mark +
    '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent" class="ghit"/></svg>';
}

/* ---- Workmanship + tax calculator (Egyptian vs Italian) ----
   Egyptian VAT on gold jewellery = 14% of workmanship. The Tax Authority fixes an average
   workmanship per gram for each year (1 Jul 2026 – 30 Jun 2027: 18K 96.64 EGP/g; 21K ≈ 94.12 after the 10% rise),
   and shops usually charge 14% of that, not of what they actually charge. Both options are offered.
   S.goldCalc = {w, k, eg, it, st, tax:'fixed'|'pct'} */
const GOLD_AVG_MK = {18: 96.64, 21: 94.12};
function goldCalcState(){ const c = S.goldCalc = S.goldCalc || {}; if (c.k == null) c.k = 18; if (c.eg == null) c.eg = 200; if (c.it == null) c.it = 300; if (c.st == null) c.st = 10; if (!c.tax) c.tax = 'fixed'; return c; }
function goldKPrice(k, last, lastLive){
  if (k === 21){ const a = last.k21, b = lastLive.k21;
    return {pay: a ? a.pay : last.pay * 7 / 6, get: b ? b.get : (lastLive.get != null ? lastLive.get * 7 / 6 : null)}; }
  return {pay: last.pay, get: lastLive.get};
}
function goldCalcRows(last, lastLive){
  const c = goldCalcState(), w = +c.w || 0, P = goldKPrice(+c.k, last, lastLive);
  const one = rate => { const gold = w * P.pay, mk = w * (+rate || 0), tax = c.tax === 'pct' ? mk * 0.14 : w * GOLD_AVG_MK[+c.k] * 0.14, st = w * (+c.st || 0);
    const total = gold + mk + tax + st, back = P.get != null ? w * P.get : null;
    return {gold, mk, tax, st, total, per: w ? total / w : 0, back, loss: back != null ? total - back : null}; };
  const E = one(c.eg), I = one(c.it), f = v => v == null ? '—' : fmt(v);
  if (!w) return '<p class="small muted" style="margin:0">' + A2('Type the weight to see the full price.', 'اكتبي الوزن عشان تشوفي السعر كامل.') + '</p>';
  const row = (label, k, strong) => '<tr' + (strong ? ' class="gtot"' : '') + '><td>' + label + '</td><td class="num">' + f(E[k]) + '</td><td class="num">' + f(I[k]) + '</td></tr>';
  const sec = (label, emo) => '<tr class="gsec"><td colspan="3">' + emo + ' ' + label + '</td></tr>';
  const gap = x => x.back != null ? x.gold - x.back : null; E.gap = gap(E); I.gap = gap(I);
  return '<table class="tbl gctbl"><thead><tr><th></th><th>' + A2('Egyptian', 'مصري') + '</th><th>' + A2('Italian', 'إيطالي') + '</th></tr></thead><tbody>' +
    sec(A2('When I buy from a shop', 'لما أشتري من محل'), '\u{1F6CD}\uFE0F') +
    row(A2('Gold', 'تمن الدهب'), 'gold') + row(A2('+ Workmanship', '+ المصنعية'), 'mk') + row(A2('+ Tax (VAT)', '+ الضريبة'), 'tax') + row(A2('+ Stamp', '+ الدمغة'), 'st') +
    row(A2('Total I pay', 'الإجمالي اللي هدفعه'), 'total', true) + row(A2('Per gram, all in', 'الجرام شامل كل حاجة'), 'per') +
    sec(A2('When I sell to a shop', 'لما أبيع لمحل'), '\u{1F4B0}') +
    row(A2('I get (weight × sell price only)', 'هاخد (الوزن × سعر البيع بس)'), 'back', true) +
    sec(A2('What I lose if I sell today', 'اللي هخسره لو بعت النهارده'), '\u{1F4C9}') +
    row(A2('Workmanship', 'المصنعية'), 'mk') + row(A2('Tax', 'الضريبة'), 'tax') + row(A2('Stamp', 'الدمغة'), 'st') + row(A2('Buy–sell price gap', 'فرق سعر الشرا والبيع'), 'gap') +
    row(A2('Total loss', 'إجمالي الخسارة'), 'loss', true) +
    '</tbody></table>' +
    '<p class="small muted" style="margin:0">' + A2('Gold at ', 'سعر الجرام عيار ') + c.k + ': <b class="num">' + fmt(P.pay) + '</b> ' + A2('EGP' + (+c.k === 21 && !last.k21 ? ' (worked out from 18K)' : ''), 'جنيه' + (+c.k === 21 && !last.k21 ? ' (محسوب من عيار ١٨)' : '')) + '</p>';
}
function goldCalcHTML(last, lastLive){
  const c = goldCalcState(), taxFixed = GOLD_AVG_MK[+c.k] * 0.14;
  const chip = (attr, val, on, label) => '<button class="chip' + (on ? ' on' : '') + '" ' + attr + '="' + val + '">' + label + '</button>';
  return '<div class="card" id="gCalc"><div class="card-head"><h2>' + A2('Workmanship & tax calculator', 'حاسبة المصنعية والضريبة') + '</h2></div>' +
    '<div class="row"><label class="field" style="flex:1 1 110px"><span>' + A2('Weight (grams)', 'الوزن (جرام)') + '</span><input class="in num" data-gc="w" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="' + esc(c.w || '') + '"></label>' +
      '<div class="field" style="flex:1 1 110px"><span>' + A2('Karat', 'العيار') + '</span><div class="chips">' + chip('data-gck', 18, +c.k === 18, '18') + chip('data-gck', 21, +c.k === 21, '21') + '</div></div></div>' +
    '<div class="row"><label class="field" style="flex:1 1 90px"><span>' + A2('Egyptian workmanship / g', 'مصنعية المصري / جرام') + '</span><input class="in num" data-gc="eg" type="number" inputmode="decimal" min="0" value="' + esc(c.eg) + '"></label>' +
      '<label class="field" style="flex:1 1 90px"><span>' + A2('Italian workmanship / g', 'مصنعية الإيطالي / جرام') + '</span><input class="in num" data-gc="it" type="number" inputmode="decimal" min="0" value="' + esc(c.it) + '"></label>' +
      '<label class="field" style="flex:1 1 70px"><span>' + A2('Stamp / g', 'الدمغة / جرام') + '</span><input class="in num" data-gc="st" type="number" inputmode="decimal" min="0" value="' + esc(c.st) + '"></label></div>' +
    '<div class="field"><span>' + A2('Tax', 'الضريبة') + '</span><div class="chips">' +
      chip('data-gct', 'fixed', c.tax === 'fixed', A2('Official: ', 'الرسمية: ') + taxFixed.toFixed(2) + A2(' EGP/g', ' ج/جرام')) +
      chip('data-gct', 'pct', c.tax === 'pct', A2('14% of workmanship', '١٤٪ من المصنعية')) + '</div></div>' +
    '<div id="gcRes">' + goldCalcRows(last, lastLive) + '</div>' +
    '<p class="small muted" style="margin:0;line-height:1.7">' + A2(
      'Workmanship changes from shop to shop and piece to piece — type what the shop tells you. Egyptian 18K is usually around 150–250 EGP/g; Italian is usually more. The tax is 14% on workmanship only; most shops charge it on the official yearly average (' + GOLD_AVG_MK[18] + ' EGP/g for 18K), some on their own workmanship. When you sell, the shop pays weight × its buying price only — workmanship, tax and stamp are lost.',
      'المصنعية بتختلف من محل لمحل ومن قطعة لقطعة، فاكتبي الرقم اللي المحل يقولهولك. المصري عيار ١٨ غالبًا حوالي ١٥٠–٢٥٠ ج/جرام، والإيطالي غالبًا أعلى. الضريبة ١٤٪ على المصنعية بس، ومعظم المحلات بتحسبها على المتوسط الرسمي للسنة (' + GOLD_AVG_MK[18] + ' ج/جرام لعيار ١٨)، وفي محلات بتحسبها على مصنعيتها. ولما تبيعي، المحل بيدفعلك الوزن × سعر البيع بس، والمصنعية والضريبة والدمغة بيضيعوا.') + '</p></div>';
}
function goldCalcBind(el, last, lastLive){
  const c = goldCalcState(), res = $('#gcRes', el);
  $$('[data-gc]', el).forEach(i => { i.oninput = () => { c[i.dataset.gc] = i.value === '' ? '' : +i.value; res.innerHTML = goldCalcRows(last, lastLive); }; i.onchange = () => save(); });
  $$('[data-gck]', el).forEach(b => b.onclick = () => { c.k = +b.dataset.gck; save(); VIEWS['money.gold'](el); });
  $$('[data-gct]', el).forEach(b => b.onclick = () => { c.tax = b.dataset.gct; save(); VIEWS['money.gold'](el); });
}

VIEWS['money.gold'] = function(el){
  const again = () => { if (el.isConnected && nav.tab === 'money' && nav.sub.money === 'gold') VIEWS['money.gold'](el); };
  if (Date.now() - GOLD_AT > 600000){ GOLD_AT = Date.now(); goldLoad(again); }
  if (!GOLD || !GOLD.days || !GOLD.days.length){
    el.innerHTML = '<div class="card"><h2>' + A2('Gold price', 'سعر الدهب') + '</h2><p class="muted">' + A2('Loading today’s price… you need the internet the first time.', 'بيحمّل سعر النهارده… أول مرة محتاجة نت.') + '</p></div>';
    return;
  }
  const all = GOLD.days, last = all[all.length - 1], lastLive = all.slice().reverse().find(x => x.get != null) || last;
  const prev = all.length > 1 ? all[all.length - 2] : null, ch = prev ? last.pay - prev.pay : 0, chP = prev ? ch / prev.pay * 100 : 0;
  const R = ui.goldRange || 30, rows = R === 'all' ? all : all.slice(-R);
  if (ui.goldSel == null || ui.goldSel >= rows.length) ui.goldSel = rows.length - 1;
  const sel = ui.goldSel, s = rows[sel], sp = sel > 0 ? rows[sel - 1] : null;
  const first = rows[0], rch = last.pay - first.pay, rchP = rch / first.pay * 100;
  const hiR = rows.reduce((a, r) => r.pay > a.pay ? r : a, rows[0]), loR = rows.reduce((a, r) => r.pay < a.pay ? r : a, rows[0]);
  const arrow = v => v > 0 ? '▲' : v < 0 ? '▼' : '•', cls = v => v > 0 ? 'gup' : v < 0 ? 'gdown' : '';
  const pct = v => (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  const ud = GOLD.updated ? GOLD.updated.slice(0, 10) : '', ut = GOLD.updated ? GOLD.updated.slice(11, 16) : '';
  const upd = ud ? A2('Updated ', 'اتحدّث ') + (ud === todayStr() ? A2('today ', 'النهارده ') : niceDM(ud) + ' ') + ut : '';
  const grams = +S.goldGrams || 0;
  const ranges = [[7, A2('Week', 'أسبوع')], [30, A2('Month', 'شهر')], [90, A2('3 months', '٣ شهور')], ['all', A2('All', 'الكل')]];

  el.innerHTML =
    '<div class="card gold-hero"><div class="card-head"><h2>' + A2('18K gold today', 'دهب عيار ١٨ النهارده') + '</h2><span class="small muted" style="font-weight:700">' + esc(upd) + '</span></div>' +
      '<div class="gtiles">' +
        '<div class="gtile"><span class="gk"><i class="gsw gpay"></i>' + A2('If I buy from a shop', 'لو هشتري من محل') + '</span><b class="num">' + gNum(last.pay) + '</b><span class="gu">' + A2('EGP / gram', 'جنيه / جرام') + '</span></div>' +
        '<div class="gtile"><span class="gk"><i class="gsw gget"></i>' + A2('If I sell to a shop', 'لو هبيع لمحل') + '</span><b class="num">' + gNum(lastLive.get) + '</b><span class="gu">' + A2('EGP / gram', 'جنيه / جرام') + '</span></div>' +
      '</div>' +
      '<div class="gmeta">' +
        (prev ? '<span class="' + cls(ch) + '"><span class="gltr" dir="ltr">' + arrow(ch) + ' ' + fmt(Math.abs(ch)) + ' (' + pct(chP) + ')</span> ' + A2('since yesterday', 'عن امبارح') + '</span>' : '') +
        (lastLive.get != null ? '<span>' + A2('Buy–sell gap', 'الفرق بين الشرا والبيع') + ': <b class="num">' + fmt(last.pay - lastLive.get) + '</b> ' + A2('EGP/g', 'ج/جرام') + '</span>' : '') +
      '</div></div>' +

    goldCalcHTML(last, lastLive) +

    '<div class="card"><div class="card-head"><h2>' + A2('Daily price', 'السعر يوم بيوم') + '</h2></div>' +
      '<div class="seg" style="margin-bottom:4px">' + ranges.map(r => '<button data-gr="' + r[0] + '" aria-pressed="' + (String(R) === String(r[0])) + '">' + r[1] + '</button>').join('') + '</div>' +
      '<div class="gread"><span class="gd">' + esc(nice(s.d)) + '</span>' +
        '<span><i class="gsw gpay"></i>' + A2('Buy', 'شرا') + ' <b class="num">' + gNum(s.pay) + '</b>' + (sp ? ' <small class="' + cls(s.pay - sp.pay) + '"><span class="gltr" dir="ltr">' + arrow(s.pay - sp.pay) + fmt(Math.abs(s.pay - sp.pay)) + '</span></small>' : '') + '</span>' +
        '<span><i class="gsw gget"></i>' + A2('Sell', 'بيع') + ' <b class="num">' + gNum(s.get) + '</b></span></div>' +
      '<div dir="ltr" class="gwrap">' + goldSVG(rows, sel) + '</div>' +
      '<div class="glegend"><span><i class="gsw gpay"></i>' + A2('Buy from a shop', 'شرا من محل') + '</span><span><i class="gsw gget"></i>' + A2('Sell to a shop', 'بيع لمحل') + '</span></div>' +
      '<div class="gstats">' +
        '<div><span>' + A2('Change', 'التغيّر') + '</span><b class="num ' + cls(rch) + '"><span class="gltr" dir="ltr">' + (rch > 0 ? '+' : rch < 0 ? '−' : '') + fmt(Math.abs(rch)) + '</span></b><small><span class="gltr" dir="ltr">' + pct(rchP) + '</span></small></div>' +
        '<div><span>' + A2('Highest', 'أعلى سعر') + '</span><b class="num">' + fmt(hiR.pay) + '</b><small>' + gDM(hiR.d) + '</small></div>' +
        '<div><span>' + A2('Lowest', 'أقل سعر') + '</span><b class="num">' + fmt(loR.pay) + '</b><small>' + gDM(loR.d) + '</small></div>' +
      '</div>' +
      '<p class="small muted" style="margin:0">' + A2('Tap the chart to see any day. The sell-to-shop line starts on 28 Nov; days before that only have the shop’s selling price.', 'دوسي على الرسم عشان تشوفي أي يوم. خط «بيع لمحل» بيبدأ من ٢٨ نوفمبر؛ الأيام اللي قبله فيها سعر الشرا بس.') + '</p></div>' +

    '<div class="card"><h2>' + A2('My gold', 'دهبي') + '</h2>' +
      '<div class="row"><label class="field" style="flex:1 1 120px"><span>' + A2('Grams of 18K I own', 'عندي كام جرام عيار ١٨') + '</span><input class="in num" id="gGrams" type="number" inputmode="decimal" min="0" step="0.01" placeholder="0" value="' + (grams || '') + '"></label></div>' +
      (grams ? '<div class="gtiles">' +
        '<div class="gtile"><span class="gk">' + A2('If I sell it today', 'لو بعته النهارده') + '</span><b class="num">' + gNum(lastLive.get != null ? grams * lastLive.get : null) + '</b><span class="gu">' + A2('EGP', 'جنيه') + '</span></div>' +
        '<div class="gtile"><span class="gk">' + A2('To buy the same today', 'عشان أشتري زيه النهارده') + '</span><b class="num">' + fmt(grams * last.pay) + '</b><span class="gu">' + A2('EGP + workmanship', 'جنيه + المصنعية') + '</span></div></div>' : '') +
    '</div>' +

    '<div class="card"><p class="small muted" style="margin:0;line-height:1.7">' + A2(
      'These are gram prices with no workmanship. When you buy jewellery the shop adds workmanship (مصنعية) and tax on top; when you sell, the shop usually pays the “sell” price only, sometimes minus a little. Prices update about 4 times a day from iSagha.',
      'دي أسعار الجرام الخام من غير مصنعية. لما تشتري مشغولات المحل بيزوّد المصنعية والضريبة فوق السعر ده، ولما تبيعي المحل غالبًا بيدفعلك سعر «البيع لمحل» بس، وساعات بيخصم حاجة بسيطة. الأسعار بتتحدث حوالي ٤ مرات في اليوم من آي صاغة.') + '</p></div>';

  goldCalcBind(el, last, lastLive);
  $$('[data-gr]', el).forEach(b => b.onclick = () => { const v = b.dataset.gr; ui.goldRange = v === 'all' ? 'all' : +v; ui.goldSel = null; VIEWS['money.gold'](el); });
  const svg = $('.gchart', el);
  const pick = e => { const r = svg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width * 340, n = rows.length;
    const i = n > 1 ? Math.max(0, Math.min(n - 1, Math.round((fx - 44) / ((340 - 52) / (n - 1))))) : 0;
    if (i !== ui.goldSel){ ui.goldSel = i; const y = window.scrollY; VIEWS['money.gold'](el); window.scrollTo(0, y); } };
  if (svg){ svg.addEventListener('pointerdown', pick); }
  const gi = $('#gGrams', el); if (gi) gi.onchange = () => { const v = +gi.value; if (v > 0) S.goldGrams = v; else delete S.goldGrams; save(); VIEWS['money.gold'](el); };
};

(function(){ const m = TABS.find(x => x.id === 'money'); if (m && !m.subs.some(x => x[0] === 'gold')) { const i = m.subs.findIndex(x => x[0] === 'worth'); m.subs.splice(i >= 0 ? i + 1 : m.subs.length, 0, ['gold', 'Gold']); } })();
