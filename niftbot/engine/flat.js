// 2D cartoon engine: the same story, shots and captions as the 3D one, drawn flat on a canvas.
// Characters come from cartoon-short-kit (engine/toon).
import {Pen,bodyFront,headBlob,blobPts,INK} from './toon/toon.js'
import {LOOK} from './people.js'
import {captions} from './captions.js'
import {at,PARTS} from './art.js'
const {w:W=1080,h:H=1920}=window.STAGE||{},out=document.getElementById('c');out.width=W;out.height=H
const g=out.getContext('2d'),P=new Pen(g),BUILDS={adult:[1.1,1.4],stout:[1.12,1.3],kid:[.78,.86]}
await document.fonts.load('800 90px Poppins')
const hex=n=>typeof n==='number'?'#'+n.toString(16).padStart(6,'0'):n
const rnd=i=>{const x=Math.sin(i*91.7+3.1)*43758.5453;return x-Math.floor(x)}
let shots=[],own={},art={cast:{},places:{},moves:{}},drawn={},loading=Promise.resolve()
// new art arrives as SVG and is turned into pictures once, before the first frame
const picture=(inner,w,h)=>{const i=new Image();i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(/^\s*<svg/i.test(inner)?inner:`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`);return i}
window.setShots=(s,chars=[])=>{shots=s;own=Object.fromEntries(chars.map(c=>[c.name,c.look]));art=chars.art||{cast:{},places:{},moves:{}};drawn={};for(const k in backs)delete backs[k]
  const all=[],load=(name,svg,w,h)=>{const i=picture(String(svg),w,h);all.push(i.decode().catch(()=>{throw Error(`The drawing of ${name} is not valid SVG.`)}));return i}
  for(const x of s)if(art.sets?.[x.place]&&!art.places[x.place])throw Error(`"${x.place}" is only built in 3D. Remove look: flat, or give it a 2D drawing.`)
  for(const [n,v] of Object.entries(art.places))drawn[n]=load(n,v,W,H)
  for(const [n,v] of Object.entries(art.cast))if(v.draw){const d=drawn['@'+n]={faces:{}};for(const p of PARTS)if(v.draw[p])d[p]=load(n+' '+p,v.draw[p],600,1000);for(const [f,x] of Object.entries(v.draw.faces||{}))d.faces[f]=load(n+' face '+f,x,600,1000)}
  loading=Promise.all(all)}
// parts are drawn on a 600x1000 sheet, feet at (300,975), and turn about these points
const PIVOT={body:[300,700],head:[300,430],armL:[230,480],armR:[370,480],legL:[265,720],legR:[335,720]}
function usual(act,part,t,talking){const w=Math.sin(t*9),side=part.endsWith('L')?1:-1
  if((act==='walk'||act==='run')&&part.startsWith('leg'))return [w*24*side,0,0]
  if((act==='walk'||act==='run')&&part.startsWith('arm'))return [-w*30*side,0,0]
  if(['wave','cheer','raise','point','clap'].includes(act)&&part==='armR')return [-120+w*18,0,0]
  if(act==='cheer'&&part==='armL')return [120-w*18,0,0]
  if(part==='head')return [talking?Math.sin(t*7)*4:Math.sin(t*1.7)*1.5,0,talking?-Math.abs(w)*6:0]
  return [0,0,part==='body'?Math.sin(t*2.4)*4:0]}
function made(name,x,y,k,{act,mood,talking,face,t}){const d=drawn['@'+name],move=art.moves[act]
  const want=FACES[mood]||FACES[act]||'neutral',mouth=talking&&Math.floor(t*9)%3,f=(mouth&&d.faces.talk)||d.faces[mood]||d.faces[want]||d.faces[want==='grin'||want==='laugh'?'happy':want]||d.faces.neutral
  const all=move?at(move,'all',t):[0,0,['jump','cheer','dance','fly','float'].includes(act)?-Math.abs(Math.sin(t*5))*60:0]
  g.save();g.translate(x,y);g.scale(k,k);disc(0,0,150,26,'rgba(20,8,30,.25)',0);g.translate(all[1],all[2]);g.rotate(all[0]*Math.PI/180);g.translate(-300,-975)
  const b=move?at(move,'body',t):usual(act,'body',t)
  for(const part of ['legL','legR','body','armL','head','armR']){if(!d[part])continue;const [r,dx,dy]=move?at(move,part,t):usual(act,part,t,talking),[px,py]=PIVOT[part]
    g.save();if(part!=='body'&&!part.startsWith('leg'))g.translate(b[1],b[2]);g.translate(px+dx,py+dy);g.rotate(r*Math.PI/180);g.translate(-px,-py);g.drawImage(d[part],0,0,600,1000);if(part==='head'&&f)g.drawImage(f,0,0,600,1000);g.restore()}
  g.restore()}

