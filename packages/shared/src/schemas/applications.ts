import { z } from 'zod';

/**
 * Instructor application ("portfolio dashboard"). One form, every field tagged public (becomes the
 * portfolio when an admin approves) or private (only for the review). The API and both web sides read
 * the field list and the submit rule from here, so they can't drift.
 */

const text = (max: number) => z.string().trim().max(max);
export const HttpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v), 'Use a link that starts with http:// or https://');
const optionalUrl = z.union([HttpUrlSchema, z.literal('')]);

export const ApplicationCountrySchema = z.enum(['NL', 'BE', 'DE', 'OTHER_EU', 'NON_EU']);
export const SpokenLanguageSchema = z.enum(['NL', 'EN', 'OTHER']);
export const TeachLanguageSchema = z.enum(['NL', 'EN', 'NL_EN']);
export const TeachingLevelSchema = z.enum(['NONE', 'SOME', 'PROFESSIONAL']);
export const TraderTypeSchema = z.enum(['BUSINESS', 'PRIVATE']);
/** The lecturer chooses one of two ways for the portfolio and for the sample lesson. */
export const PortfolioModeSchema = z.enum(['LINK', 'FILE']);
export const SampleModeSchema = z.enum(['LINK', 'UPLOAD']);

export const ApplicationExperienceSchema = z.object({ role: text(120), organisation: text(120), period: text(40) });

/** A draft: every field optional (saved as the lecturer goes); lengths and formats still enforced. */
export const ApplicationDraftSchema = z
  .object({
    firstName: text(80),
    lastName: text(80),
    email: z.union([z.string().trim().max(200).email(), z.literal('')]),
    phone: text(40),
    country: ApplicationCountrySchema,
    city: text(80),
    displayName: text(80),
    headline: text(80),
    bio: text(5000),
    languages: z.array(SpokenLanguageSchema).max(3),
    website: optionalUrl,
    linkedin: optionalUrl,
    portfolioMode: PortfolioModeSchema,
    portfolioLinks: z.array(HttpUrlSchema).max(8),
    years: z.number().int().min(0).max(70).nullable(),
    currentRole: text(120),
    experience: z.array(ApplicationExperienceSchema).max(10),
    degree: text(120),
    institution: text(120),
    certifications: text(1000),
    categoryId: text(40),
    teachLanguage: TeachLanguageSchema,
    expertise: z.array(text(40).min(1)).max(15),
    teachingLevel: TeachingLevelSchema,
    courseTitle: text(120),
    courseOutline: text(3000),
    sampleMode: SampleModeSchema,
    sampleLink: optionalUrl,
    trader: TraderTypeSchema,
    businessName: text(120),
    kvk: z.union([z.string().trim().regex(/^\d{8}$/, 'A KvK number has 8 digits'), z.literal('')]),
    vat: text(20),
    kor: z.boolean(),
    acceptTerms: z.boolean(),
    acceptPrivacy: z.boolean(),
    confirmTrue: z.boolean(),
  })
  .partial()
  .strict();
export type ApplicationDraft = z.infer<typeof ApplicationDraftSchema>;

export const ApplicationFileKindSchema = z.enum(['PHOTO', 'CV', 'CERTIFICATE', 'PORTFOLIO', 'SAMPLE_VIDEO']);
export type ApplicationFileKind = z.infer<typeof ApplicationFileKindSchema>;
/** Kinds that appear on the published portfolio: copied to the public bucket at approval, never before. */
export const PORTFOLIO_FILE_KINDS: readonly ApplicationFileKind[] = ['PHOTO', 'PORTFOLIO'];
export const FILE_LIMITS: Record<ApplicationFileKind, { maxBytes: number; maxCount: number; types: string }> = {
  PHOTO: { maxBytes: 5 * 1024 * 1024, maxCount: 1, types: 'JPEG, PNG or WebP' },
  CV: { maxBytes: 10 * 1024 * 1024, maxCount: 1, types: 'PDF' },
  CERTIFICATE: { maxBytes: 10 * 1024 * 1024, maxCount: 5, types: 'PDF, JPEG, PNG or WebP' },
  PORTFOLIO: { maxBytes: 20 * 1024 * 1024, maxCount: 1, types: 'PDF, JPEG, PNG or WebP' },
  SAMPLE_VIDEO: { maxBytes: 100 * 1024 * 1024, maxCount: 1, types: 'MP4, WebM or MOV' },
};

