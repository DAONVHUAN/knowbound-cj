import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { browserStore, createDemo } from './data/demo.ts'
import './styles.css'

createRoot(document.getElementById('root')!).render(<StrictMode><App service={createDemo(browserStore())} /></StrictMode>)
