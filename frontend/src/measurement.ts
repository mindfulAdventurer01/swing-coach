export type Measurement={value:number;unit:'degrees'|'percent_address_torso'};
export type CaptureSetup={device:'unspecified'|'phone'|'gopro'|'webcam'|'other';heightCm:number|null;distanceCm:number|null;captureFps:number|null};
export type Capture=CaptureSetup&{schema:1;width:number;height:number;clock:'presentation'|'nominal';indexedFps:number|null;variableRate:boolean|null};
export const emptySetup:CaptureSetup={device:'unspecified',heightCm:null,distanceCm:null,captureFps:null};
const positive=(x:unknown,max:number)=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=max;
export function validCapture(x:unknown,aspect:number):x is Capture{
 if(!x||typeof x!=='object'||Array.isArray(x))return false;
 const c=x as Capture;
 return Object.keys(c).length===10&&c.schema===1&&['phone','gopro','webcam','other','unspecified'].includes(c.device)&&
 ['presentation','nominal'].includes(c.clock)&&Number.isInteger(c.width)&&Number.isInteger(c.height)&&positive(c.width,16384)&&positive(c.height,16384)&&Math.abs(c.width/c.height-aspect)<.000001&&
 (c.heightCm===null||positive(c.heightCm,1000))&&(c.distanceCm===null||positive(c.distanceCm,10000))&&(c.captureFps===null||positive(c.captureFps,1000))&&
 (c.indexedFps===null||positive(c.indexedFps,1000000))&&(c.variableRate===null||typeof c.variableRate==='boolean')&&(c.indexedFps===null||c.variableRate!==null);
}
export function sameCamera(a?:Capture,b?:Capture){
 const x=a??emptySetup,y=b??emptySetup;
 return x.device===y.device&&x.heightCm===y.heightCm&&x.distanceCm===y.distanceCm&&x.captureFps===y.captureFps&&(a&&b?a.clock===b.clock:(a??b)?.clock!=='nominal');
}
export function measurementUnit(id:string):Measurement['unit']|null{
 if(['head','hipdrift','stance'].includes(id))return 'percent_address_torso';
 return ['torso','shaft','elbow','posture','arm','hinge','shouldertilt'].includes(id)?'degrees':null;
}
export function validMeasurement(id:string,m:unknown,display:string,state:string){
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==2||state==='unknown')return false;
 const {value,unit}=m as Measurement;
 if(!unit||unit!==measurementUnit(id)||!Number.isFinite(value)||value<0)return false;
 return unit==='degrees'?value<=(['hinge','elbow'].includes(id)?180:90)&&value.toFixed(1)+'°'===display:value<=60000&&Math.round(value)+'%'===display;
}
