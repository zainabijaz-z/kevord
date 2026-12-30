import React, {useMemo, useState} from 'react';
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  createEcosystemRecord,
  deleteEcosystemRecord,
  updateEcosystemRecord,
} from '../services/ecosystemService';
import type {EcosystemRecord, NavTab, UserProfile} from '../types';

interface MarketplaceViewProps {
  mode:
    | 'marketplace_freelance'
    | 'marketplace_services'
    | 'marketplace_listings'
    | 'marketplace_orders';
  profile: UserProfile;
  services: EcosystemRecord[];
  freelanceProjects: EcosystemRecord[];
  orders: EcosystemRecord[];
  savedIds: Set<string>;
  loading?: boolean;
  onNavigate: (tab: NavTab) => void;
  onServicesChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onFreelanceChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onOrdersChange: React.Dispatch<React.SetStateAction<EcosystemRecord[]>>;
  onToggleSave: (item: {
    targetId: string;
    targetType: string;
    title: string;
    subtitle: string;
    routeTab: NavTab;
  }) => void;
  onNotify?: (message: string) => void;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  mode,
  profile,
  services,
  freelanceProjects,
  orders,
  savedIds,
  loading = false,
  onNavigate,
  onServicesChange,
  onFreelanceChange,
  onOrdersChange,
  onToggleSave,
  onNotify,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [createKind, setCreateKind] = useState<'service' | 'freelance_project'>(
    mode === 'marketplace_freelance' ? 'freelance_project' : 'service'
  );
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Engineering');
  const [priceLabel, setPriceLabel] = useState('');
  const [deliveryDays, setDeliveryDays] = useState('5 days');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const userId = profile.id || 'demo-self';

