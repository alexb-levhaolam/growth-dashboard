// Vercel Serverless: Daily Tracking → channel data
// v10fix6: hardcoded column indices from exact sheet positions
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { weekStart } = req.query;
  if (!weekStart) return res.status(400).json({ error: 'weekStart required' });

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

    // Parse CSV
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
    const ws = new Date(weekStart + 'T12:00:00');
    const we = new Date(ws); we.setDate(we.getDate() + 6);
    const wsYear = ws.getFullYear();

    // Exact column indices from sheet (0-based: A=0, B=1, ... Z=25, AA=26, etc.)
    // Col 0=Date(A), 13=Meta_Spent(N), 14=Meta_Sales(O)
    // Google Sales: 17(R)+20(U)+23(X)+26(AA)+29(AD)+35(AJ)
    // Google Spent: 16(Q)+19(T)+22(W)+25(Z)+28(AC)+34(AI)
    // Israel365: 31(AF)spent, 32(AG)sales
    // TikTok: 37(AL)spent, 38(AM)sales
    // Reddit: 40(AO)spent, 41(AP)sales
    // Pinterest: 43(AR)spent, 44(AS)sales
    // Rumble: 46(AU)spent, 47(AV)sales
    // Taboola: 49(AX)spent, 50(AY)sales
    // Email sales: 52(BA)+53(BB)+54(BC)+55(BD)
    // SMM sales: 56(BE)+57(BF)
    // Direct sales: 60(BI)
    // Total sales: 61(BJ)

    const channels = {
      Meta:{spent:0,sales:0}, Google:{spent:0,sales:0}, 'Israel 365':{spent:0,sales:0},
      Email:{spent:0,sales:0}, SMM:{spent:0,sales:0}, SEO:{spent:0,sales:0},
      Direct:{spent:0,sales:0}, TikTok:{spent:0,sales:0}, Reddit:{spent:0,sales:0},
      Pinterest:{spent:0,sales:0}, Rumble:{spent:0,sales:0}, Taboola:{spent:0,sales:0},
    };
    const days = [];
    let totalSales = 0;
    const debugRows = [];

    // Iterate BOTTOM-TO-TOP to prefer most recent year for duplicate dd.mm dates
    const seenDates = new Set();
    let firstMatchRow = -1;
    for (let ri = rows.length - 1; ri >= 0; ri--) {
      const r = rows[ri];
      if (!r || !r[0]) continue;
      const dm = r[0].match(/^(\d{2})\.(\d{2})\s*$/);
      if (!dm) continue;

      const dateKey = `${dm[1]}.${dm[2]}`;
      if (seenDates.has(dateKey)) continue;
      seenDates.add(dateKey);

      const day = parseInt(dm[1]), month = parseInt(dm[2]);
      const rd = new Date(wsYear, month - 1, day, 12);
      if (rd < ws || rd > we) continue;

      // Proximity filter: reject rows from a different year section
      if (firstMatchRow === -1) firstMatchRow = ri;
      else if (firstMatchRow - ri > 200) continue; // >200 rows away = different year

      const tot = pn(r[X.total]);

      const meta_sp=pn(r[X.metaSp]), meta_sa=pn(r[X.metaSa]);
      const g_sp=pn(r[X.gBrandSp])+pn(r[X.gSearchSp])+pn(r[X.gDemandSp])+pn(r[X.bingSp]);
      const g_sa=pn(r[X.gBrandSa])+pn(r[X.gSearchSa])+pn(r[X.gDemandSa])+pn(r[X.bingSa]);
      const i365_sp=pn(r[X.i365Sp]), i365_sa=pn(r[X.i365Sa]);
      const tt_sp=pn(r[X.ttSp]), tt_sa=pn(r[X.ttSa]);
      const rd_sp=pn(r[X.rdSp]), rd_sa=pn(r[X.rdSa]);
      const pin_sp=pn(r[X.pinSp]), pin_sa=pn(r[X.pinSa]);
      const rum_sp=pn(r[X.rumSp]), rum_sa=pn(r[X.rumSa]);
      const tab_sp=pn(r[X.tabSp]), tab_sa=pn(r[X.tabSa]);
      const email_sa=X.email.reduce((s, i) => s + pn(r[i]), 0);
      const smm_sa=pn(r[X.smm]);
      const seo_sa=pn(r[X.seo]);
      const dir_sa=pn(r[X.direct]);

      channels.Meta.spent+=meta_sp; channels.Meta.sales+=meta_sa;
      channels.Google.spent+=g_sp; channels.Google.sales+=g_sa;
      channels['Israel 365'].spent+=i365_sp; channels['Israel 365'].sales+=i365_sa;
      channels.TikTok.spent+=tt_sp; channels.TikTok.sales+=tt_sa;
      channels.Reddit.spent+=rd_sp; channels.Reddit.sales+=rd_sa;
      channels.Pinterest.spent+=pin_sp; channels.Pinterest.sales+=pin_sa;
      channels.Rumble.spent+=rum_sp; channels.Rumble.sales+=rum_sa;
      channels.Taboola.spent+=tab_sp; channels.Taboola.sales+=tab_sa;
      channels.Email.sales+=email_sa;
      channels.SMM.sales+=smm_sa;
      channels.SEO.sales+=seo_sa;
      channels.Direct.sales+=dir_sa;
      totalSales+=tot;

      // Discounts
      const discBL = pn(r[X.disc]); // Discount_Spent
      const discBS = pn(r[X.discIvan]); // Discount_Spent_Ivan
      const totalSpentBM = pn(r[X.totalSpent]); // Total_Spent (BM)

      const dn=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
      const dayCh={Meta:meta_sa,Google:g_sa,'Israel 365':i365_sa,Email:email_sa,SMM:smm_sa,SEO:seo_sa,Direct:dir_sa,TikTok:tt_sa,Taboola:tab_sa};
      days.push({ day:`${dn[rd.getDay()]} ${dm[1]}.${dm[2]}`, sales:tot, note:'', ch:dayCh, discBL, discBS, totalSpentBM });
      debugRows.push({ date:dateKey, row:ri, meta:meta_sa, google:g_sa, email:email_sa, direct:dir_sa, total:tot });
    }

    // Sort days chronologically by actual date
    days.sort((a,b) => {
      const pa=a.day.split(' ')[1].split('.'), pb=b.day.split(' ')[1].split('.');
      const da=new Date(wsYear,parseInt(pa[1])-1,parseInt(pa[0]));
      const db=new Date(wsYear,parseInt(pb[1])-1,parseInt(pb[0]));
      return da-db;
    });

    const chArr = Object.entries(channels).map(([name,v]) => ({
      name, sales:v.sales, spent:v.spent,
      cpo: v.sales>0 && v.spent>0 ? Math.round(v.spent/v.sales) : null
    }));
    const totalDiscBL = days.reduce((s,d)=>s+(d.discBL||0),0);
    const totalDiscBS = days.reduce((s,d)=>s+(d.discBS||0),0);
    const totalSpentBM = days.reduce((s,d)=>s+(d.totalSpentBM||0),0);

    res.json({
      days, channels:chArr, totalSales, totalDiscBL, totalDiscBS, totalSpentBM,
      defaultHidden:['Reddit','Pinterest','Rumble','TikTok'],
      daysFound:days.length,
      debug:{ source, totalRows:rows.length, matchedRows:debugRows }
    });
  } catch(e) {
    res.status(500).json({ error:e.message });
  }
}
