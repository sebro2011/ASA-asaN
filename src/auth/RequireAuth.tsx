/**
 * Workspace gate (local mode).
 *
 * Sign-in and sign-up screens are removed in local mode: once the local
 * workspace session is ready, children render directly.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import AuthPanel from './AuthPanel';
import { useAuth } from './AuthProvider';

export interface RequireAuthProps {
  children: ReactNode;
  notice?: string;
  title?: string;
}

export default function RequireAuth({ children, title, notice }: RequireAuthProps) {
  const { t } = useTranslation();
  const auth = useAuth();

  if (auth.status === 'loading') {
    return (
      <div className="nova-gate" role="status" aria-live="polite">
        {title ? <h1 className="sr-only">{title}</h1> : null}
        <div className="nova-card flex items-center gap-3 p-5">
          <Loader2 size={16} className="animate-spin text-ws-text-3" aria-hidden="true" />
          <p className="text-[13px] text-ws-text-2">{t('wsAuthLoading')}</p>
        </div>
      </div>
    );
  }

  if (!auth.deviceOnly && auth.status === 'signed-out') return <AuthPanel layout="immersive" notice={notice} />;
  return <>{children}</>;
}
