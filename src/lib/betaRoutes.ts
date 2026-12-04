import {
  isBetaSurfaceDeferred,
  isLocalChangaPreview,
  type BetaSurface,
} from '../../config/betaScope';
import { CHANGA_ADMIN_PATH, isLocalChangaPilotUi } from './changaPilotUi';

type RouteEntry = { kind: 'core' } | { kind: 'deferred'; surface: BetaSurface; feature: string };

export const CHANGA_PREVIEW_PATHS = {
  tasks: '/dashboard/changa',
  campaigns: '/dashboard/changa-campaigns',
  review: '/dashboard/validate',
  activity: '/dashboard/changa-activity',
  editor: '/dashboard/add-contribution',
} as const;

export const CHANGA_PILOT_PATHS: ReadonlySet<string> = new Set([
  CHANGA_PREVIEW_PATHS.tasks,
  CHANGA_PREVIEW_PATHS.campaigns,
  CHANGA_PREVIEW_PATHS.review,
  CHANGA_PREVIEW_PATHS.activity,
  CHANGA_PREVIEW_PATHS.editor,
  CHANGA_ADMIN_PATH,
  '/dashboard/moderation-dashboard',
  '/dashboard/moderation-log',
  '/dashboard/review-entry',
  '/dashboard/contributions',
  '/dashboard/changa-validate',
  '/dashboard/challenges',
]);

export type ChangaPreviewView = keyof typeof CHANGA_PREVIEW_PATHS;

const changaPreviewViews: Readonly<Partial<Record<string, ChangaPreviewView>>> = {
  [CHANGA_PREVIEW_PATHS.tasks]: 'tasks',
  [CHANGA_PREVIEW_PATHS.campaigns]: 'campaigns',
  [CHANGA_PREVIEW_PATHS.review]: 'review',
  [CHANGA_PREVIEW_PATHS.activity]: 'activity',
  [CHANGA_PREVIEW_PATHS.editor]: 'editor',
  '/dashboard/contributions': 'tasks',
  '/dashboard/changa-validate': 'review',
  '/dashboard/challenges': 'campaigns',
};

export type DashboardRouteDecision =
  RouteEntry | { kind: 'changa-preview'; view: ChangaPreviewView } | { kind: 'unknown' };

const core = { kind: 'core' } as const;
const deferred = (surface: BetaSurface, feature: string): RouteEntry => ({
  kind: 'deferred',
  surface,
  feature,
});

