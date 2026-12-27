// Real verified Omaha fallback and shared UI constants.
// Zero fictional members, crews, milestones, or fabricated attendance counts.
// Zero hardcoded faith/optional program strings.

export const REAL_OMAHA_FALLBACK_EVENTS = [
  {
    id: 'ev-soul-orbit-20261231',
    title: 'NYE Soul Orbit',
    kind: 'Social',
    social: 'Sober dance',
    date: '2026-12-31',
    time: '19:30',
    endDate: '2027-01-01',
    end: '00:30',
    place: 'The Church Arthouse',
    address: '3101 S 20th St',
    city: 'Omaha',
    note: 'The organizer describes this as a sober celebration. Bring something to share for the potluck at 7:30 PM. Dancing starts at 9 PM. Adult tickets listed at $21 in advance or $25 at the door. Confirm availability with the organizer.',
    source: 'The Church Arthouse',
    checked: '2026-12-26',
    url: 'https://www.eventbrite.com/e/nye-soul-orbit-a-sober-dance-celebration-tickets-2006091955040',
    img: './images/venue.jpg',
    organizerReviewed: true
  }
];

export const PROFILE_INTERESTS = [
  'coffee',
  'walking',
  'running',
  'games',
  'music',
  'pickleball',
  'outdoors',
  'newcomers'
];

export const DIGEST_INTERESTS = [
  'Nightlife',
  'Coffee',
  'Outdoors',
  'Games',
  'Music',
  'Fitness',
  'Meetings'
];

export const CHEER_REACTIONS = ['Proud of you', 'Coffee on me', 'Let us celebrate'];
export const AV_COLORS = ['#FF5A2C', '#2F5BEA', '#1E7A55', '#B4531F', '#121318', '#6A6C76'];

// Kept empty by design: production never displays fictional people, crews, or example counts.
export const SEED_FEATURED_EVENTS = REAL_OMAHA_FALLBACK_EVENTS;
export const SEED_LFC = [];
export const SEED_CREWS = [];
export const SEED_MILESTONES = [];
export const SEED_FB_POSTS = [];
export const SEED_PEOPLE = [];
export const SEED_INBOX = [];
export const SEED_PENDING_SUBMISSIONS = [];
