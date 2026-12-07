import { useState } from 'react'
import { T, L } from '../pm/i18n'
import { supabase } from '../lib/supabase'
import { S, CC, EdNum, chipStyle } from '../lib/ui'
import { isLegacyMonth, derivePlan, savePlanField, PLAN_FIELDS } from '../lib/plan'

// ═══ PLAN ═══
function Plan({plans,ce,reload}){
  const[sel,setSel]=useState(plans[0]?.id||'2026-07')
  const plan=plans.find(p=>p.id===sel)||{}
  const cp=plan.channel_plans||{}
  const daysInMonth=sel?new Date(parseInt(sel.slice(0,4)),parseInt(sel.slice(5,7)),0).getDate():30
  const upP=async(f,v)=>{await supabase.from('monthly_plans').update({[f]:v,updated_at:new Date().toISOString()}).eq('id',sel);reload()}
  const upCp=async(channel,f,v)=>{const ncp={...cp};ncp[channel]={...(ncp[channel]||{}),planSales:ncp[channel]?.planSales||0,salesPerDay:ncp[channel]?.salesPerDay||0,planCpo:ncp[channel]?.planCpo||0};ncp[channel][f]=v;if(f==='planSales')ncp[channel].salesPerDay=Math.round(v/daysInMonth*10)/10;if(f==='salesPerDay')ncp[channel].planSales=Math.round(v*daysInMonth);await supabase.from('monthly_plans').update({channel_plans:ncp,updated_at:new Date().toISOString()}).eq('id',sel);reload()}
  const chDefs=[{k:'meta',l:'Meta',desc:'Meta Direct + FEBR + AL'},{k:'google',l:'GAds + Bing',desc:'PMax, YouTube, Brand, Search, DG, Bing'},{k:'newChannels',l:'New Channels',desc:'TikTok, Taboola, Reddit, Pinterest, Rumble'}]
  const totalPlanSales=chDefs.reduce((s,c)=>s+(cp[c.k]?.planSales||0),0)

  return<><div style={{display:'flex',gap:4,marginBottom:16,flexWrap:'wrap'}}>
    {plans.map(p=><button key={p.id} onClick={()=>setSel(p.id)} style={chipStyle(sel===p.id)}>{p.month_label}</button>)}
    {ce&&(()=>{const last=plans.map(p=>p.id).sort().pop()||'2026-12';const d=new Date(+last.slice(0,4),+last.slice(5,7),1);const nx=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;return sel===nx?<button style={chipStyle(true)}>{T('Новый месяц')} {nx}</button>:<button onClick={()=>setSel(nx)} style={{...chipStyle(false),borderStyle:'dashed'}}>{T('+ план на')} {nx}</button>})()}
  </div>

  {!isLegacyMonth(sel)?<ManualPlan month={sel} plan={plan} ce={ce} reload={reload} days={plan.days_in_month||daysInMonth}/>:<>

  <CC title={<span>{plan.month_label||sel} · <EdNum value={plan.days_in_month||daysInMonth} canEdit={ce} onSave={v=>upP('days_in_month',v)} style={{fontSize:16,fontWeight:600}}/> {T('дней')}</span>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12}}>
      {[{l:T('Бюджет команда'),k:'team_budget',pre:'$'},{l:T('ADS бюджет'),k:'ads_budget',pre:'$'},{l:T('Бюджет сервисы'),k:'services_budget',pre:'$'},{l:T('Бюджет Awareness'),k:'awareness_budget',pre:'$'},{l:T('План продаж'),k:'total_plan'}].map(x=>
        <div key={x.k} style={{background:S.bg,borderRadius:10,padding:'22px 16px'}}>
          <div style={{fontSize:14,color:S.i3}}>{x.l}</div>
          <div style={{fontSize:20,fontWeight:500,margin:'4px 0'}}>{x.pre||''}<EdNum value={plan[x.k]} canEdit={ce} onSave={v=>upP(x.k,v)} style={{fontSize:20,fontWeight:500}}/></div>
        </div>)}
    </div>
  </CC>

  <CC title={T("План по каналам")} right={<span style={{fontSize:14,color:S.i3}}>{T('Всего план:')} {totalPlanSales} · {daysInMonth} {T('дн.')}</span>}>
    <div style={{display:'grid',gridTemplateColumns:'160px 1fr 1fr 1fr',gap:4,padding:'8px 0',borderBottom:`1px solid ${S.ln}`,fontSize:14,color:S.i3,fontWeight:500}}>
      <span>{T('Канал')}</span><span style={{textAlign:'right'}}>{T('План продаж')}</span><span style={{textAlign:'right'}}>{T('В день')}</span><span style={{textAlign:'right'}}>{T('Плановый CPO')}</span>
    </div>
    {chDefs.map(c=>{const v=cp[c.k]||{};return<div key={c.k} style={{display:'grid',gridTemplateColumns:'160px 1fr 1fr 1fr',gap:4,padding:'10px 0',borderBottom:`1px solid ${S.ln}`,alignItems:'center'}}>
      <div><div style={{fontWeight:500,fontSize:16}}>{c.l}</div><div style={{fontSize:14,color:S.i3}}>{c.desc}</div></div>
      <span style={{textAlign:'right'}}><EdNum value={v.planSales} canEdit={ce} onSave={val=>upCp(c.k,'planSales',val)} style={{fontSize:14,fontWeight:500}}/></span>
      <span style={{textAlign:'right'}}><EdNum value={v.salesPerDay} canEdit={ce} onSave={val=>upCp(c.k,'salesPerDay',val)} style={{fontSize:16,color:S.i2}}/><span style={{fontSize:14,color:S.i3}}> {T('/день')}</span></span>
      <span style={{textAlign:'right'}}>$<EdNum value={v.planCpo} canEdit={ce} onSave={val=>upCp(c.k,'planCpo',val)} style={{fontSize:14,fontWeight:500}}/></span>
    </div>})}
  </CC>
  </>}
  </>
}