/** Exact policy for every current dashboard page and its single-segment fallback alias. */
export const DASHBOARD_ROUTE_POLICY: Readonly<Record<string, RouteEntry>> = Object.freeze({
  '/dashboard': core,
  '/dashboard/add-challenge': deferred('social', 'Challenges'),
  [CHANGA_PREVIEW_PATHS.editor]: deferred('changa', 'Changa contributions'),
  '/dashboard/all-achievements': core,
  '/dashboard/analytics': deferred('social', 'Analytics'),
  '/dashboard/challenge-created': deferred('social', 'Challenges'),
  '/dashboard/challenge-details': deferred('social', 'Challenges'),
  '/dashboard/challenge-winners': deferred('social', 'Challenges'),
  '/dashboard/challenges': deferred('social', 'Challenges'),
  [CHANGA_ADMIN_PATH]: deferred('changa', 'Changa administration'),
  [CHANGA_PREVIEW_PATHS.activity]: deferred('changa', 'Changa activity'),
  '/dashboard/change-password': core,
  '/dashboard/coming-soon': deferred('social', 'Community features'),
  '/dashboard/comments': deferred('social', 'Community comments'),
  '/dashboard/communities': deferred('social', 'Communities'),
  '/dashboard/compose-post': deferred('social', 'Community posts'),
  '/dashboard/contact-info': deferred('social', 'Community contacts'),
  '/dashboard/contributions': deferred('changa', 'Changa contributions'),
  '/dashboard/curation': deferred('changa', 'Changa review tools'),
  '/dashboard/direct-message': deferred('social', 'Direct messages'),
  '/dashboard/discover': core,
  '/dashboard/rada': core,
  '/dashboard/edit-profile': core,
  '/dashboard/feed': core,
  '/dashboard/group-view': deferred('social', 'Groups'),
  '/dashboard/guest-profile': deferred('social', 'Community profiles'),
  '/dashboard/idea-submitted': deferred('social', 'Challenges'),
  '/dashboard/manage-entries': deferred('changa', 'Changa review tools'),
  '/dashboard/maktaba': core,
  '/dashboard/messages': deferred('social', 'Messages'),
  '/dashboard/moderation-application': deferred('changa', 'Changa review tools'),
  '/dashboard/moderation-dashboard': deferred('changa', 'Changa review tools'),
  '/dashboard/moderation-log': deferred('changa', 'Changa review tools'),
  '/dashboard/new-community': deferred('social', 'Communities'),
  '/dashboard/new-contact': deferred('social', 'Community contacts'),
  '/dashboard/new-group': deferred('social', 'Groups'),
  '/dashboard/notifications': deferred('social', 'Community notifications'),
  '/dashboard/password-changed': core,
  '/dashboard/people-to-follow': deferred('social', 'People discovery'),
  '/dashboard/post-thread': deferred('social', 'Community posts'),
  '/dashboard/privacy-policy': core,
  '/dashboard/profile': core,
  '/dashboard/proverb-detail': deferred('social', 'Community content'),
  '/dashboard/review-entry': deferred('changa', 'Changa review tools'),
  '/dashboard/saved-conversations': core,
  '/dashboard/settings': core,
  '/dashboard/settings/all': core,
  '/dashboard/settings/account': core,
  '/dashboard/settings/appearance': core,
  '/dashboard/settings/blocked': core,
  '/dashboard/settings/data': core,
  '/dashboard/settings/feedback': core,
  '/dashboard/settings/help': core,
  '/dashboard/settings/languages': core,
  '/dashboard/settings/muted': core,
  '/dashboard/settings/notifications': core,
  '/dashboard/settings/privacy': core,
  '/dashboard/story-detail': deferred('social', 'Community content'),
  '/dashboard/submit-entry': deferred('changa', 'Changa contributions'),
  '/dashboard/suggest-challenge': deferred('social', 'Challenges'),
  '/dashboard/suggest-link': deferred('social', 'Community links'),
  '/dashboard/terms-of-service': core,
  [CHANGA_PREVIEW_PATHS.review]: deferred('changa', 'Changa review tools'),
  '/dashboard/video-call': deferred('calls', 'Video calls'),
  '/dashboard/voice-call': deferred('calls', 'Voice calls'),
  '/dashboard/word-detail': deferred('social', 'Community content'),
  // The [slug] page also exposes enum-based one-segment aliases. Keep its
  // supported core aliases explicit; every other alias is gated or unknown.
  '/dashboard/settings-account': core,
  '/dashboard/settings-appearance': core,
  '/dashboard/settings-notifications': core,
  '/dashboard/settings-privacy': core,
  '/dashboard/settings-help': core,
  '/dashboard/settings-blocked': core,
  '/dashboard/settings-muted': core,
  '/dashboard/settings-data': core,
  '/dashboard/manage-languages': core,
  [CHANGA_PREVIEW_PATHS.tasks]: deferred('changa', 'Changa contributions'),
  [CHANGA_PREVIEW_PATHS.campaigns]: deferred('changa', 'Changa campaigns'),
  '/dashboard/changa-validate': deferred('changa', 'Changa review tools'),
  '/dashboard/dm-list': deferred('social', 'Direct messages'),
});

export function getDashboardRouteDecision(pathname: string): DashboardRouteDecision {
  const normalized = pathname.replace(/\/$/, '') || '/';
  if (Object.hasOwn(DASHBOARD_ROUTE_POLICY, normalized)) {
    const decision = DASHBOARD_ROUTE_POLICY[normalized];
    if (
      decision.kind === 'deferred' &&
      (decision.surface === 'changa' || normalized === '/dashboard/challenges')
    ) {
      const view = changaPreviewViews[normalized];
      if (isLocalChangaPreview) return view ? { kind: 'changa-preview', view } : decision;
      if (isLocalChangaPilotUi) return CHANGA_PILOT_PATHS.has(normalized) ? core : decision;
      return decision;
    }
    if (decision.kind === 'deferred' && !isBetaSurfaceDeferred(decision.surface)) {
      return core;
    }
    return decision;
  }

  // The app's [slug] page only matches one additional segment. Multi-segment
  // and unlisted aliases remain unknown and never mount the catch-all screen.
  if (normalized.startsWith('/dashboard/')) {
    const slug = normalized.slice('/dashboard/'.length);
    if (slug && !slug.includes('/')) return { kind: 'unknown' };
  }
  return { kind: 'unknown' };
}
