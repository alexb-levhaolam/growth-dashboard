// Vercel Serverless: Monthly cumulative from Daily Tracking
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { month, untilDay } = req.query; // month=2026-07, untilDay=12 (optional: last day of reporting period)
  if (!month) return res.status(400).json({ error: 'month required' });

  const SHEET_ID = '1eDtGDROu-UbtiHJBlY9P3ZWmmku6LDYZwNos6F2BbLg';
  const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv`;

  try {

    // Источник: export (точные значения ячеек, без вывода типов gviz, из-за которого
    // «текстовые» ячейки приходят пустыми). Если export не подходит — fallback на gviz.
    const looksValid = t => { if (!t || t.trim().startsWith('<')) return false; const lines = t.split('\n'); const dated = lines.filter(l => /^"?\d{2}\.\d{2}"?,/.test(l)).length; return dated >= 20 && (lines[Math.floor(lines.length/2)]||'').split(',').length >= 60; };
    let csv = null, source = null;
    const nc = `_nc=${Date.now()}`; // без кэша Google: всегда свежие значения
    for (const [src, url] of [['export', `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&${nc}`], ['gviz', `${CSV_URL}&${nc}`]]) {
      try { const r = await fetch(url, { redirect: 'follow', cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } }); if (!r.ok) continue; const t = await r.text(); if (src === 'gviz' || looksValid(t)) { csv = t; source = src; break; } } catch (e) {}
    }
    if (!csv) throw new Error('Sheet not accessible');

    const rows = []; let cur = '', inQ = false, row = [];
    for (let i = 0; i < csv.length; i++) {
      const ch = csv[i];
      if (ch === '"') inQ = !inQ;
      else if (ch === ',' && !inQ) { row.push(cur.trim()); cur = ''; }
      else if ((ch === '\n' || ch === '\r') && !inQ) {
        if (cur || row.length) { row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
        if (ch === '\r' && csv[i+1] === '\n') i++;
      } else cur += ch;
    }
    if (cur || row.length) { row.push(cur.trim()); rows.push(row); }


    const pn = s => { if (!s) return 0; const n = Number(String(s).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }; // любые пробелы, $, запятые-разделители тысяч

    // Колонки ищем по названиям из 1-й строки листа (Sheet1), а не по номерам: в листе добавляют новые колонки
    // (так, в ноябре 2026 вставили Awareness_Indirect_Sales — номера после неё сдвинулись на 1 и месяц «сошёл с ума»).
    // В скобках — запасной номер колонки на случай, если название не найдено.
    const hdr = rows.find(r => r && String(r[0]).trim() === 'Date' && r.some(c => String(c).trim() === 'MetaAds_Spent')) || [];
    const col = (name, fb) => { const i = hdr.findIndex(c => String(c).trim() === name); return i >= 0 ? i : fb; };
    const X = {
      metaSp: col('MetaAds_Spent', 1), metaSa: col('MetaAds_Sales', 2),
      gBrandSp: col('Google_Brand_Spent', 22), gBrandSa: col('Google_Brand_Sales', 23),
      gSearchSp: col('Search_Spent', 25), gSearchSa: col('Search_Sales', 26),
      gDemandSp: col('Google_DemandGen_Spent', 28), gDemandSa: col('Google_DemandGen_Sales', 29),
      i365Sp: col('Google_Awareness_Spent', 31), i365Sa: col('Google_Awareness_Sales', 32),
      bingSp: col('Bing_Brand_Spent', 35), bingSa: col('Bing_Brand_Sales', 36),
      ttSp: col('TikTok_Spent', 38), ttSa: col('TikTok_Sales', 39),
      rdSp: col('Reddit_Spent', 41), rdSa: col('Reddit_Sales', 42),
      pinSp: col('Pinterest_Spent', 44), pinSa: col('Pinterest_Sales', 45),
      rumSp: col('Rumble_Spent', 47), rumSa: col('Rumble_Sales', 48),
      tabSp: col('Taboola_Spent', 50), tabSa: col('Taboola_Sales', 51),
      email: [col('Cold_base', 53), col('Reactivation_base', 54), col('Welcome_flow', 55), col('Abandoned_flow', 56)],
      smm: col('Social_Sales', 58), seo: col('SEO_Sales', 59), direct: col('Direct_Sales', 61),
      total: col('Admin_Sales', 62), // в листе общие продажи за день называются Admin_Sales
      disc: col('Discount_Spent', 64), totalSpent: col('Total_Spent', 65), discIvan: col('Discount_Spent_Ivan', 71),
    };

    // Колонки как во вкладке «October 2026» (LH Daily), которая берёт данные с листа API:
    // Meta = B/C (MetaAds Direct Sales). Google = Brand W/X + Search Z/AA + Demand Gen AC/AD + Bing Brand AI/AJ.
    // Awareness (Israel 365) = AF/AG — не входит в CPO Ads. SMM = BF (Social_Sales). Total = BJ, Total_Spent = BM.
    const [year, mo] = month.split('-').map(Number);
    const moStr = String(mo).padStart(2, '0');
    const maxDay = untilDay ? parseInt(untilDay) : 31;

    let totalSales = 0, adSpend = 0, paidSales = 0, daysWithData = 0;
    let discountsBL = 0, discountsBS = 0, totalSpentBM = 0; // BL(63)=Discount_Spent, BS(70)=Discount_Spent_Ivan
    const channels = {};
    const debug = req.query.debug === '1'; const debugRows = [];
    // Платные каналы — как «All Paid» в LH Daily: Meta + Google + новые. Israel 365 (Awareness) не входит.
    const PAID = new Set(['Meta', 'Google', 'TikTok', 'Reddit', 'Pinterest', 'Rumble', 'Taboola']);
    const gaps = {}; // платный канал: есть продажи, но нет трат в Daily
    const seenDates = new Set();
    let firstMatchRow = -1;

    for (let ri = rows.length - 1; ri >= 0; ri--) {
      const r = rows[ri];
      if (!r || !r[0]) continue;
      const dm = r[0].match(/^(\d{2})\.(\d{2})\s*$/);
      if (!dm) continue;
      if (dm[2] !== moStr) continue;
      const dayNum = parseInt(dm[1]);
      if (dayNum > maxDay) continue;

      const dateKey = dm[1] + '.' + dm[2];
      if (seenDates.has(dateKey)) continue;
      seenDates.add(dateKey);

      if (firstMatchRow === -1) firstMatchRow = ri;
      else if (firstMatchRow - ri > 200) continue;

      const tot = pn(r[X.total]);
      if (tot === 0 && pn(r[X.metaSa]) === 0) continue;

      daysWithData++;
      if (debug) debugRows.push({ date: dateKey, row: ri, metaSpent_B: r[X.metaSp], metaSales_C: r[X.metaSa], i365Spent_AF: r[X.i365Sp], totalSales_BJ: r[X.total], totalSpent_BM: r[X.totalSpent] });
      totalSales += tot;
      discountsBL += pn(r[X.disc]);
      discountsBS += pn(r[X.discIvan]);
      totalSpentBM += pn(r[X.totalSpent]);

      const chData = {
        Meta: { sp: pn(r[X.metaSp]), sa: pn(r[X.metaSa]) },
        Google: { sp: pn(r[X.gBrandSp])+pn(r[X.gSearchSp])+pn(r[X.gDemandSp])+pn(r[X.bingSp]), sa: pn(r[X.gBrandSa])+pn(r[X.gSearchSa])+pn(r[X.gDemandSa])+pn(r[X.bingSa]) },
        'Israel 365': { sp: pn(r[X.i365Sp]), sa: pn(r[X.i365Sa]) },
        TikTok: { sp: pn(r[X.ttSp]), sa: pn(r[X.ttSa]) },
        Reddit: { sp: pn(r[X.rdSp]), sa: pn(r[X.rdSa]) },
        Pinterest: { sp: pn(r[X.pinSp]), sa: pn(r[X.pinSa]) },
        Rumble: { sp: pn(r[X.rumSp]), sa: pn(r[X.rumSa]) },
        Taboola: { sp: pn(r[X.tabSp]), sa: pn(r[X.tabSa]) },
        Email: { sp: 0, sa: X.email.reduce((s, i) => s + pn(r[i]), 0) },
        SMM: { sp: 0, sa: pn(r[X.smm]) },
        SEO: { sp: 0, sa: pn(r[X.seo]) },
        Direct: { sp: 0, sa: pn(r[X.direct]) },
      };
      for (const [name, v] of Object.entries(chData)) {
        if (!channels[name]) channels[name] = { sales: 0, spent: 0 };
        channels[name].sales += v.sa;
        channels[name].spent += v.sp;
        if (PAID.has(name)) {
          adSpend += v.sp; paidSales += v.sa;
          if (v.sp === 0 && v.sa > 0) (gaps[name] = gaps[name] || []).push(dateKey);
        }
      }
    }

    const chArr = Object.entries(channels).map(([name, v]) => ({
      name, sales: v.sales, spent: v.spent,
      cpo: v.sales > 0 && v.spent > 0 ? Math.round(v.spent / v.sales) : null
    }));

    res.json({ month, totalSales, adSpend, paidSales, daysWithData, discountsBL, discountsBS, totalSpentBM, channels: chArr, gaps, source, ...(debug ? { debug: debugRows } : {}) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