export function outfit(L){
  return {skin:hex(L.skin),jacket:hex(L.top),pants:hex(L.legs),boots:L.shoe||'#2b2230',moustache:L.beard?hex(L.brow)||'#d9d9e0':undefined,
    hat:L.hat==='top'?'tophat':L.hat?'cap':'hair',cap:L.hatc||(L.hat==='police'?hex(L.top):'#d8343a'),hair:L.hair,
    build:L.s<.85?'kid':L.s>1.1?'stout':'adult',long:L.style==='long'||L.style==='pony'}}

// ---------- backgrounds: sky, ground and a few big shapes per place
const SKY={day:['#7fc8ff','#e8f6ff'],dusk:['#5b4b8a','#ffb27a'],night:['#0b1030','#2b3566'],blood:['#2a0510','#a3202c'],dream:['#6a5acd','#ffc4e8'],storm:['#2c333d','#7d8a96']}
const DIM={day:0,dusk:.14,night:.42,blood:.25,dream:0,storm:.28}
const rect=(x,y,w,h,f,line=7)=>{g.fillStyle=f;g.fillRect(x,y,w,h);if(line){g.lineWidth=line;g.strokeStyle=INK;g.strokeRect(x,y,w,h)}}
const poly=(pts,f,line=7)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=f;g.fill();if(line){g.lineWidth=line;g.lineJoin='round';g.strokeStyle=INK;g.stroke()}}
const disc=(x,y,rx,ry,f,line=7)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fillStyle=f;g.fill();if(line){g.lineWidth=line;g.strokeStyle=INK;g.stroke()}}
const windows=(x,y,cols,rows,w,h,gx,gy,lit)=>{for(let c=0;c<cols;c++)for(let r=0;r<rows;r++){rect(x+c*gx,y+r*gy,w,h,lit&&rnd(c*7+r+x)>.35?'#ffd978':'#bfe3f5',5);rect(x+c*gx+w/2-3,y+r*gy,6,h,INK,0)}}
const tree=(x,y,s,leaf='#4f9d55')=>{rect(x-18*s,y-150*s,36*s,160*s,'#7a4f32');for(const [dx,dy,r] of [[-70,-180,80],[70,-180,80],[0,-260,105]])disc(x+dx*s,y+dy*s,r*s,r*s,leaf)}
const house=(x,w,h,wall,roof,lit,floor)=>{rect(x,floor-h,w,h,wall);poly([[x-30,floor-h],[x+w/2,floor-h-w*.45],[x+w+30,floor-h]],roof);windows(x+40,floor-h+50,2,1,80,90,w-160,0,lit);rect(x+w/2-45,floor-150,90,150,'#8a4b32');disc(x+w/2+22,floor-75,7,7,'#f2c14e',3)}
const GROUND=1330
const PLACE={
  street(lit){house(-60,420,470,'#f1c9a5','#b8504a',lit,GROUND);house(400,330,390,'#b9d7c2','#4d6a8f',lit,GROUND);house(780,400,520,'#d9c3ea','#7a4a63',lit,GROUND);rect(0,GROUND,W,600,'#8d8f9b');rect(0,GROUND,W,80,'#c9c6bd');for(let i=0;i<5;i++)rect(80+i*240,1690,120,22,'#f4f1ea',0);tree(1010,GROUND+30,.8)},
  room(lit){rect(0,0,W,GROUND,'#f2d9b8',0);rect(600,330,340,380,lit?'#1b2352':'#aee0fa');rect(762,330,16,380,INK,0);rect(600,512,340,16,INK,0);rect(90,820,330,510,'#a86a45');for(const y of [920,1060,1200])rect(120,y,270,100,'#c08357',5);disc(255,770,95,60,'#ffe08a');rect(0,GROUND,W,600,'#b9855a');for(let y=GROUND;y<H;y+=95)rect(0,y,W,5,'#8a5f3e',0)},
  plaza(lit){for(let i=0;i<4;i++){const x=i*290-40,h=520+rnd(i)*220;rect(x,GROUND-h,270,h,['#e8b48f','#c9d4e8','#e7d28f','#cfb4d9'][i]);windows(x+40,GROUND-h+60,2,3,70,90,120,150,lit)}rect(0,GROUND,W,600,'#cdbda4');disc(W/2,GROUND+20,230,60,'#9fd8ef');rect(W/2-30,GROUND-220,60,230,'#d9d3c7');disc(W/2,GROUND-230,100,28,'#9fd8ef')},
  gate(){rect(0,640,W,690,'#9a96a6');for(let x=0;x<W;x+=180)rect(x,560,100,90,'#9a96a6');g.beginPath();g.rect(360,860,360,470);g.fillStyle='#3a2d3f';g.fill();disc(540,862,180,150,'#3a2d3f');for(let x=390;x<720;x+=60)rect(x,800,14,530,'#6d6a75',0);rect(0,GROUND,W,600,'#a58f76')},
  school(){rect(0,0,W,GROUND,'#dfe9d8',0);rect(150,420,780,430,'#2f6b4f',18);g.fillStyle='#eef6ee';g.font='800 70px Poppins';g.textAlign='center';g.fillText('2 + 2 = ?',540,650);rect(0,GROUND,W,600,'#c99a6b');for(const x of [60,780]){rect(x,1500,240,40,'#8a5a3a');rect(x+25,1540,20,200,'#5a3b2a');rect(x+195,1540,20,200,'#5a3b2a')}},
  basement(){rect(0,0,W,GROUND,'#5e4a52',0);for(let y=0;y<GROUND;y+=90)for(let x=(y/90%2)*-90;x<W;x+=180)rect(x,y,180,90,'#6d555c',4);rect(510,0,8,330,INK,0);disc(514,370,45,55,'#ffe08a');rect(0,GROUND,W,600,'#3f373d')},
  shrine(){tree(90,GROUND,1.5,'#d98ab0');tree(1010,GROUND,1.4,'#d98ab0');for(const x of [300,720])rect(x,700,60,630,'#c3382f');poly([[180,640],[900,640],[860,720],[220,720]],'#c3382f');rect(260,800,560,50,'#c3382f');rect(0,GROUND,W,600,'#b7b0a0')},
  forest(){for(let i=0;i<7;i++)tree(i*180+40*rnd(i),GROUND-60,1.2+rnd(i+9)*.5,'#2f6e48');rect(0,GROUND,W,600,'#4c8a4a');tree(60,GROUND+120,1.7);tree(1040,GROUND+140,1.6)},
  beach(){rect(0,960,W,370,'#2f9fc9');for(let i=0;i<14;i++)rect(rnd(i)*W,1000+rnd(i+20)*280,90,9,'#bfeaf5',0);rect(0,GROUND,W,600,'#f2d596');rect(880,900,30,480,'#8a5a3a');for(const [dx,dy] of [[-170,30],[-110,-90],[110,-90],[170,30]])poly([[895,900],[895+dx*.5,900+dy-50],[895+dx,900+dy+40]],'#3f9a55')},
  rooftop(lit){for(let i=0;i<8;i++){const h=250+rnd(i)*520;rect(i*145-20,GROUND-h,130,h,'#39405f');windows(i*145+5,GROUND-h+30,2,Math.floor(h/90)-1,30,45,55,90,lit)}rect(0,GROUND-70,W,70,'#6b6470');rect(0,GROUND,W,600,'#857d88')},
  arena(){rect(0,560,W,770,'#5b4a6e');for(let r=0;r<6;r++)for(let i=0;i<19;i++)disc(i*60+(r%2)*30,640+r*105,22,26,['#f2b51f','#d9506a','#4f7fb8','#5d8a3a'][(i+r*3)%4],4);rect(0,1240,W,90,'#d9a845');rect(0,GROUND,W,600,'#d8c09a')},
  snow(lit){house(90,420,420,'#a8584a','#eef4fb',lit,GROUND);tree(850,GROUND,1.3,'#e6f0f7');rect(0,GROUND,W,600,'#eef4fb')},
  castle(){rect(200,620,680,710,'#b9b3c4');for(const x of [90,810]){rect(x,460,180,870,'#a7a0b5');poly([[x-20,460],[x+90,250],[x+200,460]],'#5b4a8a')}windows(330,740,3,2,80,120,170,220,true);rect(450,1090,180,240,'#4a3242');rect(0,GROUND,W,600,'#8a7f70')},
  volcano(){poly([[60,GROUND],[420,600],[660,600],[1020,GROUND]],'#4a3236');poly([[420,600],[470,760],[520,650],[570,850],[620,660],[660,600]],'#ff7a2a');rect(0,GROUND,W,600,'#3a272c');for(let i=0;i<8;i++)disc(rnd(i)*W,1450+rnd(i+5)*420,110,18,'#ff6a1f',0)},
  moon(){for(let i=0;i<70;i++)disc(rnd(i)*W,rnd(i+80)*GROUND,3,3,'#fff',0);disc(820,430,150,150,'#3f7fd0');rect(0,GROUND,W,600,'#b9b9c4');for(let i=0;i<9;i++)disc(rnd(i+3)*W,1420+rnd(i+7)*440,70+rnd(i)*60,26,'#9a9aa8',5)},
}
const backs={}
function background(place,time){const id=place+time,given=drawn[place];if(!backs[id]){const lit=!['day','dream'].includes(time),[a,b]=place==='moon'?['#05060f','#151a33']:SKY[time]||SKY.day,v=g.createLinearGradient(0,0,0,GROUND);v.addColorStop(0,a);v.addColorStop(1,b);g.fillStyle=v;g.fillRect(0,0,W,H);if(given)g.drawImage(given,0,0,W,H);else(PLACE[place]||PLACE.street)(lit)
    if(DIM[time]){g.fillStyle=`rgba(12,8,40,${DIM[time]})`;g.fillRect(0,0,W,H)}
    const c=backs[id]=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(out,0,0)}
  return backs[id]}

