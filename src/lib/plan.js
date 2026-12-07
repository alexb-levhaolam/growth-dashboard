import { supabase } from './supabase'

// ═══ ПЛАН МЕСЯЦА: один источник для главной, недельного и месячного отчётов ═══
// План приходит из LH Daily («Plan New», колонка месяца) и хранится в monthly_plans.
// Если план руками не синхронизирован — считаем из бюджетов на странице «План» так же, как LH Daily.

// План из LH Daily и новые правила расчёта — только с декабря 2026. Месяцы до этого не трогаем: там всё считается как раньше.
export const PLAN_FROM = '2026-12'
export const isLegacyMonth = (mo) => !mo || String(mo).slice(0, 7) < PLAN_FROM

const dimOf = (mo) => new Date(+mo.slice(0, 4), +mo.slice(5, 7), 0).getDate()
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function monthPlan(mp) {
  if (!mp) return { sales: null, cpoAds: null, cpoTotal: null, budget: null }
  const cps = mp.channel_plans || {}
  if (isLegacyMonth(mp.id)) { // как было до декабря 2026
    const ppS = (cps.meta?.planSales || 0) + (cps.google?.planSales || 0) + (cps.newChannels?.planSales || 0)
    const sum = (mp.ads_budget || 0) + (mp.team_budget || 0) + (mp.services_budget || 0) + (mp.awareness_budget || 0)
    return {
      sales: mp.total_plan || null,
      cpoAds: mp.plan_cpo_ads ?? (ppS > 0 ? Math.round(((mp.ads_budget || 0) + (mp.services_budget || 0) + (mp.awareness_budget || 0)) / ppS) : null),
      cpoTotal: mp.plan_cpo_total ?? (mp.total_plan > 0 ? Math.round(sum / mp.total_plan) : null),
      budget: mp.plan_budget ?? (sum || null),
    }
  }
  const paidSales = (cps.meta?.planSales || 0) + (cps.google?.planSales || 0) + (cps.newChannels?.planSales || 0)
  const sumBudget = (mp.ads_budget || 0) + (mp.team_budget || 0) + (mp.services_budget || 0) + (mp.awareness_budget || 0)
  const budget = mp.plan_budget ?? (sumBudget || null)
  return {
    sales: mp.total_plan || null,
    // CPO рекламы = рекламный бюджет (Meta + Google + новые каналы) / их план продаж — как «Paid total» в LH Daily
    cpoAds: mp.plan_cpo_ads ?? (paidSales > 0 && mp.ads_budget ? Math.round(mp.ads_budget / paidSales) : null),
    // CPO общий = весь бюджет / план продаж — как «Total CPS» в LH Daily
    cpoTotal: mp.plan_cpo_total ?? (mp.total_plan > 0 && budget ? Math.round(budget / mp.total_plan) : null),
    budget,
  }
}

// месяц, к которому относится неделя: по четвергу (где большинство дней недели)
export const weekMonthOf = (weekStart) => { const d = new Date(String(weekStart).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + 3); return isoDay(d).slice(0, 7) }

// план недели: ручные правки недели → иначе из планов месяцев (если неделя на стыке месяцев — по дням каждого месяца)
export function weekPlan(rep, mPlans) {
  const m = rep?.metrics || {}
  if (!rep?.week_start) return { sales: null, cpoAds: null, cpoTotal: null, budget: null, month: null }
  const byId = Object.fromEntries((mPlans || []).map((p) => [p.id, p]))
  if (isLegacyMonth(weekMonthOf(rep.week_start))) { // недели до декабря 2026 — как было: месяц по началу недели, план = месяц / дни × 7
    const mo = String(rep.week_start).slice(0, 7); const p = monthPlan(byId[mo]); const d = dimOf(mo)
    return { month: mo, legacy: true, sales: m.planSales ?? (p.sales ? Math.round(p.sales / d * 7) : null), cpoAds: m.planCpoAds ?? p.cpoAds, cpoTotal: m.planCpoTotal ?? p.cpoTotal, budget: p.budget ? Math.round(p.budget / d * 7) : null,
      manual: { sales: m.planSales != null, cpoAds: m.planCpoAds != null, cpoTotal: m.planCpoTotal != null } }
  }
  const start = new Date(String(rep.week_start).slice(0, 10) + 'T12:00:00')
  let sales = 0, budget = 0, hasS = false, hasB = false
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i); const mo = isoDay(d).slice(0, 7); const p = monthPlan(byId[mo])
    if (p.sales) { sales += p.sales / dimOf(mo); hasS = true }
    if (p.budget) { budget += p.budget / dimOf(mo); hasB = true }
  }
  const month = weekMonthOf(rep.week_start); const mp = monthPlan(byId[month])
  return {
    month,
    sales: m.planSales ?? (hasS ? Math.round(sales) : null),
    cpoAds: m.planCpoAds ?? mp.cpoAds,
    cpoTotal: m.planCpoTotal ?? mp.cpoTotal,
    budget: hasB ? Math.round(budget) : null,
    manual: { sales: m.planSales != null, cpoAds: m.planCpoAds != null, cpoTotal: m.planCpoTotal != null },
  }
}

