import { useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Modal } from './Dialog'
import { useI18n } from './i18n'
import * as store from './store'

export default function Account({ session }: { session: Session | null }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)

  // Without accounts set up there's nothing to sign in to: show nothing
  // (a plain status note here looked like a button and did nothing).
  if (!store.supabase) return null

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
    <Modal
      onClose={onClose}
      closable={state.kind !== 'sending'}
      onSubmit={send}
      className="signin-dialog"
      label={t('account.signIn')}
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
          {state.kind === 'error' && <p className="error-text">{state.msg}</p>}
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
    </Modal>
  )
}
