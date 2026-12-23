import { useState } from 'react'
import { T, L } from '../pm/i18n'
import { supabase } from '../lib/supabase'
import { S, PROJ_ST, Chip, pct, Label, Ed, EdNum, EList, CItem, AddComment, cpoAdsOf, cpoTotalOf, PROJ_CATS, catOf, DECISIONS, ImageUpload, pillSelect, chipStyle } from '../lib/ui'
import TunePanel from '../pm/TunePanel'
import { MonthSalesTable } from '../pm/ProjectSales'
import { HEALTH, DIR_COLORS, isMe, weekLabel, Modal, btn as pbtn } from '../pm/pmlib'

function MonthlyReport({reports,projects,comments,mPlans,setMPlans,ce,reload,projSales,isA,onOpen}){const[tune,setTune]=useState(false);const[salesTune,setSalesTune]=useState(false);const[sq,setSq]=useState('');const[tq,setTq]=useState('');const[tscope,setTscope]=useState('month');const[detail,setDetail]=useState(null);const fdm=(d)=>{if(!d)return'';const p=String(d).split('-');return p.length===3?`${p[2]}.${p[1]}.${p[0].slice(2)}`:d};
  const[year,setYear]=useState(2026);const[month,setMonth]=useState(null);const[compare,setCompare]=useState(null)
  const[mData,setMData]=useState({});const[loading,setLoading]=useState(false);const[churnCmp,setChurnCmp]=useState(null);const[expandedWeekly,setExpandedWeekly]=useState({});const[metricsCmp,setMetricsCmp]=useState(null);const[localStatus,setLocalStatus]=useState(null);const[catFilter,setCatFilter]=useState(()=>{try{return localStorage.getItem('lh_monthly_cat')||'all'}catch(e){return'all'}})
  const months=[T('Январь'),T('Февраль'),T('Март'),T('Апрель'),T('Май'),T('Июнь'),T('Июль'),T('Август'),T('Сентябрь'),T('Октябрь'),T('Ноябрь'),T('Декабрь')]

  const loadMonth=async(y,m)=>{const key=`${y}-${String(m+1).padStart(2,'0')}`;if(mData[key])return mData[key];setLoading(true);try{const r=await fetch(`/api/monthly?month=${key}`);const d=await r.json();const weeks=reports.filter(r=>r.week_start?.startsWith(key)).sort((a,b)=>a.week_start.localeCompare(b.week_start));const result={...d,weeks,key};setMData(prev=>({...prev,[key]:result}));return result}catch(e){console.error(e)}finally{setLoading(false)}}
  const selectMonth=async(m)=>{setMonth(m);setLocalStatus(null);const key=`${year}-${String(m+1).padStart(2,'0')}`;if(!mData[key])await loadMonth(year,m)}
  const selectCompare=async(y,m)=>{await loadMonth(y,m);setCompare({year:y,month:m})}

  const sel=month!=null?mData[`${year}-${String(month+1).padStart(2,'0')}`]:null
  const plan=sel?mPlans.find(p=>p.id===sel.key):null

  const Spark=({data,color})=>{if(!data||data.length<2)return null;const mn=Math.min(...data),mx=Math.max(...data),rng=mx-mn||1;const pts=data.map((v,i)=>`${4+i*(72/(data.length-1))},${22-((v-mn)/rng)*18}`).join(' ');return<svg width={80} height={26} viewBox="0 0 80 26" style={{verticalAlign:'middle'}}><polyline points={pts} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"/>{data.map((v,i)=><circle key={i} cx={4+i*(72/(data.length-1))} cy={22-((v-mn)/rng)*18} r={2.5} fill="#fff" stroke={color} strokeWidth={1.5}/>)}</svg>}

  const savePlan=async(field,val)=>{if(!sel)return;const id=sel.key;const{data:ex}=await supabase.from('monthly_plans').select('id').eq('id',id).maybeSingle();if(!ex){const ml=months[parseInt(id.split('-')[1])-1]+' '+id.split('-')[0];const{error:ie}=await supabase.from('monthly_plans').insert({id,month_label:ml,days_in_month:new Date(parseInt(id.split('-')[0]),parseInt(id.split('-')[1]),0).getDate()});if(ie){alert(T('Ошибка создания: ')+ie.message);return}};const{error}=await supabase.from('monthly_plans').update({[field]:val,updated_at:new Date().toISOString()}).eq('id',id);if(error){alert(T('Ошибка сохранения: ')+error.message);return};const{data:fresh}=await supabase.from('monthly_plans').select('*').order('id');if(fresh)setMPlans(fresh)}
  const saveText=async(field,val)=>{if(!sel)return;const id=sel.key;const{data:ex}=await supabase.from('monthly_plans').select('id').eq('id',id).maybeSingle();if(!ex){const ml=months[parseInt(id.split('-')[1])-1]+' '+id.split('-')[0];const{error:ie}=await supabase.from('monthly_plans').insert({id,month_label:ml,days_in_month:new Date(parseInt(id.split('-')[0]),parseInt(id.split('-')[1]),0).getDate()});if(ie){alert(T('Ошибка создания: ')+ie.message);return}};const{error}=await supabase.from('monthly_plans').update({[field]:val,updated_at:new Date().toISOString()}).eq('id',id);if(error){alert(T('Ошибка сохранения: ')+error.message);return};const{data:fresh}=await supabase.from('monthly_plans').select('*').order('id');if(fresh)setMPlans(fresh)}
  const getSummaries=()=>plan?.project_summaries||{}
  const saveSummary=(pid,field,val)=>{const s={...getSummaries()};if(!s[pid])s[pid]={};s[pid][field]=val;saveText('project_summaries',s)}
  const pctD=(f,p)=>p&&f?Math.round((f-p)/p*100):null

  // ═══ MONTH PICKER ═══
  if(month==null)return<>
    <Label>Monthly Report</Label>
    <div style={{display:'flex',gap:8,marginBottom:22}}>{[2026,2027].map(y=><button key={y} onClick={()=>setYear(y)} style={chipStyle(year===y)}>{y}</button>)}</div>
    <div className='lh-grid4' style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12}} className="lh-kpi">
      {months.map((m,i)=>{const now=new Date();const hasData=(year<now.getFullYear())||(year===now.getFullYear()&&i<=now.getMonth());return<button key={i} onClick={()=>hasData&&selectMonth(i)} style={{padding:'18px 16px',borderRadius:14,border:'none',cursor:hasData?'pointer':'default',background:hasData?'#fff':'#F7F8F9',boxShadow:hasData?S.sh:'none',fontSize:16,fontWeight:600,color:hasData?S.ink:'#C4C8CD',opacity:hasData?1:.5}}>{m}</button>})}
    </div>
  </>

  if(!sel)return<div style={{padding:40,textAlign:'center',color:S.i3}}>{loading?T('Загрузка...'):T('Нет данных')}</div>

  // ═══ COMPUTED VALUES ═══
  const ws=sel.weeks||[];const wSales=ws.map(w=>w.metrics?.totalSales||0);const wCpoAds=ws.map(w=>w.metrics?.cpoAdsOverride??cpoAdsOf(w.channels)??0);const wCpoTotal=ws.map(w=>w.metrics?.cpoTotalOverride??cpoTotalOf(w.metrics)??0)
  const cpoAds=sel.paidSales>0?Math.round(sel.adSpend/sel.paidSales):null
  const cpoTotal=sel.totalSales>0?Math.round((sel.totalSpentBM||0)/sel.totalSales):null
  const monthComments=comments.filter(c=>c.week_start?.startsWith(sel.key))
  // месяцы по октябрь 2026 включительно «заморожены»: задачи и описания берутся из снимка, прогресс по задачам не показываем
  const FROZEN_UNTIL='2026-10'; const frozen=sel.key<=FROZEN_UNTIL; const snap=Array.isArray(plan?.projects_snapshot)?plan.projects_snapshot:null
  const monthWeeks=(()=>{const [y,m]=sel.key.split('-').map(Number);const out=[];const d=new Date(y,m-1,1,12);d.setDate(d.getDate()-((d.getDay()+6)%7));while(true){const e=new Date(d);e.setDate(e.getDate()+6);if(e.getMonth()===m-1&&e.getFullYear()===y)out.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));else if(out.length||e>new Date(y,m,1))break;d.setDate(d.getDate()+7);if(out.length>6)break}return out})()
  const monthCommentsAll=comments.filter(c=>monthWeeks.includes(String(c.week_start).slice(0,10))||c.week_start?.startsWith(sel.key))
  // ── какие задачи в месячном итоге: активные проекты верхнего уровня + завершённые с отчётами за месяц автоматически,
  //    любые другие задачи/подзадачи — по выбору (shown_key_projects), выключенные — hidden_key_projects; «в ожидании» — отдельная вкладка
  const hidK=plan?.hidden_key_projects||[],shownK=plan?.shown_key_projects||[],extraP=plan?.extra_projects||[]
  const pById=Object.fromEntries(projects.map(p=>[p.id,p]))
  const kidsOf=(p)=>projects.filter(x=>x.parent_id===p.id&&!x.archived_at)
  const hasMonthRep=(ids)=>monthCommentsAll.some(c=>ids.includes(c.project_id))
  const autoM=(p)=>{if(!p||p.archived_at)return false;if(p.parent_id){const par=pById[p.parent_id];if(!par||par.archived_at||hidK.includes(par.id)||!(shownK.includes(par.id)||autoM(par)))return false;return p.status!=='wait'&&(p.status!=='done'||hasMonthRep([p.id]))}if(extraP.includes(p.id))return true;if(p.status==='done')return hasMonthRep([p.id,...kidsOf(p).map(x=>x.id)]);return p.status!=='wait'}
  const isShownM=(p)=>hidK.includes(p.id)?false:p._frozen?true:(shownK.includes(p.id)||autoM(p))
  const keyProjects=frozen&&snap?snap.map(e=>({...e,_cur:e.cur_id||e.id,_frozen:true})):projects.filter(p=>isShownM(p)||(!p.archived_at&&!p.parent_id&&p.status!=='done'))
  const shownIdsM=new Set(keyProjects.filter(p=>isShownM(p)).map(p=>p.id))
  // подпроекты, чей родитель тоже в отчёте, показываем внутри карточки родителя («▸ Подпроекты»)
  const nestedIds=new Set(frozen?[]:keyProjects.filter(p=>p.parent_id&&shownIdsM.has(p.id)&&shownIdsM.has(p.parent_id)).map(p=>p.id))
  const kidsShown=(p)=>keyProjects.filter(k=>k.parent_id===p.id&&nestedIds.has(k.id)).sort((a,b)=>String(a.id).localeCompare(String(b.id)))
  const waitM=frozen?[]:keyProjects.filter(p=>!isShownM(p)&&p.status==='wait'&&!hidK.includes(p.id))
  const hiddenM=keyProjects.filter(p=>!isShownM(p)&&!waitM.includes(p))
  const dirOfP=(p)=>p.parent_id&&!p.category&&pById[p.parent_id]?catOf(pById[p.parent_id]):catOf(p)
  const setShownM=async(ids,show)=>{const nh=hidK.filter(x=>!ids.includes(x)),ns=shownK.filter(x=>!ids.includes(x));ids.forEach(id=>{const p=pById[id];if(frozen||!p){if(!show)nh.push(id);return}if(show&&!autoM(p))ns.push(id);if(!show&&autoM(p))nh.push(id)});await saveText('hidden_key_projects',nh);await saveText('shown_key_projects',ns)}
  const famIdsOf=(p)=>p._frozen?[p._cur]:[p.id,...kidsOf(p).filter(x=>!shownIdsM.has(x.id)).map(x=>x.id)]
  const sortBase=(p)=>p.parent_id&&pById[p.parent_id]?(pById[p.parent_id].sort_order||0):(p.sort_order||0)
  const moveProj=async(list,idx,dir)=>{const to=idx+dir;if(to<0||to>=list.length)return;const ids=list.map(p=>p.id);[ids[idx],ids[to]]=[ids[to],ids[idx]];const res=await Promise.all(ids.map((id,i)=>supabase.from('projects').update({sort_order:(i+1)*10}).eq('id',id)));const err=res.find(r=>r.error);if(err)alert(T('Ошибка сортировки: ')+err.error.message);reload()}
  const setCat=v=>{setCatFilter(v);try{localStorage.setItem('lh_monthly_cat',v)}catch(e){}}
  const blockers=projects.filter(p=>!p.archived_at&&(p.status==='blocked'||p.status==='risk'))
  const summaries=getSummaries()

  return<>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,flexWrap:'wrap',gap:8}}>
      <button onClick={()=>setMonth(null)} style={{fontSize:14,color:S.gd,background:'none',border:'none',cursor:'pointer',fontWeight:500}}>{T('← Назад к месяцам')}</button>
      <div style={{display:'flex',gap:8}}>
        {!compare&&<button onClick={()=>selectCompare(year,month>0?month-1:11)} style={{fontSize:14,padding:'8px 14px',borderRadius:8,border:`1px solid ${S.ln}`,background:'#fff',cursor:'pointer',fontWeight:500,color:S.i2}}>{T('Сравнить')}</button>}
        {compare&&<><select value={`${compare.year}-${compare.month}`} onChange={async e=>{const[cy,cm2]=e.target.value.split('-').map(Number);await selectCompare(cy,cm2)}} style={{padding:'8px 12px',borderRadius:8,border:`1px solid ${S.ln}`,fontSize:14,fontWeight:500}}>{months.map((mn,mi)=><option key={mi} value={`${year}-${mi}`}>{mn} {year}</option>)}</select><button onClick={()=>setCompare(null)} style={{fontSize:14,padding:'8px 14px',borderRadius:8,border:'none',background:'#FFEEEA',cursor:'pointer',fontWeight:500,color:'#A71F00'}}>{T('Убрать')}</button></>}
      </div>
    </div>

    {/* ═══ 1. STATUS ═══ */}
    <div className='lh-mplate' style={{background:(localStatus||plan?.status)==='red'?'linear-gradient(180deg,#DD2A02,#A71F00)':(localStatus||plan?.status)==='green'?'linear-gradient(180deg,#6E9B0E,#497B02)':'linear-gradient(180deg,#F18B0E,#B76400)',borderRadius:14,padding:32,color:'#fff',marginBottom:22}}>
      {ce?<select value={localStatus||plan?.status||'yellow'} onChange={e=>{setLocalStatus(e.target.value);savePlan('status',e.target.value)}} style={{fontSize:14,fontWeight:500,padding:'8px 16px',borderRadius:999,border:'none',cursor:'pointer',color:'#fff',background:(localStatus||plan?.status)==='green'?'#6E9B0E':(localStatus||plan?.status)==='red'?'#DD2A02':'#F18B0E'}}><option value='green'>{T('зелёный')}</option><option value='yellow'>{T('жёлтый')}</option><option value='red'>{T('красный')}</option></select>:<Chip bg={(localStatus||plan?.status)==='green'?'#6E9B0E':(localStatus||plan?.status)==='red'?'#DD2A02':'#F18B0E'} tx='#fff'>{(localStatus||plan?.status)==='green'?T('зелёный'):(localStatus||plan?.status)==='red'?T('красный'):T('жёлтый')}</Chip>}
      <h2 className='lh-title' style={{fontSize:28,fontWeight:700,margin:'12px 0 8px'}}>Growth report · {months[month]} {year}</h2>
      <Ed value={plan?.status_description||''} canEdit={ce} onSave={v=>saveText('status_description',v)} ph={T("Краткое описание статуса месяца...")} style={{fontSize:14,color:'rgba(255,255,255,.8)'}}/>
    </div>

    {/* ═══ 2. METRICS CARDS + COMPARISON ═══ */}
    {(()=>{const mc=metricsCmp!=null?metricsCmp:null;const mcKey=mc!=null?`${year}-${String(mc+1).padStart(2,'0')}`:null;const mcData=mcKey?mData[mcKey]:null;const mcCpoAds=mcData&&mcData.paidSales>0?Math.round(mcData.adSpend/mcData.paidSales):null;const mcCpoTotal=mcData&&mcData.totalSales>0?Math.round((mcData.totalSpentBM||0)/mcData.totalSales):null
    return<div className='lh-mteal' style={{background:'linear-gradient(180deg,#0F6E5E,#0B5548)',borderRadius:14,padding:'28px 32px',color:'#fff',marginBottom:22}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
        <div style={{display:'flex',alignItems:'center',gap:12}}><span style={{fontSize:14,fontWeight:600,color:'rgba(255,255,255,.5)',letterSpacing:'.06em',textTransform:'uppercase'}}>{T('Метрики · факт vs план')}</span>{plan?.is_closed&&<span style={{fontSize:12,padding:'3px 10px',borderRadius:999,background:'rgba(255,255,255,.2)',color:'#fff'}}>{T('закрыт')}</span>}<a href='https://docs.google.com/spreadsheets/d/1FkXG0k97T-7uxLYdSh3eHHqKBaOiPRGnUQKQTcziXAs/edit?gid=489474941#gid=489474941' target='_blank' rel='noopener' style={{fontSize:12,padding:'4px 12px',borderRadius:8,background:'rgba(255,255,255,.15)',color:'#fff',textDecoration:'none',border:'1px solid rgba(255,255,255,.25)',cursor:'pointer',fontWeight:500}}>{T('Финансовый отчёт ↗')}</a></div>
        <div style={{display:'flex',alignItems:'center',gap:8}}>{ce&&!plan?.is_closed&&<button onClick={async()=>{if(!confirm(T('Закрыть месяц? Метрики будут зафиксированы.')))return;await savePlan('is_closed',true);await savePlan('closed_sales',sel.totalSales);await savePlan('closed_cpo_ads',cpoAds);await savePlan('closed_cpo_total',cpoTotal);await savePlan('closed_budget',sel.totalSpentBM)}} style={{fontSize:12,padding:'4px 12px',borderRadius:8,border:'1px solid rgba(255,255,255,.3)',background:'transparent',color:'#fff',cursor:'pointer'}}>{T('Закрыть месяц')}</button>}{ce&&plan?.is_closed&&<button onClick={()=>savePlan('is_closed',false)} style={{fontSize:12,padding:'4px 12px',borderRadius:8,border:'1px solid rgba(255,255,255,.3)',background:'transparent',color:'#fff',cursor:'pointer'}}>{T('Открыть')}</button>}
        <div style={{display:'flex',alignItems:'center',gap:8}}><span style={{fontSize:12,color:'rgba(255,255,255,.4)'}}>vs:</span><select value={mc!=null?mc:''} onChange={async e=>{const v=e.target.value;if(v===''){setMetricsCmp(null);return};const mi=Number(v);setMetricsCmp(mi);const k=`${year}-${String(mi+1).padStart(2,'0')}`;if(!mData[k])await loadMonth(year,mi)}} style={{font:'500 12px/1 Inter,sans-serif',padding:'4px 8px',borderRadius:8,border:'1px solid rgba(255,255,255,.3)',background:'rgba(255,255,255,.15)',cursor:'pointer'}}><option value=''>{T('без сравнения')}</option>{months.map((mn,mi)=>mi!==month&&<option key={mi} value={mi}>{mn}</option>)}</select></div></div>
      </div>
      <div className='lh-grid4' style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:24}}>
        {[{l:T('Продажи'),f:plan?.is_closed?plan.closed_sales:sel.totalSales,p:plan?.total_plan,pk:'total_plan',sp:wSales,inv:false,cf:mcData?.totalSales},{l:'CPO Ads',f:plan?.override_cpo_ads!=null?plan.override_cpo_ads:(plan?.is_closed?plan.closed_cpo_ads:cpoAds),p:plan?.plan_cpo_ads,pk:'plan_cpo_ads',ok:'override_cpo_ads',sp:wCpoAds,inv:true,pre:'$',cf:mcCpoAds},{l:'CPO Total',f:plan?.override_cpo_total!=null?plan.override_cpo_total:(plan?.is_closed?plan.closed_cpo_total:cpoTotal),p:plan?.plan_cpo_total,pk:'plan_cpo_total',ok:'override_cpo_total',sp:wCpoTotal,inv:true,pre:'$',cf:mcCpoTotal},{l:T('Бюджет'),f:plan?.override_budget!=null?plan.override_budget:(plan?.is_closed?plan.closed_budget:(sel.totalSpentBM||0)),p:sel.key>='2026-12'?(plan?.plan_budget??plan?.ads_budget):plan?.ads_budget,pk:sel.key>='2026-12'?'plan_budget':'ads_budget',ok:'override_budget',sp:ws.map(w=>w.metrics?.totalSpentBM||0),inv:true,pre:'$',cf:mcData?.totalSpentBM}].map((x,i)=>{const d=pctD(x.f,x.p);const isGood=x.inv?(d&&d<0):(d&&d>0);const cd=x.cf!=null&&x.f!=null&&x.cf!==0?Math.round((x.f-x.cf)/x.cf*100):null;const cGood=x.inv?(cd&&cd<0):(cd&&cd>0)
          return<div key={i}>
          <div style={{fontSize:14,color:'rgba(255,255,255,.6)',marginBottom:8}}>{x.l}</div>
          <div style={{display:'flex',alignItems:'baseline',gap:10}}><span className='lh-num' style={{fontSize:36,fontWeight:600}}>{x.pre||''}<EdNum value={x.f} canEdit={ce} onSave={v=>savePlan(x.ok,v)} style={{fontSize:36,fontWeight:600,color:'#fff'}}/></span><Spark data={x.sp} color={d==null?'rgba(255,255,255,.4)':isGood?'#AAD34F':'#FF8A6F'}/></div>
          <div style={{fontSize:13,color:'rgba(255,255,255,.45)',marginTop:6}}>{T('план')} <EdNum value={x.p} canEdit={ce} onSave={v=>savePlan(x.pk,v)} style={{fontSize:13,color:'rgba(255,255,255,.45)'}}/>{d!=null&&<span style={{marginLeft:6,fontWeight:600,color:isGood?'#AAD34F':'#FF8A6F'}}>{d>0?'+':''}{d}%</span>}</div>
          {mc!=null&&<div style={{fontSize:12,color:'rgba(255,255,255,.35)',marginTop:4}}>{months[mc]?.slice(0,3)}: {x.pre||''}{x.cf?.toLocaleString()||'—'}{cd!=null&&<span style={{marginLeft:6,fontWeight:600,color:cGood?'#AAD34F':'#FF8A6F'}}>{cd>0?'+':''}{cd}%</span>}</div>}
        </div>})}
      </div>
    </div>})()}



    {/* ═══ 3. CHURN RATE ═══ */}
    {(()=>{const churnFields=[{k:'churn_base',l:T('Активная база'),isBs:true},{k:'churn_total',l:T('Общий отток')},{k:'churn_0_12',l:T('Отток в шт.'),isBs:true},{k:'churn_0_3',l:T('Отток 0–3 мес')},{k:'churn_4_6',l:T('Отток 4–6 мес')},{k:'churn_7_12',l:T('Отток 7–12 мес')},{k:'churn_13_24',l:T('Отток 13–24 мес')},{k:'churn_25p',l:T('Отток 25+ мес')}];const cc=churnCmp!=null?churnCmp:(month>0?month-1:11);const cmpKey=`${year}-${String(cc+1).padStart(2,'0')}`;const cmpPlan=mPlans.find(p=>p.id===cmpKey)
      return<div style={{background:S.sf,borderRadius:14,boxShadow:S.sh,padding:22,marginBottom:22}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
          <div style={{fontSize:14,fontWeight:600,color:S.i3,letterSpacing:'.06em',textTransform:'uppercase'}}>Churn rate · {months[month]} {year}</div>
          <div style={{display:'flex',alignItems:'center',gap:8}}><span style={{fontSize:13,color:'#9AA0A6'}}>vs:</span><select value={cc} onChange={e=>setChurnCmp(Number(e.target.value))} style={{font:'500 13px/1 Inter,sans-serif',padding:'6px 10px',borderRadius:8,border:`1px solid ${S.ln}`,cursor:'pointer'}}>{months.map((mn,mi)=>{const k=`${year}-${String(mi+1).padStart(2,'0')}`;const has=mPlans.some(p=>p.id===k);return<option key={mi} value={mi}>{mn} {year}{has?'':T(' (нет данных)')}</option>})}</select></div>
        </div>
        <div className='lh-grid4' style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}} className='lh-grid4'>
          {churnFields.map(f=>{const val=plan?.[f.k];const prev=cmpPlan?.[f.k];const d=val!=null&&prev!=null&&prev!==0?(f.isBs?((val-prev)/prev*100):(val-prev)):null;const dStr=d!=null?(f.isBs?(d>0?'+':'')+d.toFixed(1)+'%':(d>0?'+':'')+d.toFixed(1)+'pp'):null;const isGood=f.k==='churn_base'?(d&&d>0):(d&&d<0)
            return<div key={f.k} style={{background:'#F7F8F9',borderRadius:10,padding:'14px 12px'}}><div style={{fontSize:13,color:S.i3,marginBottom:4}}>{f.l}</div><div className='lh-num' style={{fontSize:22,fontWeight:600}}><EdNum value={val} canEdit={ce} onSave={v=>savePlan(f.k,v)} style={{fontSize:22,fontWeight:600}}/>{!f.isBs&&val!=null&&<span style={{fontSize:16,fontWeight:500}}>%</span>}</div><div style={{fontSize:12,color:'#9AA0A6',marginTop:4}}>{months[cc]?.slice(0,3)}: {prev!=null?(f.isBs?prev.toLocaleString():prev+'%'):'—'} {dStr&&<span style={{fontWeight:700,fontSize:14,color:isGood?'#1B8A00':'#DD2A02'}}>{dStr}</span>}</div></div>})}
        </div>
      </div>})()}

        {/* ═══ 4. CHANNELS — fully editable ═══ */}
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
      <span style={{fontSize:14,fontWeight:600,color:S.i3,letterSpacing:'.06em',textTransform:'uppercase'}}>{T('Каналы')}</span>
      {ce&&<select onChange={e=>{if(!e.target.value)return;const hc=plan?.hidden_channels||[];const next=hc.includes(e.target.value)?hc:([...hc,e.target.value]);saveText('hidden_channels',next);e.target.value=''}} style={{padding:'4px 8px',borderRadius:8,border:`1px solid ${S.ln}`,fontSize:12,cursor:'pointer'}}><option value="">{T('скрыть канал...')}</option>{(sel.channels||[]).filter(ch2=>!(plan?.hidden_channels||[]).includes(ch2.name)).map(ch2=><option key={ch2.name} value={ch2.name}>{ch2.name}</option>)}</select>}
    </div>
    {(plan?.hidden_channels||[]).length>0&&ce&&<div style={{marginBottom:8,display:'flex',gap:4,flexWrap:'wrap'}}><span style={{fontSize:12,color:S.i3}}>{T('Скрытые:')}</span>{(plan?.hidden_channels||[]).map(n=><button key={n} onClick={()=>saveText('hidden_channels',(plan?.hidden_channels||[]).filter(x=>x!==n))} style={{fontSize:12,padding:'2px 8px',borderRadius:6,border:`1px solid ${S.ln}`,background:'#F7F8F9',cursor:'pointer'}}>{n} ↩</button>)}</div>}
    <div style={{background:'#fff',borderRadius:14,boxShadow:S.sh,padding:'6px 12px',marginBottom:22}}>
      <table style={{width:'100%',borderCollapse:'collapse',fontSize:14}}><thead><tr style={{borderBottom:`1px solid ${S.ln}`}}>{[T('Канал'),'Sales',T('План'),'%','CPO',T('CPO план'),'Spent'].map(h=><th key={h} style={{textAlign:h===T('Канал')?'left':'right',fontSize:13,fontWeight:600,textTransform:'uppercase',letterSpacing:'.08em',color:S.i3,padding:'10px 12px'}}>{h}</th>)}</tr></thead>
      <tbody>{(sel.channels||[]).filter(c=>(c.sales>0||c.spent>0)&&!(plan?.hidden_channels||[]).includes(c.name)).map((c,i)=>{const cp2=(plan?.channel_plans||{})[c.name?.toLowerCase?.()]||{};const ps=cp2.planSales||null;const pct=ps&&c.sales?Math.round(c.sales/ps*100):null;const cpo=c.spent&&c.sales?Math.round(c.spent/c.sales):null;return<tr key={i} style={{borderBottom:'1px solid #E4E6E9'}}>
        <td style={{padding:12,fontWeight:600}}>{c.name}</td>
        <td style={{padding:12,textAlign:'right'}}><EdNum value={c.sales} canEdit={ce} onSave={v=>{const chs=[...(sel.channels||[])];chs[i]={...chs[i],sales:v};saveText('channel_overrides',chs)}} style={{fontWeight:600}}/></td>
        <td style={{padding:12,textAlign:'right'}}><EdNum value={ps} canEdit={ce} onSave={v=>{const cp3={...(plan?.channel_plans||{})};const k=c.name?.toLowerCase?.();cp3[k]={...(cp3[k]||{}),planSales:v};savePlan('channel_plans',cp3)}} style={{color:S.i3}}/></td>
        <td style={{padding:12,textAlign:'right'}}>{pct?<span style={{fontWeight:600,color:pct>=90?'#497B02':pct>=60?'#F18B0E':'#A71F00'}}>{pct}%</span>:'—'}</td>
        <td style={{padding:12,textAlign:'right'}}><EdNum value={cpo} canEdit={ce} prefix="$" onSave={v=>{const chs=[...(sel.channels||[])];chs[i]={...chs[i],cpo:v};saveText('channel_overrides',chs)}} style={{color:S.i2}}/></td>
        <td style={{padding:12,textAlign:'right'}}><EdNum value={cp2.planCpo} canEdit={ce} prefix="$" onSave={v=>{const cp3={...(plan?.channel_plans||{})};const k=c.name?.toLowerCase?.();cp3[k]={...(cp3[k]||{}),planCpo:v};savePlan('channel_plans',cp3)}} style={{color:S.i3}}/></td>
        <td style={{padding:12,textAlign:'right'}}><EdNum value={c.spent} canEdit={ce} prefix="$" onSave={v=>{const chs=[...(sel.channels||[])];chs[i]={...chs[i],spent:v};saveText('channel_overrides',chs)}} style={{color:S.i3}}/></td>
      </tr>})}</tbody></table>
    </div>

    {/* ═══ 5. KEY PROJECTS — add/remove + structured ═══ */}
    {!frozen&&(()=>{
      // таблица продаж настраивается отдельно от карточек: monthly_plans.sales_projects (пусто = те же проекты, что в итогах месяца)
      const salesSel=Array.isArray(plan?.sales_projects)?plan.sales_projects:null
      const defIds=keyProjects.filter(p=>isShownM(p)&&!nestedIds.has(p.id)).map(p=>p.id)
      const curIds=salesSel??defIds
      const byOrder=(a,b)=>sortBase(a)-sortBase(b)||String(a.parent_id||a.id).localeCompare(String(b.parent_id||b.id))||(a.parent_id?1:0)-(b.parent_id?1:0)||String(a.id).localeCompare(String(b.id))
      const list=projects.filter(p=>curIds.includes(p.id)).sort(byOrder)
      const toggle=(ids,on)=>{const base=curIds.filter(x=>!ids.includes(x));saveText('sales_projects',on?[...base,...ids]:base)}
      const qq=sq.trim().toLowerCase();const match=p=>!qq||[p.name,p.id,p.owner].some(v=>String(v||'').toLowerCase().includes(qq))
      const pool=projects.filter(p=>!p.archived_at||curIds.includes(p.id))
      const groups=salesTune?PROJ_CATS.map(cat=>{const items=[];pool.filter(p=>dirOfP(p)===cat.v&&(!p.parent_id||!pool.some(x=>x.id===p.parent_id))).sort(byOrder).forEach(p=>{const subs=pool.filter(x=>x.parent_id===p.id&&match(x)).sort(byOrder);const it=(x,sub)=>{const ps=PROJ_ST[x.status]||PROJ_ST.wait;const v=(projSales||[]).find(r=>r.project_id===x.id&&String(r.month).slice(0,7)===sel.key);return{id:x.id,name:x.name,sub,on:curIds.includes(x.id),meta:x.id+' · '+(x.owner||'—')+(x.baseline!=null||x.expected_sales!=null?L(' · есть цель',' · has goal'):'')+(v?L(` · продажи ${v.sales}`,` · sales ${v.sales}`):''),badge:[ps.l,ps.bg,ps.tx]}};if(match(p)||subs.length)items.push(it(p,false));subs.forEach(x=>items.push(it(x,true)))});return{key:cat.v,label:cat.l,color:DIR_COLORS[cat.v],items}}):[]
      return<>
        <MonthSalesTable projects={list} allProjects={projects} sales={projSales||[]} month={sel.key} isA={isA} reload={reload} onOpen={(id)=>setDetail(id)} onTune={isA?()=>{setSq('');setSalesTune(true)}:null}/>
        {salesTune&&<TunePanel title={T('Продажи проектов: что показывать')} period={sel.label||sel.key} hint={T('Выбери проекты и подзадачи для таблицы продаж этого месяца. Выбор не влияет на карточки проектов выше. Изменения сохраняются сразу и видны всем.')}
          toolbar={<input value={sq} onChange={e=>setSq(e.target.value)} placeholder={T('Найти задачу')} style={{height:34,border:`1px solid ${S.ln}`,borderRadius:10,padding:'0 10px',fontSize:13,fontFamily:'inherit'}}/>}
          groups={groups} onClose={()=>setSalesTune(false)} onToggle={id=>toggle([id],!curIds.includes(id))} onSetMany={(ids,hide)=>toggle(ids,!hide)}
          footer={<span style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>{L(`в таблице: ${curIds.length}`,`in table: ${curIds.length}`)}{salesSel&&<button onClick={()=>saveText('sales_projects',null)} style={{background:'none',border:'none',padding:0,fontSize:12,color:'#2D63C8',cursor:'pointer',fontFamily:'inherit'}}>{T('сбросить: как в итогах месяца')}</button>}</span>}/>}
      </>})()}
    {frozen&&<div style={{background:'#F7F8F9',borderRadius:12,padding:'12px 16px',fontSize:13,color:S.i3,marginBottom:16}}>{T('Архивный месяц: задачи и описания показаны так, как были в отчёте. Прогресс по задачам для этого периода не считается.')}</div>}
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginBottom:12}}>
      <span style={{fontSize:12,fontWeight:600,color:S.i3,letterSpacing:'.07em',textTransform:'uppercase',whiteSpace:'nowrap'}}>{T('Проекты · месячный итог')}</span>
      {ce&&<div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
        <button onClick={()=>setTune(true)} style={{padding:'0 14px',height:36,borderRadius:10,border:`1px solid ${S.ln}`,fontSize:13,fontWeight:600,cursor:'pointer',background:'#fff'}}>{T('⚙ Настроить отчёт')}{hiddenM.length?L(` · скрыто ${hiddenM.length}`, ` · hidden ${hiddenM.length}`):''}</button>
      </div>}
      {detail&&(()=>{const p=keyProjects.find(x=>x.id===detail)||projects.find(x=>x.id===detail);if(!p)return null;const sm=summaries[p.id]||{};const fids=famIdsOf(p);const pc=monthCommentsAll.filter(c=>fids.includes(c.project_id)).sort((a,b)=>String(a.week_start).localeCompare(String(b.week_start)));const dec=DECISIONS.find(d=>d.v===sm.decision)
        const Row=({l,v})=><div style={{display:'grid',gridTemplateColumns:'110px 1fr',gap:12,padding:'9px 0',borderBottom:'1px solid #F1F2F4',fontSize:14}}><span style={{color:S.i3,fontSize:12,fontWeight:600,letterSpacing:'.04em',textTransform:'uppercase',paddingTop:2}}>{l}</span><span style={{whiteSpace:'pre-wrap',lineHeight:1.5,color:v?S.ink:S.i3}}>{v||'—'}</span></div>
        return<Modal title={p.name} sub={(sel.label||sel.key)+' · '+(p.owner||'')} width={720} onClose={()=>setDetail(null)} footer={<><button onClick={()=>{setDetail(null);onOpen&&onOpen(p._cur||p.id)}} style={pbtn(false)}>{T('Открыть проект')}</button><button onClick={()=>setDetail(null)} style={pbtn(true)}>{T('Закрыть')}</button></>}>
          <div><Row l={T('Обещали')} v={p.promised}/><Row l={T('Факт')} v={sm.fact}/><Row l={T('Вывод')} v={sm.conclusion}/><Row l={T('Решение')} v={dec?dec.l:sm.decision}/><Row l={T('Дальше')} v={sm.next}/></div>
          <div style={{display:'flex',flexDirection:'column',gap:10}}><span style={{fontSize:13,fontWeight:700,color:S.i2}}>{T('Недельные отчёты за месяц')} · {pc.length}</span>
            {!pc.length&&<span style={{fontSize:13,color:S.i3}}>{T('Отчётов за этот месяц нет.')}</span>}
            {pc.map(cm=><div key={cm.id} style={{background:'#F7F9FA',borderRadius:10,padding:'10px 12px',display:'flex',flexDirection:'column',gap:4}}><span style={{fontSize:12,color:S.i3}}>{weekLabel(String(cm.week_start).slice(0,10))} · {cm.author}{cm.health?' · '+HEALTH[cm.health][0]:''}</span><span style={{fontSize:14,lineHeight:1.5,whiteSpace:'pre-wrap'}}>{cm.full_text}</span></div>)}
          </div>
        </Modal>})()}
      {tune&&(()=>{const qq=tq.trim().toLowerCase();const match=p=>!qq||[p.name,p.id,p.owner].some(v=>String(v||'').toLowerCase().includes(qq))
        const relevant=p=>frozen||tscope==='all'||isShownM(p)||['progress','test','test_prep','risk','blocked'].includes(p.status)||hasMonthRep([p.id])
        const item=(p,sub)=>{const n=monthCommentsAll.filter(c=>(sub?[p.id]:famIdsOf(p)).includes(c.project_id)).length;const ps=PROJ_ST[p.status]||PROJ_ST.wait;return{id:p.id,name:p.name,sub,meta:p.id+' · '+(p.owner||'—')+' · '+(n?L(`отчётов за месяц: ${n}`, `reports this month: ${n}`):T('нет отчётов за месяц')),on:isShownM(p),badge:[ps.l,ps.bg,ps.tx]}}
        const pool=frozen?keyProjects:projects.filter(p=>!p.archived_at||isShownM(p))
        const tops=pool.filter(p=>frozen||!p.parent_id||!pool.some(x=>x.id===p.parent_id)).sort((a,b)=>sortBase(a)-sortBase(b)||String(a.id).localeCompare(String(b.id)))
        const groups=PROJ_CATS.map(cat=>{const items=[];tops.filter(p=>dirOfP(p)===cat.v).forEach(p=>{const subs=frozen?[]:pool.filter(x=>x.parent_id===p.id&&relevant(x)&&match(x));if((relevant(p)&&match(p))||subs.length)items.push(item(p,false));subs.forEach(x=>items.push(item(x,true)))});return{key:cat.v,label:cat.l,color:DIR_COLORS[cat.v],items}})
        const toolbar=frozen?null:<div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><input value={tq} onChange={e=>setTq(e.target.value)} placeholder={T('Найти задачу')} style={{flex:'1 1 180px',height:34,border:`1px solid ${S.ln}`,borderRadius:10,padding:'0 10px',fontSize:13,fontFamily:'inherit',minWidth:0}}/><div style={{display:'flex',border:`1px solid ${S.ln}`,borderRadius:10,overflow:'hidden'}}>{[['month',T('Активные в месяце')],['all',T('Все задачи')]].map(([v,l])=><button key={v} onClick={()=>setTscope(v)} style={{height:32,padding:'0 10px',border:'none',fontSize:12,cursor:'pointer',fontFamily:'inherit',background:tscope===v?'#1F3D2B':'#fff',color:tscope===v?'#fff':S.i2}}>{l}</button>)}</div></div>
        return<TunePanel period={sel.label||sel.key} hint={frozen?T("Выключи проекты, которые не нужно показывать в итогах этого месяца. Изменения сохраняются сразу и видны всем."):T("Включи задачи и подзадачи, которые должны быть в итогах этого месяца. Проекты в ожидании по умолчанию не входят — они на вкладке «В ожидании». Изменения сохраняются сразу и видны всем.")} toolbar={toolbar} onClose={()=>setTune(false)} onToggle={id=>{const p=pById[id]||keyProjects.find(x=>x.id===id);setShownM([id],!isShownM(p))}} onSetMany={(ids,hide)=>setShownM(ids,!hide)} groups={groups}/>})()}
    </div>
    {(()=>{const hid=hiddenM.map(p=>p.id);const vis=keyProjects.filter(p=>isShownM(p)&&!nestedIds.has(p.id));const chip=(v,l,n,dashed)=>{const on=catFilter===v;return<button key={v} onClick={()=>setCat(v)} style={{display:'inline-flex',alignItems:'center',gap:6,padding:'7px 14px',borderRadius:999,border:on?`1px solid #B9DE73`:`1px ${dashed?'dashed':'solid'} ${S.ln}`,background:on?'#DDF0B5':'#fff',color:on?'#2F5200':S.i2,fontSize:13,fontWeight:500,cursor:'pointer',fontFamily:'inherit'}}>{l}<span style={{fontSize:12,fontWeight:500,opacity:on?.85:.6}}>{n}</span></button>};return<div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:20}}>{chip('all',T('Все'),vis.length)}{PROJ_CATS.map(cat=>{const n=vis.filter(p=>dirOfP(p)===cat.v).length;return n>0&&chip(cat.v,cat.l,n)})}{waitM.length>0&&chip('wait',T('В ожидании'),waitM.length,true)}{hid.length>0&&chip('hidden',T('Скрытые'),hid.length,true)}</div>})()}
    {(()=>{if(catFilter==='wait'){return waitM.length===0?<div style={{padding:16,color:S.i3}}>{T('Проектов в ожидании нет')}</div>:<div><div style={{fontSize:13,color:S.i3,marginBottom:10}}>{T('Проекты в ожидании не входят в итоги месяца. Нажми «в отчёт», чтобы добавить.')}</div>{waitM.map(p=><div key={p.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,background:'#F7F8F9',borderRadius:12,padding:'12px 18px',marginBottom:8,flexWrap:'wrap'}}><span style={{display:'flex',flexDirection:'column',gap:2,minWidth:0}}><span style={{fontSize:14,fontWeight:500,color:S.ink}}>{p.name}</span><span style={{fontSize:12,color:S.i3}}>{p.id} · {p.owner||'—'}</span></span>{ce&&<button onClick={()=>setShownM([p.id],true)} style={{fontSize:13,padding:'5px 12px',borderRadius:8,border:`1px solid ${S.ln}`,background:'#fff',cursor:'pointer',fontWeight:500,color:S.i2}}>{T('+ в отчёт')}</button>}</div>)}</div>}
    if(catFilter==='hidden'){const hid=hiddenM;return hid.length===0?<div style={{padding:16,color:S.i3}}>{T('Скрытых проектов нет')}</div>:<div><div style={{fontSize:13,color:S.i3,marginBottom:10}}>{T('Скрыты только в этом месяце')}</div>{hid.map(p=><div key={p.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,background:'#F7F8F9',borderRadius:12,padding:'12px 18px',marginBottom:8}}><span style={{fontSize:14,color:S.i2}}>{p.name}</span>{ce&&<button onClick={()=>setShownM([p.id],true)} style={{fontSize:13,padding:'5px 12px',borderRadius:8,border:`1px solid ${S.ln}`,background:'#fff',cursor:'pointer',fontWeight:500,color:S.i2}}>{T('↩ вернуть')}</button>}</div>)}</div>}
    const visibleKey=keyProjects.filter(p=>isShownM(p)&&!nestedIds.has(p.id)).sort((a,b)=>{const d=sortBase(a)-sortBase(b);if(d!==0)return d;const pa=a.parent_id||a.id,pb=b.parent_id||b.id;if(pa===pb&&a.parent_id!==b.parent_id)return a.parent_id?1:-1;if(a.priority==='key'&&b.priority!=='key')return -1;if(b.priority==='key'&&a.priority!=='key')return 1;return 0});const cf=PROJ_CATS.some(cat=>cat.v===catFilter)?catFilter:'all';const filteredKey=cf==='all'?visibleKey:visibleKey.filter(p=>dirOfP(p)===cf);const usedCats=PROJ_CATS.filter(cat=>filteredKey.some(p=>dirOfP(p)===cat.v));return usedCats.length===0?<div style={{padding:16,color:S.i3}}>{T('Нет проектов в этой категории')}</div>:usedCats.map(cat=><div key={cat.v}><div style={{display:'flex',alignItems:'baseline',gap:10,borderBottom:`1px solid ${S.ln}`,paddingBottom:8,marginBottom:14,marginTop:24}}><span style={{fontSize:21,fontWeight:600,color:S.gd}}>{cat.l}</span><span style={{fontSize:14,color:S.i3}}>{filteredKey.filter(p=>dirOfP(p)===cat.v).length}</span></div>{filteredKey.filter(p=>dirOfP(p)===cat.v).map(function card(p,pi,arr,nested){const fids=famIdsOf(p);const kids=nested?[]:kidsShown(p);const allKids=frozen||nested?[]:kidsOf(p);const openK=expandedWeekly['k_'+p.id]||false;const pc=monthCommentsAll.filter(c=>fids.includes(c.project_id));const ps=PROJ_ST[p.status]||PROJ_ST.wait;const sm=summaries[p.id]||{};const showW=expandedWeekly[p.id]||false
      return<div key={p.id} style={nested?{background:'#FAFBFC',border:`1px solid ${S.ln}`,borderRadius:12,padding:'16px 18px',marginTop:10}:{background:'#fff',borderRadius:14,boxShadow:S.sh,padding:'22px 24px',marginBottom:16}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'start',marginBottom:14}}>
          <div>{p._frozen&&isA?<Ed value={p.name||''} canEdit onSave={v=>saveText('projects_snapshot',(plan.projects_snapshot||[]).map(e=>e.id===p.id?{...e,name:v}:e))} style={{fontSize:16,fontWeight:600,lineHeight:1.35}}/>:<>{!nested&&p.parent_id&&pById[p.parent_id]&&<div style={{fontSize:12,color:S.i3,marginBottom:2}}>↳ {pById[p.parent_id].name}</div>}<div style={{fontSize:16,fontWeight:600,lineHeight:1.35}}>{p.name}</div></>}{!frozen&&<div style={{display:'flex',gap:4,marginTop:6,alignItems:'center'}} title={T("Как прошли недели месяца по отчётам владельца")}>{monthWeeks.map(w=>{const ups=pc.filter(c=>String(c.week_start).slice(0,10)===w);const hs=ups.map(c=>c.health||'green');const h=hs.includes('red')?'red':hs.includes('amber')?'amber':hs.length?'green':null;return<span key={w} title={weekLabel(w)+(h?' · '+HEALTH[h][0]:T(' · отчёта нет'))} style={{width:22,height:8,borderRadius:4,background:h?HEALTH[h][3]:'#fff',boxShadow:h?'none':'inset 0 0 0 1.5px #E3E6EA'}}/>})}<span style={{fontSize:11,color:S.i3,marginLeft:4}}>{T('недели месяца')}</span></div>}<div style={{fontSize:13,color:S.i3,marginTop:3}}>{p.owner}{p.date_start&&<span> {T('· с')} {fdm(p.date_start)}</span>}{p.date_test&&<span> {T('· тест')} {fdm(p.date_test)}</span>}{p.date_results&&<span> {T('· результаты')} {fdm(p.date_results)}</span>}{p.date_done&&<span> {T('· завершение')} {fdm(p.date_done)}</span>}</div></div>
          <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',justifyContent:'flex-end'}}>{allKids.length>0&&<Chip bg='#EEF2FF' tx='#3B4BA8'>{L(`родитель · ${allKids.length} подпр.`,`parent · ${allKids.length} sub`)}</Chip>}{nested&&<Chip bg='#F1F3F5' tx='#5B6470'>{T('подпроект')}</Chip>}{p.priority==='key'&&<Chip bg='#FFF3CD' tx='#856404'>{T('ключ')}</Chip>}<Chip bg={ps.bg} tx={ps.tx}>{ps.l}</Chip>{ce&&!nested&&<><button onClick={e=>{e.stopPropagation();moveProj(arr,pi,-1)}} disabled={pi===0} title={T("Вверх")} style={{fontSize:16,lineHeight:1,padding:'4px 6px',background:'none',border:'none',cursor:pi===0?'default':'pointer',color:pi===0?'#E4E6E9':S.i3}}>↑</button><button onClick={e=>{e.stopPropagation();moveProj(arr,pi,1)}} disabled={pi===arr.length-1} title={T("Вниз")} style={{fontSize:16,lineHeight:1,padding:'4px 6px',background:'none',border:'none',cursor:pi===arr.length-1?'default':'pointer',color:pi===arr.length-1?'#E4E6E9':S.i3}}>↓</button><button onClick={()=>setShownM([p.id],false)} title={T("Скрыть из отчёта этого месяца")} style={{fontSize:14,background:'none',border:'none',cursor:'pointer',color:'#C4C8CD'}}>✕</button></>}{ce&&nested&&<button onClick={()=>setShownM([p.id],false)} title={T("Скрыть из отчёта этого месяца")} style={{fontSize:14,background:'none',border:'none',cursor:'pointer',color:'#C4C8CD'}}>✕</button>}</div>
        </div>
        <div style={{borderLeft:`3px solid ${p.status==='risk'||p.status==='blocked'?'#DD2A02':p.status==='done'?'#8CC63F':'#F6B45C'}`,paddingLeft:16}}>
          <div style={{display:'grid',gridTemplateColumns:'96px 1fr',gap:12,padding:'8px 0',fontSize:14,borderBottom:'1px solid #F1F2F4'}}><span style={{color:S.i3,fontSize:12,fontWeight:600,letterSpacing:'.04em',textTransform:'uppercase',paddingTop:2}}>{T('Обещали')}</span><Ed value={p.promised||''} canEdit={ce&&!p._frozen} onSave={async v=>{await supabase.from('projects').update({promised:v}).eq('id',p.id);reload()}} ph={T('Обещали...')} style={{color:S.ink}}/></div>
          {[{k:'fact',l:T('Факт')},{k:'conclusion',l:T('Вывод')}].map(f=><div key={f.k} style={{display:'grid',gridTemplateColumns:'96px 1fr',gap:12,padding:'8px 0',fontSize:14,borderBottom:'1px solid #F1F2F4'}}><span style={{color:S.i3,fontSize:12,fontWeight:600,letterSpacing:'.04em',textTransform:'uppercase',paddingTop:2}}>{f.l}</span><div><Ed value={sm[f.k]||''} canEdit={ce} onSave={v=>saveSummary(p.id,f.k,v)} ph={`${f.l}...`} style={{color:S.ink}}/>{ce&&f.k==='fact'&&!sm.fact&&pc.length>0&&<button onClick={()=>{const own=pc.filter(c=>isMe(p.owner,c.author));const src=(own.length?own:pc).slice().sort((a,b)=>String(a.week_start).localeCompare(String(b.week_start)));saveSummary(p.id,'fact',src.map(c=>weekLabel(String(c.week_start).slice(0,10))+': '+String(c.full_text||'').replace(/\s+/g,' ').trim()).join('\n'))}} style={{marginTop:6,fontSize:12,color:'#1761CB',background:'none',border:'none',cursor:'pointer',padding:0,fontWeight:500}}>{T('↓ Подтянуть из недельных отчётов (')}{pc.length})</button>}</div></div>)}
          <div style={{display:'grid',gridTemplateColumns:'96px 1fr',gap:12,padding:'8px 0',fontSize:14,borderBottom:'1px solid #F1F2F4',alignItems:'center'}}><span style={{color:S.i3,fontSize:12,fontWeight:600,letterSpacing:'.04em',textTransform:'uppercase',paddingTop:2}}>{T('Решение')}</span>{ce?<select value={sm.decision||''} onChange={e=>saveSummary(p.id,'decision',e.target.value)} style={{...pillSelect('#F1F2F4','#121416'),justifySelf:'start'}}><option value="">{T('выбрать…')}</option>{DECISIONS.map(d=><option key={d.v} value={d.v}>{d.l}</option>)}</select>:<span style={{fontSize:14,fontWeight:500}}>{DECISIONS.find(d=>d.v===sm.decision)?.l||sm.decision||'—'}</span>}</div>
          <div style={{display:'grid',gridTemplateColumns:'96px 1fr',gap:12,padding:'8px 0',fontSize:14,borderBottom:'1px solid #F1F2F4'}}><span style={{color:S.i3,fontSize:12,fontWeight:600,letterSpacing:'.04em',textTransform:'uppercase',paddingTop:2}}>{T('Дальше')}</span><Ed value={sm.next||''} canEdit={ce} onSave={v=>saveSummary(p.id,'next',v)} ph={T("Что дальше...")} style={{color:S.ink}}/></div>
        </div>
        {pc.length>0&&<button onClick={()=>setExpandedWeekly(prev=>({...prev,[p.id]:!showW}))} style={{fontSize:13,color:'#1761CB',cursor:'pointer',border:'none',background:'none',fontWeight:500,marginTop:10,padding:0}}>{showW?T('▾ Скрыть'):T('▸ Показать')} {T('недельные (')}{pc.length})</button>}
        {showW&&<div style={{marginTop:8}}>{pc.map(c=><CItem key={c.id} c={c} ce={ce} reload={reload} onDel={async()=>{await supabase.from('project_comments').delete().eq('id',c.id);reload()}}/>)}</div>}
        {ce&&<div style={{marginTop:8}}><AddComment projectId={p.id} weekStart={sel.key+'-01'} author="Monthly Report" reload={reload}/></div>}
        {kids.length>0&&<div style={{marginTop:14,borderTop:`1px solid ${S.ln}`,paddingTop:12}}>
          <button onClick={()=>setExpandedWeekly(prev=>({...prev,['k_'+p.id]:!openK}))} aria-expanded={openK} style={{fontSize:14,color:S.ink,cursor:'pointer',border:'none',background:'none',fontWeight:600,padding:0,fontFamily:'inherit'}}>{openK?'▾ ':'▸ '}{L(`Подпроекты (${kids.length})`,`Subprojects (${kids.length})`)}{allKids.length>kids.length&&<span style={{fontWeight:400,color:S.i4,marginLeft:6}}>{L(`· ещё ${allKids.length-kids.length} не в отчёте`,`· ${allKids.length-kids.length} more not in report`)}</span>}<span style={{fontWeight:400,color:S.i3,marginLeft:8}}>{kids.map(k=>k.name).join(' · ')}</span></button>
          {openK&&kids.map((k,ki,ka)=>card(k,ki,ka,true))}
        </div>}
      </div>})}</div>)})()}

    {/* ═══ 6. OTHER PROJECTS — edit, hide/show, wait at bottom ═══ */}
    {frozen&&(()=>{const hidden=plan?.hidden_projects||[];const others=projects.filter(p=>p.priority!=='key'&&p.status!=='done'&&!hidden.includes(p.id));const sorted=[...others].sort((a,b)=>a.status==='wait'?1:b.status==='wait'?-1:0);const hiddenList=projects.filter(p=>hidden.includes(p.id))
    return<>{sorted.length>0&&<><Label>{T('Остальные проекты')}</Label>
    <div style={{background:'#fff',borderRadius:14,boxShadow:S.sh,padding:'12px 18px',marginBottom:16}}>
      {sorted.map((p,i)=>{const ps=PROJ_ST[p.status]||PROJ_ST.wait;const pc=monthComments.filter(c=>c.project_id===p.id);const lc=pc.slice(-1)[0];const showW=expandedWeekly['o_'+p.id]
        return<div key={p.id} style={{padding:'12px 0',borderBottom:i<sorted.length-1?'1px solid #E4E6E9':'none'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
            <div style={{flex:1}}><span style={{fontWeight:600}}>{p.name}</span><span style={{color:S.i3,marginLeft:8,fontSize:14}}>{p.owner}</span></div>
            <div style={{display:'flex',gap:6,alignItems:'center'}}><Chip bg={ps.bg} tx={ps.tx}>{ps.l}</Chip>{ce&&<button onClick={()=>saveText('hidden_projects',[...hidden,p.id])} title={T("Скрыть")} style={{fontSize:14,background:'none',border:'none',cursor:'pointer',color:'#C4C8CD'}}>✕</button>}</div>
          </div>
          <div style={{marginTop:4}}><Ed value={summaries[p.id]?.monthly_note||lc?.full_text?.slice(0,120)||lc?.summary||''} canEdit={ce} onSave={v=>saveSummary(p.id,'monthly_note',v)} ph={T('Итог за месяц...')} style={{fontSize:14,color:S.i3}}/></div>
          {ce&&<button onClick={()=>setExpandedWeekly(prev=>({...prev,['o_'+p.id]:!showW}))} style={{fontSize:12,color:'#1761CB',cursor:'pointer',border:'none',background:'none',fontWeight:500,marginTop:4,padding:0}}>{showW?'▾':'▸'} {T('комменты (')}{pc.length})</button>}
          {showW&&<div style={{marginTop:6}}>{pc.map(c=><CItem key={c.id} c={c} ce={ce} reload={reload} onDel={async()=>{await supabase.from('project_comments').delete().eq('id',c.id);reload()}}/>)}<AddComment projectId={p.id} weekStart={sel.key+'-01'} author="Monthly Report" reload={reload}/></div>}
        </div>})}
    </div></>}
    {ce&&hiddenList.length>0&&<div style={{marginBottom:22}}><span style={{fontSize:13,color:S.i3}}>{T('Скрытые (')}{hiddenList.length}): </span>{hiddenList.map(p=><button key={p.id} onClick={()=>saveText('hidden_projects',hidden.filter(id=>id!==p.id))} style={{fontSize:13,padding:'7px 10px',borderRadius:8,border:`1px solid ${S.ln}`,background:'#F7F8F9',cursor:'pointer',marginRight:4}}>{p.name} ↩</button>)}</div>}
    </>})()}

    {/* ═══ 8. BLOCKERS — add/remove/edit ═══ */}
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
      <span style={{fontSize:14,fontWeight:600,color:S.i3,letterSpacing:'.06em',textTransform:'uppercase'}}>{T('Блокеры')}</span>
      {ce&&<select onChange={e=>{if(!e.target.value)return;supabase.from('projects').update({status:'blocked'}).eq('id',e.target.value).then(()=>reload());e.target.value=''}} style={{padding:'6px 12px',borderRadius:8,border:`1px solid ${S.ln}`,fontSize:14,cursor:'pointer'}}><option value="">{T('+ добавить блокер...')}</option>{projects.filter(p=>p.status!=='blocked'&&p.status!=='done').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>}
    </div>
    <div style={{marginBottom:22}}>
      {blockers.map(p=><div key={p.id} style={{background:'#fff',borderRadius:14,boxShadow:S.sh,padding:18,marginBottom:12,borderLeft:'3px solid #DD2A02'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'start'}}>
          <div><div style={{fontSize:16,fontWeight:600}}>{p.name}</div><span style={{fontSize:14,color:S.i3}}>{p.owner}</span></div>
          {ce&&<button onClick={async()=>{await supabase.from('projects').update({status:'progress'}).eq('id',p.id);reload()}} title={T("Убрать из блокеров")} style={{fontSize:14,background:'none',border:'none',cursor:'pointer',color:'#C4C8CD'}}>✕</button>}
        </div>
        <div style={{marginTop:8}}><Ed value={p.constraints_text||''} canEdit={ce} multi onSave={async v=>{await supabase.from('projects').update({constraints_text:v}).eq('id',p.id);reload()}} ph={T("История блокера, переносы, импакт...")} style={{fontSize:14,color:'#A71F00'}}/></div>
      </div>)}
      {blockers.length===0&&<div style={{background:'#F7FBEA',borderRadius:14,padding:18,color:'#497B02',fontSize:14}}>{T('Нет активных блокеров')}</div>}
      {ce&&<div style={{marginTop:12}}><EList items={plan?.extra_blockers||[]} canEdit={ce} onSave={v=>saveText('extra_blockers',v)} color="#A71F00"/></div>}
    </div>

{/* ═══ 7. УЛУЧШИЛОСЬ / УХУДШИЛОСЬ — monthly summary ═══ */}
    <Label>{T('Результаты месяца')}</Label>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:24,marginBottom:24}} className="lh-analysis">
      <div style={{background:'#F7FBEA',borderRadius:14,padding:22}}><div style={{fontSize:16,fontWeight:600,color:'#234003',marginBottom:14}}>{T('Улучшилось')}</div><EList items={plan?.improved||[]} canEdit={ce} onSave={v=>saveText('improved',v)} color="#234003"/></div>
      <div style={{background:'#FFEEEA',borderRadius:14,padding:22}}><div style={{fontSize:16,fontWeight:600,color:'#A71F00',marginBottom:14}}>{T('Ухудшилось')}</div><EList items={plan?.worsened||[]} canEdit={ce} onSave={v=>saveText('worsened',v)} color="#A71F00"/></div>
    </div>

    {/* ═══ 9. FOCUS NEXT MONTH ═══ */}
    <Label>{T('Фокус на следующий месяц')}</Label>
    <div style={{background:'#EDF5FF',borderRadius:14,padding:22,marginBottom:22}}><div style={{fontSize:16,fontWeight:600,color:'#144CA5',marginBottom:14}}>{T('План и приоритеты')}</div><EList items={plan?.next_focus||[]} canEdit={ce} onSave={v=>saveText('next_focus',v)} color="#144CA5"/></div>

    {/* ═══ 10. ASKS ═══ */}
    <Label>{T('Что нужно от руководства')}</Label>
    <div style={{background:'linear-gradient(180deg,#234003,#131B0B)',borderRadius:14,padding:22,color:'#fff',marginBottom:22}}><EList items={plan?.asks||[]} canEdit={ce} onSave={v=>saveText('asks',v)} color="#AAD34F"/></div>

    {/* IMAGES */}
    <Label>{T('Изображения')}</Label>
    <ImageUpload bucket="report-images" folder={`monthly/${sel?.key}`} images={plan?.images||[]} onSave={v=>saveText('images',v)} canEdit={ce}/>
  </>
}

export default MonthlyReport
