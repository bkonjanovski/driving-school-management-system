import Link from 'next/link'
import { notFound } from 'next/navigation'
import { LayoutDashboard, Users, GraduationCap, CarFront, BookOpen, ArrowUpRight, Plus, Search, LogOut, CalendarDays, CalendarClock, Pencil } from 'lucide-react'
import { configured, database } from '../lib/db'
import CandidateCard from './candidate-card'
import Schedule from './schedule'
import { changePassword, recover, save, signIn, signOut } from './actions'

const tabs = {
  overview: { label: 'Преглед', singular: '', icon: LayoutDashboard },
  candidates: { label: 'Кандидати', singular: 'кандидат', icon: Users },
  instructors: { label: 'Инструктори', singular: 'инструктор', icon: GraduationCap },
  vehicles: { label: 'Возила', singular: 'возило', icon: CarFront },
  appointments: { label: 'Распоред', singular: 'термин', icon: CalendarClock },
  lessons: { label: 'Дневник за обука', singular: 'запис за обука', icon: BookOpen },
}
const statuses: Record<string, string> = { registered:'Запишан', training:'На обука', completed:'Завршил', archived:'Архивиран' }
const kinds: Record<string, string> = { theory:'Теоретска', practical:'Практична', additional:'Дополнителна', mock:'Пробен тест' }
type Tab = keyof typeof tabs
type Entity = Exclude<Tab, 'overview' | 'appointments'>
type Row = Record<string, string | number | null>; type ListRow = Row & { candidates?: Row | null }
type Params = Record<string, string | string[] | undefined>
const yearNow = () => new Intl.DateTimeFormat('mk', {year:'numeric',timeZone:'Europe/Skopje'}).format(new Date())
const formatDate = (date: string) => new Intl.DateTimeFormat('mk', {dateStyle:'medium',timeZone:'UTC'}).format(new Date(date + 'T00:00:00Z'))
const fullName = (r: Row) => [r.first_name,r.last_name].filter(Boolean).join(' ')
const code = (r: Row) => r.legacy_code || (r.registration_year && r.registration_number ? r.registration_year + '/' + r.registration_number : '—')
const sections = Object.keys(tabs).filter(k => k !== 'overview' && k !== 'appointments') as Entity[]

function Brand() {
  return <Link href="/" className="brand"><img src="/stars.jpg" alt="" width="75" height="40" /><span>Авто школа<br/><strong>Старс Инженеринг</strong></span></Link>
}

