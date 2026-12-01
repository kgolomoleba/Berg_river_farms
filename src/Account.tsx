import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useI18n } from './i18n'
import * as store from './store'

export default function Account({ session }: { session: Session | null }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  if (!store.supabase)
    return <span className="account muted">{t('account.local')}</span>

  if (session)
    return (
      <span className="account">
        <span className="muted account-email">{session.user.email}</span>
        <button type="button" onClick={() => void store.signOut()}>
          {t('account.signOut')}
        </button>
      </span>
    )

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        {t('account.signIn')}
      </button>
      {open && <SignInDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function SignInDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<{
    kind: 'idle' | 'sending' | 'sent' | 'error'
    msg?: string
  }>({ kind: 'idle' })

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    setState({ kind: 'sending' })
    try {
      await store.sendSignInLink(email.trim())
      setState({ kind: 'sent' })
    } catch (err) {
      setState({
        kind: 'error',
        msg: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return (
    <div
      className="dialog-backdrop"
      onClick={() => state.kind !== 'sending' && onClose()}
    >
      <form
        className="dialog signin-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('account.signIn')}
        onClick={(e) => e.stopPropagation()}
        onSubmit={send}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        {state.kind === 'sent' ? (
          <>
            <p className="signin-sent">{t('account.sent', { email })}</p>
            <p className="muted signin-hint">{t('account.sentHint')}</p>
            <div className="dialog-actions">
              <button type="button" className="primary" onClick={onClose}>
                {t('dialog.ok')}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3>{t('account.why')}</h3>
            <ul className="signin-benefits">
              <li>{t('account.benefit1')}</li>
              <li>{t('account.benefit2')}</li>
              <li>{t('account.benefit3')}</li>
            </ul>
            <input
              type="email"
              required
              placeholder={t('account.email')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label={t('account.email')}
              autoFocus
            />
            {state.kind === 'error' && (
              <p className="error-text">{state.msg}</p>
            )}
            <p className="muted signin-hint">{t('account.optional')}</p>
            <div className="dialog-actions">
              <button type="button" onClick={onClose}>
                {t('account.cancel')}
              </button>
              <button
                type="submit"
                className="primary"
                disabled={state.kind === 'sending'}
              >
                {state.kind === 'sending'
                  ? t('account.sending')
                  : t('account.send')}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  )
}
