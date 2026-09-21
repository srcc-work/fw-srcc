// Seeds the `landing` frontend's real hardcoded copy into the DB, so admin
// can edit it via the site-content API instead of it living in component
// source. Run once (or re-run any time - every write is idempotent):
//
//   cd services && bun run scripts/seedLandingContent.ts
//
// - The 6 dedicated tables (testimonials/teamMembers/socialLinks/aboutValues/
//   aboutCommitments/siteSettings) are cleared and re-inserted on every run -
//   they only ever held this seed data, no admin edits exist to preserve yet.
// - `landingSections` rows are upserted via onConflictDoUpdate on
//   (page, sectionKey), so re-running after an admin has already edited a
//   row through the admin panel would stomp their edit back to this default -
//   intentional for now (this script is the only content source so far), but
//   don't re-run blindly once admin editing is actually in use.
import { db } from '../shared/db';
import {
  testimonials, teamMembers, socialLinks, aboutValues, aboutCommitments, siteSettings, landingSections,
} from '../shared/schema';
import { sql } from 'drizzle-orm';

async function seedTestimonials() {
  await db.delete(testimonials);
  const rows = await db.insert(testimonials).values([
    {
      quote: "In other institutes with 150 students in a hall, you can't ask a question without feeling lost. At SRCC, my Accounts teacher knew my ledger-posting mistake before I'd even finished my weekly test.",
      name: 'Rohan Sharma',
      role: 'Achiever XII, Class of 2025',
      rating: 5,
      sortOrder: 0,
      isVisible: true,
    },
    {
      quote: "The auto-recording alone saved hours every week - I used to email for notes after missing a class. Now I just log in and watch it myself, chapter markers and all.",
      name: 'Ananya Deshmukh',
      role: 'Pace XII, Class of 2025',
      rating: 5,
      sortOrder: 1,
      isVisible: true,
    },
    {
      quote: "Fee collection used to mean chasing parents on WhatsApp every month. Now it's one ledger per cohort and the dashboard tells us exactly who's paid.",
      name: 'Meera Krishnan',
      role: 'Director, Achiever Commerce Academy',
      rating: 5,
      sortOrder: 2,
      isVisible: true,
    },
  ]).returning();
  return rows.length;
}

async function seedTeamMembers() {
  await db.delete(teamMembers);
  const rows = await db.insert(teamMembers).values([
    {
      name: 'Prof. Arvind Sinha',
      role: 'Founding Director & Accounts Chair',
      bio: "Founded SRCC on one principle: every topic taught is tracked to mastery, not just covered. Authored SRCC's internal Accounts workbook series, still used across every Achiever and Pace batch.",
      imageUrl: 'faculty-founder',
      sortOrder: 0,
      isVisible: true,
    },
    {
      name: 'Dr. Kavita Rao',
      role: 'Dean of Academics & Test-Series Architect',
      bio: "Designed SRCC's topic-tagged weak-point matrix, tracking error patterns across every test series. Directly supervises test-series calibration for both Achiever and Pace cohorts.",
      imageUrl: 'faculty-female-1',
      sortOrder: 1,
      isVisible: true,
    },
  ]).returning();
  return rows.length;
}

async function seedSocialLinks() {
  await db.delete(socialLinks);
  const rows = await db.insert(socialLinks).values([
    { platform: 'instagram', label: 'Instagram', href: '#', sortOrder: 0, isVisible: true },
    { platform: 'youtube', label: 'YouTube', href: '#', sortOrder: 1, isVisible: true },
    { platform: 'x', label: 'X (Twitter)', href: '#', sortOrder: 2, isVisible: true },
  ]).returning();
  return rows.length;
}

