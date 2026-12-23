import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.tsx'
import { Workbench } from './Workbench.tsx'
import { MemoryPage, TeacherPage } from './Secondary.tsx'
import { approvedConcepts } from './data/demo.ts'
import type { LearningService } from './data/types.ts'

const readRoute = () => {
  const [page, search] = location.hash.split('?')
  return { page: page === '#teacher' ? 'teacher' : page === '#memory' ? 'memory' : 'lab',
    conceptId: new URLSearchParams(search).get('concept') ?? '' }
}

export function App({ service }: { service: LearningService }) {
  const [{ page: route, conceptId }, setRoute] = useState(readRoute)
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    const sync = () => {
      setRoute(readRoute())
      requestAnimationFrame(() => { window.scrollTo(0, 0); main.current?.focus({ preventScroll: true }) })
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const teacher = route === 'teacher'
  return <>
    <a className="skip" href="#main" onClick={event => { event.preventDefault(); main.current?.focus() }}>跳到主要内容</a>
    <header className="masthead">
      <div className="mast-inner">
        <a className="brand" href="#lab">
          <span className="brand-icon"><Icon name="logo" size={23} /></span>
          <span><strong>知界·仓颉学伴</strong><small>KNOWBOUND-CJ</small></span>
        </a>
        <nav className="primary-nav" aria-label="课程导航">
          {teacher
            ? <a aria-current="page" href="#teacher"><Icon name="users" />教师工作台</a>
            : <><a aria-current={route === 'lab' ? 'page' : undefined} href="#lab"><Icon name="lab" />诊断工作台</a>
              <a aria-current={route === 'memory' ? 'page' : undefined} href="#memory"><Icon name="book" />学习记忆</a></>}
        </nav>
        <div className="identity">
          <span className="demo-marker"><i />{service.mode === 'demo' ? '演示数据' : '业务 API'}</span>
          <nav className="role-switch" aria-label="切换演示身份">
            <a href="#lab" aria-current={!teacher ? 'true' : undefined}>学生</a>
            <a href="#teacher" aria-current={teacher ? 'true' : undefined}>教师</a>
          </nav>
        </div>
      </div>
    </header>
    <main id="main" ref={main} className="page-shell" tabIndex={-1}>
      <div className="breadcrumb"><span>《仓颉语言设计》</span><Icon name="chevron" size={13} />
        <span>{teacher ? '教师工作台' : route === 'memory' ? '学习记忆' : '诊断工作台'}</span>
        {service.mode === 'demo' && <span className="identity-label"><Icon name="user" size={14} />演示身份 · {teacher ? '教师' : '学生'}</span>}
      </div>
      <div hidden={route !== 'lab'}><Workbench service={service} /></div>
      {route === 'memory' && <MemoryPage key={conceptId} service={service} concepts={approvedConcepts} initialQuery={conceptId} />}
      {teacher && <TeacherPage service={service} />}
    </main>
    <footer className="app-footer">
      <div><span>知界·仓颉学伴</span><span>《仓颉语言设计》课程实验工作台</span></div>
      {service.mode === 'demo' && <small><Icon name="info" size={15} />本地演示 · 未接入认证、仓颉执行器或 AgentArts</small>}
    </footer>
  </>
}
