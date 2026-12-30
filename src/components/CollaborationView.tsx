import React, {useMemo, useState} from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clock,
  FolderKanban,
  Loader2,
  MessageCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  deleteEcosystemRecord,
  updateEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';
import {ConfirmDialog} from './ConfirmDialog';

interface CollaborationViewProps {
  mode?:
    | 'collab_my_projects'
    | 'collab_explore'
    | 'collab_my_collabs'
    | 'collab_workspace'
    | 'collab_invitations';
  profile: UserProfile;
  projects: EcosystemRecord[];
  invitations?: EcosystemRecord[];
  tasks?: EcosystemRecord[];
  savedIds: Set<string>;
  loading?: boolean;
  onNavigate: (tab: NavTab) => void;
  onProjectsChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onInvitationsChange?: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onTasksChange?: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onToggleSave: (item: {
    targetId: string;
    targetType: string;
    title: string;
    subtitle: string;
    routeTab: NavTab;
  }) => void;
  onContactLeader?: (project: EcosystemRecord) => void;
  onNotify?: (message: string) => void;
}

function getMemberStats(project: EcosystemRecord, ownerId: string) {
  const memberIds = Array.isArray(project.payload?.memberIds)
    ? (project.payload.memberIds as string[]).filter((x) => typeof x === 'string')
    : [];
  const rawCount = Number(
    project.payload?.memberCount ??
      project.payload?.membersCount ??
      Math.max(1, memberIds.length)
  );
  const currentCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 1;
  const rawRequired = Number(project.payload?.requiredMembers);
  const requiredMembers =
    Number.isFinite(rawRequired) && rawRequired >= 1
      ? Math.floor(rawRequired)
      : Math.max(currentCount, 5);
  const isOwner = project.ownerId === ownerId;
  const isMember = isOwner || memberIds.includes(ownerId);
  const isFull = currentCount >= requiredMembers;
  return {memberIds, currentCount, requiredMembers, isOwner, isMember, isFull};
}

