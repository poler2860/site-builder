import { useCallback, useEffect, useState } from 'react';
import { FolderOpen, LifeBuoy, Plus, X } from 'lucide-react';
import type { RecentEntry, RecoveryInfo } from '@shared/ipc';
import { LivePreview } from '../library/LivePreview';
import { TEMPLATES, templateHtml } from '../library/templates';
import { DEFAULT_THEME } from '../theme/model';
import { platform } from '../platform';
import { newSite, openProjectDialog, openProjectFile, restoreRecovery } from '../project/actions';
import { modKey } from '../platform';

const PREVIEWS = Object.fromEntries(TEMPLATES.map((t) => [t.id, templateHtml(t.id)]));

function timeAgo(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
  return new Date(ms).toLocaleDateString();
}

const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, '');

export function StartScreen() {
  const [recent, setRecent] = useState<RecentEntry[]>([]);
  const [recovery, setRecovery] = useState<RecoveryInfo | null>(null);

  const refresh = useCallback(() => {
    platform.getRecent().then(setRecent).catch(() => setRecent([]));
    platform.getRecovery().then(setRecovery).catch(() => setRecovery(null));
  }, []);
  useEffect(refresh, [refresh]);

  const discard = async () => {
    await platform.discardRecovery();
    setRecovery(null);
  };
  const forget = async (path: string) => {
    await platform.removeRecent(path);
    refresh();
  };
  const openRecent = async (path: string) => {
    await openProjectFile(path);
    refresh(); // a missing file drops out of the list
  };

  return (
    <div className="start">
      <div className="start-inner">
        <div className="start-head">
          <div className="brand-mark"><Logo size={22} /></div>
          <div className="start-title">
            <h1>Site Builder</h1>
            <p>Design web pages visually. Export each page as one HTML file.</p>
          </div>
          <button className="btn" onClick={() => void openProjectDialog()}>
            <FolderOpen size={16} /> Open site… <span className="kbd">{modKey}+O</span>
          </button>
        </div>

        {recovery && (
          <div className="recovery" role="alert">
            <LifeBuoy size={20} />
            <div className="recovery-text">
              <strong>Unsaved work was found</strong>
              <span>
                “{recovery.name}” was not saved before Site Builder closed ({timeAgo(recovery.savedAt)}).
              </span>
            </div>
            <button className="btn ghost" onClick={discard}>Discard</button>
            <button className="btn primary" onClick={() => void restoreRecovery()}>Restore</button>
          </div>
        )}

        {recent.length > 0 && (
          <>
            <h2 className="start-section-title">Recent sites</h2>
            <div className="template-grid recent-grid">
              {recent.map((r) => (
                <div key={r.path} className="recent-item">
                  <button className="template-card" onClick={() => void openRecent(r.path)} title={r.path}>
                    <div className="template-preview">
                      {r.thumb ? <img src={r.thumb} alt="" /> : <Logo size={36} />}
                    </div>
                    <div className="template-info">
                      <strong>{r.name}</strong>
                      <span className="recent-meta">{folderOf(r.path)}</span>
                      <span className="recent-meta">Opened {timeAgo(r.openedAt)}</span>
                    </div>
                  </button>
                  <button className="icon-btn recent-remove" aria-label={`Remove ${r.name} from the list`} title="Remove from list" onClick={() => void forget(r.path)}>
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        <h2 className="start-section-title">Start a new site</h2>
        <div className="template-grid">
          {TEMPLATES.map((t) => {
            return (
              <button key={t.id} className="template-card" onClick={() => void newSite(t.id)}>
                <div className="template-preview">
                  {t.sections.length ? <LivePreview html={PREVIEWS[t.id]} theme={DEFAULT_THEME} /> : <Plus size={36} strokeWidth={1.5} />}
                </div>
                <div className="template-info">
                  <strong>{t.name}</strong>
                  <span>{t.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="5" rx="1.5" fill="currentColor" />
      <rect x="3" y="10" width="8" height="11" rx="1.5" fill="currentColor" opacity=".75" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" fill="currentColor" opacity=".5" />
    </svg>
  );
}
