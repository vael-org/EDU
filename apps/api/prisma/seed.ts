/**
 * Demo seed: a realistic marketplace with courses, learners, 60 days of sales,
 * progress, certificates, reviews and Q&A. Deterministic (seeded PRNG).
 *
 *   pnpm db:reset   → wipe the database, migrate, and run this seed
 *   pnpm db:seed    → seed an empty database
 *
 * Every account uses the password: Password123
 */
import 'dotenv/config';
import { PrismaClient, type Currency, type Locale, type PaymentProvider } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { seedChatAndReports } from './seed-chat-reports';

const prisma = new PrismaClient();
const PASSWORD = 'Password123';
const DAY = 86_400_000;
const NOW = Date.now();
const COMMISSION_BPS = 3000;

// ------------------------------------------------------------- randomness
let seed = 20261115;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const daysAgo = (d: number, jitterHours = 12) => new Date(NOW - d * DAY - int(0, jitterHours) * 3_600_000);

// ----------------------------------------------------------------- media
// Full-length public sample streams only: a short clip makes demo lessons look like "1 min".
const STREAMS = {
  bunny: { url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', sec: 596 },
  tears: { url: 'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8', sec: 734 },
  bipbop: { url: 'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8', sec: 600 },
  elephants: { url: 'https://playertest.longtailvideo.com/adaptive/elephants_dream_v4/index.m3u8', sec: 654 },
} as const;
const streamList = Object.values(STREAMS);

// ------------------------------------------------------------- catalog data
// Sample content for a demo: people, companies and figures are invented.
const categories = [
  { slug: 'programming', nameEn: 'Programming', nameNl: 'Programmeren', icon: 'code' },
  { slug: 'data-science', nameEn: 'Data Science & AI', nameNl: 'Data science & AI', icon: 'brain' },
  { slug: 'design', nameEn: 'Design', nameNl: 'Design', icon: 'palette' },
  { slug: 'business', nameEn: 'Business', nameNl: 'Business', icon: 'briefcase' },
  { slug: 'languages', nameEn: 'Languages', nameNl: 'Talen', icon: 'languages' },
  { slug: 'personal-development', nameEn: 'Personal Development', nameNl: 'Persoonlijke ontwikkeling', icon: 'sprout' },
];

const instructors = [
  { key: 'john', name: 'John Carter', email: 'instructor2@edu.local', locale: 'EN', headline: 'Software engineer · sample profile', bio: 'John teaches modern JavaScript, TypeScript and React with a focus on habits that scale to real codebases. (Sample profile)' },
  { key: 'lotte', name: 'Lotte Bakker', email: 'instructor1@edu.local', locale: 'NL', headline: 'Docent Engels · voorbeeldprofiel', bio: 'Lotte geeft Engels aan professionals. Ze legt elke les uit in het Nederlands, met veel oefening. (Voorbeeldprofiel)' },
  { key: 'sanne', name: 'Sanne de Vries', email: 'sanne.devries@edu.local', locale: 'NL', headline: 'Data scientist · sample profile', bio: 'Sanne likes turning maths into intuition. Her courses go from first principles to working models. (Sample profile)' },
  { key: 'emma', name: 'Emma Wilson', email: 'emma.wilson@edu.local', locale: 'EN', headline: 'Product designer · sample profile', bio: 'Emma teaches practical UI/UX: research, layout, typography and Figma workflows. (Sample profile)' },
  { key: 'bas', name: 'Bas Jansen', email: 'bas.jansen@edu.local', locale: 'NL', headline: 'Ondernemer · voorbeeldprofiel', bio: 'Bas helpt starters hun bedrijf op te zetten: plannen, klanten vinden en groeien. (Voorbeeldprofiel)' },
] as const;

type LessonSpec = { t: string; type: 'VIDEO' | 'ARTICLE' | 'QUIZ'; preview?: boolean };
type CourseSpec = {
  slug: string;
  title: string;
  subtitle: string;
  instructor: (typeof instructors)[number]['key'];
  category: string;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'ALL_LEVELS';
  language: Locale;
  eur: number; // euros; 0 = free
  status?: 'PUBLISHED' | 'PENDING_REVIEW' | 'DRAFT' | 'REJECTED';
  popularity: number; // relative weight for generated enrollments
  outcomes: string[];
  sections: { title: string; lessons: LessonSpec[] }[];
  quiz: { prompt: string; options: string[]; correct: number; explanation: string }[];
};

const V = (t: string, preview = false): LessonSpec => ({ t, type: 'VIDEO', preview });
const A = (t: string): LessonSpec => ({ t, type: 'ARTICLE' });
const Q = (t = 'Section quiz'): LessonSpec => ({ t, type: 'QUIZ' });

const courses: CourseSpec[] = [
  {
    slug: 'modern-javascript-complete-guide', title: 'Modern JavaScript: The Complete Guide', subtitle: 'From variables to async/await — build real projects with confidence',
    instructor: 'john', category: 'programming', level: 'BEGINNER', language: 'EN', eur: 19.99, popularity: 10,
    outcomes: ['Write clean, modern JavaScript (ES2023)', 'Understand closures, prototypes and the event loop', 'Work with APIs using fetch and async/await', 'Build and deploy three small projects'],
    sections: [
      { title: 'Getting started', lessons: [V('Welcome & course tour', true), A('Setting up VS Code and Node.js'), V('Your first script')] },
      { title: 'Core language', lessons: [V('Values, types and variables'), V('Functions and scope'), V('Arrays and objects in depth'), Q()] },
      { title: 'Asynchronous JavaScript', lessons: [V('The event loop explained'), V('Promises'), V('async / await and fetch'), Q('Async quiz')] },
    ],
    quiz: [
      { prompt: 'Which keyword declares a block-scoped constant?', options: ['var', 'let', 'const', 'static'], correct: 2, explanation: '`const` creates a block-scoped binding that cannot be reassigned.' },
      { prompt: 'What does `typeof null` return?', options: ['"null"', '"object"', '"undefined"', '"number"'], correct: 1, explanation: 'A historical quirk: typeof null is "object".' },
      { prompt: 'Which method creates a new array with transformed items?', options: ['forEach', 'map', 'reduce', 'find'], correct: 1, explanation: '`map` returns a new array of the callback results.' },
    ],
  },
  {
    slug: 'typescript-for-react-developers', title: 'TypeScript for React Developers', subtitle: 'Type-safe components, hooks and APIs without the frustration',
    instructor: 'john', category: 'programming', level: 'INTERMEDIATE', language: 'EN', eur: 24.99, popularity: 7,
    outcomes: ['Type props, state and context correctly', 'Use generics in reusable components', 'Validate API data at runtime with Zod', 'Migrate an existing JS project gradually'],
    sections: [
      { title: 'TypeScript essentials', lessons: [V('Why TypeScript?', true), V('Types, interfaces and unions'), A('Configuring tsconfig'), Q()] },
      { title: 'React with types', lessons: [V('Typing components and props'), V('Hooks and generics'), V('Typing API calls with Zod'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which type represents "any of these string values"?', options: ['A union of literals', 'An enum only', 'A tuple', 'any'], correct: 0, explanation: "A union like 'a' | 'b' restricts values to those literals." },
      { prompt: 'TypeScript types exist at runtime.', options: ['True', 'False'], correct: 1, explanation: 'Types are erased at compile time — validate runtime data with tools like Zod.' },
    ],
  },
  {
    slug: 'nodejs-rest-apis', title: 'Build REST APIs with Node.js & PostgreSQL', subtitle: 'Design, secure and deploy a production-ready API',
    instructor: 'john', category: 'programming', level: 'ADVANCED', language: 'EN', eur: 29.99, popularity: 4,
    outcomes: ['Design resource-oriented REST endpoints', 'Model data with PostgreSQL and an ORM', 'Implement JWT auth with refresh-token rotation', 'Write end-to-end tests and deploy with Docker'],
    sections: [
      { title: 'API design', lessons: [V('What makes an API good', true), A('HTTP status codes cheat sheet'), V('Designing resources')] },
      { title: 'Data & security', lessons: [V('Modelling with PostgreSQL'), V('Authentication done right'), V('Rate limiting and validation'), Q()] },
      { title: 'Shipping', lessons: [V('Testing the API end to end'), V('Docker and deployment'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which status code means "created"?', options: ['200', '201', '204', '301'], correct: 1, explanation: '201 Created is returned after creating a resource.' },
      { prompt: 'Where should a refresh token be stored on the server?', options: ['In plain text', 'As a hash', 'In the JWT payload', 'Nowhere'], correct: 1, explanation: 'Store only a hash so a database leak does not leak usable tokens.' },
    ],
  },
  {
    slug: 'python-data-analysis', title: 'Python for Data Analysis', subtitle: 'pandas, NumPy and charts — answer real questions with data',
    instructor: 'sanne', category: 'data-science', level: 'BEGINNER', language: 'EN', eur: 19.99, popularity: 9,
    outcomes: ['Load, clean and reshape data with pandas', 'Summarise data with group-by and pivots', 'Create clear charts with matplotlib', 'Complete an end-to-end analysis project'],
    sections: [
      { title: 'Python refresher', lessons: [V('Course overview', true), V('Python in 20 minutes'), A('Installing Jupyter')] },
      { title: 'pandas fundamentals', lessons: [V('DataFrames and Series'), V('Cleaning messy data'), V('Group-by and aggregation'), Q()] },
      { title: 'Visualising data', lessons: [V('Choosing the right chart'), V('matplotlib essentials'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Which pandas method removes rows with missing values?', options: ['dropna()', 'fillna()', 'isna()', 'drop()'], correct: 0, explanation: '`dropna()` drops rows (or columns) containing NaN.' },
      { prompt: 'Which chart best shows a trend over time?', options: ['Pie chart', 'Line chart', 'Scatter plot', 'Treemap'], correct: 1, explanation: 'Line charts show change over a continuous axis such as time.' },
    ],
  },
  {
    slug: 'machine-learning-foundations', title: 'Machine Learning Foundations', subtitle: 'Understand the models behind modern AI — with code you can run',
    instructor: 'sanne', category: 'data-science', level: 'INTERMEDIATE', language: 'EN', eur: 34.99, popularity: 6,
    outcomes: ['Explain regression, classification and clustering', 'Train and evaluate models with scikit-learn', 'Avoid overfitting with validation', 'Understand how neural networks learn'],
    sections: [
      { title: 'What is learning?', lessons: [V('From data to predictions', true), A('Maths you actually need'), Q()] },
      { title: 'Classic models', lessons: [V('Linear and logistic regression'), V('Decision trees and forests'), V('Evaluating models'), Q('Model quiz')] },
      { title: 'Neural networks', lessons: [V('Neurons and layers'), V('Training with gradient descent'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Overfitting means the model…', options: ['performs well on new data', 'memorises training data and generalises poorly', 'is too simple', 'has no parameters'], correct: 1, explanation: 'An overfit model fits noise in the training set.' },
      { prompt: 'Which task predicts a category?', options: ['Regression', 'Classification', 'Clustering', 'Dimensionality reduction'], correct: 1, explanation: 'Classification predicts discrete labels.' },
    ],
  },
  {
    slug: 'ui-ux-design-figma', title: 'UI/UX Design with Figma', subtitle: 'Design beautiful, usable apps from research to prototype',
    instructor: 'emma', category: 'design', level: 'BEGINNER', language: 'EN', eur: 22.99, popularity: 8,
    outcomes: ['Run lightweight user research', 'Build layouts with auto-layout and grids', 'Create a reusable component library', 'Prototype and test an app design'],
    sections: [
      { title: 'Design thinking', lessons: [V('What good design feels like', true), A('Research on a budget'), V('From insight to wireframe')] },
      { title: 'Figma skills', lessons: [V('Frames, auto-layout and constraints'), V('Components and variants'), V('Typography and colour'), Q()] },
      { title: 'Prototyping', lessons: [V('Interactive prototypes'), V('Usability testing'), Q('Final quiz')] },
    ],
    quiz: [
      { prompt: 'Auto-layout in Figma is closest to which CSS concept?', options: ['Floats', 'Flexbox', 'Tables', 'Absolute positioning'], correct: 1, explanation: 'Auto-layout stacks and spaces children like flexbox.' },
      { prompt: 'Contrast between text and background matters for accessibility.', options: ['True', 'False'], correct: 0, explanation: 'WCAG requires at least 4.5:1 contrast for normal text.' },
    ],
  },
  {
    slug: 'brand-identity-design', title: 'Brand Identity Design', subtitle: 'Logos, colour systems and brand guidelines that last',
    instructor: 'emma', category: 'design', level: 'INTERMEDIATE', language: 'EN', eur: 17.99, popularity: 3,
    outcomes: ['Research a brand and its audience', 'Sketch and refine logo concepts', 'Build a colour and type system', 'Package a professional brand guide'],
    sections: [
      { title: 'Brand strategy', lessons: [V('What a brand really is', true), A('Brand questionnaire template'), Q()] },
      { title: 'Visual identity', lessons: [V('Logo design process'), V('Colour systems'), V('Type pairing'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'A brand guide should include…', options: ['Only the logo', 'Logo, colours, type and usage rules', 'Just colours', 'A business plan'], correct: 1, explanation: 'Guides document every element and how to use it.' }],
  },
  {
    slug: 'presenteren-in-het-engels', title: 'Presenteren in het Engels', subtitle: 'Presentaties, vergaderingen en small talk in het Engels, uitgelegd in het Nederlands',
    instructor: 'lotte', category: 'languages', level: 'INTERMEDIATE', language: 'NL', eur: 29, popularity: 9,
    outcomes: ['Jezelf helder voorstellen in het Engels', 'Een presentatie van vijf minuten opbouwen', 'Meepraten en je mening geven in een vergadering', 'Jezelf toetsen met een checklist'],
    sections: [
      { title: 'Zo werkt deze cursus', lessons: [V('Welkom en hoe je deze cursus gebruikt', true), A('Waar je op let bij spreken'), Q('Quiz: de basis')] },
      { title: 'Je presentatie opbouwen', lessons: [V('Een sterke opening'), V('Structuur: drie punten'), V('Vragen beantwoorden')] },
      { title: 'Vergaderen en eindoefening', lessons: [V('Meepraten in een vergadering'), V('Beleefd het oneens zijn'), Q('Eindquiz')] },
    ],
    quiz: [
      { prompt: 'Welke zin is een beleefde manier om het oneens te zijn?', options: ['"You are wrong."', '"I see your point, but I think…"', '"No."'], correct: 1, explanation: 'Erken eerst het standpunt van de ander en geef dan je eigen mening.' },
      { prompt: 'Een presentatie met drie hoofdpunten is makkelijker te volgen.', options: ['Waar', 'Niet waar'], correct: 0, explanation: 'Drie punten zijn goed te onthouden voor je publiek.' },
    ],
  },
  {
    slug: 'engels-voor-dagelijkse-gesprekken', title: 'Engels voor dagelijkse gesprekken', subtitle: 'Gratis cursus: spreek natuurlijk Engels in alledaagse situaties',
    instructor: 'lotte', category: 'languages', level: 'BEGINNER', language: 'NL', eur: 0, popularity: 12,
    outcomes: ['Mensen begroeten en een gesprek beginnen', 'Boodschappen doen en de weg vragen', 'Met meer zelfvertrouwen spreken'],
    sections: [
      { title: 'Begroeten', lessons: [V('Introductie', true), V('Dagelijkse begroetingen'), A('Handige zinnen')] },
      { title: 'Het dagelijks leven', lessons: [V('Boodschappen doen'), V('De weg vragen'), Q('Quiz')] },
    ],
    quiz: [
      { prompt: 'Wat betekent "Good morning"?', options: ['Goedemorgen', 'Goedenavond', 'Welterusten'], correct: 0, explanation: 'Good morning = goedemorgen.' },
      { prompt: 'Wanneer gebruik je "How much is this?"', options: ['Als je de prijs vraagt', 'Als je de weg vraagt', 'Als je iemand begroet'], correct: 0, explanation: 'Je vraagt ermee wat iets kost.' },
    ],
  },
  {
    slug: 'eigen-bedrijf-starten', title: 'Je eigen bedrijf starten', subtitle: 'Van idee tot eerste klant: praktisch en stap voor stap',
    instructor: 'bas', category: 'business', level: 'BEGINNER', language: 'NL', eur: 24.99, popularity: 6,
    outcomes: ['Een ondernemingsplan schrijven', 'De basis van financiën en administratie', 'Klanten vinden via social media', 'Je prijs bepalen'],
    sections: [
      { title: 'Het plan', lessons: [V('Van idee naar bedrijf', true), A('Template ondernemingsplan'), V('Je kosten berekenen')] },
      { title: 'Klanten vinden', lessons: [V('Je eerste klanten bereiken'), V('Goede klantenservice'), Q('Eindquiz')] },
    ],
    quiz: [{ prompt: 'Winst = ?', options: ['Omzet − kosten', 'Omzet + kosten', 'Alleen de kosten'], correct: 0, explanation: 'Winst is wat overblijft als je de kosten van de omzet aftrekt.' }],
  },
  {
    slug: 'digital-marketing-essentials', title: 'Digital Marketing Essentials', subtitle: 'SEO, social media and analytics for small teams',
    instructor: 'bas', category: 'business', level: 'ALL_LEVELS', language: 'EN', eur: 15.99, popularity: 5,
    outcomes: ['Plan a simple marketing funnel', 'Grow organic reach on social media', 'Basics of SEO that actually work', 'Measure results with analytics'],
    sections: [
      { title: 'Foundations', lessons: [V('Marketing in a digital world', true), A('Funnel worksheet'), Q()] },
      { title: 'Channels', lessons: [V('Social media that converts'), V('SEO fundamentals'), V('Email marketing'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'SEO primarily improves…', options: ['Paid ads', 'Organic search visibility', 'Email open rates', 'Printing costs'], correct: 1, explanation: 'Search engine optimisation improves unpaid search rankings.' }],
  },
  {
    slug: 'productivity-time-management', title: 'Productivity & Time Management', subtitle: 'Free mini-course: systems that help you finish what matters',
    instructor: 'emma', category: 'personal-development', level: 'ALL_LEVELS', language: 'EN', eur: 0, popularity: 10,
    outcomes: ['Plan your week in 20 minutes', 'Beat procrastination with small steps', 'Protect deep-focus time'],
    sections: [{ title: 'Systems that work', lessons: [V('Why plans fail', true), V('Weekly planning'), A('Templates'), Q('Quick quiz')] }],
    quiz: [{ prompt: 'Time-blocking means…', options: ['Scheduling focused work in your calendar', 'Working without breaks', 'Avoiding meetings entirely'], correct: 0, explanation: 'You reserve calendar blocks for specific work.' }],
  },
  // ---- not yet public: moderation demo ----
  {
    slug: 'react-native-mobile-apps', title: 'React Native: Build Mobile Apps', subtitle: 'Ship iOS and Android apps with one codebase',
    instructor: 'john', category: 'programming', level: 'INTERMEDIATE', language: 'EN', eur: 27.99, popularity: 0, status: 'PENDING_REVIEW',
    outcomes: ['Build cross-platform UIs', 'Navigate with Expo Router', 'Store data securely on device'],
    sections: [
      { title: 'Getting started', lessons: [V('Welcome', true), V('Expo in 10 minutes'), A('Device setup')] },
      { title: 'Building screens', lessons: [V('Layouts with flexbox'), V('Navigation'), Q('Final quiz')] },
    ],
    quiz: [{ prompt: 'React Native renders…', options: ['WebViews', 'Native platform views', 'Canvas only'], correct: 1, explanation: 'Components map to real native views.' }],
  },
  {
    slug: 'deep-learning-pytorch', title: 'Deep Learning with PyTorch', subtitle: 'CNNs, RNNs and transformers from scratch',
    instructor: 'sanne', category: 'data-science', level: 'ADVANCED', language: 'EN', eur: 39.99, popularity: 0, status: 'DRAFT',
    outcomes: ['Train CNNs for images', 'Understand attention'],
    sections: [{ title: 'Tensors', lessons: [V('Tensors and autograd'), A('GPU setup notes')] }],
    quiz: [{ prompt: 'Autograd computes…', options: ['Gradients', 'Datasets', 'Images'], correct: 0, explanation: 'Automatic differentiation.' }],
  },
];

const ARTICLE = (title: string) => `## ${title}

This lesson is a written guide you can come back to at any time.

### Key points

- Read through once, then try each step yourself.
- Keep notes on anything you want to revisit.
- Ask a question in the **Q&A** tab if something is unclear — your instructor answers there.

### Checklist

1. Follow the setup steps in order.
2. Verify each step before moving on.
3. Mark this lesson complete when you are done.

> Tip: short, regular study sessions beat long, rare ones.`;

const ARTICLE_NL = (title: string) => `## ${title}

Deze les is een geschreven handleiding waar je altijd naar terug kunt gaan.

### Belangrijkste punten

- Lees het één keer door en probeer dan elke stap zelf.
- Schrijf op wat je later nog eens wilt bekijken.
- Stel een vraag in het tabblad **Vragen** als iets onduidelijk is. Je docent antwoordt daar.

### Checklist

1. Volg de stappen in volgorde.
2. Controleer elke stap voordat je verdergaat.
3. Markeer deze les als klaar als je alles hebt gedaan.

> Tip: korte, regelmatige studiemomenten werken beter dan lange, af en toe.`;

const DESCRIPTION_NL = (c: CourseSpec) => `${c.subtitle}.

Deze cursus bestaat uit korte, gerichte lessen met praktijkvoorbeelden, notities om te downloaden en een quiz aan het eind van elk hoofdstuk, zodat je kunt controleren of je het begrijpt. Leer in je eigen tempo op de website of in de app. Je voortgang wordt bijgehouden op al je apparaten.

**Voor wie is deze cursus:** voor iedereen die een duidelijke, praktische weg zoekt door ${c.title}, of je nu net begint of gaten in je kennis wilt opvullen.

Rond je alle lessen af en haal je de quizzen, dan krijg je een certificaat met een uniek nummer en een QR-code die iedereen online kan controleren.`;

const DESCRIPTION = (c: CourseSpec) => c.language === 'NL' ? DESCRIPTION_NL(c) : `${c.subtitle}.

This course is structured as short, focused lessons with practical examples, downloadable notes and a quiz at the end of each section so you can check your understanding. Learn at your own pace on the web or the mobile app — your progress syncs across devices.

**Who this course is for:** anyone who wants a clear, practical path through ${c.title.replace(/\(.*\)/, '').trim()}, whether you are starting out or filling gaps in what you already know.

When you finish every lesson and pass the quizzes you receive a certificate with a unique ID and QR code that anyone can verify online.`;

// ----------------------------------------------------------------- people
const firstNames = ['Daan', 'Sanne', 'Lucas', 'Emma', 'Milan', 'Fleur', 'Noah', 'Julia', 'Sem', 'Lotte', 'Finn', 'Noor', 'Levi', 'Saar', 'Bram', 'Eva', 'Sofia', 'Arjun', 'Mei', 'Daniel', 'Anna', 'Kenji', 'Priya', 'Yusuf'];
const lastNames = ['de Jong', 'Jansen', 'de Vries', 'van den Berg', 'Bakker', 'Visser', 'Smit', 'Meijer', 'de Boer', 'Mulder', 'Bos', 'Vos', 'Peters', 'Hendriks', 'Patel', 'Chen', 'Kim', 'Novak'];
// Seeded reviews are samples and say so in the text.
const reviewTexts = [
  'Sample review: clear explanations and great pacing. The quizzes really helped me remember.',
  'Sample review: exactly what I needed, practical and to the point.',
  'Sample review: good course overall, some videos could be a bit shorter.',
  'Sample review: the instructor answers questions quickly.',
  'Sample review: I finally understand this topic. Thank you!',
  'Sample review: solid content, I would love a follow-up advanced course.',
  'Voorbeeldreview: heldere uitleg en een fijn tempo. Bedankt!',
  'Voorbeeldreview: duidelijk opgebouwd, ik kon het goed volgen naast mijn werk.',
  'Sample review: well organised and easy to follow on my phone.',
  null,
];
const questions = [
  { title: 'Is there a downloadable version of the notes?', body: 'I study offline on the bus — can I get these notes as a PDF?', answer: 'Yes! Open the article lesson in this section, it has everything in written form.' },
  { title: 'Error when running the example', body: 'I followed the steps but get an error on the last command. What did I miss?', answer: 'Double-check the version you installed — the course uses the latest LTS. Re-run the setup step and it should work.' },
  { title: 'How long should this take?', body: 'How much time per week do you recommend for this course?', answer: 'About 3–4 hours per week lets you finish comfortably in a month.' },
];

async function main() {
  if (await prisma.user.findUnique({ where: { email: 'admin@edu.local' } })) {
    console.log('Database already seeded. Run `pnpm db:reset` to start over.');
    return;
  }
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

  // ----------------------------------------------------------- settings
  await prisma.platformSetting.createMany({
    data: [
      { key: 'default_commission_bps', value: COMMISSION_BPS },
      { key: 'refund_window_days', value: 14 },
    ],
  });
  for (const platform of ['IOS', 'ANDROID'] as const) {
    await prisma.appVersionPolicy.create({
      data: { platform, minVersion: '1.0.0', latestVersion: '1.0.0', storeUrl: platform === 'IOS' ? 'https://apps.apple.com/app/id0000000000' : 'https://play.google.com/store/apps/details?id=com.edu.app' },
    });
  }
  const cats = new Map<string, string>();
  for (const [i, c] of categories.entries()) cats.set(c.slug, (await prisma.category.create({ data: { ...c, nameMy: '', position: i } })).id);

  // ------------------------------------------------------------- users
  const mkUser = (data: { name: string; email?: string; phone?: string; role?: 'LEARNER' | 'INSTRUCTOR' | 'ADMIN'; locale?: Locale; createdAt?: Date }) =>
    prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        emailVerifiedAt: data.email ? new Date() : null,
        phone: data.phone,
        phoneVerifiedAt: data.phone ? new Date() : null,
        role: data.role ?? 'LEARNER',
        locale: data.locale ?? 'NL',
        passwordHash,
        createdAt: data.createdAt ?? daysAgo(120),
      },
    });

  const admin = await mkUser({ name: 'Admin', email: 'admin@edu.local', role: 'ADMIN', createdAt: daysAgo(200) });
  const instructorIds: Record<string, string> = {};
  for (const ins of instructors) {
    const u = await mkUser({ name: ins.name, email: ins.email, role: 'INSTRUCTOR', createdAt: daysAgo(180), locale: ins.locale });
    await prisma.instructorProfile.create({ data: { userId: u.id, status: 'APPROVED', reviewedAt: daysAgo(170), headline: ins.headline, bio: ins.bio } });
    instructorIds[ins.key] = u.id;
  }

  const demoLearner = await mkUser({ name: 'Daan Mulder', email: 'learner1@edu.local', createdAt: daysAgo(75) });
  // Demo phone numbers are made up but sit in the real Dutch mobile range: never send real SMS to this data.
  const phoneLearner = await mkUser({ name: 'Fleur Jansen', phone: '+31612345678', createdAt: daysAgo(40) });
  const englishLearner = await mkUser({ name: 'Sarah Lee', email: 'learner3@edu.local', locale: 'EN', createdAt: daysAgo(20) });
  const applicant = await mkUser({ name: 'Pieter de Boer', email: 'applicant@edu.local', createdAt: daysAgo(5) });
  await prisma.instructorProfile.create({
    data: { userId: applicant.id, status: 'PENDING', headline: 'Wiskundedocent (voorbeeldprofiel)', bio: 'Ik geef al tien jaar wiskunde op de middelbare school en wil cursussen maken ter voorbereiding op het eindexamen.' },
  });

  const crowd = [];
  for (let i = 0; i < 40; i++) {
    const name = `${pick(firstNames)} ${pick(lastNames)}`;
    const usesPhone = rand() < 0.35;
    crowd.push(
      await mkUser({
        name,
        email: usesPhone ? undefined : `${name.toLowerCase().replace(/[^a-z]+/g, '.')}.${i}@example.com`,
        phone: usesPhone ? `+316${String(20000000 + i * 7919).slice(0, 8)}` : undefined,
        locale: i % 4 === 0 ? 'EN' : 'NL',
        createdAt: daysAgo(int(1, 90)),
      }),
    );
  }

  // ----------------------------------------------------------- courses
  type Built = { id: string; spec: CourseSpec; lessons: { id: string; type: string }[]; quizzes: { id: string; lessonId: string; questions: { id: string; options: { id: string; isCorrect: boolean }[] }[] }[] };
  const built: Built[] = [];
  for (const spec of courses) {
    const instructorId = instructorIds[spec.instructor]!;
    const status = spec.status ?? 'PUBLISHED';
    const course = await prisma.course.create({
      data: {
        slug: spec.slug,
        title: spec.title,
        subtitle: spec.subtitle,
        description: DESCRIPTION(spec),
        outcomes: spec.outcomes,
        requirements: spec.level === 'ADVANCED' ? ['Comfortable with the basics of the topic', 'A computer with internet access'] : ['No prior experience needed', 'A computer or phone with internet access'],
        level: spec.level,
        language: spec.language,
        instructorId,
        categoryId: cats.get(spec.category)!,
        isFree: spec.eur === 0,
        priceEur: Math.round(spec.eur * 100),
        status,
        submittedAt: status === 'PENDING_REVIEW' ? daysAgo(1) : status === 'PUBLISHED' ? daysAgo(int(60, 150)) : null,
        publishedAt: status === 'PUBLISHED' ? daysAgo(int(60, 150)) : null,
        moderatedById: status === 'PUBLISHED' ? admin.id : null,
        createdAt: daysAgo(160),
      },
    });
    const b: Built = { id: course.id, spec, lessons: [], quizzes: [] };
    let total = 0;
    for (const [si, s] of spec.sections.entries()) {
      const section = await prisma.section.create({ data: { courseId: course.id, title: s.title, position: si } });
      for (const [li, l] of s.lessons.entries()) {
        let videoId: string | undefined;
        let durationSec = 0;
        if (l.type === 'VIDEO') {
          const stream = streamList[(si * 3 + li + built.length) % streamList.length]!;
          durationSec = stream.sec;
          const v = await prisma.videoAsset.create({
            data: {
              uploaderId: instructorId,
              sourceKey: stream.url,
              hlsMasterKey: stream.url,
              status: 'READY',
              durationSec,
              subtitles: {
                create: [
                  { language: 'en', label: 'English', fileKey: '/demo/subtitles/en.vtt' },
                  { language: 'nl', label: 'Nederlands', fileKey: '/demo/subtitles/nl.vtt' },
                ],
              },
            },
          });
          videoId = v.id;
        } else if (l.type === 'ARTICLE') durationSec = 300;
        else durationSec = 180;
        total += durationSec;
        const lesson = await prisma.lesson.create({
          data: { sectionId: section.id, title: l.t, type: l.type, position: li, isPreview: !!l.preview, durationSec, videoId, articleBody: l.type === 'ARTICLE' ? (spec.language === 'NL' ? ARTICLE_NL(l.t) : ARTICLE(l.t)) : null },
        });
        b.lessons.push({ id: lesson.id, type: l.type });
        if (l.type === 'QUIZ') {
          const quiz = await prisma.quiz.create({
            data: {
              lessonId: lesson.id,
              passingScore: 70,
              questions: {
                create: spec.quiz.map((q, qi) => ({
                  type: q.options.length === 2 ? 'TRUE_FALSE' : 'SINGLE_CHOICE',
                  prompt: q.prompt,
                  explanation: q.explanation,
                  position: qi,
                  options: { create: q.options.map((text, oi) => ({ text, isCorrect: oi === q.correct, position: oi })) },
                })),
              },
            },
            include: { questions: { include: { options: true } } },
          });
          b.quizzes.push({ id: quiz.id, lessonId: lesson.id, questions: quiz.questions });
        }
      }
    }
    await prisma.course.update({ where: { id: course.id }, data: { lessonCount: b.lessons.length, totalDurationSec: total } });
    built.push(b);
  }

  // ------------------------------------------------- enrollments & sales
  const published = built.filter((b) => (b.spec.status ?? 'PUBLISHED') === 'PUBLISHED');
  const weights = published.map((b) => b.spec.popularity);
  const weightedPick = () => {
    let r = rand() * weights.reduce((a, b) => a + b, 0);
    for (const [i, w] of weights.entries()) if ((r -= w) <= 0) return published[i]!;
    return published[0]!;
  };

  async function enroll(userId: string, course: Built, at: Date, opts: { provider?: PaymentProvider; progress?: number } = {}) {
    const exists = await prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } } });
    if (exists) return null;
    let orderItemId: string | undefined;
    if (course.spec.eur > 0) {
      const currency: Currency = 'EUR';
      const provider: PaymentProvider = opts.provider ?? pick(['IDEAL', 'IDEAL', 'IDEAL', 'STRIPE'] as const);
      const price = Math.round(course.spec.eur * 100);
      const platformFee = Math.floor((price * COMMISSION_BPS) / 10_000);
      const order = await prisma.order.create({
        data: {
          userId,
          status: 'PAID',
          currency,
          subtotal: price,
          total: price,
          paidAt: at,
          createdAt: at,
          invoiceNumber: `INV-${at.getFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`,
          items: { create: { courseId: course.id, listPrice: price, finalPrice: price, commissionRateBps: COMMISSION_BPS, platformFee, instructorShare: price - platformFee } },
          payments: { create: { provider, providerRef: `sim_${provider.toLowerCase()}_${randomBytes(9).toString('hex')}`, status: 'SUCCEEDED', amount: price, currency, idempotencyKey: randomBytes(16).toString('hex'), createdAt: at } },
        },
        include: { items: true },
      });
      const item = order.items[0]!;
      orderItemId = item.id;
      const availableAt = new Date(at.getTime() + 14 * DAY);
      await prisma.instructorEarning.create({
        data: {
          instructorId: instructorIds[course.spec.instructor]!,
          orderItemId: item.id,
          amount: item.instructorShare,
          currency,
          status: availableAt.getTime() < NOW ? 'AVAILABLE' : 'PENDING',
          availableAt,
          createdAt: at,
        },
      });
    }
    const progress = opts.progress ?? (rand() < 0.25 ? 100 : int(0, 90));
    const doneCount = Math.floor((progress / 100) * course.lessons.length);
    const completed = doneCount === course.lessons.length;
    const enrollment = await prisma.enrollment.create({
      data: {
        userId,
        courseId: course.id,
        source: course.spec.eur > 0 ? 'PURCHASE' : 'FREE',
        orderItemId,
        enrolledAt: at,
        progressPercent: completed ? 100 : Math.floor((doneCount / course.lessons.length) * 100),
        lastLessonId: course.lessons[Math.min(doneCount, course.lessons.length - 1)]!.id,
        completedAt: completed ? new Date(Math.min(NOW, at.getTime() + int(3, 20) * DAY)) : null,
      },
    });
    for (const l of course.lessons.slice(0, doneCount)) {
      await prisma.lessonProgress.create({ data: { userId, lessonId: l.id, completedAt: new Date(Math.min(NOW, at.getTime() + DAY)), positionSec: 0, maxPositionSec: 0 } });
    }
    for (const q of course.quizzes.filter((q) => course.lessons.slice(0, doneCount).some((l) => l.id === q.lessonId))) {
      await prisma.quizAttempt.create({
        data: {
          quizId: q.id,
          userId,
          attemptNo: 1,
          score: 100,
          passed: true,
          submittedAt: new Date(Math.min(NOW, at.getTime() + DAY)),
          answers: { create: q.questions.map((qq) => ({ questionId: qq.id, selectedOptionIds: qq.options.filter((o) => o.isCorrect).map((o) => o.id), isCorrect: true, pointsAwarded: 1 })) },
        },
      });
    }
    if (completed) {
      const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      const code = randomBytes(5).toString('hex').toUpperCase();
      await prisma.certificate.create({
        data: { serial: `EDU-${code.slice(0, 5)}-${code.slice(5)}`, userId, courseId: course.id, learnerName: u.name, courseTitle: course.spec.title, instructorName: instructors.find((i) => i.key === course.spec.instructor)!.name, issuedAt: enrollment.completedAt! },
      });
    }
    await prisma.course.update({ where: { id: course.id }, data: { enrollmentCount: { increment: 1 } } });
    return enrollment;
  }

  // Sales spread over the last 60 days, trending upward.
  for (const u of crowd) {
    const n = int(1, 4);
    for (let i = 0; i < n; i++) {
      const ago = Math.floor(Math.pow(rand(), 1.6) * 60);
      await enroll(u.id, weightedPick(), daysAgo(ago));
    }
  }

  // Demo learner: a mix of states to show off the player.
  const bySlug = (s: string) => built.find((b) => b.spec.slug === s)!;
  await enroll(demoLearner.id, bySlug('modern-javascript-complete-guide'), daysAgo(30), { progress: 40, provider: 'STRIPE' });
  await enroll(demoLearner.id, bySlug('productivity-time-management'), daysAgo(25), { progress: 100 });
  await enroll(demoLearner.id, bySlug('ui-ux-design-figma'), daysAgo(6), { progress: 15, provider: 'IDEAL' });
  await prisma.cartItem.create({ data: { userId: demoLearner.id, courseId: bySlug('python-data-analysis').id } });
  await enroll(phoneLearner.id, bySlug('presenteren-in-het-engels'), daysAgo(12), { progress: 60, provider: 'IDEAL' });
  await enroll(phoneLearner.id, bySlug('engels-voor-dagelijkse-gesprekken'), daysAgo(15), { progress: 100 });
  await enroll(englishLearner.id, bySlug('machine-learning-foundations'), daysAgo(3), { progress: 10, provider: 'IDEAL' });

  // --------------------------------------------------- reviews & Q&A
  for (const b of published) {
    const enrolled = await prisma.enrollment.findMany({ where: { courseId: b.id }, select: { userId: true, enrolledAt: true } });
    const reviewers = enrolled.filter(() => rand() < 0.55);
    for (const r of reviewers) {
      const rating = rand() < 0.65 ? 5 : rand() < 0.75 ? 4 : int(2, 3);
      await prisma.review.create({ data: { userId: r.userId, courseId: b.id, rating, body: pick(reviewTexts), createdAt: new Date(Math.min(NOW, r.enrolledAt.getTime() + int(1, 10) * DAY)) } });
    }
    const agg = await prisma.review.aggregate({ where: { courseId: b.id }, _avg: { rating: true }, _count: true });
    await prisma.course.update({ where: { id: b.id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });

    const firstVideo = b.lessons.find((l) => l.type === 'VIDEO');
    if (firstVideo && enrolled.length > 1) {
      for (const q of questions.slice(0, int(1, 3))) {
        const asker = pick(enrolled);
        const question = await prisma.lessonQuestion.create({
          data: { lessonId: firstVideo.id, userId: asker.userId, title: q.title, body: q.body, isResolved: true, createdAt: daysAgo(int(2, 20)) },
        });
        await prisma.lessonAnswer.create({ data: { questionId: question.id, userId: instructorIds[b.spec.instructor]!, body: q.answer, isInstructor: true, createdAt: daysAgo(1) } });
      }
    }
  }

  await prisma.notification.createMany({
    data: [
      { userId: demoLearner.id, type: 'CERTIFICATE_ISSUED', title: 'Certificate earned 🎉', body: 'You completed Productivity & Time Management.', createdAt: daysAgo(10) },
      { userId: demoLearner.id, type: 'QA_REPLY', title: 'Your instructor replied', body: 'Re: How long should this take?', createdAt: daysAgo(1), readAt: null },
      { userId: instructorIds.john!, type: 'SYSTEM', title: 'Welcome to the instructor studio', body: 'Your React Native course is waiting for review.', createdAt: daysAgo(1) },
    ],
  });

  await seedInstructorSupport(cats, instructorIds, applicant.id, admin.id, mkUser);
  await seedChatAndReports(prisma);

  const counts = await Promise.all([prisma.user.count(), prisma.course.count(), prisma.enrollment.count(), prisma.order.count({ where: { status: 'PAID' } }), prisma.review.count()]);
  console.log(`Seeded users=${counts[0]} courses=${counts[1]} enrollments=${counts[2]} paidOrders=${counts[3]} reviews=${counts[4]}`);
  console.log(`Logins (password ${PASSWORD}): admin@edu.local · instructor2@edu.local · learner1@edu.local · learner3@edu.local · phone 0612345678`);
}

/**
 * Instructor portfolios, applications and support requests (all sample content). Applications have no
 * uploaded files: the seed can't put objects in storage, so photo/CV show as missing in the admin review.
 */
async function seedInstructorSupport(
  cats: Map<string, string>,
  instructorIds: Record<string, string>,
  applicantId: string,
  adminId: string,
  mkUser: (d: { name: string; email?: string; createdAt?: Date }) => Promise<{ id: string }>,
) {
  const extra: Record<string, { cat: string; expertise: string[]; years: number; role: string; teach: 'NL' | 'EN' | 'NL_EN' }> = {
    john: { cat: 'programming', expertise: ['TypeScript', 'React', 'Node.js'], years: 12, role: 'Staff engineer (sample)', teach: 'EN' },
    lotte: { cat: 'languages', expertise: ['Business English', 'Presenting', 'Writing'], years: 9, role: 'Language trainer (sample)', teach: 'NL_EN' },
    sanne: { cat: 'data-science', expertise: ['Python', 'Statistics', 'Machine learning'], years: 7, role: 'Data scientist (sample)', teach: 'NL_EN' },
    emma: { cat: 'design', expertise: ['Figma', 'UX research', 'Typography'], years: 10, role: 'Product designer (sample)', teach: 'EN' },
    bas: { cat: 'business', expertise: ['Starting a business', 'Sales', 'Planning'], years: 15, role: 'Founder (sample)', teach: 'NL' },
  };
  for (const [i, ins] of instructors.entries()) {
    const x = extra[ins.key]!;
    await prisma.instructorProfile.update({
      where: { userId: instructorIds[ins.key]! },
      data: {
        slug: ins.name.toLowerCase().replace(/[^a-z]+/g, '-'),
        publishedAt: daysAgo(170),
        reference: `APP-${100100 + i}`,
        submittedAt: daysAgo(172),
        portfolio: {
          displayName: ins.name, photoKey: null, headline: ins.headline, bio: ins.bio, categoryId: cats.get(x.cat) ?? null,
          teachLanguage: x.teach, languages: x.teach === 'EN' ? ['EN'] : ['NL', 'EN'], years: x.years, currentRole: x.role,
          experience: [], degree: '', institution: '', certifications: '', expertise: x.expertise,
          website: '', linkedin: '', portfolioLinks: [], portfolioFileKey: null,
        },
      },
    });
  }

  // Pieter: a complete application waiting for review.
  await prisma.instructorProfile.update({
    where: { userId: applicantId },
    data: {
      // The timeline shows events from the application's start, so the record must predate the submission.
      createdAt: daysAgo(5),
      reference: 'APP-104233',
      submittedAt: daysAgo(2),
      application: {
        firstName: 'Pieter', lastName: 'de Boer', email: 'applicant@edu.local', phone: '', country: 'NL', city: 'Zwolle',
        displayName: 'Pieter de Boer', headline: 'Wiskundedocent (voorbeeldprofiel)',
        bio: 'Voorbeeldtekst. Ik geef al tien jaar wiskunde op de middelbare school, vooral in de bovenbouw van havo en vwo. Ik merk elk jaar dat leerlingen vastlopen op dezelfde onderwerpen: functies, differentiëren en kansrekening. In mijn cursussen leg ik die stof stap voor stap uit, met veel voorbeelden en oefenopgaven, zodat je goed voorbereid aan het eindexamen begint.',
        languages: ['NL'], website: '', linkedin: '', portfolioMode: 'LINK', portfolioLinks: ['https://example.com/sample-portfolio'],
        years: 10, currentRole: 'Docent wiskunde, voorbeeldschool', experience: [{ role: 'Docent wiskunde', organisation: 'Voorbeeldschool', period: '2015 – nu' }],
        degree: 'Lerarenopleiding wiskunde (voorbeeld)', institution: 'Voorbeeldhogeschool', certifications: '',
        categoryId: cats.get('personal-development') ?? null, teachLanguage: 'NL', expertise: ['Wiskunde B', 'Examentraining', 'Kansrekening'],
        teachingLevel: 'PROFESSIONAL', courseTitle: 'Wiskunde B: eindexamentraining (voorbeeld)', courseOutline: 'Zes modules, elk met uitleg, voorbeelden en oefenexamens.',
        sampleMode: 'LINK', sampleLink: 'https://example.com/sample-lesson', trader: 'PRIVATE', acceptTerms: true, acceptPrivacy: true, confirmTrue: true,
      },
    },
  });

  // A second applicant, sent back with per-field comments.
  const noor = await mkUser({ name: 'Noor Visser', email: 'applicant2@edu.local', createdAt: daysAgo(9) });
  await prisma.instructorProfile.create({
    data: {
      userId: noor.id,
      createdAt: daysAgo(9),
      status: 'CHANGES_REQUESTED',
      reference: 'APP-104118',
      submittedAt: daysAgo(4),
      reviewedAt: daysAgo(3),
      reviewComments: { bio: 'Tell learners what they will be able to do after your course.', sample: 'The sample video link does not open; please check the sharing settings.', _general: 'Nearly there. (Sample comments)' },
      application: {
        firstName: 'Noor', lastName: 'Visser', email: 'applicant2@edu.local', country: 'NL', city: 'Utrecht', displayName: 'Noor Visser',
        headline: 'Fotograaf (voorbeeldprofiel)', bio: 'Voorbeeldtekst. Ik fotografeer bruiloften en portretten.', languages: ['NL', 'EN'], portfolioMode: 'LINK',
        portfolioLinks: ['https://example.com/sample-photos'], years: 6, categoryId: cats.get('design') ?? null, teachLanguage: 'NL', expertise: ['Portretfotografie', 'Licht'],
        teachingLevel: 'SOME', courseTitle: 'Portretten met daglicht (voorbeeld)', sampleMode: 'LINK', sampleLink: 'https://example.com/broken-sample',
        trader: 'BUSINESS', businessName: 'Noor Visser Fotografie (voorbeeld)', kvk: '', acceptTerms: true, acceptPrivacy: true, confirmTrue: true,
      },
    },
  });
  await prisma.auditLog.createMany({
    data: [
      { actorId: noor.id, action: 'instructor.application_submit', targetType: 'user', targetId: noor.id, createdAt: daysAgo(4) },
      { actorId: adminId, action: 'instructor.request_changes', targetType: 'user', targetId: noor.id, metadata: { note: 'Nearly there. (Sample comments)' }, createdAt: daysAgo(3) },
      { actorId: applicantId, action: 'instructor.application_submit', targetType: 'user', targetId: applicantId, createdAt: daysAgo(2) },
    ],
  });

  // Support requests from John (sample content): one waiting, one answered, one resolved.
  const john = instructorIds.john!;
  const course = await prisma.course.findFirst({ where: { instructorId: john }, select: { id: true } });
  const ticket = (t: { category: 'PAYOUT' | 'COMPLAINT' | 'COURSE_REVIEW'; subject: string; status: 'OPEN' | 'ANSWERED' | 'RESOLVED'; days: number; messages: [boolean, string][]; note?: string }) =>
    prisma.supportTicket.create({
      data: {
        instructorId: john,
        category: t.category,
        subject: t.subject,
        status: t.status,
        courseId: t.category === 'PAYOUT' ? null : (course?.id ?? null),
        lastMessageAt: daysAgo(t.days, 0),
        createdAt: daysAgo(t.days + 1, 0),
        ...(t.status === 'RESOLVED' && { resolvedAt: daysAgo(t.days, 0), resolvedById: adminId, resolutionNote: t.note ?? null }),
        messages: {
          create: t.messages.map(([fromTeam, body], i) => ({
            senderId: fromTeam ? adminId : john,
            fromTeam,
            body,
            createdAt: new Date(daysAgo(t.days + 1, 0).getTime() + i * 3_600_000),
            // The last message of an OPEN request is the lecturer's, unread by the team.
            readAt: t.status === 'OPEN' && i === t.messages.length - 1 ? null : daysAgo(t.days, 0),
          })),
        },
      },
    });
  await ticket({ category: 'PAYOUT', subject: 'When are my earnings paid out? (sample)', status: 'OPEN', days: 0, messages: [[false, 'My dashboard shows earnings as pending. When do they become available? (Sample message)']] });
  await ticket({
    category: 'COMPLAINT', subject: 'A learner keeps asking for refunds (sample)', status: 'ANSWERED', days: 1,
    messages: [[false, 'One learner asked for a refund four times this week, each time after finishing a module. (Sample message)'], [true, 'Thanks for telling us. We are looking at the account and will get back to you. (Sample message)']],
  });
  await ticket({
    category: 'COURSE_REVIEW', subject: 'Why was my course sent back? (sample)', status: 'RESOLVED', days: 6, note: 'Explained the missing preview lesson; the course is approved now. (Sample)',
    messages: [[false, 'My course was rejected but I do not understand the reason. (Sample message)'], [true, 'The course needs at least one free preview lesson. Mark one lesson as preview and submit again. (Sample message)']],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
