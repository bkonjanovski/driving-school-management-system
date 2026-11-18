import Link from 'next/link'
import type { database } from '../lib/db'
import AppointmentForm from './appointment-form'

type Db = Awaited<ReturnType<typeof database>>
type Params = Record<string, string | string[] | undefined>
const kinds: Record<string,string> = {
  theory: 'Теоретска обука', practical: 'Практична обука', additional: 'Дополнителна обука',
  mock: 'Пробен тест', theory_exam: 'Теоретски испит', polygon_exam: 'Испит на полигон', road_exam: 'Градско возење – испит',
}
const statuses: Record<string,string> = { scheduled: 'Закажан', completed: 'Завршен', cancelled: 'Откажан' }

function dateFrom(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(value) ? parsed : null
}

function today() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Skopje', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date())
  return ['year','month','day'].map(key=>parts.find(part=>part.type===key)?.value).join('-')
}

export default async function Schedule({ db, params }: { db: Db | null, params: Params }) {
  const day = dateFrom(params.day) ? String(params.day) : today()
  const date = dateFrom(day)!
  const jump = (by: number) => new Date(date.valueOf() + by * 86400000).toISOString().slice(0,10)
  const url = '/?view=appointments&day=' + day
  const editing = typeof params.edit === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.edit) ? params.edit : null
  const editor = Boolean(db && (params.new || editing))
  const [list, record, instructors, vehicles] = await Promise.all([
    db?.from('appointments').select('*, candidates(first_name,last_name), instructors(name), vehicles(name,registration)')
      .lt('starts_at',jump(1)+'T00:00:00').gt('ends_at',day+'T00:00:00').order('starts_at').order('id'),
    editor && editing ? db?.from('appointments').select('*').eq('id',editing).maybeSingle() : null,
    editor ? db?.from('instructors').select('id,name').order('name') : null,
    editor ? db?.from('vehicles').select('id,name,registration').order('name') : null,
  ])
  const row = record?.data
  const canEdit = editor && (!editing || Boolean(row))
  const term = typeof params.candidate === 'string' ? params.candidate.trim().slice(0,100) : ''
  const candidates = canEdit ? await db?.rpc('candidate_choices', { term, selected: row?.candidate_id ?? null }) : null
  const badLoad = list?.error || record?.error || instructors?.error || vehicles?.error || candidates?.error || (params.edit && !row)
  const format = new Intl.DateTimeFormat('mk',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
  const clock = (value: string) => value.startsWith(day) ? value.slice(11,16) : value.slice(8,10)+'.'+value.slice(5,7)+'. '+value.slice(11,16)

  return <>
    <div className="heading"><div><h1>Распоред</h1><p>Закажани часови и испити</p></div>{db && <Link className="primary" href={url+'&new=1'}>Закажи термин</Link>}</div>
    {!db && <p className="notice" role="status">Поврзете ја базата за да закажувате термини.</p>}
    {params.saved && <p className="notice success" role="status">Терминот е зачуван.</p>}
    {badLoad && <p className="notice" role="alert">Дел од податоците за распоредот не се достапни.</p>}
    {canEdit && <section className="panel editor"><h2>{row?'Уреди термин':'Нов термин'}</h2>
      <form className="lookup">
        <input type="hidden" name="view" value="appointments"/><input type="hidden" name="day" value={day}/>
        <input type="hidden" name={editing?'edit':'new'} value={editing??'1'}/>
        <label>Пребарај кандидат <input name="candidate" defaultValue={term} placeholder="Име, презиме или број"/></label> <button className="secondary">Пребарај</button>
      </form>
      <AppointmentForm cancel={url}>
        <input type="hidden" name="id" value={editing??''}/>
        <div className="fields">
          <Options label="Кандидат" name="candidate_id" value={row?.candidate_id} values={(candidates?.data??[]).map((c:{id:string,first_name:string,last_name:string,legacy_code:string|null,registration_year:number|null,registration_number:number|null})=>[c.id, [c.first_name+' '+c.last_name,c.legacy_code || (c.registration_number ? c.registration_year+'/'+c.registration_number : '')].filter(Boolean).join(' · ')])} required/>
          <Options label="Вид" name="kind" value={row?.kind??'practical'} values={Object.entries(kinds)} required/>
          <label>Почеток<input type="datetime-local" name="starts_at" required defaultValue={row?.starts_at.slice(0,16)??day+'T09:00'}/></label>
          <label>Крај<input type="datetime-local" name="ends_at" required defaultValue={row?.ends_at.slice(0,16)??day+'T09:45'}/></label>
          <Options label="Инструктор" name="instructor_id" value={row?.instructor_id} values={(instructors?.data??[]).map(i=>[i.id,i.name])}/>
          <Options label="Возило" name="vehicle_id" value={row?.vehicle_id} values={(vehicles?.data??[]).map(v=>[v.id,v.name+' · '+v.registration])}/>
          <Options label="Статус" name="status" value={row?.status??'scheduled'} values={Object.entries(statuses)} required/>
          <label>Забелешка<input name="notes" maxLength={500} defaultValue={row?.notes??''}/></label>
        </div>
      </AppointmentForm>
    </section>}
    <section className="panel">
      <div className="panelHead scheduleHead"><h2>{format.format(date)}</h2><div className="scheduleDays">
        <Link href={'/?view=appointments&day='+jump(-1)}>Претходен ден</Link><Link href="/?view=appointments">Денес</Link><Link href={'/?view=appointments&day='+jump(1)}>Следен ден</Link>
      </div></div>
      <form className="filters"><input type="hidden" name="view" value="appointments"/><input type="date" name="day" aria-label="Датум" defaultValue={day} required/><button className="secondary">Прикажи</button></form>
      {list?.data?.length ? <div className="tableWrap"><table><thead><tr>{['Време','Кандидат','Вид','Инструктор','Возило','Статус','Уредување'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
        {list.data.map(r=><tr key={r.id}><td>{clock(r.starts_at)} – {clock(r.ends_at)}</td><td><Link href={'/?view=candidates&card='+r.candidate_id}>{[r.candidates?.first_name,r.candidates?.last_name].filter(Boolean).join(' ') || '—'}</Link></td><td>{kinds[r.kind]}</td><td>{r.instructors?.name??'—'}</td><td>{r.vehicles?.registration??'—'}</td><td><span className="status">{statuses[r.status]}</span></td><td><Link href={url+'&edit='+r.id}>Уреди</Link></td></tr>)}
      </tbody></table></div> : !list?.error && <div className="empty">Нема термини за овој ден.</div>}
    </section>
  </>
}

function Options({label,name,value,values,required=false}:{label:string,name:string,value?:string|null,values:[string,string][],required?:boolean}) {
  return <label>{label}<select name={name} defaultValue={value??''} required={required}><option value="">— Изберете —</option>{values.map(([key,text])=><option key={key} value={key}>{text}</option>)}</select></label>
}
