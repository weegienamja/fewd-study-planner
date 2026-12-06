import { effort, estimateOf } from "./effort.js";
import { periodsFor } from "./availability.js";
import { moveDay, validDeadline } from "./taskViews.js";

const priority = {high:0,medium:1,low:2};
export const horizon = 28;
export function studyPlan(tasks, settings, reservations, today, minute=0, clockChanges=[]) {
  const end = moveDay(today,horizon-1);
  const ordered = tasks.filter(t=>t.status!=="completed" && validDeadline(t.deadline))
    .sort((a,b)=>a.deadline.localeCompare(b.deadline) || priority[a.priority]-priority[b.priority] || a._id.localeCompare(b._id));
  const taskById = new Map(ordered.map(t=>[t._id,t]));
  const byDay = new Map();
  const locked = [], recommendations = [], slots = [], credits = new Map();
  for(const item of reservations) {
    if(item.day<today || item.day>end || (item.day===today && item.end<=minute)) continue;
    const task=taskById.get(item.taskId);
    if(item.taskId && !task) continue;
    const part=task?.subtasks?.find(c=>c.id===item.partId);
    if(item.partId && (!part || part.done)) continue;
    const lock={...item,title:task ? (part ? task.title+" / "+part.title : task.title) : item.title, issue:""};
    if(!byDay.has(item.day)) byDay.set(item.day,[]);
    byDay.get(item.day).push(lock);
    locked.push(lock);
  }
  for(let day=today;;day=moveDay(day,1)) {
    const periods=periodsFor(settings,day);
    const locks=(byDay.get(day)||[]).sort((a,b)=>a.start-b.start || a.id.localeCompare(b.id));
    const unavailable=clockChanges.includes(day);
    for(let i=0;i<locks.length;i++) {
      const item=locks[i],task=taskById.get(item.taskId);
      if(unavailable || !periods.some(([a,b])=>a<=item.start && b>=item.end)) item.issue="Outside availability";
      if(task && day>task.deadline && task.deadline>=today) item.issue="After deadline";
      if(task && (item.end-item.start>settings.session || (task.subtasks?.length && !item.partId))) item.issue="Review session";
      for(let j=i-1;j>=0;j--) {
        if(locks[j].end+settings.rest>item.start) item.issue=locks[j].issue="Time conflict";
      }
      if(!item.issue && task) {
        const key=task._id+"/"+(item.partId||"");
        if(!credits.has(key)) credits.set(key,[]);
        credits.get(key).push(item);
      }
    }
    if(!unavailable) for(const [a,b] of periods) {
      let start=Math.max(a,day===today?minute:0);
      if(start>=b) continue;
      for(const lock of locks) {
        const before=lock.start-settings.rest;
        if(before>start) slots.push({day,start,end:Math.min(before,b)});
        start=Math.max(start,lock.end+settings.rest);
        if(start>=b) break;
      }
      if(start<b) slots.push({day,start,end:b});
    }
    if(day===end) break;
  }
  const risks = new Map();
  let cursor=0, required=0, allocated=0, unknown=0;
  for(const task of ordered) {
    const overdue=task.deadline<today;
    const limit=overdue?end:task.deadline;
    const totals=effort(task);
    let need=0, planned=0;
    for(const part of task.subtasks?.length?task.subtasks:[task]) {
      if(part.done || estimateOf(part)===null) continue;
      const partId=part===task?"":part.id;
      let left=Math.ceil(Math.max(0,estimateOf(part)-Math.round((part.actualHours||0)*100))*0.6);
      need+=left;
      for(const lock of credits.get(task._id+"/"+partId)||[]) {
        if(lock.issue) continue;
        const credit=Math.min(left,lock.end-Math.max(lock.start,lock.day===today?minute:0));
        left-=credit; planned+=credit;
      }
      while(left>0 && cursor<slots.length && slots[cursor].day<=limit) {
        const slot=slots[cursor];
        const duration=Math.min(left,settings.session,slot.end-slot.start);
        recommendations.push({taskId:task._id,partId,title:partId?task.title+" / "+part.title:task.title,day:slot.day,start:slot.start,end:slot.start+duration,deadline:task.deadline,priority:task.priority});
        planned+=duration;left-=duration;
        const stop=slot.start+duration+settings.rest;
        while(cursor<slots.length) {
          const next=slots[cursor];
          const cutoff=next.day===slot.day ? stop : next.day===moveDay(slot.day,1) ? stop-1440 : 0;
          next.start=Math.min(next.end,Math.max(next.start,cutoff));
          if(next.start<next.end) break;
          cursor++;
        }
      }
    }
    let risk="On track";
    if(overdue) risk="Overdue";
    else if(totals.missing) risk="Estimate required";
    else if(need>planned) risk=task.deadline>end?"Beyond horizon":"Infeasible";
    else if(need && (!slots[cursor] || slots[cursor].day>task.deadline)) risk="Limited capacity";
    risks.set(task._id,{risk,required:need,allocated:planned,shortfall:need-planned,missing:totals.missing});
    required+=need;allocated+=planned;unknown+=totals.missing;
  }
  const free=slots.reduce((sum,s)=>sum+s.end-s.start,0);
  locked.sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start);
  return {today,end,minute,risks,recommendations,locked,required,allocated,shortfall:required-allocated,free,available:allocated+free,unknown,clockChanges};
}