/** Keys an admin can comment on when sending an application back (form fields plus the uploads). */
export const ApplicationFieldKeySchema = z.enum([
  'firstName', 'lastName', 'email', 'phone', 'country', 'city',
  'displayName', 'photo', 'headline', 'bio', 'languages', 'website', 'linkedin', 'portfolio',
  'years', 'currentRole', 'experience', 'degree', 'institution', 'certifications',
  'categoryId', 'teachLanguage', 'expertise', 'teachingLevel', 'courseTitle', 'courseOutline', 'sample',
  'cv', 'certificateFiles',
  'trader', 'businessName', 'kvk', 'vat', 'kor',
]);
export type ApplicationFieldKey = z.infer<typeof ApplicationFieldKeySchema>;

export interface ApplicationFieldInfo {
  key: ApplicationFieldKey;
  label: string;
  step: number;
  visibility: 'public' | 'private';
}
export const APPLICATION_STEPS = ['Personal details', 'Public profile', 'Experience', 'What you teach', 'Documents', 'Business and tax', 'Review and submit'] as const;
const f = (key: ApplicationFieldKey, label: string, step: number, visibility: 'public' | 'private'): ApplicationFieldInfo => ({ key, label, step, visibility });
export const APPLICATION_FIELDS: readonly ApplicationFieldInfo[] = [
  f('firstName', 'Legal first name', 0, 'private'), f('lastName', 'Legal last name', 0, 'private'), f('email', 'Email', 0, 'private'),
  f('phone', 'Phone', 0, 'private'), f('country', 'Country', 0, 'private'), f('city', 'City', 0, 'private'),
  f('displayName', 'Display name', 1, 'public'), f('photo', 'Profile photo', 1, 'public'), f('headline', 'Headline', 1, 'public'),
  f('bio', 'Bio', 1, 'public'), f('languages', 'Languages spoken', 1, 'public'), f('website', 'Website', 1, 'public'),
  f('linkedin', 'LinkedIn', 1, 'public'), f('portfolio', 'Portfolio', 1, 'public'),
  f('years', 'Years of experience', 2, 'public'), f('currentRole', 'Current role', 2, 'public'), f('experience', 'Work experience', 2, 'public'),
  f('degree', 'Highest degree or training', 2, 'public'), f('institution', 'Institution', 2, 'public'), f('certifications', 'Certifications', 2, 'public'),
  f('categoryId', 'Main category', 3, 'public'), f('teachLanguage', 'Teaching language', 3, 'public'), f('expertise', 'Areas of expertise', 3, 'public'),
  f('teachingLevel', 'Teaching experience', 3, 'private'), f('courseTitle', 'First course title', 3, 'private'),
  f('courseOutline', 'Course outline', 3, 'private'), f('sample', 'Sample lesson', 3, 'private'),
  f('cv', 'CV', 4, 'private'), f('certificateFiles', 'Certificate files', 4, 'private'),
  f('trader', 'Teaching as', 5, 'private'), f('businessName', 'Business name', 5, 'private'), f('kvk', 'KvK number', 5, 'private'),
  f('vat', 'VAT number', 5, 'private'), f('kor', 'Small business scheme (KOR)', 5, 'private'),
];
export const fieldLabel = (key: string) => APPLICATION_FIELDS.find((x) => x.key === key)?.label ?? key;

export const BIO_MIN_WORDS = 50;
export const MAX_SUBMITS_PER_DAY = 3;
/** Applications that are not approved are deleted after this many days (privacy promise in step 7). */
export const APPLICATION_RETENTION_DAYS = 28;