  const myListings = useMemo(() => {
    const mineServices = services.filter((s) => s.ownerId === userId);
    const mineProjects = freelanceProjects.filter((p) => p.ownerId === userId);
    return [...mineServices, ...mineProjects];
  }, [services, freelanceProjects, userId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      const payload =
        createKind === 'service'
          ? {
              providerName: profile.fullName || 'KEVORD Member',
              providerInitials: profile.initials || 'KM',
              category,
              priceLabel: priceLabel.trim() || 'PKR 25,000',
              deliveryDays: deliveryDays.trim() || '5 days',
              description: description.trim(),
            }
          : {
              clientName: profile.fullName || 'KEVORD Member',
              category,
              budgetLabel: priceLabel.trim() || 'PKR 50,000',
              timeline: deliveryDays.trim() || '2 weeks',
              description: description.trim(),
            };
      const record = await createEcosystemRecord(createKind, {
        title: title.trim(),
        status: createKind === 'service' ? 'active' : 'open',
        payload,
      });
      if (createKind === 'service') {
        onServicesChange((prev) => [record, ...prev]);
      } else {
        onFreelanceChange((prev) => [record, ...prev]);
      }
      setTitle('');
      setPriceLabel('');
      setDescription('');
      setShowCreate(false);
      onNotify?.(
        createKind === 'service'
          ? 'Service listing published.'
          : 'Freelance project posted.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to create listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookOrPropose = async (
    record: EcosystemRecord,
    kindLabel: 'Service Order' | 'Project Proposal'
  ) => {
    try {
      const order = await createEcosystemRecord('marketplace_order', {
        title: record.title,
        status: 'in_progress',
        payload: {
          orderType: kindLabel,
          sourceId: record.id,
          sellerId: record.ownerId,
          buyerName: profile.fullName || 'KEVORD Member',
          counterpartyName: String(
            record.payload?.providerName || record.payload?.clientName || 'Member'
          ),
          amountLabel: String(
            record.payload?.priceLabel || record.payload?.budgetLabel || 'Agreed'
          ),
        },
      });
      onOrdersChange((prev) => [order, ...prev]);
      onNotify?.(`${kindLabel} created and added to My Orders.`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not create order.');
    }
  };

  const handleCompleteOrder = async (order: EcosystemRecord) => {
    try {
      const updated = await updateEcosystemRecord('marketplace_order', order.id, {
        status: 'completed',
      });
      onOrdersChange((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      onNotify?.('Order marked as completed.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not update order.');
    }
  };

  const handleDeleteListing = async (record: EcosystemRecord) => {
    try {
      await deleteEcosystemRecord(record.kind, record.id);
      if (record.kind === 'service') {
        onServicesChange((prev) => prev.filter((s) => s.id !== record.id));
      } else {
        onFreelanceChange((prev) => prev.filter((p) => p.id !== record.id));
      }
      onNotify?.('Listing removed.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not delete listing.');
    }
  };

  const tabs: {id: NavTab; label: string}[] = [
    {id: 'jobs', label: 'Jobs & Opportunities'},
    {id: 'marketplace_freelance', label: 'Freelance Projects'},
    {id: 'marketplace_services', label: 'Services'},
    {id: 'marketplace_listings', label: 'My Listings'},
    {id: 'marketplace_orders', label: 'My Orders'},
  ];

  const pageMeta =
    mode === 'marketplace_freelance'
      ? {
          title: 'Freelance Projects',
          subtitle: 'Scoped engagements from verified teams and independent clients.',
        }
      : mode === 'marketplace_services'
      ? {
          title: 'Specialist Services',
          subtitle: 'Book audits, architecture reviews, design sprints, and implementation packages.',
        }
      : mode === 'marketplace_listings'
      ? {
          title: 'My Listings',
          subtitle: 'Manage the services and freelance projects you have published.',
        }
      : {
          title: 'My Orders',
          subtitle: 'Track active engagements, proposals, and completed marketplace orders.',
        };

  return (
    <div className="mx-auto max-w-[1080px] space-y-5">
      {/* Header & Marketplace Navigation */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight text-[#0F172A]">
              {pageMeta.title}
            </h1>
            <p className="mt-1 text-[13.5px] text-[#64748B]">{pageMeta.subtitle}</p>
          </div>
          {mode !== 'marketplace_orders' && (
            <button
              type="button"
              onClick={() => {
                setCreateKind(
                  mode === 'marketplace_freelance' ? 'freelance_project' : 'service'
                );
                setShowCreate((v) => !v);
              }}
              className="inline-flex h-9 items-center gap-1.5 self-start rounded-lg bg-[#0F172A] px-3.5 text-[13px] font-medium text-white hover:bg-[#1E293B] cursor-pointer whitespace-nowrap"
            >
              <Plus size={15} />
              <span>
                {mode === 'marketplace_freelance'
                  ? 'Post Freelance Project'
                  : 'List a Service'}
              </span>
            </button>
          )}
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

      {/* Create Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#CBD5E1] bg-white p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              {createKind === 'service'
                ? 'Create Service Listing'
                : 'Post Freelance Project'}
            </h2>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                createKind === 'service'
                  ? 'Service title (e.g. Security Audit)'
                  : 'Project title'
              }
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            >
              <option>Engineering</option>
              <option>Design & UI</option>
              <option>Backend & Cloud</option>
              <option>Security</option>
              <option>Product & Strategy</option>
            </select>
            <input
              type="text"
              value={priceLabel}
              onChange={(e) => setPriceLabel(e.target.value)}
              placeholder={
                createKind === 'service' ? 'Rate (e.g. PKR 45,000)' : 'Budget'
              }
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
            <input
              type="text"
              value={deliveryDays}
              onChange={(e) => setDeliveryDays(e.target.value)}
              placeholder={
                createKind === 'service' ? 'Delivery time' : 'Expected timeline'
              }
              className="h-9 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[13px]"
            />
          </div>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope, deliverables, and expectations..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[13px]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 text-[13px] font-medium text-white hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              <span>Publish Listing</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-14 text-[13px] text-[#64748B]">
          <Loader2 size={18} className="mr-2 animate-spin text-[#0F172A]" />
          Loading marketplace...
        </div>
      ) : mode === 'marketplace_services' ? (
        services.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center text-[13.5px] text-[#64748B]">
            No services listed yet. Publish the first service listing.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {services.map((svc) => {
              const saved = savedIds.has(svc.id);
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
                            ? 'text-[#1E3A8A] bg-[#EFF6FF]'
                            : 'text-[#64748B] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <Bookmark size={15} className={saved ? 'fill-current' : ''} />
                      </button>
                    </div>
                    <h3 className="mt-2 font-display text-[16px] font-semibold text-[#0F172A]">
                      {svc.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569]">
                      {String(svc.payload?.description ?? '')}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
                    <div className="text-[12.5px] text-[#475569]">
                      <div className="font-semibold text-[#0F172A] tabular-nums">
                        {String(svc.payload?.priceLabel ?? 'Custom Quote')}
                      </div>
                      <div className="flex items-center gap-1 text-[11.5px] text-[#64748B]">
                        <Clock size={11} />
                        {String(svc.payload?.deliveryDays ?? 'Flexible')} ·{' '}
                        {String(svc.payload?.providerName ?? 'Specialist')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleBookOrPropose(svc, 'Service Order')}
                      className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      Request Service
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : mode === 'marketplace_freelance' ? (
        freelanceProjects.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center text-[13.5px] text-[#64748B]">
            No open freelance projects right now.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {freelanceProjects.map((proj) => {
              const saved = savedIds.has(proj.id);
              return (
                <div
                  key={proj.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#1E3A8A] uppercase tracking-wide">
                        <Briefcase size={12} />
                        {String(proj.payload?.category ?? 'Freelance')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSave({
                            targetId: proj.id,
                            targetType: 'Freelance Project',
                            title: proj.title,
                            subtitle: String(proj.payload?.budgetLabel ?? 'Open'),
                            routeTab: 'marketplace_freelance',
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
                      {proj.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[#475569]">
                      {String(proj.payload?.description ?? '')}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
                    <div>
                      <div className="text-[13px] font-semibold text-[#0F172A] tabular-nums">
                        {String(proj.payload?.budgetLabel ?? 'TBD')}
                      </div>
                      <div className="text-[11.5px] text-[#64748B]">
                        {String(proj.payload?.clientName ?? 'Client')} ·{' '}
                        {String(proj.payload?.timeline ?? 'Flexible')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleBookOrPropose(proj, 'Project Proposal')
                      }
                      className="h-8 rounded-lg bg-[#0F172A] px-3 text-[12.5px] font-medium text-white hover:bg-[#1E293B] cursor-pointer"
                    >
                      Submit Proposal
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : mode === 'marketplace_listings' ? (
        myListings.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
            <p className="font-display text-[15px] font-semibold text-[#0F172A]">
              You have not published any listings yet
            </p>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Use “List a Service” above to start offering expertise or post a freelance project.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
            {myListings.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
              >
                <div>
                  <div className="text-[11px] font-semibold text-[#1E3A8A] uppercase">
                    {item.kind === 'service' ? 'Service' : 'Freelance Project'}
                  </div>
                  <div className="mt-0.5 text-[14.5px] font-semibold text-[#0F172A]">
                    {item.title}
                  </div>
                  <div className="text-[12px] text-[#64748B]">
                    {String(
                      item.payload?.priceLabel || item.payload?.budgetLabel || 'Active'
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteListing(item)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-[12px] font-medium text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <Trash2 size={13} />
                  <span>Remove</span>
                </button>
              </div>
            ))}
          </div>
        )
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white py-14 text-center">
          <ShoppingBag size={28} className="mx-auto text-[#CBD5E1]" />
          <p className="mt-2 font-display text-[15px] font-semibold text-[#0F172A]">
            No orders yet
          </p>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Request a service or submit a freelance proposal to track engagements here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
          {orders.map((order) => {
            const done = order.status === 'completed';
            return (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"
              >
                <div>
                  <div className="flex items-center gap-2 text-[11.5px] text-[#64748B]">
                    <span className="font-semibold text-[#1E3A8A] uppercase">
                      {String(order.payload?.orderType ?? 'Order')}
                    </span>
                    <span>·</span>
                    <span>
                      {String(order.payload?.counterpartyName ?? 'Counterparty')}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[14.5px] font-semibold text-[#0F172A]">
                    {order.title}
                  </div>
                  <div className="text-[12.5px] font-medium text-[#334155] tabular-nums">
                    {String(order.payload?.amountLabel ?? 'Agreed')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-semibold ${
                      done
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#EFF6FF] text-[#1E3A8A]'
                    }`}
                  >
                    {done && <CheckCircle2 size={12} />}
                    {done ? 'Completed' : 'In Progress'}
                  </span>
                  {!done && (
                    <button
                      type="button"
                      onClick={() => void handleCompleteOrder(order)}
                      className="h-8 rounded-lg border border-[#E2E8F0] px-2.5 text-[12px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
