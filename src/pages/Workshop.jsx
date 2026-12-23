import { useState, useEffect, useMemo, Fragment } from 'react'
import { T, L } from '../pm/i18n'
import { supabase } from '../lib/supabase'
import { S, Label, chipStyle, ACC, PROJ_CATS, PROJ_ST, catOf } from '../lib/ui'
import { effExpected, subsMismatch, isGrowthProject } from '../pm/pmlib'
import { MODEL50, MODEL_NAME, MODEL_CHANNELS } from '../lib/model50'

// ═══ WORKSHOP 2027 — зеркало таблицы Growth Workshop 2027 ═══
const STAGES = ['Brand Awareness', 'Acquisition', 'Win-Back', 'Retention', 'Strategy']
const ST = {
  'In progress': { bg: '#C9E58A', tx: '#3B6402', w: 3 },
  'Planned': { bg: '#CFE0F8', tx: '#1A56B8', w: 1 },
  'Wait': { bg: '#FFE0B0', tx: '#8A3500', w: 2 },
  'At risk': { bg: '#FFC6B8', tx: '#A71F00', w: 4 },
  'Done': { bg: '#E4E6E9', tx: '#3B6402', w: 0 },
  '': { bg: '#E4E6E9', tx: '#585E65', w: 0 },
}
const st = (s) => ST[s] || ST['']
const MN = [T('янв'), T('фев'), T('мар'), T('апр'), T('май'), T('июн'), T('июл'), T('авг'), T('сен'), T('окт'), T('ноя'), T('дек')]
const MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY = 86400000

const num = (v) => { if (v == null || v === '') return null; const s = String(v).replace(/[\s\u00a0$%]/g, '').replace(/,(?=\d{3}(\D|$))/g, ''); const n = parseFloat(s.replace(',', '.')); return isFinite(n) ? n : null }
const fmt = (v) => v == null ? '' : Math.round(v).toLocaleString('ru-RU')
const parseDate = (v) => {
  if (!v) return null; const s = String(v).trim(); let m
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(+m[1], +m[2] - 1, +m[3], 12)
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return new Date(+m[3], +m[1] - 1, +m[2], 12)
  if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/))) return new Date(+m[3], +m[2] - 1, +m[1], 12)
  return null
}
const dm = (d) => d ? String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') : ''
const dmy = (d) => d ? dm(d) + '.' + String(d.getFullYear()).slice(2) : ''
const objs = (values) => { const h = (values?.[0] || []).map((x) => String(x || '').trim()); return (values || []).slice(1).map((r) => { const o = {}; h.forEach((k, i) => { if (k) o[k] = r[i] ?? '' }); return o }).filter((o) => Object.values(o).some((v) => String(v).trim() !== '')) }
const pick = (o, prefix) => { const k = Object.keys(o).find((x) => x.startsWith(prefix)); return k ? o[k] : '' }
const stagesOf = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)

function parse(tabs) {
  // Projects Plan
  const plan = objs(tabs['Projects Plan']).filter((o) => o.ID).map((o) => ({
    id: String(o.ID).trim(), name: o.Project, brief: o.Brief, desc: o.Description, owner: o.Owner, stage: o.Stage, type: o.Type, outcome: o.Outcome,
    base: num(o.Baseline), exp: num(o['Expected Sales']), total: num(o['Total Sales']), expTotal: num(o['Expected Sales (total)']),
    prio: num(o.Priority), c: pick(o, T('Сложность')), i: pick(o, T('Импакт')), u: o.Urgency, parent: String(o['Parent ID'] || '').trim(), level: o.Level, budget: o['Additional Budget'], oldId: o['Old ID'],
  }))
  const byId = {}; plan.forEach((p) => { byId[p.id] = p })
  const subs = {}; plan.forEach((p) => { if (p.parent) (subs[p.parent] = subs[p.parent] || []).push(p) })
  // Monthly Report
  const mrVals = tabs['Monthly Report'] || []
  const mrHead = (mrVals[0] || []).map((x) => String(x || '').trim())
  const monthCols = mrHead.map((h, i) => [h, i]).filter(([h]) => /^\d{4}-\d{2}$/.test(h))
  const mrRows = mrVals.slice(1).map((r) => { const o = {}; mrHead.forEach((k, i) => { o[k] = r[i] ?? '' }); o.months = monthCols.map(([, i]) => num(r[i])); return o })
  const special = {}; const top = []
  mrRows.forEach((o) => { const name = String(o.Project || '').trim(); if (['TOTAL-SALES', 'TOTAL-CPO', 'PLAN SALES', 'PLAN CPO'].includes(name)) special[name] = o.months; else if (o.ID) top.push({ status: o.Status, id: String(o.ID).trim(), name, stage: o.Stage, type: o.Type, prio: num(o.Priority), base: num(o.Baseline), exp: num(o['Expected Sales']), total: num(o['Total Sales']), months: o.months }) })
  const months = monthCols.map(([h]) => h)
  const lastIdx = (special['TOTAL-SALES'] || []).reduce((a, v, i) => (v != null ? i : a), -1)
  // Timeline
  const steps = {}
  objs(tabs['Timeline']).forEach((o) => {
    const id = String(o.ID || '').trim(); const start = parseDate(o.Start); const end = parseDate(o.End)
    if (!id || !o.Step || !start || !end) return
    (steps[id] = steps[id] || []).push({ id, n: String(o['Step #'] || '').trim(), name: o.Step, status: String(o.Status || '').trim(), start, end, weeks: o.Weeks, note: o.Notes, wk: Array.from({ length: 10 }, (_, i) => o['Week ' + (i + 1)] || '') })
  })
  // Dashboard: блок PLAN VS ACTUAL
  const dv = tabs['Dashboard'] || []; let pva = [], pvaHead = [], planStart = '', planEnd = ''
  const hr = dv.findIndex((r) => (r || []).some((c) => String(c).trim() === 'Stage') && (r || []).some((c) => String(c).trim() === 'Baseline'))
  if (hr >= 0) {
    const c0 = dv[hr].findIndex((c) => String(c).trim() === 'Stage'); pvaHead = dv[hr].slice(c0, c0 + 7)
    for (let r = hr + 1; r < dv.length; r++) { const row = (dv[r] || []).slice(c0, c0 + 7); if (!row[0]) break; pva.push(row); if (/^Total/.test(row[0])) break }
  }
  dv.forEach((r) => { (r || []).forEach((c, i) => { if (String(c).trim() === 'Plan start') planStart = r[i + 1]; if (String(c).trim() === 'Plan end') planEnd = r[i + 1] }) })
  // Chart Data
  const chart = objs(tabs['Chart Data']).map((o) => ({ m: o.Month, fact: num(o['Actual sales']), plan: num(o.Plan) }))
  return { plan, byId, subs, top, months, special, lastIdx, steps, pva, pvaHead, planStart, planEnd, chart }
}

const card = { background: S.sf, borderRadius: 14, boxShadow: S.sh, padding: '18px 20px' }
const th = { fontSize: 12, fontWeight: 600, color: S.i3 }

