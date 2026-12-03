import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { App } from './App'
import { ThemeProvider } from './lib/theme'
import { LangProvider } from './lib/lang'
import { ToastProvider } from './lib/toast'
import { AuthProvider } from './lib/auth'
import { CatalogProvider } from './lib/catalog'
import { LearnerActivityProvider } from './lib/activity'
import { registerServiceWorker } from './lib/pwa'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <LangProvider>
        <ToastProvider>
          <AuthProvider>
            <CatalogProvider>
              <LearnerActivityProvider>
                <BrowserRouter>
                  <App />
                </BrowserRouter>
              </LearnerActivityProvider>
            </CatalogProvider>
          </AuthProvider>
        </ToastProvider>
      </LangProvider>
    </ThemeProvider>
  </StrictMode>,
)
