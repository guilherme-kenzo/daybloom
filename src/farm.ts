export const SECOND = 1000
export const HOUR = 3600 * SECOND
export const STEP = 14 * SECOND
export const activities = [
  'Watering carrots', 'Picking cabbages', 'Feeding the hens', 'Harvesting carrots',
  'Trading with Bea', 'Chatting with Bea', 'Planting seeds', 'Tending the garden'
]
export type Entry = { at: number, text: string }
export type Farm = {
  started: number, last: number, progressAt: number, paused: boolean,
  elapsed: number, turn: number, boost: number, coins: number, xp: number,
  crops: number, friendship: number, log: Entry[], upgrades: string[]
}
export const upgrades = [
  {id:'cat', name:'Barn cat', price:100, effect:'A ginger companion on the path.'},
  {id:'bees', name:'Honey bees', price:250, effect:'Bees visit your flowers. Earn twice as much per trade.'},
  {id:'hen', name:'Golden hen', price:500, effect:'A new flock member. Double each harvest.'}
]
export function newFarm(now:number): Farm {
  return {started:now,last:now,progressAt:now,paused:false,elapsed:0,turn:0,boost:0,
    coins:50,xp:0,crops:0,friendship:0,upgrades:[],log:[{at:now,text:'Pip moved into the farmhouse.'}]}
}
export function condition(f:Farm) {
  const hours=(f.last-f.progressAt)/HOUR
  return {weeds: Math.max(0,Math.min(10,Math.floor(hours/2))),broken:hours>=24}
}
export function pace(f:Farm) {
  if(f.paused) return 0
  const {weeds,broken}=condition(f)
  return broken ? 0 : weeds ? 0.5 : 1+f.boost
}
export function note(f:Farm,text:string,at=f.last){
  f.log.unshift({at,text})
  if(f.log.length>80) f.log.length=80
}
function finish(f:Farm,at:number){
  const qty=f.upgrades.includes('hen')?4:2
  switch(f.turn){
    case 1: case 3:
      f.crops+=qty
      note(f,'Picked '+qty+(f.turn===1?' cabbages.':' carrots.'),at)
      break
    case 4: {
      const sale=f.crops*(f.upgrades.includes('bees')?4:2)
      f.coins+=sale
      note(f,'Sold '+f.crops+' vegetables to Bea for '+sale+' coins.',at)
      f.crops=0
      break
    }
    case 5:
      f.friendship++
      note(f,[
        'Bea shared her recipe for carrot cake.',
        'Pip and Bea planned a picnic by the bridge.',
        'Bea stopped by to talk about the harvest.',
        'Bea brought tea and a basket of peaches.'
      ][(f.friendship-1)%4],at)
      break
    case 7: f.xp+=2; break
  }
  f.turn=(f.turn+1)%activities.length
}
// Advance to each wear threshold separately so sleeping and live play agree.
export function advance(f:Farm,now:number): Farm {
  if(now<=f.last) return f
  const next={...f,log:[...f.log]}
  if(next.paused){
    next.progressAt+=now-next.last
    next.last=now
    return next
  }
  while(next.last<now){
    const speed=pace(next)
    if(!speed){next.last=now;break}
    const threshold=next.progressAt+(condition(next).weeds?24:2)*HOUR
    const until=Math.min(now,threshold)
    const total=next.elapsed+(until-next.last)*speed
    for(let left=total-STEP;left>=0;left-=STEP)finish(next,Math.round(until-left/speed))
    next.elapsed=total%STEP
    next.last=until
    if(until===threshold){
      next.boost=0
      note(next,condition(next).broken?'The garden gate broke. Pip is waiting for task progress.':'Weeds are growing. Start or finish a task to help Pip.')
    }
  }
  return next
}
export function reward(f:Farm,done:boolean,task:string) {
  const {weeds,broken}=condition(f)
  f.progressAt=f.last
  f.boost=Math.min(3,f.boost+(done?0.5:0.25))
  f.xp+=done?25:5
  if(done)f.coins+=15
  if(weeds)note(f,broken?'Pip mended the gate and cleared the garden.':'Pip cleared the weeds.')
  note(f,done?'Finished “'+task+'” · +25 XP, +15 coins':'Started “'+task+'” · +5 XP')
}
