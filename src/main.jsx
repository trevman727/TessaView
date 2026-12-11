import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import LegalGate from './Legal.jsx'
import './index.css';


createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LegalGate />
  </StrictMode>,
)