// ═══ РУЧНОЙ ПЛАН (с декабря 2026): поля как в LH Daily «Plan New», всё остальное считается само ═══
export const PLAN_FIELDS = {
  spend: [['metaSpent', 'Meta'], ['googleSpent', 'Google Ads (Search · DG · Brand · Bing)'], ['newSpent', 'Новые платные каналы'], ['awarenessSpent', 'Awareness (Israel365)'], ['discounts', 'Скидки'], ['team', 'Команда'], ['services', 'Сервисы']],
  sales: [['metaSales', 'Meta'], ['googleSales', 'Google Ads'], ['newSales', 'Новые платные каналы'], ['awarenessSales', 'Awareness (Israel365)'], ['emailCold', 'Email — Cold base'], ['emailReact', 'Email — Reactivation base'], ['emailWelcome', 'Email — Welcome flow'], ['emailAband', 'Email — Abandoned checkout'], ['smm', 'SMM'], ['directSeo', 'Direct + SEO']],
}

// из ручных полей — итоги и все колонки, которые читают отчёты
export function derivePlan(d, days) {
  const z = (k) => Number(d?.[k]) || 0
  const paidSpent = z('metaSpent') + z('googleSpent') + z('newSpent'), paidSales = z('metaSales') + z('googleSales') + z('newSales')
  const totalSpent = paidSpent + z('awarenessSpent') + z('discounts') + z('team') + z('services')
  const gross = PLAN_FIELDS.sales.reduce((s, [k]) => s + z(k), 0)
  const net = d?.salesNet != null && d.salesNet !== '' ? Number(d.salesNet) : gross
  const cpo = (sp, sa) => (sa > 0 && sp > 0 ? Math.round(sp / sa) : null)
  const ch = (sa, c) => ({ planSales: sa, salesPerDay: Math.round(sa / days * 10) / 10, planCpo: c || 0 })
  return {
    paidSpent, paidSales, totalSpent, gross, net,
    cpoAds: cpo(paidSpent, paidSales), cpoTotal: cpo(totalSpent, net),
    columns: {
      total_plan: net || null, plan_cpo_ads: cpo(paidSpent, paidSales), plan_cpo_total: cpo(totalSpent, net), plan_budget: totalSpent || null,
      ads_budget: paidSpent, team_budget: z('team'), services_budget: z('services'), awareness_budget: z('awarenessSpent'),
      channel_plans: {
        meta: ch(z('metaSales'), cpo(z('metaSpent'), z('metaSales'))), google: ch(z('googleSales'), cpo(z('googleSpent'), z('googleSales'))), newChannels: ch(z('newSales'), cpo(z('newSpent'), z('newSales'))),
        awareness: ch(z('awarenessSales'), cpo(z('awarenessSpent'), z('awarenessSales'))),
        email: ch(z('emailCold') + z('emailReact') + z('emailWelcome') + z('emailAband'), 0), smm: ch(z('smm'), 0), directSeo: ch(z('directSeo'), 0),
      },
    },
  }
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']

// сохранить одно поле ручного плана: пересчитать итоги, записать колонки и строчку в историю
export async function savePlanField(month, key, value) {
  if (isLegacyMonth(month)) return { ok: false, error: 'old month' }
  const { data: cur } = await supabase.from('monthly_plans').select('*').eq('id', month).maybeSingle()
  const prev = cur?.plan_detail?.[key] ?? null
  const v = value === '' || value == null ? null : Number(value)
  if ((prev ?? null) === v) return { ok: true }
  const detail = { ...(cur?.plan_detail || {}), [key]: v }
  const days = cur?.days_in_month || dimOf(month)
  const der = derivePlan(detail, days)
  const { data: auth } = await supabase.auth.getUser()
  const now = new Date().toISOString()
  const history = [...(cur?.plan_history || []), { at: now, by: auth?.user?.email || null, field: key, from: prev, to: v }].slice(-200)
  const row = { plan_detail: detail, ...der.columns, plan_history: history, updated_at: now }
  const { error } = cur
    ? await supabase.from('monthly_plans').update(row).eq('id', month)
    : await supabase.from('monthly_plans').insert({ id: month, month_label: MONTHS[+month.slice(5, 7) - 1] + ' ' + month.slice(0, 4), days_in_month: days, ...row })
  return error ? { ok: false, error: error.message } : { ok: true }
}
