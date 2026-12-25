// The ten faults that were reported in 2.29.5, one test for each. More about them is in calendar.test.js and paper.test.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { memory } from './parts.js'
import { board, until, sleep } from './helpers.js'
import { press } from '../modules/daily/press.js'
import { moment } from '../modules/calendar/service.js'
const J = JSON.stringify, at = (d, h = 12) => new Date(2026, 11, d, h).getTime(), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const make = (o = {}) => { const c = { t: at(23), web: {}, asked: [], people: { 1: 'Ann', 2: 'Bob', 3: 'Boss', 7: 'Claude' }, conf: {} }, store = o.store || memory(), who = id => c.people[id] ? { id, name: c.people[id], unlisted: false } : null, none = () => [];
  const desk = { gather: (from, to) => ({ from, to, hi: {}, calls: 0, joined: [], posts: {}, threads: [], files: [], videos: [], music: [], art: [], polls: [], bounties: [], puzzles: [0, 0], homes: [], journals: [] }), leaders: () => c.leads || {}, posts: () => ({}), won: none, member: who, named: () => null, parts: () => () => true, thread: id => id === 5 ? { id: 5, subject: 'Boats', forum: 1, name: 'General', lock: '' } : id === 6 ? { id: 6, subject: 'Secret', forum: 2, name: 'Backroom', lock: 'OPERATOR' } : null, forum: () => null, anyArt: id => ({ 4: { id: 4, title: 'Harbor', uid: 1, shared: 1, body: '|14*' }, 5: { id: 5, title: 'Secret boat', uid: 1, shared: 0, body: c.secret || '|12~' } })[id] || null, art: id => id === 4 ? { id: 4, title: 'Harbor', uid: 1, who: 'Ann' } : null, drawn: id => id === 4 && !c.noart ? { id: 4, title: 'Harbor', who: 'Ann', body: '|14*' } : null, poll: () => null, bounty: () => null, openPolls: none, bounties: none, events: none, home: () => null, puzzlesDone: () => 0, questionDone: () => false, waits: () => ({ mail: 0, replies: [], book: 0, badges: 0 }), blind: none, week: () => ({ threads: [[6, 9], [5, 4]], songs: [], videos: [], joined: [1, 2] }), known: () => [2], about: id => ({ name: who(id).name, about: 'I like boats.', place: '', since: 1 }), song: () => null, video: () => null, tables: () => [] };
  const pr = press({ store, desk, now: () => c.t, robot: () => 7, fetch: async u => { c.asked.push(u); const v = c.web[u]; if (v === undefined) throw new Error('There is nothing at that address.'); return Buffer.from(typeof v === 'string' ? v : J(v)); }, cfg: k => ({ name: 'P', keep: 400, people: true, letters: true, articles: true, ads: true, ads_wait: true, comics: true, sunday: true, past: true, games: true, talk: 'General', ...c.conf })[k] });
  const r = (id, x = {}) => ({ id, name: c.people[id] || 'Guest', guest: false, mod: false, post: true, can: k => !k, ...x }); return { c, pr, store, ann: r(1), bob: r(2), op: r(3, { mod: true, name: 'Boss' }), co: r(7, { mod: true }), guest: r(99, { guest: true, post: false }) }; };
const all = p => [p.lead, ...p.second, ...p.sections.flatMap(s => s.l)].filter(Boolean), find = (p, t) => all(p).find(x => x.t === t);
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
const day=86400000, hour=3600000
function seed(b, sql, ...params) {
  const db=new DatabaseSync(join(b.dir,'board.db'))
  try { db.exec('PRAGMA busy_timeout=4000'); db.prepare(sql).run(...params) }
  finally {db.close()}
}

test('B01 - adding a cancellation preserves earlier future cancellations', async()=>{
  const b=await board({signup_limit:100})
  try {
    const a=await b.login('Boss','sysop-pass')
    const at=Math.floor(Date.now()/60000)*60000+day
    const {id}=await a.call('calendar.save',{title:'Night',at,ends:at+hour,repeat:'day',tz:'UTC'})
    // Seed an existing series with 200 future exceptions.
    seed(b,'UPDATE events SET skips=? WHERE id=?',JSON.stringify(Array.from({length:200},(_,i)=>at+i*day)),id)
    const first=()=>a.call('calendar.get',{id,at})
    assert.equal((await first()).off,true)
    await a.call('calendar.cancel',{id,at:at+day*200})
    assert.equal((await a.call('calendar.get',{id,at:at+day*200})).off,true)
    assert.equal((await first()).off,true)
  } finally {await b.stop()}
})

test('B02 - a daily event still running does not block tomorrow’s one-day reminder',async()=>{
  const b=await board({signup_limit:100})
  try {
    const a=await b.join('Ann')
    const at=Math.floor(Date.now()/60000)*60000-hour
    const add=async(title,start,repeat)=> (await a.call('calendar.save',{
      title,at:start,ends:start+4*hour,repeat,tz:'UTC',mine:true,before:1440
    })).id
    const series=await add('Recurring',at,'day')
    const control=await add('One-off',at+day,'')
    // Model an existing subscription. Today was delivered, tomorrow has not been.
    seed(b,'UPDATE event_reminders SET told=?, pushed=? WHERE event=?',at,at,series)
    seed(b,'UPDATE event_reminders SET told=0, pushed=0 WHERE event=?',control)
    const heard=id=>a.events.some(x=>x.ev==='event' && x.d.what==='remind' && x.d.id===id && x.d.at===at+day)
    await until(()=>heard(control),'control reminder',30000)
    await sleep(500)
    assert.ok(heard(series),'Tomorrow is 23 hours away. Only the one-off notification arrived.')
  } finally {await b.stop()}
})

