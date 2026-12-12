import {useState,type DragEvent} from 'react'
import {AlignLeft,CalendarDays,Check,ChevronDown,Clock3,Ellipsis,GripVertical,Pencil,Plus} from 'lucide-react'
import {forDay,priorities,labelDate,shortTime,statusNames,statuses,type Status,type Task,type Data,type Project} from './model'
import {Pixel} from './FarmView'
export function Goal({data,date,today,edit}:{data:Data,date:string,today:string,edit:()=>void}){
  const tasks=forDay(data.tasks,date,today)
  const done=tasks.filter(t=>t.status==='done').length
  const percent=tasks.length?Math.round(done/tasks.length*100):0
  return <button className="goal" onClick={edit}>
    <Pixel name="flag" size={32}/>
    <div className="goal-copy"><div className="goal-label">Daily goal <Pencil size={12}/></div>
      <div className="goal-text">{data.goals[date]||'Set a goal for the day'}</div></div>
    <div className="daily-progress">
      <div><span>{done} of {tasks.length} tasks</span><strong>{percent}%</strong></div>
      <div className="progress-bar"><span style={{width:percent+'%'}}/></div>
    </div>
  </button>
}
type Props={
  tasks:Task[], data:Data,today:string,view:string,
  save:(task:Task)=>void,edit:(t:Task)=>void,create:(s:Status)=>void,
  move:(id:string,status:Status,before?:string)=>void
}
export function Priority({level}:{level:number}){
  return <span className={'bars p'+level} title={priorities[level]+(level?' priority':'')} aria-label={level?priorities[level]+' priority':'No priority'}>
    {[1,2,3].map(n=><i key={n} style={{opacity:level>=n?1:.3}}/>)}
  </span>
}
export function ProjectBadge({project}:{project?:Project}){
  return project?<span className="badge" style={{color:project.color,backgroundColor:project.color+'18'}}><i/>{project.name}</span>:null
}
export function StatusButton({task:t,submit}:{task:Task,submit:(t:Task)=>void}){
  return <button className={'status '+t.status} title={t.status==='done'?'Reopen task':'Complete task'} aria-label={(t.status==='done'?'Reopen ':'Complete ')+t.title}
    onClick={e=>{e.stopPropagation();submit({...t,status:t.status==='done'?'todo':'done'})}}><Check size={13} strokeWidth={3.5}/></button>
}
function Item({task:t,context,drag}:{task:Task,context:Props,drag:(id:string)=>void}){
  const {today,view,data,save,edit,move}=context
  const project=data.projects.find(p=>p.id===t.project)
  const late=t.date&&t.date<today&&t.status!=='done'
  const showDate=t.date&&(late||view!=='today')
  const date=showDate?(t.date===today?'Today':labelDate(t.date)):''
  const open=()=>edit(t)
  return <div className={'task '+t.status} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',t.id);e.dataTransfer.effectAllowed='move';drag(t.id)}} onDragEnd={()=>drag('')}
    onDrop={e=>{e.stopPropagation();e.preventDefault();move(e.dataTransfer.getData('text/plain'),t.status,t.id);drag('')}} onClick={open}>
    <GripVertical size={15} className="grip"/>
    <StatusButton task={t} submit={save}/>
    <button className="task-title" onClick={e=>{e.stopPropagation();open()}}>{t.title}{t.notes&&<AlignLeft size={14}/>}</button>
    <div className="details">
      {(date||t.time)&&<span className={'when '+(late?'late':'')}>{date?<CalendarDays size={13}/>:<Clock3 size={13}/>}{[date,t.time?shortTime(t.time):''].filter(Boolean).join(' · ')}</span>}
      <div className="project-badge"><ProjectBadge project={project}/></div>
      <Priority level={t.priority}/>
      <button className="icon more" aria-label={'Edit '+t.title} onClick={e=>{e.stopPropagation();open()}}><Ellipsis size={17}/></button>
    </div>
  </div>
}
export function TaskList(props:Props){
  const {data,tasks,create,move}=props
  const [dragId,drag]=useState('')
  const [over,setOver]=useState('')
  const [closed,toggle]=useState<string[]>([])
  function drop(e:DragEvent,status:Status){
    e.preventDefault();move(e.dataTransfer.getData('text/plain'),status);drag('')
  }
  if(!tasks.length&&!data.board)return <div className="empty"><Pixel name="sprout" size={45}/><h3>No tasks here</h3><button className="subtle" onClick={()=>create('todo')}><Plus size={16}/>Add a task</button></div>
  return <div className={(data.board?'board':'list')+(dragId?' dragging':'')}>
    {(data.board?statuses:['doing','todo','done'] as const).map(s=>{
      const items=tasks.filter(t=>t.status===s)
      const collapsed=closed.includes(s)&&!data.board&&!dragId
      if(!items.length&&!data.board&&!dragId)return null
      return <section className={'group '+(over===s&&dragId?'over':'')} key={s} data-status={s}
        onDragOver={e=>{if(dragId){e.preventDefault();setOver(s)}}} onDrop={e=>drop(e,s)}>
        <div className="group-header">
          {data.board?<span className={'status '+s}>{s==='done'&&<Check size={12}/>}</span>:<button className="icon" aria-label={'Toggle '+statusNames[s]} onClick={()=>toggle(collapsed?closed.filter(c=>c!==s):[...closed,s])}><ChevronDown size={16} style={{transform:collapsed?'rotate(-90deg)':''}}/></button>}
          <h3>{statusNames[s]}</h3><span className="count">{items.length}</span>
          <button className="icon add-in-group" aria-label={'Add to '+statusNames[s]} onClick={()=>create(s)}><Plus size={17}/></button>
        </div>
        {!collapsed&&items.map(t=><Item key={t.id} task={t} context={props} drag={drag}/>)}
        {data.board&&!items.length&&<button className="add-empty" onClick={()=>create(s)}><Plus size={15}/>Add task</button>}
      </section>
    })}
  </div>
}
