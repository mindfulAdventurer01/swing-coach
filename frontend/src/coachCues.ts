import type {Marks,Profile} from './coaching.js';
import type {Position} from './positions.js';

/** Editorial coaching cues, not a validated biomechanical scoring model. */
export const sources={
 driver:{title:'PGA of America — tee-shot setup and launch considerations',url:'https://www.pga.com/story/find-the-fairway-more-off-the-tee'},
 irons:{title:'PGA of America — impact relationship of hands and hips',url:'https://www.pga.com/story/hands-and-hips-creating-consistent-position-at-impact-in-your-golf-swing'},
 wedge:{title:'PGA of America — calibrating wedge distances',url:'https://www.pga.com/story/dial-in-your-wedge-distances-to-lower-your-scores'},
 rhythm:{title:'PGA of America — finding a personal swing rhythm',url:'https://www.pga.com/story/find-your-rhythm-with-this-swing-drill-on-the-driving-range'},
 pelvis:{title:'TPI — early extension as a directional pelvic movement',url:'https://prod-deploy.mytpi.com/en/articles/swing/early-extension-swing-characteristic?search=early+extension'},
 projection:{title:'Smith et al. (2016) — comparison of 2D and 3D trunk kinematics',url:'https://pubmed.ncbi.nlm.nih.gov/26367337/'},
 review:{title:'Bourgain et al. (2022) — review of golf swing kinematics research',url:'https://pubmed.ncbi.nlm.nih.gov/35736831/'}
} as const;
export type SourceId=keyof typeof sources;
export type Cue={title:string;description:string;references:SourceId[]};
const shortened=(shot:string)=>['Three-quarter swing','Half swing','Pitch','Chip','Punch'].includes(shot);
const ironOrWedge=(club:string)=>club.endsWith('-iron')||club.endsWith('wedge');
export function contextCue(profile:Profile,position?:Position):Cue{
 const {club,shot}=profile;
 if(position==='P1'&&club==='Driver'&&!['Pitch','Chip','Punch'].includes(shot))return {title:'Driver setup',description:'For a conventional teed drive, review forward ball placement and the shoulder setup from face-on. Do not apply a ground-strike iron target to the driver. The app does not measure launch or attack angle.',references:['driver']};
 if(shot==='Pitch'||shot==='Chip'||(club.endsWith('wedge')&&shortened(shot)))return {title:'Distance-control shot',description:'Choose the intended carry and swing length before evaluating the clip. Compare repeatable shots of the same length; skip positions that are not actually reached. The app cannot infer carry distance from body landmarks.',references:['wedge']};
 if(position==='P7'&&ironOrWedge(club))return {title:'Ground-strike impact review',description:'Review the relationship of hands, club and body at contact against a same-club, same-shot reference. Confirm strike quality separately rather than forcing a particular shaft-lean number.',references:['irons']};
 if(position==='P4'&&shortened(shot))return {title:'Intended shorter backswing',description:'Judge the top against a reference for this shorter shot, not a full-swing shape. A shorter backswing is not inherently a fault.',references:['wedge','review']};
 if(position==='P2'||position==='P3'||position==='P5'||position==='P6'||position==='P8'||position==='P9')return {title:'Checkpoint rehearsal',description:'Inspect the confirmed projected arm and shaft lines against your matched-view reference. A single image cannot determine shaft plane or three-dimensional turn.',references:['projection','review']};
 return {title:'Consistent movement and rhythm',description:'Compare consistently filmed swings and watch how the swing flows between marked positions. Individual swing shapes and timing differ; avoid forcing a universal rhythm.',references:['rhythm','review']};
}
export type Drill={title:string;steps:string[];retest:string;references:SourceId[]};
export function drillFor(metric:string,profile:Profile,position?:Position,pattern?:import('./practiceRanking.js').Pattern):Drill{
 const at=position||'the flagged checkpoint';
 let out:Drill;
 if(metric==='shaft'||metric==='hinge'||metric==='arm'||metric==='elbow'){
  out={title:'Checkpoint-to-motion rehearsal',steps:['Use an uncluttered practice area. Make two slow rehearsals without a ball, pausing at '+at+' to compare the visible club and arm lines.','Make three comfortable half-speed swings without pausing; keep only one cue from that comparison.','Record the same club and shot again; only increase speed if the movement and contact are comfortable.'],retest:'Compare the same confirmed checkpoint using the same camera and target. A better flag is useful only if strike or shot quality is also maintained.',references:['rhythm','projection']};
  if(position==='P7'&&ironOrWedge(profile.club)&&profile.shot!=='Chip')out.references.push('irons');
 }else if(metric==='hipdrift'||metric==='torso'||metric==='head'){
  out={title:'Rehearse and refilm body position',steps:['Film from the same fixed camera position. Perform three easy practice swings while viewing the approved reference.','Pause one rehearsal at '+at+' and compare the projected points. Do not try to freeze your head, pelvis or spine.','Make three comfortable continuous swings, then refilm.'],retest:'Review the flagged checkpoint and ball contact. The projected displacement cannot diagnose a direction-specific fault; seek a coach’s interpretation if the flag persists.',references:metric==='hipdrift'?['pelvis','projection']:['projection','rhythm']};
 }else{
  out={title:'Single-cue practice',steps:['Choose one specific checkpoint and review two slow rehearsals.','Make three easy continuous swings, then record another clip.'],retest:'Review the same checkpoint under matching camera conditions and confirm actual contact.',references:['rhythm']};
 }
 const lines:Record<string,string>={shaft:'grip and clubhead',hinge:'lead elbow, wrist, grip and clubhead',arm:'lead shoulder and wrist',elbow:'lead shoulder, elbow and wrist',torso:'shoulder and hip centers',posture:'shoulder and hip centers',head:'nose and its address guide',hipdrift:'hip midpoint and its address guide'};
 if(position&&lines[metric]&&['P1','P2','P3','P4','P8','P9','P10'].includes(position)){
  const finish=['P8','P9','P10'].includes(position);
  const start=position==='P1'||position==='P2';
  out={title:finish?'Follow through to a balanced finish':start?'Repeat your setup and takeaway':'Rehearse the backswing to the top',steps:[
   'Check the '+lines[metric]+' at '+position+' against your matched reference. Correct any misplaced points before rehearsing.',
   finish?'Make two easy swings without a ball. Let the club travel through impact and settle into a comfortable finish. Review the recording at '+position+' without stopping mid-swing.':
   start?'Set up twice without a ball. Move slowly from address to the first shaft-parallel position and compare the two recordings at '+position+'.':
   'Make two slow backswings without a ball. Pause at '+position+' within your comfortable range and check the recording against your reference.',
   'Make three continuous swings at an easy pace. Keep your intended shot length and check contact.'],
   retest:'Record the same '+profile.club+' shot from the same camera. Confirm '+position+' again and compare the same measurement and strike quality.',references:['projection','rhythm']};
 }
 if(position&&['P5','P6','P7'].includes(position)){
  const view=profile.view==='Face-on'?'face-on':'down-the-line';
  const shot=profile.club+' · '+profile.shot.toLowerCase();
  const common='Film another '+shot+' from the same '+view+' position. Mark '+position+' again and compare the same target and contact quality.';
  if(metric==='hinge')out={title:'Trace the release through impact',steps:[
   'Pause at '+position+' and verify the lead elbow, wrist, grip and clubhead. Check which end of the shaft you marked as the grip.',
   'Make two slow, ball-free rehearsals from the top through impact. Pause once at '+position+' to compare the forearm and shaft lines with your chosen reference.',
   'Make three continuous swings at a comfortable pace. Let the club move freely through impact without trying to hold a wrist angle.'
  ],retest:common+' Compare P6 and P7 separately. A single projected angle cannot confirm a flip.',references:['projection','rhythm']};
  if(metric==='shaft')out={title:'Trace the shaft at '+position,steps:[
   'Check the grip and clubhead on the marked frame, then draw the shaft line on your same-view reference.',
   'Rehearse twice without a ball. Pause at '+position+' and compare the line from grip to clubhead.',
   profile.club==='Driver'?'Repeat with your normal tee setup. Keep the driver reference separate from iron shots.':'Repeat at an easy pace with the same intended shot length. Check contact separately.'
  ],retest:common,references:profile.club==='Driver'?['driver','projection']:['projection','rhythm']};
  if(metric==='posture'||metric==='torso')out={title:'Compare the torso line',steps:[
   'Draw a guide through the shoulder and hip centers at address. Check both points are visible.',
   'Make two slow rehearsals and pause at '+position+'. Compare the torso line with your matched reference while allowing your body to turn.',
   'Film three easy swings without pausing. Check for camera movement before comparing the lines.'
  ],retest:common,references:['projection','rhythm']};
  if(metric==='hipdrift')out={title:'Check hip center travel',steps:[
   'Place a guide through the midpoint of the hips at address. Verify both hip landmarks at '+position+'.',
   profile.view==='Face-on'?'Compare the midpoint with the guide on a slow rehearsal. Check the actual direction on screen before choosing a correction.':'Compare the hip midpoint against a fixed background in a slow rehearsal. Camera movement can shift the whole image.',
   'Make three easy continuous swings. Allow a natural turn and review the same position on each clip.'
  ],retest:common+' Check direction visually before interpreting total travel.',references:['pelvis','projection']};
 }
 if(metric==='stance')out={title:'Step out and rebuild your setup',steps:[
  'Film from face-on and verify the ankle markers and address torso length.',
  'Use two flat reference marks beside your feet. Step away and rebuild a comfortable stance three times with the same club.',
  'Compare your ankle spacing at address across all three setups. Stop if the stance feels forced.'
 ],retest:'Remove the guides, set up again and check the address frame against your selected width.',references:['projection','rhythm']};
 if(pattern==='repeated'){
  out.title='Repeat and transfer · '+out.title;
  out.steps.push('Record one '+profile.club+' rehearsal at a comfortable pace. Check '+at+' against the same target before adding speed.');
  out.retest+=' Check the next two matching swings separately. Look for both to land inside the band while preserving contact.';
 }
 if(pattern==='mixed'){
  out={title:'Check consistency before correcting',steps:[
   'Match the '+profile.view.toLowerCase()+' camera height and distance. Use the same '+profile.club+' and '+profile.shot.toLowerCase()+'.',
   out.steps[0],
   'Record three comfortable swings with the same cue. Mark '+at+' consistently and compare the range of values. Avoid steering toward either extreme.'
  ],retest:'Check whether the measurements still alternate above and below the band. If they do, review the clips together before choosing a correction.',references:['projection','rhythm']};
 }
 if(profile.club.endsWith('wedge')&&shortened(profile.shot)){
  out.steps.push('Keep the intended carry and swing length the same for the retest; record carry separately if you can measure it.');
  out.references.push('wedge');
 }
 return out;
}
export function recordedTempo(m:Marks){
 if(m.Address===undefined||m.Top===undefined||m.Impact===undefined||!Number.isFinite(m.Address)||!Number.isFinite(m.Top)||!Number.isFinite(m.Impact)||m.Address<0||!(m.Address<m.Top&&m.Top<m.Impact))return null;
 const backswing=m.Top-m.Address,downswing=m.Impact-m.Top;
 return {backswing,downswing,ratio:backswing/downswing};
}
