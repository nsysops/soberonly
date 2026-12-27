// Strictly sober sample data used for social modules before v3 Postgres tables
// are migrated or when a guest previews the experience.
// Zero alcohol events, zero dashes in prose, zero emojis.

export const SEED_FEATURED_EVENTS = [
  {
    id: 'nye-orbit-local',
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
    note: 'Alcohol free celebration with potluck at 7:30 PM and dancing starting at 9 PM. Community verified sober event.',
    source: 'The Church Arthouse',
    checked: '2026-12-26',
    url: 'https://www.eventbrite.com/e/nye-soul-orbit-a-sober-dance-celebration-tickets-2006091955040',
    img: './images/venue.jpg',
    going: 24,
    lfc: 5,
    friends: ['N', 'M', 'J', 'S']
  },
  {
    id: 'sunday-espresso',
    title: 'Sunday Espresso & Mocktails',
    kind: 'Social',
    social: 'Coffee hang',
    date: '2026-12-27',
    time: '11:00',
    place: 'Sozo Coffee House',
    address: '1314 Jones St',
    city: 'Omaha',
    note: 'Morning espresso, citrus spritzes, and easy conversation in the Old Market. New faces always welcome.',
    source: 'Community submitted',
    checked: '2026-12-26',
    url: 'https://www.facebook.com/SoberOnly/',
    img: './images/cafe.jpg',
    going: 15,
    lfc: 2,
    friends: ['P', 'T', 'B']
  },
  {
    id: 'sat-pickleball',
    title: 'Saturday Sober Pickleball',
    kind: 'Activity',
    social: 'Active',
    date: '2027-01-02',
    time: '10:30',
    place: 'Westside Community Center',
    address: '3534 S 108th St',
    city: 'Omaha',
    note: 'Casual doubles rotation. Show up solo and we pair everyone up. Extra paddles available.',
    source: 'Crew outing',
    checked: '2026-12-26',
    url: 'https://www.facebook.com/SoberOnly/',
    img: './images/pickleball.jpg',
    going: 12,
    lfc: 1,
    friends: ['J', 'C']
  },
  {
    id: 'faith-cr-thurs',
    title: 'Celebrate Recovery Night',
    kind: 'Faith',
    social: 'Faith based',
    date: '2026-12-31',
    time: '19:00',
    place: 'Christ The King Church',
    address: '654 S 86th St',
    city: 'Omaha',
    note: 'Optional faith based recovery gathering with worship, teaching, and small share groups.',
    source: 'Organizer verified',
    checked: '2026-12-26',
    url: 'https://www.facebook.com/SoberOnly/',
    going: 22,
    lfc: 2,
    friends: ['A']
  }
];

export const SEED_LFC = [
  { id: 'l1', name: 'Maya', c: '#FF5A2C', badge: 'Founding Member', ev: 'Saturday Candlelight', when: 'Tonight · 9:30 PM', note: 'Anyone want to walk in together? I will be at the side door at 9:20.', size: 4, joined: 2 },
  { id: 'l2', name: 'Jordan', c: '#2F5BEA', badge: 'Beta Tester', ev: 'Open to anything', when: 'Tonight · until 11 PM', note: 'Free and looking for something fun. Bowling, coffee, or a late movie?', size: 4, joined: 1 },
  { id: 'l3', name: 'Dev', c: '#1E7A55', badge: 'New in town', ev: 'Sunday Espresso & Mocktails', when: 'Tomorrow · 11:00 AM', note: 'Just moved here from Denver. First time going and would love a friendly face.', size: 2, joined: 0 },
  { id: 'l4', name: 'Tessa', c: '#B4531F', badge: 'Crew host', ev: 'NYE Soul Orbit', when: 'Thu, Dec 31 · 8:00 PM', note: 'Putting together a group of 6 for New Year night. Potluck dish ready.', size: 6, joined: 4 }
];

