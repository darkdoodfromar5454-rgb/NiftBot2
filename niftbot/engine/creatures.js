// Creatures are smooth organic shapes with their own way of moving, never the block body.
import * as T from 'three'
const rnd=n=>{const x=Math.sin(n*91.7+1.3)*43758.5453;return x-Math.floor(x)}
const std=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.75,...o})
const add=(p,g,m,x=0,y=0,z=0)=>{const k=new T.Mesh(g,m);k.position.set(x,y,z);k.castShadow=k.receiveShadow=true;p.add(k);return k}
const ball=(p,m,r,x,y,z,sx=1,sy=1,sz=1)=>{const k=add(p,new T.SphereGeometry(r,32,22),m,x,y,z);k.scale.set(sx,sy,sz);return k}
// a tube that gets thinner: necks, arms and legs
function limb(p,m,points,r0,r1){const c=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),N=20,K=14,g=new T.TubeGeometry(c,N,1,K),a=g.attributes.position,P=new T.Vector3(),V=new T.Vector3()
 for(let i=0;i<=N;i++){c.getPointAt(i/N,P);const r=r0+(r1-r0)*i/N;for(let k=0;k<=K;k++){const n=i*(K+1)+k;V.fromBufferAttribute(a,n).sub(P).multiplyScalar(r).add(P);a.setXYZ(n,V.x,V.y,V.z)}}g.computeVertexNormals()
 ball(p,m,r0,...points[0]);ball(p,m,r1,...points.at(-1));return add(p,g,m)}
// many small cones that follow an ellipsoid: fur and feather tips
function coat(p,m,n,[x,y,z],[rx,ry,rz],len,width,droop=.6){const g=new T.ConeGeometry(width,len,5);g.translate(0,len/2,0);const all=new T.InstancedMesh(g,m,n),o=new T.Object3D(),up=new T.Vector3(0,1,0)
 for(let i=0;i<n;i++){const h=1-2*(i+.5)/n,r=Math.sqrt(1-h*h),a=i*2.39996,d=new T.Vector3(Math.cos(a)*r,h,Math.sin(a)*r);o.position.set(x+d.x*rx*.96,y+d.y*ry*.96,z+d.z*rz*.96);o.quaternion.setFromUnitVectors(up,d.clone().add(new T.Vector3(0,-droop,-droop*.5)).normalize());o.scale.setScalar(.6+rnd(i)*.8)
  // the face stays clear
  if(d.z>.6&&d.y>-.3)o.scale.setScalar(0);o.updateMatrix();all.setMatrixAt(i,o.matrix)}
 all.castShadow=true;p.add(all)}
function eye(p,x,y,z,r,iris,glow){ball(p,std(0xffffff,{roughness:.2}),r,x,y,z);const i=ball(p,std(iris,{roughness:.2,...(glow?{emissive:iris,emissiveIntensity:1.6}:{})}),r*.55,x,y,z+r*.62);ball(i,std(0x05030a,{roughness:.1}),r*.3,0,0,r*.36);ball(p,new T.MeshBasicMaterial({color:0xffffff}),r*.13,x+r*.22,y+r*.3,z+r*1.12)}

export function duck(){const g=new T.Group(),body=new T.Group();g.add(body)
 const white=std(0xfbf6ea),shade=std(0xece2cc),orange=std(0xff9a1f,{roughness:.45})
 ball(body,white,1,0,1.35,-.15,.95,.85,1.3);ball(body,white,.6,0,1.25,.75,1,1,1);const tail=add(body,new T.ConeGeometry(.45,1,20),white,0,1.8,-1.45);tail.rotation.x=-1.05
 const head=new T.Group();body.add(head);limb(body,white,[[0,1.55,.8],[0,2.15,1.25],[0,2.65,.95],[0,2.95,1.1]],.42,.26)
 head.position.set(0,3.05,1.18);ball(head,white,.48,0,0,0,1,.95,1.05)
 ball(head,orange,.26,0,-.08,.55,1.05,.34,1.5);ball(head,std(0xe07a10,{roughness:.5}),.22,0,-.2,.5,1,.28,1.35)
 for(const s of [-1,1]){eye(head,s*.27,.12,.34,.12,0x241a12)}
 const wings=[-1,1].map(s=>{const w=new T.Group();w.position.set(s*.86,1.6,.25);body.add(w);for(let row=0;row<3;row++)for(let i=0;i<5-row;i++){const f=ball(w,row%2?shade:white,.22,s*(.04+row*.045),-.05-row*.26+i*.02,-.25-i*.28-row*.12,.28,.62,1.9-i*.1);f.rotation.x=-.12-i*.05}return w})
 const feet=[-1,1].map(s=>{const f=new T.Group();f.position.set(s*.42,.72,-.05);g.add(f);limb(f,orange,[[0,0,0],[0,-.38,.02],[0,-.66,.05]],.11,.08);for(const t of [-1,0,1]){const toe=limb(f,orange,[[0,-.67,.05],[t*.24,-.68,.58-Math.abs(t)*.08]],.07,.045);toe.castShadow=true}
  const web=new T.Shape();web.moveTo(0,0);web.lineTo(-.26,.52);web.quadraticCurveTo(0,.42,0,.6);web.quadraticCurveTo(0,.42,.26,.52);const m=add(f,new T.ShapeGeometry(web),std(0xffa630,{side:T.DoubleSide}),0,-.69,.04);m.rotation.x=Math.PI/2;return f})
 // a waddle: the body rolls over the standing foot and the head keeps looking ahead
 const move=(t,walking)=>{const k=Math.sin(t*7),w=walking?1:0;body.rotation.z=k*.09*w;body.position.y=Math.abs(k)*.09*w+Math.sin(t*2.4)*.025;head.position.z=1.18+Math.abs(k)*.07*w;head.rotation.set(Math.sin(t*1.3)*.08,Math.sin(t*.9)*.35,-k*.07*w);feet.forEach((f,i)=>{const p=k*(i?-1:1)*w;f.rotation.x=p*.45;f.position.y=.72+Math.max(0,p)*.16});const flap=Math.max(0,Math.sin(t*1.7)-.82)*5;wings.forEach((x,i)=>x.rotation.z=(i?1:-1)*flap*(.4+.3*Math.sin(t*24)))}
 return {g,move}}

