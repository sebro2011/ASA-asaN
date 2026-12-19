/**
 * Star Library — keep local text sources, plus an optional private cloud library.
 *
 * Device sources stay on this device and are never uploaded automatically. A
 * signed-in reader can explicitly upload a text source to the private Supabase
 * bucket; indexed text can then be retrieved by NOVA with the source toggle.
 * Binary and oversized files remain refused rather than being stored as a size.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, FileText, MessageSquare, Search, Trash2, Upload } from 'lucide-react';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { knowledgeRepo } from '../../data/repositories';
import type { KnowledgeFileRow } from '../../data/types';
import { askNovaWithPrompt } from './ModuleSurface';
import { useRecords } from './useRecords';

const MAX_FILE_BYTES = 200_000;
const MAX_PROMPT_CHARS = 6_000;
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|log|dat)$/i;

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function cloudMime(name: string): string {
  const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
  if (extension === '.md' || extension === '.markdown') return 'text/markdown';
  if (extension === '.csv') return 'text/csv';
  if (extension === '.tsv') return 'text/tab-separated-values';
  if (extension === '.json') return 'application/json';
  return 'text/plain';
}

export default function StarLibrarySurface() {
  const { t, i18n } = useTranslation();
  const { records, saved, save, remove } = useRecords('library');
  const auth = useOptionalAuth();
  const userId = auth?.status === 'signed-in' ? auth.user?.id ?? null : null;
  const client = auth?.status === 'signed-in' ? auth.client : null;
  const repositoryWrites = useMemo(
    () => ({ outbox: auth?.outbox, ownerId: userId, onQueued: auth?.syncNow }),
    [auth?.outbox, auth?.syncNow, userId],
  );
  const cloudReady = Boolean(userId && client);

  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [cloudFiles, setCloudFiles] = useState<KnowledgeFileRow[]>([]);
  const [cloudState, setCloudState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const requestId = useRef(0);

  const visible = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return records;
    return records.filter((record) =>
      `${record.data.name ?? ''} ${record.data.text ?? ''}`.toLowerCase().includes(needle),
    );
  }, [filter, records]);

  const reloadCloud = useCallback(async () => {
    if (!cloudReady || !client) {
      setCloudFiles([]);
      setCloudState('idle');
      setCloudError(null);
      return;
    }

    const currentRequest = ++requestId.current;
    setCloudState('loading');
    setCloudError(null);
    try {
      const rows = await knowledgeRepo(client, repositoryWrites).list(100);
      if (requestId.current !== currentRequest) return;
      setCloudFiles(rows);
      setCloudState('ready');
    } catch {
      if (requestId.current !== currentRequest) return;
      setCloudState('error');
      setCloudError(t('wsLibCloudLoadFailed'));
    }
  }, [client, cloudReady, repositoryWrites, t]);

  useEffect(() => {
    void reloadCloud();
    return () => {
      requestId.current += 1;
    };
  }, [reloadCloud]);

  const readFile = async (file: File) => {
    setError(null);
    setCloudError(null);
    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setError(t('wsLibTooBig', { limit: humanSize(MAX_FILE_BYTES) }));
      return;
    }
    if (!TEXT_EXTENSIONS.test(file.name) && !file.type.startsWith('text/')) {
      setSelectedFile(null);
      setError(t('wsLibTextOnly'));
      return;
    }
    try {
      const content = await file.text();
      setSelectedFile(file);
      setName(file.name);
      setText(content);
    } catch {
      setSelectedFile(null);
      setError(t('wsLibReadFailed'));
    }
  };

  const clearDraft = () => {
    setName('');
    setText('');
    setSelectedFile(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const addLocal = () => {
    const trimmedName = name.trim() || t('wsLibUntitled');
    if (!text.trim()) {
      setError(t('wsLibEmptyText'));
      return;
    }
    save({
      name: trimmedName,
      kind: 'text',
      bytes: String(new Blob([text]).size),
      text: text.slice(0, 20_000),
    });
    clearDraft();
  };

  const uploadPrivate = async () => {
    if (!client || !userId) return;
    const content = text;
    if (!content.trim()) {
      setError(t('wsLibEmptyText'));
      return;
    }

    const fileName = name.trim() || selectedFile?.name || `${t('wsLibUntitled')}.txt`;
    const bytes: Blob | File = selectedFile ?? new Blob([content], { type: cloudMime(fileName) });
    if (bytes.size > MAX_FILE_BYTES) {
      setError(t('wsLibTooBig', { limit: humanSize(MAX_FILE_BYTES) }));
      return;
    }

    setUploading(true);
    setCloudError(null);
    setError(null);
    try {
      const row = await knowledgeRepo(client, repositoryWrites).upload(userId, {
        name: fileName,
        mime: cloudMime(fileName),
        bytes,
      });
      setCloudFiles((current) => [row, ...current.filter((file) => file.id !== row.id)]);
      setCloudState('ready');
      clearDraft();
    } catch {
      setCloudError(t('wsLibCloudUploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  const removeCloudFile = async (file: KnowledgeFileRow) => {
    if (!client || !userId || removingId) return;
    setRemovingId(file.id);
    setCloudError(null);
    try {
      await knowledgeRepo(client, repositoryWrites).remove(userId, file.id, file.storage_path);
      setCloudFiles((current) => current.filter((item) => item.id !== file.id));
    } catch {
      setCloudError(t('wsLibCloudRemoveFailed'));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1180px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ws-text-3">{t('wsWorkspace')}</p>
        <h1 className="mt-1.5 flex items-center gap-2 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ws-text">
          <BookOpen size={22} strokeWidth={1.9} aria-hidden="true" className="text-ws-accent-ink" />
          {t('wsMenuKnowledge')}
        </h1>
        <p className="mt-2 max-w-[46rem] text-[13px] leading-relaxed text-ws-text-2">{t('wsAreaKnowledgeDesc')}</p>
      </header>

      <p className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ws-text-3">
        <span className="nova-chip">{t('wsLibLocalLabel')}</span>
        {!saved ? <span className="nova-chip nova-chip--danger">{t('wsModUnsaved')}</span> : null}
        <span className="min-w-0">{t('wsLibNote')}</span>
      </p>

      <section className="nova-card mt-4 p-5" aria-label={t('wsLibAdd')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="nova-lib-name" className="nova-field__label">
              {t('wsFieldSourceName')}
            </label>
            <input
              id="nova-lib-name"
              className="nova-field__input"
              value={name}
              maxLength={160}
              onChange={(event) => {
                setName(event.target.value);
                setCloudError(null);
              }}
              placeholder={t('wsLibNamePlaceholder')}
            />
          </div>
          <div>
            <label htmlFor="nova-lib-file" className="nova-field__label">
              {t('wsLibFile')}
            </label>
            <input
              id="nova-lib-file"
              ref={fileRef}
              type="file"
              className="nova-field__input"
              accept=".txt,.md,.markdown,.csv,.tsv,.json,.log,.dat,text/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void readFile(file);
              }}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nova-lib-text" className="nova-field__label">
              {t('wsLibPaste')}
            </label>
            <textarea
              id="nova-lib-text"
              className="nova-field__input nova-field__textarea"
              rows={5}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setSelectedFile(null);
                setCloudError(null);
              }}
              placeholder={t('wsLibPastePlaceholder')}
            />
          </div>
          {error ? (
            <p className="text-[12px] text-ws-danger sm:col-span-2" role="alert">
              {error}
            </p>
          ) : null}
          {cloudError ? (
            <p className="text-[12px] text-ws-danger sm:col-span-2" role="alert">
              {cloudError}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="button" className="nova-btn nova-btn--primary" onClick={addLocal}>
              <Upload size={13} strokeWidth={2} aria-hidden="true" />
              {t('wsLibAddLocal')}
            </button>
            {cloudReady ? (
              <button
                type="button"
                className="nova-btn nova-btn--secondary"
                onClick={() => void uploadPrivate()}
                disabled={uploading}
              >
                <Upload size={13} strokeWidth={2} aria-hidden="true" />
                {uploading ? t('wsLibUploading') : t('wsLibUploadPrivate')}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mt-4 flex items-center gap-2">
        <label htmlFor="nova-lib-search" className="sr-only">
          {t('wsModSearch')}
        </label>
        <span className="nova-field__search">
          <Search size={13} strokeWidth={2} aria-hidden="true" />
          <input
            id="nova-lib-search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t('wsModSearch')}
            className="nova-field__search-input"
          />
        </span>
        <span className="nova-chip">{t('wsModRecordCount', { count: records.length })}</span>
      </div>

      {records.length === 0 ? (
        <div className="nova-card mt-3 p-5">
          <p className="text-[13px] font-medium text-ws-text">{t('wsLibEmpty')}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ws-text-3">{t('wsModEmptyBody')}</p>
        </div>
      ) : null}

      {records.length > 0 ? (
        <ul className="mt-3 grid list-none gap-3 p-0 lg:grid-cols-2">
          {visible.map((record) => {
            const sourceText = record.data.text ?? '';
            const open = openId === record.id;
            return (
              <li key={record.id} className="nova-record">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="nova-record__title flex items-center gap-2">
                    <FileText size={14} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-ws-text-3" />
                    {record.data.name || t('wsLibUntitled')}
                  </h2>
                  <button
                    type="button"
                    className="nova-icon-btn"
                    aria-label={t('wsModDelete')}
                    onClick={() => remove(record.id)}
                  >
                    <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
                <p className="nova-record__meta">
                  <span>{humanSize(Number(record.data.bytes) || sourceText.length)}</span>
                  <span>{t('wsLibStored')}</span>
                </p>
                <p className="nova-record__notes">{open ? sourceText : `${sourceText.slice(0, 220)}${sourceText.length > 220 ? '…' : ''}`}</p>
                <div className="nova-record__actions">
                  <button
                    type="button"
                    className="nova-btn nova-btn--secondary"
                    onClick={() => setOpenId(open ? null : record.id)}
                  >
                    {t(open ? 'wsLibCollapse' : 'wsLibPreview')}
                  </button>
                  <button
                    type="button"
                    className="nova-btn nova-btn--secondary"
                    onClick={() =>
                      askNovaWithPrompt(
                        t('wsLibAskPrompt', {
                          name: record.data.name || t('wsLibUntitled'),
                          text: sourceText.slice(0, MAX_PROMPT_CHARS),
                        }),
                      )
                    }
                  >
                    <MessageSquare size={12} strokeWidth={2} aria-hidden="true" />
                    {t('wsModAsk')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {records.length > 0 && visible.length === 0 ? (
        <p className="mt-3 text-[12px] text-ws-text-3">{t('wsModNoMatch')}</p>
      ) : null}

      <section className="mt-7" aria-labelledby="nova-lib-cloud-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ws-text-3">{t('wsLibCloudEyebrow')}</p>
            <h2 id="nova-lib-cloud-heading" className="mt-1 text-[17px] font-semibold text-ws-text">{t('wsLibCloudTitle')}</h2>
          </div>
          {cloudReady ? (
            <button type="button" className="nova-btn nova-btn--secondary" onClick={() => void reloadCloud()} disabled={cloudState === 'loading'}>
              {t('wsLibCloudRefresh')}
            </button>
          ) : null}
        </div>

        {!cloudReady ? (
          <div className="nova-card p-4">
            <p className="text-[12.5px] leading-relaxed text-ws-text-2">{t('wsLibCloudSignIn')}</p>
          </div>
        ) : null}

        {cloudReady && cloudState === 'loading' ? (
          <p className="nova-card p-4 text-[12px] text-ws-text-3" role="status">{t('wsLibCloudLoading')}</p>
        ) : null}

        {cloudReady && cloudState === 'error' ? (
          <div className="nova-card p-4" role="alert">
            <p className="text-[12.5px] text-ws-danger">{cloudError || t('wsLibCloudLoadFailed')}</p>
            <button type="button" className="nova-link mt-2" onClick={() => void reloadCloud()}>{t('wsLibCloudRetry')}</button>
          </div>
        ) : null}

        {cloudReady && cloudState === 'ready' && cloudFiles.length === 0 ? (
          <div className="nova-card p-4">
            <p className="text-[12.5px] text-ws-text-2">{t('wsLibCloudEmpty')}</p>
          </div>
        ) : null}

        {cloudReady && cloudState === 'ready' && cloudFiles.length > 0 ? (
          <ul className="grid list-none gap-3 p-0 lg:grid-cols-2">
            {cloudFiles.map((file) => (
              <li key={file.id} className="nova-record">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="nova-record__title flex items-center gap-2">
                    <FileText size={14} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-ws-text-3" />
                    {file.name}
                  </h3>
                  <button
                    type="button"
                    className="nova-icon-btn"
                    aria-label={t('wsLibCloudDelete', { name: file.name })}
                    disabled={removingId !== null}
                    onClick={() => void removeCloudFile(file)}
                  >
                    <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
                <p className="nova-record__meta">
                  <span>{humanSize(file.size_bytes)}</span>
                  <span>{file.index_status === 'ready' ? t('wsLibIndexed') : t('wsLibMetadataOnly')}</span>
                  <span>{new Intl.DateTimeFormat(i18n.language || 'en', { dateStyle: 'medium' }).format(new Date(file.created_at))}</span>
                </p>
                {removingId === file.id ? <p className="text-[11px] text-ws-text-3" role="status">{t('wsLibCloudRemoving')}</p> : null}
                <div className="nova-record__actions">
                  <button
                    type="button"
                    className="nova-btn nova-btn--secondary"
                    onClick={() =>
                      askNovaWithPrompt(t('wsLibAskCloudPrompt', { name: file.name }), { includeSavedSources: true })
                    }
                  >
                    <MessageSquare size={12} strokeWidth={2} aria-hidden="true" />
                    {t('wsModAsk')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
