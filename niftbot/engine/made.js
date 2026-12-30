// Builds new 3D things from the art in a story: sets (places) and clothes, hair and bodies for new characters.
import * as T from 'three'
import {RoundedBoxGeometry} from '../vendor/addons/geometries/RoundedBoxGeometry.js'
import {at} from './art.js'
const num=(v,d,lo=-500,hi=500)=>Number.isFinite(+v)?Math.max(lo,Math.min(hi,+v)):d,vec=(a,d)=>d.map((x,i)=>num(a?.[i],x)),R=Math.PI/180
// words on a flat board: signs, scoreboards, prints on clothes
function words(s){const [w,h]=vec(s.size,[3,1]).map(x=>Math.max(.1,Math.abs(x))),c=document.createElement('canvas');c.width=1024;c.height=Math.max(64,Math.min(1024,Math.round(1024*h/w)));const g=c.getContext('2d')
  if(s.back){g.fillStyle=s.back;g.fillRect(0,0,c.width,c.height)}
  const t=String(s.text).slice(0,60);let f=c.height*.7;g.font=`800 ${f}px Poppins, sans-serif`;const m=g.measureText(t).width;if(m>960)f*=960/m;g.font=`800 ${f}px Poppins, sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=s.color||'#ffffff';g.fillText(t,512,c.height/2)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;const q=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,transparent:!s.back,roughness:.8,side:T.DoubleSide}));q.rotation.set(...vec(s.rot,[0,0,0]).map(x=>x*R));return q}
function mesh(s){if(s.shape==='text')return words(s)
  const [a,b,c]=vec(s.size,[1,1,1]).map(x=>Math.max(.02,Math.abs(x)))
  const g=s.shape==='sphere'?new T.SphereGeometry(.5,24,18).scale(a,b,c):s.shape==='cylinder'?new T.CylinderGeometry(a/2,c/2,b,24):s.shape==='cone'?new T.ConeGeometry(a/2,b,24):s.shape==='torus'?new T.TorusGeometry(a/2,b/2,12,32):s.shape==='box'?new T.BoxGeometry(a,b,c):new RoundedBoxGeometry(a,b,c,3,Math.min(a,b,c)*.22)
  const color=new T.Color(/^#[0-9a-f]{6}$/i.test(s.color)?s.color:'#888888'),m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.7,...(s.glow?{emissive:color,emissiveIntensity:1.2}:{})}))
  m.rotation.set(...vec(s.rot,[0,0,0]).map(x=>x*R));m.castShadow=m.receiveShadow=true;return m}
export function makeSet(def){const g=new T.Group(),floor=mesh({shape:'box',size:[200,.2,200],color:def.ground||'#7fbf6a'});floor.position.set(0,-.12,-40);g.add(floor)
  for(const s of def.shapes){const m=mesh(s||{});m.position.set(...vec(s?.at,[0,0,-12]));g.add(m)}return g}
// shapes are written where they sit on a standing character (feet at 0); each moves with its body part
export const PIVOT={body:[0,2,0],head:[0,4.69,0],armL:[-1.5,3.75,0],armR:[1.5,3.75,0],legL:[-.5,2,0],legR:[.5,2,0]}
export function dress(q,model={}){for(const [part,list] of Object.entries(model)){const to=q[part],p=PIVOT[part];if(!to||!p||!Array.isArray(list))continue
    // a new head keeps the flat face, so expressions still work; a new body part replaces the block
    const keep=part==='head'?(model.noFace?[]:[to.children[0],q.face]):[q.armL,q.armR,q.neck];for(const o of to.children)if(!keep.includes(o))o.visible=false
    for(const s of list.slice(0,80)){const m=mesh(s||{}),k=part==='head'?1.12:1;m.position.set(...vec(s?.at,p).map((x,i)=>(x-p[i])/k));m.scale.multiplyScalar(1/k);to.add(m)}}}
export function play(q,move,t){const add=(o,p)=>{const [x,y,z]=at(move,p,t);o.rotation.x+=x*R;o.rotation.y+=y*R;o.rotation.z+=z*R}
  for(const p of ['body','armL','armR','legL','legR'])add(q[p],p);add(q.neck,'head');const [x,y,z]=at(move,'all',t);q.g.position.x+=x;q.g.position.y+=y;q.g.position.z+=z}