// ---------- characters; feet at (x,y), k scales the kit's drawing
const FACES={laugh:'laugh',laughing:'laugh',happy:'grin',cheer:'grin',dance:'grin',clap:'grin',sad:'sad',cry:'sad',kneel:'sad',shock:'shock',fall:'shock',hit:'pained',struck:'pained',stagger:'pained',punch:'angry',strike:'angry',combo:'angry',angry:'angry',point:'stern',smug:'smile',shiver:'nervous',sneak:'nervous',sleep:'snore',neutral:'neutral'}
function person(name,x,y,k,{act,mood,talking,face,t,i}){
  if(name==='monster')return beast(x,y,k,t)
  if(drawn['@'+name])return made(name,x,y,k,{act,mood,talking,face,t})
  const L=own[name]||LOOK[name]||LOOK.leo,o=outfit(L),[torso,legs]=BUILDS[o.build],hb=headBlob(i+2,o.build==='kid'?122:118,face),HH=2*hb.b
  const walking=act==='walk'||act==='run',mode=walking?'march':act==='sit'?'sit':act==='fall'?'fall':'stand'
  let expr=FACES[mood]||FACES[act]||'smile';if(talking&&Math.floor(t*9)%3)expr=expr==='sad'||expr==='angry'?'shock':'talk'
  const hop=['jump','cheer','dance','fly','float','powerup','soar'].includes(act)?Math.abs(Math.sin(t*5))*60:0,lunge=['punch','strike','combo','dash','hit'].includes(act)?Math.max(0,Math.sin(t*9))*70*face:0
  g.save();g.translate(x+lunge,y-hop*k);g.scale(k,k)
  disc(0,hop+4,150,26,'rgba(20,8,30,.25)',0)
  g.translate(-300,-975)
  if(o.long){const hc=975-(legs+torso)*HH-hb.b;P.poly(blobPts(300,hc+.14*HH,{...hb,a:hb.a*1.2,b:hb.b*1.28}),o.hair,6)}
  bodyFront(P,o,{mode,phase:t*(act==='run'?2.4:1.3),expr,facing:face,seed:i+2,blink:(t+i*.7)%3.1<.12?1:0,headTilt:talking?Math.sin(t*7)*2.5:0,tilt:act==='bow'?14:lunge?face*5:0,
    wave:['wave','raise','cheer','point','clap'].includes(act)?Math.sin(t*10):undefined})
  g.restore()}