export default async function Home({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams
  const view = typeof p.view === 'string' && Object.hasOwn(tabs, p.view) ? p.view as Tab : 'overview'
  const db = configured ? await database() : null
  const user = db ? (await db.auth.getUser()).data.user : null
  if (db && !user && p.recover) return <main className="login"><Brand/><h1>Постави лозинка</h1>{p.recover==='sent' ? <p role="status">Ако сметката е активна, ќе добиете е-пошта со врска за поставување лозинка. Отворете ја во истиот прелистувач.</p> : <form action={recover}><label>Е-пошта<input name="email" type="email" required autoComplete="email"/></label><button className="primary">Испрати врска</button></form>}<Link href="/">Назад на најава</Link></main>
  if (db && user && p.password) return <main className="login"><Brand/><h1>Нова лозинка</h1>{p.error && <p role="alert">Лозинката не е променета. Обидете се повторно.</p>}<form action={changePassword}><label>Лозинка<input name="password" type="password" required minLength={12} autoComplete="new-password"/></label><button className="primary">Зачувај лозинка</button></form></main>
  if (db && !user) return <main className="login"><Brand/><h1>Најава</h1>{p.error && <p role="alert">Проверете ги е-поштата и лозинката.</p>}<form action={signIn}><label>Е-пошта<input name="email" type="email" required autoComplete="username"/></label><label>Лозинка<input name="password" type="password" required autoComplete="current-password"/></label><button className="primary">Најави се</button></form><Link href="/?recover=1">Постави или заборавена лозинка</Link></main>
  if (db && user) {
    const member = await db.from('school_members').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!member.data) return <main className="login"><Brand/><h1>Пристап до системот</h1><p>Оваа сметка нема пристап до авто школата.</p><form action={signOut}><button className="primary">Одјави се</button></form></main>
  }

  const navigation = <aside className="sidebar">
    <Brand/>
    <nav aria-label="Главна навигација">{Object.entries(tabs).map(([key,{label,icon:Icon}]) => <Link key={key} href={key==='overview'?'/':'/?view='+key} aria-current={view===key?'page':undefined}><Icon size={19}/>{label}</Link>)}</nav>
    {user && <form action={signOut} className="logout"><button><LogOut size={17}/> Одјави се</button></form>}
  </aside>
  const header = <header className="top"><span>Авто школа Старс Инженеринг</span><span className="year"><CalendarDays size={16}/> {yearNow()}</span></header>
  if (view === 'appointments') return <div className="shell">{navigation}<div className="workspace">{header}<main><Schedule db={db} params={p}/></main></div></div>

  if (db && view === 'candidates' && typeof p.card === 'string') return <CandidateCard id={p.card}/>
  const counts = await Promise.all(sections.map(async table => db ? (await db.from(table).select('id', { head:true,count:'exact' })).count : 0))
  const search = typeof p.q === 'string' ? p.q.trim().slice(0,100) : ''
  const list = (() => {
    if (!db) return null
    if (view === 'overview') return db.from('candidates').select('*').order('registration_year',{ascending:false,nullsFirst:false}).order('registration_number',{ascending:false,nullsFirst:false}).limit(5)
    let query = db.from(view).select(view === 'lessons' ? '*,candidates(first_name,last_name)' : '*', {count:'exact'})
    if (view === 'candidates') {
      if (typeof p.year === 'string' && /^\d{4}$/.test(p.year)) query = query.eq('registration_year', Number(p.year))
      const term = search.replace(/[^\p{L}\p{N} /-]/gu, '').trim()
      if (term) query = query.ilike('search_text', '%'+term+'%')
      query = query.order('last_name').order('first_name')
    } else if (view === 'lessons') query = query.order('lesson_date',{ascending:false})
    else query = query.order('name')
    const page = typeof p.page === 'string' && /^\d{1,6}$/.test(p.page) ? Math.max(1, Number(p.page)) : 1
    return query.order('id').range((page-1)*25,page*25-1)
  })()
  const editing = view !== 'overview' && db && typeof p.edit === 'string' && /^[0-9a-f-]{36}$/i.test(p.edit)
    ? (await db.from(view).select('*').eq('id',p.edit).maybeSingle()).data as Row | null : null
  const [result, instructorList, vehicleList, lessonCandidates, yearList] = await Promise.all([
    list,
    db && (view === 'candidates' || view === 'lessons') ? db.from('instructors').select('id,name').order('name') : null,
    db && (view === 'candidates' || view === 'lessons') ? db.from('vehicles').select('id,name,registration').order('name') : null,
    db && view === 'lessons' ? db.rpc('candidate_choices', {term: typeof p.candidate === 'string' ? p.candidate.trim().slice(0,100) : '', selected: editing?.candidate_id ?? null}) : null,
    db && view === 'candidates' ? db.rpc('candidate_years') : null,
  ])
  const rows: ListRow[] = result?.data ?? []
  const instructors: Row[] = instructorList?.data ?? []
  const vehicles: Row[] = vehicleList?.data ?? []
  const candidates: Row[] = lessonCandidates?.data ?? []
  const years = [...new Set([Number(yearNow()), ...((yearList?.data ?? []) as { year:number }[]).map(r=>r.year)])].sort((a,b)=>b-a)
  if (p.edit && !editing) notFound()
  const showForm = Boolean(db && view !== 'overview' && (p.new || editing))
  const pageNumber = typeof p.page === 'string' && /^\d{1,6}$/.test(p.page) ? Math.max(1,Number(p.page)) : 1
  const pageLink = (n: number) => '/?' + new URLSearchParams({view, page:String(n), ...(typeof p.year === 'string' && p.year ? {year:p.year}:{}), ...(search ? {q:search}:{})})
  const rowType = view === 'overview' ? 'candidates' : view


  return <div className="shell">
    {navigation}
    <div className="workspace">{header}
      <main>
        <div className="heading"><div><h1>{tabs[view].label}</h1>{view==='overview' && <p>Кандидати, инструктори, возила и евиденција за обука.</p>}</div>
          {db && <Link className="primary" href={'/?view='+(view==='overview'?'candidates':view)+'&new=1'}><Plus size={18}/>{view==='overview' || view==='candidates' ? 'Нов кандидат' : view==='vehicles' ? 'Ново возило' : 'Нов '+tabs[view].singular}</Link>}
        </div>
        {!db && <p className="notice" role="status">Преглед на системот. За внесување податоци, поврзете ја базата.</p>}
        {p.saved && <p className="notice success" role="status">Промените се зачувани.</p>}
        {(p.error || result?.error || yearList?.error || lessonCandidates?.error || instructorList?.error || vehicleList?.error) && <p className="notice" role="alert">Операцијата не успеа. Проверете ги податоците и обидете се повторно.</p>}
        {view==='overview' && <div className="metrics">{sections.map((key,i)=>{const Icon=tabs[key].icon;return <Link className="metric" key={key} href={'/?view='+key}><div><span className="tile"><Icon size={20}/></span><ArrowUpRight size={17}/></div><strong>{counts[i] === null ? '—' : new Intl.NumberFormat('mk').format(counts[i] ?? 0)}</strong><span>{tabs[key].label}</span></Link>})}</div>}
        {showForm && view !== 'overview' && <section className="panel editor"><h2>{editing ? 'Уреди запис' : 'Додај запис'}</h2>
          {view==='lessons' && <form className="lookup"><input type="hidden" name="view" value="lessons"/>{editing ? <input type="hidden" name="edit" value={String(editing.id)}/> : <input type="hidden" name="new" value="1"/>}<label>Пребарај кандидат <input name="candidate" defaultValue={typeof p.candidate==='string'?p.candidate:''} placeholder="Име, презиме или број"/></label> <button className="secondary">Пребарај</button></form>}
          <form action={save}>
            <input type="hidden" name="table" value={view}/><input type="hidden" name="id" value={String(editing?.id ?? '')}/>
            <div className="fields">
              {view==='candidates' && <><Field name="first_name" label="Име" row={editing} required/><Field name="last_name" label="Презиме" row={editing} required/><Field name="category" label="Категорија" row={editing} required/><Field name="phone" label="Телефон" type="tel" row={editing}/>{editing && <Select name="status" label="Статус" values={statuses} row={editing} required/>}</>}
              {view==='instructors' && <><Field name="name" label="Име и презиме" row={editing} required/><Field name="phone" label="Телефон" type="tel" row={editing}/></>}
              {view==='vehicles' && <><Field name="name" label="Возило" row={editing} required/><Field name="registration" label="Регистрација" row={editing} required/></>}
              {view==='lessons' && <><Select name="candidate_id" label="Кандидат" values={Object.fromEntries(candidates.map(c=>[String(c.id),fullName(c)+' · '+code(c)]))} row={editing} required/><Field name="lesson_date" label="Датум" type="date" row={editing} required/><Select name="kind" label="Вид обука" values={kinds} row={editing} required/><Field name="minutes" label="Траење (минути)" type="number" row={editing} required/><Field name="notes" label="Забелешка" row={editing}/></>}
              {(view==='candidates'||view==='lessons') && <><Select name="instructor_id" label="Инструктор" values={Object.fromEntries(instructors.map(r=>[String(r.id),String(r.name)]))} row={editing}/><Select name="vehicle_id" label="Возило" values={Object.fromEntries(vehicles.map(r=>[String(r.id),r.name+' · '+r.registration]))} row={editing}/></>}
            </div>
            <div className="actions"><button className="primary">Зачувај</button><Link href={'/?view='+view}>Откажи</Link></div>
          </form>
        </section>}
        <section className="panel">
          <div className="panelHead"><h2>{view==='overview'?'Последно запишани кандидати':tabs[view].label}</h2>{view==='overview' && <Link href="/?view=candidates">Сите кандидати <ArrowUpRight size={15}/></Link>}</div>
          {view==='candidates' && <form className="filters"><input type="hidden" name="view" value="candidates"/><label className="search"><Search size={17}/><input name="q" placeholder="Пребарај кандидати" aria-label="Пребарај кандидати" defaultValue={search}/></label><select name="year" aria-label="Година на запишување" defaultValue={String(p.year ?? '')}><option value="">Сите години</option>{years.map(y=><option key={y}>{y}</option>)}</select><button className="secondary">Пребарај</button></form>}
          <div className="tableWrap"><table><thead><tr>{(rowType==='candidates'?['Кандидат','Број','Категорија','Статус']:rowType==='instructors'?['Инструктор','Телефон']:rowType==='vehicles'?['Возило','Регистрација']:['Кандидат','Датум','Вид обука','Траење']).map(h=><th key={h}>{h}</th>)}{db && <th aria-label="Уредување"/>}</tr></thead><tbody>
            {rows.map(r=><tr key={String(r.id)}>
              {rowType==='candidates'?<><td>{db ? <Link href={'/?view=candidates&card='+r.id}>{fullName(r)}</Link> : fullName(r)}</td><td>{code(r)}</td><td>{r.category}</td><td><span className="status">{statuses[String(r.status)] ?? '—'}</span></td></>:rowType==='instructors'?<><td>{r.name}</td><td>{r.phone || '—'}</td></>:rowType==='vehicles'?<><td>{r.name}</td><td>{r.registration}</td></>:<><td>{fullName(r.candidates ?? {}) || '—'}</td><td>{formatDate(String(r.lesson_date))}</td><td>{kinds[String(r.kind)]}</td><td>{r.minutes} мин.</td></>}
              {db && <td><Link aria-label="Уреди запис" href={'/?view='+rowType+'&edit='+r.id}><Pencil size={16}/></Link></td>}
            </tr>)}
          </tbody></table></div>
          {!rows.length && <div className="empty"><span className="tile">{rowType==='lessons'?<BookOpen size={22}/>:<Search size={22}/>}</span><p>{search || p.year ? 'Нема записи за избраните филтри.' : 'Сè уште нема записи.'}</p></div>}
          {view !== 'overview' && (pageNumber > 1 || Number(result?.count ?? 0) > pageNumber*25) && <div className="pagination">{pageNumber>1 && <Link href={pageLink(pageNumber-1)}>Претходна</Link>}<span>Страница {pageNumber}</span>{Number(result?.count ?? 0) > pageNumber*25 && <Link href={pageLink(pageNumber+1)}>Следна</Link>}</div>}
        </section>
      </main>
    </div>
  </div>
}

function Field({name,label,row,type='text',required=false}:{name:string;label:string;row:Row|null;type?:string;required?:boolean}) {
  return <label>{label}<input name={name} type={type} required={required} defaultValue={String(row?.[name] ?? '')} min={type==='number'?1:undefined} max={type==='number'?1440:undefined} maxLength={type==='text'?500:undefined}/></label>
}

function Select({name,label,values,row,required=false}:{name:string;label:string;values:Record<string,string>;row:Row|null;required?:boolean}) {
  return <label>{label}<select name={name} required={required} defaultValue={String(row?.[name] ?? '')}><option value="">— Изберете —</option>{Object.entries(values).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
}
