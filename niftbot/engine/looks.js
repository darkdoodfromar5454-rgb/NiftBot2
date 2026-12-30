// Other looks for the same people. The joints stay, so every move, mood and camera works in all of them.
import * as T from 'three'
const std=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.8,...o})
const add=(p,g,m,x,y,z)=>{const k=new T.Mesh(g,m);k.position.set(x,y,z);k.castShadow=k.receiveShadow=true;p.add(k);return k}
const hide=o=>o.children.forEach(c=>{if(c.isMesh)c.visible=false})
const INK=std(0x14141a,{roughness:.6})
// A stick figure: thin black limbs and a round white head that keeps the drawn face. The tie colour tells people apart.
export function stick(q){ const rod=(p,len,y)=>add(p,new T.CapsuleGeometry(.13,len,4,12),INK,0,y,0)
 // limbs start at the spine and spread outward
 const splay=(o,x,angle,len)=>{hide(o);o.position.x=x;const k=new T.Group();k.rotation.z=angle;o.add(k);rod(k,len,-len/2-.05)}
 splay(q.legL,-.08,-.2,1.9);splay(q.legR,.08,.2,1.9);splay(q.armL,-.1,-.6,1.7);splay(q.armR,.1,.6,1.7)
 hide(q.body);rod(q.body,1.75,1.05);const c=new T.Color(q.L.top);add(q.body,new T.ConeGeometry(.26,.8,4),std(c),0,1.45,.14).rotation.x=Math.PI
 q.head.children.forEach(k=>{if(k!==q.face)k.visible=false});add(q.head,new T.SphereGeometry(.62,32,22),std(0xffffff),0,0,0);const ring=add(q.head,new T.TorusGeometry(.62,.05,10,48),INK,0,0,.02);ring.castShadow=false;q.face.scale.setScalar(1.02)}
// A block world person: square head, painted in big square pixels. The art is made here, not taken from any game.
function pixels(base,paint){const c=document.createElement('canvas');c.width=c.height=8;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,8,8)
 for(let i=0;i<20;i++){g.fillStyle=i%2?'#ffffff14':'#00000018';g.fillRect((i*5)%8,(i*3+i%4)%8,1,1)}paint?.(g);const t=new T.CanvasTexture(c);t.magFilter=t.minFilter=T.NearestFilter;t.colorSpace=T.SRGBColorSpace;return std(0xffffff,{map:t,roughness:.9})}
const hex=c=>'#'+new T.Color(c).getHexString()
export function voxel(q){const L=q.L,skin=hex(L.skin),hair=hex(L.hair),eye=hex(L.eye||'#333333')
 const box=(p,w,h,d,m,y)=>add(p,new T.BoxGeometry(w,h,d),m,0,y,0)
 for(const l of [q.legL,q.legR]){hide(l);box(l,.98,2,.98,pixels(hex(L.legs),g=>{g.fillStyle='#3a3038';g.fillRect(0,6,8,2)}),-1)}
 for(const a of [q.armL,q.armR]){hide(a);box(a,.98,2,.98,pixels(skin,g=>{g.fillStyle=hex(L.top);g.fillRect(0,0,8,4)}),-.75)}
 hide(q.body);box(q.body,2,2,1,pixels(hex(L.top)),1)
 q.head.children.forEach(k=>{if(k!==q.face)k.visible=false});q.face.layers.set(1)
 const plain=pixels(skin),top=pixels(hair),side=pixels(skin,g=>{g.fillStyle=hair;g.fillRect(0,0,8,3)})
 const front=pixels(skin,g=>{g.fillStyle=hair;g.fillRect(0,0,8,2);g.fillRect(0,2,1,1);g.fillRect(7,2,1,1);for(const x of [1,5]){g.fillStyle='#fff';g.fillRect(x,4,2,1);g.fillStyle=eye;g.fillRect(x===1?2:5,4,1,1)}g.fillStyle='#6a3028';g.fillRect(3,6,2,1)})
 box(q.head,1.3,1.3,1.3,[side,side,top,plain,front,top],0)}
// 3D cartoon: flat bands of light and an ink line around every part (a slightly bigger copy, seen from inside).
const RAMP=new T.DataTexture(new Uint8Array([120,190,255]),3,1,T.RedFormat);RAMP.needsUpdate=true
const LINE=new T.MeshBasicMaterial({color:0x14101c,side:T.BackSide})
export function cartoon(q){const parts=[];q.g.traverse(o=>{if(o.isMesh&&o!==q.face)parts.push(o)})
 const flat=m=>new T.MeshToonMaterial({color:m.color,map:m.map,vertexColors:m.vertexColors,side:m.side,gradientMap:RAMP})
 for(const k of parts){k.material=Array.isArray(k.material)?k.material.map(flat):flat(k.material);k.geometry.computeBoundingBox();const s=k.geometry.boundingBox.getSize(new T.Vector3()),o=new T.Mesh(k.geometry,LINE)
  o.scale.set(...[s.x,s.y,s.z].map(v=>1+.09/Math.max(v,.3)));o.position.copy(k.geometry.boundingBox.getCenter(new T.Vector3())).multiply(new T.Vector3(1,1,1).sub(o.scale));k.add(o)}}
