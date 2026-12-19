/**
 * Read-only detail view for signed-in NOVA workspace documents.
 *
 * The `/documents` collection route is the local Observation Logs module. Search
 * results for cloud `documents` rows use `/documents/:id`, which is fetched
 * through the owner-scoped repository and never falls back to a local record.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import type { DocumentRow } from '../../data/types';
import { documentRepo } from '../../data/repositories';
import { Link } from '../../app/router';
import { useAuth } from '../../auth/AuthProvider';

type LoadState =
  | { documentId: string; status: 'loading' }
  | { documentId: string; status: 'ready'; document: DocumentRow }
  | { documentId: string; status: 'not-found' }
  | { documentId: string; status: 'error' };

const KIND_KEYS: Record<DocumentRow['kind'], string> = {
  document: 'wsDocumentKindDocument',
  writing: 'wsDocumentKindWriting',
  research: 'wsDocumentKindResearch',
  code: 'wsDocumentKindCode',
  note: 'wsDocumentKindNote',
};

function formatUpdatedAt(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export default function DocumentDetailSurface({ documentId }: { documentId: string }) {
  const { t, i18n } = useTranslation();
  const { client, user } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<LoadState>({ documentId: '', status: 'loading' });
  const state: LoadState = loaded.documentId === documentId ? loaded : { documentId, status: 'loading' };

  useEffect(() => {
    let active = true;
    setLoaded({ documentId, status: 'loading' });

    if (!client || !user) {
      setLoaded({ documentId, status: 'error' });
      return () => {
        active = false;
      };
    }

    void documentRepo(client)
      .get(documentId)
      .then((document) => {
        if (!active) return;
        setLoaded(document ? { documentId, status: 'ready', document } : { documentId, status: 'not-found' });
      })
      .catch(() => {
        if (active) setLoaded({ documentId, status: 'error' });
      });

    return () => {
      active = false;
    };
  }, [client, documentId, attempt, user]);

  const retry = () => setAttempt((value) => value + 1);
  const updatedAt = state.status === 'ready' ? formatUpdatedAt(state.document.updated_at, i18n.language || 'en') : '';

  return (
    <article className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link to="/workspace" className="nova-link mb-4 inline-flex items-center gap-1.5">
        <ArrowLeft size={13} strokeWidth={2} aria-hidden="true" />
        {t('wsDocumentBack')}
      </Link>

      {state.status === 'loading' ? (
        <div className="nova-card flex items-center gap-2.5 p-4 text-[12.5px] text-ws-text-3" role="status" aria-live="polite">
          <Loader2 size={15} strokeWidth={2} aria-hidden="true" className="animate-spin" />
          {t('wsDocumentLoading')}
        </div>
      ) : null}

      {state.status === 'error' ? (
        <div className="nova-card p-4" role="alert">
          <p className="text-[12.5px] text-ws-danger">{t('wsDocumentLoadFailed')}</p>
          <button type="button" className="nova-btn nova-btn--secondary mt-3" onClick={retry}>
            <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
            {t('wsDocumentRetry')}
          </button>
        </div>
      ) : null}

      {state.status === 'not-found' ? (
        <div className="nova-card p-4" role="status">
          <h1 className="text-[15px] font-semibold text-ws-text">{t('wsDocumentNotFound')}</h1>
        </div>
      ) : null}

      {state.status === 'ready' ? (
        <>
          <header className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ws-text-3">{t('wsDocumentHeading')}</p>
            <h1 className="mt-1.5 break-words text-[25px] font-semibold leading-tight tracking-[-0.02em] text-ws-text">
              {state.document.title}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ws-text-3">
              <span>{t('wsDocumentKindLabel', { kind: t(KIND_KEYS[state.document.kind]) })}</span>
              {updatedAt ? <time dateTime={state.document.updated_at}>{t('wsDocumentUpdated', { date: updatedAt })}</time> : null}
            </p>
          </header>
          <section className="nova-card mt-4 p-4 sm:p-6" aria-label={t('wsDocumentContentLabel')}>
            {state.document.content ? (
              <div className="max-h-[72vh] overflow-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ws-text-2">
                {state.document.content}
              </div>
            ) : (
              <p className="text-[12.5px] text-ws-text-3">{t('wsDocumentEmpty')}</p>
            )}
          </section>
        </>
      ) : null}
    </article>
  );
}
