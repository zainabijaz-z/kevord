import React, {useMemo, useState} from 'react';
import {
  Award,
  Bookmark,
  Check,
  Clock,
  FolderGit2,
  Loader2,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  deleteEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';
import {ConfirmDialog} from './ConfirmDialog';

interface LinkedCertificate {
  id: string;
  title: string;
  issuer?: string;
  date?: string;
}

interface LinkedProject {
  id: string;
  title: string;
  period?: string;
  stack?: string[];
}

interface MarketplaceViewProps {
  mode:
    | 'marketplace_freelance'
    | 'marketplace_services'
    | 'marketplace_listings'
    | 'marketplace_orders';
  profile: UserProfile;
  services: EcosystemRecord[];
  freelanceProjects?: EcosystemRecord[];
  orders?: EcosystemRecord[];
  savedIds: Set<string>;
  loading?: boolean;
  onNavigate: (tab: NavTab) => void;
  onServicesChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onFreelanceChange?: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onOrdersChange?: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onToggleSave: (item: {
    targetId: string;
    targetType: string;
    title: string;
    subtitle: string;
    routeTab: NavTab;
  }) => void;
  onNotify?: (message: string) => void;
}

const SERVICE_CATEGORIES = [
  'Engineering',
  'Design & UI',
  'Backend & Cloud',
  'Security',
  'Product & Strategy',
  'AI & Data',
  'Content & Writing',
];

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  profile,
  services,
  savedIds,
  loading = false,
  onNavigate,
  onServicesChange,
  onToggleSave,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(SERVICE_CATEGORIES[0]);
  const [priceLabel, setPriceLabel] = useState('');
  const [duration, setDuration] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingDeleteService, setPendingDeleteService] =
    useState<EcosystemRecord | null>(null);
  const [deletingService, setDeletingService] = useState(false);

  const userId = profile.id || 'demo-self';
  const profileCerts = useMemo(
    () => (Array.isArray(profile.certificates) ? profile.certificates : []),
    [profile.certificates]
  );
  const profileProjects = useMemo(
    () => (Array.isArray(profile.projects) ? profile.projects : []),
    [profile.projects]
  );

  const safeServices = useMemo(
    () =>
      Array.isArray(services)
        ? services.filter((s): s is EcosystemRecord => Boolean(s && s.id))
        : [],
    [services]
  );

  const toggleCert = (id: string) => {
    setSelectedCertIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleProject = (id: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const resetForm = () => {
    setTitle('');
    setCategory(SERVICE_CATEGORIES[0]);
    setPriceLabel('');
    setDuration('');
    setDescription('');
    setSelectedCertIds([]);
    setSelectedProjectIds([]);
    setFormError('');
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanCategory = category.trim();
    const cleanPrice = priceLabel.trim();
    const cleanDuration = duration.trim();
    const cleanDesc = description.trim();

    if (!cleanTitle) {
      setFormError('Please enter a service name.');
      return;
    }
    if (!cleanCategory) {
      setFormError('Please select a category.');
      return;
    }
    if (!cleanPrice) {
      setFormError('Please enter the service price.');
      return;
    }
    if (!cleanDuration) {
      setFormError('Please enter the duration.');
      return;
    }
    if (!cleanDesc) {
      setFormError('Please enter a description.');
      return;
    }

    const linkedCertifications: LinkedCertificate[] = profileCerts
      .filter((c) => selectedCertIds.includes(c.id))
      .map((c) => ({
        id: c.id,
        title: c.title,
        issuer: c.issuer,
        date: c.date,
      }));

    const linkedProjects: LinkedProject[] = profileProjects
      .filter((p) => selectedProjectIds.includes(p.id))
      .map((p) => ({
        id: p.id,
        title: p.title,
        period: p.period,
        stack: p.stack,
      }));

    setFormError('');
    setSubmitting(true);
    try {
      const record = await createEcosystemRecord('service', {
        title: cleanTitle,
        status: 'active',
        payload: {
          providerName: profile.fullName || 'KEVORD Member',
          providerInitials: profile.initials || 'KM',
          category: cleanCategory,
          priceLabel: cleanPrice,
          deliveryDays: cleanDuration,
          duration: cleanDuration,
          description: cleanDesc,
          linkedCertifications,
          linkedProjects,
        },
      });
      onServicesChange((prev) => [record, ...prev.filter((s) => s && s.id)]);
      resetForm();
      setShowCreate(false);
      onNotify?.('Service published.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create service.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeleteService = async () => {
    if (!pendingDeleteService) return;
    const target = pendingDeleteService;
    setDeletingService(true);
    try {
      await deleteEcosystemRecord('service', target.id);
      onServicesChange((prev) => prev.filter((s) => s && s.id !== target.id));
      onNotify?.(`Deleted "${target.title}".`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete service.');
    } finally {
      setDeletingService(false);
      setPendingDeleteService(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5 pb-24">

      {/* Create Service Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateService}
          noValidate
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold text-[#0F172A]">
              Create a Service
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setFormError('');
              }}
              aria-label="Close create service form"
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="service-name"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Service name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="service-name"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Full-Stack Security Audit"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="service-category"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Category <span className="text-[#DC2626]">*</span>
              </label>
              <select
                id="service-category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white cursor-pointer"
              >
                {SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="service-price"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Price <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="service-price"
                type="text"
                required
                maxLength={60}
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="e.g. PKR 45,000"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="service-duration"
                className="block text-[12.5px] font-semibold text-[#334155]"
              >
                Duration <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="service-duration"
                type="text"
                required
                maxLength={60}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g. 5 days, 2 weeks"
                className="h-10 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="service-description"
              className="block text-[12.5px] font-semibold text-[#334155]"
            >
              Description <span className="text-[#DC2626]">*</span>
            </label>
            <textarea
              id="service-description"
              required
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the scope, deliverables, and expectations..."
              className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px] text-[#0F172A] outline-none focus:border-[#0F172A] focus:bg-white"
            />
          </div>

          {/* Link Certifications from Profile */}
          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A]">
              <Award size={15} className="text-[#1E3A8A]" />
              <span>Link certifications from your profile (optional)</span>
            </div>
            {profileCerts.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">
                No certifications added to your profile yet.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  Add certifications on your profile
                </button>
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profileCerts.map((cert) => {
                  const selected = selectedCertIds.includes(cert.id);
                  return (
                    <button
                      key={cert.id}
                      type="button"
                      onClick={() => toggleCert(cert.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {selected && <Check size={12.5} />}
                      <span>{cert.title}</span>
                      {cert.issuer && (
                        <span
                          className={`text-[11px] ${
                            selected ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          · {cert.issuer}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Link Projects from Profile */}
          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#0F172A]">
              <FolderGit2 size={15} className="text-[#1E3A8A]" />
              <span>Link projects from your profile (optional)</span>
            </div>
            {profileProjects.length === 0 ? (
              <p className="text-[12px] text-[#64748B]">
                No projects added to your profile yet.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="font-semibold text-[#1E3A8A] hover:underline cursor-pointer"
                >
                  Add projects on your profile
                </button>
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {profileProjects.map((proj) => {
                  const selected = selectedProjectIds.includes(proj.id);
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => toggleProject(proj.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {selected && <Check size={12.5} />}
                      <span>{proj.title}</span>
                      {proj.period && (
                        <span
                          className={`text-[11px] ${
                            selected ? 'text-white/75' : 'text-[#64748B]'
                          }`}
                        >
                          · {proj.period}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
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
                setShowCreate(false);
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
              <span>Publish Service</span>
            </button>
          </div>
        </form>
      )}

      {/* Services List */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
          Loading services...
        </div>
      ) : safeServices.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center px-6">
          <Wrench size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2.5 font-display text-[15px] font-semibold text-[#0F172A]">
            No services listed yet
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Publish your first service with category, price, description, and duration.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
          >
            <Plus size={15} />
            <span>Create Service</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {safeServices.map((svc) => {
            const saved = savedIds.has(svc.id);
            const isOwner = svc.ownerId === userId;
            const serviceDuration = String(
              svc.payload?.duration || svc.payload?.deliveryDays || 'Flexible'
            );
            const linkedCerts = Array.isArray(svc.payload?.linkedCertifications)
              ? (svc.payload.linkedCertifications as LinkedCertificate[])
              : [];
            const linkedProjs = Array.isArray(svc.payload?.linkedProjects)
              ? (svc.payload.linkedProjects as LinkedProject[])
              : [];

            return (
              <div
                key={svc.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase tracking-wide">
                      <Wrench size={12} />
                      {String(svc.payload?.category ?? 'Service')}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSave({
                            targetId: svc.id,
                            targetType: 'Service',
                            title: svc.title,
                            subtitle: String(svc.payload?.priceLabel ?? 'Service'),
                            routeTab: 'marketplace_services',
                          })
                        }
                        aria-label={saved ? 'Remove bookmark' : 'Save service'}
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
                          onClick={() => setPendingDeleteService(svc)}
                          aria-label={`Delete ${svc.title}`}
                          title="Delete service"
                          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-2 font-display text-[16.5px] font-semibold text-[#0F172A]">
                    {svc.title}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569] whitespace-pre-wrap">
                    {String(svc.payload?.description ?? '')}
                  </p>

                  {/* Linked Certifications */}
                  {linkedCerts.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        <Award size={12} className="text-[#1E3A8A]" />
                        <span>Linked Certifications</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {linkedCerts.map((cert) => (
                          <span
                            key={cert.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11.5px] font-medium text-[#1E3A8A]"
                          >
                            {cert.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Linked Projects */}
                  {linkedProjs.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        <FolderGit2 size={12} className="text-[#0F172A]" />
                        <span>Linked Projects</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {linkedProjs.map((proj) => (
                          <span
                            key={proj.id}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11.5px] font-medium text-[#334155]"
                          >
                            {proj.title}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
                  <div className="text-[12.5px] text-[#475569]">
                    <div className="font-semibold text-[#0F172A] tabular-nums">
                      {String(svc.payload?.priceLabel ?? 'Custom Quote')}
                    </div>
                    <div className="flex items-center gap-1 text-[11.5px] text-[#64748B]">
                      <Clock size={11} />
                      <span>{serviceDuration}</span>
                      <span>·</span>
                      <span>{String(svc.payload?.providerName ?? 'Specialist')}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteService)}
        title="Delete service?"
        message={
          pendingDeleteService
            ? `Are you sure you want to permanently delete "${pendingDeleteService.title}"?`
            : 'Are you sure you want to permanently delete this service?'
        }
        confirmLabel="Confirm delete"
        busy={deletingService}
        onCancel={() => {
          if (!deletingService) setPendingDeleteService(null);
        }}
        onConfirm={() => {
          if (pendingDeleteService) {
            void handleConfirmDeleteService();
          }
        }}
      />
      {/* Floating + button in bottom-right corner */}
      <button
        type="button"
        onClick={() => {
          setShowCreate(true);
          setFormError('');
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        aria-label="Create Service"
        title="Create Service"
        className="fixed right-6 bottom-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#0F172A] text-white shadow-xl transition-transform hover:scale-105 hover:bg-[#1E293B] cursor-pointer"
      >
        <Plus size={24} />
      </button>
    </div>
  );
};
