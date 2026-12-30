// fx=party: hats on everyone, strings of flags and bulbs, coloured light and falling paper.
import * as T from 'three'
const COLORS=[0xff4d6d,0xffc93a,0x37d67a,0x38c8e8,0x8f6bff,0xff7a1f],rnd=n=>{const x=Math.sin(n*91.7+2.9)*43758.5453;return x-Math.floor(x)}
let deco,paper,lights,hats=[]
const flat=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.5,side:T.DoubleSide,...o})
function build(S){deco=new T.Group();S.add(deco)
  const tri=new T.BufferGeometry();tri.setAttribute('position',new T.Float32BufferAttribute([-.3,0,0,.3,0,0,0,-.7,0],3));tri.computeVertexNormals()
  for(const [z,y] of [[-5,8.6],[-8,10.4]])for(let i=0;i<30;i++){const x=(i-14.5)*.72,sag=(x/11)**2*1.6,f=new T.Mesh(tri,flat(COLORS[i%6]));f.position.set(x,y+sag,z);deco.add(f)
    if(i%3===0){const b=new T.Mesh(new T.SphereGeometry(.16,10,8),flat(0xfff2b0,{emissive:0xffd060,emissiveIntensity:1.5}));b.position.set(x,y+sag+.45,z+.1);deco.add(b)}}
  paper=new T.InstancedMesh(new T.PlaneGeometry(.13,.2),flat(0xffffff),220);for(let i=0;i<220;i++)paper.setColorAt(i,new T.Color(COLORS[i%6]));deco.add(paper)
  lights=[[-7,0xff3fa4],[7,0x38c8e8]].map(([x,c])=>{const l=new T.PointLight(c,0,30);l.position.set(x,6,3);deco.add(l);return l})}
export function party(S,cast,s,t){const on=s.fx.some(f=>f==='party');for(const h of hats)h.visible=false
  if(!on){if(deco)deco.visible=false;return}
  if(!deco)build(S);deco.visible=true;const o=new T.Object3D()
  for(let i=0;i<220;i++){o.position.set((rnd(i)-.5)*18,10-(t*(1+rnd(i+1))+rnd(i+2)*10)%10,-rnd(i+3)*9+2);o.rotation.set(t*3+i,t*2+i*2,i);o.updateMatrix();paper.setMatrixAt(i,o.matrix)}paper.instanceMatrix.needsUpdate=true
  lights.forEach((l,i)=>l.intensity=90+60*Math.sin(t*5+i*2.5))
  s.who.forEach((w,i)=>{const q=cast[w];if(!q?.g.visible||w==='monster')return
    if(!q.hat){q.hat=new T.Mesh(new T.ConeGeometry(.36,.9,20),flat(COLORS[(i*2+1)%6]));const top=new T.Mesh(new T.SphereGeometry(.12,10,8),flat(0xffffff));top.position.y=.5;q.hat.add(top);q.hat.position.set(.18,1.12,0);q.hat.rotation.z=-.18;q.neck.add(q.hat);q.hat.position.y=1.7;hats.push(q.hat)}
    q.hat.visible=true})}
