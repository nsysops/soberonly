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

// Clearly labeled example previews shown ONLY when real community data is empty.
// Never impersonate real members or use fictional personas. Disappear automatically once real posts exist.
export const EXAMPLE_LFC_PREVIEWS = [
  {
    id: 'ex-lfc-coffee',
    initial: 'C',
    label: 'Coffee meetup',
    color: '#FF5A2C',
    event: 'Afternoon Coffee & Chat',
    when: 'Example: Sat, 10:00 AM',
    note: 'Open to grabbing coffee near downtown and welcoming anyone new to the city.',
    spotsLabel: '2 of 4 spots'
  },
  {
    id: 'ex-lfc-walk',
    initial: 'W',
    label: 'Walk & talk',
    color: '#1E7A55',
    event: 'RiverFront Loop Walk',
    when: 'Example: Sun, 2:00 PM',
    note: 'Easy pace walk along the park path. Dress warm and meet by the main stairs.',
    spotsLabel: '3 of 6 spots'
  },
  {
    id: 'ex-lfc-games',
    initial: 'G',
    label: 'Game night',
    color: '#2F5BEA',
    event: 'Board Games & Trivia',
    when: 'Example: Fri, 7:00 PM',
    note: 'Casual table games at a bright alcohol free venue. Happy to teach the rules.',
    spotsLabel: '1 of 2 spots'
  }
];

export const EXAMPLE_CREW_PREVIEWS = [
  {
    id: 'ex-crew-coffee',
    title: 'Sunday Morning Coffee Walk',
    area: 'Central Omaha',
    note: 'Weekly morning coffee and park walk. Zero public attendee roster.',
    membersLabel: '5 of 20 members'
  },
  {
    id: 'ex-crew-pickleball',
    title: 'West Omaha Pickleball',
    area: 'West Omaha',
    note: 'Beginner friendly open play on weekends. Spare paddles available.',
    membersLabel: '6 of 20 members'
  }
];

export const EXAMPLE_MILESTONE_PREVIEWS = [
  {
    id: 'ex-ms-90',
    initial: 'M',
    label: 'Shared by a friend',
    milestone: '90 days alcohol free',
    cheers: 5
  },
  {
    id: 'ex-ms-1yr',
    initial: 'S',
    label: 'Shared with members',
    milestone: '1 year sober',
    cheers: 7
  }
];

// Kept empty by design: production never displays fictional people, crews, or attendance.
export const SEED_FEATURED_EVENTS = REAL_OMAHA_FALLBACK_EVENTS;
export const SEED_LFC = [];
export const SEED_CREWS = [];
export const SEED_MILESTONES = [];
export const SEED_FB_POSTS = [];
export const SEED_PEOPLE = [];
export const SEED_INBOX = [];
export const SEED_PENDING_SUBMISSIONS = [];