// About five units tall, like a person before scaling, so it can stand in for one.
export function monster(){const g=new T.Group(),torso=new T.Group();g.add(torso)
 const skin=std(0x2a2140,{roughness:.6}),fur=std(0x3a2b58,{roughness:.95}),dark=std(0x171124),bone=std(0xe9dcc0,{roughness:.35})
 ball(torso,skin,1.25,0,2.9,-.15,1.15,1.2,.95);ball(torso,skin,.9,0,1.85,0,1,.9,.85);coat(torso,fur,900,[0,2.95,-.15],[1.44,1.52,1.19],.5,.075)
 const head=new T.Group();head.position.set(0,4.05,.75);torso.add(head);ball(head,skin,.78,0,0,0,1.12,.92,1);coat(head,fur,380,[0,.05,-.05],[.87,.72,.78],.36,.06)
 for(const s of [-1,1]){eye(head,s*.32,.14,.62,.19,0xff2a36,true);const brow=limb(head,dark,[[s*.08,.3,.82],[s*.35,.48,.82],[s*.62,.45,.62]],.1,.06);brow.castShadow=false
  limb(head,bone,[[s*.55,.45,.1],[s*.95,.95,0],[s*.98,1.45,.3]],.2,.03)}
 const jaw=new T.Group();jaw.position.set(0,-.25,.35);head.add(jaw);ball(head,std(0x3a0810),.42,0,-.3,.52,1.15,.55,.7);ball(jaw,skin,.5,0,-.22,.22,1.05,.42,.95)
 for(let i=0;i<7;i++){const x=(i-3)*.13,z=.86-Math.abs(x)*.35;const top=add(head,new T.ConeGeometry(.05,.2,8),bone,x,-.24,z);top.rotation.x=Math.PI;add(jaw,new T.ConeGeometry(.045,.17,8),bone,x,-.04,z-.34)}
 const arms=[-1,1].map(s=>{const a=new T.Group();a.position.set(s*1.3,3.5,-.05);torso.add(a);limb(a,skin,[[0,0,0],[s*.55,-.85,.1],[s*.55,-1.85,.35]],.48,.3);ball(a,skin,.42,s*.55,-2,.4,1,.85,1);coat(a,fur,160,[s*.3,-.5,.05],[.5,.75,.5],.34,.06);for(const c of [-1,0,1])limb(a,bone,[[s*.55+c*.2,-2.2,.6],[s*.55+c*.25,-2.55,.82],[s*.55+c*.26,-2.75,.72]],.09,.015);return a})
 for(const s of [-1,1]){limb(g,skin,[[s*.62,1.75,0],[s*.95,1.05,.25],[s*.82,.28,.05]],.52,.32);ball(g,skin,.45,s*.84,.22,.3,1,.55,1.35);for(const c of [-1,0,1])limb(g,bone,[[s*.84+c*.22,.14,.8],[s*.84+c*.25,.04,1.1]],.08,.02)}
 // slow, heavy breathing; the head and arms lag behind the chest
 const move=(t,roar)=>{const b=Math.sin(t*1.9);torso.scale.set(1+b*.025,1+b*.018,1+b*.035);torso.position.y=b*.05;head.rotation.set(Math.sin(t*1.9-.6)*.07-(roar?.12:0),Math.sin(t*.7)*.18,Math.sin(t*1.1)*.04);jaw.rotation.x=roar?.42+Math.sin(t*19)*.07:.08+Math.max(0,b)*.08;arms.forEach((a,i)=>{const s=i?1:-1;a.rotation.set(Math.sin(t*1.9-1+i)*.09-(roar?.7:0),0,s*(.06+Math.sin(t*1.9-.9)*.05+(roar?.55:0)))})}
 return {g,move}}
