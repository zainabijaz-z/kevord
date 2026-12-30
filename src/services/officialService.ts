import {apiRequest} from '../lib/api';
import type {
  OfficialPostRecord,
  OfficialSection,
  StaffRole,
  SupportAttachment,
  SupportMessageRecord,
  SupportStatus,
  SupportTicketRecord,
} from '../types';

export interface OfficialFeedResponse {
  posts: OfficialPostRecord[];
  followersCount: number;
  isFollowing: boolean;
  callerRole: StaffRole;
  canPublish: boolean;
  canManageSupport: boolean;
}

export interface SupportStaffMember {
  id: string;
  name: string;
  initials: string;
  role: string;
}

export interface SupportTicketsResponse {
  tickets: SupportTicketRecord[];
  isSupportStaff: boolean;
  callerRole: StaffRole;
}

export async function fetchOfficialFeed(): Promise<OfficialFeedResponse> {
  return apiRequest<OfficialFeedResponse>('/api/official/feed', {
    cache: 'no-store',
  });
}

export async function toggleOfficialFollow(): Promise<{
  isFollowing: boolean;
  followersCount: number;
}> {
  return apiRequest('/api/official/follow', {
    method: 'POST',
    cache: 'no-store',
  });
}

export async function createOfficialPost(input: {
  section: OfficialSection;
  title: string;
  body: string;
  commentsEnabled: boolean;
  pinned?: boolean;
  eventDate?: string;
  eventLocation?: string;
}): Promise<{post: OfficialPostRecord}> {
  return apiRequest('/api/official/posts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteOfficialPost(postId: string): Promise<{deletedId: string}> {
  return apiRequest(`/api/official/posts/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
  });
}

export async function toggleOfficialReaction(
  postId: string
): Promise<{post: OfficialPostRecord}> {
  return apiRequest(`/api/official/posts/${encodeURIComponent(postId)}/react`, {
    method: 'POST',
  });
}

export async function addOfficialComment(
  postId: string,
  text: string
): Promise<{post: OfficialPostRecord}> {
  return apiRequest(`/api/official/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({text}),
  });
}

export async function fetchSupportStaff(): Promise<{staff: SupportStaffMember[]}> {
  return apiRequest('/api/official/support/staff');
}

export async function fetchSupportTickets(params: {
  scope: 'mine' | 'inbox';
  status?: 'all' | SupportStatus | 'assigned';
}): Promise<SupportTicketsResponse> {
  const qs = new URLSearchParams({
    scope: params.scope,
    status: params.status ?? 'all',
  });
  return apiRequest(`/api/official/support/tickets?${qs.toString()}`);
}

export async function createSupportTicket(input: {
  category: string;
  subject: string;
  message: string;
  attachments?: SupportAttachment[];
}): Promise<{ticket: SupportTicketRecord; messages: SupportMessageRecord[]}> {
  return apiRequest('/api/official/support/tickets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchSupportTicketDetail(
  ticketId: string
): Promise<{ticket: SupportTicketRecord; messages: SupportMessageRecord[]}> {
  return apiRequest(`/api/official/support/tickets/${encodeURIComponent(ticketId)}`);
}

export async function replySupportTicket(
  ticketId: string,
  input: {body: string; attachments?: SupportAttachment[]}
): Promise<{message: SupportMessageRecord; ticket?: SupportTicketRecord}> {
  return apiRequest(
    `/api/official/support/tickets/${encodeURIComponent(ticketId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export async function updateSupportTicket(
  ticketId: string,
  input: {
    status?: SupportStatus;
    assignedToId?: string | null;
    assignedToName?: string | null;
  }
): Promise<{ticket: SupportTicketRecord}> {
  return apiRequest(`/api/official/support/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function assignStaffRole(
  userId: string,
  role: StaffRole
): Promise<{userId: string; role: StaffRole}> {
  return apiRequest(`/api/official/staff-roles/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify({role}),
  });
}
