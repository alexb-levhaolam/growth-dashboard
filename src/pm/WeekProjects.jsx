import { useState } from 'react'
import { T, L } from './i18n'
import { C, PST, HEALTH, DIR_COLORS, PROJ_CATS, catOf, weekLabel, overlapsWeek, isMe, Avatar, Pill, Dot, btn, Chips } from './pmlib'

// ═══ ОТЧЁТ ЗА НЕДЕЛЮ: блок «Проекты» ═══
// В отчёт попадают: активные на неделе проекты (автоматически) + любые задачи и подзадачи, которые добавил администратор
// (weekly_reports.shown_projects), минус выключенные (weekly_reports.hidden_projects).
// Готовность отчётов и «Требует внимания» видит только администратор — по клику на «Отчёты готовы».
export default function WeekProjects({ rep, projects, steps, comments, isA, up, onOpen }) {
  const ws = String(rep.week_start).slice(0, 10)
  const [tune, setTune] = useState(false)
  const [attn, setAttn] = useState(false)
  const [q, setQ] = useState('')
  const [scope, setScope] = useState('week')
  const hidden = rep.hidden_projects || []
  const added = rep.shown_projects || []
  const live = projects.filter((p) => !p.archived_at)
  const byId = Object.fromEntries(projects.map((p) => [p.id, p]))
  const dirOf = (p) => (p.parent_id && !p.category && byId[p.parent_id] ? catOf(byId[p.parent_id]) : catOf(p))
  const kids = (p) => live.filter((x) => x.parent_id === p.id)
  const ownComments = (ids) => comments.filter((c) => ids.includes(c.project_id) && String(c.week_start).slice(0, 10) === ws)
  const ownSteps = (ids) => steps.filter((s) => ids.includes(s.project_id))
  const activeIds = (p) => [p.id, ...kids(p).map((x) => x.id)]
  const isActive = (p) => { const ids = activeIds(p); const st = ownSteps(ids); return ownComments(ids).length > 0 || (st.length ? st.some((s) => overlapsWeek(s, ws)) : ['progress', 'test', 'test_prep', 'risk', 'blocked'].includes(p.status)) }
  const auto = (p) => !p.parent_id && p.status !== 'done' && isActive(p)
  const included = (p) => !hidden.includes(p.id) && (added.includes(p.id) || auto(p))
  const shown = live.filter(included)
  const shownSet = new Set(shown.map((p) => p.id))
  // у родителя в карточке — его отчёты и отчёты подзадач, которые не вынесены отдельной карточкой
  const famIds = (p) => [p.id, ...kids(p).filter((x) => !shownSet.has(x.id)).map((x) => x.id)]
  const byDate = (a, b) => String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''))
  const weekComments = (p) => ownComments(famIds(p))
  const ownerRep = (p) => weekComments(p).filter((c) => isMe(p.owner, c.author)).sort(byDate)[0]
  const lastRep = (p) => ownerRep(p) || weekComments(p).sort(byDate)[0]
  const healthOf = (p) => { const hs = weekComments(p).map((c) => c.health || 'green'); return hs.includes('red') ? 'red' : hs.includes('amber') ? 'amber' : hs.length ? 'green' : null }
  const curStep = (p) => ownSteps(famIds(p)).find((s) => overlapsWeek(s, ws))
  const dirs = PROJ_CATS.filter((c) => shown.some((p) => dirOf(p) === c.v))
  const [dir, setDir] = useState(null); const curDir = dirs.some((d) => d.v === dir) ? dir : dirs[0]?.v
  // подзадача стоит сразу под своим родителем
  const sortKey = (p) => (p.parent_id ? String(p.parent_id) + ' ' + String(p.id) : String(p.id))
  const order = (a, b) => sortKey(a).localeCompare(sortKey(b))
  const list = shown.filter((p) => dirOf(p) === curDir).sort(order)
  const withRep = shown.filter((p) => ownerRep(p)).length
  const attention = shown.filter((p) => !ownerRep(p) || ['amber', 'red'].includes(healthOf(p)) || ['risk', 'blocked'].includes(p.status)).sort(order)
  const pillS = { fontSize: 12, color: C.ink2, background: '#F5F6F8', border: `1px solid ${C.line}`, borderRadius: 999, padding: '5px 10px' }
  const linkS = { background: 'none', border: 'none', padding: 0, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }

  // включить/выключить задачу в отчёте недели — одной записью в обе колонки
  const setOn = (ids, on) => {
    const h = hidden.filter((x) => !ids.includes(x)), a = added.filter((x) => !ids.includes(x))
    ids.forEach((id) => { const p = byId[id]; if (!p) return
      if (on && !auto(p)) a.push(id)
      if (!on && auto(p)) h.push(id) })
    up({ hidden_projects: h, shown_projects: a })
  }

  // список для панели: задачи, активные на неделе (или все), с поиском; подзадачи — под родителем
  const qq = q.trim().toLowerCase()
  const relevant = (p) => scope === 'all' || included(p) || isActive(p)
  const match = (p) => !qq || [p.name, p.id, p.owner].some((v) => String(v || '').toLowerCase().includes(qq))
  const panelItems = (c) => {
    const tops = live.filter((p) => (!p.parent_id || !byId[p.parent_id] || byId[p.parent_id].archived_at) && dirOf(p) === c).sort(order)
    const out = []
    tops.forEach((p) => {
      const subs = kids(p).filter((s) => relevant(s) && match(s))
      if ((relevant(p) && match(p)) || subs.length) out.push({ p, sub: false })
      subs.forEach((s) => out.push({ p: s, sub: true }))
    })
    return out
  }
  const groups = tune ? PROJ_CATS.map((c) => ({ c, items: panelItems(c.v) })).filter((g) => g.items.length) : []

  return <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 32, color: C.ink }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 18, fontWeight: 700 }}>{T('Проекты')} · {weekLabel(ws)}</span>
      {isA && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => setAttn(!attn)} aria-expanded={attn} title={T('Видно только администратору')} style={{ ...pillS, cursor: 'pointer', fontFamily: 'inherit', background: attn ? '#EEF0F2' : pillS.background }}>{T('Отчёты готовы:')} <b>{withRep} {T('из')} {shown.length}</b> {attn ? '▴' : '▾'}</button>
        <button onClick={() => setTune(true)} style={{ ...btn(false), height: 32, fontSize: 13 }}>⚙ {T('Настроить отчёт')}</button>
      </div>}
    </div>

    {isA && attn && <div style={{ background: '#FFFBF2', border: '1px solid #FCE3B5', borderRadius: 12, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: '#93370D' }}>{T('Требует внимания')} <span style={{ fontWeight: 400, color: C.ink3 }}>· {T('видно только администратору')}</span></span>
      {!attention.length && <span style={{ fontSize: 13, color: C.ink3 }}>{T('Все отчёты на месте, рисков нет.')}</span>}
      {attention.map((p) => { const h = healthOf(p); const why = !ownerRep(p) ? T('нет отчёта владельца') : h && h !== 'green' ? HEALTH[h][0].toLowerCase() : (PST[p.status]?.[0] || '').toLowerCase()
        return <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, flexWrap: 'wrap' }}><Avatar name={p.owner} size={24} /><button onClick={() => onOpen(p.id)} style={{ background: 'none', border: 'none', padding: 0, fontSize: 14, fontWeight: 600, color: C.ink, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>{p.name}</button><span style={{ color: C.ink3 }}>· {p.owner} · {why}</span></div> })}
    </div>}

    {!shown.length && <span style={{ fontSize: 14, color: C.ink4 }}>{T('На этой неделе нет активных проектов.')}</span>}
    {dirs.length > 0 && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', borderBottom: `1px solid ${C.line}` }}>
      {dirs.map((d) => { const n = shown.filter((p) => dirOf(p) === d.v).length; const on = d.v === curDir
        return <button key={d.v} onClick={() => setDir(d.v)} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 40, border: 'none', background: 'none', padding: '0 12px', fontSize: 14, cursor: 'pointer', marginBottom: -1, fontFamily: 'inherit', borderBottom: `2px solid ${on ? C.dark : 'transparent'}`, color: on ? C.ink : C.ink3, fontWeight: on ? 600 : 500 }}>
          <Dot color={DIR_COLORS[d.v]} />{d.l}<span style={{ fontSize: 11, fontWeight: 700, borderRadius: 999, padding: '1px 7px', background: '#F1F3F5', color: C.ink3 }}>{n}</span></button> })}
    </div>}

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))', gap: 12 }}>
      {list.map((p) => { const r = lastRep(p); const h = healthOf(p); const step = curStep(p); const parent = p.parent_id ? byId[p.parent_id] : null
        const sub = r && r.project_id !== p.id ? byId[r.project_id] : null
        return <div key={p.id} style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
              {parent && <span style={{ fontSize: 11, color: C.ink4 }}>↳ {parent.name}</span>}
              <button onClick={() => onOpen(p.id)} style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', fontSize: 15, fontWeight: 600, color: C.ink, cursor: 'pointer', fontFamily: 'inherit' }}>{p.name}</button>
              <span style={{ fontSize: 12, color: C.ink4 }}>{p.id} · {p.owner}{step ? T(' · этап: ') + step.name : ''}</span>
            </div>
            {h ? <Pill cfg={HEALTH[h]} /> : PST[p.status] ? <Pill cfg={PST[p.status]} /> : null}
          </div>
          {r ? <div style={{ display: 'flex', gap: 10 }}>
            <Avatar name={r.author} size={28} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
              <span style={{ fontSize: 12, color: C.ink3, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><b style={{ color: C.ink }}>{r.author}</b>{r.health && <Pill cfg={HEALTH[r.health]} small />}{sub && <span>· {sub.id} · {sub.name}</span>}{r.source === 'sheet' && <span style={{ color: C.ink4 }}>{T('· из Workshop')}</span>}</span>
              <span style={{ fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.full_text}</span>
              <Chips c={r} />
              {(r.images || []).length > 0 && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{r.images.map((im, i) => <a key={i} href={im.url} target="_blank" rel="noreferrer"><img src={im.url} alt={im.name || ''} style={{ width: 120, height: 80, objectFit: 'cover', borderRadius: 8, border: `1px solid ${C.line}` }} /></a>)}</div>}
            </div>
          </div> : (p.description ? <span style={{ fontSize: 13, color: C.ink3, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</span> : null)}
        </div> })}
    </div>

    {tune && <>
      <div onClick={() => setTune(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.2)', zIndex: 1050 }} />
      <aside role="dialog" aria-label={T('Настроить отчёт')} style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(480px, 100vw)', background: '#fff', zIndex: 1051, boxShadow: '-12px 0 40px rgba(16,24,40,.16)', display: 'flex', flexDirection: 'column', color: C.ink }}>
        <div style={{ padding: '20px 22px 14px', borderBottom: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 18, fontWeight: 700 }}>{T('Настроить отчёт')}</span><button onClick={() => setTune(false)} aria-label={T('Закрыть')} style={{ width: 34, height: 34, borderRadius: 10, border: `1px solid ${C.line}`, background: '#fff', cursor: 'pointer' }}>✕</button></div>
          <span style={{ fontSize: 13, color: C.ink3 }}>{T('Неделя')} {weekLabel(ws)}</span>
          <span style={{ fontSize: 12, color: C.ink4, lineHeight: 1.45 }}>{T('Включи задачи и подзадачи, которые должны быть в отчёте этой недели. Изменения сохраняются сразу и видны всем.')}</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('Поиск: название, ID, владелец')} style={{ flex: '1 1 180px', height: 34, border: `1px solid ${C.line}`, borderRadius: 10, padding: '0 10px', fontSize: 13, fontFamily: 'inherit', minWidth: 0 }} />
            <div style={{ display: 'flex', border: `1px solid ${C.line}`, borderRadius: 10, overflow: 'hidden' }}>
              {[['week', T('Активные на неделе')], ['all', T('Все задачи')]].map(([v, l]) => <button key={v} onClick={() => setScope(v)} style={{ height: 32, padding: '0 10px', border: 'none', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', background: scope === v ? C.dark : '#fff', color: scope === v ? '#fff' : C.ink2 }}>{l}</button>)}
            </div>
          </div>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '8px 22px 20px' }}>
          {groups.map(({ c, items }) => { const ids = items.map((i) => i.p.id)
            return <div key={c.v} style={{ padding: '12px 0', borderBottom: '1px solid #F3F4F6', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: C.ink2 }}><Dot color={DIR_COLORS[c.v]} />{c.l}</span>
                <span style={{ display: 'flex', gap: 10 }}><button onClick={() => setOn(ids, true)} style={{ ...linkS, color: C.blue }}>{T('включить все')}</button><button onClick={() => setOn(ids, false)} style={{ ...linkS, color: C.ink3 }}>{T('выключить все')}</button></span></div>
              {items.map(({ p, sub }) => { const on = included(p); const mine = ownComments([p.id]); const r = mine.find((x) => isMe(p.owner, x.author)) || mine[0]
                return <button key={p.id} role="switch" aria-checked={on} onClick={() => setOn([p.id], !on)} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', background: 'none', border: 'none', padding: '6px 0', paddingLeft: sub ? 24 : 0, cursor: 'pointer', textAlign: 'left', color: C.ink, fontFamily: 'inherit', boxSizing: 'border-box' }}>
                  <span style={{ width: 38, height: 22, borderRadius: 999, padding: 2, flexShrink: 0, display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start', background: on ? '#6DBB5A' : '#C9CED6', boxSizing: 'border-box' }}><span style={{ width: 18, height: 18, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 2px rgba(0,0,0,.2)' }} /></span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={{ fontSize: sub ? 13 : 14, fontWeight: sub ? 400 : 500, color: on ? C.ink : C.ink4 }}>{sub ? '↳ ' : ''}{p.name}</span><span style={{ fontSize: 11, color: C.ink4 }}>{p.id} · {p.owner || '—'} · {r ? (r.health ? HEALTH[r.health][0] : T('есть отчёт')) : T('нет отчёта')}</span></span>
                  {PST[p.status] && <span style={{ fontSize: 11, fontWeight: 600, borderRadius: 999, padding: '2px 8px', background: PST[p.status][1], color: PST[p.status][2], whiteSpace: 'nowrap', flexShrink: 0 }}>{PST[p.status][0]}</span>}
                </button> })}
            </div> })}
          {!groups.length && <span style={{ display: 'block', padding: '16px 0', fontSize: 13, color: C.ink4 }}>{T('Ничего не найдено.')}</span>}
        </div>
        <div style={{ padding: '14px 22px', borderTop: `1px solid ${C.line}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><span style={{ fontSize: 13, color: C.ink3 }}>{L(`в отчёте: ${shown.length}`, `in report: ${shown.length}`)}</span><button onClick={() => setTune(false)} style={btn(true)}>{T('Готово')}</button></div>
      </aside>
    </>}
  </div>
}
