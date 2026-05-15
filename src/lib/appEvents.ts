export type AuthInvalidReason = 'expired' | 'unauthorized'

export type AuthInvalidDetail = {
  reason: AuthInvalidReason
  message?: string
}

export type InviteRequiredDetail = {
  courseId?: string
  message?: string
}

export type ForbiddenDetail = {
  message?: string
}

const AUTH_INVALID_EVENT = 'lp:auth-invalid'
const INVITE_REQUIRED_EVENT = 'lp:invite-required'
const FORBIDDEN_EVENT = 'lp:forbidden'

export function emitAuthInvalid(detail: AuthInvalidDetail) {
  window.dispatchEvent(new CustomEvent<AuthInvalidDetail>(AUTH_INVALID_EVENT, { detail }))
}

export function onAuthInvalid(handler: (detail: AuthInvalidDetail) => void) {
  const listener = (evt: Event) => handler((evt as CustomEvent<AuthInvalidDetail>).detail)
  window.addEventListener(AUTH_INVALID_EVENT, listener)
  return () => window.removeEventListener(AUTH_INVALID_EVENT, listener)
}

export function emitInviteRequired(detail: InviteRequiredDetail) {
  window.dispatchEvent(new CustomEvent<InviteRequiredDetail>(INVITE_REQUIRED_EVENT, { detail }))
}

export function onInviteRequired(handler: (detail: InviteRequiredDetail) => void) {
  const listener = (evt: Event) => handler((evt as CustomEvent<InviteRequiredDetail>).detail)
  window.addEventListener(INVITE_REQUIRED_EVENT, listener)
  return () => window.removeEventListener(INVITE_REQUIRED_EVENT, listener)
}

export function emitForbidden(detail: ForbiddenDetail) {
  window.dispatchEvent(new CustomEvent<ForbiddenDetail>(FORBIDDEN_EVENT, { detail }))
}

export function onForbidden(handler: (detail: ForbiddenDetail) => void) {
  const listener = (evt: Event) => handler((evt as CustomEvent<ForbiddenDetail>).detail)
  window.addEventListener(FORBIDDEN_EVENT, listener)
  return () => window.removeEventListener(FORBIDDEN_EVENT, listener)
}