export const CollaborationView: React.FC<CollaborationViewProps> = ({
  profile,
  projects,
  savedIds,
  loading = false,
  onProjectsChange,
  onToggleSave,
  onContactLeader,
  onNotify,
}) => {
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [requiredMembers, setRequiredMembers] = useState('2');
  const [duration, setDuration] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingDeleteProject, setPendingDeleteProject] =
    useState<EcosystemRecord | null>(null);

  const userId = profile.id || 'demo-self';

  const safeProjects = useMemo(
    () =>
      Array.isArray(projects)
        ? projects.filter((p): p is EcosystemRecord => Boolean(p && p.id))
        : [],
    [projects]
  );

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = projectTitle.trim();
    const cleanDesc = projectDesc.trim();
    const cleanDuration = duration.trim();
    const parsedMembers = Math.floor(Number(requiredMembers));

    if (!cleanTitle) {
      setFormError('Please enter a project name.');
      return;
    }
    if (!cleanDesc) {
      setFormError('Please enter a project description.');
      return;
    }
    if (!Number.isFinite(parsedMembers) || parsedMembers < 1 || parsedMembers > 500) {
      setFormError('Please enter how many members are required (between 1 and 500).');
      return;
    }
    if (!cleanDuration) {
      setFormError('Please enter the project duration (e.g. 4 weeks, 2 months).');
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('collab_project', {
        title: cleanTitle,
        status: 'open',
        payload: {
          leadName: profile.fullName || 'KEVORD Member',
          description: cleanDesc,
          requiredMembers: parsedMembers,
          duration: cleanDuration,
          memberIds: [userId],
          memberCount: 1,
        },
      });
      onProjectsChange((prev) => [record, ...prev.filter((p) => p && p.id)]);
      setProjectTitle('');
      setProjectDesc('');
      setRequiredMembers('2');
      setDuration('');
      setFormError('');
      setShowCreateProject(false);
      onNotify?.('Collaboration project created.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create project.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinProject = async (project: EcosystemRecord) => {
    const {memberIds, currentCount, requiredMembers: reqCount, isFull, isMember} =
      getMemberStats(project, userId);
    if (isMember) return;
    if (isFull) {
      onNotify?.('This project already has all required members.');
      return;
    }
    try {
      const nextMembers = memberIds.includes(userId)
        ? memberIds
        : [...memberIds, userId];
      const nextCount = Math.min(reqCount, Math.max(currentCount + 1, nextMembers.length));
      const updated = await updateEcosystemRecord('collab_project', project.id, {
        status: nextCount >= reqCount ? 'full' : 'open',
        payload: {
          ...project.payload,
          memberIds: nextMembers,
          memberCount: nextCount,
        },
      });
      onProjectsChange((prev) =>
        prev.map((p) => (p && p.id === project.id ? updated : p))
      );
      onNotify?.(`Joined ${project.title}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not join project.');
    }
  };

  const handleConfirmDeleteProject = async () => {
    if (!pendingDeleteProject) return;
    const target = pendingDeleteProject;
    setPendingDeleteProject(null);
    try {
      await deleteEcosystemRecord('collab_project', target.id);
      onProjectsChange((prev) => prev.filter((p) => p && p.id !== target.id));
      onNotify?.(`Deleted "${target.title}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete project.');
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5 pb-24">

      {/* Create Collaboration Project Form */}
      {showCreateProject && (
        <form
          onSubmit={handleCreateProject}
          noValidate
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
              Create Collaboration Project
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCreateProject(false);
                setFormError('');
              }}
              aria-label="Close create project form"
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="collab-project-name"
              className="block text-[12.5px] font-semibold text-[#334155]"
            >
              Project name <span className="text-[#DC2626]">*</span>
            </label>
            <input
              id="collab-project-name"
              type="text"
              required
              maxLength={120}
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="e.g. OpenPass Credential Toolkit"
              className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="collab-project-desc"
              className="block text-[12.5px] font-semibold text-[#334155]"
            >
              Description <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              id="collab-project-desc"
              required
              rows={3}
              maxLength={1000}
              value={projectDesc}
              onChange={(e) => setProjectDesc(e.target.value)}
              placeholder="Describe what you are building and what collaborators will work on..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="collab-members-required"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Members required <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="collab-members-required"
                type="number"
                required
                min={1}
                max={500}
                value={requiredMembers}
                onChange={(e) => setRequiredMembers(e.target.value)}
                placeholder="e.g. 4"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] tabular-nums outline-none focus:border-[#0F172A] focus:bg-white"
              />
              <p className="text-[11.5px] text-[#64748B]">
                How many members are needed to complete this project.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="collab-project-duration"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Duration <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="collab-project-duration"
                type="text"
                required
                maxLength={80}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 4 weeks, 2 months"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
              <p className="text-[11.5px] text-[#64748B]">
                Estimated time to complete this collaboration project.
              </p>
            </div>
          </div>

          {formError && (
            <p className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12.5px] font-medium text-[#DC2626]">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowCreateProject(false);
                setFormError('');
              }}
              className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              <span>Create Project</span>
            </button>
          </div>
        </form>
      )}

      {/* Projects Grid */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
          Loading collaboration projects...
        </div>
      ) : safeProjects.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center px-6">
          <FolderKanban size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2.5 font-display text-[15px] font-semibold text-[#0F172A]">
            No collaboration projects yet
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Start a project by adding a name, description, required members, and duration.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateProject(true)}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
          >
            <Plus size={15} />
            <span>New Project</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {safeProjects.map((p) => {
            const {currentCount, requiredMembers: reqCount, isOwner, isMember, isFull} =
              getMemberStats(p, userId);
            const saved = savedIds.has(p.id);
            const projectDuration =
              typeof p.payload?.duration === 'string' && p.payload.duration.trim()
                ? p.payload.duration.trim()
                : typeof p.payload?.stage === 'string' && p.payload.stage.trim()
                  ? p.payload.stage.trim()
                  : 'Flexible';
            const fillPercent = Math.min(
              100,
              Math.round((currentCount / Math.max(1, reqCount)) * 100)
            );
            const leadName = String(p.payload?.leadName ?? 'KEVORD Member');

            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide ${
                        isFull ? 'text-[#64748B]' : 'text-[#1E3A8A]'
                      }`}
                    >
                      <FolderKanban size={12} />
                      {isFull ? 'Team Full' : 'Open for Collaborators'}
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSave({
                            targetId: p.id,
                            targetType: 'Project',
                            title: p.title,
                            subtitle: leadName,
                            routeTab: 'collab_explore',
                          })
                        }
                        aria-label={saved ? 'Remove bookmark' : 'Save project'}
                        className={`rounded-md p-1.5 cursor-pointer ${
                          saved
                            ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                            : 'text-[#64748B] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <Bookmark size={15} className={saved ? 'fill-current' : ''} />
                      </button>
                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteProject(p)}
                          aria-label={`Delete ${p.title}`}
                          title="Delete project"
                          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-2 font-display text-[16.5px] font-semibold text-[#0F172A]">
                    {p.title}
                  </h3>
                  <p className="mt-0.5 text-[12px] font-medium text-[#64748B]">
                    Led by {leadName}
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#475569] whitespace-pre-wrap">
                    {String(p.payload?.description ?? '')}
                  </p>

                  {/* Members progress bar */}
                  <div className="mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[12px] text-[#475569]">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Users size={13} className="text-[#0F172A]" />
                        <span className="tabular-nums">
                          {currentCount} / {reqCount} members required
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#64748B]">
                        <Clock size={12.5} />
                        <span>{projectDuration}</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
                      <div
                        className="h-full rounded-full bg-[#0F172A] transition-all duration-300"
                        style={{width: `${fillPercent}%`}}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end border-t border-[#F1F5F9] pt-3">
                  {isOwner ? (
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A]">
                      <CheckCircle2 size={13} className="text-[#166534]" />
                      <span>Your Project</span>
                    </span>
                  ) : isMember ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 text-[12.5px] font-medium text-[#166534]">
                        <CheckCircle2 size={13} />
                        <span>Joined</span>
                      </span>
                      {onContactLeader && (
                        <button
                          type="button"
                          onClick={() => onContactLeader(p)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
                        >
                          <MessageCircle size={13} />
                          <span>Contact with leader</span>
                        </button>
                      )}
                    </div>
                  ) : isFull ? (
                    <button
                      type="button"
                      disabled
                      className="h-8 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] px-3 text-[12.5px] font-medium text-[#64748B] cursor-not-allowed"
                    >
                      Team Full
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleJoinProject(p)}
                      className="h-8 rounded-lg bg-[#0F172A] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      Join Project
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteProject)}
        title="Delete collaboration project?"
        message={
          pendingDeleteProject
            ? `Are you sure you want to permanently delete "${pendingDeleteProject.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Confirm delete"
        onCancel={() => setPendingDeleteProject(null)}
        onConfirm={() => void handleConfirmDeleteProject()}
      />
      {/* Floating + button in bottom-right corner */}
      <button
        type="button"
        onClick={() => {
          setShowCreateProject(true);
          setFormError('');
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        aria-label="New collaboration project"
        title="New Project"
        className="fixed right-6 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-xl transition-transform hover:scale-105 hover:bg-[#1E293B] cursor-pointer"
      >
        <Plus size={24} />
      </button>
    </div>
  );
};
