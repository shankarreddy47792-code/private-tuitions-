import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { categories, ebooks, trainers, users } from './schema.ts';

export const SEED_CATEGORIES = [
  {
    slug: 'subjects',
    name: 'Subjects',
    groupName: 'Academic & Tech',
    description: 'Mathematics, Physics, Chemistry, Economics, and board or university exam preparation.',
  },
  {
    slug: 'language-trainers',
    name: 'Language Trainers',
    groupName: 'Academic & Tech',
    description: 'Conversational fluency, business communication, and certification prep across 18 languages.',
  },
  {
    slug: 'ai',
    name: 'AI',
    groupName: 'Academic & Tech',
    description: 'Applied machine learning, LLM engineering, Python workflows, and practical automation.',
  },
  {
    slug: 'jiu-jitsu-grappling',
    name: 'Jiu-Jitsu / Grappling Instructor',
    groupName: 'Martial Arts & Athletics',
    description: 'Gi and No-Gi Brazilian Jiu-Jitsu, positional escapes, takedowns, and competition sparring.',
  },
  {
    slug: 'sports',
    name: 'Sports',
    groupName: 'Martial Arts & Athletics',
    description: 'Cricket, tennis, badminton, swimming mechanics, and youth athletic conditioning.',
  },
  {
    slug: 'gym-trainer',
    name: 'Gym Trainer',
    groupName: 'Martial Arts & Athletics',
    description: 'Strength programming, hypertrophy coaching, mobility work, and body recomposition.',
  },
  {
    slug: 'painting',
    name: 'Painting',
    groupName: 'Crafts & Trades',
    description: 'Oil, watercolor, gouache, portraiture, and foundational color theory mentorship.',
  },
  {
    slug: 'welding',
    name: 'Welding',
    groupName: 'Crafts & Trades',
    description: 'TIG, MIG, stick welding metallurgy, blueprint reading, and structural safety.',
  },
  {
    slug: 'plastering',
    name: 'Plastering',
    groupName: 'Crafts & Trades',
    description: 'Venetian lime finishes, skim coating, gypsum boarding, and exterior rendering.',
  },
  {
    slug: 'plumbing',
    name: 'Plumbing',
    groupName: 'Crafts & Trades',
    description: 'Residential pipework, hydro-testing, fixture installation, and drainage diagnostics.',
  },
  {
    slug: 'construction-skills',
    name: 'Construction Skills',
    groupName: 'Crafts & Trades',
    description: 'Masonry, carpentry framing, site estimation, and precision finishing techniques.',
  },
  {
    slug: 'thai-massage',
    name: 'Thai Massage',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Traditional Nuad Boran sen-line bodywork, assisted stretching, and posture ergonomics.',
  },
  {
    slug: 'flirting-communication-coaching',
    name: 'Flirting/Communication Coaching',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Charisma, social confidence, active listening, vocal presence, and dating etiquette.',
  },
  {
    slug: 'religious-studies',
    name: 'Religious Studies',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Comparative scripture, philosophical traditions, Sanskrit/Arabic texts, and contemplative history.',
  },
  {
    slug: 'festivals-traditions',
    name: 'Festivals & Traditions',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Regional rituals, ceremonial arts, heritage storytelling, and cultural calendar guidance.',
  },
  {
    slug: 'food-recipes',
    name: 'Food Recipes',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Regional Indian, Mediterranean, and fermentation masterclasses with live kitchen critique.',
  },
  {
    slug: 'medical-tourism',
    name: 'Medical Tourism',
    groupName: 'Wellness, Culture & Lifestyle',
    description: 'Hospital navigation, recovery planning, Ayurvedic retreats, and cross-border care coordination.',
  },
];

function makeChapters(title: string, category: string, topics: string[]) {
  return JSON.stringify(
    topics.map((topic, idx) => ({
      chapter: `Chapter ${idx + 1}: ${topic}`,
      summary: `Practical framework and step-by-step drills for ${topic.toLowerCase()} within ${category}.`,
      body: [
        `In ${title}, mastering ${topic.toLowerCase()} starts with deliberate observation and structured feedback. Rather than relying on abstract theory, this section breaks down repeatable daily protocols you can practice in 25-minute focused blocks.`,
        `Core Principle ${idx + 1}: Measure baseline output before introducing speed or complexity. Document every session in a concise training log noting friction points, environmental variables, and one concrete adjustment for the next cycle.`,
        `Field Application: Pair these exercises with guided coaching checkpoints. Review your form, communication clarity, or technical accuracy weekly to lock in durable skill transfer.`,
      ].join('\n\n'),
    }))
  );
}

