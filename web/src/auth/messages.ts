/** Neutral, non-enumerating message for failed auth calls. Never shows raw server text. */
export function authErrorMessage(kind: 'signIn' | 'generic'): string {
  return kind === 'signIn'
    ? 'Sign-in failed. Check your email and password, and confirm your email address first if you just signed up.'
    : 'Something went wrong. Please try again.';
}

export const MIN_PASSWORD = 10;

/** Neutral message for a failed password change (codes from auth-js; raw server text is never shown). */
export function passwordChangeMessage(code: string | undefined): string {
  if (code === 'reauthentication_needed' || code === 'reauthentication_not_valid') {
    return 'For security, this change needs a recent sign-in. Sign out, sign in again, then change your password.';
  }
  if (code === 'weak_password') return 'Choose a stronger password.';
  if (code === 'same_password') return 'Choose a password you have not used for this account.';
  return authErrorMessage('generic');
}

/** Neutral message for a failed authenticator code. Never echoes the code. */
export const MFA_CODE_ERROR = 'That code did not work. Check your authenticator app and try again.';
