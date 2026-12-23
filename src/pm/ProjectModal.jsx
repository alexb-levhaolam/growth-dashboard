import { useState } from 'react'
import { T, L } from './i18n'
import { supabase } from '../lib/supabase'
import Gantt, { ganttStart } from './Gantt'
import { SalesTab } from './ProjectSales'
import { isMe, subsExpectedSum, subsMismatch, monday, C, PST, SST, HEALTH, DIR_COLORS, PROJ_CATS, catOf, dirLabel, iso, parse, addDays, weekLabel, dm, recentWeeks, Avatar, Pill, Dot, btn, input, label, Modal, HealthPick, PhotoAttach, Chips, saveReport } from './pmlib'

// ═══ КАРТОЧКА ПРОЕКТА: отчёты по неделям · план и этапы · детали ═══
export default function ProjectModal({ project: p, allProjects, steps, comments, profile, ce, people, onClose, onOpen, onNewSub, reload, initialTab, sales }) {
  const [tab, setTab] = useState(initialTab || 'reports')
  const [se, setSe] = useState(null)
  const subs = allProjects.filter((x) => x.parent_id === p.id && !x.archived_at)
  const parent = p.parent_id ? allProjects.find((x) => x.id === p.parent_id) : null
  const mySteps = steps.filter((s) => s.project_id === p.id).sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))
  const fam = [p, ...subs]
  const famComments = comments.filter((c) => fam.some((x) => x.id === c.project_id)).sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))
  const st = PST[p.status] || PST.wait

  // поля проекта; для проектов из Workshop отмечаем ручную правку, чтобы ночная синхронизация её не перезаписала
  const SYNCED = ['name', 'owner', 'category', 'parent_id', 'last_update', 'expected_sales', 'status', 'baseline', 'description']
  const upProj = async (patch) => {
    const extra = p.workshop_id ? { manual_fields: Array.from(new Set([...(p.manual_fields || []), ...Object.keys(patch).filter((k) => SYNCED.includes(k))])) } : {}
    const { error } = await supabase.from('projects').update({ ...patch, ...extra }).eq('id', p.id)
    if (error) alert(T('Ошибка: ') + error.message); else reload()
  }

  const tabs = [['reports', T('Отчёты по неделям') + (famComments.length ? ' · ' + famComments.length : '')], ['plan', T('План и этапы') + (mySteps.length ? ' · ' + mySteps.length : '')], ['sales', T('Продажи')], ['info', T('Детали')]]
  return <>
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.34)', zIndex: 1000 }} />
    <div role="dialog" aria-label={p.name} style={{ position: 'fixed', top: 28, bottom: 28, left: '50%', transform: 'translateX(-50%)', width: 'min(1120px, 96vw)', background: '#fff', borderRadius: 20, zIndex: 1001, boxShadow: '0 24px 64px rgba(16,24,40,.22)', display: 'flex', flexDirection: 'column', overflow: 'hidden', color: C.ink }}>
      <div style={{ padding: '22px 28px 0', display: 'flex', flexDirection: 'column', gap: 14, borderBottom: `1px solid ${C.line}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, color: C.ink3 }}>
              <span style={{ fontWeight: 600, color: C.ink, background: '#F1F3F5', borderRadius: 6, padding: '2px 8px' }}>{p.id}</span>
              {parent && <button onClick={() => onOpen(parent.id)} style={{ background: 'none', border: 'none', padding: 0, color: C.blue, cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>{T('подпроект')} {parent.id} · {parent.name}</button>}
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Dot color={DIR_COLORS[catOf(p)]} />{dirLabel(p)}</span>
              {p.workshop_id && <span style={{ fontSize: 11, color: C.ink4 }}>{T('· из Workshop')}</span>}
            </div>
            {ce ? <input key={p.id + p.name} defaultValue={p.name} aria-label={T('Название')} title={T('Нажми, чтобы изменить название')} onBlur={(e) => { e.target.style.borderColor = 'transparent'; e.target.style.background = 'transparent'; const v = e.target.value.trim(); if (v && v !== p.name) upProj({ name: v }); else e.target.value = p.name }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur() }}
              style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.25, border: '1px solid transparent', borderRadius: 8, padding: '2px 6px', margin: '0 0 0 -7px', background: 'transparent', color: C.ink, fontFamily: 'inherit', width: '100%' }} onFocus={(e) => { e.target.style.borderColor = '#B9DE73'; e.target.style.background = '#fff' }} />
              : <span style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.25 }}>{p.name}</span>}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexShrink: 0 }}>
            {ce ? <select value={PST[p.status] ? p.status : 'wait'} aria-label={T('Статус проекта')} title={T('Статус проекта — нажми, чтобы изменить')}
                onChange={(e) => { const v = e.target.value; const patch = { status: v }; if (v === 'done' && !p.date_done) patch.date_done = new Date().toISOString().slice(0, 10); if (v === 'progress' && !p.date_start) patch.date_start = new Date().toISOString().slice(0, 10); upProj(patch) }}
                style={{ height: 32, border: 'none', borderRadius: 999, padding: '0 28px 0 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', backgroundColor: st[1], color: st[2], appearance: 'none', WebkitAppearance: 'none', backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23666' fill='none' stroke-width='1.5'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 11px center' }}>
                {Object.entries(PST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
              </select> : <Pill cfg={st} />}
            <OwnerPicker p={p} isA={profile.role === 'admin'} people={people} steps={steps} upProj={upProj} reload={reload} />
            <button onClick={onClose} aria-label={T("Закрыть")} style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${C.line}`, background: '#fff', cursor: 'pointer', fontSize: 15 }}>✕</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 2 }}>{tabs.map(([v, l]) => <button key={v} onClick={() => setTab(v)} style={{ height: 42, border: 'none', background: 'none', padding: '0 14px', fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', borderBottom: `2px solid ${tab === v ? C.dark : 'transparent'}`, color: tab === v ? C.ink : C.ink3, fontWeight: tab === v ? 600 : 500 }}>{l}</button>)}</div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '22px 28px' }}>
        {tab === 'reports' && <Reports p={p} fam={fam} famComments={famComments} steps={steps} profile={profile} ce={ce} reload={reload} onOpen={onOpen} />}
        {tab === 'plan' && <Plan p={p} mySteps={mySteps} subs={subs} steps={steps} comments={comments} ce={ce} onEdit={setSe} onOpen={onOpen} onNewSub={onNewSub} reload={reload} />}
        {tab === 'sales' && <SalesTab p={p} sales={sales || []} isA={profile.role === 'admin'} reload={reload} allProjects={allProjects} />}
        {tab === 'info' && <Info p={p} subs={subs} steps={steps} ce={ce} isA={profile.role === 'admin'} people={people} upProj={upProj} onOpen={onOpen} allProjects={allProjects} comments={comments} onClose={onClose} reload={reload} />}
      </div>
    </div>
    {se && <StepEditor init={se} people={people} onClose={() => setSe(null)} reload={reload} />}
  </>
}

// ─── отчёты по неделям ───
function Reports({ p, fam, famComments, profile, ce, reload, onOpen }) {
  const weeks = recentWeeks(3)
  const mineFor = (ws) => famComments.find((c) => c.project_id === p.id && c.week_start === ws && c.author === profile.name && c.source !== 'sheet')
  const fromC = (c) => ({ text: c?.full_text || '', link: c?.link || '', clickup: c?.clickup_url || '', images: c?.images || [], health: c?.health || 'green' })
  const [wk, setWk] = useState(weeks[0]); const [f, setF] = useState(fromC(mineFor(weeks[0]))); const [busy, setBusy] = useState(false); const [ok, setOk] = useState(false)
  const pickWeek = (ws) => { setWk(ws); setF(fromC(mineFor(ws))) }
  const save = async () => { if (!f.text.trim()) { alert(T('Напиши, что сделано за неделю')); return } setBusy(true)
    const { error } = await saveReport({ existing: mineFor(wk), projectId: p.id, weekStart: wk, author: profile.name, f }); setBusy(false)
    if (error) alert(T('Отчёт не сохранён: ') + error.message); else { setOk(true); setTimeout(() => setOk(false), 3000); reload() } }
  const byWeek = {}; famComments.forEach((c) => { (byWeek[c.week_start] = byWeek[c.week_start] || []).push(c) })
  const wkKeys = Object.keys(byWeek).sort((a, b) => b.localeCompare(a))
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 840 }}>
    {ce && <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, background: '#FCFCFD' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{T('Отчёт за неделю')}</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <HealthPick value={f.health} onChange={(h) => setF({ ...f, health: h })} />
          <select value={wk} onChange={(e) => pickWeek(e.target.value)} aria-label={T("Неделя")} style={{ ...input, width: 'auto', height: 34 }}>{weeks.map((w, i) => <option key={w} value={w}>{weekLabel(w)}{i === 0 ? T(' (прошлая неделя)') : ''}</option>)}</select>
        </div>
      </div>
      <textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={3} placeholder={T("Только факт: что сделали, какие цифры, что мешает")} style={{ ...input, height: 'auto', padding: 12, lineHeight: 1.5, resize: 'vertical' }} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} placeholder={T("Ссылка (необязательно)")} aria-label={T("Ссылка")} style={{ ...input, height: 38, fontSize: 13 }} />
        <input value={f.clickup} onChange={(e) => setF({ ...f, clickup: e.target.value })} placeholder={T("Задача в ClickUp (необязательно)")} aria-label="ClickUp" style={{ ...input, height: 38, fontSize: 13 }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <PhotoAttach folder={`projects/${p.id}/${wk}`} images={f.images} onChange={(images) => setF({ ...f, images })} />
        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>{ok && <span style={{ fontSize: 13, color: '#2C6B21', fontWeight: 600 }}>{T('✓ Сохранено')}</span>}<button onClick={save} disabled={busy} style={btn(true)}>{busy ? T('Сохраняю…') : mineFor(wk) ? T('Сохранить изменения') : T('Сохранить отчёт')}</button></span>
      </div>
    </div>}
    {!wkKeys.length && <span style={{ fontSize: 14, color: C.ink4 }}>{T('Отчётов пока нет.')}</span>}
    {wkKeys.map((ws) => <div key={ws} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{weekLabel(ws)}</span><span style={{ flex: 1, height: 1, background: C.line }} /><span style={{ fontSize: 12, color: C.ink3 }}>{byWeek[ws].length} {T('отч.')}</span></div>
      {byWeek[ws].map((c) => <FeedItem key={c.id} c={c} p={p} fam={fam} profile={profile} ce={ce} onOpen={onOpen} reload={reload} />)}
    </div>)}
  </div>
}

// смена ID проекта (только администратор): отчёты, этапы, продажи, подпроекты переезжают вместе с ним
function RenameId({ p, onOpen, reload }) {
  const [v, setV] = useState(p.id); const [busy, setBusy] = useState(false)
  const go = async () => { const nv = v.trim(); if (!nv || nv === p.id) return
    if (!confirm(L(`Сменить ID «${p.id}» на «${nv}»? Отчёты, этапы, продажи и подпроекты останутся с проектом.`, `Change ID “${p.id}” to “${nv}”? Reports, steps, sales and subprojects stay with the project.`))) return
    setBusy(true); const { error } = await supabase.rpc('rename_project', { old_id: p.id, new_id: nv }); setBusy(false)
    if (error) { alert(T('Не удалось сменить ID: ') + error.message); return }
    await reload(); onOpen(nv) }
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
    <span style={{ fontSize: 13, fontWeight: 600 }}>{T('ID проекта')} <span style={{ fontWeight: 400, color: C.ink4 }}>· {T('только администратор')}</span></span>
    <div style={{ display: 'flex', gap: 8 }}><input value={v} onChange={(e) => setV(e.target.value.toUpperCase())} aria-label={T('ID проекта')} style={{ ...input, fontFamily: 'ui-monospace, Consolas, monospace' }} /><button onClick={go} disabled={busy || !v.trim() || v.trim() === p.id} style={{ ...btn(false), whiteSpace: 'nowrap', opacity: v.trim() && v.trim() !== p.id ? 1 : 0.5 }}>{busy ? T('Меняю…') : T('Сменить ID')}</button></div>
    <span style={{ fontSize: 12, color: C.ink4, lineHeight: 1.45 }}>{p.workshop_id ? L(`Связь с таблицей Workshop: ${p.workshop_id}. Она сохранится при смене ID.`, `Linked to Workshop row ${p.workshop_id}. The link is kept when the ID changes.`) : T('Проект не связан с таблицей Workshop.')}</span>
  </div>
}

// один отчёт в ленте: автор правит свой, администратор — любой
function FeedItem({ c, p, fam, profile, ce, onOpen, reload }) {
  const isA = profile.role === 'admin'
  const can = isA || (ce && c.author === profile.name && c.source !== 'sheet')
  const [ed, setEd] = useState(null); const [busy, setBusy] = useState(false)
  const sub = c.project_id !== p.id ? fam.find((x) => x.id === c.project_id) : null
  const save = async () => { const text = ed.text.trim(); if (!text) return; setBusy(true)
    const { error } = await supabase.from('project_comments').update({ full_text: text, summary: text.length > 120 ? text.slice(0, 117) + '…' : text, health: ed.health || null, manual: true, updated_at: new Date().toISOString() }).eq('id', c.id)
    setBusy(false); if (error) alert(T('Ошибка: ') + error.message); else { setEd(null); reload() } }
  const del = async () => { if (!confirm(T('Удалить этот отчёт? Его нельзя будет вернуть.'))) return
    const { error } = c.source === 'sheet' ? await supabase.from('project_comments').update({ hidden: true }).eq('id', c.id) : await supabase.from('project_comments').delete().eq('id', c.id)
    if (error) alert(T('Ошибка: ') + error.message); else reload() }
  const ib = { width: 28, height: 28, border: 'none', background: 'none', cursor: 'pointer', color: C.ink3, fontSize: 14, borderRadius: 6 }
  return <div style={{ display: 'flex', gap: 12, paddingLeft: 4 }}>
    <Avatar name={c.author} size={32} />
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <span style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b>{c.author}</b>{c.health && <Pill cfg={HEALTH[c.health]} small />}{sub && <button onClick={() => onOpen(sub.id)} style={{ fontSize: 12, background: '#F1F3F5', color: C.ink2, border: 'none', borderRadius: 6, padding: '2px 8px', cursor: 'pointer', fontFamily: 'inherit' }}>{sub.id} · {sub.name}</button>}{c.source === 'sheet' && <span style={{ fontSize: 11, color: C.ink4 }}>{T('из Workshop')}</span>}{c.orig_project_id && <span style={{ fontSize: 11, color: C.ink4 }}>{T('из старого проекта')} {c.orig_project_id}</span>}
        {can && !ed && <span style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}><button onClick={() => setEd({ text: c.full_text || '', health: c.health || '' })} title={T('Изменить отчёт')} aria-label={T('Изменить отчёт')} style={ib}>✎</button><button onClick={del} title={T('Удалить отчёт')} aria-label={T('Удалить отчёт')} style={{ ...ib, color: '#B42318' }}>🗑</button></span>}</span>
      {ed ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <textarea value={ed.text} onChange={(e) => setEd({ ...ed, text: e.target.value })} rows={4} style={{ ...input, height: 'auto', padding: 12, lineHeight: 1.5, resize: 'vertical' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><HealthPick value={ed.health} onChange={(h) => setEd({ ...ed, health: h })} /><span style={{ display: 'flex', gap: 8 }}><button onClick={() => setEd(null)} style={btn(false)}>{T('Отмена')}</button><button onClick={save} disabled={busy} style={btn(true)}>{busy ? T('Сохраняю…') : T('Сохранить')}</button></span></div>
        {c.author !== profile.name && <span style={{ fontSize: 12, color: C.ink4 }}>{T('Ты правишь чужой отчёт: автор останется прежним.')}</span>}
      </div> : <span style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{c.full_text}</span>}
      <Chips c={c} />
      {(c.images || []).length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{c.images.map((im, i) => <a key={i} href={im.url} target="_blank" rel="noreferrer"><img src={im.url} alt={im.name || ''} style={{ width: 180, height: 120, objectFit: 'cover', borderRadius: 10, border: `1px solid ${C.line}` }} /></a>)}</div>}
    </div>
  </div>
}

// ─── план и этапы ───
function Plan({ p, mySteps, subs, steps, comments, ce, onEdit, onOpen, onNewSub, reload }) {
  const all = [...mySteps, ...subs.flatMap((s) => steps.filter((x) => x.project_id === s.id))]
  const a = all.length ? all.reduce((m, s) => (s.start_date < m ? s.start_date : m), all[0].start_date) : null
  const b = all.length ? all.reduce((m, s) => (s.end_date > m ? s.end_date : m), all[0].end_date) : null
  const span = a ? Math.max(1, (parse(b) - parse(a)) / 864e5 + 1) : 1
  const pos = (s) => ({ left: ((parse(s.start_date) - parse(a)) / 864e5 / span * 100) + '%', width: Math.max(1.5, ((parse(s.end_date) - parse(s.start_date)) / 864e5 + 1) / span * 100) + '%' })
  const today = new Date(); const todayPos = a && today >= parse(a) && today <= parse(b) ? ((today - parse(a)) / 864e5 / span * 100) + '%' : null
  const del = async (s) => { if (!confirm(L(`Удалить этап «${s.name}»? Он пропадёт из плана и отчётов. Отчёты проекта останутся.`, `Delete step “${s.name}”? It will disappear from the plan and reports. Project reports will stay.`))) return; const { error } = s.source === 'sheet' ? await supabase.from('project_steps').update({ hidden: true, manual: true }).eq('id', s.id) : await supabase.from('project_steps').delete().eq('id', s.id); if (error) alert(T('Ошибка: ') + error.message); else reload() }
  const lastEnd = mySteps.length ? mySteps[mySteps.length - 1].end_date : iso(new Date())
  const newStep = () => onEdit({ project_id: p.id, name: '', description: '', start_date: iso(addDays(parse(lastEnd), 1)), end_date: iso(addDays(parse(lastEnd), 14)), owner: p.owner, status: 'todo' })
  const Row = ({ s, editable }) => { const c = SST[s.status] || SST.todo
    return <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 70px', gap: 12, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid #F3F4F6` }}>
      <button onClick={() => editable && onEdit(s)} style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: editable ? 'pointer' : 'default', fontFamily: 'inherit', color: C.ink, minWidth: 0 }}>
        <Dot color={c[3]} /><span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</span><span style={{ fontSize: 11, color: C.ink4 }}>{dm(s.start_date)} – {dm(s.end_date)} · {s.owner || '—'} · {c[0]}{s.source === 'sheet' ? (s.manual ? T(' · изменён в дашборде') : T(' · из Workshop')) : ''}</span></span>
      </button>
      <div style={{ position: 'relative', height: 22, background: '#F7F8F9', borderRadius: 6 }}>
        {todayPos && <span style={{ position: 'absolute', top: -2, bottom: -2, left: todayPos, width: 2, background: '#E5484D', opacity: 0.5 }} />}
        <span title={s.description || s.name} style={{ position: 'absolute', top: 3, bottom: 3, ...pos(s), background: c[1], border: `1px solid ${c[3]}`, borderRadius: 5 }} />
      </div>
      <span style={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>{editable && <><button onClick={() => onEdit(s)} aria-label={T("Редактировать этап")} style={{ width: 28, height: 28, border: 'none', background: 'none', cursor: 'pointer', color: C.ink3 }}>✎</button><button onClick={() => del(s)} aria-label={T("Удалить этап")} style={{ width: 28, height: 28, border: 'none', background: 'none', cursor: 'pointer', color: '#B42318' }}>🗑</button></>}</span>
    </div> }
  return <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 13, color: C.ink3 }}>{a ? L(`Сроки проекта: ${dm(a)} – ${dm(b)}. Клик по этапу — изменить название, описание, даты, исполнителя, статус.`, `Project dates: ${dm(a)} – ${dm(b)}. Click a step to change its name, description, dates, assignee, status.`) : T('Этапов пока нет. Добавь первый.')}</span>
      {ce && <div style={{ display: 'flex', gap: 8 }}>{!p.parent_id && <button onClick={() => onNewSub(p.id)} style={btn(false)}>{T('+ Подпроект')}</button>}<button onClick={newStep} style={btn(true)}>{T('+ Этап')}</button></div>}
    </div>
    {all.length > 0 && (() => { const gs = monday(new Date(Math.min(parse(a).getTime(), ganttStart(2).getTime()))); const wk = Math.min(60, Math.max(16, Math.ceil((parse(b) - gs) / 864e5 / 7) + 2))
      const rows = [{ key: p.id, label: T('Этапы проекта'), sub: p.id, onLabel: null, steps: mySteps.map((s) => ({ ...s, canEdit: ce })), comments: comments.filter((c) => c.project_id === p.id), onStep: onEdit },
        ...subs.map((sp) => ({ key: sp.id, label: sp.name, sub: sp.id + T(' · подпроект · ') + sp.owner, indent: 8, onLabel: () => onOpen(sp.id), steps: steps.filter((x) => x.project_id === sp.id), comments: comments.filter((c) => c.project_id === sp.id), onStep: () => onOpen(sp.id) }))]
      return <Gantt rows={rows} start={gs} weeks={wk} colW={40} labelW={230} mode="bars" editable={ce} headLabel={T("Перетащи этап или потяни за край")} onStepClick={onEdit} onSaved={() => reload()} /> })()}
    <div>{mySteps.map((s) => <Row key={s.id} s={s} editable={ce} />)}</div>
    {subs.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: C.ink4, textTransform: 'uppercase', letterSpacing: '.06em' }}>{T('Подпроекты')}</span>
      {subs.map((sp) => <div key={sp.id} style={{ background: '#FAFAFB', border: `1px solid ${C.line}`, borderRadius: 12, padding: '10px 14px' }}>
        <button onClick={() => onOpen(sp.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: C.ink }}>{sp.id} · {sp.name} <span style={{ fontWeight: 400, color: C.ink4, fontSize: 12 }}>· {sp.owner}</span></button>
        {steps.filter((x) => x.project_id === sp.id).sort((x, y) => String(x.start_date).localeCompare(String(y.start_date))).map((s) => <Row key={s.id} s={s} editable={false} />)}
      </div>)}
    </div>}
  </div>
}

