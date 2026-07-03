import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createApiClient } from '@fitness/core'
import { App } from '@fitness/ui'

const api = createApiClient((method, args) => window.fitnessIpc.invoke(method, args))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
)
