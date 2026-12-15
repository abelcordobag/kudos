import type { UiMessage } from '../wall/messages'

/** A refused action, with a way to sign in again when the session is gone. */
export function Notice({ message, onDismiss }: { message: UiMessage; onDismiss: () => void }) {
  return (
    <p role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
      <span>
        {message.text}{' '}
        {message.signIn && (
          <a href="/login" className="font-medium underline">
            Sign in again
          </a>
        )}
      </span>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="leading-none">
        ×
      </button>
    </p>
  )
}
