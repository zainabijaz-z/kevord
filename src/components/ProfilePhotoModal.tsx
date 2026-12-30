import React, {useEffect, useRef, useState} from 'react';
import {
  Camera,
  Check,
  Eye,
  Loader2,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type {ProfileBadge, UserProfile} from '../types';
import {
  PROFILE_BADGE_META,
  PROFILE_BADGE_OPTIONS,
  getStatusCircleMeta,
  resolveProfileBadge,
} from '../utils/profileBadge';
import {getSafeImageUrl} from '../utils/safeImageUrl';
import {uploadMediaFile} from '../services/storageService';
import {ImageCropModal} from './ImageCropModal';

interface ProfilePhotoModalProps {
  open: boolean;
  profile: UserProfile;
  onClose: () => void;
  onUpdateAvatar?: (avatarUrl: string) => Promise<void> | void;
  onUpdateBadge?: (badge: ProfileBadge) => Promise<void> | void;
}

const STATUS_SUBTITLES: Record<ProfileBadge, string> = {
  none: 'Default · Green',
  available: 'Open to work · Blue',
  hiring: 'Hiring · Golden',
};

const STATUS_RING_CLASSES: Record<ProfileBadge, string> = {
  none: 'ring-white/15',
  available: 'ring-[#3B82F6]',
  hiring: 'ring-[#F59E0B]',
};

async function imageUrlToFile(url: string, fallbackName = 'profile-photo.png'): Promise<File> {
  if (url.startsWith('data:')) {
    const [header, base64] = url.split(',');
    const mimeMatch = header.match(/data:([^;]+);/i);
    const mime = mimeMatch?.[1] || 'image/png';
    const binary = atob(base64 || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const ext = mime.split('/')[1]?.split('+')[0] || 'png';
    return new File([bytes], `profile-photo.${ext}`, {type: mime});
  }
  const response = await fetch(url, {mode: 'cors'});
  if (!response.ok) {
    throw new Error('Could not load current photo for editing.');
  }
  const blob = await response.blob();
  const mime = blob.type || 'image/png';
  const ext = mime.split('/')[1]?.split('+')[0] || 'png';
  return new File([blob], fallbackName.replace(/\.[^.]+$/, '') + `.${ext}`, {type: mime});
}

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({
  open,
  profile,
  onClose,
  onUpdateAvatar,
  onUpdateBadge,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusPopoverRef = useRef<HTMLDivElement>(null);
  const statusTriggerRef = useRef<HTMLButtonElement>(null);

  const [cropFile, setCropFile] = useState<File | null>(null);
  const [preparingEdit, setPreparingEdit] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [deletingAvatar, setDeletingAvatar] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const safeAvatarUrl = getSafeImageUrl(profile.avatarUrl);
  const hasPhoto = Boolean(safeAvatarUrl);
  const activeBadge = resolveProfileBadge(profile.badge, true);
  const activeStatusMeta = getStatusCircleMeta(activeBadge, profile.isOnline);
  const isBusy = preparingEdit || savingAvatar || deletingAvatar || savingStatus;

  useEffect(() => {
    if (!open) {
      setCropFile(null);
      setConfirmDelete(false);
      setStatusPickerOpen(false);
      setErrorMessage('');
      setPreparingEdit(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (cropFile || isBusy) return;
      if (statusPickerOpen) {
        setStatusPickerOpen(false);
        return;
      }
      if (confirmDelete) {
        setConfirmDelete(false);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, cropFile, isBusy, statusPickerOpen, confirmDelete, onClose]);

  useEffect(() => {
    if (!statusPickerOpen) return;
    const handleOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        statusPopoverRef.current?.contains(target) ||
        statusTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setStatusPickerOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [statusPickerOpen]);

  if (!open) return null;

  const triggerFilePick = () => {
    if (!onUpdateAvatar || isBusy) return;
    setErrorMessage('');
    setConfirmDelete(false);
    setStatusPickerOpen(false);
    fileInputRef.current?.click();
  };

  const commitAvatarUpload = async (file: File) => {
    if (!onUpdateAvatar) return;
    setSavingAvatar(true);
    setErrorMessage('');
    try {
      const uploadedUrl = await uploadMediaFile(file, 'avatars');
      await onUpdateAvatar(uploadedUrl);
      setCropFile(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to update profile photo.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Please choose an image file.');
      return;
    }
    setErrorMessage('');
    if (file.type === 'image/gif') {
      void commitAvatarUpload(file);
      return;
    }
    setCropFile(file);
  };

  const handleEditCurrentPhoto = async () => {
    if (!safeAvatarUrl || !onUpdateAvatar || isBusy) return;
    setPreparingEdit(true);
    setConfirmDelete(false);
    setStatusPickerOpen(false);
    setErrorMessage('');
    try {
      const currentFile = await imageUrlToFile(safeAvatarUrl);
      setCropFile(currentFile);
    } catch {
      setErrorMessage(
        'Could not load the current photo for cropping. Click Update to upload a new photo.'
      );
    } finally {
      setPreparingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!onUpdateAvatar || !hasPhoto || isBusy) return;
    setDeletingAvatar(true);
    setErrorMessage('');
    try {
      await onUpdateAvatar('');
      setConfirmDelete(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to delete profile photo.'
      );
    } finally {
      setDeletingAvatar(false);
    }
  };

  const handleSelectStatus = async (nextBadge: ProfileBadge) => {
    if (!onUpdateBadge || savingStatus) return;
    if (nextBadge === activeBadge) {
      setStatusPickerOpen(false);
      return;
    }
    setSavingStatus(true);
    setErrorMessage('');
    try {
      await onUpdateBadge(nextBadge);
      setStatusPickerOpen(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to update status.'
      );
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        onClick={() => {
          if (!isBusy && !cropFile) onClose();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Profile photo"
          onClick={(e) => e.stopPropagation()}
          className="relative flex w-full max-w-[744px] flex-col overflow-visible rounded-[12px] border border-white/10 bg-[#1B1F23] text-white shadow-2xl"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* Header */}
          <div className="flex items-center justify-between px-6 pt-5 pb-3">
            <h2 className="font-display text-[20px] font-semibold tracking-tight text-white">
              Profile photo
            </h2>
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              aria-label="Close profile photo"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#CBD5E1] transition-colors hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* Center Photo Stage */}
          <div className="flex min-h-[290px] sm:min-h-[320px] flex-col items-center justify-center px-6 py-4">
            <div className="relative inline-flex items-center justify-center">
              {hasPhoto ? (
                <div
                  className={`flex h-[228px] w-[228px] sm:h-[264px] sm:w-[264px] items-center justify-center overflow-hidden rounded-full bg-white ring-4 transition-all ${STATUS_RING_CLASSES[activeBadge]}`}
                >
                  <img
                    src={safeAvatarUrl}
                    alt={profile.fullName}
                    className="h-full w-full rounded-full object-cover"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={triggerFilePick}
                  disabled={!onUpdateAvatar || isBusy}
                  aria-label="Add profile photo"
                  className={`group relative flex h-[228px] w-[228px] sm:h-[264px] sm:w-[264px] flex-col items-center justify-center overflow-hidden rounded-full bg-[#2B3137] ring-4 transition-all hover:bg-[#343C44] disabled:cursor-default cursor-pointer ${STATUS_RING_CLASSES[activeBadge]}`}
                >
                  <span className="font-display text-[64px] font-semibold text-[#E2E8F0] transition-opacity group-hover:opacity-25">
                    {profile.initials}
                  </span>
                  {onUpdateAvatar && (
                    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/45 opacity-95 transition-opacity group-hover:bg-black/60">
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 text-white">
                        <Camera size={22} />
                      </span>
                      <span className="text-[13px] font-medium text-white">
                        Add photo
                      </span>
                    </span>
                  )}
                </button>
              )}

              {/* Live Status Indicator Dot */}
              <span
                title={activeStatusMeta.meaning}
                aria-label={activeStatusMeta.meaning}
                className={`absolute right-4 bottom-4 sm:right-5 sm:bottom-5 h-[32px] w-[32px] rounded-full border-[5px] border-[#1B1F23] shadow-sm transition-colors ${activeStatusMeta.dotClass}`}
              />
            </div>

            {errorMessage && (
              <p
                role="alert"
                className="mt-4 max-w-[440px] rounded-[8px] border border-red-400/30 bg-red-500/10 px-3.5 py-2 text-center text-[12.5px] text-red-200"
              >
                {errorMessage}
              </p>
            )}
          </div>

          {/* Visibility Pill Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-4">
            <span className="inline-flex h-[32px] items-center gap-1.5 rounded-full border border-white/25 bg-transparent px-3.5 text-[13px] font-medium text-[#E2E8F0]">
              <Eye size={14} className="text-[#CBD5E1]" />
              <span>Anyone</span>
            </span>

            {activeBadge !== 'none' && (
              <span className="inline-flex h-[28px] items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[12px] font-medium text-[#E2E8F0]">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 rounded-full ${activeStatusMeta.dotClass}`}
                />
                <span>{PROFILE_BADGE_META[activeBadge].label}</span>
              </span>
            )}
          </div>

          {/* Inline Delete Confirmation */}
          {confirmDelete && (
            <div className="mx-6 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-red-400/30 bg-red-500/10 px-4 py-2.5">
              <span className="text-[13px] text-red-100">
                Remove your profile photo?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deletingAvatar}
                  onClick={() => setConfirmDelete(false)}
                  className="h-[32px] rounded-full border border-white/20 px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingAvatar}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-full bg-[#DC2626] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
                >
                  {deletingAvatar && <Loader2 size={13} className="animate-spin" />}
                  <span>Delete</span>
                </button>
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center justify-between border-t border-white/10 px-4 sm:px-6 py-3">
            <div className="flex items-center gap-1 sm:gap-3">
              {/* Edit */}
              <button
                type="button"
                disabled={!hasPhoto || !onUpdateAvatar || isBusy}
                onClick={() => void handleEditCurrentPhoto()}
                className="flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-[8px] px-3 py-1.5 text-[#E2E8F0] transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {preparingEdit ? (
                  <Loader2 size={19} className="animate-spin" />
                ) : (
                  <Pencil size={19} />
                )}
                <span className="text-[12px] font-medium leading-none">Edit</span>
              </button>

              {/* Update / Add photo */}
              <button
                type="button"
                disabled={!onUpdateAvatar || isBusy}
                onClick={triggerFilePick}
                className="flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-[8px] px-3 py-1.5 text-[#E2E8F0] transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {savingAvatar ? (
                  <Loader2 size={19} className="animate-spin" />
                ) : (
                  <Camera size={19} />
                )}
                <span className="text-[12px] font-medium leading-none whitespace-nowrap">
                  {hasPhoto ? 'Update' : 'Add photo'}
                </span>
              </button>

              {/* Status (replaces Frames) */}
              {onUpdateBadge && (
                <div className="relative">
                  <button
                    ref={statusTriggerRef}
                    type="button"
                    disabled={savingStatus || preparingEdit || savingAvatar || deletingAvatar}
                    aria-haspopup="listbox"
                    aria-expanded={statusPickerOpen}
                    onClick={() => {
                      setConfirmDelete(false);
                      setErrorMessage('');
                      setStatusPickerOpen((prev) => !prev);
                    }}
                    className={`flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-[8px] px-3 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                      statusPickerOpen
                        ? 'bg-white/15 text-white'
                        : 'text-[#E2E8F0] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {savingStatus ? (
                      <Loader2 size={19} className="animate-spin" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-[19px] w-[19px] items-center justify-center"
                      >
                        <span
                          className={`h-[14px] w-[14px] rounded-full border-2 border-white/80 ${activeStatusMeta.dotClass}`}
                        />
                      </span>
                    )}
                    <span className="text-[12px] font-medium leading-none">
                      Status
                    </span>
                  </button>

                  {statusPickerOpen && (
                    <div
                      ref={statusPopoverRef}
                      role="listbox"
                      aria-label="Choose profile status"
                      className="absolute bottom-[calc(100%+12px)] left-0 sm:left-1/2 sm:-translate-x-1/2 z-20 w-[236px] rounded-[12px] border border-white/15 bg-[#23282D] p-1.5 shadow-2xl"
                    >
                      <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.04em] text-[#94A3B8]">
                        Select status
                      </p>
                      {PROFILE_BADGE_OPTIONS.map((optionKey) => {
                        const meta = PROFILE_BADGE_META[optionKey];
                        const isSelected = activeBadge === optionKey;
                        return (
                          <button
                            key={optionKey}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            disabled={savingStatus}
                            onClick={() => void handleSelectStatus(optionKey)}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors disabled:opacity-60 cursor-pointer ${
                              isSelected
                                ? 'bg-white/15 text-white'
                                : 'text-[#E2E8F0] hover:bg-white/10'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`h-3.5 w-3.5 shrink-0 rounded-full border border-white/40 ${meta.dotClass}`}
                              />
                              <span className="min-w-0">
                                <span className="block truncate text-[13px] font-semibold leading-tight">
                                  {meta.label}
                                </span>
                                <span className="block truncate text-[11px] leading-tight text-[#94A3B8]">
                                  {STATUS_SUBTITLES[optionKey]}
                                </span>
                              </span>
                            </span>
                            {isSelected && (
                              <Check size={15} className="shrink-0 text-white" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Delete */}
            <button
              type="button"
              disabled={!hasPhoto || !onUpdateAvatar || isBusy}
              onClick={() => {
                setStatusPickerOpen(false);
                setErrorMessage('');
                setConfirmDelete((prev) => !prev);
              }}
              className="flex min-w-[64px] flex-col items-center justify-center gap-1 rounded-[8px] px-3 py-1.5 text-[#E2E8F0] transition-colors hover:bg-red-500/15 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <Trash2 size={19} />
              <span className="text-[12px] font-medium leading-none">Delete</span>
            </button>
          </div>
        </div>
      </div>

      <ImageCropModal
        file={cropFile}
        shape="circle"
        aspect={1}
        maxOutputWidth={600}
        maxOutputHeight={600}
        title="Adjust profile photo"
        subtitle="Drag to reposition and zoom to fit your profile photo."
        saving={savingAvatar}
        onCancel={() => {
          if (!savingAvatar) setCropFile(null);
        }}
        onConfirm={(croppedFile) => void commitAvatarUpload(croppedFile)}
      />
    </>
  );
};