async function seedAboutValues() {
  await db.delete(aboutValues);
  const rows = await db.insert(aboutValues).values([
    {
      icon: 'UserMultiple1',
      title: 'Uncompromising small cohorts',
      description: "A strict 40-student cap per batch. Every faculty chair knows every student's name, test variance and weak topics.",
      sortOrder: 0,
      isVisible: true,
    },
    {
      icon: 'Hat1',
      title: 'Named faculty, every class',
      description: "Subject chairs deliver the core lectures themselves. We don't hand off foundational teaching to rotating assistants.",
      sortOrder: 1,
      isVisible: true,
    },
    {
      icon: 'ClockThree',
      title: 'Same-day doubt resolution',
      description: 'Doubt tickets are tracked New to Resolved inside the platform, with a same-day answer target, not a weekly office hour.',
      sortOrder: 2,
      isVisible: true,
    },
    {
      icon: 'Table2',
      title: 'First-principles Commerce',
      description: 'Ledgers, case studies and real filings - not memorised formats. Students learn to reason through a problem, not recall a template.',
      sortOrder: 3,
      isVisible: true,
    },
    {
      icon: 'BarChartSquare',
      title: 'Topic-level diagnostics',
      description: 'Every test series is topic-tagged, so a weak-point heatmap is available after every attempt, not just a final score.',
      sortOrder: 4,
      isVisible: true,
    },
    {
      icon: 'Heart',
      title: 'Academic dignity',
      description: 'No public shaming, no forced comparison boards. Feedback is direct, private and constructive.',
      sortOrder: 5,
      isVisible: true,
    },
  ]).returning();
  return rows.length;
}

async function seedAboutCommitments() {
  await db.delete(aboutCommitments);
  const rows = await db.insert(aboutCommitments).values([
    { text: 'Fixed 40-student maximum per batch', sortOrder: 0, isVisible: true },
    { text: 'Zero unresolved doubts before end of day', sortOrder: 1, isVisible: true },
    { text: '100% original, topic-tagged questions', sortOrder: 2, isVisible: true },
  ]).returning();
  return rows.length;
}

async function seedSiteSettings() {
  const rows = await db.insert(siteSettings).values({
    id: 'default',
    missionBadge: 'Commerce coaching since 1998',
    missionTitle: 'Built for rigour, run for the top 1% of Commerce aspirants.',
    missionDescription: 'SRCC was founded on one unbending rule: small cohorts, named faculty, and every class recorded and measured - not mass-produced batches with rotating assistants.',
    contactEmail: 'hello@srcc.example',
    contactResponseTime: '< 2 hours',
    officeAddress: 'University Enclave, North Campus Hub, New Delhi 110007',
    officeLat: 28.6975,
    officeLng: 77.2140,
  }).onConflictDoUpdate({
    target: siteSettings.id,
    set: {
      missionBadge: sql`excluded.mission_badge`,
      missionTitle: sql`excluded.mission_title`,
      missionDescription: sql`excluded.mission_description`,
      contactEmail: sql`excluded.contact_email`,
      contactResponseTime: sql`excluded.contact_response_time`,
      officeAddress: sql`excluded.office_address`,
      officeLat: sql`excluded.office_lat`,
      officeLng: sql`excluded.office_lng`,
      updatedAt: new Date(),
    },
  }).returning();
  return rows.length;
}

interface SectionSeed {
  page: string;
  sectionKey: string;
  payload: unknown;
}

