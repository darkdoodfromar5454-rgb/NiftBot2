// Word-by-word captions and the series title cards, shared by the 3D and the 2D engine.
export function captions(g2,shots,s,t,W,H){
 if(shots.length&&shots[0].meta?.series&&t>shots.at(-1).t1-1.5&&!s.text)s.caps=[];const style=shots[0].meta?.captions,c=style==='none'?0:s.caps.find(c=>t>=c.a&&t<c.b);if(c){const z=.84+.16*Math.min(1,(t-c.a)/.08),ws=c.x.toUpperCase().split(' '),all=ws.join(' ')
  // the word being said is picked out, by its share of the letters in this chunk
  let at=(t-c.a)/(c.b-c.a)*(all.length+1),hot=0;while(hot<ws.length-1&&at>ws[hot].length+1)at-=ws[hot++].length+1
  // one small lowercase word at a time, as in many story channels
  if(style==='word'){g2.save();g2.font='800 62px Poppins';g2.textAlign='center';g2.textBaseline='middle';g2.lineJoin='round';g2.lineWidth=13;g2.strokeStyle='#0d0d14';g2.fillStyle='#fff';const v=ws[hot].toLowerCase();g2.strokeText(v,W/2,H*.64);g2.fillText(v,W/2,H*.64);g2.restore()}
  else{let f=92;g2.save();g2.font=`800 ${f}px Poppins`;const w=g2.measureText(all).width;if(w>920)f*=920/w;g2.translate(W/2,H*.7);g2.scale(z,z);g2.font=`800 ${f}px Poppins`;g2.textAlign='left';g2.textBaseline='middle';g2.lineJoin='round';g2.lineWidth=24;g2.strokeStyle='#0d0d14';let x=-g2.measureText(all).width/2
  // presets: pop colours the word being said, karaoke keeps the said ones coloured, box puts a plate behind it
  // Arabic and Hebrew read from the right, so their words are placed from the right
  const order=ws.map((v,i)=>i);if(/[\u0590-\u08ff]/.test(all))order.reverse()
  for(const i of order){const v=ws[i],wd=g2.measureText(v).width,on=style==='karaoke'?i<=hot:i===hot,col=s.voice==='spirit'?'#d8a2ff':'#ffe14a'
    if(style==='box'&&i===hot){g2.fillStyle='#7a3cf0';g2.beginPath();g2.roundRect(x-14,-f*.62,wd+28,f*1.2,22);g2.fill()}
    g2.strokeText(v,x,0);g2.fillStyle=on&&style!=='box'?col:'#fff';g2.fillText(v,x,0);x+=g2.measureText(v+' ').width}g2.restore()}}
 const M=shots[0].meta;if(M?.series&&M.part){const end=shots.at(-1).t1,a=t<2.6?Math.min(1,(2.6-t)*3):0,b=t>end-1.5?Math.min(1,(t-end+1.5)*4):0,tx=(x,y,f,c)=>{g2.font=`800 ${f}px Poppins`;const w=g2.measureText(x).width;if(w>920)g2.font=`800 ${f*920/w}px Poppins`;g2.lineWidth=f*.24;g2.strokeText(x,W/2,y);g2.fillStyle=c;g2.fillText(x,W/2,y)};g2.save();g2.textAlign='center';g2.textBaseline='middle';g2.lineJoin='round';g2.strokeStyle='#0b0614';if(a){g2.globalAlpha=a;tx(M.series.toUpperCase(),215,64,'#fff');tx('PART '+M.part,300,76,'#c98bff')}if(b){g2.globalAlpha=b*.6;g2.fillStyle='#05000c';g2.fillRect(0,0,W,H);g2.globalAlpha=b;tx(M.last?'THE END':'PART '+(+M.part+1),H*.42,150,'#c98bff');tx(M.last||'FOLLOW FOR THE NEXT PART',H*.5,58,'#fff')}g2.restore()}
}
