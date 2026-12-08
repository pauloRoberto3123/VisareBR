export interface AttributionData {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  referrer: string;
  landingPage: string;
  originPage: string;
  lastVisitedPage: string;
}

const STORAGE_KEY = 'visarebr_attribution';

function isEvaluationPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return lower === '/avaliacao-de-perfil' || lower === '/avaliacao-de-perfil.html';
}

function readStoredAttribution(): AttributionData | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AttributionData;
  } catch {
    return null;
  }
}

function writeStoredAttribution(data: AttributionData): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

export function captureAttributionOnNavigation(pathname: string, search: string): AttributionData {
  const fullPath = `${pathname}${search || ''}`;
  const params = new URLSearchParams(search || '');
  const utmSource = params.get('utm_source')?.trim() || '';
  const utmMedium = params.get('utm_medium')?.trim() || '';
  const utmCampaign = params.get('utm_campaign')?.trim() || '';

  const existing = readStoredAttribution();
  if (!existing) {
    const initial: AttributionData = {
      utmSource,
      utmMedium,
      utmCampaign,
      referrer: typeof document !== 'undefined' ? document.referrer || '' : '',
      landingPage: fullPath,
      originPage: isEvaluationPath(pathname) ? fullPath : '',
      lastVisitedPage: fullPath
    };
    writeStoredAttribution(initial);
    return initial;
  }

  const updated: AttributionData = {
    ...existing,
    utmSource: utmSource || existing.utmSource,
    utmMedium: utmMedium || existing.utmMedium,
    utmCampaign: utmCampaign || existing.utmCampaign
  };

  if (isEvaluationPath(pathname) && existing.lastVisitedPage && !isEvaluationPath(existing.lastVisitedPage.split('?')[0])) {
    updated.originPage = existing.lastVisitedPage;
  } else if (isEvaluationPath(pathname) && !updated.originPage) {
    updated.originPage = updated.landingPage;
  }

  updated.lastVisitedPage = fullPath;
  writeStoredAttribution(updated);
  return updated;
}

export function getAttribution(): AttributionData {
  const stored = readStoredAttribution();
  if (stored) return stored;

  const fullPath =
    typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/avaliacao-de-perfil';
  return captureAttributionOnNavigation(
    typeof window !== 'undefined' ? window.location.pathname : '/avaliacao-de-perfil',
    typeof window !== 'undefined' ? window.location.search : ''
  ) || {
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    referrer: '',
    landingPage: fullPath,
    originPage: fullPath,
    lastVisitedPage: fullPath
  };
}

export function trackGenerateLead(params: {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  originPage?: string;
  recommendedVisa?: string;
  protocol?: string;
}): void {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', 'generate_lead', {
      event_category: 'avaliacao_perfil',
      utm_source: params.utmSource || '(direct)',
      utm_medium: params.utmMedium || '(none)',
      utm_campaign: params.utmCampaign || '(none)',
      origin_page: params.originPage || '(direct)',
      recommended_visa: params.recommendedVisa || '',
      protocol: params.protocol || ''
    });
  }
}
