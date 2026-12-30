import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface CropAspectPreset {
  id: string;
  label: string;
  dimensionsLabel: string;
  aspect: number;
  maxOutputWidth: number;
  maxOutputHeight: number;
}

export interface ImageCropModalProps {
  file: File | null;
  shape: 'circle' | 'rect';
  aspect: number; // width / height
  aspectPresets?: CropAspectPreset[];
  title?: string;
  subtitle?: string;
  maxOutputWidth?: number;
  maxOutputHeight?: number;
  saving?: boolean;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => void | Promise<void>;
}

interface ImageDims {
  width: number;
  height: number;
}

const DEFAULT_MAX_BYTES = 2.8 * 1024 * 1024;

function sampleCornerBgColor(img: HTMLImageElement): string {
  try {
    const sample = document.createElement('canvas');
    sample.width = 4;
    sample.height = 4;
    const ctx = sample.getContext('2d');
    if (!ctx) return '#FFFFFF';
    ctx.drawImage(img, 0, 0, 4, 4);
    const corners = [
      ctx.getImageData(0, 0, 1, 1).data,
      ctx.getImageData(3, 0, 1, 1).data,
      ctx.getImageData(0, 3, 1, 1).data,
      ctx.getImageData(3, 3, 1, 1).data,
    ];
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (const c of corners) {
      r += c[0];
      g += c[1];
      b += c[2];
      a += c[3];
    }
    const avgA = a / 4;
    if (avgA < 200) return 'transparent';
    return `rgb(${Math.round(r / 4)}, ${Math.round(g / 4)}, ${Math.round(b / 4)})`;
  } catch {
    return '#FFFFFF';
  }
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  file,
  shape,
  aspect,
  aspectPresets,
  title,
  subtitle,
  maxOutputWidth,
  maxOutputHeight,
  saving = false,
  onCancel,
  onConfirm,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    aspectPresets?.[0]?.id ?? ''
  );
  const activePreset = aspectPresets?.find((p) => p.id === selectedPresetId) ?? aspectPresets?.[0];
  const activeAspect = activePreset?.aspect ?? aspect;
  const activeMaxW = activePreset?.maxOutputWidth ?? maxOutputWidth;
  const activeMaxH = activePreset?.maxOutputHeight ?? maxOutputHeight;

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageDims, setImageDims] = useState<ImageDims | null>(null);
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{x: number; y: number}>({x: 0, y: 0});
  const [isDragging, setIsDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [frameSize, setFrameSize] = useState<{width: number; height: number}>({
    width: shape === 'circle' ? 280 : 480,
    height: shape === 'circle' ? 280 : Math.round(480 / activeAspect),
  });

  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const pointersRef = useRef<Map<number, {x: number; y: number}>>(new Map());
  const pinchStartRef = useRef<{dist: number; zoom: number} | null>(null);

  // Create/revoke object URL whenever file changes
  useEffect(() => {
    if (!file) {
      setImageUrl(null);
      setImageDims(null);
      setZoom(1);
      setOffset({x: 0, y: 0});
      setLoadError(false);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setImageDims(null);
    setZoom(1);
    setOffset({x: 0, y: 0});
    setLoadError(false);
    if (aspectPresets?.[0]) {
      setSelectedPresetId(aspectPresets[0].id);
    }
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Keep frame size responsive to viewport
  useEffect(() => {
    if (!file) return;
    const updateSize = () => {
      const el = stageRef.current;
      if (!el) return;
      const availW = Math.max(220, el.clientWidth - 24);
      const availH = Math.max(160, Math.min(360, window.innerHeight * 0.44));
      let width = availW;
      let height = width / activeAspect;
      if (height > availH) {
        height = availH;
        width = height * activeAspect;
      }
      if (shape === 'circle') {
        const size = Math.min(width, height, 300);
        setFrameSize({width: Math.round(size), height: Math.round(size)});
      } else {
        setFrameSize({width: Math.round(width), height: Math.round(height)});
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [file, activeAspect, shape]);

  // Escape to close
  useEffect(() => {
    if (!file) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !processing) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [file, onCancel, processing, saving]);

  const coverScale = imageDims
    ? Math.max(
        frameSize.width / imageDims.width,
        frameSize.height / imageDims.height
      )
    : 1;
  const containScale = imageDims
    ? Math.min(
        frameSize.width / imageDims.width,
        frameSize.height / imageDims.height
      )
    : 1;
  const minZoom = imageDims
    ? Math.max(0.2, Math.min(1, containScale / coverScale))
    : 1;
  const maxZoom = 4;

  const clampOffset = useCallback(
    (nextX: number, nextY: number, z: number) => {
      if (!imageDims) return {x: 0, y: 0};
      const dispW = imageDims.width * coverScale * z;
      const dispH = imageDims.height * coverScale * z;
      // Allow moving freely up to half the difference when larger than frame, or centering cleanly inside when smaller
      const maxX = Math.max(0, Math.abs(dispW - frameSize.width) / 2);
      const maxY = Math.max(0, Math.abs(dispH - frameSize.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, nextX)),
        y: Math.max(-maxY, Math.min(maxY, nextY)),
      };
    },
    [coverScale, frameSize.height, frameSize.width, imageDims]
  );

  const applyZoom = useCallback(
    (rawZoom: number) => {
      const clamped = Math.max(minZoom, Math.min(maxZoom, rawZoom));
      setZoom(clamped);
      setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
    },
    [clampOffset, minZoom]
  );

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!img.naturalWidth || !img.naturalHeight) {
      setLoadError(true);
      return;
    }
    setImageDims({width: img.naturalWidth, height: img.naturalHeight});
    setBgColor(sampleCornerBgColor(img));
    setZoom(1);
    setOffset({x: 0, y: 0});
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imageDims) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = {dist, zoom};
      dragStartRef.current = null;
      return;
    }

    setIsDragging(true);
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: offset.x,
      startOffsetY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, {x: e.clientX, y: e.clientY});

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchStartRef.current.dist > 10) {
        const nextZoom =
          pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist);
        applyZoom(nextZoom);
      }
      return;
    }

    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setOffset(clampOffset(drag.startOffsetX + dx, drag.startOffsetY + dy, zoom));
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (dragStartRef.current?.pointerId === e.pointerId) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!imageDims) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    applyZoom(zoom * factor);
  };

  const handleConfirm = async () => {
    if (!file || !imageDims || !imgRef.current || processing || saving) return;
    setProcessing(true);
    try {
      const defaultMaxW = shape === 'circle' ? 1024 : 1920;
      const outW = Math.min(activeMaxW ?? defaultMaxW, 2400);
      const outH =
        activeMaxW && activeMaxH
          ? activeMaxH
          : Math.min(
              activeMaxH ?? Math.round(outW / activeAspect),
              Math.round(outW / activeAspect)
            );

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize image canvas.');

      const wantsAlpha =
        file.type === 'image/png' ||
        file.type === 'image/webp' ||
        bgColor === 'transparent';

      if (bgColor !== 'transparent') {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, outW, outH);
      } else {
        ctx.clearRect(0, 0, outW, outH);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Map preview frame coordinates cleanly to full-HD output canvas
      const ratioX = outW / frameSize.width;
      const ratioY = outH / frameSize.height;
      const dispW = imageDims.width * coverScale * zoom * ratioX;
      const dispH = imageDims.height * coverScale * zoom * ratioY;
      const drawX = outW / 2 + offset.x * ratioX - dispW / 2;
      const drawY = outH / 2 + offset.y * ratioY - dispH / 2;

      ctx.drawImage(imgRef.current, drawX, drawY, dispW, dispH);

      const toBlob = (type: string, quality?: number) =>
        new Promise<Blob | null>((resolve) =>
          canvas.toBlob((blob) => resolve(blob), type, quality)
        );

      let outType = wantsAlpha ? 'image/png' : 'image/jpeg';
      let blob = await toBlob(outType, outType === 'image/jpeg' ? 0.94 : undefined);

      // Keep output comfortably under upload limits
      if (blob && blob.size > DEFAULT_MAX_BYTES && outType === 'image/png') {
        outType = 'image/webp';
        blob = await toBlob('image/webp', 0.92);
      }
      if (blob && blob.size > DEFAULT_MAX_BYTES) {
        outType = 'image/jpeg';
        blob = await toBlob('image/jpeg', 0.88);
      }
      if (!blob) throw new Error('Failed to crop image.');

      const ext =
        outType === 'image/png'
          ? 'png'
          : outType === 'image/webp'
            ? 'webp'
            : 'jpg';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
      const croppedFile = new File([blob], `${baseName}.${ext}`, {
        type: outType,
        lastModified: Date.now(),
      });

      await onConfirm(croppedFile);
    } catch {
      setLoadError(true);
    } finally {
      setProcessing(false);
    }
  };

  if (!file) return null;

  const isBusy = saving || processing;
  const dispW = imageDims ? imageDims.width * coverScale * zoom : 0;
  const dispH = imageDims ? imageDims.height * coverScale * zoom : 0;
  const zoomPercent = Math.round(zoom * 100);
  const canZoomOut = minZoom < 0.99;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || (shape === 'circle' ? 'Adjust profile photo' : 'Adjust banner')}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1F2937]/60 p-4 backdrop-blur-[2px]"
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <div
        className="flex w-full max-w-[620px] flex-col overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#1F2937]">
              {title || (shape === 'circle' ? 'Adjust profile photo' : 'Adjust banner')}
            </h2>
            <p className="mt-0.5 text-[12px] text-[#6B7280]">
              {subtitle || 'Drag to reposition. Scroll or use the slider to zoom in or out.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Close image editor"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#1F2937] disabled:opacity-50 cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* Interactive Stage */}
        <div
          ref={stageRef}
          className="relative flex min-h-[240px] w-full flex-col items-center justify-center overflow-hidden bg-[#181622] px-4 py-6 select-none"
        >
          {loadError ? (
            <div className="rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] font-medium text-[#B91C1C]">
              Could not load this image. Please choose a different file.
            </div>
          ) : (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              onWheel={handleWheel}
              style={{
                width: frameSize.width,
                height: frameSize.height,
                backgroundColor: bgColor === 'transparent' ? '#F1F5F9' : bgColor,
                touchAction: 'none',
              }}
              className={`relative overflow-hidden border-2 border-white/90 shadow-[0_0_0_9999px_rgba(17,15,28,0.52)] ${
                shape === 'circle' ? 'rounded-full' : 'rounded-[12px]'
              } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            >
              {imageUrl && (
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt="Crop preview"
                  draggable={false}
                  onLoad={handleImageLoad}
                  onError={() => setLoadError(true)}
                  style={{
                    width: dispW || '100%',
                    height: dispH || '100%',
                    left: '50%',
                    top: '50%',
                    transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                  }}
                  className="pointer-events-none absolute max-w-none select-none"
                />
              )}

              {/* Subtle framing grid shown while dragging */}
              {isDragging && (
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Controls */}
        <div className="space-y-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4">
          {aspectPresets && aspectPresets.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {aspectPresets.map((preset) => {
                const active = activePreset?.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setSelectedPresetId(preset.id);
                      setZoom(1);
                      setOffset({x: 0, y: 0});
                    }}
                    className={`flex flex-col items-center justify-center rounded-[10px] border px-2 py-2 text-center transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'border-[#0F172A] bg-[#0F172A] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <span className="text-[12px] font-semibold leading-tight">
                      {preset.label}
                    </span>
                    <span
                      className={`mt-0.5 text-[10.5px] leading-tight tabular-nums ${
                        active ? 'text-white/80' : 'text-[#64748B]'
                      }`}
                    >
                      {preset.dimensionsLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!imageDims || isBusy}
              onClick={() => applyZoom(zoom - 0.15)}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:opacity-45 cursor-pointer"
            >
              <ZoomOut size={15} />
            </button>

            <input
              type="range"
              min={minZoom}
              max={maxZoom}
              step={0.01}
              value={zoom}
              disabled={!imageDims || isBusy}
              onChange={(e) => applyZoom(Number(e.target.value))}
              aria-label="Zoom level"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-[#E2E8F0] accent-[#0F172A]"
            />

            <button
              type="button"
              disabled={!imageDims || isBusy}
              onClick={() => applyZoom(zoom + 0.15)}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#E2E8F0] bg-white text-[#0F172A] transition-colors hover:bg-[#F1F5F9] disabled:opacity-45 cursor-pointer"
            >
              <ZoomIn size={15} />
            </button>

            <span className="w-[46px] shrink-0 text-right text-[12px] font-semibold tabular-nums text-[#4B5563]">
              {zoomPercent}%
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {canZoomOut && (
                <button
                  type="button"
                  disabled={!imageDims || isBusy}
                  onClick={() => {
                    setZoom(minZoom);
                    setOffset({x: 0, y: 0});
                  }}
                  className={`inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-45 cursor-pointer ${
                    Math.abs(zoom - minZoom) < 0.02
                      ? 'border-[#0F172A] bg-[#F1F5F9] text-[#0F172A]'
                      : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <Minimize2 size={13} />
                  <span>Fit whole</span>
                </button>
              )}
              <button
                type="button"
                disabled={!imageDims || isBusy}
                onClick={() => {
                  setZoom(1);
                  setOffset({x: 0, y: 0});
                }}
                className={`inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-45 cursor-pointer ${
                  Math.abs(zoom - 1) < 0.02
                    ? 'border-[#0F172A] bg-[#F1F5F9] text-[#0F172A]'
                    : 'border-[#E2E8F0] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                }`}
              >
                <Maximize2 size={13} />
                <span>Fill</span>
              </button>
              <button
                type="button"
                disabled={!imageDims || isBusy}
                onClick={() => {
                  setZoom(1);
                  setOffset({x: 0, y: 0});
                }}
                className="inline-flex h-[32px] items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#4B5563] transition-colors hover:bg-[#F3F4F6] disabled:opacity-45 cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={onCancel}
                className="inline-flex h-[36px] items-center justify-center rounded-[10px] border border-[#E2E8F0] bg-white px-4 text-[13px] font-semibold text-[#4B5563] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!imageDims || isBusy || loadError}
                onClick={() => void handleConfirm()}
                className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] bg-[#0F172A] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1E293B] disabled:opacity-50 cursor-pointer"
              >
                <Check size={15} />
                <span>{isBusy ? 'Saving...' : 'Apply'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