export const SEED_EBOOKS = [
  {
    slug: 'deep-craft-deliberate-learning',
    title: 'Deep Craft: The Architecture of Deliberate Skill',
    author: 'Dr. Aarav Deshmukh',
    category: 'Learning',
    description: 'A field manual on structuring 1-on-1 mentorship, spaced retrieval, and rapid mastery loops across technical and physical disciplines.',
    pages: 184,
    priceInr: 499,
    accentColor: '#1E3A8A',
    chaptersJson: makeChapters('Deep Craft', 'Learning', ['The Feedback Loop', 'Mental Models & Chunking', 'Deconstructing Expert Form', 'Long-Horizon Retention']),
  },
  {
    slug: 'applied-ai-builders-handbook',
    title: 'Applied AI Systems for Independent Builders',
    author: 'Nandini Rao',
    category: 'Skills',
    description: 'Production patterns for prompt evaluation, retrieval pipelines, structured outputs, and shipping reliable AI tools without hype.',
    pages: 212,
    priceInr: 699,
    accentColor: '#0F172A',
    chaptersJson: makeChapters('Applied AI Systems', 'Skills', ['Evaluation First Design', 'Retrieval & Grounding', 'Tool Use & Agents', 'Latency & Cost Budgets']),
  },
  {
    slug: 'unshakeable-focus-daily-rituals',
    title: 'Unshakeable Focus: Attention in a Noisy Economy',
    author: 'Vikramaditya Sen',
    category: 'Self-Improvement',
    description: 'Evidence-backed behavioral protocols for reclaiming deep cognitive hours, eliminating decision fatigue, and building calm momentum.',
    pages: 156,
    priceInr: 399,
    accentColor: '#1E40AF',
    chaptersJson: makeChapters('Unshakeable Focus', 'Self-Improvement', ['Attention Audits', 'Environment Design', 'Ultradian Work Blocks', 'Evening Shutdown Rituals']),
  },
  {
    slug: 'solo-educator-business-blueprint',
    title: 'The Independent Tutor & Trainer Playbook',
    author: 'Meera Krishnan',
    category: 'Business',
    description: 'Pricing hourly retainers, packaging cohort workshops, retaining high-commitment students, and scaling referral engines.',
    pages: 168,
    priceInr: 549,
    accentColor: '#0F766E',
    chaptersJson: makeChapters('Independent Tutor Playbook', 'Business', ['Positioning Your Craft', 'Value-Based Pricing', 'Student Retention Systems', 'Referral Compounding']),
  },
  {
    slug: 'grappling-mechanics-invisible-leverage',
    title: 'Invisible Leverage: Positional Jiu-Jitsu Mechanics',
    author: 'Coach Rafael Souza',
    category: 'Health',
    description: 'Biomechanical frames, wedge control, and energy-efficient transitions designed for longevity on the mat at any age.',
    pages: 148,
    priceInr: 599,
    accentColor: '#1D4ED8',
    chaptersJson: makeChapters('Invisible Leverage', 'Health', ['Frames vs. Muscle', 'Guard Retention Angles', 'Pin Escapes Under Fatigue', 'Grip Fighting Sequences']),
  },
  {
    slug: 'charisma-and-authentic-conversation',
    title: 'The Art of Effortless Presence & Conversation',
    author: 'Elena Rostova',
    category: 'Self-Improvement',
    description: 'Practical exercises in vocal tonality, calibrated body language, playful banter, and genuine curiosity for social and dating confidence.',
    pages: 138,
    priceInr: 449,
    accentColor: '#334155',
    chaptersJson: makeChapters('Effortless Presence', 'Self-Improvement', ['Vocal Grounding', 'Listening Beyond Words', 'Calibration & Warmth', 'Navigating First Impressions']),
  },
  {
    slug: 'precision-tig-mig-welding-manual',
    title: 'Precision Metalwork: TIG, MIG & Structural Joints',
    author: 'Harpreet Singh Gill',
    category: 'Skills',
    description: 'Shop-floor reference covering amperage charts, shielding gas dynamics, puddle reading, and distortion control.',
    pages: 196,
    priceInr: 649,
    accentColor: '#374151',
    chaptersJson: makeChapters('Precision Metalwork', 'Skills', ['Arc Physics & Polarity', 'Stainless & Aluminum TIG', 'Bead Geometry Inspection', 'Workshop Safety Protocols']),
  },
  {
    slug: 'strength-longevity-after-thirty',
    title: 'Iron & Joint Longevity: Smart Strength Programming',
    author: 'Rohan Malhotra',
    category: 'Health',
    description: 'Periodized strength templates balancing barbell progression, tendon resilience, aerobic base, and recovery nutrition.',
    pages: 172,
    priceInr: 499,
    accentColor: '#1E293B',
    chaptersJson: makeChapters('Iron & Joint Longevity', 'Health', ['Progressive Overload Math', 'Joint-Friendly Hypertrophy', 'Zone 2 Conditioning', 'Protein & Sleep Architecture']),
  },
  {
    slug: 'fluent-in-ninety-days-method',
    title: 'The 90-Day Immersion Blueprint for New Languages',
    author: 'Claire Beaumont',
    category: 'Learning',
    description: 'Phonetic shadowing, high-frequency sentence mining, and conversation-first tutoring strategies to break past intermediate plateaus.',
    pages: 142,
    priceInr: 399,
    accentColor: '#0369A1',
    chaptersJson: makeChapters('90-Day Immersion Blueprint', 'Learning', ['Phonetic Calibration', 'Core 1000 Lexical Anchors', 'Active Shadowing Drills', 'Real-World Speaking Loops']),
  },
  {
    slug: 'nuad-boran-thai-bodywork-atlas',
    title: 'Sen Lines & Breath: Classical Thai Bodywork Atlas',
    author: 'Somchai Chaiyawat',
    category: 'Health',
    description: 'Illustrated principles of palm-press sequencing, practitioner posture mechanics, and restorative mobility stretches.',
    pages: 164,
    priceInr: 579,
    accentColor: '#0F766E',
    chaptersJson: makeChapters('Classical Thai Bodywork', 'Health', ['Practitioner Weight Transfer', 'Mapping Primary Sen Lines', 'Supine & Side-Lying Flow', 'Breath Synchronized Releases']),
  },
  {
    slug: 'architectural-plaster-masonry-guide',
    title: 'Surface & Structure: Modern Plastering & Masonry',
    author: 'Matteo Bellini',
    category: 'Skills',
    description: 'From substrate preparation and lime putty ratios to Venetian troweling and crack-free exterior rendering.',
    pages: 178,
    priceInr: 529,
    accentColor: '#475569',
    chaptersJson: makeChapters('Surface & Structure', 'Skills', ['Substrate Diagnostics', 'Lime vs. Gypsum Mixes', 'Two-Coat Skim Technique', 'Curing & Sealing Finishes']),
  },
  {
    slug: 'spice-alchemy-regional-kitchen',
    title: 'Spice Alchemy: Techniques of Regional Home Kitchens',
    author: 'Chef Kavita Nair',
    category: 'Skills',
    description: 'Tempering dynamics, slow-fermentation starters, stock clarity, and balancing heat, acid, and aroma without recipes as crutches.',
    pages: 190,
    priceInr: 459,
    accentColor: '#B45309',
    chaptersJson: makeChapters('Spice Alchemy', 'Skills', ['Blooming Whole Aromatics', 'Emulsions & Reductions', 'Natural Ferments', 'Menu Architecture']),
  },
  {
    slug: 'small-trade-contractor-profit-system',
    title: 'The Skilled Trades Profit & Estimation Manual',
    author: 'Rajeshwari Patil',
    category: 'Business',
    description: 'Job costing, material takeoffs, milestone invoicing, and client trust systems for plumbers, welders, and builders.',
    pages: 160,
    priceInr: 599,
    accentColor: '#1E3A8A',
    chaptersJson: makeChapters('Skilled Trades Profit Manual', 'Business', ['True Labor Burden', 'Transparent Bid Proposals', 'Change-Order Discipline', 'Crew Scheduling']),
  },
  {
    slug: 'botanical-color-theory-painting',
    title: 'Light, Pigment & Brushwork: A Painter’s Workbook',
    author: 'Ananya Chatterjee',
    category: 'Learning',
    description: 'Mastering value compression, warm-cool temperature shifts, and limited-palette oil and watercolor studies.',
    pages: 152,
    priceInr: 479,
    accentColor: '#4338CA',
    chaptersJson: makeChapters('Light, Pigment & Brushwork', 'Learning', ['Value Before Hue', 'Split-Primary Mixing', 'Edge Control & Lost Lines', 'Plein-Air Speed Studies']),
  },
  {
    slug: 'global-medical-travel-navigator',
    title: 'Cross-Border Care: The Medical Tourism Navigator',
    author: 'Dr. Sanjay Kulkarni',
    category: 'Health',
    description: 'Accreditation checklists, clinical dossier prep, post-operative travel timelines, and wellness recovery planning.',
    pages: 146,
    priceInr: 549,
    accentColor: '#0284C7',
    chaptersJson: makeChapters('Medical Tourism Navigator', 'Health', ['Evaluating Hospital Accreditations', 'Pre-Travel Clinical Records', 'Recovery Logistics', 'Insurance & Companion Planning']),
  },
  {
    slug: 'residential-hydronics-plumbing-handbook',
    title: 'Modern Residential Plumbing & Water Systems',
    author: 'Daniel Okafor',
    category: 'Skills',
    description: 'Sizing supply lines, venting stacks, pressure balancing, and diagnosing concealed leaks with professional precision.',
    pages: 188,
    priceInr: 589,
    accentColor: '#1D4ED8',
    chaptersJson: makeChapters('Modern Residential Plumbing', 'Skills', ['Flow & Pressure Calculations', 'Copper, PEX & CPVC Joining', 'DWV Slope & Venting', 'Fault Isolation']),
  },
  {
    slug: 'world-scriptures-comparative-ethics',
    title: 'Living Wisdom: Comparative Religious & Ethical Texts',
    author: 'Prof. Siddharth Iyer',
    category: 'Learning',
    description: 'An accessible seminar guide to Vedantic, Buddhist, Abrahamic, and Stoic texts and their practical civic ethics.',
    pages: 204,
    priceInr: 429,
    accentColor: '#312E81',
    chaptersJson: makeChapters('Living Wisdom', 'Learning', ['Hermeneutics & Context', 'Contemplative Disciplines', 'Ethics of Compassion', 'Dialogue Across Traditions']),
  },
  {
    slug: 'living-calendar-festivals-craft',
    title: 'The Living Calendar: Festivals, Rituals & Heritage Craft',
    author: 'Lakshmi Subramanian',
    category: 'Learning',
    description: 'Exploring seasonal celebrations, symbolic cuisine, rangoli/mandala geometry, and oral storytelling across cultures.',
    pages: 158,
    priceInr: 389,
    accentColor: '#9A3412',
    chaptersJson: makeChapters('The Living Calendar', 'Learning', ['Lunar & Solar Cycles', 'Ceremonial Textiles & Art', 'Festive Kitchen Traditions', 'Hosting Meaningful Gatherings']),
  },
  {
    slug: 'calm-negotiation-for-founders',
    title: 'Calm Leverage: High-Trust Negotiation & Deals',
    author: 'Marcus Vance',
    category: 'Business',
    description: 'Structuring win-win partnerships, handling fee objections without discounting, and closing enterprise coaching contracts.',
    pages: 162,
    priceInr: 519,
    accentColor: '#0F172A',
    chaptersJson: makeChapters('Calm Leverage', 'Business', ['Diagnosing True Constraints', 'Anchoring Value Clearly', 'Silence & Pacing', 'Written Agreements']),
  },
  {
    slug: 'morning-clarity-personal-systems',
    title: 'Morning Clarity: Personal Systems That Last Years',
    author: 'Priya Menon',
    category: 'Self-Improvement',
    description: 'Replacing fragile willpower with minimalist weekly reviews, energy budgeting, and sustainable habit tracking.',
    pages: 134,
    priceInr: 349,
    accentColor: '#1E40AF',
    chaptersJson: makeChapters('Morning Clarity', 'Self-Improvement', ['Minimum Viable Habits', 'Weekly Reset Rituals', 'Energy Over Time Management', 'Course-Correcting Without Guilt']),
  },
];

