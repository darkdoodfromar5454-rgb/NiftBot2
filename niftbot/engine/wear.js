// Puts an imported avatar (one OBJ mesh of a Roblox character) on our rig, so every move animates it.
import * as T from 'three'
import {PIVOT} from './made.js'
export function readObj(text){const v=[],vt=[],vn=[],groups=[];let g,mtl=''
  const start=name=>groups.push(g={name,mtl,p:[],u:[],n:[]})
  for(const line of text.split('\n')){const [k,...a]=line.trim().split(/\s+/)
    if(k==='v')v.push(a.map(Number));else if(k==='vt')vt.push(a.map(Number));else if(k==='vn')vn.push(a.map(Number))
    else if(k==='g'||k==='o')start(a[0]);else if(k==='usemtl'){mtl=a[0];if(!g||g.p.length)start(g?.name);else g.mtl=mtl}
    else if(k==='f'){if(!g)start('mesh');const c=a.map(x=>x.split('/').map(Number)),at=(list,i)=>list[i<0?list.length+i:i-1]
      for(let i=1;i<c.length-1;i++)for(const [vi,ti,ni] of [c[0],c[i],c[i+1]]){g.p.push(...at(v,vi));g.u.push(...(at(vt,ti)||[0,0]).slice(0,2));if(ni)g.n.push(...at(vn,ni))}}}
  return groups.filter(g=>g.p.length)}
// which body part a piece of the avatar belongs to, from where it is (studs, feet at 0)
export function limbOf(c,size){if(c.y<1.95)return c.x<0?'legL':'legR';if(c.y<3.9)return Math.abs(c.x)>1.15&&size.x<2.2?(c.x<0?'armL':'armR'):'body';return 'head'}
export function wear(q,av){
  const groups=readObj(av.obj),turn=new T.Matrix4().makeRotationY(-Math.atan2(av.front?.[0]??0,av.front?.[1]??-1)),all=new T.Box3()
  const geos=groups.map(g=>{const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(g.p,3));geo.setAttribute('uv',new T.Float32BufferAttribute(g.u,2))
    if(g.n.length===g.p.length)geo.setAttribute('normal',new T.Float32BufferAttribute(g.n,3));else geo.computeVertexNormals()
    geo.applyMatrix4(turn);geo.computeBoundingBox();all.union(geo.boundingBox);return geo})
  const mid=all.getCenter(new T.Vector3()),k=Math.min(1,9/(all.max.y-all.min.y)),mats={}
  const mat=name=>mats[name]??=(()=>{const m=av.materials[name]||{},o={roughness:.75};if(m.map){const t=new T.Texture(m.map);t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;o.map=t;if(m.cut)o.alphaTest=.1}else o.color=new T.Color(av.skin||'#d9a679');return new T.MeshStandardMaterial(o)})()
  const parts=geos.map((geo,i)=>{geo.translate(-mid.x,-all.min.y,-mid.z);geo.scale(k,k,k);geo.computeBoundingBox();const c=geo.boundingBox.getCenter(new T.Vector3()),size=geo.boundingBox.getSize(new T.Vector3());return {geo,c,size,to:limbOf(c,size),mtl:groups[i].mtl}})
  // A plain block head is replaced by our own, which can blink, talk and change its expression.
  const head=parts.filter(p=>p.to==='head'&&Math.abs(p.c.x)<.3&&p.c.y<5.4&&[p.size.x,p.size.y,p.size.z].every(x=>x>.8&&x<1.8)).sort((a,b)=>Math.abs(a.c.z)-Math.abs(b.c.z))[0]
  for(const name of ['body','armL','armR','legL','legR'])for(const o of q[name].children)if(![q.armL,q.armR,q.neck].includes(o))o.visible=false
  const skull=q.head.children[0];for(const o of q.head.children)o.visible=!!head&&(o===skull||o===q.face)
  if(head){q.head.position.set(head.c.x/1.12,(head.c.y-4)/1.12,head.c.z/1.12);q.head.scale.setScalar(head.size.y/1.39);skull.material=new T.MeshStandardMaterial({color:new T.Color(av.skin||'#d9a679'),roughness:.6})}
  for(const p of parts){if(p===head)continue;const m=new T.Mesh(p.geo,mat(p.mtl)),piv=PIVOT[p.to];m.castShadow=m.receiveShadow=true
    // hats and hair stay where they are on the neck, not on the resized head
    if(p.to==='head'){p.geo.translate(-piv[0],-4,-piv[2]);p.geo.scale(1/1.12,1/1.12,1/1.12);q.neck.add(m)}else{p.geo.translate(-piv[0],-piv[1],-piv[2]);q[p.to].add(m)}}
  return parts}
