import React, {useMemo, useState} from 'react';
import {
  Bookmark,
  CheckCircle2,
  FolderKanban,
  Loader2,
  Mail,
  Plus,
  Users,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  updateEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';

interface CollaborationViewProps {
  mode:
    | 'collab_my_projects'
    | 'collab_explore'
    | 'collab_my_collabs'
    | 'collab_workspace'
    | 'collab_invitations';
  profile: UserProfile;
  projects: EcosystemRecord[];
  invitations: EcosystemRecord[];
  tasks: EcosystemRecord[];
  savedIds: Set<string>;
  loading?: boolean;
  onNavigate: (tab: NavTab) => void;
  onProjectsChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onInvitationsChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onTasksChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onToggleSave: (item: {
    targetId: string;
    targetType: string;
    title: string;
    subtitle: string;
    routeTab: NavTab;
  }) => void;
  onNotify?: (message: string) => void;
}

export const CollaborationView: React.FC<CollaborationViewProps> = ({
  mode,
  profile,
  projects,
  invitations,
  tasks,
  savedIds,
  loading = false,
  onNavigate,
  onProjectsChange,
  onInvitationsChange,
  onTasksChange,
  onToggleSave,
  onNotify,
}) => {
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectDesc, setProjectDesc] = useState('');
  const [projectSkills, setProjectSkills] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskOwner, setNewTaskOwner] = useState('');

  const userId = profile.id || 'demo-self';

  const myProjects = useMemo(
    () => projects.filter((p) => p.ownerId === userId),
    [projects, userId]
  );

  const myCollabs = useMemo(
    () =>
      projects.filter((p) => {
        if (p.ownerId === userId) return true;
        const members = Array.isArray(p.payload?.memberIds)
          ? (p.payload.memberIds as string[])
          : [];
        return members.includes(userId);
      }),
    [projects, userId]
  );

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectTitle.trim() || !projectDesc.trim()) return;
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('collab_project', {
        title: projectTitle.trim(),
        status: 'open',
        payload: {
          leadName: profile.fullName || 'KEVORD Member',
          description: projectDesc.trim(),
          skills: projectSkills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          memberIds: [userId],
          memberCount: 1,
        },
      });
      onProjectsChange((prev) => [record, ...prev]);
      setProjectTitle('');
      setProjectDesc('');
      setProjectSkills('');
      setShowCreateProject(false);
      onNotify?.('Collaboration project created.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to create project.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestJoin = async (project: EcosystemRecord) => {
    try {
      const members = Array.isArray(project.payload?.memberIds)
        ? [...(project.payload.memberIds as string[])]
        : [];
      if (!members.includes(userId)) {
        members.push(userId);
      }
      const updated = await updateEcosystemRecord('collab_project', project.id, {
        payload: {
          ...project.payload,
          memberIds: members,
          memberCount: members.length,
        },
      });
      onProjectsChange((prev) =>
        prev.map((p) => (p.id === project.id ? updated : p))
      );
      onNotify?.(`Joined ${project.title}.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not join project.');
    }
  };

  const handleInvitationAction = async (
    inv: EcosystemRecord,
    status: 'accepted' | 'declined'
  ) => {
    try {
      const updated = await updateEcosystemRecord('collab_invitation', inv.id, {
        status,
      });
      onInvitationsChange((prev) =>
        prev.map((i) => (i.id === inv.id ? updated : i))
      );
      onNotify?.(
        status === 'accepted'
          ? `Accepted invitation to ${inv.title}.`
          : 'Invitation declined.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      const task = await createEcosystemRecord('collab_task', {
        title: newTaskTitle.trim(),
        status: 'todo',
        payload: {
          assignee: newTaskOwner.trim() || profile.fullName || 'Unassigned',
          projectTitle: projects[0]?.title || 'Team Workspace',
        },
      });
      onTasksChange((prev) => [task, ...prev]);
      setNewTaskTitle('');
      setNewTaskOwner('');
      onNotify?.('Task added to workspace.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not add task.');
    }
  };

  const handleMoveTask = async (
    task: EcosystemRecord,
    nextStatus: 'todo' | 'in_progress' | 'done'
  ) => {
    try {
      const updated = await updateEcosystemRecord('collab_task', task.id, {
        status: nextStatus,
      });
      onTasksChange((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not move task.');
    }
  };

  const tabs: {id: NavTab; label: string}[] = [
    {id: 'collab_my_projects', label: 'My Projects'},
    {id: 'collab_explore', label: 'Explore Projects'},
    {id: 'collab_my_collabs', label: 'My Collaborations'},
    {id: 'collab_workspace', label: 'Team Workspace'},
    {id: 'collab_invitations', label: 'Invitations'},
  ];

  const renderProjectCard = (p: EcosystemRecord) => {
    const members = Array.isArray(p.payload?.memberIds)
      ? (p.payload.memberIds as string[])
      : [];
    const isMember = p.ownerId === userId || members.includes(userId);
    const saved = savedIds.has(p.id);
    const skills = Array.isArray(p.payload?.skills)
      ? (p.payload.skills as string[])
      : [];
    return (
      <div
        key={p.id}
        className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase tracking-wide">
              <FolderKanban size={12} />
              {p.status === 'open' ? 'Open for Collaborators' : 'Active'}
            </span>
            <button
              type="button"
              onClick={() =>
                onToggleSave({
                  targetId: p.id,
                  targetType: 'Project',
                  title: p.title,
                  subtitle: String(p.payload?.leadName ?? 'Collaboration'),
                  routeTab: 'collab_explore',
                })
              }
              className={`rounded-md p-1.5 cursor-pointer ${
                saved
                  ? 'text-[#1E3A8A] bg-[#EFF6FF]'
                  : 'text-[#64748B] hover:bg-[#F1F5F9]'
              }`}
            >
              <Bookmark size={15} className={saved ? 'fill-current' : ''} />
            </button>
          </div>
          <h3 className="mt-2 font-display text-[16px] font-semibold text-[#0F172A]">
            {p.title}
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569]">
            {String(p.payload?.description ?? '')}
          </p>
          {skills.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <span
                  key={s}
                  className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11.5px] font-medium text-[#334155]"
                >
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#F1F5F9] pt-3">
          <div className="flex items-center gap-1.5 text-[12px] text-[#64748B]">
            <Users size={13} />
            <span className="tabular-nums">
              {Number(p.payload?.memberCount ?? Math.max(1, members.length))} members
            </span>
          </div>
          {isMember ? (
            <button
              type="button"
              onClick={() => onNavigate('collab_workspace')}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <CheckCircle2 size={13} className="text-[#166534]" />
              <span>Open Workspace</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleRequestJoin(p)}
              className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
            >
              Join Project
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
              Collaboration
            </h1>
            <p className="mt-1 text-[13.5px] text-[#64748B]">
              Coordinate cross-functional projects, manage team workspaces, and respond to invitations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateProject((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
          >
            <Plus size={15} />
            <span>New Project</span>
          </button>
        </div>

        <div className="mt-4 flex gap-1 overflow-x-auto border-t border-[#F1F5F9] pt-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onNavigate(t.id)}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap ${
                t.id === mode
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {showCreateProject && (
        <form
          onSubmit={handleCreateProject}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Launch Collaboration Project
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateProject(false)}
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <input
            type="text"
            required
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="Project name"
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
          />
          <textarea
            required
            rows={3}
            value={projectDesc}
            onChange={(e) => setProjectDesc(e.target.value)}
            placeholder="What are you building and what collaborators do you need?"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
          />
          <input
            type="text"
            value={projectSkills}
            onChange={(e) => setProjectSkills(e.target.value)}
            placeholder="Skills (comma-separated, e.g. React, Rust, Product Design)"
            className="h-9 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
          />
          <div className="flex justify-end">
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

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
          Loading collaboration data...
        </div>
      ) : mode === 'collab_my_projects' ? (
        myProjects.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
            <p className="font-display text-[15px] font-semibold text-[#0F172A]">
              No owned projects yet
            </p>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Create a project to recruit collaborators and manage workspace tasks.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {myProjects.map(renderProjectCard)}
          </div>
        )
      ) : mode === 'collab_explore' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map(renderProjectCard)}
        </div>
      ) : mode === 'collab_my_collabs' ? (
        myCollabs.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center text-[13.5px] text-[#64748B]">
            Join an open project from Explore Projects to collaborate with a team.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {myCollabs.map(renderProjectCard)}
          </div>
        )
      ) : mode === 'collab_workspace' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateTask}
            className="flex flex-col gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:flex-row"
          >
            <input
              type="text"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="Add a team task or milestone..."
              className="h-9 flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <input
              type="text"
              value={newTaskOwner}
              onChange={(e) => setNewTaskOwner(e.target.value)}
              placeholder="Assignee"
              className="h-9 sm:w-44 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <button
              type="submit"
              className="h-9 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
            >
              Add Task
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-3">
            {(['todo', 'in_progress', 'done'] as const).map((col) => {
              const colLabel =
                col === 'todo'
                  ? 'To Do'
                  : col === 'in_progress'
                  ? 'In Progress'
                  : 'Done';
              const colTasks = tasks.filter((t) => t.status === col);
              return (
                <div
                  key={col}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span className="text-[12.5px] font-semibold text-[#0F172A]">
                      {colLabel}
                    </span>
                    <span className="text-[11.5px] font-medium text-[#64748B] tabular-nums">
                      {colTasks.length}
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {colTasks.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#CBD5E1] py-6 text-center text-[12px] text-[#94A3B8]">
                        Empty
                      </div>
                    ) : (
                      colTasks.map((task) => (
                        <div
                          key={task.id}
                          className="rounded-xl border border-[#E2E8F0] bg-white p-3"
                        >
                          <div className="text-[13px] font-medium text-[#0F172A]">
                            {task.title}
                          </div>
                          <div className="mt-1 text-[11.5px] text-[#64748B]">
                            {String(task.payload?.assignee ?? 'Unassigned')}
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {col !== 'todo' && (
                              <button
                                type="button"
                                onClick={() => void handleMoveTask(task, 'todo')}
                                className="rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[11px] text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                To Do
                              </button>
                            )}
                            {col !== 'in_progress' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleMoveTask(task, 'in_progress')
                                }
                                className="rounded-md border border-[#E2E8F0] px-2 py-0.5 text-[11px] text-[#1E3A8A] hover:bg-[#EFF6FF] cursor-pointer"
                              >
                                In Progress
                              </button>
                            )}
                            {col !== 'done' && (
                              <button
                                type="button"
                                onClick={() => void handleMoveTask(task, 'done')}
                                className="rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] text-[#166534] hover:bg-[#DCFCE7] cursor-pointer"
                              >
                                Done
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : invitations.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
          <Mail size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2 font-display text-[15px] font-semibold text-[#0F172A]">
            No invitations yet
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
          {invitations.map((inv) => {
            const pending = inv.status === 'pending';
            return (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
              >
                <div>
                  <div className="text-[11.5px] font-semibold text-[#1E3A8A] uppercase">
                    Project Invitation
                  </div>
                  <div className="mt-0.5 text-[14.5px] font-semibold text-[#0F172A]">
                    {inv.title}
                  </div>
                  <div className="text-[12.5px] text-[#64748B]">
                    Invited by {String(inv.payload?.invitedBy ?? 'Team Lead')} as{' '}
                    {String(inv.payload?.role ?? 'Collaborator')}
                  </div>
                </div>
                {pending ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInvitationAction(inv, 'accepted')}
                      className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleInvitationAction(inv, 'declined')}
                      className="h-8 rounded-lg border border-[#E2E8F0] px-3 text-[12.5px] font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                ) : (
                  <span
                    className={`rounded-md px-2 py-1 text-[11.5px] font-semibold capitalize ${
                      inv.status === 'accepted'
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {inv.status}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