function beast(x,y,k,t){g.save();g.translate(x,y);g.scale(k,k);const b=Math.sin(t*3)*14
  disc(0,0,260,40,'rgba(20,8,30,.3)',0);P.poly(blobPts(0,-430-b,{...headBlob(9,300,0),b:420,noise:.05}),'#17121f',7)
  for(const s of [-1,1]){poly([[s*190,-780-b],[s*290,-990-b],[s*80,-830-b]],'#17121f');disc(s*95,-590-b,48,34,'#ff2a35');disc(s*95,-590-b,12,24,INK,0)}
  poly([[-140,-430-b],[-90,-350-b],[-45,-425-b],[0,-345-b],[45,-425-b],[90,-350-b],[140,-430-b]],'#f4f1ea');g.restore()}
function duck(x,y,k,t){g.save();g.translate(x,y-Math.abs(Math.sin(t*7))*22);g.scale(k,k)
  disc(0,-70,120,80,'#ffd23f');disc(70,-175,68,64,'#ffd23f');poly([[125,-185],[200,-165],[125,-145]],'#f28c28');disc(92,-192,9,12,INK,0);poly([[-60,-90],[30,-85],[-35,-35]],'#f2b51f',5);g.restore()}

const CLOSE=['close','closeside','eyes','fist','shoulder'],FAR=['wide','top','sky','crash','wall','behind','side']
window.frame=async t=>{await loading;let i=shots.findIndex(s=>t<s.t1);if(i<0)i=shots.length-1;const s=shots[i],u=Math.min(1,Math.max(0,(t-s.t0)/(s.t1-s.t0)))
  const fx=Object.fromEntries(s.fx.map(f=>[f.split(':')[0],f.split(':')[1]])),who=s.who.slice(0,3),n=who.length,sp=Math.max(0,who.indexOf(s.voice))
  const close=CLOSE.includes(s.cam),base=n===1?(FAR.includes(s.cam)?1.05:1.3):n===2?1.12:.88
  // the camera: a zoom around the speaker's head for close shots, a slow push or pull for the rest
  const xs=who.map((_,j)=>n===1?W/2:W*(j+.5)/n),z=close?1.75:s.cam==='pull'?1.12-.12*u:1+.07*u,fxp=close?xs[sp]:W/2,fyp=close?1500-640*base:H*.55
  g.save();g.translate(W/2,close?H*.42:H*.55);g.scale(z,z);g.translate(-fxp,-fyp)
  if(s.fx.some(f=>f==='impact')&&t-s.t0<.35)g.translate(Math.sin(t*90)*14,Math.cos(t*70)*10)
  g.drawImage(background(s.place,s.time),0,0)
  if('monster' in fx&&!who.includes('monster'))beast(W*.72,GROUND+60,.8,t)
  who.forEach((name,j)=>{const act=s.acts[j]||s.act,walk=act==='walk'||act==='run',enter=walk?(1-u)*(xs[j]<W/2?-320:320):0
    person(name,xs[j]+enter,1560,name==='monster'?base*.8:base,{act,mood:s.mood,talking:s.quote&&s.voice===name,face:n>1?Math.sign(W/2-xs[j]):0,t,i:j})})
  if('duck' in fx)duck(W*.16,1680,1,t)
  g.restore()
  if('rain' in fx||s.time==='storm'){g.strokeStyle='rgba(200,225,255,.55)';g.lineWidth=4;g.beginPath();for(let k=0;k<140;k++){const x=rnd(k)*W*1.2,y=(rnd(k+200)*H+t*1900)%H;g.moveTo(x,y);g.lineTo(x-18,y+70)}g.stroke()}
  if('speed' in fx){g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=8;g.beginPath();for(let k=0;k<26;k++){const y=(rnd(k)*H+t*300)%H,x=(rnd(k+40)*W*2+t*2600)%(W*2)-W/2;g.moveTo(x,y);g.lineTo(x+260,y)}g.stroke()}
  if(fx.number){g.save();g.font='800 230px Poppins';g.textAlign='center';g.lineWidth=36;g.lineJoin='round';g.strokeStyle=INK;g.strokeText(fx.number,W/2,430);g.fillStyle='#8fe388';g.fillText(fx.number,W/2,430);g.restore()}
  if('redlight' in fx){g.fillStyle='rgba(255,0,30,.14)';g.fillRect(0,0,W,H)}
  const flash=('flash' in fx||'lightning' in fx)?1-(t-s.t0)*3.2:0;if(flash>0){g.fillStyle=`rgba(255,255,255,${flash})`;g.fillRect(0,0,W,H)}
  const v=g.createRadialGradient(W/2,H*.45,H*.3,W/2,H*.45,H*.7);v.addColorStop(0,'rgba(10,0,25,0)');v.addColorStop(1,'rgba(10,0,25,.28)');g.fillStyle=v;g.fillRect(0,0,W,H)
  captions(g,shots,s,t,W,H)
  return out}
window.ready=true
