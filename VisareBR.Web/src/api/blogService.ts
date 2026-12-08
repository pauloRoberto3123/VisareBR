import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api', 
});

export interface ArticleBlock {
  id?: number;
  articleId?: number;
  order: number;
  type: 'text' | 'image' | 'video' | 'button' | 'recommendation';
  // Text block
  content?: string;
  // Image block
  imageUrl?: string;
  altText?: string;
  // Video block
  sourceUrl?: string;
  embedData?: string;
  // Button block
  label?: string;
  targetUrl?: string;
  hexColorCode?: string;
  // Recommendation block
  recommendedArticleIds?: number[];
}

export interface Article {
  id: number;
  title: string;
  slug: string;
  summary: string;
  readTimeMinutes: number;
  featuredImageUrl: string;
  metaTitle: string;
  metaDescription: string;
  tags: string[];
  contentBlocks: ArticleBlock[];
  createdAt: string;
  updatedAt?: string;
  author?: {
    fullName: string;
  };
  authorName?: string;
  showInVisaDropdown?: boolean;
  showInOthersDropdown?: boolean;
  isPublished?: boolean;
  hasPendingDraft?: boolean;
  draftUpdatedAt?: string;
}

export interface SlugRedirectEntry {
  oldSlug: string;
  newSlug: string;
}

export interface Evaluation {
  id: number;
  userName: string;
  comment: string;
  rating: number;
  createdAt: string;
  isApproved: boolean;
}

export interface Ds160Submission {
  id: number;
  applicantName: string;
  email: string;
  passportNumber: string;
  jsonData: string;
  createdAt: string;
  isReviewed: boolean;
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  displayOrder: number;
  isActive: boolean;
  category: string;
}

export interface ProfileEvaluationLead {
  id: number;
  protocol: string;
  applicantName: string;
  whatsapp: string;
  objective: string;
  recommendedVisa: string;
  estimatedApprovalPercent: number;
  levelLabel: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  referrer?: string;
  landingPage?: string;
  originPage?: string;
  createdAt: string;
}

export const getArticles = () => api.get<Article[]>('/blog');
export const getAdminArticles = () => api.get<Article[]>('/blog/admin');
export const getAdminArticleById = (id: number) => api.get<Article>(`/blog/admin/${id}`);
export const getAdminPreviewBySlug = (slug: string) => api.get<Article>(`/blog/admin/preview/${slug}`);
export const getArticleBySlug = (slug: string) => api.get<Article>(`/blog/${slug}`);
export const getRedirects = () => api.get<SlugRedirectEntry[]>('/admin/redirects');
export const createRedirect = (oldSlug: string, newSlug: string) =>
  api.post<SlugRedirectEntry>('/admin/redirects', { oldSlug, newSlug });
export const deleteRedirect = (oldSlug: string) =>
  api.delete(`/admin/redirects/${encodeURIComponent(oldSlug)}`);
export const submitProfileEvaluationLead = (payload: Omit<ProfileEvaluationLead, 'id' | 'createdAt'>) =>
  api.post<{ id: number; protocol: string }>('/profile-evaluations', payload);
export const getAdminProfileEvaluationLeads = () =>
  api.get<ProfileEvaluationLead[]>('/profile-evaluations/admin');
export const deleteAdminProfileEvaluationLead = (id: number) =>
  api.delete(`/profile-evaluations/admin/${id}`);
export const getEvaluations = () => api.get<Evaluation[]>('/evaluations');
export const submitEvaluation = (evaluation: { userName: string; comment: string; rating: number }) => 
  api.post('/evaluations', evaluation);

export const getFaqs = () => api.get<FaqItem[]>('/faqs');
export const getAdminFaqs = () => api.get<FaqItem[]>('/faqs/admin-all');

export default api;
