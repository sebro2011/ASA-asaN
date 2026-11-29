import React, { useState, useEffect } from 'react';
import { SupportedLanguage, translations } from '../i18n/translations';
import { Copy, Check, Download, ExternalLink, Code2, Eye, FileCode } from 'lucide-react';
import { a11yLabel } from '../lib/a11yLabels';
import { GlassModal } from '../ui/GlassModal';
import { GlassButton } from '../ui/LiquidGlass';

interface ExportHtmlModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: SupportedLanguage;
}

export const ExportHtmlModal: React.FC<ExportHtmlModalProps> = ({ isOpen, onClose, lang }) => {
  const t = translations[lang];
  const [copied, setCopied] = useState<boolean>(false);
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'code' | 'preview'>('code');

  useEffect(() => {
    if (isOpen) {
      fetch('/standalone.html')
        .then(res => res.text())
        .then(code => {
          if (code) setHtmlContent(code);
        })
        .catch(() => {
          // Graceful fallback handled in UI
        });
    }
  }, [isOpen]);

  const handleCopy = () => {
    navigator.clipboard.writeText(htmlContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownload = () => {
    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cosmora-apod-trilingual.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <GlassModal
      open={isOpen}
      onClose={onClose}
      size="xl"
      title={t.exportModalTitle}
      description={t.exportModalDesc}
      closeLabel={a11yLabel('close', lang)}
      icon={
        <div className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
          <FileCode className="h-5 w-5" aria-hidden="true" />
        </div>
      }
    >
      {/* Tab & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/60 px-5 py-3">
        <div className="flex items-center gap-1 rounded-[8px] border border-line bg-abyss p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'code'}
            onClick={() => setActiveTab('code')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'code' ? 'bg-cyan-600 text-white' : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            Source HTML
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'preview'}
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'preview' ? 'bg-cyan-600 text-white' : 'text-ink-3 hover:text-ink-2'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Live Preview
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton size="sm" onClick={handleCopy}>
            {copied ? (
              <Check className="h-3.5 w-3.5 text-signal" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            )}
            <span>{copied ? t.copiedText : t.copyHtmlCode}</span>
          </GlassButton>

          <GlassButton tone="primary" size="sm" onClick={handleDownload}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.downloadHtmlFile}</span>
          </GlassButton>

          <a
            href="/standalone.html"
            target="_blank"
            rel="noopener noreferrer"
            className="lg-btn min-h-8 px-3 text-[12px]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            <span>{t.openStandaloneTab}</span>
          </a>
        </div>
      </div>

      {/* Modal Body */}
      <div className="flex-1 overflow-auto bg-abyss p-5 font-mono text-xs text-ink-2">
        {activeTab === 'code' ? (
          <pre className="overflow-x-auto whitespace-pre rounded-[10px] border border-line bg-surface/65 p-4 selection:bg-cyan-500/30">
            <code>{htmlContent || 'Loading single-file HTML code...'}</code>
          </pre>
        ) : (
          <div className="h-[500px] w-full overflow-hidden rounded-[10px] border border-line bg-black">
            <iframe
              src="/standalone.html"
              title="Single HTML Preview"
              className="h-full w-full border-none"
            />
          </div>
        )}
      </div>
    </GlassModal>
  );
};