// ─── детали ───
function Info({ p, subs, steps, ce, isA, people, upProj, onOpen, allProjects, comments, onClose, reload }) {
  const hasHistory = comments.some((c) => c.project_id === p.id) || subs.length > 0 || !!p.workshop_id
  const archive = async () => { if (!confirm(L(`Убрать «${p.name}» в архив? Проект и вся его история сохранятся, вернуть можно в «Архиве проектов».`, `Archive “${p.name}”? The project and its whole history are kept; restore it in “Project archive”.`))) return
    const { error } = await supabase.from('projects').update({ archived_at: new Date().toISOString(), archive_reason: 'archived' }).eq('id', p.id); if (error) { alert(T('Ошибка: ') + error.message); return } onClose(); reload() }
  const remove = async () => { if (!confirm(L(`Удалить «${p.name}» (${p.id}) навсегда? Этапы проекта тоже удалятся. Это нельзя отменить.`, `Delete “${p.name}” (${p.id}) permanently? Its steps will be deleted too. This cannot be undone.`))) return
    const { error } = await supabase.from('projects').delete().eq('id', p.id); if (error) { alert(T('Не удалось удалить: ') + error.message); return } onClose(); reload() }
  const mergeFrom = async (srcId) => { const src = allProjects.find((x) => x.id === srcId); if (!src) return
    if (!confirm(L(`Подтянуть историю «${src.name}» (${src.id}) в «${p.name}» (${p.id})?\n\nВсе отчёты старого проекта появятся здесь. Старый проект уйдёт в «Архив проектов → Объединённые», его можно разъединить обратно.`, `Pull history of “${src.name}” (${src.id}) into “${p.name}” (${p.id})?\n\nAll reports of the old project will appear here. The old project goes to “Project archive → Merged”; you can unmerge it.`))) return
    const { error } = await supabase.from('projects').update({ merged_into: p.id, archived_at: new Date().toISOString(), archive_reason: 'merged' }).eq('id', src.id); if (error) alert(T('Ошибка: ') + error.message); else reload() }
  const mergeOpts = allProjects.filter((x) => x.id !== p.id && !x.archived_at && x.parent_id !== p.id).sort((a, b) => String(a.name).localeCompare(String(b.name)))
  const [d, setD] = useState({ name: p.name, description: p.description || '', owner: p.owner, category: p.category || 'other', expected_sales: p.expected_sales ?? '', baseline: p.baseline ?? '' })
  const dirty = d.name !== p.name || d.description !== (p.description || '') || d.category !== (p.category || 'other') || String(d.expected_sales) !== String(p.expected_sales ?? '') || String(d.baseline) !== String(p.baseline ?? '')
  // смена направления у родителя: предлагаем перенести и подпроекты (иначе они останутся в старом направлении)
  const moveSubs = async (cat) => {
    const res = await Promise.all(subs.map((x) => supabase.from('projects').update({ category: cat, ...(x.workshop_id ? { manual_fields: Array.from(new Set([...(x.manual_fields || []), 'category'])) } : {}) }).eq('id', x.id)))
    const err = res.find((r) => r.error); if (err) alert(T('Ошибка: ') + err.error.message)
  }
  const setParent = async (pid) => {
    const par = allProjects.find((x) => x.id === pid)
    if (!confirm(par ? L(`Сделать «${p.name}» подпроектом «${par.name}»?\n\nНаправление станет как у родителя. История проекта сохранится.`, `Make “${p.name}” a subproject of “${par.name}”?\n\nIts direction will match the parent. History is kept.`) : L(`Сделать «${p.name}» самостоятельной задачей (без родителя)?`, `Make “${p.name}” a standalone task (no parent)?`))) return
    await upProj(par ? { parent_id: par.id, category: par.category || p.category } : { parent_id: null })
  }
  const parentOpts = allProjects.filter((x) => x.id !== p.id && !x.archived_at && !x.parent_id).sort((a, b) => String(a.name).localeCompare(String(b.name)))
  const save = async () => { if (subs.length && d.category !== (p.category || 'other') && confirm(L(`Перенести и подпроекты (${subs.length}) в это направление?`, `Move the subprojects (${subs.length}) to this direction too?`))) await moveSubs(d.category)
    upProj({ name: d.name.trim() || p.name, description: d.description, category: d.category, expected_sales: d.expected_sales === '' ? null : +d.expected_sales, baseline: d.baseline === '' ? null : +d.baseline }) }
  return <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 28, alignItems: 'start' }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label style={label}>{T('Название')}<input value={d.name} disabled={!ce} onChange={(e) => setD({ ...d, name: e.target.value })} style={input} /></label>
      <label style={label}>{T('Описание')}<textarea value={d.description} disabled={!ce} onChange={(e) => setD({ ...d, description: e.target.value })} rows={6} placeholder={T("Зачем проект и какой результат ждём")} style={{ ...input, height: 'auto', padding: 12, lineHeight: 1.6, resize: 'vertical', fontWeight: 400 }} /></label>
      {ce && <div style={{ display: 'flex', gap: 8 }}><button onClick={save} disabled={!dirty} style={{ ...btn(true), opacity: dirty ? 1 : 0.5 }}>{T('Сохранить')}</button>{dirty && <button onClick={() => setD({ name: p.name, description: p.description || '', owner: p.owner, category: p.category || 'other', expected_sales: p.expected_sales ?? '', baseline: p.baseline ?? '' })} style={btn(false)}>{T('Отменить')}</button>}</div>}
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={label}>{T('Владелец')}<OwnerPicker p={p} isA={isA} people={people} steps={steps} upProj={upProj} reload={reload} wide /></div>
      <label style={label}>{T('Направление')}<select value={d.category} disabled={!ce} onChange={(e) => setD({ ...d, category: e.target.value })} style={input}>{PROJ_CATS.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</select></label>
      {isA ? <label style={label}>{T('Родительская задача')}<select value={p.parent_id || ''} disabled={subs.length > 0} onChange={(e) => setParent(e.target.value)} style={input}><option value="">{T('— нет, самостоятельная задача —')}</option>{parentOpts.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select>{subs.length > 0 && <span style={{ fontSize: 12, color: C.ink4, fontWeight: 400 }}>{T('У задачи есть свои подпроекты — она сама может быть только родителем.')}</span>}</label>
        : p.parent_id && <div style={label}>{T('Родительская задача')}<span style={{ fontSize: 14, fontWeight: 400 }}>{allProjects.find((x) => x.id === p.parent_id)?.name || p.parent_id}</span></div>}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <label style={label}>{T('Было (до проекта)')}<input value={d.baseline} disabled={!ce} inputMode="numeric" onChange={(e) => setD({ ...d, baseline: e.target.value.replace(/\D/g, '') })} placeholder="—" style={input} /></label>
        <label style={label}>{T('Доп. продажи в месяц')}<input value={d.expected_sales} disabled={!ce} inputMode="numeric" onChange={(e) => setD({ ...d, expected_sales: e.target.value.replace(/\D/g, '') })} placeholder="—" style={input} /></label>
      </div>
      {subs.length > 0 && subsExpectedSum(p, allProjects) != null && <span style={{ fontSize: 12, color: subsMismatch(p, allProjects) != null ? '#B54708' : C.ink4, marginTop: -6 }}>{subsMismatch(p, allProjects) != null ? L(`Подпроекты в сумме: +${subsMismatch(p, allProjects)}. Не совпадает с числом проекта — в расчётах берётся число проекта.`, `Subprojects add up to +${subsMismatch(p, allProjects)}. Doesn't match the project's number; calculations use the project's number.`) : L(`Подпроекты в сумме: +${subsExpectedSum(p, allProjects)} — совпадает.`, `Subprojects add up to +${subsExpectedSum(p, allProjects)}, matches.`)}</span>}
      {ce && <div style={{ display: 'flex', flexDirection: 'column', gap: 10, borderTop: `1px solid ${C.line}`, paddingTop: 14 }}>
        <label style={label}>{T('Подтянуть историю из старого проекта')}<select value="" onChange={(e) => mergeFrom(e.target.value)} style={input}><option value="">{T('выбрать проект…')}</option>{mergeOpts.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={archive} style={btn(false)}>{T('В архив')}</button>
          {isA && <button onClick={remove} disabled={hasHistory} title={hasHistory ? T('У проекта есть история или подпроекты — его можно только убрать в архив') : ''} style={{ ...btn(false), color: '#B42318', borderColor: '#FBD3CC', opacity: hasHistory ? 0.45 : 1, cursor: hasHistory ? 'not-allowed' : 'pointer' }}>{T('Удалить навсегда')}</button>}
        </div>
        <span style={{ fontSize: 12, color: C.ink4, lineHeight: 1.45 }}>{T('Удалить навсегда можно только пустой проект (без отчётов, подпроектов и связи с Workshop) — например, созданный для теста. Всё остальное убирается в архив.')}</span>
      </div>}
      {isA && <RenameId p={p} onOpen={onOpen} reload={reload} />}
      {subs.length > 0 && <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><span style={{ fontSize: 13, fontWeight: 600 }}>{T('Подпроекты')}</span>{subs.map((s) => <button key={s.id} onClick={() => onOpen(s.id)} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, background: '#F9FAFB', border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px', cursor: 'pointer', fontSize: 13, textAlign: 'left', fontFamily: 'inherit', color: C.ink }}><span>{s.id} · {s.name}</span><span style={{ color: C.ink4 }}>{s.owner}</span></button>)}</div>}
    </div>
  </div>
}

// ─── редактор этапа ───
export function StepEditor({ init, people, onClose, reload }) {
  const [s, setS] = useState({ ...init }); const [busy, setBusy] = useState(false)
  const days = s.start_date && s.end_date ? (parse(s.end_date) - parse(s.start_date)) / 864e5 + 1 : 0
  const save = async () => { if (!s.name.trim()) { alert(T('Назови этап')); return } if (days < 1) { alert(T('Окончание раньше начала')); return } setBusy(true)
    const row = { name: s.name.trim(), description: s.description || '', start_date: s.start_date, end_date: s.end_date, owner: s.owner || '', status: s.status, updated_at: new Date().toISOString() }
    const { error } = s.id ? await supabase.from('project_steps').update(s.source === 'sheet' ? { ...row, manual: true } : row).eq('id', s.id) : await supabase.from('project_steps').insert({ ...row, project_id: s.project_id })
    if (!error && (s.status === 'doing' || s.status === 'risk')) { const { data: pr } = await supabase.from('projects').select('id,status').eq('id', s.project_id).maybeSingle(); if (pr && pr.status === 'wait') await supabase.from('projects').update({ status: 'progress' }).eq('id', pr.id) }
    setBusy(false); if (error) alert(T('Ошибка: ') + error.message); else { onClose(); reload() } }
  const del = async () => { if (!confirm(L(`Удалить этап «${s.name}»?`, `Delete step “${s.name}”?`))) return; const { error } = s.source === 'sheet' ? await supabase.from('project_steps').update({ hidden: true, manual: true }).eq('id', s.id) : await supabase.from('project_steps').delete().eq('id', s.id); if (error) alert(T('Ошибка: ') + error.message); else { onClose(); reload() } }
  const ownerOpts = Array.from(new Set([...people, s.owner].filter(Boolean)))
  return <Modal title={s.id ? T('Этап') : T('Новый этап')} width={540} onClose={onClose} footer={<>{s.id && <button onClick={del} style={{ ...btn(false), color: '#B42318', borderColor: '#FBD3CC', marginRight: 'auto' }}>{T('Удалить этап')}</button>}<button onClick={onClose} style={btn(false)}>{T('Отмена')}</button><button onClick={save} disabled={busy} style={btn(true)}>{busy ? T('Сохраняю…') : T('Сохранить')}</button></>}>
    <label style={label}>{T('Название')}<input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder={T("Например: Запуск теста")} style={input} autoFocus /></label>
    <label style={label}>{T('Описание')}<textarea value={s.description || ''} onChange={(e) => setS({ ...s, description: e.target.value })} rows={3} placeholder={T("Что входит в этап, критерий готовности")} style={{ ...input, height: 'auto', padding: '10px 12px', resize: 'vertical', fontWeight: 400 }} /></label>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      <label style={label}>{T('Начало')}<input type="date" value={s.start_date} onChange={(e) => setS({ ...s, start_date: e.target.value })} style={input} /></label>
      <label style={label}>{T('Окончание')}<input type="date" value={s.end_date} onChange={(e) => setS({ ...s, end_date: e.target.value })} style={input} /></label>
      <label style={label}>{T('Исполнитель')}<select value={s.owner || ''} onChange={(e) => setS({ ...s, owner: e.target.value })} style={input}><option value="">—</option>{ownerOpts.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
      <label style={label}>{T('Статус')}<select value={s.status} onChange={(e) => setS({ ...s, status: e.target.value })} style={input}>{Object.entries(SST).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select></label>
    </div>
    <span style={{ fontSize: 12, color: C.ink3 }}>{days >= 1 ? L(`Длительность: ${days} дн. (${(days / 7).toFixed(1).replace('.0', '')} нед.)`, `Duration: ${days} d. (${(days / 7).toFixed(1).replace('.0', '')} wk.)`) : T('Окончание раньше начала')}</span>
  </Modal>
}

// ═══ ВЛАДЕЛЕЦ ПРОЕКТА: менять может только администратор (можно несколько человек) ═══
// Ручная смена помечается в manual_fields, поэтому синхронизация с Workshop её не перезапишет.
export const splitOwners = (o) => String(o || '').split(/[,;/&]| и /).map((x) => x.trim()).filter((x) => x && x !== '—')
function OwnerPicker({ p, isA, people, steps, upProj, reload, wide }) {
  const cur = splitOwners(p.owner)
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState([])
  const [moveSteps, setMoveSteps] = useState(true)
  const [busy, setBusy] = useState(false)
  const [q, setQ] = useState('')
  const canon = (x) => people.find((n) => n === x) || people.find((n) => isMe(x, n)) || x
  const start = () => { setSel(Array.from(new Set(cur.map(canon)))); setMoveSteps(true); setQ(''); setOpen(true) }
  const opts = Array.from(new Set([...people, ...cur.map(canon)])).sort((a, b) => a.localeCompare(b))
  const shownOpts = opts.filter((o) => !q.trim() || o.toLowerCase().includes(q.trim().toLowerCase()))
  const removed = cur.filter((o) => !sel.some((n) => isMe(o, n)))
  const openSteps = steps.filter((s) => s.project_id === p.id && s.status !== 'done' && !s.hidden && s.owner && removed.some((o) => isMe(s.owner, o) || isMe(o, s.owner)))
  const changed = sel.length > 0 && sel.join(', ') !== cur.map(canon).join(', ')
  const save = async () => {
    if (!sel.length) return
    setBusy(true)
    if (moveSteps && openSteps.length) {
      const res = await Promise.all(openSteps.map((s) => supabase.from('project_steps').update(s.source === 'sheet' ? { owner: sel[0], manual: true } : { owner: sel[0] }).eq('id', s.id)))
      const err = res.find((r) => r.error); if (err) { setBusy(false); alert(T('Ошибка: ') + err.error.message); return }
    }
    await upProj({ owner: sel.join(', ') })
    setBusy(false); setOpen(false)
  }
  const face = <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, minWidth: 0 }}><span style={{ display: 'flex' }}>{(cur.length ? cur : ['—']).slice(0, 3).map((o, i) => <span key={o + i} style={{ marginLeft: i ? -6 : 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff', display: 'flex' }}><Avatar name={o} size={24} /></span>)}</span><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cur.join(', ') || '—'}</span></span>
  return <>
    {isA ? <button onClick={start} title={T('Сменить владельца')} style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', border: `1px solid ${C.line}`, borderRadius: 10, padding: '0 10px', height: wide ? 40 : 32, cursor: 'pointer', fontFamily: 'inherit', color: C.ink, maxWidth: wide ? '100%' : 280, width: wide ? '100%' : 'auto', justifyContent: 'space-between' }}>{face}<span style={{ fontSize: 11, color: C.ink3, flexShrink: 0 }}>{T('сменить')}</span></button> : face}
    {open && <Modal title={T('Владелец проекта')} sub={p.id + ' · ' + p.name} width={480} onClose={() => !busy && setOpen(false)}
      footer={<><button onClick={() => setOpen(false)} disabled={busy} style={btn(false)}>{T('Отменить')}</button><button onClick={save} disabled={busy || !changed} style={{ ...btn(true), opacity: busy || !changed ? 0.5 : 1 }}>{busy ? T('Сохраняю…') : T('Сохранить')}</button></>}>
      <span style={{ fontSize: 13, color: C.ink3, lineHeight: 1.45 }}>{T('Отметь одного или нескольких человек. Напоминания об отчёте придут всем отмеченным. Первый отмеченный — главный: на него можно передать незавершённые этапы.')}</span>
      {opts.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('Найти человека')} style={input} />}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 320, overflow: 'auto' }}>
        {shownOpts.map((o) => { const on = sel.includes(o); const n = sel.indexOf(o)
          return <button key={o} onClick={() => setSel(on ? sel.filter((x) => x !== o) : [...sel, o])} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 10, border: 'none', background: on ? C.soft : 'transparent', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, color: C.ink, textAlign: 'left' }}>
            <span style={{ width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${on ? C.dark : '#C9CED6'}`, background: on ? C.dark : '#fff', color: '#fff', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{on ? '✓' : ''}</span>
            <Avatar name={o} size={24} /><span style={{ flex: 1 }}>{o}</span>{n === 0 && sel.length > 1 && <span style={{ fontSize: 11, color: C.ink3 }}>{T('главный')}</span>}{cur.some((c) => isMe(c, o)) && <span style={{ fontSize: 11, color: C.ink4 }}>{T('сейчас')}</span>}
          </button> })}
      </div>
      {openSteps.length > 0 && sel.length > 0 && <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: C.ink2, cursor: 'pointer', background: '#F9FAFB', borderRadius: 10, padding: '10px 12px' }}>
        <input type="checkbox" checked={moveSteps} onChange={(e) => setMoveSteps(e.target.checked)} style={{ marginTop: 2 }} />
        <span>{L(`Передать ${sel[0]} незавершённые этапы (${openSteps.length}), где исполнитель — ${removed.join(', ')}`, `Also hand over unfinished steps (${openSteps.length}) owned by ${removed.join(', ')} to ${sel[0]}`)}</span>
      </label>}
      {!sel.length && <span style={{ fontSize: 13, color: '#B42318' }}>{T('Нужен хотя бы один владелец.')}</span>}
    </Modal>}
  </>
}
