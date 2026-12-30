import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  CalendarClock,
  Clock,
  Eye,
  FileCode2,
  Loader2,
  PauseCircle,
  Pencil,
  Plus,
  Rocket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  SiteCustomHtmlConfig,
  SiteLiveState,
  SiteUpdateHistoryItem,
  SiteUpdateScheduleInput,
  UpdatesFilter,
} from '../types';
import {subscribeToLiveEvents} from '../lib/liveEvents';
import {
  cancelScheduledLive,
  disableCustomHtmlPage,
  fetchCustomHtmlPage,
  fetchSiteUpdatesOverview,
  getCachedSiteUpdatesOverview,
  goLiveCustomHtmlPage,
  stopCustomHtmlPage,
  updateCustomHtmlPage,
  uploadCustomHtmlPage,
} from '../services/siteUpdatesService';
import {
  ScheduleFields,
  getDefaultScheduleInput,
} from './OwnerUpdatesModals';

interface OwnerUpdatesPanelProps {
  searchQuery?: string;
  filter?: UpdatesFilter;
  onResetFilters?: () => void;
  onLiveStateChange?: (live: SiteLiveState) => void;
}

type ItemStatus = 'live' | 'scheduled' | 'ready' | 'stopped';

interface UploadQueueItem {
  localId: string;
  fileName: string;
  displayName: string;
  description: string;
  htmlContent: string;
}

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const SANDBOX_ATTR = 'allow-scripts allow-forms allow-popups allow-downloads';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ensureHtmlExtension(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'update.html';
  return /\.html?$/i.test(trimmed) ? trimmed : `${trimmed}.html`;
}

function formatPktDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return (
      new Intl.DateTimeFormat('en-PK', {
        timeZone: 'Asia/Karachi',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d) + ' PKT'
    );
  } catch {
    return d.toLocaleString('en-PK');
  }
}

function buildScheduleInputFromMeta(
  meta?: SiteUpdateScheduleInput | null,
  iso?: string | null
): SiteUpdateScheduleInput {
  if (meta && meta.year && meta.month && meta.day) {
    return {
      year: meta.year,
      month: meta.month,
      day: meta.day,
      hour: meta.hour ?? 12,
      minute: meta.minute ?? 0,
      timezone: meta.timezone || 'Asia/Karachi',
    };
  }
  if (iso) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      return {
        year: d.getFullYear(),
        month: d.getMonth() + 1,
        day: d.getDate(),
        hour: d.getHours(),
        minute: d.getMinutes(),
        timezone: 'Asia/Karachi',
      };
    }
  }
  return getDefaultScheduleInput();
}

function getHistoryStatusMeta(item: SiteUpdateHistoryItem): {
  label: string;
  tone: string;
  bucket: ItemStatus;
} {
  if (
    item.status === 'live' ||
    item.eventType === 'go_live' ||
    item.eventType === 'scheduled_live'
  ) {
    return {
      label: 'Live',
      tone: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]',
      bucket: 'live',
    };
  }
  if (item.status === 'scheduled') {
    return {
      label: 'Scheduled',
      tone: 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]',
      bucket: 'scheduled',
    };
  }
  if (
    item.status === 'cancelled' ||
    item.eventType === 'custom_html_disabled' ||
    item.eventType === 'schedule_cancelled'
  ) {
    return {
      label: 'Stopped',
      tone: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
      bucket: 'stopped',
    };
  }
  return {
    label: 'Ready',
    tone: 'border-[#E7E6EB] bg-[#F8F7FC] text-[#4B5563]',
    bucket: 'ready',
  };
}

function getStatusBadgeMeta(status: ItemStatus) {
  if (status === 'live') {
    return {
      label: 'Live',
      cls: 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]',
      dot: 'bg-[#16A34A]',
    };
  }
  if (status === 'scheduled') {
    return {
      label: 'Scheduled',
      cls: 'border-[#DDD6FE] bg-[#F5F3FF] text-[#5B21B6]',
      dot: 'bg-[#6D28D9]',
    };
  }
  if (status === 'stopped') {
    return {
      label: 'Stopped',
      cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
      dot: 'bg-[#D97706]',
    };
  }
  return {
    label: 'Ready',
    cls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]',
    dot: 'bg-[#D97706]',
  };
}

