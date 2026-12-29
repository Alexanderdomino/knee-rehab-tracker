import { useState } from 'react'
import { authErrorMessage } from '../lib/authMode'
import { useEmulators } from '../lib/firebase'
import { signInEmulatorTestUser, signInWithGoogle } from '../state/auth'

export function Login() {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = (fn: () => Promise<unknown>) => async () => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(authErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 px-6">
      <div className="mb-8 text-center">
        <img src="/favicon.svg" alt="" className="mx-auto mb-6 h-24 w-24" />
        <h1 className="text-4xl font-bold">Kilo</h1>
        <p className="mt-2 text-muted">
          Your training, set by set. With an eye on your knee.
        </p>
      </div>
      <button className="btn-primary text-lg" onClick={run(signInWithGoogle)} disabled={busy}>
        Sign in with Google
      </button>
      {useEmulators && (
        <button className="btn-secondary" onClick={run(() => signInEmulatorTestUser())} disabled={busy}>
          Sign in as emulator test user
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
