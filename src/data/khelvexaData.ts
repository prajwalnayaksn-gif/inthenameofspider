import {
  AthleteProfile,
  CommunityPost,
  ContactRequestItem,
  EventRegistrationRecord,
  NotificationItem,
  PackagePricingConfig,
  PaymentRecordItem,
  SafetyReportItem,
  SportsEvent,
  SupportedSport,
  VerificationQueueItem,
} from '../types/khelvexa';

export const DEFAULT_PACKAGE_PRICING: PackagePricingConfig = {
  basicPriceInr: 0,
  featuredPriceInr: 1499,
  sponsoredPriceInr: 3999,
};

// Keep hero banner asset paths only; unused placeholder JPEGs are never imported into the JS bundle.
export const ASSETS = {
  heroSprinter: './src/assets/images/hero_indian_sprinter_1796194053409.jpg',
  athleticsTrack: './src/assets/images/event_athletics_track_1796194054288.jpg',
};

export const INITIAL_ATHLETES: AthleteProfile[] = [];
export const INITIAL_POSTS: CommunityPost[] = [];
export const INITIAL_EVENTS: SportsEvent[] = [];
export const INITIAL_CONTACT_REQUESTS: ContactRequestItem[] = [];
export const INITIAL_EVENT_REGISTRATIONS: EventRegistrationRecord[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];
export const INITIAL_VERIFICATION_QUEUE: VerificationQueueItem[] = [];
export const INITIAL_SAFETY_REPORTS: SafetyReportItem[] = [];
export const INITIAL_PAYMENTS: PaymentRecordItem[] = [];

export const SUCCESS_STORIES: Array<{
  id: string;
  name: string;
  sport: SupportedSport;
  location: string;
  avatarUrl: string;
  quote: string;
  beforeMetric: string;
  outcomeMetric: string;
}> = [];
