import {sheets,sprite,type Sheet} from './art'
import {box,oval,terrain,T} from './terrain'
import {animals,ground,hash,type Thing,type XY,type Kind} from './map'
import {point,ready,crops,seasonsOf,weather} from './state'
import type {Game,Target} from './play'

type Draw=[number,()=>void]
const sprites:Partial<Record<Kind,[Sheet,number,number,number]>>={
 house:['buildings',0,5.85,6.1],barn:['buildings',1,5.4,5.38],market:['buildings',2,5.65,5.18],bakery:['buildings',3,5.45,5.22],mill:['buildings',4,4.65,6.2],mine:['buildings',5,5.55,4.95],
 oak:['nature',0,3.7,3.5],pine:['nature',1,2.98,4.05],apple:['nature',2,3.35,3.2],cherry:['nature',3,3.87,3.62],bush:['nature',4,1.3,1],rock:['nature',5,1.12,.94],stump:['nature',6,1.35,1],ore:['nature',7,1.4,1.3],
 well:['nature',8,1.8,1.9],sign:['nature',9,1.12,1.38],lamp:['nature',10,.98,1.72],chest:['nature',11,1.25,1],
 hen:['items',20,.78,.79],cow:['items',21,1.33,1.1],cat:['items',22,.96,.87],mushroom:['nature',6,.72,.55],sprinkler:['items',1,.9,.87],
}
const textures={} as Record<Sheet,HTMLImageElement>
const cache=new Map<number,HTMLCanvasElement>()
export async function loadArt(){
 await Promise.all((Object.keys(sheets) as Sheet[]).map(async s=>{
   if(textures[s]?.complete)return
   const image=new Image();image.src='/valley/'+s+'.webp';await image.decode();textures[s]=image
 }))
}
function floorOf(game:Game){
 const w=game.w
 const id=w.room===6?5:w.room?4:seasonsOf(w.day)
 if(!cache.has(id)){
   const surface=terrain(w)
   if(w.room){
     const ctx=surface.getContext('2d')!
     ctx.drawImage(w.room===6?textures.room:textures.mine,0,0,surface.width,surface.height)
   }
   if(cache.size>=3)cache.delete(cache.keys().next().value!)
   cache.set(id,surface)
 }
 return cache.get(id)!
}
const limit=(n:number,min:number,max:number)=>min>max?(min+max)/2:Math.max(min,Math.min(max,n))
export class Painter{
 c:CanvasRenderingContext2D
 zoom=1
 scale=1
 left=0
 top=0
 time=0
 visible:{t:Thing,x:number,y:number,w:number,h:number}[]=[]
 constructor(public canvas:HTMLCanvasElement,public game:Game){this.c=canvas.getContext('2d',{alpha:false})!}
 pick(e:PointerEvent):Target{
   const r=this.canvas.getBoundingClientRect()
   const x=(e.clientX-r.left)/this.scale+this.left,y=(e.clientY-r.top)/this.scale+this.top
   for(const hit of this.visible){
     if(Math.abs(hit.x-x)<hit.w*.44&&y<hit.y&&y>hit.y-hit.h*.94)return {tile:[hit.t.x,hit.t.y],thing:hit.t}
   }
   return this.game.targetAt(Math.floor(x),Math.floor(y))
 }
 draw(sheet:Sheet,i:number,x:number,y:number,w:number,h:number,flip=false){
   const ctx=this.c
   ctx.save();ctx.translate(Math.round(x),Math.round(y))
   if(flip)ctx.scale(-1,1)
   ctx.drawImage(textures[sheet],...sheets[sheet].boxes[i],-Math.round(w/2),-Math.round(h),Math.round(w),Math.round(h));ctx.restore()
 }
 glow(x:number,y:number,r:number,colour='#ffe17ba0'){
   const ctx=this.c,g=ctx.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,colour);g.addColorStop(1,'#ffc43900');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)
 }
 furniture(t:Thing,x:number,y:number){
   const c=this.c
   const rect=(dx:number,dy:number,w:number,h:number,col:string)=>box(c,x+dx,y+dy,w,h,col)
   const wood=(dx:number,dy:number,w:number,h:number)=>{
     rect(dx,dy,w,h,'#572e27');rect(dx+2,dy+2,w-4,h-5,'#a75c33');rect(dx+2,dy+2,w-4,h*.52,'#cf8443');rect(dx+2,dy+2,w-4,2,'#ffce7b')
   }
   switch(t.kind){
     case 'rail':
       if(t.variant)wood(-3,-33,7,36)
       else {wood(-16,-16,33,7);wood(-16,-8,33,6)}
       wood(-4,-23,9,25);rect(-2,-15,3,3,'#774029');break
     case 'weed':
       for(let i=-2;i<=2;i++){rect(i*4,-16+Math.abs(i)*3,4,16-Math.abs(i)*3,'#346636');rect(i*4,-23+Math.abs(i)*3,4,12,'#83a12c');rect(i*5,-27+Math.abs(i)*3,4,5,'#bacc57')}break
     case 'exit':
       rect(-15,-20,30,17,'#301f31')
       for(let i=0;i<4;i++)rect(-12,-i*4-7,24,2,'#dfae72')
       this.marker(x,y-25,'↓','#ffe398');break
     case 'ladder':wood(-10,-56,6,56);wood(5,-56,6,56)
       for(let i=1;i<=6;i++)wood(-10,-i*8,20,6)
       this.marker(x,y-36,'↑','#ffe398');break
     case 'beacon':
       wood(-43,-16,87,16);wood(-26,-30,52,16)
       this.draw('nature',10,x,y-21,55,88)
       if(this.game.w.stats.lit){this.draw('nature',7,x,y-11,39,35);this.glow(x+13,y-65,86)}
       else this.marker(x,y-119,'✦','#ffffbc')
   }
 }
 marker(x:number,y:number,label:string,col:string){
   const c=this.c;c.font='900 13px sans-serif';c.textAlign='center';c.lineWidth=3;c.strokeStyle='#4a2531';c.strokeText(label,x,y);c.fillStyle=col;c.fillText(label,x,y)
 }
 paint(now:number){
   const c=this.c,g=this.game,w=g.w,canvas=this.canvas
   const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2)
   if(!width||!height)return
   if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
     canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)
   }
   const base=floorOf(g)
   const outdoor=w.room===0,home=w.room===6,night=w.time>1080||w.time<400
   const rain=outdoor&&weather(w.day)!=='Clear'
   this.time=now
   const s=this.scale=outdoor?Math.max(28,Math.min(78,Math.max(width/28,height/18)))*this.zoom:Math.min((height-75)/g.map.height,(width-110)/g.map.width)
   const W=width/s,H=height/s
   const x0=this.left=limit(g.px+.5-W/2,0,g.map.width-W),y0=this.top=outdoor?limit(g.py+.5-H*.524,0,g.map.height-H):(g.map.height-H)/2+33/s
   c.setTransform(dpr,0,0,dpr,0,0)
   c.fillStyle=home?'#302030':'#17132a';c.fillRect(0,0,width,height)
   c.scale(s/T,s/T);c.translate(-Math.round(x0*T),-Math.round(y0*T));c.imageSmoothingEnabled=false
   if(!outdoor){
     const sky=c.createRadialGradient(base.width/2,base.height/2,10,base.width/2,base.height/2,base.width*.78)
     sky.addColorStop(0,home?'#9d5439':'#443354');sky.addColorStop(1,'#1e1523')
     c.fillStyle=sky;c.fillRect(x0*T-1,y0*T-1,W*T+3,H*T+3)
   }
   c.drawImage(base,0,0)
   if(w.mine){
     const colors=['','#f4b4480c','#288acb22','#19ddbd19','#c969de20','#f2477028']
     box(c,0,0,base.width,base.height,colors[w.mine])
     for(let i=0;i<60;i++){
       const x=hash(i,w.mine)*base.width,y=hash(i,17)*(base.height-40)+20
       if((i+1)%4===0)this.glow(x,y,8,'#56cfd566')
       box(c,x,y+Math.sin(i+now/600)*6,1,2,'#bdf8e8ac')
     }
   }
   const inside=(x:number,y:number)=>x>=x0-4&&x<=x0+W+4&&y>=y0-1&&y<=y0+H+7
   const draw:Draw[]=[],lights:XY[]=[]
   const pos=(v:number)=>v*T+T/2
   this.visible=[]
   if(outdoor){
     for(let y=Math.max(0,Math.floor(y0));y<Math.min(44,y0+H+1);y++)for(let x=Math.max(0,Math.floor(x0));x<Math.min(60,x0+W+1);x++){
       if(ground(x,y)!=='water')continue
       const a=hash(x,y),px=pos(x)+Math.sin(now/900+a*12)*7
       if(a>.45)box(c,px,pos(y)+a*9,5+Math.sin(now/500+a*17)*4,1.5,'#b0faf3')
       if(a<.25){
         c.save();c.translate(pos(x)+Math.cos(now*.0004+a*19)*12,pos(y)+Math.sin(now*.0009+a*30)*4)
         oval(c,0,0,7,3,'#075d8166');box(c,6,-2,4,5,'#075d8166');c.restore()
       }
     }
     for(const [k,p] of Object.entries(w.plots)){
       const [x,y]=point(k)
       if(!inside(x,y))continue
       const a=pos(x),b=pos(y)
       box(c,a-16,b-16,32,32,'#884428');box(c,a-15,b-15,30,30,p.wet?'#773f30':'#b56536')
       for(let i=0;i<3;i++){
         box(c,a-14,b-10+i*10,28,5,p.wet?'#512c27':'#90452b')
         box(c,a-12,b-11+i*10,24,2,p.wet?'#996143':'#da8c46')
       }
       for(let i=0;i<14;i++)box(c,a-14+hash(i,x)*27,b-13+hash(i,y)*25,2,2,p.wet?'#502932':'#814427')
       if(p.crop>=0){
         const mature=ready(p)
         const size=mature?29:16+Math.floor(p.age/crops[p.crop].days*8)
         draw.push([y+.13,()=>{
           oval(c,a,b+8,12,5,'#42242e87')
           this.draw('items',mature||p.age>0?p.crop+5:23,a,b+11,size,size)
           if(mature&&hash(x,y)>.48&&Math.sin(now*.003+x*3+y*2)>.7){box(c,a+9,b-13,6,2,'#fffba8');box(c,a+11,b-15,2,6,'#fffba8')}
           if(p.wet)box(c,a+9,b+10,4,2,'#99eafa')
         }])
       }
     }
     for(const [x,y] of [[10,16],[16,16],[21,14],[27,14],[11,23],[25,23],[40,16],[53,15],[14,26],[20,16]]){
       draw.push([y,()=>this.draw('items',24,pos(x),pos(y)+8,35,38)])
     }
   }
   const all=[...g.map.list,...g.villagers,...animals(w,g.f.upgrades)]
   for(const t of all){
     if(!inside(t.x,t.y))continue
     const n=hash(t.x,t.y)
     const animal=t.kind==='hen'||t.kind==='cow'||t.kind==='cat'
     const npc=t.kind==='villager'
     const x=pos(t.x)+(animal?Math.sin(now*.00086+n*17)*13:0)
     const y=pos(t.y)+(t.kind==='rail'?4:12)+(animal?Math.sin(now*.001+n*17)*4:0)
     const spec:typeof sprites[Kind]=npc?['people',12+t.variant,37/T,45/T]:sprites[t.kind]
     const wide=spec?spec[2]*T:28,high=spec?spec[3]*T:31
     if(home){
       const bw=t.kind==='bench'?4.4:2.3
       this.visible.push({t,x:x/T,y:y/T,w:bw,h:t.kind==='bed'?3.1:2.25})
       if(t.kind==='stove')this.glow(x-8,y-12,38,'#ffcd506e')
       if(t.kind==='exit')this.marker(x,y-10,'↓ Outside','#fff1ab')
       if(t.kind==='bed')this.marker(x+5,y-26,'Zzz','#fff4b2')
       if(t.kind==='bench')this.marker(x,y-12,'Craft','#fff4b2')
       if(t.kind==='stove')this.marker(x,y-5,'Cook','#fff4b2')
       continue
     }
     if(!animal&&t.kind!=='rail'&&t.kind!=='weed')this.visible.unshift({t,x:x/T,y:y/T,w:wide/T,h:high/T})
     if(t.kind==='lamp'||t.kind==='stove'||t.kind==='beacon'&&w.stats.lit)lights.push([x+6,y-28])
     if(t.kind==='ore')lights.push([x,y-15])
     if(t.kind==='house'||t.kind==='bakery'||t.kind==='market')lights.push([x,y-27])
     draw.push([t.y+(animal?.35:0),()=>{
       if(!spec){this.furniture(t,x,y);return}
       const a=npc?37:wide,b=npc?45:high
       oval(c,x+3,y-2,a*.48,Math.min(15,a*.18),'#34234142')
       const obstruct=t.y>g.py&&t.y-g.py<b/T&&Math.abs(t.x-g.px)<a/T*.49
       if(obstruct)c.globalAlpha=.46
       const shift=npc||animal?Math.floor(Math.sin(now*.004+t.x*5)*1.2):0
       if(t.kind==='chest'&&w.room<6&&w.stats['chest'+w.room])c.globalAlpha=.34
       this.draw(spec[0],spec[1],x,y+shift,a,b,animal&&Math.cos(now*.00086+n*17)<0)
       c.globalAlpha=1
       if(npc&&w.talked[t.variant]!==w.day)this.marker(x,y-53+Math.sin(now*.003)*2,'!','#ffde65')
       if(t.kind==='house'||t.kind==='bakery'){
         for(let i=0;i<4;i++){
           const p=(now*.00022+i*.25)%1
           oval(c,x-a*.28+p*18,y-b-p*35,3+p*5,4+p*6,'rgba(255,248,221,'+(.42-p*.42)+')')
         }
       }
     }])
   }
   const px=pos(g.px),py=pos(g.py)+11,moving=g.moving
   draw.push([g.py+.38,()=>{
     const face=w.facing
     const frame=(face===2?8:face===0?0:4)+(moving?Math.floor(now/113)%4:0)
     const swing=now-g.swing<280&&g.swing>0
     oval(c,px,py-1,15,5,'#30213566')
     this.draw('people',frame,px,py+(swing?3:moving?Math.floor(Math.sin(now*.014)*2):Math.round(Math.sin(now*.003))),43,51,face===3)
     if(swing&&g.selected) this.draw('items',[23,0,1,18,2,3,4][g.selected],px+(face===3?-16:16),py-6,22,22,face===3)
   }])
   if(g.path.length)for(const [x,y] of g.path)oval(c,pos(x),pos(y),2.6,2.6,'#fff5cba3')
   draw.sort((a,b)=>a[0]-b[0]).forEach(d=>d[1]())
   const hover=g.target||g.hover
   if(hover&&!g.scene){
     const [x,y]=hover.tile
     c.strokeStyle='#fff4ba';c.lineWidth=1.6;c.strokeRect(pos(x)-15,pos(y)-15,30,30)
     box(c,pos(x)-14,pos(y)-14,28,28,'#ffe08233')
   }
   if(outdoor&&(night||rain||w.time>970)){
     const tint=Math.min(.55,Math.max(0,(w.time-1030)/320))
     box(c,x0*T-2,y0*T-2,W*T+5,H*T+5,rain?'#3d4b8033':'#ff8b431e')
     if(night)box(c,x0*T-2,y0*T-2,W*T+5,H*T+5,'rgba(42,30,92,'+Math.max(.18,tint)+')')
   }
   if(night||!outdoor){
     for(const [x,y] of lights)this.glow(x,y,night?62:38)
     this.glow(px,py-12,72,'#ffe89548')
   }
   if(outdoor){
     const snow=weather(w.day)==='Snow'
     for(let i=0;i<(rain?200:35);i++){
       const a=x0*T+(hash(i,7)*W*T+Math.sin(i+now/2000)*9)
       const b=y0*T+((hash(i,3)*H*T+now*(rain?(snow?.033:.37):.009))%(H*T))
       if(rain&&!snow){c.strokeStyle='#bedaff8f';c.lineWidth=1;c.beginPath();c.moveTo(a,b);c.lineTo(a-3,b+9);c.stroke()}
       else {if(night)this.glow(a,b,6);box(c,a,b,2.6,2,night?'#fff99e':snow?'#fff':'#ffd4d6')}
     }
   }
   g.popup=g.popup.filter(p=>now-p.at<1200)
   for(const p of g.popup){
     const x=pos(p.x),y=pos(p.y)-31-(now-p.at)/27
     this.marker(x,y,p.text,'#fff2a1')
     if(p.image!==undefined)this.draw(...sprite(p.image),x-c.measureText(p.text).width/2-10,y+2,16,16)
   }
   const grad=c.createRadialGradient(px,py,Math.min(W,H)*6,px,py,Math.hypot(W,H)*17)
   grad.addColorStop(0,'#261b2100');grad.addColorStop(1,'#2f142c40')
   c.fillStyle=grad;c.fillRect(x0*T-1,y0*T-1,W*T+3,H*T+3)
 }
}
