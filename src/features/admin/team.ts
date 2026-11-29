import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/api/supabase';

// Web parity: hooks/useTeamMembers.ts + data/team.ts — profiles shown in the
// public "Meet the team" section on /about. team_members isn't in generated
// types on web either; same `as any` escape hatch applies here.

export type TeamOrg = 'optiforge' | 'shieldvase';

export const ORG_LABELS: Record<TeamOrg, string> = {
  optiforge: 'OptiForge',
  shieldvase: 'ShieldVase Marketplace',
};

export const TEAM_STATUSES = ['draft', 'published', 'archived'] as const;
export type TeamStatus = (typeof TEAM_STATUSES)[number];
export const TEAM_ORGS: TeamOrg[] = ['optiforge', 'shieldvase'];

export interface TeamMemberRow {
  id: string;
  name: string;
  role: string;
  role_verified: boolean;
  organisations: string[];
  affiliation_verified: boolean;
  department: string;
  bio: string | null;
  extended_bio: string | null;
  expertise: string[];
  photo_url: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  display_order: number;
  status: TeamStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const getInitials = (name: string): string =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || '?';

const table = () => (supabase.from as any)('team_members') as any;
const TEAM_QUERY_KEY = ['team-members'];
const TEAM_PHOTOS_BUCKET = 'team-photos';

const sortRows = (rows: TeamMemberRow[]) =>
  [...rows].sort(
    (a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at),
  );

export const useAdminTeamMembers = () => {
  return useQuery<TeamMemberRow[]>({
    queryKey: TEAM_QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await table().select('*');
      if (error) throw error;
      return sortRows((data || []) as TeamMemberRow[]);
    },
  });
};

// Web parity: lib/teamValidation.ts
export interface TeamMemberInput {
  name: string;
  role: string;
  role_verified: boolean;
  organisations: string[];
  affiliation_verified: boolean;
  department: string;
  bio?: string | null;
  extended_bio?: string | null;
  expertise: string[];
  linkedin_url?: string | null;
  portfolio_url?: string | null;
  display_order: number;
  status: string;
}

export interface TeamMemberUpsert extends TeamMemberInput {
  id?: string;
  photo_url?: string | null;
}

export type TeamFieldErrors = Partial<Record<keyof TeamMemberInput | 'photo', string>>;

const isValidHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

export const sanitizeUrl = (value: string | null | undefined): string | null => {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return null;
  return isValidHttpUrl(trimmed) ? trimmed : null;
};

export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const validatePhotoFile = (file: { mimeType?: string; size?: number }): string | null => {
  if (file.mimeType && !PHOTO_MIME_TYPES.includes(file.mimeType)) {
    return 'Unsupported file type. Please upload a JPEG, PNG, or WebP image.';
  }
  if (file.size && file.size > PHOTO_MAX_BYTES) {
    return 'Image is too large. Maximum size is 5MB.';
  }
  return null;
};

export const validateTeamMember = (input: TeamMemberInput): TeamFieldErrors => {
  const errors: TeamFieldErrors = {};
  if (!input.name.trim()) errors.name = 'Full name is required.';
  else if (input.name.trim().length > 120) errors.name = 'Name must be 120 characters or fewer.';
  if (!input.role.trim()) errors.role = 'Professional title is required.';
  else if (input.role.trim().length > 120) errors.role = 'Title must be 120 characters or fewer.';
  if (input.organisations.length === 0) errors.organisations = 'Select at least one organisation.';
  else if (input.organisations.some((o) => !TEAM_ORGS.includes(o as TeamOrg))) {
    errors.organisations = 'Unknown organisation selected.';
  }
  if (!input.department.trim()) errors.department = 'Department is required.';
  if (input.bio && input.bio.length > 500) errors.bio = 'Short bio must be 500 characters or fewer.';
  if (input.extended_bio && input.extended_bio.length > 4000) {
    errors.extended_bio = 'Extended bio must be 4000 characters or fewer.';
  }
  if (input.expertise.some((t) => t.length > 60)) {
    errors.expertise = 'Expertise tags must be 60 characters or fewer.';
  }
  if (input.linkedin_url && !sanitizeUrl(input.linkedin_url)) {
    errors.linkedin_url = 'Enter a valid http(s) LinkedIn URL.';
  }
  if (input.portfolio_url && !sanitizeUrl(input.portfolio_url)) {
    errors.portfolio_url = 'Enter a valid http(s) portfolio URL.';
  }
  if (!Number.isInteger(input.display_order) || input.display_order < 0) {
    errors.display_order = 'Display order must be a non-negative whole number.';
  }
  if (!TEAM_STATUSES.includes(input.status as TeamStatus)) errors.status = 'Invalid publication status.';
  return errors;
};

