import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import type { AppApi } from '@fitness/core'
import { ApiProvider, useApi } from './api-context.js'

const queryClient = new QueryClient()

function Home() {
  const api = useApi()
  const ping = useQuery({
    queryKey: ['system', 'ping'],
    queryFn: () => api.system.ping(),
  })

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>Fitness Tracker</h1>
      <p>
        Backend connection:{' '}
        {ping.isPending ? 'connecting…' : ping.isError ? 'failed' : ping.data}
      </p>
    </main>
  )
}

export function App({ api }: { api: AppApi }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiProvider api={api}>
        <Home />
      </ApiProvider>
    </QueryClientProvider>
  )
}