// данные держим в памяти: при переходе между вкладками дашборда ничего не перезагружается
let WS_MEM = null
const PREFS_KEY = 'lh_workshop_prefs'
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') } catch (e) { return {} } }
const CSS = `
.ws-row:hover .ws-lbl{background:#F1F8E3 !important}
.ws-row:hover{background:#FCFDF8}
.ws-scroll{scrollbar-gutter:stable}
.ws-cell:focus-visible{outline:2px solid #121416;outline-offset:-2px}
`
const toggleStyle = (on) => ({ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: S.i2, cursor: 'pointer', userSelect: 'none', padding: '6px 4px' })
const Box = ({ on }) => <span style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${on ? '#8CC63F' : '#C9CDD2'}`, background: on ? '#8CC63F' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{on && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>}</span>

export default function Workshop({ ce, allProjects = [], projSales = [], onOpen = () => {} }) {
  const P0 = loadPrefs()
  const [raw, setRaw] = useState(WS_MEM); const [err, setErr] = useState(''); const [loading, setLoading] = useState(!WS_MEM); const [refreshing, setRefreshing] = useState(false); const [syncInfo, setSyncInfo] = useState('')
  const [tab, setTab] = useState(['dash', 'road', 'monthly', 'quarter'].includes(P0.tab) ? P0.tab : 'dash'); const [stage, setStage] = useState(P0.stage || 'all'); const [owner, setOwner] = useState(P0.owner || 'all')
  const [q, setQ] = useState(''); const [ptype, setPtype] = useState('all')
  const [mf, setMf] = useState({ st: [], growth: '', sort: 'exp' })
  const [hideNoDates, setHideNoDates] = useState(P0.hideNoDates ?? true); const [hideDone, setHideDone] = useState(P0.hideDone ?? true)
  const [details, setDetails] = useState(P0.details ?? false); const [hideEmpty, setHideEmpty] = useState(P0.hideEmpty ?? false)
  const [open, setOpen] = useState({}); const [closedGroups, setClosedGroups] = useState({}); const [popen, setPopen] = useState({}); const [cell, setCell] = useState(null)
  const [detail, setDetail] = useState(''); const [year, setYear] = useState('2026'); const [tlStatus, setTlStatus] = useState('all')
  const [drafts, setDrafts] = useState({}); const [saving, setSaving] = useState('')

  useEffect(() => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ tab, stage, owner, hideNoDates, hideDone, details, hideEmpty })) } catch (e) {} }, [tab, stage, owner, hideNoDates, hideDone, details, hideEmpty])
  useEffect(() => { const onKey = (e) => { if (e.key === 'Escape') setCell(null) }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [])
  const load = async () => {
    setLoading(true); setErr('')
    try { const r = await fetch('/api/workshop'); const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || T('Ошибка загрузки')); WS_MEM = d; setRaw(d) } catch (e) { setErr(e.message) } finally { setLoading(false) }
  }
  // «Обновить»: перечитать таблицу, обновить кэш и карточки проектов
  const refresh = async (quiet) => {
    setRefreshing(true); if (!quiet) setErr('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const r = await fetch('/api/workshop?action=refresh', { method: 'POST', headers: { Authorization: 'Bearer ' + (session?.access_token || '') } })
      const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || T('Ошибка обновления'))
      const next = { tabs: d.tabs, fetchedAt: d.fetchedAt }; WS_MEM = next; setRaw(next)
      setSyncInfo([d.created?.length && L(`новых проектов: ${d.created.length}`, `new projects: ${d.created.length}`), d.linked?.length && L(`связано с 2026: ${d.linked.length}`, `linked to 2026: ${d.linked.length}`), d.toProgress?.length && L(`«в работе»: ${d.toProgress.length}`, `“in progress”: ${d.toProgress.length}`), L(`комментариев недель: ${d.comments ?? 0}`, `weekly comments: ${d.comments ?? 0}`), L(`этапов: ${d.steps ?? 0}`, `steps: ${d.steps ?? 0}`), d.subsCreated?.length && L(`новых подпроектов: ${d.subsCreated.length}`, `new subprojects: ${d.subsCreated.length}`), d.stepsError && L(`⚠ этапы не перенесены: ${d.stepsError}`, `⚠ steps not imported: ${d.stepsError}`), d.sales != null && L(`продаж по месяцам: ${d.sales}`, `monthly sales: ${d.sales}`), d.salesError && L(`⚠ продажи не перенесены: ${d.salesError}`, `⚠ sales not imported: ${d.salesError}`)].filter(Boolean).join(' · '))
    } catch (e) { if (!quiet) setErr(e.message) } finally { setRefreshing(false) }
  }
  useEffect(() => { if (!WS_MEM) load() }, [])
  const D = useMemo(() => (raw ? parse(raw.tabs) : null), [raw])
  // факт продаж за месяцы, которых ещё нет в таблице Workshop, — из Daily Tracking (как в месячном отчёте)
  const [daily, setDaily] = useState({})
  const curMonth = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') })()
  useEffect(() => {
    if (!D) return
    const last = D.months[D.lastIdx] || '2026-10'; const need = []
    for (let d = new Date(+last.slice(0, 4), +last.slice(5, 7), 1); ; d.setMonth(d.getMonth() + 1)) { const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); if (k > curMonth) break; need.push(k) }
    need.forEach((k) => { if (daily[k]) return; fetch('/api/monthly?month=' + k).then((r) => r.json()).then((x) => { if (x && !x.error && x.totalSales != null) setDaily((p) => ({ ...p, [k]: { sales: x.totalSales, days: x.daysWithData } })) }).catch(() => {}) })
  }, [D])

  if (loading && !D) return <div style={{ ...card, color: S.i3 }}>{T('Загружаю Growth Workshop 2027…')}</div>
  if (err && !D) return <div style={{ ...card, color: '#A71F00' }}>{T('Не удалось загрузить таблицу:')} {err} <button onClick={load} style={{ ...chipStyle(false), marginLeft: 8 }}>{T('Повторить')}</button></div>
  if (!D) return null

  // ---------- проекты из дашборда: прирост, baseline и продажи — главный источник (ручные правки в приоритете) ----------
  const STAGE_OF = { brand: 'Brand Awareness', acquisition: 'Acquisition', acquisition_additional: 'Acquisition', conversion: 'Acquisition', reactivation: 'Win-Back', retention: 'Retention' }
  const liveP = allProjects.filter((p) => !p.archived_at)
  const byWs = {}; liveP.forEach((p) => { byWs[p.id] = p }); liveP.forEach((p) => { if (p.workshop_id && !byWs[p.workshop_id]) byWs[p.workshop_id] = p })
  const dbOf = (id) => byWs[id] || null
  const dbBase = (t) => { const dp = dbOf(t.id); return dp ? (dp.baseline ?? null) : t.base }
  const dbExp = (t) => { const dp = dbOf(t.id); return dp ? effExpected(dp) : t.exp }

  // ---------- фильтры: направление, владелец, поиск ----------
  const inStage = (s) => stage === 'all' || stagesOf(s).includes(stage)
  const ownerCount = {}; D.plan.forEach((p) => String(p.owner || '').split(/,|\(|\)/).map((x) => x.trim()).filter((x) => x && x.length < 30 && !/^-/.test(x)).forEach((o) => { ownerCount[o] = (ownerCount[o] || 0) + 1 }))
  const owners = Object.keys(ownerCount).sort((a, b) => ownerCount[b] - ownerCount[a]).slice(0, 14)
  const ql = q.trim().toLowerCase()
  const selfMatch = (id) => { const p = D.byId[id]; if (!p) return !ql && owner === 'all'; const okQ = !ql || (p.id + ' ' + p.name + ' ' + p.owner).toLowerCase().includes(ql); const okO = owner === 'all' || String(p.owner || '').includes(owner); return okQ && okO }
  const matchTop = (id) => selfMatch(id) || (D.subs[id] || []).some((s) => selfMatch(s.id))
  const subsShown = (id) => selfMatch(id) ? (D.subs[id] || []) : (D.subs[id] || []).filter((s) => selfMatch(s.id))
  const filtering = !!ql || owner !== 'all'

  const weeks = (() => { const t = new Date(); t.setHours(12, 0, 0, 0); const mon = new Date(t); mon.setDate(t.getDate() - ((t.getDay() + 6) % 7)); const start = new Date(mon); start.setDate(start.getDate() - 14); const end = new Date(2027, 11, 27, 12); const w = []; for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 7 * DAY)) w.push([new Date(d), new Date(d.getTime() + 6 * DAY)]); return w })()
  const todayIdx = 2
  const stepsAt = (id, w) => (D.steps[id] || []).filter((s) => s.start <= w[1] && s.end >= w[0])
  const weekN = (s, w) => Math.max(1, Math.floor((w[0] - s.start) / (7 * DAY)) + 1)
  const noteOf = (s, w) => { const n = weekN(s, w); return n <= 10 ? s.wk[n - 1] : '' }

  const saveNote = async (s, w, text) => {
    const n = weekN(s, w); if (n > 10) { alert(T('В Timeline есть только колонки Week 1–10')); return }
    const key = s.id + '|' + s.n + '|' + n; setSaving(key)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const r = await fetch('/api/workshop', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') }, body: JSON.stringify({ id: s.id, step: s.n, week: n, text }) })
      const d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || T('Ошибка'))
      s.wk[n - 1] = text; setDrafts((p) => { const x = { ...p }; delete x[key]; return x })
      refresh(true)
    } catch (e) { alert(T('Не сохранилось: ') + e.message) } finally { setSaving('') }
  }

  const tabs = [['dash', T('Дашборд')], ['road', 'Roadmap'], ['monthly', 'Monthly Report'], ['quarter', 'Quarterly']]
  const scrollBox = (minW, extra) => ({ ...card, padding: 0, overflow: 'auto', maxHeight: 'calc(100vh - 210px)', minHeight: 320, ...extra, '--minw': minW })

  // ---------- шапка: закреплённая панель ----------
  const toolbar = <div style={{ position: 'sticky', top: 0, zIndex: 20, background: S.bg, padding: '10px 0 12px', marginBottom: 6, borderBottom: `1px solid ${S.ln}` }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 22, fontWeight: 600 }}>Workshop 2027</span>
        <span style={{ fontSize: 12, color: S.i3 }}>{T('данные таблицы на')} {raw?.fetchedAt ? new Date(raw.fetchedAt).toLocaleString(L('ru-RU','en-US'), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}{syncInfo ? ' · ' + syncInfo : ''}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T("Поиск: проект, ID, владелец")} aria-label={T("Поиск")} style={{ height: 36, width: 240, border: `1px solid ${S.ln}`, borderRadius: 10, padding: '0 12px', fontSize: 13, fontFamily: 'inherit', background: '#fff' }} />
        <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label={T("Владелец")} style={{ height: 36, border: `1px solid ${S.ln}`, borderRadius: 10, padding: '0 10px', fontSize: 13, background: '#fff', fontFamily: 'inherit' }}><option value="all">{T('Все владельцы')}</option>{owners.map((o) => <option key={o} value={o}>{o}</option>)}</select>
        <a href="https://docs.google.com/spreadsheets/d/1MtyFbfbESIxm8SRlDe6tRvQSwJ62-4Yaw8RfTa-dR4k/edit" target="_blank" rel="noreferrer" style={{ ...chipStyle(false), textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>{T('Таблица ↗')}</a>
        <button onClick={() => refresh(false)} disabled={refreshing} title={T("Перечитать таблицу и обновить карточки проектов. Только по кнопке, автоматически не обновляется. Ручные правки в дашборде не перезаписываются")} style={{ fontSize: 13, color: ACC.tx, background: ACC.bg, border: `1px solid ${ACC.bd}`, borderRadius: 10, padding: '7px 14px', cursor: refreshing ? 'wait' : 'pointer', fontWeight: 600, minHeight: 36 }}>{refreshing ? T('Обновляю из таблицы…') : T('Обновить из таблицы')}</button>
      </div>
    </div>
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: 4, background: '#fff', borderRadius: 12, padding: 4, boxShadow: S.sh }}>{tabs.map(([v, l]) => <button key={v} onClick={() => { setTab(v); setCell(null) }} style={{ fontSize: 13, border: 'none', borderRadius: 9, padding: '7px 13px', cursor: 'pointer', background: tab === v ? ACC.bg : 'transparent', color: tab === v ? ACC.tx : S.ink, fontWeight: tab === v ? 600 : 500, fontFamily: 'inherit' }}>{l}</button>)}</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{['all', ...STAGES].map((v) => <button key={v} onClick={() => setStage(v)} style={{ ...chipStyle(stage === v), padding: '5px 11px', minHeight: 30, fontSize: 12 }}>{v === 'all' ? T('Все направления') : v}</button>)}</div>
      {filtering && <button onClick={() => { setQ(''); setOwner('all') }} style={{ fontSize: 12, color: '#1761CB', background: 'none', border: 'none', cursor: 'pointer' }}>{T('Сбросить поиск и владельца')}</button>}
    </div>
  </div>

  // ---------- Дашборд: Baseline (окт 26) + Expected = цель конца 2027 ----------
  const Dash = () => {
    const mi = (k) => D.months.indexOf(k)
    const TS = D.special['TOTAL-SALES'] || []; const PS = D.special['PLAN SALES'] || []
    // факт: таблица Workshop (TOTAL-SALES), дальше — Daily Tracking; план: модель 5.0 с окт 26, раньше — план из таблицы
    const factOf = (k) => { const i = mi(k); const v = i >= 0 ? TS[i] : null; return v != null ? v : (daily[k]?.sales ?? null) }
    const planOf = (k) => MODEL50[k]?.total ?? (mi(k) >= 0 ? PS[mi(k)] : null)
    const base = factOf('2026-10')
    const planEnd = MODEL50['2027-12']?.total ?? null
    const dimOf = (k) => new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate()
    const fullMonths = D.months.concat(Object.keys(daily)).filter((k, i, a) => a.indexOf(k) === i).filter((k) => k < curMonth && factOf(k) != null).sort()
    const lastFull = fullMonths[fullMonths.length - 1]
    // «Сейчас» по проектам — последний полный месяц, за который в дашборде внесены продажи проектов
    const psMonths = projSales.filter((x) => x.sales != null).map((x) => String(x.month).slice(0, 7)).filter((k) => k < curMonth).sort()
    const lastM = psMonths[psMonths.length - 1] || D.months[D.lastIdx]
    const nowLbl = lastM
    const tops = liveP.filter((p) => (!p.parent_id || !liveP.some((x) => x.id === p.parent_id)) && isGrowthProject(p, allProjects))
    const nowOf = (p) => { const r = projSales.find((x) => x.project_id === p.id && String(x.month).slice(0, 7) === lastM); if (r && r.sales != null) return Number(r.sales); const t = D.top.find((x) => x.id === (p.workshop_id || p.id)); return t ? (t.months[D.lastIdx] ?? null) : null }
    const mkRow = (p) => { const exp = Number(effExpected(p)) || 0; const b = p.baseline ?? null; const n = nowOf(p); const gr = b != null && n != null ? n - b : null; return { p, exp, b, n, total: (b || 0) + exp, gr, done: exp > 0 && gr != null ? Math.max(0, Math.min(100, gr / exp * 100)) : 0, mism: subsMismatch(p, liveP), manual: (p.manual_fields || []).includes('expected_sales') } }
    const baseRows = tops.map(mkRow)
    const expTot = baseRows.reduce((s2, r) => s2 + r.exp, 0)
    const ql2 = ql; const ownerFirst = owner === 'all' ? '' : owner.split(' ')[0].toLowerCase()
    const matchP = (p) => (!ql2 || (p.id + ' ' + (p.workshop_id || '') + ' ' + p.name + ' ' + (p.owner || '')).toLowerCase().includes(ql2)) && (!ownerFirst || String(p.owner || '').toLowerCase().includes(ownerFirst))
    const inStageP = (p) => stage === 'all' || (STAGE_OF[catOf(p)] || 'Strategy') === stage
    const potential = base != null ? base + expTot : null
    const need = planEnd != null && base != null ? planEnd - base : null
    const cover = need > 0 ? Math.round(expTot / need * 100) : null
    const mLbl = (k) => { const [y, m] = String(k).split('-'); return MN[+m - 1] + ' ' + y.slice(2) }
    const pctD = (f, p) => (p ? Math.round((f / p - 1) * 100) : null)
    const sgn = (v) => (v > 0 ? '+' : '') + v
    // график: янв 26 – дек 27
    const chartMonths = []; for (let d = new Date(2026, 0, 1); d <= new Date(2027, 11, 1); d.setMonth(d.getMonth() + 1)) chartMonths.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'))
    const iS = chartMonths.indexOf('2026-10'), iE = chartMonths.length - 1
    const series = chartMonths.map((k, i) => ({ k, fact: factOf(k), partial: k === curMonth, plan: planOf(k), dev: factOf(k) != null && planOf(k) ? pctD(factOf(k), k === curMonth && daily[k] ? Math.round(planOf(k) * daily[k].days / dimOf(k)) : planOf(k)) : null, pot: base != null && i >= iS ? Math.round(base + (potential - base) * (i - iS) / Math.max(1, iE - iS)) : null }))
    const maxC = Math.max(1, ...series.map((x) => Math.max(x.fact || 0, x.plan || 0, x.pot || 0))) * 1.08
    // карточки
    const lf = lastFull ? { k: lastFull, f: factOf(lastFull), p: planOf(lastFull) } : null
    const cm = daily[curMonth] ? { k: curMonth, f: daily[curMonth].sales, days: daily[curMonth].days, p: planOf(curMonth) } : null
    const cmPlanToDate = cm && cm.p ? Math.round(cm.p * cm.days / dimOf(curMonth)) : null
    // таблица план/факт: окт 26 – дек 27
    const pfMonths = Object.keys(MODEL50).sort()
    const ytd = pfMonths.filter((k) => k < curMonth && factOf(k) != null).reduce((a, k) => ({ f: a.f + factOf(k), p: a.p + (planOf(k) || 0) }), { f: 0, p: 0 })
    const dirRows = PROJ_CATS.map((c) => { const rs = baseRows.filter((r) => catOf(r.p) === c.v); if (!rs.length) return null; const b = rs.reduce((x, r) => x + (r.b || 0), 0), n = rs.reduce((x, r) => x + (r.n || 0), 0), e = rs.reduce((x, r) => x + r.exp, 0), g = rs.reduce((x, r) => x + (r.gr || 0), 0); return { c, cnt: rs.length, b, n, e, g, pct: e > 0 ? Math.round(g / e * 100) : null } }).filter(Boolean)
    const allRows = baseRows.filter((r) => inStageP(r.p) && matchP(r.p))
    const statuses = Array.from(new Set(tops.map((p) => p.status).filter(Boolean)))
    const projRows = allRows.filter((r) => (!mf.st.length || mf.st.includes(r.p.status)) && (!mf.growth || (mf.growth === 'up' ? r.gr > 0 : mf.growth === 'down' ? r.gr < 0 : !r.gr)))
      .sort((a, b) => mf.sort === 'growth' ? (b.gr ?? -1e9) - (a.gr ?? -1e9) : mf.sort === 'done' ? b.done - a.done : mf.sort === 'base' ? (b.b || 0) - (a.b || 0) : b.exp - a.exp)
    const sumExp = projRows.reduce((s, r) => s + r.exp, 0), sumGr = projRows.reduce((s, r) => s + (r.gr || 0), 0)
    const hasF = mf.st.length || mf.growth || stage !== 'all' || owner !== 'all' || q
    const fsel = { height: 32, border: `1px solid ${S.ln}`, borderRadius: 9, padding: '0 8px', fontSize: 13, background: '#fff', fontFamily: 'inherit' }
    const Big = ({ l, v, sub, color }) => <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 130 }}><span style={{ fontSize: 12, color: S.i3 }}>{l}</span><span style={{ fontSize: 28, fontWeight: 600, color: color || S.ink, lineHeight: 1.15 }}>{v}</span>{sub && <span style={{ fontSize: 12, color: S.i3 }}>{sub}</span>}</div>
    const th2 = { fontSize: 11, fontWeight: 600, color: S.i3, textAlign: 'right' }
    const Kpi = ({ l, v, sub, tone }) => <div style={{ background: '#F7F8F9', borderRadius: 12, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}><span style={{ fontSize: 12, color: S.i3 }}>{l}</span><span style={{ fontSize: 26, fontWeight: 600, lineHeight: 1.15, color: tone === 'good' ? '#3B6402' : tone === 'bad' ? '#A71F00' : tone === 'plan' ? '#1761CB' : S.ink }}>{v}</span>{sub && <span style={{ fontSize: 12, color: S.i2, lineHeight: 1.4 }}>{sub}</span>}</div>
    const dcol = (d) => (d == null ? S.i3 : d >= 0 ? '#3B6402' : d >= -10 ? '#B54708' : '#A71F00')
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}><span style={{ fontSize: 16, fontWeight: 600 }}>{T('Идём ли к плану 2027')}</span><span style={{ fontSize: 12, color: S.i3 }}>{L(`План — ${MODEL_NAME} (LH Sales plan 2026–2027). Факт — таблица Workshop и Daily Tracking. Меры — проекты P-… из дашборда.`, `Plan: ${MODEL_NAME} (LH Sales plan 2026–2027). Actuals: Workshop sheet and Daily Tracking. Measures: P-… projects in the dashboard.`)}</span></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          {lf && <Kpi l={L(`Факт · ${mLbl(lf.k)}`, `Actual · ${mLbl(lf.k)}`)} v={fmt(lf.f)} tone={lf.p && lf.f >= lf.p ? 'good' : 'bad'} sub={lf.p ? L(`план ${fmt(lf.p)} · ${sgn(pctD(lf.f, lf.p))}%`, `plan ${fmt(lf.p)} · ${sgn(pctD(lf.f, lf.p))}%`) : ''} />}
          {cm && <Kpi l={L(`${mLbl(cm.k)} · идёт, ${cm.days} дн.`, `${mLbl(cm.k)} · in progress, ${cm.days} d`)} v={fmt(cm.f)} tone={cmPlanToDate && cm.f >= cmPlanToDate ? 'good' : 'bad'} sub={cmPlanToDate ? L(`план на сегодня ${fmt(cmPlanToDate)} · ${sgn(pctD(cm.f, cmPlanToDate))}% · на месяц ${fmt(cm.p)}`, `plan to date ${fmt(cmPlanToDate)} · ${sgn(pctD(cm.f, cmPlanToDate))}% · month ${fmt(cm.p)}`) : ''} />}
          <Kpi l={L(`План · дек 27 (${MODEL_NAME})`, `Plan · Dec 27 (${MODEL_NAME})`)} v={fmt(planEnd)} tone="plan" sub={need != null ? L(`нужно +${fmt(need)} в месяц к baseline окт 26 (${fmt(base)})`, `needs +${fmt(need)}/mo vs Oct 26 baseline (${fmt(base)})`) : ''} />
          <Kpi l={T('Меры покрывают план')} v={cover != null ? cover + '%' : '—'} tone={cover != null && cover >= 100 ? 'good' : 'bad'} sub={need != null ? L(`проекты дают +${fmt(expTot)} из нужных +${fmt(need)} · ${expTot >= need ? 'запас +' + fmt(expTot - need) : 'не хватает ' + fmt(need - expTot)}`, `projects add +${fmt(expTot)} of +${fmt(need)} needed · ${expTot >= need ? 'buffer +' + fmt(expTot - need) : 'short by ' + fmt(need - expTot)}`) : ''} />
        </div>
        {ytd.p > 0 && <span style={{ fontSize: 13, color: S.i2, lineHeight: 1.5 }}>{L(`С октября 2026 по модели: план ${fmt(ytd.p)}, факт ${fmt(ytd.f)} (${sgn(pctD(ytd.f, ytd.p))}%). `, `Since Oct 2026: plan ${fmt(ytd.p)}, actual ${fmt(ytd.f)} (${sgn(pctD(ytd.f, ytd.p))}%). `)}{need != null && (expTot >= need ? L(`Если проекты дадут заложенный прирост, к декабрю 2027 выходим на ${fmt(potential)} продаж в месяц — выше плана.`, `If projects deliver their expected growth, we reach ${fmt(potential)} sales/mo by Dec 2027, above plan.`) : L(`Даже если все проекты сработают, к декабрю 2027 будет ${fmt(potential)} продаж в месяц — на ${fmt(planEnd - potential)} ниже плана. Нужны новые меры или пересмотр плана.`, `Even if every project delivers, Dec 2027 lands at ${fmt(potential)}/mo, ${fmt(planEnd - potential)} below plan. New measures or a plan review are needed.`))}</span>}
      </div>

      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: 16, fontWeight: 600 }}>{T('Продажи компании: факт, план и потенциал')}</span><span style={{ display: 'flex', gap: 14, fontSize: 12, color: S.i2, flexWrap: 'wrap' }}><span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#8CC63F', marginRight: 5 }} />{T('факт')}</span><span><span style={{ display: 'inline-block', width: 12, height: 3, background: '#1761CB', marginRight: 5, verticalAlign: 'middle' }} />{L(`план (с окт 26 — ${MODEL_NAME})`, `plan (${MODEL_NAME} from Oct 26)`)}</span><span><span style={{ display: 'inline-block', width: 12, borderTop: '2px dashed #3B6402', marginRight: 5, verticalAlign: 'middle' }} />{T('потенциал мер')}</span></span></div>
        <div style={{ overflowX: 'auto' }}><div style={{ minWidth: series.length * 36 }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${series.length},minmax(30px,1fr))`, gap: 6, alignItems: 'end', height: 230 }}>
            {series.map((x) => { const d = x.fact != null && x.plan ? pctD(x.fact, x.partial && daily[x.k] ? Math.round(x.plan * daily[x.k].days / dimOf(x.k)) : x.plan) : null
              return <div key={x.k} title={L(`${mLbl(x.k)}: факт ${fmt(x.fact) || '—'}${x.partial ? ' (месяц идёт)' : ''} · план ${fmt(x.plan) || '—'} · потенциал ${fmt(x.pot) || '—'}`, `${mLbl(x.k)}: actual ${fmt(x.fact) || '—'}${x.partial ? ' (in progress)' : ''} · plan ${fmt(x.plan) || '—'} · potential ${fmt(x.pot) || '—'}`)} style={{ position: 'relative', height: 230, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }}>
                {x.pot != null && <span style={{ position: 'absolute', left: 0, right: 0, borderTop: '2px dashed #3B6402', bottom: Math.round(x.pot / maxC * 196) }} />}
                {x.plan != null && <span style={{ position: 'absolute', left: -2, right: -2, height: 3, background: '#1761CB', borderRadius: 2, bottom: Math.round(x.plan / maxC * 196) }} />}
                {x.fact != null && <span style={{ fontSize: 10, color: S.i2, marginBottom: 2, whiteSpace: 'nowrap' }}>{fmt(x.fact)}</span>}
                <span style={{ width: '100%', maxWidth: 26, height: x.fact ? Math.round(x.fact / maxC * 196) : 0, background: x.partial ? 'repeating-linear-gradient(45deg,#BFE08A,#BFE08A 4px,#D7ECB2 4px,#D7ECB2 8px)' : x.k === '2026-10' ? '#6E9B0E' : '#8CC63F', borderRadius: '5px 5px 2px 2px' }} />
              </div> })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${series.length},minmax(30px,1fr))`, gap: 6, marginTop: 6 }}>{series.map((x) => <span key={x.k} style={{ fontSize: 10, color: x.k === curMonth ? S.ink : x.k === '2026-10' ? '#3B6402' : S.i3, fontWeight: x.k.endsWith('-01') || x.k === '2026-10' || x.k === curMonth ? 600 : 400, textAlign: 'center', whiteSpace: 'nowrap' }}>{mLbl(x.k).split(' ')[0]}{x.k.endsWith('-01') ? ' ' + x.k.slice(2, 4) : ''}</span>)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${series.length},minmax(30px,1fr))`, gap: 6, marginTop: 2 }}>{series.map((x) => <span key={x.k} style={{ fontSize: 10, fontWeight: 600, color: dcol(x.dev), textAlign: 'center', whiteSpace: 'nowrap' }}>{x.dev != null ? sgn(x.dev) + '%' : ''}</span>)}</div>
        </div></div>
        <span style={{ display: 'block', marginTop: 10, fontSize: 12, color: S.i3 }}>{L(`Под месяцем — отклонение факта от плана (для текущего месяца — от плана на сегодня). Тёмный столбик — октябрь 26, точка отсчёта (baseline). Потенциал — baseline + ожидаемый прирост проектов, равномерно к дек 27.`, `Under each month: deviation from plan (for the current month, from plan to date). Dark bar: Oct 26 baseline. Potential: baseline + projects' expected growth, spread evenly to Dec 27.`)}</span>
      </div>

      <div style={{ ...card, padding: 0 }}>
        <div style={{ padding: '14px 20px 8px', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}><span style={{ fontSize: 16, fontWeight: 600 }}>{L(`План и факт по месяцам · ${MODEL_NAME}`, `Plan vs actual by month · ${MODEL_NAME}`)}</span><span style={{ fontSize: 12, color: S.i3 }}>{T('Каналы — что заложено в модели на месяц')}</span></div>
        <div className="ws-scroll" style={{ overflowX: 'auto' }}><table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 1100, fontSize: 13 }}>
          <thead><tr style={{ borderTop: `1px solid ${S.ln}`, borderBottom: `1px solid ${S.ln}` }}>{[T('Месяц'), T('План'), T('Факт'), '%', 'Δ', ...MODEL_CHANNELS.map(([, l]) => l), T('Бюджет ADS'), 'CPO Total'].map((h, i) => <th key={i} style={{ ...th2, padding: '8px 10px', textAlign: i === 0 ? 'left' : 'right', whiteSpace: 'nowrap', position: i === 0 ? 'sticky' : undefined, left: 0, background: '#fff' }}>{h}</th>)}</tr></thead>
          <tbody>{pfMonths.map((k) => { const m5 = MODEL50[k]; const f = factOf(k); const part = k === curMonth; const pp = part && daily[k] ? Math.round(m5.total * daily[k].days / dimOf(k)) : m5.total; const d = f != null ? pctD(f, pp) : null
            return <tr key={k} style={{ borderBottom: '1px solid #F1F2F4', background: part ? '#FBFDF6' : undefined }}>
              <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', fontWeight: part ? 600 : 400, position: 'sticky', left: 0, background: part ? '#FBFDF6' : '#fff' }}>{mLbl(k)}{part ? L(' · идёт', ' · now') : ''}{k === '2027-12' ? L(' · цель', ' · target') : ''}</td>
              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600, color: '#1761CB' }}>{fmt(m5.total)}</td>
              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 600 }}>{f != null ? fmt(f) : '—'}</td>
              <td style={{ padding: '8px 10px', textAlign: 'right', color: dcol(d) }}>{d != null ? (part ? L('на сегодня ', 'to date ') : '') + sgn(d) + '%' : ''}</td>
              <td style={{ padding: '8px 10px', textAlign: 'right', color: dcol(d) }}>{f != null && !part ? sgn(f - m5.total) : ''}</td>
              {MODEL_CHANNELS.map(([c]) => <td key={c} style={{ padding: '8px 10px', textAlign: 'right', color: S.i2 }}>{m5[c] ? fmt(m5[c]) : '—'}</td>)}
              <td style={{ padding: '8px 10px', textAlign: 'right', color: S.i2 }}>${fmt(m5.ads)}</td>
              <td style={{ padding: '8px 10px', textAlign: 'right', color: S.i2 }}>${fmt(m5.cpoTotal)}</td>
            </tr> })}</tbody>
        </table></div>
      </div>

      <div style={{ ...card, padding: 0, overflowX: 'auto' }}><div style={{ minWidth: 760 }}>
        <div style={{ padding: '14px 20px 6px', fontSize: 16, fontWeight: 600 }}>{T('По направлениям')}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1.8fr repeat(7,1fr)', gap: 10, padding: '8px 20px', borderBottom: `1px solid ${S.ln}` }}><span style={{ ...th2, textAlign: 'left' }}>{T('Направление')}</span>{[T('Проектов'), 'Baseline', T('Сейчас'), '+Expected', T('Цель 2027'), T('Прирост'), T('% цели')].map((h) => <span key={h} style={th2}>{h}</span>)}</div>
        {dirRows.map((r) => { const sv = STAGE_OF[r.c.v] || 'Strategy'
          return <div key={r.c.v} className="ws-row" onClick={() => setStage(stage === sv ? 'all' : sv)} title={T("Показать меры этого направления")} style={{ display: 'grid', gridTemplateColumns: '1.8fr repeat(7,1fr)', gap: 10, padding: '11px 20px', fontSize: 14, borderBottom: '1px solid #F1F2F4', alignItems: 'center', cursor: 'pointer', background: stage === sv ? '#F4FAF1' : undefined }}>
            <span style={{ fontWeight: 500 }}>{r.c.l}</span><span style={{ textAlign: 'right', color: S.i3 }}>{r.cnt}</span><span style={{ textAlign: 'right' }}>{fmt(r.b)}</span><span style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(r.n)}</span><span style={{ textAlign: 'right', color: '#3B6402' }}>+{fmt(r.e)}</span><span style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(r.b + r.e)}</span><span style={{ textAlign: 'right', color: r.g < 0 ? '#A71F00' : r.g > 0 ? '#3B6402' : S.i3 }}>{r.g > 0 ? '+' : ''}{fmt(r.g)}</span><span style={{ textAlign: 'right' }}>{r.pct == null ? '—' : r.pct + '%'}</span>
          </div> })}
        <div style={{ display: 'grid', gridTemplateColumns: '1.8fr repeat(7,1fr)', gap: 10, padding: '11px 20px', fontSize: 14, fontWeight: 600, alignItems: 'center' }}><span>{T('Итого')}</span><span style={{ textAlign: 'right', color: S.i3 }}>{baseRows.length}</span><span style={{ textAlign: 'right' }}>{fmt(dirRows.reduce((x, r) => x + r.b, 0))}</span><span style={{ textAlign: 'right' }}>{fmt(dirRows.reduce((x, r) => x + r.n, 0))}</span><span style={{ textAlign: 'right', color: '#3B6402' }}>+{fmt(expTot)}</span><span style={{ textAlign: 'right' }}>{fmt(dirRows.reduce((x, r) => x + r.b, 0) + expTot)}</span><span style={{ textAlign: 'right' }}>{fmt(dirRows.reduce((x, r) => x + r.g, 0))}</span><span /></div>
        <div style={{ padding: '0 20px 12px', fontSize: 12, color: S.i3 }}>{T('Направления и цифры — по проектам 2027 года (ID P-…) верхнего уровня из дашборда. Baseline и «Сейчас» — суммы по проектам, где они заполнены.')}</div>
      </div></div>

      <div style={{ ...card, padding: 0 }}>
        <div style={{ padding: '14px 20px 6px', display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: 16, fontWeight: 600 }}>{T('По мерам (проектам)')}</span><span style={{ fontSize: 12, color: S.i3 }}>{T('Показано')} {projRows.length} {T('из')} {baseRows.length} {T('· ожидаемый вклад +')}{fmt(sumExp)} {T('· фактический прирост')} {sumGr > 0 ? '+' : ''}{fmt(sumGr)} {T('· Сейчас =')} {mLbl(nowLbl)}</span></div>
        <div style={{ padding: '4px 20px 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', borderBottom: `1px solid ${S.ln}` }}>
          <span style={{ fontSize: 12, color: S.i3 }}>{T('Статус:')}</span>{statuses.map((s) => { const on = mf.st.includes(s); return <button key={s} onClick={() => setMf({ ...mf, st: on ? mf.st.filter((x) => x !== s) : [...mf.st, s] })} style={{ ...chipStyle(on), height: 30, fontSize: 12 }}>{PROJ_ST[s]?.l || s}</button> })}
          <select value={mf.growth} onChange={(e) => setMf({ ...mf, growth: e.target.value })} aria-label={T("Прирост")} style={fsel}><option value="">{T('Любой прирост')}</option><option value="up">{T('Растут')}</option><option value="down">{T('Падают')}</option><option value="zero">{T('Без изменений')}</option></select>
          <select value={mf.sort} onChange={(e) => setMf({ ...mf, sort: e.target.value })} aria-label={T("Сортировка")} style={fsel}><option value="exp">{T('По ожидаемому вкладу')}</option><option value="growth">{T('По приросту')}</option><option value="done">{T('По выполнению')}</option><option value="base">{T('По baseline')}</option></select>
          {hasF && <button onClick={() => { setMf({ st: [], growth: '', sort: mf.sort }); setStage('all'); setOwner('all'); setQ('') }} style={{ height: 32, border: 'none', background: 'none', color: '#1761CB', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{T('Сбросить фильтры')}</button>}
          <span style={{ fontSize: 12, color: S.i3, marginLeft: 'auto' }}>{T('Направление, владелец и поиск — фильтры вверху страницы')}</span>
        </div>
        <div className="ws-scroll" style={{ overflow: 'auto', maxHeight: 'calc(100vh - 220px)' }}><div style={{ minWidth: 820 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '70px minmax(260px,3fr) repeat(5,1fr) 1.4fr', gap: 10, padding: '8px 20px', borderBottom: `1px solid ${S.ln}`, position: 'sticky', top: 0, background: '#fff', zIndex: 2 }}><span style={{ ...th2, textAlign: 'left' }}>ID</span><span style={{ ...th2, textAlign: 'left' }}>{T('Мера')}</span>{['Baseline', T('Сейчас'), '+Expected', T('Цель 2027'), T('Прирост')].map((h) => <span key={h} style={th2}>{h}</span>)}<span style={{ ...th2, textAlign: 'left' }}>{T('Выполнение')}</span></div>
          {projRows.length === 0 && <div style={{ padding: 20, fontSize: 14, color: S.i3 }}>{T('Ничего не найдено — измени фильтры.')}</div>}
          {projRows.map(({ p, exp, b, n, total, gr, done, mism, manual }) => {
            return <div key={p.id} className="ws-row" onClick={() => onOpen(p.id)} title={T('Открыть проект: здесь можно поменять «Было» и «Доп. продажи в месяц»')} style={{ display: 'grid', gridTemplateColumns: '70px minmax(260px,3fr) repeat(5,1fr) 1.4fr', gap: 10, padding: '10px 20px', fontSize: 13, borderBottom: '1px solid #F1F2F4', alignItems: 'center', cursor: 'pointer' }}>
              <span style={{ fontSize: 12, color: S.i3 }}>{p.id}</span><span style={{ lineHeight: 1.35 }}>{p.name}<span style={{ display: 'block', fontSize: 11, color: S.i3 }}>{(PROJ_CATS.find((c) => c.v === catOf(p)) || {}).l} · {PROJ_ST[p.status]?.l || p.status}{p.owner ? ' · ' + p.owner : ''}</span></span>
              <span style={{ textAlign: 'right' }}>{fmt(b)}</span><span style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(n)}</span><span style={{ textAlign: 'right', color: '#3B6402' }} title={[manual ? T('Изменено вручную в дашборде') : '', mism != null ? L(`Подпроекты в сумме +${mism} — не совпадает`, `Subprojects add up to +${mism}, doesn't match`) : ''].filter(Boolean).join(' · ')}>{exp ? '+' + fmt(exp) : '—'}{manual ? ' ✎' : ''}{mism != null && <span style={{ display: 'block', fontSize: 10, color: '#B54708' }}>{L(`подпр. +${mism}`, `subs +${mism}`)}</span>}</span><span style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(total)}</span>
              <span style={{ textAlign: 'right', color: gr == null ? S.i3 : gr < 0 ? '#A71F00' : '#3B6402' }}>{gr == null ? '—' : (gr > 0 ? '+' : '') + fmt(gr)}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{exp > 0 ? <><span style={{ flex: 1, height: 6, background: '#EEF0F2', borderRadius: 3 }}><span style={{ display: 'block', height: 6, width: done + '%', background: '#8CC63F', borderRadius: 3 }} /></span><span style={{ fontSize: 11, color: S.i2, width: 34, textAlign: 'right' }}>{Math.round(done)}%</span></> : <span style={{ fontSize: 11, color: S.i3 }}>{T('без плана прироста')}</span>}</span>
            </div> })}
        </div></div>
      </div>
    </div>
  }

  // ---------- Roadmap ----------
  const LW = 320; const CW = 22
  const Road = () => {
    const cellsFor = (id, isParent) => weeks.map((w, wi) => {
      let text = '', status = null, hasNote = false
      const own = stepsAt(id, w)
      if (isParent) {
        const act = (D.subs[id] || []).filter((s) => stepsAt(s.id, w).length)
        const all = act.map((s) => stepsAt(s.id, w)[0]).concat(own)
        if (all.length) { status = all.sort((a, b) => st(b.status).w - st(a.status).w)[0].status; text = act.length ? '▸' + act.length : own[0].n }
        hasNote = (D.subs[id] || []).some((s) => stepsAt(s.id, w).some((x) => noteOf(x, w))) || own.some((x) => noteOf(x, w))
      } else if (own.length) { const s = own[own.length - 1]; status = s.status; text = s.n; hasNote = own.some((x) => noteOf(x, w)) }
      return { text, status, hasNote, wi }
    })
    const spanOf = (id, isParent) => { const ids = isParent ? (D.subs[id] || []).map((s) => s.id).concat([id]) : [id]; const ds = []; ids.forEach((k) => (D.steps[k] || []).forEach((s) => { ds.push(s.start); ds.push(s.end) })); if (!ds.length) return null; ds.sort((a, b) => a - b); return [ds[0], ds[ds.length - 1]] }
    const Row = ({ id, label, sub, isParent, cnt }) => {
      const cs = cellsFor(id, isParent); const sp = spanOf(id, isParent); const bg = sub ? '#FBFBFC' : '#fff'
      return <div className="ws-row" style={{ display: 'flex', borderBottom: '1px solid #F1F2F4', background: bg, width: LW + weeks.length * CW }}>
        <div className="ws-lbl" style={{ width: LW, flexShrink: 0, display: 'flex', gap: 8, alignItems: 'center', padding: sub ? '3px 10px 3px 40px' : '3px 10px', boxSizing: 'border-box', minWidth: 0, position: 'sticky', left: 0, background: bg, zIndex: 2, borderRight: `1px solid ${S.ln}` }}>
          {isParent && <button onClick={() => setOpen({ ...open, [id]: !open[id] })} aria-label={open[id] ? T('Свернуть подпроекты') : T('Раскрыть подпроекты')} style={{ width: 22, height: 22, flexShrink: 0, borderRadius: 6, border: `1px solid ${S.ln}`, background: '#fff', cursor: 'pointer', padding: 0, fontSize: 12, color: S.i2 }}>{open[id] ? '−' : '+'}</button>}
          <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontSize: 12, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={label}><span style={{ color: S.i3 }}>{id}</span> {label}{isParent && <span style={{ color: S.i3 }}> · {cnt} {T('подпр.')}</span>}</span>
            <span style={{ fontSize: 10, color: S.i3 }}>{sp ? dmy(sp[0]) + ' – ' + dmy(sp[1]) : T('без дат')}{D.byId[id]?.owner ? ' · ' + D.byId[id].owner : ''}</span>
          </span>
        </div>
        {cs.map((c) => { const sel = cell && cell.id === id && cell.wi === c.wi; const s = c.status != null ? st(c.status) : null
          return <button key={c.wi} className="ws-cell" onClick={() => setCell(c.status != null || c.hasNote ? { id, wi: c.wi, isParent, label } : null)} title={c.status != null ? L(`${label} · ${dm(weeks[c.wi][0])} · ${c.status || T('без статуса')}`, `${label} · ${dm(weeks[c.wi][0])} · ${c.status || T('без статуса')}`) : ''} style={{ position: 'relative', width: CW, height: 26, margin: '3px 0', flexShrink: 0, border: 'none', borderLeft: '1px solid #fff', padding: 0, fontSize: 10, fontWeight: 600, cursor: c.status != null ? 'pointer' : 'default', background: s ? s.bg : (c.wi === todayIdx ? '#FFF1EE' : 'transparent'), color: s ? s.tx : '#B7BCC2', outline: sel ? '2px solid #121416' : 'none', outlineOffset: -2, boxShadow: c.wi === todayIdx ? 'inset 0 0 0 1px #DD2A02' : 'none' }}>{c.text}{c.hasNote && <span style={{ position: 'absolute', top: 2, right: 2, width: 5, height: 5, borderRadius: '50%', background: '#A71F00' }} />}</button> })}
      </div>
    }
    const first = (t) => { const sp = spanOf(t.id, !!D.subs[t.id]); return sp ? sp[0].getTime() : Infinity }
    const groups = ['Brand Awareness', 'Acquisition', 'Retention', 'Strategy'].map((g) => [g, D.top.filter((t) => stagesOf(t.stage)[0] === g && inStage(t.stage) && matchTop(t.id) && (!hideNoDates || spanOf(t.id, !!D.subs[t.id]))).sort((a, b) => first(a) - first(b))]).filter(([, it]) => it.length)
    const parents = groups.flatMap(([, it]) => it).filter((t) => D.subs[t.id]).map((t) => t.id)
    const allOpen = parents.length && parents.every((id) => open[id])
    const W = LW + weeks.length * CW
    return <>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <span onClick={() => setHideNoDates(!hideNoDates)} style={toggleStyle()}><Box on={hideNoDates} />{T('Скрыть проекты без дат')}</span>
        <button onClick={() => { const o = {}; parents.forEach((id) => { o[id] = !allOpen }); setOpen({ ...open, ...o }) }} style={{ ...chipStyle(false), padding: '5px 11px', minHeight: 30, fontSize: 12 }}>{allOpen ? T('Свернуть все подпроекты') : T('Раскрыть все подпроекты')}</button>
        <span style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12, color: S.i2, marginLeft: 'auto' }}>{['In progress', 'Planned', 'Wait', 'At risk', ''].map((k) => <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 14, height: 10, borderRadius: 3, background: st(k).bg }} />{k || T('без статуса')}</span>)}<span>{T('· ▸N — подпроектов в работе ·')} <span style={{ color: '#A71F00' }}>●</span> {T('комментарий')}</span></span>
      </div>
      <div className="ws-scroll" style={scrollBox(W)}>
        <div style={{ width: W, position: 'relative' }}>
          <div style={{ display: 'flex', position: 'sticky', top: 0, zIndex: 5, background: '#fff', borderBottom: `1px solid ${S.ln}`, width: W }}>
            <span style={{ width: LW, flexShrink: 0, padding: '8px 10px', ...th, position: 'sticky', left: 0, background: '#fff', zIndex: 6, borderRight: `1px solid ${S.ln}`, boxSizing: 'border-box' }}>{T('Проект · сроки · владелец')}</span>
            <div>
              <div style={{ display: 'flex' }}>{weeks.map((w, i) => { const f = i === 0 || w[0].getMonth() !== weeks[i - 1][0].getMonth(); return <span key={i} style={{ width: CW, flexShrink: 0, fontSize: 10, fontWeight: 600, color: S.i2, whiteSpace: 'nowrap', overflow: 'visible', paddingTop: 6, paddingLeft: 2, borderLeft: `1px solid ${f ? '#C9CDD2' : 'transparent'}`, boxSizing: 'border-box' }}>{f ? MS[w[0].getMonth()] + ' ' + String(w[0].getFullYear()).slice(2) : ''}</span> })}</div>
              <div style={{ display: 'flex' }}>{weeks.map((w, i) => <span key={i} style={{ width: CW, flexShrink: 0, fontSize: 9, textAlign: 'center', padding: '3px 0 6px', ...(i === todayIdx ? { background: '#DD2A02', color: '#fff', fontWeight: 600, borderRadius: '4px 4px 0 0' } : { color: S.i3 }) }}>{String(w[0].getDate()).padStart(2, '0')}</span>)}</div>
            </div>
          </div>
          {groups.length === 0 && <div style={{ padding: 24, color: S.i3, fontSize: 14, position: 'sticky', left: 0 }}>{T('Ничего не найдено. Сбросьте поиск или фильтры.')}</div>}
          {groups.map(([g, items]) => { const closed = !!closedGroups[g]
            return <div key={g}>
              <button onClick={() => setClosedGroups({ ...closedGroups, [g]: !closed })} style={{ display: 'block', width: W, textAlign: 'left', border: 'none', borderBottom: `1px solid ${S.ln}`, background: ACC.soft, cursor: 'pointer', padding: 0, position: 'sticky', top: 46, zIndex: 4 }}>
                <span style={{ position: 'sticky', left: 0, display: 'inline-block', padding: '8px 10px', fontSize: 13, fontWeight: 600, color: '#3B6402' }}>{closed ? '▸' : '▾'} {g} · {items.length}</span>
              </button>
              {!closed && items.map((t) => { const isP = !!D.subs[t.id]; const subs = isP ? subsShown(t.id) : []; const show = isP && (open[t.id] || (filtering && subs.length))
                return <div key={t.id}>{Row({ id: t.id, label: t.name, isParent: isP, cnt: (D.subs[t.id] || []).length })}{show && subs.map((s) => <Fragment key={s.id}>{Row({ id: s.id, label: s.name, sub: true })}</Fragment>)}</div> })}
            </div> })}
        </div>
      </div>
    </>
  }

  // ---------- выезжающая панель недели ----------
  const Drawer = () => {
    if (!cell) return null
    const w = weeks[cell.wi]
    const list = cell.isParent ? (D.subs[cell.id] || []).flatMap((s) => stepsAt(s.id, w).map((x) => ({ ...x, who: s.id + ' · ' + s.name }))).concat(stepsAt(cell.id, w)) : stepsAt(cell.id, w)
    return <>
      <div onClick={() => setCell(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(18,20,22,.18)', zIndex: 1000 }} />
      <aside role="dialog" aria-label={T("Неделя проекта")} style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(460px, 100vw)', background: '#fff', zIndex: 1001, boxShadow: '-8px 0 32px rgba(18,20,22,.14)', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '18px 20px', borderBottom: `1px solid ${S.ln}`, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, color: S.i3 }}>{T('Неделя')} {dm(w[0])} – {dmy(w[1])}</div>
            <div style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.3 }}>{cell.id} · {cell.label}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button onClick={() => setCell({ ...cell, wi: Math.max(0, cell.wi - 1) })} aria-label={T("Предыдущая неделя")} style={{ width: 34, height: 34, borderRadius: 9, border: `1px solid ${S.ln}`, background: '#fff', cursor: 'pointer' }}>‹</button>
            <button onClick={() => setCell({ ...cell, wi: Math.min(weeks.length - 1, cell.wi + 1) })} aria-label={T("Следующая неделя")} style={{ width: 34, height: 34, borderRadius: 9, border: `1px solid ${S.ln}`, background: '#fff', cursor: 'pointer' }}>›</button>
            <button onClick={() => setCell(null)} aria-label={T("Закрыть")} style={{ width: 34, height: 34, borderRadius: 9, border: `1px solid ${S.ln}`, background: '#fff', cursor: 'pointer' }}>✕</button>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {list.length === 0 && <span style={{ fontSize: 13, color: S.i3 }}>{T('На этой неделе этапов нет.')}</span>}
          {list.map((s, i) => { const n = weekN(s, w); const key = s.id + '|' + s.n + '|' + n; const val = drafts[key] ?? (n <= 10 ? s.wk[n - 1] : ''); const changed = drafts[key] != null && drafts[key] !== (s.wk[n - 1] || '')
            return <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 14, borderBottom: '1px solid #F1F2F4' }}>
              {s.who && <span style={{ fontSize: 12, color: S.i3 }}>{s.who}</span>}
              <span style={{ fontSize: 14, fontWeight: 600 }}>{T('Этап')} {s.n}: {s.name}</span>
              <span style={{ fontSize: 12, color: S.i2 }}><span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 3, background: st(s.status).bg, marginRight: 6 }} />{s.status || T('без статуса')} · {dmy(s.start)} – {dmy(s.end)} {T('· неделя')} {n} {T('этапа')}</span>
              {s.note && <span style={{ fontSize: 12, color: S.i2 }}>{T('Заметка:')} {s.note}</span>}
              {n > 10 ? <span style={{ fontSize: 12, color: S.i3 }}>{T('Комментарии хранятся в Week 1–10, эта неделя —')} {n}{T('-я.')}</span> : ce ? <>
                <textarea value={val || ''} onChange={(e) => setDrafts({ ...drafts, [key]: e.target.value })} placeholder={L(`Комментарий к неделе ${n}: что сделано, что мешает`, `Comment for week ${n}: what was done, what's blocking`)} rows={3} style={{ border: `1px solid ${S.ln}`, borderRadius: 10, padding: 10, fontSize: 13, resize: 'vertical', fontFamily: 'inherit' }} />
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><button disabled={!changed || saving === key} onClick={() => saveNote(s, w, val || '')} style={{ fontSize: 13, fontWeight: 600, border: `1px solid ${changed ? ACC.bd : S.ln}`, background: changed ? ACC.bg : '#F7F8F9', color: changed ? ACC.tx : S.i3, borderRadius: 9, padding: '7px 14px', cursor: changed ? 'pointer' : 'default' }}>{saving === key ? T('Сохраняю…') : T('Сохранить в таблицу')}</button><span style={{ fontSize: 11, color: S.i3 }}>→ Timeline, Week {n}</span></div>
              </> : <span style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{val || '—'}</span>}
            </div> })}
        </div>
      </aside>
    </>
  }

  // ---------- таблицы с закреплёнными колонками ----------
  const med3 = (a) => [...a].sort((x, y) => x - y)[1]
  const cellBg = (v, prev, invert) => v == null || prev == null || v === prev ? 'transparent' : ((invert ? v < prev : v > prev) ? '#E4F2C8' : '#FFE1DA')
  const stickyCol = (left, bg, extra) => ({ position: 'sticky', left, background: bg, zIndex: 2, ...extra })
  const Grid = ({ cols, head, totals, rows, minW }) => {
    // cols: [{w, sticky?, align?}], head: [labels], totals/rows: [{cells, bg, bold, color}]
    const tpl = cols.map((c) => c.w + 'px').join(' ')
    let acc = 0; const lefts = cols.map((c) => { const l = acc; if (c.sticky) acc += c.w; return c.sticky ? l : null })
    const R = (r, i, extraStyle) => <div key={i} className="ws-row" style={{ display: 'grid', gridTemplateColumns: tpl, alignItems: 'center', borderBottom: '1px solid #F1F2F4', fontSize: 12, background: r.bg || '#fff', fontWeight: r.bold ? 600 : 400, color: r.color || S.ink, ...extraStyle }}>
      {r.cells.map((c, k) => <span key={k} className={cols[k].sticky ? 'ws-lbl' : ''} style={{ padding: '8px 6px', textAlign: cols[k].align || 'left', ...(lefts[k] != null ? stickyCol(lefts[k], r.bg || '#fff', k === cols.filter((x) => x.sticky).length - 1 ? { borderRight: `1px solid ${S.ln}` } : {}) : {}), ...(c && c.style) }}>{c && typeof c === 'object' && !Array.isArray(c) && !c.$$typeof ? (c.v ?? '') : c}</span>)}
    </div>
    return <div className="ws-scroll" style={scrollBox(minW)}><div style={{ width: cols.reduce((a, c) => a + c.w, 0) }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 3, boxShadow: `0 1px 0 ${S.ln}` }}>
        {R({ cells: head.map((h) => ({ v: h, style: { fontSize: 11, fontWeight: 600, color: S.i3 } })), bg: '#fff' }, 'h')}
        {totals.map((t, i) => R(t, 't' + i))}
      </div>
      {rows.length === 0 && <div style={{ padding: 24, color: S.i3, fontSize: 14 }}>{T('Ничего не найдено.')}</div>}
      {rows.map((r, i) => R(r, i))}
    </div></div>
  }
  const moneyCell = (v) => v == null ? '' : '$' + fmt(v)
  const tableOpts = <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
    <span onClick={() => setDetails(!details)} style={toggleStyle()}><Box on={details} />{T('Показать Status, Stage, Type, Baseline, Expected')}</span>
    <span onClick={() => setHideEmpty(!hideEmpty)} style={toggleStyle()}><Box on={hideEmpty} />{T('Скрыть проекты без продаж')}</span>
  </div>
  const metaCols = (t) => details ? [{ v: t.status, style: { fontSize: 11, fontWeight: 600, color: t.status === 'In progress' ? '#8A3500' : t.status === 'Planned' ? '#1761CB' : S.i2 } }, { v: t.stage, style: { color: S.i2 } }, { v: t.type, style: { color: S.i2 } }, { v: t.prio, style: { color: S.i2 } }, { v: fmt(t.id ? dbBase(t) : null) }, { v: fmt(t.id ? dbExp(t) : null), style: { color: '#3B6402', fontWeight: 600 } }] : []
  const metaDefs = details ? [{ w: 92 }, { w: 120 }, { w: 70 }, { w: 44, align: 'right' }, { w: 64, align: 'right' }, { w: 70, align: 'right' }] : []
  const metaHead = details ? ['Status', 'Stage', 'Type', 'Prio', 'Baseline', 'Expected'] : []
  const topRows = D.top.filter((t) => inStage(t.stage) && matchTop(t.id))

  const Monthly = () => {
    const off = Math.max(0, D.months.indexOf(year + '-01'))
    const cells = (arr, invert, money) => Array.from({ length: 12 }, (_, i) => { const gi = off + i; const v = arr?.[gi]; let bg = 'transparent'
      if (v != null && gi >= 3 && arr[gi - 1] != null && arr[gi - 2] != null && arr[gi - 3] != null && !(v === 0 && med3([arr[gi - 1], arr[gi - 2], arr[gi - 3]]) === 0)) bg = cellBg(v, med3([arr[gi - 1], arr[gi - 2], arr[gi - 3]]), invert)
      return { v: v == null ? '' : money ? moneyCell(v) : fmt(v), style: { background: bg, borderRadius: 5 } } })
    const rows = topRows.filter((t) => !hideEmpty || (t.months.slice(off, off + 12).some((v) => v))).map((t) => ({ cells: [{ v: t.id, style: { color: S.i2 } }, { v: t.name, style: { lineHeight: 1.3 } }, ...metaCols(t), { v: fmt(t.total), style: { fontWeight: 600 } }, ...cells(t.months)] }))
    const lbl = (l) => [{ v: '' }, { v: l }, ...metaCols({}).map(() => ''), '']
    return <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>{tableOpts}<div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10 }}><span style={{ fontSize: 12, color: S.i3 }}>{T('Зелёный — лучше медианы 3 прошлых месяцев, красный — хуже')}</span>{['2026', '2027'].map((y) => <button key={y} onClick={() => setYear(y)} style={{ ...chipStyle(year === y), padding: '5px 11px', minHeight: 30, fontSize: 12 }}>{y}</button>)}</div></div>
      {Grid({ minW: 0,
        cols: [{ w: 60, sticky: true }, { w: 280, sticky: true }, ...metaDefs, { w: 62, align: 'right' }, ...Array.from({ length: 12 }, () => ({ w: 60, align: 'right' }))],
        head: ['ID', T('Проект'), ...metaHead, 'Total', ...MN.map((m) => m + ' ' + year.slice(2))],
        totals: [
          { cells: [...lbl('TOTAL-SALES'), ...cells(D.special['TOTAL-SALES'])], bg: ACC.soft, bold: true },
          { cells: [...lbl('TOTAL-CPO'), ...cells(D.special['TOTAL-CPO'], true, true)], bg: ACC.soft, bold: true },
          { cells: [...lbl('PLAN SALES'), ...Array.from({ length: 12 }, (_, i) => fmt(D.special['PLAN SALES']?.[off + i]))], bg: '#F4F8FE', color: '#1761CB' },
          { cells: [...lbl('PLAN CPO'), ...Array.from({ length: 12 }, (_, i) => moneyCell(D.special['PLAN CPO']?.[off + i]))], bg: '#F4F8FE', color: '#1761CB' },
        ], rows })}
    </>
  }
  const Quarter = () => {
    const qs = []; for (let y = 0; y * 12 < D.months.length; y++) for (let k = 0; k < 4; k++) qs.push([D.months[y * 12]?.slice(0, 4) + '-Q' + (k + 1), y * 12 + k * 3])
    const sum = (a, s) => { const p = [a?.[s], a?.[s + 1], a?.[s + 2]].filter((v) => v != null); return p.length ? p.reduce((x, y) => x + y, 0) : null }
    const tS = D.special['TOTAL-SALES'] || []; const tC = D.special['TOTAL-CPO'] || []
    const wcpo = (s) => { let a = 0, w = 0; for (let i = s; i < s + 3; i++) if (tS[i] != null && tC[i] != null) { a += tS[i] * tC[i]; w += tS[i] } return w ? a / w : null }
    const lastQ = Math.floor(D.lastIdx / 3)
    const qc = (vals, invert, money) => vals.map((v, i) => ({ v: v == null ? '' : money ? moneyCell(v) : fmt(v), style: { borderRadius: 5, background: i > 0 && i < lastQ && v ? cellBg(v, vals[i - 1], invert) : 'transparent' } }))
    const rows = topRows.filter((t) => !hideEmpty || t.months.some((v) => v)).map((t) => ({ cells: [{ v: t.id, style: { color: S.i2 } }, { v: t.name, style: { lineHeight: 1.3 } }, ...metaCols(t), ...qc(qs.map(([, s]) => sum(t.months, s)))] }))
    const lbl = (l) => [{ v: '' }, { v: l }, ...metaCols({}).map(() => '')]
    return <>
      {tableOpts}
      {Grid({ minW: 0,
        cols: [{ w: 60, sticky: true }, { w: 280, sticky: true }, ...metaDefs, ...qs.map(() => ({ w: 76, align: 'right' }))],
        head: ['ID', T('Проект'), ...metaHead, ...qs.map(([l]) => l)],
        totals: [{ cells: [...lbl('TOTAL-SALES'), ...qc(qs.map(([, s]) => sum(tS, s)))], bg: ACC.soft, bold: true }, { cells: [...lbl('TOTAL-CPO'), ...qc(qs.map(([, s]) => wcpo(s)), true, true)], bg: ACC.soft, bold: true }],
        rows })}
    </>
  }

  return <>
    <style>{CSS}</style>
    {toolbar}
    {err && <div style={{ fontSize: 13, color: '#A71F00', margin: '8px 0' }}>{err}</div>}
    <div style={{ marginTop: 10 }}>
      {tab === 'dash' && Dash()}
      {tab === 'road' && Road()}
      {tab === 'monthly' && Monthly()}
      {tab === 'quarter' && Quarter()}
    </div>
    {Drawer()}
  </>
}
