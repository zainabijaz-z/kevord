import type {NavTab} from '../types';

export const SITE_NAME = 'Kevord';
export const DEFAULT_SEO_TITLE = 'Kevord — Learning, Opportunities & Communities';
export const DEFAULT_SEO_DESCRIPTION =
  'Discover expert courses, verified career opportunities, private builder communities, and Silver or Golden E-Passports on Kevord.';

export function slugify(input: string): string {
  return String(input ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function tabToPath(tab: NavTab): string {
  switch (tab) {
    case 'home':
      return '/';
    case 'community':
      return '/communities';
    case 'vent':
      return '/vent';
    case 'courses':
      return '/courses';
    case 'jobs':
      return '/opportunities';
    case 'marketplace_freelance':
      return '/marketplace/freelance';
    case 'marketplace_services':
      return '/marketplace/services';
    case 'marketplace_listings':
      return '/marketplace/listings';
    case 'marketplace_orders':
      return '/marketplace/orders';
    case 'collab_my_projects':
      return '/collaboration/my-projects';
    case 'collab_explore':
      return '/collaboration/explore';
    case 'collab_my_collabs':
      return '/collaboration/my-collaborations';
    case 'collab_workspace':
      return '/collaboration/workspace';
    case 'collab_invitations':
      return '/collaboration/invitations';
    case 'official':
      return '/official';
    case 'events':
      return '/events';
    case 'skill_exchange':
      return '/skill-exchange';
    case 'organizations':
      return '/organizations';
    case 'credentials':
      return '/credentials';
    case 'saved':
      return '/saved';
    case 'supporters':
      return '/supporters';
    case 'billing':
      return '/e-passport';
    case 'owner_requests':
      return '/requests';
    case 'owner_updates':
      return '/updates';
    case 'settings':
      return '/settings';
    case 'profile':
      return '/profile';
    case 'search':
      return '/search';
    default:
      return '/';
  }
}

export function buildCommunityPath(id: string, name?: string): string {
  const s = name ? slugify(name) : '';
  return s ? `/communities/${s}--${encodeURIComponent(id)}` : `/communities/${encodeURIComponent(id)}`;
}

export function buildCoursePath(id: string, title?: string): string {
  const s = title ? slugify(title) : '';
  return s ? `/courses/${s}--${encodeURIComponent(id)}` : `/courses/${encodeURIComponent(id)}`;
}

export function buildOpportunityPath(id: string, title?: string): string {
  const s = title ? slugify(title) : '';
  return s
    ? `/opportunities/${s}--${encodeURIComponent(id)}`
    : `/opportunities/${encodeURIComponent(id)}`;
}

export function buildProfilePath(passportId?: string, fallbackId?: string): string {
  const passport = String(passportId ?? '').trim().toUpperCase();
  if (passport) {
    return `/profile/${encodeURIComponent(passport)}`;
  }
  const id = String(fallbackId ?? '').trim();
  if (id) {
    return `/profile/${encodeURIComponent(id)}`;
  }
  return '/profile';
}

function extractEntityId(segment: string): string {
  const decoded = decodeURIComponent(segment);
  const idx = decoded.lastIndexOf('--');
  return idx !== -1 ? decoded.slice(idx + 2) : decoded;
}

export interface ParsedAppRoute {
  tab: NavTab;
  communityId?: string;
  courseId?: string;
  opportunityId?: string;
  profileSlug?: string;
  searchQuery?: string;
}

export function parseAppRoute(pathname: string, search = ''): ParsedAppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  const first = (parts[0] ?? '').toLowerCase();
  const second = parts[1] ?? '';
  const query = new URLSearchParams(search);

  if (clean === '/' || first === 'home') {
    return {tab: 'home'};
  }
  if (first === 'communities' || first === 'community') {
    return second
      ? {tab: 'community', communityId: extractEntityId(second)}
      : {tab: 'community'};
  }
  if (first === 'vent') {
    return {tab: 'vent'};
  }
  if (first === 'courses' || first === 'course') {
    return second
      ? {tab: 'courses', courseId: extractEntityId(second)}
      : {tab: 'courses'};
  }
  if (first === 'opportunities' || first === 'opportunity' || first === 'jobs' || first === 'job') {
    return second
      ? {tab: 'jobs', opportunityId: extractEntityId(second)}
      : {tab: 'jobs'};
  }
  if (first === 'marketplace') {
    const sub = second.toLowerCase();
    if (sub === 'freelance' || sub === 'projects') return {tab: 'marketplace_freelance'};
    if (sub === 'services') return {tab: 'marketplace_services'};
    if (sub === 'listings' || sub === 'my-listings') return {tab: 'marketplace_listings'};
    if (sub === 'orders' || sub === 'my-orders') return {tab: 'marketplace_orders'};
    return {tab: 'jobs'};
  }
  if (first === 'collaboration' || first === 'collab') {
    const sub = second.toLowerCase();
    if (sub === 'explore') return {tab: 'collab_explore'};
    if (sub === 'my-collaborations' || sub === 'collaborations') return {tab: 'collab_my_collabs'};
    if (sub === 'workspace' || sub === 'team-workspace') return {tab: 'collab_workspace'};
    if (sub === 'invitations' || sub === 'invites') return {tab: 'collab_invitations'};
    return {tab: 'collab_my_projects'};
  }
  if (first === 'official') {
    return {tab: 'official'};
  }
  if (first === 'events') {
    return {tab: 'events'};
  }
  if (first === 'skill-exchange' || first === 'skills') {
    return {tab: 'skill_exchange'};
  }
  if (first === 'organizations' || first === 'orgs') {
    return {tab: 'organizations'};
  }
  if (first === 'credentials' || first === 'achievements') {
    return {tab: 'credentials'};
  }
  if (first === 'saved') {
    return {tab: 'saved'};
  }
  if (first === 'supporters') {
    return {tab: 'supporters'};
  }
  if (first === 'e-passport' || first === 'epassport' || first === 'billing') {
    return {tab: 'billing'};
  }
  if (first === 'requests' || first === 'owner-requests') {
    return {tab: 'owner_requests'};
  }
  if (first === 'updates' || first === 'owner-updates') {
    return {tab: 'owner_updates'};
  }
  if (first === 'settings') {
    return {tab: 'settings'};
  }
  if (first === 'profile') {
    return second ? {tab: 'profile', profileSlug: decodeURIComponent(second)} : {tab: 'profile'};
  }
  if (first === 'search') {
    return {tab: 'search', searchQuery: query.get('q') ?? ''};
  }
  return {tab: 'home'};
}

export interface PageSeoMeta {
  title: string;
  description: string;
  path?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
}

function upsertMeta(attrName: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyPageSeoMeta(meta: PageSeoMeta): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const fullTitle = meta.title.includes(SITE_NAME) ? meta.title : `${meta.title} | ${SITE_NAME}`;
  document.title = fullTitle;

  const url = `${window.location.origin}${meta.path ?? window.location.pathname}`;
  upsertMeta('name', 'description', meta.description);
  upsertMeta('property', 'og:title', fullTitle);
  upsertMeta('property', 'og:description', meta.description);
  upsertMeta('property', 'og:url', url);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('name', 'twitter:title', fullTitle);
  upsertMeta('name', 'twitter:description', meta.description);
  upsertMeta('name', 'robots', meta.noIndex ? 'noindex, nofollow' : 'index, follow');

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', url);

  let script = document.getElementById('kevord-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'kevord-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  const ld = meta.jsonLd ?? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: fullTitle,
    description: meta.description,
    url,
    isPartOf: {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: window.location.origin,
    },
  };
  script.textContent = JSON.stringify(ld);
}

export function getTabSeoMeta(tab: NavTab): PageSeoMeta {
  switch (tab) {
    case 'home':
      return {
        title: DEFAULT_SEO_TITLE,
        description: DEFAULT_SEO_DESCRIPTION,
        path: '/',
      };
    case 'community':
      return {
        title: 'Communities — Join Tech & Builder Groups',
        description:
          'Explore public and invite-only developer, security, design, and systems communities on Kevord.',
        path: '/communities',
      };
    case 'vent':
      return {
        title: 'Vent — Direct Messages With Supporters',
        description:
          'Chat privately with your accepted supporters in real time on Kevord.',
        path: '/vent',
        noIndex: true,
      };
    case 'courses':
      return {
        title: 'Courses — Learn From Verified Instructors',
        description:
          'Browse hands-on frontend, cloud, security, and systems engineering courses led by verified instructors on Kevord.',
        path: '/courses',
      };
    case 'jobs':
      return {
        title: 'Opportunities — Remote Jobs & Projects',
        description:
          'Find verified remote jobs, fixed-price projects, and hourly roles matching your skills on Kevord.',
        path: '/opportunities',
      };
    case 'supporters':
      return {
        title: 'Supporters — Verified Talent & Owners Network',
        description:
          'Connect with verified professionals, instructors, and community members across the Kevord network.',
        path: '/supporters',
      };
    case 'billing':
      return {
        title: 'E-Passport — Silver & Golden Verification',
        description:
          'Apply for a verified Silver or Golden E-Passport to unlock hiring, opportunities, and trusted badges on Kevord.',
        path: '/e-passport',
      };
    case 'profile':
      return {
        title: 'Member Profile',
        description:
          'View verified skills, experience, certificates, and E-Passport status on Kevord.',
        path: '/profile',
      };
    case 'search':
      return {
        title: 'Search Kevord',
        description:
          'Search posts, communities, courses, opportunities, and verified members across Kevord.',
        path: '/search',
      };
    case 'owner_requests':
      return {
        title: 'E-Passport Requests',
        description: 'Owner management view for E-Passport verification requests.',
        path: '/requests',
        noIndex: true,
      };
    case 'owner_updates':
      return {
        title: 'Website Updates & Releases',
        description: 'Owner management view for immutable release history and scheduling.',
        path: '/updates',
        noIndex: true,
      };
    case 'settings':
      return {
        title: 'Account Settings',
        description: 'Manage your Kevord account privacy, notifications, and security settings.',
        path: '/settings',
        noIndex: true,
      };
    case 'marketplace_freelance':
      return {
        title: 'Freelance Projects — Marketplace',
        description: 'Discover scoped freelance projects and submit proposals on Kevord.',
        path: '/marketplace/freelance',
      };
    case 'marketplace_services':
      return {
        title: 'Services — Marketplace',
        description: 'Browse verified specialist services from Kevord professionals.',
        path: '/marketplace/services',
      };
    case 'marketplace_listings':
      return {
        title: 'My Listings — Marketplace',
        description: 'Manage your published services, freelance projects, and job posts.',
        path: '/marketplace/listings',
        noIndex: true,
      };
    case 'marketplace_orders':
      return {
        title: 'My Orders — Marketplace',
        description: 'Track active and completed marketplace orders and engagements.',
        path: '/marketplace/orders',
        noIndex: true,
      };
    case 'collab_my_projects':
      return {
        title: 'My Projects — Collaboration',
        description: 'Manage your collaborative projects and team initiatives.',
        path: '/collaboration/my-projects',
      };
    case 'collab_explore':
      return {
        title: 'Explore Projects — Collaboration',
        description: 'Find open projects seeking engineering, design, and product collaborators.',
        path: '/collaboration/explore',
      };
    case 'collab_my_collabs':
      return {
        title: 'My Collaborations',
        description: 'View active teams and projects where you contribute.',
        path: '/collaboration/my-collaborations',
      };
    case 'collab_workspace':
      return {
        title: 'Team Workspace — Collaboration',
        description: 'Coordinate milestones and track team tasks across shared workspaces.',
        path: '/collaboration/workspace',
        noIndex: true,
      };
    case 'collab_invitations':
      return {
        title: 'Invitations — Collaboration',
        description: 'Review and manage pending project collaboration invitations.',
        path: '/collaboration/invitations',
        noIndex: true,
      };
    case 'official':
      return {
        title: 'KEVORD Official — Updates, News & Support',
        description: 'Official announcements, product updates, events, guidelines, and direct support.',
        path: '/official',
      };
    case 'events':
      return {
        title: 'Events — Live Sessions & Meetups',
        description: 'Join official workshops, builder sessions, and community events on Kevord.',
        path: '/events',
      };
    case 'skill_exchange':
      return {
        title: 'Skill Exchange — Peer Mentorship & Swaps',
        description: 'Exchange skills and mentorship with verified members on Kevord.',
        path: '/skill-exchange',
      };
    case 'organizations':
      return {
        title: 'Organizations — Teams, Labs & Companies',
        description: 'Explore verified organizations, studios, and engineering teams on Kevord.',
        path: '/organizations',
      };
    case 'credentials':
      return {
        title: 'Credentials & Achievements',
        description: 'View verified certificates, skill checks, badges, challenges, and milestones.',
        path: '/credentials',
      };
    case 'saved':
      return {
        title: 'Saved Items',
        description: 'Access your bookmarked opportunities, services, events, projects, and organizations.',
        path: '/saved',
        noIndex: true,
      };
    default:
      return {
        title: DEFAULT_SEO_TITLE,
        description: DEFAULT_SEO_DESCRIPTION,
        path: '/',
      };
  }
}