// ═══ План с декабря 2026: поля как в LH Daily «Plan New», CPO и итоги считаются как в LH Daily ═══
function ManualPlan({month,plan,ce,reload,days}){
  const d=plan.plan_detail||{};const der=derivePlan(d,days);const[err,setErr]=useState(null);const[showHist,setShowHist]=useState(false)
  const save=async(k,v)=>{setErr(null);const r=await savePlanField(month,k,v);if(!r.ok)setErr(r.error);reload()}
  const LBL=Object.fromEntries([...PLAN_FIELDS.spend.map(([k,l])=>[k,T('Бюджет')+' · '+T(l)]),...PLAN_FIELDS.sales.map(([k,l])=>[k,T('Продажи')+' · '+T(l)]),['salesNet',T('План продаж net')],['ads_budget',T('ADS бюджет')]])
  const money=k=>k==='ads_budget'||PLAN_FIELDS.spend.some(([x])=>x===k)
  const fv=(k,v)=>v==null?'—':(money(k)?'$':'')+Math.round(v).toLocaleString('ru-RU')
  const fmt=v=>v==null?'—':Math.round(v).toLocaleString('ru-RU')
  const row=(k,l,pre)=><div key={k} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'9px 0',borderBottom:`1px solid ${S.ln}`}}><span style={{fontSize:14,color:S.i2}}>{T(l)}</span><span style={{fontSize:15,fontWeight:500}}>{pre}<EdNum value={d[k]} canEdit={ce} onSave={v=>save(k,v)} style={{fontSize:15,fontWeight:500}}/></span></div>
  const tot=(l,v)=><div style={{display:'flex',justifyContent:'space-between',padding:'10px 0 0',fontSize:14,fontWeight:700}}><span>{l}</span><span>{v}</span></div>
  const hist=[...(plan.plan_history||[])].reverse()
  return<>
    <CC title={<span>{plan.month_label||month} · {days} {T('дней')}</span>} right={<span style={{fontSize:13,color:S.i3}}>{T('Переписать из LH Daily → «Plan New», колонка')} {month.slice(5,7)}.{month.slice(0,4)}</span>}>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:10}}>
        {[[T('План продаж (net)'),fmt(der.net)],['CPO Ads',der.cpoAds?'$'+fmt(der.cpoAds):'—'],['CPO Total',der.cpoTotal?'$'+fmt(der.cpoTotal):'—'],[T('Бюджет всего'),der.totalSpent?'$'+fmt(der.totalSpent):'—']].map(([l,v])=><div key={l} style={{background:S.bg,borderRadius:10,padding:'14px 16px'}}><div style={{fontSize:13,color:S.i3}}>{l}</div><div style={{fontSize:22,fontWeight:600,marginTop:2}}>{v}</div></div>)}
      </div>
      <div style={{fontSize:12,color:S.i4,marginTop:10,lineHeight:1.5}}>{T('CPO Ads = (Meta + Google + новые каналы) / их продажи. CPO Total = весь бюджет (реклама, Awareness, скидки, команда, сервисы) / план продаж net. Так же считает LH Daily. Эти цифры используют главная, недельный и месячный отчёты.')}</div>
    </CC>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(420px,100%),1fr))',gap:16}}>
      <CC title={T('Бюджет')}>
        {PLAN_FIELDS.spend.map(([k,l])=>row(k,l,'$'))}
        {tot(T('Итого бюджет'),'$'+fmt(der.totalSpent))}
        <div style={{fontSize:12,color:S.i3,marginTop:6}}>{T('из них реклама (Meta + Google + новые):')} ${fmt(der.paidSpent)}</div>
      </CC>
      <CC title={T('Продажи')}>
        {PLAN_FIELDS.sales.map(([k,l])=>row(k,l,''))}
        {tot(T('Итого по каналам (gross)'),fmt(der.gross))}
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'10px 0 0'}}><span style={{fontSize:14,fontWeight:700}}>{T('План продаж net')}<span style={{display:'block',fontSize:12,fontWeight:400,color:S.i3}}>{T('без One-time и «I just renew my data»; если пусто — равен gross')}</span></span><span style={{fontSize:15,fontWeight:700}}><EdNum value={d.salesNet} canEdit={ce} onSave={v=>save('salesNet',v)} style={{fontSize:15,fontWeight:700}}/></span></div>
      </CC>
    </div>
    {err&&<div style={{color:'#B42318',fontSize:13,marginBottom:12}}>{T('Ошибка: ')}{err}</div>}
    {hist.length>0&&<CC title={<button onClick={()=>setShowHist(!showHist)} style={{background:'none',border:'none',padding:0,fontSize:16,fontWeight:600,cursor:'pointer',fontFamily:'inherit',color:S.ink}}>{showHist?'▾ ':'▸ '}{L(`История изменений плана (${hist.length})`,`Plan change history (${hist.length})`)}</button>}>
      {showHist&&<div style={{display:'flex',flexDirection:'column',gap:6}}>{hist.map((h,i)=><div key={i} style={{fontSize:13,display:'flex',gap:10,flexWrap:'wrap'}}><span style={{color:S.i3,minWidth:110}}>{new Date(h.at).toLocaleString(L('ru-RU','en-US'),{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span><span style={{color:S.i3}}>{h.by||''}</span><span>{LBL[h.field]||h.field}: <span style={{color:S.i3,textDecoration:'line-through'}}>{fv(h.field,h.from)}</span> → <b>{fv(h.field,h.to)}</b></span></div>)}</div>}
    </CC>}
  </>
}

export default Plan
