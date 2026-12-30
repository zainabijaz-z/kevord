import {apiRequest} from '../lib/api';
import {getSupabaseClient, isSupabaseConfigured} from '../lib/supabase';
import type {CourseItem} from '../types';

export async function fetchCourses(): Promise<CourseItem[]> {
  if (!isSupabaseConfigured) return [];
  const res = await apiRequest<{courses: CourseItem[]}>('/api/courses');
  return res.courses;
}

export async function createCourse(data: {
  title: string;
  instructor: string;
  category: Exclude<CourseItem['category'], 'All'> | string;
  level: CourseItem['level'];
  totalSeats: number | null;
  price: number;
  description?: string;
  benefits?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  dailyTime?: string;
  imageUrl?: string;
  meetingLink?: string;
  bannerUrl?: string;
}): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>('/api/courses', {
    method: 'POST',
    body: JSON.stringify(data),
  });
  return res.course;
}

export async function toggleCourseEnrollment(
  courseId: string
): Promise<{
  course: CourseItem;
  enrolled: boolean;
  paidAmount?: number;
  availableBalance?: number;
}> {
  return apiRequest<{
    course: CourseItem;
    enrolled: boolean;
    paidAmount?: number;
    availableBalance?: number;
  }>(`/api/courses/${encodeURIComponent(courseId)}/enroll`, {method: 'POST'});
}

export async function deleteCourseById(courseId: string): Promise<void> {
  await apiRequest(`/api/courses/${encodeURIComponent(courseId)}`, {
    method: 'DELETE',
  });
}

export async function reportCourse(
  courseId: string,
  reason: string,
  details?: string
): Promise<{ok: boolean; reportId?: string}> {
  return apiRequest<{ok: boolean; reportId?: string}>(
    `/api/courses/${encodeURIComponent(courseId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify({reason, details: details || ''}),
    }
  );
}

export async function updateCourseOwner(
  courseId: string,
  creatorId: string,
  syncInstructor = true
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({creatorId, syncInstructor}),
    }
  );
  return res.course;
}

export async function updateCourseMeetingLink(
  courseId: string,
  meetingLink: string
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}/meeting-link`,
    {
      method: 'PATCH',
      body: JSON.stringify({meetingLink}),
    }
  );
  return res.course;
}

export async function updateCourseBanner(
  courseId: string,
  bannerUrl: string
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}/banner`,
    {
      method: 'PATCH',
      body: JSON.stringify({bannerUrl}),
    }
  );
  return res.course;
}

export async function updateCourseDetails(
  courseId: string,
  updates: Partial<{
    title: string;
    instructor: string;
    category: string;
    level: CourseItem['level'];
    seatsLeft: number | null;
    totalSeats: number | null;
    price: number;
    description: string;
    benefits: string;
    duration: string;
    startDate: string;
    endDate: string;
    dailyTime: string;
    imageUrl: string;
    bannerUrl: string;
    meetingLink: string;
  }>
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return res.course;
}

export async function adminAddCourseUser(
  courseId: string,
  userId: string
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}/enrollments`,
    {
      method: 'POST',
      body: JSON.stringify({userId}),
    }
  );
  return res.course;
}

export async function adminRemoveCourseUser(
  courseId: string,
  userId: string
): Promise<CourseItem> {
  const res = await apiRequest<{course: CourseItem}>(
    `/api/courses/${encodeURIComponent(courseId)}/enrollments/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    }
  );
  return res.course;
}

export function subscribeToCourseUpdates(onUpdate: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase || !isSupabaseConfigured) {
    return () => {};
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onUpdate();
    }, 120);
  };

  const channel = supabase
    .channel('axion-courses-realtime')
    .on('postgres_changes', {event: '*', schema: 'public', table: 'courses'}, trigger)
    .on('postgres_changes', {event: '*', schema: 'public', table: 'course_enrollments'}, trigger)
    .subscribe();

  return () => {
    if (timer) clearTimeout(timer);
    void supabase.removeChannel(channel);
  };
}

