// Art written with the story: new characters, places and moves, as data only (never code).
// It sits after the story, after a line "=== art", as JSON. SVG is only ever shown as an image, so nothing in it can run.
//  cast:   name -> {voice, draw:{2D SVG parts, faces}, model:{3D shapes per body part}, look:{3D colours}}
//  places: name -> SVG inside a 1080x1920 picture (2D)     sets: name -> {ground, shapes} (3D)
//  moves:  name -> {seconds, keys:[{part:[a,b,c]}]}
export const PARTS=['body','head','armL','armR','legL','legR']
const NAME=/^[a-z]{2,20}$/,obj=x=>x&&typeof x==='object'&&!Array.isArray(x)
export function splitArt(text){const m=text.match(/^=== *art *$/m);return m?[text.slice(0,m.index),text.slice(m.index+m[0].length)]:[text,'']}
export function readArt(json,builtin){
  const art={cast:{},places:{},sets:{},moves:{}};if(!json.trim())return art
  if(json.length>600000)throw Error('The art is too large.')
  let a;try{a=JSON.parse(json.replace(/^\s*```\w*\s*$/gm,''))}catch(e){throw Error('The art after "=== art" is not valid JSON: '+e.message)}
  for(const k in art)for(const [name,v] of Object.entries(a?.[k]||{})){
    if(!NAME.test(name)||!obj(v)&&!(k==='places'&&typeof v==='string'))throw Error(`Art ${k} "${name}" needs a one-word name and a description.`)
    if(k!=='moves'&&(builtin[k==='cast'?'cast':'places'].includes(name)))throw Error(`Art ${k} "${name}" uses a built-in name. Pick a new one.`)
    if(k==='moves'&&!(Array.isArray(v.keys)&&v.keys.length&&v.keys.length<=40&&v.keys.every(obj)))throw Error(`Move "${name}" needs 1 to 40 keys.`)
    if(k==='sets'&&!(Array.isArray(v.shapes)&&v.shapes.length<=500))throw Error(`Set "${name}" needs up to 500 shapes.`)
    art[k][name]=v}
  if(Object.keys(art.cast).length>6)throw Error('Art can add up to 6 characters.')
  return art}
// where a part is, t seconds into a move: keys are evenly spaced and the move repeats
export function at(move,part,t){const n=move.keys.length,x=(t/(+move.seconds>0?+move.seconds:1))%1*n,i=Math.floor(x),f=x-i,s=f*f*(3-2*f),get=k=>move.keys[k%n][part]
  return [0,1,2].map(j=>{const v=p=>{const q=get(p);return +(Array.isArray(q)?q[j]:j===0?q:0)||0};return v(i)+(v(i+1)-v(i))*s})}