export const hasFieldErrors = (errors: TeamFieldErrors): boolean => Object.keys(errors).length > 0;

const toDbPayload = (input: TeamMemberUpsert) => ({
  name: input.name.trim(),
  role: input.role.trim(),
  role_verified: input.role_verified,
  organisations: input.organisations,
  affiliation_verified: input.affiliation_verified,
  department: input.department.trim(),
  bio: input.bio?.trim() || null,
  extended_bio: input.extended_bio?.trim() || null,
  expertise: input.expertise.map((t) => t.trim()).filter(Boolean),
  photo_url: input.photo_url ?? null,
  linkedin_url: sanitizeUrl(input.linkedin_url),
  portfolio_url: sanitizeUrl(input.portfolio_url),
  display_order: input.display_order,
  status: input.status,
});

const teamPhotoPathFromUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const marker = `/object/public/${TEAM_PHOTOS_BUCKET}/`;
  const idx = url.indexOf(marker);
  return idx >= 0 ? decodeURIComponent(url.slice(idx + marker.length)) : null;
};

export const useTeamMemberMutations = (userId?: string) => {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['team-members'] });

  const upsert = useMutation({
    mutationFn: async (input: TeamMemberUpsert) => {
      const payload = {
        ...toDbPayload(input),
        ...(input.id ? {} : { created_by: userId ?? null }),
      };
      const query = input.id
        ? table().update(payload).eq('id', input.id).select().single()
        : table().insert(payload).select().single();
      const { data, error } = await query;
      if (error) throw error;
      return data as TeamMemberRow;
    },
    onSuccess: invalidate,
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: TeamStatus }) => {
      const { error } = await table().update({ status }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (member: TeamMemberRow) => {
      const { error } = await table().delete().eq('id', member.id);
      if (error) throw error;
      const path = teamPhotoPathFromUrl(member.photo_url);
      if (path) await supabase.storage.from(TEAM_PHOTOS_BUCKET).remove([path]);
    },
    onSuccess: invalidate,
  });

  /** RN upload: reads the picked file into a Uint8Array via fetch(uri).blob().
   * Same bucket/path scheme as web (`memberId/timestamp.ext`). */
  const uploadPhoto = async (
    memberId: string,
    file: { uri: string; name?: string; mimeType?: string },
  ): Promise<string> => {
    const ext = file.name?.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `${memberId}/${Date.now()}.${ext}`;
    const blob = await (await fetch(file.uri)).blob();
    const { error } = await supabase.storage
      .from(TEAM_PHOTOS_BUCKET)
      .upload(path, blob, { contentType: file.mimeType || 'image/jpeg' });
    if (error) throw error;
    const { data: { publicUrl } } = supabase.storage.from(TEAM_PHOTOS_BUCKET).getPublicUrl(path);
    return publicUrl;
  };

  const deletePhotoFile = async (photoUrl: string | null | undefined) => {
    const path = teamPhotoPathFromUrl(photoUrl);
    if (path) await supabase.storage.from(TEAM_PHOTOS_BUCKET).remove([path]);
  };

  return { upsert, setStatus, remove, uploadPhoto, deletePhotoFile };
};
