import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './designs/design_2/tokens.css'
import './designs/design_3/tokens.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
