import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { LocaleProvider } from './i18n/locale'
import Discover from './partners/Discover'
import './partners/laptop.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <Discover />
    </LocaleProvider>
  </StrictMode>,
)
