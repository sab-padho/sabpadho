import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/index.css'
import './style.css'
import { AdminPortalApp } from './AdminPortalApp'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Root element not found')
}

createRoot(root).render(
  <StrictMode>
    <AdminPortalApp />
  </StrictMode>,
)
