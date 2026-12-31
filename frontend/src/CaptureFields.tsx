import type {Capture,CaptureSetup} from './measurement';
import {emptySetup} from './measurement';
type Props={capture:Capture;prior?:Capture;change:(v:CaptureSetup)=>void};
export default function CaptureFields({capture:c,prior,change}:Props){
 const setup={device:c.device,heightCm:c.heightCm,distanceCm:c.distanceCm,captureFps:c.captureFps};
 return <details className="captureFields">
  <summary>Camera setup · {c.device} · {c.width} × {c.height} · {c.indexedFps?c.indexedFps.toFixed(2)+' indexed fps':'FPS unavailable'}</summary>
  <p className="hint">Optional details saved with this review. Use the same values for matching swings. Capture FPS is the recording setting, which may differ from playback FPS.</p>
  <div className="archiveSearch">
   <label>Camera type<select value={c.device} onChange={e=>change({...setup,device:e.target.value as CaptureSetup['device']})}>
   <option value="unspecified">Unspecified</option><option value="phone">Phone</option><option value="gopro">GoPro</option><option value="webcam">Webcam</option><option value="other">Other</option></select></label>
   {(['heightCm','distanceCm','captureFps'] as const).map((k,i)=><label key={k}>{['Lens height (cm)','Distance to golfer (cm)','Capture FPS'][i]}<input type="number" min="0.01" step="any" max={i===1?10000:1000} placeholder="Unknown" value={c[k]??''} onChange={e=>change({...setup,[k]:e.target.value===''?null:e.target.valueAsNumber})}/></label>)}
  </div>
  <div className="syncBar">{prior&&<button type="button" className="secondary" onClick={()=>change({device:prior.device,heightCm:prior.heightCm,distanceCm:prior.distanceCm,captureFps:prior.captureFps})}>Copy setup from selected review</button>}
  <button type="button" className="secondary" onClick={()=>change(emptySetup)}>Clear setup</button></div>
 </details>;
}
