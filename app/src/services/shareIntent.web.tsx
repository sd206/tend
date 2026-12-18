/** Web has no share sheet target; tend://capture?url=... style links still work via the /capture route. */
import type { ReactNode } from 'react';

export function ShareProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function ShareBridge() {
  return null;
}