const sources=['Observatory https://example.org/sky']
test('B03 - converting an existing co-sysop article to news respects the limit',()=>{
  const {pr,co,ann}=make()
  pr.news.save({count:1})
  pr.write(co,{kind:'news',title:'First',body:'A',subj:'space',src:sources})
  const id=pr.write(co,{kind:'article',title:'Second',body:'B'})
  const count=()=>all(pr.paper(ann)).filter(x=>x.kind==='news').length
  assert.equal(count(),1)
  try { pr.write(co,{id,kind:'news',subj:'space',src:sources}) }
  catch(e) {assert.match(e.message,/news stories|limit|quota/i)}
  assert.equal(count(),1)
})

test('B04 - clearing sources on a queued article survives publication',()=>{
  const {pr,co,ann,c}=make()
  const id=pr.write(co,{title:'Stargazing',body:'A',src:sources,next:true})
  pr.write(co,{id,src:[]})
  c.t=at(24)
  const item=find(pr.paper(ann),'Stargazing')
  assert.ok(item)
  assert.deepEqual(item.src || [],[])
})

test('B05 - a newer case update replaces a pinned older part in today’s issue',()=>{
  const {pr,ann,c,op}=make()
  const hear=d=>pr.hear({id:'case'+d,source:'mystery',kind:'day',audience:'public',
    text:'“The Whistle”, day '+d+' of 7: more evidence.',at:c.t})
  pr.print()
  hear(2)
  c.t=at(24)
  const old=all(pr.paper(ann)).find(x=>x.t.includes('day 2 of 7'))
  assert.ok(old)
  pr.top(op,old.id)
  assert.equal(pr.paper(ann).lead.id,old.id)
  hear(3)
  const p=pr.paper(ann)
  assert.deepEqual([...all(p),...p.late].filter(x=>x.t.includes('The Whistle')).map(x=>x.t),['“The Whistle”, day 3 of 7: more evidence.'])
})

test('B06 - weather cache distinguishes locations with the same display name',async()=>{
  const {pr,c}=make(), n=pr.news
  const place={name:'Springfield',lat:39.8,lon:-89.64,us:true}
  n.save({place})
  const forecast='https://api.weather.gov/gridpoints/TEST/1,2/forecast'
  c.web['https://api.weather.gov/points/39.8,-89.64']={properties:{forecast}}
  c.web[forecast]={properties:{periods:[{name:'Today',isDaytime:true,startTime:'2026-12-23T12:00Z',temperature:37,temperatureUnit:'F',shortForecast:'Fair'}]}}
  await n.refresh()
  assert.equal(n.weather().next.t,37)
  n.save({place:{...place,lat:37.21,lon:-93.29}})
  await n.refresh() // no response for the new point
  assert.equal(n.weather(),null)
})

test('B07 - malformed seconds are rejected',()=>{
  assert.throws(()=>moment('2027-03-07T11:30:99Z','America/Chicago'))
})

test('B08 - a full issue does not use up the member’s last ad submission',()=>{
  const {pr,c,op,ann}=make()
  c.conf.ads_wait=false
  const submit=title=>pr.room.send(ann,{kind:'ad',title,body:'Wanted'})
  for(let i=0;i<7;i++) submit('Listing '+i)
  let last
  for(let i=0;i<53;i++) last=pr.write(op,{title:'News '+i,body:'Local'})
  assert.throws(()=>submit('Last listing'),/sixty/)
  pr.drop(op,last)
  assert.equal(submit('Last listing').state,'in')
})

test('B09 - a weekly series with 58 skipped dates still has a next occurrence',async()=>{
  const b=await board({signup_limit:100})
  try {
    const a=await b.login('Boss','sysop-pass')
    const at=Math.floor(Date.now()/60000)*60000+day
    const {id}=await a.call('calendar.save',{title:'Weekly',at,ends:at+hour,repeat:'week',tz:'UTC'})
    const target=at+58*7*day
    seed(b,'UPDATE events SET skips=? WHERE id=?',JSON.stringify(Array.from({length:58},(_,i)=>at+i*7*day)),id)
    const {rows}=await a.call('calendar.list',{from:target,to:target+day})
    assert.ok(rows.some(x=>x.id===id && x.at===target && !x.off))
    assert.equal((await a.call('calendar.get',{id})).at,target)
  } finally {await b.stop()}
})

import { headlines } from '../modules/daily/news.js'
test('B10 - RSS preserves the destination of a feed link longer than 300 characters',()=>{
  const url='https://example.org/'+ 'a'.repeat(280) + '/story-42'
  const feed='<rss version="2.0"><channel><item><title>Headline</title><link>'+url+'</link></item></channel></rss>'
  const rows=headlines(feed)
  assert.equal(rows.length,1)
  assert.equal(rows[0].href,url)
})