const SEED_TRAINERS = [
  {
    uid: 'seed_trainer_ai_nandini',
    email: 'nandini.ai@privatetuitions.demo',
    name: 'Nandini Rao',
    country: 'India',
    city: 'Bengaluru',
    categorySlug: 'ai',
    experienceYears: 8,
    qualifications: 'M.Tech AI (IISc), Former Senior ML Engineer',
    hourlyRateInr: 2200,
    bio: 'Hands-on mentorship in Python, PyTorch, RAG architectures, and shipping real-world AI products from scratch.',
    slots: ['Mon 19:00', 'Wed 19:00', 'Fri 18:00', 'Sat 11:00'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_bjj_rafael',
    email: 'rafael.bjj@privatetuitions.demo',
    name: 'Rafael Souza',
    country: 'Brazil',
    city: 'Curitiba / Online',
    categorySlug: 'jiu-jitsu-grappling',
    experienceYears: 12,
    qualifications: 'IBJJF 2nd Degree Black Belt, Grappling Coach',
    hourlyRateInr: 2500,
    bio: 'Structured private mat & video breakdown sessions covering positional escapes, guard retention, and competition strategy.',
    slots: ['Tue 08:00', 'Thu 08:00', 'Sat 09:30', 'Sun 10:00'],
    rating: '5.0',
  },
  {
    uid: 'seed_trainer_lang_claire',
    email: 'claire.lang@privatetuitions.demo',
    name: 'Claire Beaumont',
    country: 'France',
    city: 'Lyon',
    categorySlug: 'language-trainers',
    experienceYears: 9,
    qualifications: 'DALF C2 Examiner, M.A. Applied Linguistics',
    hourlyRateInr: 1600,
    bio: 'Conversation-first French, Spanish, and English fluency coaching tailored for relocation, business, and exam prep.',
    slots: ['Mon 17:00', 'Tue 17:00', 'Thu 19:00', 'Sat 14:00'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_weld_harpreet',
    email: 'harpreet.weld@privatetuitions.demo',
    name: 'Harpreet Singh Gill',
    country: 'India',
    city: 'Ludhiana',
    categorySlug: 'welding',
    experienceYears: 15,
    qualifications: 'AWS Certified Welding Inspector, Industrial Fabricator',
    hourlyRateInr: 1800,
    bio: 'Practical TIG, MIG, and pipe welding mastery—blueprint interpretation, bead diagnostics, and trade certification readiness.',
    slots: ['Mon 10:00', 'Wed 10:00', 'Fri 15:00', 'Sat 10:00'],
    rating: '4.8',
  },
  {
    uid: 'seed_trainer_thai_somchai',
    email: 'somchai.thai@privatetuitions.demo',
    name: 'Somchai Chaiyawat',
    country: 'Thailand',
    city: 'Chiang Mai',
    categorySlug: 'thai-massage',
    experienceYears: 11,
    qualifications: 'Wat Pho & ITM Chiang Mai Certified Master Practitioner',
    hourlyRateInr: 1950,
    bio: 'Classical Nuad Boran sen-line bodywork, assisted stretching, and ergonomic practitioner posture coaching.',
    slots: ['Tue 11:00', 'Thu 11:00', 'Sat 13:00', 'Sun 11:00'],
    rating: '5.0',
  },
  {
    uid: 'seed_trainer_gym_rohan',
    email: 'rohan.gym@privatetuitions.demo',
    name: 'Rohan Malhotra',
    country: 'India',
    city: 'Mumbai',
    categorySlug: 'gym-trainer',
    experienceYears: 7,
    qualifications: 'CSCS Certified Strength Coach, Sports Nutritionist',
    hourlyRateInr: 1500,
    bio: 'Evidence-based hypertrophy, barbell mechanics, and sustainable fat-loss programming with weekly form audits.',
    slots: ['Mon 07:00', 'Wed 07:00', 'Fri 07:00', 'Sat 08:30'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_food_kavita',
    email: 'kavita.chef@privatetuitions.demo',
    name: 'Chef Kavita Nair',
    country: 'India',
    city: 'Kochi',
    categorySlug: 'food-recipes',
    experienceYears: 14,
    qualifications: 'Culinary Institute Alumna, Regional Heritage Chef',
    hourlyRateInr: 1400,
    bio: 'Live interactive cooking lessons covering South Indian spice tempering, sourdough fermentation, and knife skills.',
    slots: ['Tue 18:00', 'Thu 18:00', 'Sat 16:00', 'Sun 16:00'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_comm_elena',
    email: 'elena.comm@privatetuitions.demo',
    name: 'Elena Rostova',
    country: 'United Kingdom',
    city: 'London',
    categorySlug: 'flirting-communication-coaching',
    experienceYears: 6,
    qualifications: 'Certified Social Dynamics & Executive Voice Coach',
    hourlyRateInr: 2400,
    bio: 'Confident body language, natural conversation flow, vocal warmth, and authentic dating & networking presence.',
    slots: ['Mon 20:00', 'Wed 20:00', 'Fri 19:00', 'Sun 17:00'],
    rating: '4.8',
  },
  {
    uid: 'seed_trainer_subj_aarav',
    email: 'aarav.subjects@privatetuitions.demo',
    name: 'Dr. Aarav Deshmukh',
    country: 'India',
    city: 'Pune',
    categorySlug: 'subjects',
    experienceYears: 10,
    qualifications: 'Ph.D. Physics, JEE & IB Mathematics Mentor',
    hourlyRateInr: 1700,
    bio: 'Concept-first 1-on-1 tutoring in Calculus, Linear Algebra, Mechanics, and competitive exam problem solving.',
    slots: ['Mon 16:00', 'Wed 16:00', 'Thu 16:00', 'Sat 15:00'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_paint_ananya',
    email: 'ananya.art@privatetuitions.demo',
    name: 'Ananya Chatterjee',
    country: 'India',
    city: 'Kolkata',
    categorySlug: 'painting',
    experienceYears: 9,
    qualifications: 'MFA Fine Arts, Exhibited Portrait & Landscape Artist',
    hourlyRateInr: 1350,
    bio: 'Step-by-step live painting critique in oils, watercolors, and gouache with strong focus on light and composition.',
    slots: ['Tue 16:00', 'Thu 16:00', 'Sat 11:30', 'Sun 11:30'],
    rating: '4.9',
  },
  {
    uid: 'seed_trainer_plumb_daniel',
    email: 'daniel.trades@privatetuitions.demo',
    name: 'Daniel Okafor',
    country: 'Canada',
    city: 'Toronto',
    categorySlug: 'plumbing',
    experienceYears: 13,
    qualifications: 'Red Seal Master Plumber & Hydronics Specialist',
    hourlyRateInr: 1850,
    bio: 'Hands-on training in residential piping, pressure diagnostics, fixture retrofits, and apprenticeship exam prep.',
    slots: ['Mon 18:00', 'Wed 18:00', 'Sat 12:00'],
    rating: '4.8',
  },
  {
    uid: 'seed_trainer_const_matteo',
    email: 'matteo.craft@privatetuitions.demo',
    name: 'Matteo Bellini',
    country: 'Italy',
    city: 'Bologna',
    categorySlug: 'plastering',
    experienceYears: 16,
    qualifications: 'Master Artisan in Venetian Lime Plaster & Restoration',
    hourlyRateInr: 2000,
    bio: 'Learn mineral lime plastering, marmorino polishing, skim-coat leveling, and architectural surface restoration.',
    slots: ['Tue 15:00', 'Fri 15:00', 'Sat 14:00'],
    rating: '4.9',
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed() {
  const [{ value: catCount }] = await db.select({ value: count() }).from(categories);
  if (catCount === 0) {
    await db
      .insert(categories)
      .values(SEED_CATEGORIES)
      .onConflictDoNothing({ target: categories.slug });
  }

  const [{ value: ebookCount }] = await db.select({ value: count() }).from(ebooks);
  if (ebookCount === 0) {
    await db
      .insert(ebooks)
      .values(SEED_EBOOKS)
      .onConflictDoNothing({ target: ebooks.slug });
  }

  const [{ value: trainerCount }] = await db.select({ value: count() }).from(trainers);
  if (trainerCount === 0) {
    for (let i = 0; i < SEED_TRAINERS.length; i++) {
      const t = SEED_TRAINERS[i];
      const [insertedUser] = await db
        .insert(users)
        .values({
          uid: t.uid,
          email: t.email,
          name: t.name,
          country: t.country,
          city: t.city,
          role: 'trainer',
          referralCode: `PT-TRN${100 + i}`,
        })
        .onConflictDoNothing({ target: users.uid })
        .returning();

      const targetUser =
        insertedUser ??
        (await db.query.users?.findFirst({
          where: (u, { eq }) => eq(u.uid, t.uid),
        }));

      if (targetUser) {
        await db
          .insert(trainers)
          .values({
            userId: targetUser.id,
            categorySlug: t.categorySlug,
            experienceYears: t.experienceYears,
            qualifications: t.qualifications,
            hourlyRateInr: t.hourlyRateInr,
            bio: t.bio,
            idDocumentName: 'verified-credential.pdf',
            availabilitySlots: JSON.stringify(t.slots),
            feePaid: true,
            approvalStatus: 'approved',
            rating: t.rating,
          })
          .onConflictDoNothing({ target: trainers.userId });
      }
    }
  }
}