export const wordCount = (s: string | undefined) => (s?.trim() ? s.trim().split(/\s+/).length : 0);
/** "No prices, contact details or links" in the public bio. */
export const bioHasContactOrPrice = (s: string | undefined) => !!s && /(https?:\/\/|www\.|\S+@\S+\.\S+|€\s?\d|\d\s?(eur|euro)\b|(\+|00)\d[\d\s-]{7,})/i.test(s);

export type ApplicationRequirement = ApplicationFieldKey | 'acceptTerms' | 'acceptPrivacy' | 'confirmTrue';

/**
 * What still has to be filled in before the application can be submitted. Same rule on both sides:
 * the form shows it as a checklist, the API refuses a submit while anything is missing.
 */
export function missingForSubmit(a: ApplicationDraft, files: { kind: ApplicationFileKind }[]): ApplicationRequirement[] {
  const has = (k: ApplicationFileKind) => files.some((x) => x.kind === k);
  const filled = (v: string | undefined) => !!v && v.trim().length > 0;
  const missing: ApplicationRequirement[] = [];
  if (!filled(a.firstName)) missing.push('firstName');
  if (!filled(a.lastName)) missing.push('lastName');
  if (!filled(a.email)) missing.push('email');
  if (!a.country) missing.push('country');
  if (!filled(a.displayName)) missing.push('displayName');
  if (!has('PHOTO')) missing.push('photo');
  if (!filled(a.headline)) missing.push('headline');
  if (wordCount(a.bio) < BIO_MIN_WORDS || bioHasContactOrPrice(a.bio)) missing.push('bio');
  if (a.portfolioMode === 'FILE' && !has('PORTFOLIO')) missing.push('portfolio');
  if (a.years === undefined || a.years === null) missing.push('years');
  if (!filled(a.categoryId)) missing.push('categoryId');
  if (!a.teachLanguage) missing.push('teachLanguage');
  if (!a.expertise?.length) missing.push('expertise');
  if (!filled(a.courseTitle)) missing.push('courseTitle');
  if (a.sampleMode === 'UPLOAD' ? !has('SAMPLE_VIDEO') : !filled(a.sampleLink)) missing.push('sample');
  if (!has('CV')) missing.push('cv');
  if (!a.trader) missing.push('trader');
  if (!a.acceptTerms) missing.push('acceptTerms');
  if (!a.acceptPrivacy) missing.push('acceptPrivacy');
  if (!a.confirmTrue) missing.push('confirmTrue');
  return missing;
}

/** "Send back": at least one comment, each on a known field. */
export const RequestChangesSchema = z.object({
  comments: z
    .record(z.string(), z.string().trim().min(2).max(1000))
    .refine((c) => Object.keys(c).length > 0, 'Add at least one comment')
    .refine((c) => Object.keys(c).every((k) => ApplicationFieldKeySchema.safeParse(k).success), 'Unknown field'),
  note: z.string().trim().max(1000).optional(),
});
export type RequestChangesInput = z.input<typeof RequestChangesSchema>;

export const ApproveApplicationSchema = z.object({ note: z.string().trim().max(1000).optional() });

/** Portfolio fields a lecturer can ask the team to change, and the team can edit (PortfolioEditSchema text fields). */
export const PORTFOLIO_EDITABLE_FIELDS = ['displayName', 'headline', 'bio', 'expertise', 'currentRole', 'degree', 'institution', 'certifications', 'website', 'linkedin'] as const;

/** What the EDU team may change on a published portfolio (change requests). */
export const PortfolioEditSchema = z
  .object({
    displayName: text(80).min(1),
    headline: text(80).min(1),
    bio: text(5000).min(1),
    expertise: z.array(text(40).min(1)).max(15),
    languages: z.array(SpokenLanguageSchema).max(3),
    website: optionalUrl,
    linkedin: optionalUrl,
    portfolioLinks: z.array(HttpUrlSchema).max(8),
    currentRole: text(120),
    experience: z.array(ApplicationExperienceSchema).max(10),
    degree: text(120),
    institution: text(120),
    certifications: text(1000),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Nothing to change');
export type PortfolioEditInput = z.input<typeof PortfolioEditSchema>;