export const SEED_CREWS = [
  { id: 'c1', name: 'Weekend Run Club', n: 18, max: 20, next: 'Sat 9 AM · Riverfront', seats: '2 seats left', c: '#FF5A2C' },
  { id: 'c2', name: 'Sober Concert Squad', n: 14, max: 20, next: 'Jan 9 · Slowdown', seats: '5 seats left', c: '#2F5BEA' },
  { id: 'c3', name: 'After Meeting Coffee', n: 20, max: 20, next: 'Tue 8:30 PM · Sozo', seats: 'Crew full', c: '#1E7A55' },
  { id: 'c4', name: 'Game Night Regulars', n: 11, max: 20, next: 'Thu 7 PM · Benson', seats: '4 seats left', c: '#B4531F' }
];

export const SEED_MILESTONES = [
  { id: 'm1', name: 'Jordan', c: '#2F5BEA', what: '1 year', when: 'Tomorrow', cheers: 38 },
  { id: 'm2', name: 'Maya', c: '#FF5A2C', what: '6 months', when: 'Today', cheers: 24 },
  { id: 'm3', name: 'Chris', c: '#1E7A55', what: '30 days', when: 'Yesterday', cheers: 51 },
  { id: 'm4', name: 'Priya', c: '#B4531F', what: '5 years', when: 'Dec 23', cheers: 67 }
];

export const SEED_FB_POSTS = [
  { title: 'NYE Soul Orbit sober dance', body: 'Dec 31 at The Church Arthouse. Potluck at 7:30 PM and dancing at 9 PM. Zero alcohol, all energy.', likes: 86, comments: 14, when: '2h' },
  { title: 'Sunday coffee crew hit 20 people', body: 'What started as three of us after a meeting is now a full table every single week. Thank you Omaha.', likes: 142, comments: 27, when: '1d' },
  { title: 'Nationwide city hubs rolling out', body: 'Lincoln, Chicago, Denver, Kansas City, and more are lined up next. Vote for your city inside the app.', likes: 98, comments: 19, when: '3d' }
];

export const SEED_PEOPLE = [
  { id: 'p1', name: 'Maya', badge: 'Founding Member', c: '#FF5A2C', free: 'Coffee before Candlelight', ride: 'Can drive 2', interests: ['Coffee', 'Live music', 'Outdoors'] },
  { id: 'p2', name: 'Jordan', badge: 'Beta Tester', c: '#2F5BEA', free: 'Pickleball or bowling', ride: 'Need a ride', interests: ['Pickleball', 'Board games', 'Coffee'] },
  { id: 'p3', name: 'Dev', badge: 'New in town', c: '#1E7A55', free: 'Sunday Espresso patio', ride: 'Can drive 1', interests: ['Coffee', 'Outdoors', 'Board games'] },
  { id: 'p4', name: 'Tessa', badge: 'Community Scout', c: '#B4531F', free: 'NYE Soul Orbit group', ride: 'Can drive 3', interests: ['Live music', 'Pickleball', 'Outdoors'] },
  { id: 'p5', name: 'Sam', badge: 'Original Tester', c: '#121318', free: 'Board games Thursday', ride: 'Meeting there', interests: ['Board games', 'Coffee'] }
];

export const SEED_INBOX = [
  { id: 'i1', type: 'City request', ctx: 'Austin, iPhone', text: 'Please launch Austin next, our sober run group has 40 people ready.', done: false },
  { id: 'i2', type: 'Listing correction', ctx: 'Omaha, Android', text: 'Millard Nooner moved to Room 204 downstairs.', done: false }
];

export const SEED_PENDING_SUBMISSIONS = [
  { id: 'sub-bowl', cat: 'activity', kind: 'Activity', social: 'Active', title: 'Friday Sober Bowling Night', date: '2027-01-02', time: '20:00', place: 'Maple Lanes', city: 'Omaha', note: 'Weekly alcohol free lanes reserved for sober locals. Shoe rental included.', src: 'Pending review', going: 4, lfc: 2, friends: ['J'] }
];

export const DIGEST_INTERESTS = ['Nightlife', 'Coffee', 'Outdoors', 'Games', 'Music', 'Fitness', 'Meetings', 'Faith'];
export const CHEER_REACTIONS = ['Proud of you', 'Coffee on me', 'Let us celebrate'];
export const AV_COLORS = ['#FF5A2C', '#2F5BEA', '#1E7A55', '#B4531F', '#121318', '#6A6C76'];
