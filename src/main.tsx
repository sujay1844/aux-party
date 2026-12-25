import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import { App } from './ui/App.tsx'
import './ui/styles.css'

createRoot(document.getElementById('root')!).render(<App />)