const SECTIONS: SectionSeed[] = [
  // --- home ---------------------------------------------------------------
  {
    page: 'home',
    sectionKey: 'hero',
    payload: {
      badgeLabel: 'Commerce coaching, Achiever & Pace',
      enrolledLabel: '840+ students enrolled',
      headlinePrefix: 'Engineered for the top ranks. ',
      headlineHighlight: 'Commerce mastery, with rigor.',
      description: "Small-cohort live classes over a shared whiteboard, auto-recorded so no lecture is ever missed, topic-tracked course plans, and weak-point test analysis - everything an Achiever or Pace aspirant needs from admission to result day.",
      primaryCta: 'Book free counselling',
      secondaryCta: 'Explore Achiever & Pace batches',
      trustBullets: [
        'Capped 45-student cohorts, not mega-batches',
        'Direct faculty mentorship, every subject',
        'Every live class auto-recorded, zero missed lectures',
      ],
      statBadgeTitle: '96% test-series completion',
      statBadgeSubtitle: 'Across all Achiever cohorts',
    },
  },
  {
    page: 'home',
    sectionKey: 'stats',
    payload: [
      { value: '840+', label: 'Students enrolled', caption: 'Across Achiever & Pace, XI and XII' },
      { value: '32', label: 'Faculty across Commerce', caption: 'Accounts, BST, Economics, Applied Maths' },
      { value: '96%', label: 'Test-series completion', caption: 'Topic-tagged weak-point analysis' },
      { value: '1,200+', label: 'Recorded classes on file', caption: 'Auto-recorded, zero missed lectures' },
    ],
  },
  {
    page: 'home',
    sectionKey: 'features',
    payload: [
      {
        iconKey: 'WaveformLines', tone: 'orange',
        title: 'Live interactive smart-classes',
        description: "LiveKit classrooms with a shared whiteboard - real-time polls, live derivations and screenshare, synced to every student's device.",
        link: 'Explore live classrooms',
      },
      {
        iconKey: 'Hat1', tone: 'navy',
        title: 'Expert Commerce faculty',
        description: 'Led by named subject chairs across Accounts, Business Studies, Economics and Applied Maths - permanent faculty, not rotating assistants.',
        link: 'View faculty council',
      },
      {
        iconKey: 'BarChartSquare', tone: 'emerald',
        title: 'Test series & weak-point analysis',
        description: 'Objective and subjective test series with topic-tagged questions, so every student sees exactly which topic is holding their score back.',
        link: 'See the test engine',
      },
      {
        iconKey: 'Message1', tone: 'violet',
        title: 'Doubt desk, same-day resolution',
        description: 'Post a question with a file attachment to the doubt queue - teachers track it New to Resolved, right inside the class workflow.',
        link: 'See doubt workflow',
      },
      {
        iconKey: 'Video', tone: 'amber',
        title: 'Every class, auto-recorded',
        description: "No student misses a lecture - every live session records automatically and lands in that batch's course library within minutes.",
        link: 'Browse recordings library',
      },
      {
        iconKey: 'Shield1Check', tone: 'rose',
        title: 'Certificates & credentialing',
        description: 'Batch-completion and merit certificates, issued manually or auto-triggered by attendance and score thresholds.',
        link: 'View certificate program',
      },
    ],
  },
  {
    page: 'home',
    sectionKey: 'programs',
    payload: [
      {
        name: 'Achiever XI', tag: '2-year intensive track',
        description: 'Foundational rigor for a 2-year run at the top rank bracket, taught from first principles.',
        subjects: ['Accounts', 'Business Studies', 'Economics', 'Applied Maths'],
        featured: false,
      },
      {
        name: 'Achiever XII', tag: 'Flagship track',
        description: 'High-velocity board + Commerce foundation acceleration for the final year before results.',
        subjects: ['Accounts', 'Business Studies', 'Economics', 'Applied Maths'],
        featured: true,
      },
      {
        name: 'Pace XI', tag: 'Steady-depth track',
        description: 'Core Commerce without Applied Maths, at a steadier pace built for depth over speed.',
        subjects: ['Accounts', 'Business Studies', 'Economics'],
        featured: false,
      },
      {
        name: 'Pace XII', tag: 'Steady-depth track',
        description: 'Final-year Commerce foundation, same steady cadence, exam-ready by result day.',
        subjects: ['Accounts', 'Business Studies', 'Economics'],
        featured: false,
      },
    ],
  },
  {
    page: 'home',
    sectionKey: 'personas',
    payload: [
      {
        iconKey: 'Hat1', tone: 'orange', title: 'For aspirants',
        description: 'An uncompromising academic suite - live lectures, an instant doubt desk, topic-tagged test series and a full recordings library.',
        bullets: [
          'Doubt tickets tracked New to Resolved',
          'Topic-level weak-point heatmap after every test',
          'Full lecture replays with chapter markers',
        ],
        link: 'Student portal',
      },
      {
        iconKey: 'TrendUp2', tone: 'navy', title: 'For faculty',
        description: 'Focus purely on teaching - automated roll-call, course-plan pacing trackers and a real per-batch earnings ledger.',
        bullets: [
          'One-click go-live, recording starts automatically',
          'Course-plan topic tracker feeds student view directly',
          'Per-batch earnings, not a flat payout list',
        ],
        link: 'Teacher portal',
      },
      {
        iconKey: 'Shield1Check', tone: 'emerald', title: 'For admins',
        description: 'Total centre visibility - enrollment funnel, fee ledger per cohort, certificates, library and broadcast tools in one place.',
        bullets: [
          'Manual-approve enrollment before invite-link issuance',
          'One fee ledger per cohort, collection status at a glance',
          'Mass multi-channel broadcast centre',
        ],
        link: 'Admin portal',
      },
    ],
  },
  {
    page: 'home',
    sectionKey: 'cta-banner',
    payload: {
      title: 'Ready to bring your batches onto one system?',
      subtitle: 'Leave your number - admissions will call back to walk you through Achiever & Pace batches, fees and enrollment.',
      ctaLabel: 'Request callback',
      phone: '+91 00000 00000',
      email: 'hello@srcc.example',
    },
  },
  {
    page: 'home',
    sectionKey: 'faq',
    payload: [
      {
        question: 'How do I enroll my child?',
        answer: "Enrollment goes through admin, not a public sign-up form - reach out via the contact form below and we'll set up the account directly in the correct batch and section.",
      },
      {
        question: 'What happens if we miss a live class?',
        answer: 'Every live class is recorded automatically and shows up in the student dashboard shortly after it ends, so a missed class is never a lost class.',
      },
      {
        question: 'Can we switch from Pace to Achiever later?',
        answer: 'Yes - batch-change requests are reviewed by admin and, once approved, move the student into the new cohort from the next billing cycle.',
      },
      {
        question: 'How is the fee billed?',
        answer: 'Fees are billed per cohort (Achiever or Pace), not per subject - one fee covers every subject in that track. Once enrolled, students get their own login to view and pay fees online at any time.',
      },
      {
        question: 'Do you offer test series outside live classes?',
        answer: "Yes - objective and subjective test series are available from each student's Performance tab, with topic-level weak-point analysis after every attempt.",
      },
    ],
  },
  // --- about ----------------------------------------------------------------
  {
    page: 'about',
    sectionKey: 'hero',
    payload: {
      badgeText: 'Commerce coaching since 1998',
      headline: 'Built for rigour, run for the top 1% of Commerce aspirants.',
      description: 'SRCC was founded on one unbending rule: small cohorts, named faculty, and every class recorded and measured - not mass-produced batches with rotating assistants.',
      pills: [
        { dot: 'bg-emerald-500', label: 'Max 40 students per cohort' },
        { dot: 'bg-[#F87B1B]', label: 'Named Commerce faculty board' },
        { dot: 'bg-blue-500', label: '96% test-series completion' },
      ],
      primaryCta: 'Explore Achiever & Pace batches',
      secondaryCta: 'Book a campus walkthrough',
      mentoredBadge: '840+ students mentored directly',
      leaderEyebrow: 'Academic leadership',
      leaderName: 'Prof. Arvind Sinha',
      leaderRole: 'Founding Director & Accounts Chair',
      quote: '“Commerce isn’t a memory subject. We teach students to read a balance sheet the way an auditor would - with judgement, not just recall.”',
    },
  },
  {
    page: 'about',
    sectionKey: 'stats',
    payload: [
      { value: '27 yrs', label: 'Institutional heritage', caption: 'Est. 1998, Delhi' },
      { value: '840+', label: 'Active students', caption: 'Across Achiever & Pace, XI and XII' },
      { value: '32', label: 'Named Commerce faculty', caption: 'Accounts, BST, Economics, Applied Maths' },
      { value: '96%', label: 'Test-series completion', caption: 'Topic-tagged weak-point analysis' },
    ],
  },
  {
    page: 'about',
    sectionKey: 'mission-vision',
    payload: [
      {
        iconKey: 'Rocket1', tone: 'orange',
        eyebrow: 'Charter mandate', title: 'Our mission',
        body: 'Replace rote memorisation with first-principles Commerce reasoning - ledgers, case studies and real market data - so every committed student gets faculty attention an elite institute would give its own top scorers.',
        footerLabel: 'Pedagogy of fundamental invariance', footerIconKey: 'Shield1Check',
      },
      {
        iconKey: 'Eye', tone: 'navy',
        eyebrow: 'Long-term vision', title: 'Our vision',
        body: 'Stay India’s most disciplined Commerce coaching institute - where faculty are named mentors, not rotating assistants, and every student’s progress is shaped by real topic-level diagnostics, not a generic monthly report card.',
        footerLabel: 'Academic meritocracy without compromise', footerIconKey: 'StarIcon',
      },
    ],
  },
  {
    page: 'about',
    sectionKey: 'timeline',
    payload: [
      {
        year: '1998', dot: 'bg-[#F87B1B]', tag: 'The founding cohort',
        title: 'SRCC opens with 22 students',
        body: 'Prof. Arvind Sinha opens SRCC with a single Accounts batch of 22 students in a rented Delhi classroom - small enough that every student was known by name from day one.',
      },
      {
        year: '2006', dot: 'bg-[#11224E]', tag: 'Faculty board formed',
        title: 'Named subject chairs for every Commerce discipline',
        body: 'Business Studies, Economics and Applied Maths each get a dedicated subject chair, replacing the single-teacher model with a real faculty board.',
      },
      {
        year: '2014', dot: 'bg-[#F87B1B]', tag: 'The 40-student cap',
        title: 'Institute-wide cohort ceiling locked in',
        body: "As competitors scaled to 200-seat auditoriums, SRCC's academic council passed a permanent cap: no cohort would ever exceed 40 enrolled students.",
      },
      {
        year: '2020', dot: 'bg-[#11224E]', tag: 'Digital infrastructure',
        title: 'Every class moves to live, recorded delivery',
        body: 'Live classrooms with shared whiteboards, automatic recording and topic-tagged test series replace the old paper-only test cycle.',
      },
      {
        year: '2024 & beyond', dot: 'bg-emerald-600', tag: 'Current benchmark',
        title: '96% test-series completion across Achiever & Pace',
        body: "Today's Achiever and Pace batches run on one platform end to end - enrollment, attendance, fees, recordings and certificates, all in one dashboard.",
      },
    ],
  },
  {
    page: 'about',
    sectionKey: 'facilities',
    payload: {
      cards: [
        {
          imageSrc: '/about/campus-collage.jpg',
          imageAlt: 'SRCC lecture theatre and study carrels',
          title: 'Acoustically tuned lecture theatres',
          body: 'Tiered ergonomic seating, individual power sockets and dual high-speed capture for every recorded class.',
        },
        {
          imageSrc: '/about/faculty-male-1.jpg',
          imageAlt: 'Students collaborating over Commerce case studies',
          title: 'Silent study & discussion hubs',
          body: 'Dedicated seminar rooms where students debate case studies with on-duty faculty till 8 PM.',
        },
      ],
      bullets: [
        { iconKey: 'LaptopPhone', title: 'Assigned study cubicles', body: 'Private desks guaranteed for every Achiever XII student.' },
        { iconKey: 'Video', title: '4K smart-boards', body: 'Every classroom fitted for high-fidelity live recording.' },
        { iconKey: 'Globe2', title: 'Biometric attendance', body: 'Automated entry/exit alerts feed straight into the platform.' },
        { iconKey: 'Cookies', title: 'Nutritional cafe lounge', body: 'Hygienic meals planned for sustained focus during long sessions.' },
      ],
    },
  },
  {
    page: 'about',
    sectionKey: 'faculty-board',
    payload: [
      {
        name: 'Prof. Arvind Sinha', subject: 'Accounts Chair', variant: 'orange',
        credentials: 'Founding Director • 27 yrs experience',
        bio: "Authority on financial statement analysis and partnership accounts. Authored SRCC's internal Accounts workbook series.",
        photo: '/about/faculty-founder.jpg',
      },
      {
        name: 'Sanjay Bhatt', subject: 'Business Studies Chair', variant: 'navy',
        credentials: 'MBA, XLRI • 18 yrs experience',
        bio: 'Specialist in principles of management and business finance case studies drawn from live market filings.',
        photo: '/about/faculty-male-1.jpg',
      },
      {
        name: 'Neha Kapoor', subject: 'Economics Chair', variant: 'orange',
        credentials: 'M.A. Economics, DSE • 14 yrs experience',
        bio: 'Focus on Indian economic development and applied statistics, with a strong record in numerical-answer accuracy.',
        photo: null,
      },
      {
        name: 'Vikram Oberoi', subject: 'Applied Maths Chair', variant: 'navy',
        credentials: 'M.Sc. Mathematics • 12 yrs experience',
        bio: 'Builds problem sets from first principles - calculus, probability and linear programming for Commerce students.',
        photo: null,
      },
    ],
  },
  // --- team -------------------------------------------------------------
  {
    page: 'team',
    sectionKey: 'hero',
    payload: {
      badgeText: 'Academic faculty council · 100% named chairs',
      headlinePrefix: "Mentored by SRCC's foremost",
      headlineHighlight: 'Commerce faculty.',
      description: 'At SRCC, teaching is a full-time academic craft. Unlike institutes that rotate hourly contract instructors, every subject wing is led by a permanent, named chair - with a strict 1:15 mentor-to-student ratio and a daily doubt desk.',
      statCardTitle: '100% in-house',
      statCardSubtitle: 'Zero visiting or freelance faculty',
      statBannerTitle: '96% completion',
      statBannerSubtitle: 'Test-series across all cohorts',
      stats: [
        { value: '12', label: 'Permanent faculty chairs', caption: 'Dedicated, full-time educators' },
        { value: '100%', label: 'Named, in-house faculty', caption: 'Zero rotating guest lecturers' },
        { value: '16+ yrs', label: 'Avg. council tenure', caption: 'Deep institutional memory' },
        { value: '840+', label: 'Students mentored', caption: 'Across Achiever & Pace' },
      ],
      departments: ['All chairs (12)', 'Academic leadership', 'Accounts', 'Business Studies', 'Economics & Applied Maths'],
    },
  },
  {
    page: 'team',
    sectionKey: 'leadership-extras',
    payload: [
      {
        tag: 'Founding Director', badge: 'Senior Faculty, 27 yrs',
        rating: '4.99 / 5.0 (600+ reviews)',
        specialization: 'Financial Statements', mentored: '600+ AIR-bracket results',
        link: 'View syllabus matrix',
      },
      {
        tag: 'Academic Dean', badge: 'Head of Pedagogy',
        rating: '4.98 / 5.0 rating',
        specialization: 'Test-Series Design', mentored: '500+ students audited',
        link: 'Explore weak-point methodology',
      },
    ],
  },
  {
    page: 'team',
    sectionKey: 'pedagogy-pillars',
    payload: [
      {
        iconKey: 'UserCircle1', tone: 'navy',
        title: 'Permanent faculty, zero guest lecturers',
        body: "Every chair is under a multi-year institutional commitment. They don't lecture and vanish - office hours are scheduled every weekday for doubt sessions.",
      },
      {
        iconKey: 'Message1', tone: 'orange',
        title: 'Same-day doubt mentorship desk',
        body: 'Doubt-clearing isn’t delegated to junior assistants. Subject chairs personally work the queue during a daily window to resolve step-level misconceptions.',
      },
      {
        iconKey: 'OpenBook', tone: 'navy',
        title: 'In-house authored test series',
        body: 'No recycled question banks. Every test series is freshly written each quarter by the faculty council against the current board exam format.',
      },
    ],
  },
  {
    page: 'team',
    sectionKey: 'faculty-grid',
    payload: {
      eyebrow: 'Permanent faculty chairs',
      title: 'Subject councils & faculty',
      subtitle: 'Every teacher at SRCC runs a daily doubt session and is tracked against the same topic-completion standard as the students they teach.',
      wings: [
        {
          iconKey: 'Table2', title: 'Accounts Wing',
          subtitle: 'Financial statements, partnership accounts & company accounts',
          faculty: [
            {
              name: 'Sanjay Bhatt', tag: 'Accounts Chair', credentials: 'M.Com, Delhi University', experience: '18+ yrs experience',
              role: 'Lead - Financial Statement Analysis',
              bio: 'Transforms multi-step ledger reconciliation into a repeatable step system. Has coached 40+ students to a perfect Accounts board score.',
              tags: ['Partnership Accounts', 'Company Accounts', 'Cash Flow'], mentored: '1,100+ Students',
              photoKey: 'faculty-male-1',
            },
            {
              name: 'CA Rohit Malhotra', tag: 'Auditing Lead', credentials: 'Chartered Accountant', experience: '12+ yrs experience',
              role: 'Specialist - Depreciation & Auditing',
              bio: 'Brings real audit-floor case studies into the classroom so students see how accounting standards apply outside the textbook.',
              tags: ['Depreciation', 'Bank Reconciliation', 'Auditing Basics'], mentored: '780+ Students',
            },
            {
              name: 'Pooja Iyer', tag: 'Accounts Faculty', credentials: 'M.Com, Applied Finance', experience: '9+ yrs experience',
              role: 'Lead - Not-for-Profit & Bills of Exchange',
              bio: 'Runs the weekly ledger-posting clinic that catches the small entry errors that cost the most marks in board exams.',
              tags: ['Bills of Exchange', 'NPO Accounts', 'Rectification'], mentored: '620+ Students',
            },
          ],
        },
        {
          iconKey: 'Briefcase4', title: 'Business Studies Wing',
          subtitle: 'Principles of management, business finance & marketing',
          faculty: [
            {
              name: 'Neha Kapoor', tag: 'Business Studies Chair', credentials: 'MBA, XLRI', experience: '14+ yrs experience',
              role: 'Lead - Principles & Functions of Management',
              bio: 'Builds every case study from real, current market filings rather than recycled textbook examples.',
              tags: ['Management Principles', 'Business Finance', 'Marketing'], mentored: '920+ Students',
            },
            {
              name: 'Karan Mehta', tag: 'BST Faculty', credentials: 'PGDM, IIM Indore', experience: '10+ yrs experience',
              role: 'Specialist - Planning & Organising',
              bio: 'Known for turning dense management-function theory into short, memorable case frameworks.',
              tags: ['Planning', 'Staffing', 'Directing'], mentored: '540+ Students',
            },
            {
              name: 'Divya Menon', tag: 'BST Faculty', credentials: 'M.Com, Business Admin', experience: '8+ yrs experience',
              role: 'Lead - Consumer Protection & Marketing Mix',
              bio: 'Focuses on numerical-answer accuracy for the marketing-mix and financial-management case questions.',
              tags: ['Marketing Mix', 'Consumer Protection', 'Case Studies'], mentored: '410+ Students',
            },
          ],
        },
        {
          iconKey: 'BarChartSquare', title: 'Economics & Applied Maths Wing',
          subtitle: 'Indian economic development, statistics & applied calculus',
          faculty: [
            {
              name: 'Vikram Oberoi', tag: 'Economics Chair', credentials: 'M.A. Economics, DSE', experience: '12+ yrs experience',
              role: 'Lead - Indian Economic Development',
              bio: 'Specialist in applied statistics with a strong record in numerical-answer accuracy across both micro and macro sections.',
              tags: ['National Income', 'Statistics', 'Macroeconomics'], mentored: '980+ Students',
            },
            {
              name: 'Ritu Chawla', tag: 'Applied Maths Chair', credentials: 'M.Sc. Mathematics', experience: '11+ yrs experience',
              role: 'Lead - Calculus & Linear Programming',
              bio: 'Builds every problem set from first principles - no shortcut formulas without the derivation behind them.',
              tags: ['Calculus', 'Probability', 'Linear Programming'], mentored: '560+ Students',
            },
            {
              name: 'Amit Trivedi', tag: 'Economics Faculty', credentials: 'M.A. Economics', experience: '7+ yrs experience',
              role: 'Specialist - Money & Banking',
              bio: 'Runs the weekend numerical-problem clinic, the highest-attended optional session on the Achiever timetable.',
              tags: ['Money & Banking', 'Index Numbers', 'Correlation'], mentored: '310+ Students',
            },
          ],
        },
      ],
    },
  },
  {
    page: 'team',
    sectionKey: 'recruitment-cta',
    payload: {
      badgeText: 'Academic hiring 2026-27',
      title: 'Passionate about Commerce teaching? Join our faculty council.',
      description: "SRCC's council runs on named chairs, not rotating contractors - dedicated grading support, zero administrative micromanagement, and a strict 40-student batch cap.",
      perks: [
        'Competitive, transparent compensation bands',
        'Dedicated grading & doubt-desk support staff',
        'Fixed 40-student maximum batches',
      ],
      primaryCta: 'Apply to teach at SRCC',
      secondaryCta: 'Faculty compensation charter',
    },
  },
  {
    page: 'team',
    sectionKey: 'counselling',
    payload: {
      eyebrow: 'Personal academic evaluation',
      title: 'Book a diagnostic consultation with a subject chair',
      description: 'Bring recent test papers and problem notes. A faculty chair runs a free 30-minute diagnostic to identify weak topics before batch allocation.',
      checklist: [
        'Direct diagnosis by a senior subject chair, not a sales representative',
        'Personalised study roadmap aligned to Class 11/12 school boards',
        'Full review of test-taking pace and scoring gaps',
      ],
    },
  },
  // --- contact ------------------------------------------------------------
  {
    page: 'contact',
    sectionKey: 'hero',
    payload: {
      badgeText: 'Academic consultation & enquiry desk',
      title: 'Get in touch with our academic council',
      description: 'Whether you need a diagnostic assessment before enrolling, a walkthrough of the Achiever or Pace track, or just want to see a live class in session - our admissions team is here to help.',
      chips: [
        { iconKey: 'ClockThree', tone: 'bg-emerald-600 text-white', label: 'Response SLA', value: '< 2 hours' },
        { iconKey: 'Buildings11', tone: 'bg-[#11224E] text-white', label: 'Campus', value: 'Delhi, single hub' },
        { iconKey: 'Hat1', tone: 'bg-amber-600 text-white', label: 'Faculty advisory', value: 'Named subject chairs' },
        { iconKey: 'Shield1Check', tone: 'bg-[#F87B1B] text-white', label: 'Ethics guarantee', value: 'Zero aggressive sales' },
      ],
    },
  },
  {
    page: 'contact',
    sectionKey: 'campus-life',
    payload: {
      eyebrow: 'Campus life & rigour',
      title: 'What to expect on your campus walkthrough',
      subtitle: 'Personal meetings with subject chairs, silent study cubicles and a look at a live class in session.',
      imageKey: 'campus-collage',
      imageAlt: 'Students collaborating over Commerce case studies',
      imageBadge: 'Collaborative problem solving',
      mainCardTitle: 'Faculty mentorship & peer roundtables',
      mainCardBody: 'Visiting parents and aspirants can observe live doubt-clearing sessions where students work in groups of 6-8 under the direct guidance of a subject chair.',
      highlights: ['1:15 faculty ratio', 'Daily micro-tests', 'Air-conditioned cubicles'],
      sideCards: [
        {
          iconKey: 'BarChart2', title: 'Test-series & analysis lab',
          body: 'See the topic-tagged weak-point matrix live - the same dashboard your child would use after every test series attempt.',
          footer: 'Available for parent walkthrough every weekday',
        },
        {
          iconKey: 'OpenBook', title: 'Study library & discussion hubs',
          body: 'Silent research cubicles and seminar rooms, open until 8 PM for students working through case-study discussions with faculty on duty.',
          footer: 'Located on the same floor as the main lecture theatres',
        },
      ],
    },
  },
  {
    page: 'contact',
    sectionKey: 'faq',
    payload: [
      {
        question: 'Can I meet the subject faculty chair before enrolling?',
        answer: "Yes. Every prospective student meets a subject chair or the Academic Dean for a free 30-minute diagnostic review before registration - we don't route admissions through a sales team.",
      },
      {
        question: 'How soon will a counsellor contact me?',
        answer: 'Within 2 hours of submitting the enquiry form above, over phone or email - whichever you provide.',
      },
      {
        question: 'Is parking available for a campus visit?',
        answer: 'Yes, dedicated visitor parking is available at the Delhi campus. Mention your appointment time when you arrive at the front gate.',
      },
      {
        question: 'What should I bring to the diagnostic session?',
        answer: "Recent school mark sheets, any prior test scorecards, and a note of the batch (Achiever or Pace) you're considering - that's enough for the chair to run a useful diagnostic.",
      },
    ],
  },
  {
    page: 'contact',
    sectionKey: 'final-cta',
    payload: {
      eyebrow: 'Direct walkthrough scheduling',
      title: 'Ready to visit our Delhi campus?',
      description: 'Schedule an in-person walkthrough with a senior faculty chair and tour the live-class setup today.',
      phoneLabel: 'Call +91 11 4920 7722',
      phoneHref: 'tel:+911149207722',
      whatsappLabel: 'WhatsApp admissions',
      whatsappHref: 'https://wa.me/919876543210',
    },
  },
  {
    page: 'contact',
    sectionKey: 'emergency-contacts',
    payload: [
      { label: 'Admissions helpline', value: '1800-200-7722', href: 'tel:18002007722' },
      { label: 'Front desk (Delhi campus)', value: '+91 11 4920 7722', href: 'tel:+911149207722' },
      { label: 'Student pastoral support', value: 'pastoral@srcc.example', href: 'mailto:pastoral@srcc.example' },
    ],
  },
];

async function seedLandingSections() {
  let count = 0;
  for (const [index, section] of SECTIONS.entries()) {
    await db.insert(landingSections).values({
      page: section.page,
      sectionKey: section.sectionKey,
      isVisible: true,
      sortOrder: index,
      payload: section.payload as any,
    }).onConflictDoUpdate({
      target: [landingSections.page, landingSections.sectionKey],
      set: {
        payload: section.payload as any,
        sortOrder: index,
        updatedAt: new Date(),
      },
    });
    count++;
  }
  return count;
}

async function main() {
  const results = {
    testimonials: await seedTestimonials(),
    teamMembers: await seedTeamMembers(),
    socialLinks: await seedSocialLinks(),
    aboutValues: await seedAboutValues(),
    aboutCommitments: await seedAboutCommitments(),
    siteSettings: await seedSiteSettings(),
    landingSections: await seedLandingSections(),
  };
  console.log('Seed complete:', results);
  process.exit(0);
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