export const OwnerUpdatesPanel: React.FC<OwnerUpdatesPanelProps> = ({
  searchQuery = '',
  filter = 'All',
  onResetFilters,
  onLiveStateChange,
}) => {
  const initialCache = useMemo(() => getCachedSiteUpdatesOverview(), []);
  const [live, setLive] = useState<SiteLiveState | null>(initialCache?.live ?? null);
  const [history, setHistory] = useState<SiteUpdateHistoryItem[]>(
    initialCache?.history ?? []
  );
  const [pendingLives, setPendingLives] = useState<SiteUpdateHistoryItem[]>(
    initialCache?.pendingLives ?? []
  );
  const [loading, setLoading] = useState(!initialCache);
  const [busyPageId, setBusyPageId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    'upload' | 'edit' | 'schedule' | 'golive' | 'stop' | 'remove' | null
  >(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Preview cache per pageId
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const [previewTarget, setPreviewTarget] = useState<SiteCustomHtmlConfig | null>(
    null
  );
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // Modals: Upload (supports multiple files!), Edit, Schedule, Remove
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [uploadMode, setUploadMode] = useState<'stage' | 'live' | 'schedule'>('stage');
  const [uploadSchedule, setUploadSchedule] = useState<SiteUpdateScheduleInput>(() =>
    getDefaultScheduleInput()
  );

  const [editTarget, setEditTarget] = useState<SiteCustomHtmlConfig | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFileName, setEditFileName] = useState('');
  const [editHtmlContent, setEditHtmlContent] = useState<string | null>(null);
  const [editClearSchedule, setEditClearSchedule] = useState(false);

  const [scheduleTarget, setScheduleTarget] = useState<SiteCustomHtmlConfig | null>(
    null
  );
  const [scheduleDraft, setScheduleDraft] = useState<SiteUpdateScheduleInput>(() =>
    getDefaultScheduleInput()
  );

  const [removeTarget, setRemoveTarget] = useState<SiteCustomHtmlConfig | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const onLiveStateChangeRef = useRef(onLiveStateChange);
  onLiveStateChangeRef.current = onLiveStateChange;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3400);
  }, []);

  const loadState = useCallback(async (isInitial = false) => {
    if (isInitial && !getCachedSiteUpdatesOverview()) {
      setLoading(true);
    }
    try {
      const overview = await fetchSiteUpdatesOverview();
      setLive(overview.live);
      setHistory(overview.history ?? []);
      setPendingLives(overview.pendingLives ?? []);
      onLiveStateChangeRef.current?.(overview.live);
      setError('');
    } catch (err) {
      if (isInitial) {
        setError(err instanceof Error ? err.message : 'Failed to load Updates.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState(true);
    return subscribeToLiveEvents({
      onEvent: (evt) => {
        if (evt.topic === 'site_live') {
          void loadState(false);
        }
      },
      onReconnect: () => {
        void loadState(false);
      },
    });
  }, [loadState]);

  useEffect(() => {
    if (!previewTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewTarget]);

  const items: SiteCustomHtmlConfig[] = useMemo(() => {
    const rawList = live?.config.customHtmlItems;
    if (Array.isArray(rawList) && rawList.length > 0) return rawList;
    if (live?.config.customHtml?.pageId) return [live.config.customHtml];
    return [];
  }, [live]);

  const getItemScheduleEntry = useCallback(
    (item: SiteCustomHtmlConfig) =>
      pendingLives.find(
        (p) =>
          p.status === 'scheduled' &&
          (p.configSnapshot.customHtml?.pageId === item.pageId ||
            (item.scheduledForUtc && p.scheduledForUtc === item.scheduledForUtc))
      ) ?? null,
    [pendingLives]
  );

  const getItemHistory = useCallback(
    (item: SiteCustomHtmlConfig) =>
      history.find((h) => h.configSnapshot.customHtml?.pageId === item.pageId) ?? null,
    [history]
  );

  const getItemStatus = useCallback(
    (item: SiteCustomHtmlConfig): ItemStatus => {
      if (item.enabled) return 'live';
      if (item.scheduledForUtc || getItemScheduleEntry(item)) return 'scheduled';
      const latest = getItemHistory(item);
      if (
        latest &&
        (latest.status === 'cancelled' ||
          latest.title.toLowerCase().startsWith('stopped:') ||
          latest.summary.toLowerCase().includes('stopped'))
      ) {
        return 'stopped';
      }
      return 'ready';
    },
    [getItemScheduleEntry, getItemHistory]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const st = getItemStatus(item);
      if (filter !== 'All' && filter !== 'History') {
        if (st !== filter.toLowerCase()) return false;
      }
      if (!normalizedQuery) return true;
      const author = getItemHistory(item)?.ownerName ?? '';
      const haystack = [
        item.displayName ?? '',
        item.description ?? '',
        item.fileName ?? '',
        author,
        st,
        formatPktDateTime(item.scheduledForUtc),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [items, filter, normalizedQuery, getItemStatus, getItemHistory]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (!normalizedQuery) return true;
      const meta = getHistoryStatusMeta(item);
      const haystack = [
        item.versionLabel,
        item.title,
        item.summary,
        item.ownerName,
        item.configSnapshot.customHtml?.displayName ?? '',
        item.configSnapshot.customHtml?.fileName ?? '',
        meta.label,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [history, normalizedQuery]);

  const readFilesIntoQueue = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    const nextQueue: UploadQueueItem[] = [];
    for (const file of files) {
      if (!/\.html?$/i.test(file.name)) {
        setError(`"${file.name}" is not a valid .html file.`);
        continue;
      }
      if (file.size > MAX_HTML_BYTES) {
        setError(`"${file.name}" exceeds the 2 MB limit.`);
        continue;
      }
      const text = await file.text();
      if (!text.trim()) {
        setError(`"${file.name}" is empty.`);
        continue;
      }
      const cleanName = ensureHtmlExtension(file.name);
      const defaultTitle =
        cleanName.replace(/\.html?$/i, '').replace(/[-_]+/g, ' ').trim() ||
        'Custom Page';
      nextQueue.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        fileName: cleanName,
        displayName: defaultTitle,
        description: '',
        htmlContent: text,
      });
    }
    if (nextQueue.length > 0) {
      setError('');
      setUploadMode('stage');
      setUploadSchedule(getDefaultScheduleInput());
      setUploadQueue(nextQueue);
    }
  };

  const handleConfirmUpload = async () => {
    if (uploadQueue.length === 0) return;
    setBusyAction('upload');
    setError('');
    try {
      let latestLive: SiteLiveState | null = null;
      for (let i = 0; i < uploadQueue.length; i++) {
        const entry = uploadQueue[i];
        const finalFileName = ensureHtmlExtension(entry.fileName);
        // If multiple files are uploaded with "Go Live", only the last file stays live
        const itemMode =
          uploadMode === 'live' && i < uploadQueue.length - 1
            ? 'stage'
            : uploadMode;
        const result = await uploadCustomHtmlPage({
          fileName: finalFileName,
          displayName: entry.displayName.trim() || finalFileName,
          description: entry.description.trim(),
          htmlContent: entry.htmlContent,
          title: entry.displayName.trim() || finalFileName,
          summary: entry.description.trim(),
          mode: itemMode,
          schedule: itemMode === 'schedule' ? uploadSchedule : undefined,
        });
        latestLive = result.live;
        const savedPageId = result.record.configSnapshot.customHtml?.pageId;
        if (savedPageId) {
          previewCacheRef.current.set(savedPageId, entry.htmlContent);
        }
      }
      if (latestLive) {
        setLive(latestLive);
        onLiveStateChangeRef.current?.(latestLive);
      }
      const count = uploadQueue.length;
      setUploadQueue([]);
      showToast(
        count === 1 ? 'HTML file uploaded.' : `${count} HTML files uploaded.`
      );
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenPreview = async (item: SiteCustomHtmlConfig) => {
    setPreviewTarget(item);
    const cacheKey = `${item.pageId}:${item.sha256 || ''}:${item.updatedAt || ''}`;
    const cached =
      previewCacheRef.current.get(cacheKey) ??
      previewCacheRef.current.get(item.pageId);
    if (cached !== undefined) {
      setPreviewHtml(cached);
      setPreviewLoading(false);
      return;
    }
    setPreviewLoading(true);
    setError('');
    try {
      const payload = await fetchCustomHtmlPage(item.pageId, {
        authenticated: true,
      });
      previewCacheRef.current.set(cacheKey, payload.htmlContent);
      setPreviewHtml(payload.htmlContent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load preview.');
      setPreviewTarget(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleOpenEdit = (item: SiteCustomHtmlConfig) => {
    setEditTarget(item);
    setEditDisplayName(
      item.displayName || item.fileName.replace(/\.html?$/i, '')
    );
    setEditDescription(item.description || '');
    setEditFileName(ensureHtmlExtension(item.fileName));
    setEditHtmlContent(null);
    setEditClearSchedule(false);
  };

  const handleEditReplaceFile = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.html?$/i.test(file.name)) {
      setError('Please choose a valid .html file.');
      return;
    }
    if (file.size > MAX_HTML_BYTES) {
      setError('HTML file exceeds the 2 MB limit.');
      return;
    }
    const text = await file.text();
    if (!text.trim()) {
      setError('The selected HTML file is empty.');
      return;
    }
    setEditHtmlContent(text);
    setEditFileName(ensureHtmlExtension(file.name));
    setError('');
  };

  const handleSaveEdit = async () => {
    if (!editTarget?.pageId) return;
    setBusyAction('edit');
    setBusyPageId(editTarget.pageId);
    setError('');
    try {
      const finalFileName = ensureHtmlExtension(editFileName);
      const res = await updateCustomHtmlPage(editTarget.pageId, {
        displayName: editDisplayName.trim() || finalFileName,
        description: editDescription.trim(),
        fileName: finalFileName,
        ...(editHtmlContent !== null ? {htmlContent: editHtmlContent} : {}),
        ...(editClearSchedule ? {clearSchedule: true} : {}),
      });
      setLive(res.live);
      if (editHtmlContent !== null) {
        const nextId =
          res.record.configSnapshot.customHtml?.pageId || editTarget.pageId;
        previewCacheRef.current.set(nextId, editHtmlContent);
      }
      onLiveStateChangeRef.current?.(res.live);
      setEditTarget(null);
      showToast('Update details saved.');
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  const handleOpenSchedule = (item: SiteCustomHtmlConfig) => {
    const schedEntry = getItemScheduleEntry(item);
    setScheduleTarget(item);
    setScheduleDraft(
      buildScheduleInputFromMeta(
        item.scheduleMeta ?? schedEntry?.scheduleMeta ?? null,
        item.scheduledForUtc ?? schedEntry?.scheduledForUtc ?? null
      )
    );
  };

  const handleSaveSchedule = async () => {
    if (!scheduleTarget?.pageId) return;
    setBusyAction('schedule');
    setBusyPageId(scheduleTarget.pageId);
    setError('');
    try {
      const res = await updateCustomHtmlPage(scheduleTarget.pageId, {
        schedule: scheduleDraft,
      });
      setLive(res.live);
      onLiveStateChangeRef.current?.(res.live);
      setScheduleTarget(null);
      showToast('Go-live schedule saved.');
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  const handleCancelSchedule = async () => {
    if (!scheduleTarget?.pageId) return;
    setBusyAction('schedule');
    setBusyPageId(scheduleTarget.pageId);
    setError('');
    try {
      const schedEntry = getItemScheduleEntry(scheduleTarget);
      if (schedEntry?.id) {
        await cancelScheduledLive({
          id: schedEntry.id,
          reason: 'Schedule cleared by owner/manager.',
        });
      }
      const res = await updateCustomHtmlPage(scheduleTarget.pageId, {
        clearSchedule: true,
      });
      setLive(res.live);
      onLiveStateChangeRef.current?.(res.live);
      setScheduleTarget(null);
      showToast('Schedule removed.');
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove schedule.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  const handleGoLive = async (item: SiteCustomHtmlConfig) => {
    setBusyAction('golive');
    setBusyPageId(item.pageId);
    setError('');
    try {
      const res = await goLiveCustomHtmlPage({pageId: item.pageId});
      setLive(res.live);
      onLiveStateChangeRef.current?.(res.live);
      showToast(`"${item.displayName || item.fileName}" is now live.`);
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to go live.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  const handleStopLive = async (item: SiteCustomHtmlConfig) => {
    setBusyAction('stop');
    setBusyPageId(item.pageId);
    setError('');
    try {
      const res = await stopCustomHtmlPage(item.pageId);
      setLive(res.live);
      onLiveStateChangeRef.current?.(res.live);
      showToast('Live page stopped. Normal site restored.');
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop live page.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setBusyAction('remove');
    setBusyPageId(removeTarget.pageId);
    setError('');
    try {
      const res = await disableCustomHtmlPage(removeTarget.pageId);
      setLive(res.live);
      previewCacheRef.current.delete(removeTarget.pageId);
      onLiveStateChangeRef.current?.(res.live);
      setRemoveTarget(null);
      showToast('File removed from Updates.');
      void loadState(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove file.');
    } finally {
      setBusyAction(null);
      setBusyPageId(null);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Hidden multi-file HTML input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".html,.htm,text/html"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void readFilesIntoQueue(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Feedback Banners */}
      {toast && (
        <div className="flex items-center justify-between rounded-[12px] border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[12.5px] font-medium text-[#166534]">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast('')}
            className="text-[#166534]/70 hover:text-[#166534] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-medium text-[#991B1B]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="text-[#991B1B]/70 hover:text-[#991B1B] cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div
          className="min-h-[160px] rounded-[16px] border border-[#E7E6EB] bg-white"
          aria-hidden="true"
        />
      ) : filter === 'History' ? (
        <div className="overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white">
          {filteredHistory.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13px] text-[#6B7280]">
              No history entries match your search.
            </div>
          ) : (
            <div className="divide-y divide-[#F3F4F6]">
              {filteredHistory.map((item) => {
                const meta = getHistoryStatusMeta(item);
                const pageMeta = item.configSnapshot.customHtml;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-1.5 px-4 py-3.5 transition-colors hover:bg-[#F8F7FC]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11.5px] font-semibold text-[#6D28D9]">
                        {item.versionLabel}
                      </span>
                      <span className="truncate text-[13.5px] font-semibold text-[#1F2937]">
                        {pageMeta?.displayName || item.title}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.tone}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    {item.summary && (
                      <p className="text-[12px] text-[#4B5563]">{item.summary}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#6B7280]">
                      {pageMeta?.fileName && (
                        <span className="font-mono text-[#4C1D95]">
                          {ensureHtmlExtension(pageMeta.fileName)}
                        </span>
                      )}
                      <span>By {item.ownerName || 'Owner'}</span>
                      <span>{formatPktDateTime(item.createdAt)}</span>
                      {item.scheduledForUtc && (
                        <span className="font-medium text-[#5B21B6]">
                          Scheduled: {formatPktDateTime(item.scheduledForUtc)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length > 0) {
              void readFilesIntoQueue(e.dataTransfer.files);
            }
          }}
          className={`space-y-3 rounded-[16px] transition-colors ${
            isDragging ? 'bg-[#F5F3FF]/60 p-2 ring-2 ring-dashed ring-[#6D28D9]' : ''
          }`}
        >
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[16px] border-2 border-dashed border-[#DDD6FE] bg-white px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#EDE9FE] text-[#6D28D9]">
                <Plus size={22} />
              </div>
              <p className="mt-3 text-[14.5px] font-semibold text-[#1F2937]">
                {items.length === 0
                  ? 'No HTML files uploaded yet'
                  : 'No updates match your search or filter'}
              </p>
              <div className="mt-4 flex items-center gap-2">
                {items.length > 0 && onResetFilters && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="h-9 rounded-[10px] border border-[#E7E6EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F8F7FC] cursor-pointer"
                  >
                    Clear filter
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Add HTML file"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#6D28D9] px-4 text-[12.5px] font-semibold text-white hover:bg-[#5B21B6] cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Add File</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const st = getItemStatus(item);
                const badge = getStatusBadgeMeta(st);
                const schedEntry = getItemScheduleEntry(item);
                const author = getItemHistory(item)?.ownerName;
                const isThisBusy = busyPageId === item.pageId && busyAction !== null;

                return (
                  <div
                    key={item.pageId}
                    className="rounded-[16px] border border-[#E7E6EB] bg-white p-5 transition-colors hover:border-[#DDD6FE]"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#EDE9FE] text-[#6D28D9]">
                          <FileCode2 size={20} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-[15.5px] font-semibold text-[#1F2937]">
                              {item.displayName || item.fileName}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${badge.dot}`}
                              />
                              {badge.label}
                            </span>
                          </div>

                          {item.description ? (
                            <p className="mt-1 text-[13px] leading-relaxed text-[#4B5563]">
                              {item.description}
                            </p>
                          ) : (
                            <p className="mt-1 text-[12.5px] italic text-[#9CA3AF]">
                              No description added yet.
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6B7280]">
                            <span className="font-mono font-medium text-[#4C1D95]">
                              {ensureHtmlExtension(item.fileName)}
                            </span>
                            <span>{formatBytes(item.sizeBytes)}</span>
                            <span>
                              Updated{' '}
                              {formatPktDateTime(item.updatedAt || item.uploadedAt)}
                            </span>
                            {author && <span>By {author}</span>}
                          </div>

                          {(item.scheduledForUtc || schedEntry?.scheduledForUtc) && (
                            <div className="mt-2 inline-flex items-center gap-1.5 rounded-[8px] border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[11.5px] font-medium text-[#5B21B6]">
                              <Clock size={13} />
                              <span>
                                Scheduled for{' '}
                                {formatPktDateTime(
                                  item.scheduledForUtc || schedEntry?.scheduledForUtc
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:justify-end">
                        <button
                          type="button"
                          onClick={() => void handleOpenPreview(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#E7E6EB] bg-white px-3 text-[12.5px] font-semibold text-[#374151] hover:bg-[#F8F7FC] cursor-pointer"
                        >
                          <Eye size={14} className="text-[#6D28D9]" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#E7E6EB] bg-white px-3 text-[12.5px] font-semibold text-[#374151] hover:bg-[#F8F7FC] cursor-pointer"
                        >
                          <Pencil size={14} className="text-[#4B5563]" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenSchedule(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-[#DDD6FE] bg-[#F5F3FF] px-3 text-[12.5px] font-semibold text-[#5B21B6] hover:bg-[#EDE9FE] cursor-pointer"
                        >
                          <CalendarClock size={14} />
                          <span>Schedule</span>
                        </button>

                        {st === 'live' ? (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleStopLive(item)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#D97706] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#B45309] disabled:opacity-60 cursor-pointer"
                          >
                            {isThisBusy && busyAction === 'stop' ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <PauseCircle size={14} />
                            )}
                            <span>Stop</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => void handleGoLive(item)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#059669] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#047857] disabled:opacity-60 cursor-pointer"
                          >
                            {isThisBusy && busyAction === 'golive' ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Rocket size={14} />
                            )}
                            <span>Go Live</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => setRemoveTarget(item)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#DC2626] px-3.5 text-[12.5px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                        >
                          <Trash2 size={14} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Floating + button to upload multiple HTML files */}
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        aria-label="Upload HTML file"
        title="Upload HTML file(s)"
        className="fixed right-6 bottom-6 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-[#6D28D9] text-white shadow-lg transition-transform hover:scale-105 hover:bg-[#5B21B6] cursor-pointer"
      >
        <Plus size={24} strokeWidth={2.2} />
      </button>

      {/* Multi-file Upload Modal */}
      {uploadQueue.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && busyAction === null) {
              setUploadQueue([]);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7E6EB] px-5 py-4">
              <div>
                <h3 className="text-[16px] font-semibold text-[#1F2937]">
                  {uploadQueue.length === 1
                    ? 'Add HTML Update'
                    : `Add ${uploadQueue.length} HTML Updates`}
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  Set name, description, and file name with extension.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadQueue([])}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {uploadQueue.map((entry, idx) => (
                <div
                  key={entry.localId}
                  className="space-y-2.5 rounded-[12px] border border-[#E7E6EB] bg-[#F8F7FC] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold text-[#4C1D95]">
                      File {idx + 1}
                    </span>
                    {uploadQueue.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setUploadQueue((prev) =>
                            prev.filter((q) => q.localId !== entry.localId)
                          )
                        }
                        className="text-[11px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={entry.displayName}
                    onChange={(e) =>
                      setUploadQueue((prev) =>
                        prev.map((q) =>
                          q.localId === entry.localId
                            ? {...q, displayName: e.target.value}
                            : q
                        )
                      )
                    }
                    placeholder="Name"
                    className="h-9 w-full rounded-[9px] border border-[#E7E6EB] bg-white px-3 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    value={entry.description}
                    onChange={(e) =>
                      setUploadQueue((prev) =>
                        prev.map((q) =>
                          q.localId === entry.localId
                            ? {...q, description: e.target.value}
                            : q
                        )
                      )
                    }
                    placeholder="Description (optional)"
                    className="w-full rounded-[9px] border border-[#E7E6EB] bg-white px-3 py-2 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={entry.fileName}
                    onChange={(e) =>
                      setUploadQueue((prev) =>
                        prev.map((q) =>
                          q.localId === entry.localId
                            ? {...q, fileName: e.target.value}
                            : q
                        )
                      )
                    }
                    placeholder="page.html"
                    className="h-9 w-full rounded-[9px] border border-[#E7E6EB] bg-white px-3 font-mono text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
              ))}

              <div className="flex flex-wrap gap-2">
                {(
                  [
                    {id: 'stage', label: 'Save as Ready'},
                    {id: 'live', label: 'Go Live Now'},
                    {id: 'schedule', label: 'Schedule'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setUploadMode(opt.id)}
                    className={`h-8 rounded-[8px] border px-3 text-[12px] font-semibold cursor-pointer ${
                      uploadMode === opt.id
                        ? 'border-[#6D28D9] bg-[#6D28D9] text-white'
                        : 'border-[#E7E6EB] bg-white text-[#4B5563] hover:bg-[#F8F7FC]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {uploadMode === 'schedule' && (
                <ScheduleFields
                  value={uploadSchedule}
                  onChange={setUploadSchedule}
                />
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E7E6EB] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setUploadQueue([])}
                className="h-9 rounded-[9px] border border-[#E7E6EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'upload'}
                onClick={() => void handleConfirmUpload()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#6D28D9] px-4 text-[12.5px] font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'upload' && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                <span>
                  {uploadQueue.length > 1
                    ? `Upload ${uploadQueue.length} Files`
                    : uploadMode === 'live'
                      ? 'Upload & Go Live'
                      : uploadMode === 'schedule'
                        ? 'Upload & Schedule'
                        : 'Upload'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && busyAction === null) {
              setEditTarget(null);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7E6EB] px-5 py-4">
              <h3 className="text-[16px] font-semibold text-[#1F2937]">
                Edit Update Details
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[#374151]">Name</span>
                <input
                  type="text"
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="h-9 w-full rounded-[9px] border border-[#E7E6EB] px-3 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[#374151]">
                  Description
                </span>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-[9px] border border-[#E7E6EB] px-3 py-2 text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[#374151]">
                  File name (with extension)
                </span>
                <input
                  type="text"
                  value={editFileName}
                  onChange={(e) => setEditFileName(e.target.value)}
                  className="h-9 w-full rounded-[9px] border border-[#E7E6EB] px-3 font-mono text-[12.5px] text-[#1F2937] focus:border-[#6D28D9] focus:outline-none"
                />
              </label>

              <div className="rounded-[10px] border border-[#E7E6EB] bg-[#F8F7FC] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[12px] font-semibold text-[#1F2937]">
                      Replace HTML file (optional)
                    </p>
                    <p className="text-[11px] text-[#6B7280]">
                      {editHtmlContent !== null
                        ? 'New HTML file selected and ready to save.'
                        : 'Keep existing file or choose a replacement.'}
                    </p>
                  </div>
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept=".html,.htm,text/html"
                    className="hidden"
                    onChange={(e) => {
                      void handleEditReplaceFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => editFileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#DDD6FE] bg-white px-3 text-[11.5px] font-semibold text-[#5B21B6] hover:bg-[#F5F3FF] cursor-pointer"
                  >
                    <Upload size={13} />
                    <span>Choose File</span>
                  </button>
                </div>
              </div>

              {(editTarget.scheduledForUtc || getItemScheduleEntry(editTarget)) && (
                <label className="flex items-center gap-2 rounded-[10px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[12px] font-medium text-[#92400E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editClearSchedule}
                    onChange={(e) => setEditClearSchedule(e.target.checked)}
                    className="h-4 w-4 accent-[#D97706]"
                  />
                  <span>Remove current scheduled go-live time</span>
                </label>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#E7E6EB] px-5 py-3.5">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="h-9 rounded-[9px] border border-[#E7E6EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'edit'}
                onClick={() => void handleSaveEdit()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#6D28D9] px-4 text-[12.5px] font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'edit' && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Modal */}
      {scheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && busyAction === null) {
              setScheduleTarget(null);
            }
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[16px] border border-[#E7E6EB] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E7E6EB] px-5 py-4">
              <div>
                <h3 className="text-[16px] font-semibold text-[#1F2937]">
                  Schedule Go Live
                </h3>
                <p className="text-[12px] text-[#6B7280]">
                  {scheduleTarget.displayName || scheduleTarget.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <ScheduleFields value={scheduleDraft} onChange={setScheduleDraft} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E6EB] px-5 py-3.5">
              {scheduleTarget.scheduledForUtc ||
              getItemScheduleEntry(scheduleTarget) ? (
                <button
                  type="button"
                  disabled={busyAction === 'schedule'}
                  onClick={() => void handleCancelSchedule()}
                  className="h-9 rounded-[9px] border border-[#FECACA] bg-[#FEF2F2] px-3 text-[12px] font-semibold text-[#991B1B] hover:bg-[#FEE2E2] disabled:opacity-60 cursor-pointer"
                >
                  Remove Schedule
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  className="h-9 rounded-[9px] border border-[#E7E6EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'schedule'}
                  onClick={() => void handleSaveSchedule()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#6D28D9] px-4 text-[12.5px] font-semibold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                >
                  {busyAction === 'schedule' && (
                    <Loader2 size={14} className="animate-spin" />
                  )}
                  <span>Save Schedule</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Remove Confirmation Modal */}
      {removeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2937]/45 p-4 backdrop-blur-[1px]"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && busyAction === null) {
              setRemoveTarget(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#E7E6EB] bg-white p-5 shadow-2xl">
            <h3 className="text-[16px] font-semibold text-[#1F2937]">
              Remove this file?
            </h3>
            <p className="mt-1.5 text-[13px] text-[#6B7280]">
              This removes{' '}
              <strong>{removeTarget.displayName || removeTarget.fileName}</strong> from
              Updates. History stays recorded.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRemoveTarget(null)}
                className="h-9 rounded-[9px] border border-[#E7E6EB] bg-white px-3.5 text-[12.5px] font-semibold text-[#4B5563] hover:bg-[#F6F5FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyAction === 'remove'}
                onClick={() => void handleConfirmRemove()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-[#DC2626] px-4 text-[12.5px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {busyAction === 'remove' && (
                  <Loader2 size={14} className="animate-spin" />
                )}
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Preview Overlay: ONLY the page + ONE circular close button at top-right */}
      {previewTarget && (
        <div className="fixed inset-0 z-[200] bg-white">
          {previewLoading ? (
            <div className="h-full w-full bg-[#F6F5FA]" aria-hidden="true" />
          ) : (
            <iframe
              title={previewTarget.displayName || previewTarget.fileName}
              srcDoc={previewHtml}
              sandbox={SANDBOX_ATTR}
              referrerPolicy="no-referrer"
              className="h-full w-full border-0"
            />
          )}
          <button
            type="button"
            onClick={() => setPreviewTarget(null)}
            aria-label="Close preview"
            className="fixed top-4 right-4 z-[210] flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white/95 text-[#1F2937] shadow-lg backdrop-blur-sm transition-transform hover:scale-105 hover:bg-white cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>
      )}
    </div>
  );
};
