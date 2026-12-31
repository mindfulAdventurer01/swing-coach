import {useEffect,useRef,useState} from 'react';
import {init,use} from 'echarts/core';
import {LineChart} from 'echarts/charts';
import {GridComponent,TooltipComponent,DataZoomComponent,MarkAreaComponent} from 'echarts/components';
import {SVGRenderer} from 'echarts/renderers';
import {insights,targetBand,type Row} from './trendInsights.js';
import type {Review} from './review.js';
use([LineChart,GridComponent,TooltipComponent,DataZoomComponent,MarkAreaComponent,SVGRenderer]);
const colors={good:'#137453',warn:'#b56700',bad:'#c33f37',info:'#526476',unknown:'#526476'};
const grades={good:'On target',warn:'Near limit',bad:'Outside',info:'Measured',unknown:'Unknown'};
const round=(v:number)=>Number(v.toFixed(3));
export default function TrendChart({row,onReview}:{row:Row;onReview:(r:Review)=>void}){
 const node=useRef<HTMLDivElement>(null),[n,setN]=useState(3),[rate,setRate]=useState(false);
 const [id,setId]=useState(''),{samples,unit}=row;
 const active=samples.findIndex(s=>s.review.id===id);
 const i=active<0?samples.length-1:active,selected=samples[i];
 const stats=insights(row,n),band=targetBand(row);
 const pick=(index:number)=>setId(samples[index].review.id);
 useEffect(()=>{
  if(!node.current)return;
  const chart=init(node.current,undefined,{renderer:'svg'});
  const values=insights(row,n),zone=targetBand(row);
  const ys=samples.map(s=>s.value).concat(zone??[]);
  const pad=Math.max(.1,(Math.max(...ys)-Math.min(...ys))*.12);
  chart.setOption({
   animation:false,grid:{top:16,left:54,right:18,bottom:66},
   tooltip:{trigger:'axis',renderMode:'richText',confine:true},
   xAxis:{type:'category',data:samples.map((_,j)=>String(j+1)),axisLabel:{color:'#425b51'}},
   yAxis:{type:'value',min:rate?0:Math.max(0,Math.min(...ys)-pad),max:rate?100:Math.max(...ys)+pad,splitNumber:4,
    axisLabel:{formatter:(v:number)=>String(Number(v.toFixed(2)))+(rate?'%':unit===':1'?'':unit)}},
   dataZoom:[{type:'slider',height:20,bottom:6,filterMode:'none',showDataShadow:false},{type:'inside',zoomOnMouseWheel:'ctrl',filterMode:'none'}],
   series:rate?[{type:'line',name:'Within target (%)',symbolSize:10,color:'#137453',data:values.hits.map(v=>v===null?null:round(v*100/n))}]:[
    {type:'line',name:row.name,showAllSymbol:true,lineStyle:{color:'#a2b5af',width:1.5},symbol:'circle',symbolSize:10,
     markArea:zone?{silent:true,itemStyle:{color:'rgba(55,165,106,.16)'},data:[[{yAxis:zone[0]},{yAxis:zone[1]}]]}:undefined,
     data:samples.map(s=>({value:round(s.value),itemStyle:{color:colors[s.state]}}))},
    {type:'line',name:n+'-swing mean',color:'#2759ad',showSymbol:false,lineStyle:{width:2.5},data:values.means.map(v=>v===null?null:round(v))}]});
  chart.on('click',e=>{if(e.componentType==='series'&&samples[e.dataIndex])setId(samples[e.dataIndex].review.id)});
  const observer=new ResizeObserver(()=>chart.resize());
  observer.observe(node.current);
  return ()=>{observer.disconnect();chart.dispose()};
 },[row,n,rate,samples]);
 return <section className="trendChart">
 <div className="syncBar"><label>Chart<select value={rate?'rate':'value'} onChange={e=>setRate(e.target.value==='rate')}><option value="value">Measurements</option><option value="rate" disabled={!row.graded}>Rolling hit rate</option></select></label>
 <label>Window<select value={n} onChange={e=>setN(Number(e.target.value))}>{[3,5,10].map(x=><option key={x} value={x} disabled={x>samples.length}>{x} swings</option>)}</select></label></div>
 <p className="hint">Swing number in save order · {rate?'Percentage inside target per fully graded window':'Blue line shows the rolling mean.'+(band?' Green shading shows the displayed target. Saved grades use full precision.':'')}</p>
 <div ref={node} style={{height:240,width:'100%'}} role="img" aria-label={row.name+' in saved order. Use the swing selector to inspect individual measurements.'}/>
 {!rate&&<div className="trendLegend">{(['good','warn','bad','info'] as const).map(g=><span key={g} style={{color:colors[g]}}>● {grades[g]}</span>)}</div>}
 <label>Inspect swing<select value={i} onChange={e=>pick(Number(e.target.value))}>{samples.map((s,j)=><option key={s.review.id} value={j}>{j+1} · {new Date(s.date).toLocaleDateString()} · {round(s.value)}{unit} · {grades[s.state]}</option>)}</select></label>
 <p>{selected.review.videoName} · {selected.source} · {stats.means[i]===null?'Window incomplete':n+'-swing mean '+round(stats.means[i]!)+unit}{stats.hits[i]!=null?' · '+stats.hits[i]+'/'+n+' in target':''}</p>
 <button className="secondary" onClick={()=>onReview(selected.review)}>Select this review in history</button>
 {row.graded>0&&<><h4>Milestones in this selection</h4>
 <p>{stats.streak} consecutive on target now · Longest run {stats.best}</p>
 <div className="syncBar">{stats.first>=0&&<button className="textbtn" onClick={()=>pick(stats.first)}>First hit · #{stats.first+1}</button>}
 {stats.end>=0&&<button className="textbtn" onClick={()=>pick(stats.end)}>Longest run ended · #{stats.end+1}</button>}
 {stats.peakEnd>=0&&<button className="textbtn" onClick={()=>pick(stats.peakEnd)}>Best {n} · {stats.peak}/{n} ending #{stats.peakEnd+1}</button>}</div>
 {stats.change!==null&&<p>Last {n} vs previous {n} · {stats.change>0?'+':''}{stats.change} on-target swings</p>}</>}
 <p className="trendCue">{stats.next}</p>
 </section>;
}
