import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Zap } from 'lucide-react'
import { authApi } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { Button } from '@/components/ui'

export function LoginPage() {
  const [apiKey, setApiKey] = useState('')
  const setToken = useAuthStore((s) => s.setToken)

  const mutation = useMutation({
    mutationFn: () => authApi.getToken(apiKey),
    onSuccess: (data) => setToken(data.token),
  })

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 justify-center mb-8">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-lg font-bold text-white">CPaaS Platform</p>
            <p className="text-xs text-gray-500">AI-first Communications</p>
          </div>
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
          <h1 className="text-base font-semibold text-white mb-1">Sign in</h1>
          <p className="text-xs text-gray-500 mb-6">Enter your API key to continue</p>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">API Key</label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && mutation.mutate()}
                placeholder="cpaas_sk_…"
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>

            {mutation.error && (
              <p className="text-xs text-red-400">
                {(mutation.error as Error).message}
              </p>
            )}

            <Button
              className="w-full"
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
              disabled={!apiKey}
            >
              Continue
            </Button>
          </div>

          <p className="mt-4 text-xs text-gray-600 text-center">
            Set <code className="text-gray-500">DEMO_API_KEY</code> in your .env to authenticate
          </p>
        </div>
      </div>
    </div>
  )
}
