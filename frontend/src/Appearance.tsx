import {useRef,useState} from 'react';

const palettes=[
 ['fairway','Fairway','Pine and mint'],
 ['coast','Coastal Links','Navy and sea glass'],
 ['heather','Heather','Plum and lilac'],
 ['azalea','Azalea','Burgundy and rose'],
 ['slate','Clubhouse','Charcoal and silver'],
 ['nineteen','19th Hole','Espresso and honey']
] as const;
type Palette=typeof palettes[number][0];
const key='swing-coach-appearance-v1';

function readAppearance():{palette:Palette;bonus:boolean}{
 try{
  const saved=JSON.parse(localStorage.getItem(key)??'null');
  const palette=palettes.find(([id])=>id===saved?.palette)?.[0]??'fairway';
  return {palette,bonus:saved?.bonus===true||palette==='nineteen'};
 }catch{return {palette:'fairway',bonus:false}}
}
export function useAppearance(){
 const [appearance,setAppearance]=useState(readAppearance);
 const [temporary,setTemporary]=useState(false);
 function update(palette:Palette,bonus=appearance.bonus){
  const next={palette,bonus};
  setAppearance(next);
  try{localStorage.setItem(key,JSON.stringify(next));setTemporary(false)}
  catch{setTemporary(true)}
 }
 return {...appearance,temporary,choose:(id:Palette)=>update(id),unlock:()=>update(appearance.palette,true)};
}

export function ThemePicker({palette,bonus,choose,temporary}:ReturnType<typeof useAppearance>){
 const dialog=useRef<HTMLDialogElement>(null);
 return <>
  <button type="button" className="themeButton" aria-label="Themes" title="Themes" aria-haspopup="dialog" onClick={()=>{
   dialog.current?.showModal();
   dialog.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus();
  }}>
   <span className="swatches" aria-hidden="true"><i/><i/><i/></span>
  </button>
  <dialog className="themeDialog" ref={dialog} aria-labelledby="appearance-title" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
   <div className="paletteSheet">
    <h2 id="appearance-title">Choose a theme</h2>
    <p>{temporary?'Browser storage unavailable. This choice lasts until reload.':'Choose a palette to preview it instantly. Saved in this browser.'}</p>
    <div className="paletteGrid">
     {palettes.map(([id,title,description])=>id==='nineteen'&&!bonus?null:
      <button key={id} type="button" data-palette={id} aria-pressed={palette===id} onClick={()=>choose(id)}>
       <span className="paletteSample" aria-hidden="true"><i/><i/><i/></span>
       <strong>{title}{id===palette&&<span aria-hidden="true"> ✓</span>}</strong>
       <small>{description}</small>
      </button>)}
    </div>
    <div className="paletteActions"><button className="textbtn" onClick={()=>choose('fairway')}>Restore green</button>
    <button onClick={()=>dialog.current?.close()}>Done</button></div>
   </div>
  </dialog>
 </>;
}

export function PracticePin({unlock}:{unlock:()=>void}){
 const [holed,setHoled]=useState(false);
 return <button className={'practicePin'+(holed?' holed':'')} type="button" aria-label="Putt on the practice green"
  title="One putt left on the 18th" onClick={()=>{if(!holed)unlock();setHoled(!holed)}}>
  <svg viewBox="0 0 156 80" aria-hidden="true">
   <path fill="currentColor" opacity=".16" d="M10 55Q19 38 50 43T91 40Q127 28 146 48Q165 70 101 72T25 71Q4 68 10 55"/>
   <ellipse cx="101" cy="53" rx="10" ry="3" fill="#091a20"/>
   <path d="M101 53V6" stroke="var(--deep)" strokeWidth="2" strokeLinecap="round"/>
   <path d="M102 7Q114 3 121 7T141 7V27Q129 31 121 27T102 27Z" fill="currentColor"/>
   <text x="119" y="21" textAnchor="middle" fontSize="12" fontWeight="800" fill="white">{holed?'19':'18'}</text>
   <path d="M38 60Q62 48 88 53" fill="none" stroke="currentColor" strokeDasharray="2 5"/>
   <circle className="puttBall" cx="29" cy="59" r="5" fill="white" stroke="currentColor"/>
  </svg>
  <span role="status">{holed?'19th Hole unlocked in Themes':''}</span>
 </button>;
}
