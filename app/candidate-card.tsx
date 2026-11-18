import Link from 'next/link'
import { notFound } from 'next/navigation'
import { database } from '../lib/db'
import PrintButton from './print-button'

const kinds: Record<string,string> = { theory:'Теоретска', practical:'Практична', additional:'Дополнителна', mock:'Пробен тест' }
const statuses: Record<string,string> = { registered:'Запишан',training:'На обука',completed:'Завршил',archived:'Архивиран' }

export default async function CandidateCard({ id }: { id: string }) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound()
  const db = await database()
  const [record, totals, history] = await Promise.all([
    db.from('candidates').select('*,instructors(name),vehicles(name,registration)').eq('id',id).maybeSingle(),
    db.rpc('candidate_training_totals', { candidate: id }),
    db.from('lessons').select('id,lesson_date,kind,minutes,notes').eq('candidate_id',id).order('lesson_date').order('id').limit(1000),
  ])
  if (!record.data) notFound()
  const row = record.data
  const reference = row.legacy_code ?? (row.registration_year && row.registration_number ? row.registration_year + '/' + row.registration_number : '—')
  return <main className="candidate-card">
    <div className="actions no-print"><Link href="/?view=candidates">← Кандидати</Link><PrintButton/></div>
    <header><img src="/stars.jpg" alt="Авто школа Старс Инженеринг" width="112" height="60"/><h1>Картон на кандидат</h1></header>
    <dl>{[
      ['Име и презиме',row.first_name+' '+row.last_name],['Број на кандидат',reference],['Категорија',row.category],
      ['Статус',statuses[row.status]],['Телефон',row.phone],['Инструктор',row.instructors?.name],
      ['Возило',row.vehicles ? row.vehicles.name+' · '+row.vehicles.registration : null],
    ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value || '—'}</dd></div>)}</dl>
    <h2>Преглед на обуката</h2>
    {totals.error ? <p role="alert">Прегледот не може да се вчита.</p> : <dl className="training-totals">
      {Object.entries(kinds).map(([kind,label])=>{
        const total = (totals.data as { kind:string; session_count:number; total_minutes:number }[] | null)?.find(item=>item.kind===kind)
        return <div key={kind}><dt>{label}</dt><dd>{Number(total?.session_count??0).toLocaleString('mk')} записи · {Number(total?.total_minutes??0).toLocaleString('mk')} мин.</dd></div>
      })}
    </dl>}
    <h2>Евиденција за обука</h2>
    {history.error ? <p role="alert">Евиденцијата не може да се вчита.</p> : history.data?.length ? <div className="tableWrap"><table><thead><tr><th>Датум</th><th>Обука</th><th>Минути</th><th>Забелешка</th></tr></thead><tbody>{history.data.map(r=><tr key={r.id}><td>{new Intl.DateTimeFormat('mk',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(r.lesson_date+'T00:00:00Z'))}</td><td>{kinds[r.kind]}</td><td>{r.minutes}</td><td>{r.notes || '—'}</td></tr>)}</tbody></table></div> : <p>Нема внесени записи за обука.</p>}
  </main>
}
