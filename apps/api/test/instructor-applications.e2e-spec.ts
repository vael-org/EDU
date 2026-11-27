import { ApplicationsCleanupService } from '../src/modules/applications/applications-cleanup.service';
import { createTestApp, createUser, login, resetDb, TestContext } from './helpers';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f00000000049454e44ae426082', 'hex');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(32)]);

const BIO = Array.from({ length: 55 }, (_, i) => `word${i}`).join(' ');

/** A complete application except the uploads (photo and CV are files). */
const complete = (categoryId: string) => ({
  firstName: 'Lotte', lastName: 'Jansen', email: 'lotte@private.test', phone: '+31612345612', country: 'NL', city: 'Utrecht',
  displayName: 'Lotte J.', headline: 'UX designer teaching Figma', bio: BIO, languages: ['NL', 'EN'],
  website: 'https://lotte.example', linkedin: '', portfolioMode: 'LINK', portfolioLinks: ['https://behance.example/lotte'],
  years: 9, currentRole: 'Senior UX designer', experience: [{ role: 'UX designer', organisation: 'Studio', period: '2017 – 2021' }],
  degree: 'BA Design', institution: 'HKU', certifications: 'Certified usability analyst',
  categoryId, teachLanguage: 'NL_EN', expertise: ['Figma', 'UX research'], teachingLevel: 'SOME',
  courseTitle: 'Figma for complete beginners', courseOutline: 'Six modules from zero to a prototype', sampleMode: 'LINK', sampleLink: 'https://video.example/sample',
  trader: 'BUSINESS', businessName: 'Lotte Design', kvk: '12345678', vat: 'NL001234567B01', kor: false,
  acceptTerms: true, acceptPrivacy: true, confirmTrue: true,
});

describe('Instructor applications (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => (ctx = await createTestApp()));
  afterAll(async () => ctx.close());
  beforeEach(async () => resetDb(ctx));

  const setup = async () => {
    const category = await ctx.prisma.category.create({ data: { slug: 'design', nameEn: 'Design', nameMy: '', nameNl: 'Ontwerp' } });
    await createUser(ctx, { email: 'admin@test.local', role: 'ADMIN' });
    const applicant = await createUser(ctx, { email: 'lotte@test.local', name: 'Lotte Jansen' });
    await createUser(ctx, { email: 'other@test.local', name: 'Other Learner' });
    await createUser(ctx, { email: 'teacher@test.local', role: 'INSTRUCTOR' });
    return {
      category,
      applicant,
      me: await login(ctx, 'lotte@test.local'),
      admin: await login(ctx, 'admin@test.local'),
      other: await login(ctx, 'other@test.local'),
      teacher: await login(ctx, 'teacher@test.local'),
    };
  };

  /** Draft + photo + CV, ready to submit. */
  const fill = async (s: Awaited<ReturnType<typeof setup>>) => {
    expect((await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send(complete(s.category.id))).status).toBe(200);
    expect((await ctx.http().post('/v1/me/instructor-application/files/PHOTO').set(s.me.auth).attach('file', PNG, { filename: 'me.png', contentType: 'image/png' })).status).toBe(201);
    expect((await ctx.http().post('/v1/me/instructor-application/files/CV').set(s.me.auth).attach('file', PDF, { filename: 'cv.pdf', contentType: 'application/pdf' })).status).toBe(201);
  };
  const submit = (s: { me: { auth: Record<string, string> } }) => ctx.http().post('/v1/me/instructor-application/submit').set(s.me.auth);

  it('a draft saves part of the form, lists what is missing, and is not in the review queue', async () => {
    const s = await setup();
    const empty = await ctx.http().get('/v1/me/instructor-application').set(s.me.auth);
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ status: null, reference: null, submitsLeftToday: 3 });

    const draft = await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ displayName: 'Lotte J.', headline: 'UX designer' });
    expect(draft.status).toBe(200);
    expect(draft.body.status).toBe('DRAFT');
    expect(draft.body.application).toMatchObject({ displayName: 'Lotte J.', headline: 'UX designer' });
    expect(draft.body.missing).toEqual(expect.arrayContaining(['firstName', 'photo', 'bio', 'cv', 'sample', 'acceptTerms']));
    expect(draft.body.missing).not.toContain('headline');

    // Saving again merges, it doesn't wipe the earlier fields.
    const more = await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ city: 'Utrecht' });
    expect(more.body.application).toMatchObject({ displayName: 'Lotte J.', city: 'Utrecht' });

    expect((await ctx.http().get('/v1/admin/applications').set(s.admin.auth)).body).toEqual([]);
    const users = await ctx.http().get('/v1/admin/users?q=lotte@test.local').set(s.admin.auth);
    expect(users.body.items[0].instructorStatus).toBe('DRAFT');
  });

  it('rejects bad input: non-http links, too many links, unknown fields, a malformed KvK number', async () => {
    const s = await setup();
    const put = (body: object) => ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send(body);
    expect((await put({ website: 'javascript:alert(1)' })).status).toBe(400);
    expect((await put({ portfolioLinks: Array.from({ length: 9 }, (_, i) => `https://x.example/${i}`) })).status).toBe(400);
    expect((await put({ isAdmin: true })).status).toBe(400);
    expect((await put({ kvk: '1234567' })).status).toBe(400);
    expect((await put({ bio: 'x'.repeat(5001) })).status).toBe(400);
  });

  it('uploads are checked by content and private files only reach the owner and admins', async () => {
    const s = await setup();
    const up = (kind: string, buf: Buffer, name: string) => ctx.http().post(`/v1/me/instructor-application/files/${kind}`).set(s.me.auth).attach('file', buf, { filename: name, contentType: 'application/octet-stream' });

    expect((await up('CV', PNG, 'cv.pdf')).body.error.code).toBe('INVALID_FILE');
    expect((await up('SAMPLE_VIDEO', PDF, 'v.mp4')).body.error.code).toBe('INVALID_FILE');
    expect((await up('BOGUS', PDF, 'x.pdf')).status).toBe(400);

    const before = { pub: ctx.storage.objects.size, priv: ctx.storage.privateObjects.size };
    const cv = await up('CV', PDF, 'cv.pdf');
    expect(cv.status).toBe(201);
    expect(cv.body).toMatchObject({ kind: 'CV', name: 'cv.pdf', mime: 'application/pdf' });
    // A CV goes to the private bucket, never the public one.
    expect(ctx.storage.privateObjects.size).toBe(before.priv + 1);
    expect(ctx.storage.objects.size).toBe(before.pub);

    const video = await up('SAMPLE_VIDEO', MP4, 'lesson.mp4');
    expect(video.status).toBe(201);
    // Even the photo stays private until approval: nothing reaches the public bucket.
    const photo = await up('PHOTO', PNG, 'me.png');
    expect(photo.body.url).toMatch(/^\/me\/instructor-application\/files\//);
    expect(ctx.storage.objects.size).toBe(before.pub);
    // A file name in another script downloads fine (the header carries an encoded name).
    const named = await up('CERTIFICATE', PDF, 'ဒီပလိုမာ-证书.pdf');
    const dl = await ctx.http().get(`/v1/me/instructor-application/files/${named.body.id}`).set(s.me.auth);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-disposition']).toContain(`filename*=UTF-8''${encodeURIComponent('ဒီပလိုမာ-证书.pdf')}`);

    // One CV: a second upload replaces the first.
    await up('CV', PDF, 'cv-v2.pdf');
    const mine = await ctx.http().get('/v1/me/instructor-application').set(s.me.auth);
    expect(mine.body.files.filter((f: { kind: string }) => f.kind === 'CV').map((f: { name: string }) => f.name)).toEqual(['cv-v2.pdf']);
    const cvId = mine.body.files.find((f: { kind: string }) => f.kind === 'CV').id;

    expect((await ctx.http().get(`/v1/me/instructor-application/files/${cvId}`).set(s.me.auth)).status).toBe(200);
    expect((await ctx.http().get(`/v1/me/instructor-application/files/${cvId}`).set(s.other.auth)).status).toBe(404);
    expect((await ctx.http().get(`/v1/admin/applications/${s.applicant.id}/files/${cvId}`).set(s.admin.auth)).status).toBe(200);
    expect(await ctx.prisma.auditLog.count({ where: { action: 'application_file.view', targetId: s.applicant.id } })).toBe(1);
    expect((await ctx.http().get(`/v1/admin/applications/${s.applicant.id}/files/${cvId}`).set(s.teacher.auth)).status).toBe(403);

    expect((await ctx.http().delete(`/v1/me/instructor-application/files/${cvId}`).set(s.other.auth)).status).toBe(404);
    expect((await ctx.http().delete(`/v1/me/instructor-application/files/${cvId}`).set(s.me.auth)).status).toBe(204);
  });

  it('submit needs every required part; a submitted application is locked and gets a reference', async () => {
    const s = await setup();
    await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ displayName: 'Lotte J.' });
    const early = await submit(s);
    expect(early.status).toBe(400);
    expect(early.body.error.code).toBe('APPLICATION_INCOMPLETE');
    expect(early.body.error.details.missing).toEqual(expect.arrayContaining(['photo', 'cv', 'bio']));

    await fill(s);
    const ok = await submit(s);
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('PENDING');
    expect(ok.body.reference).toMatch(/^APP-\d{6}$/);
    expect(ok.body.submittedAt).toBeTruthy();
    expect(await ctx.prisma.auditLog.count({ where: { action: 'instructor.application_submit', actorId: s.applicant.id } })).toBe(1);

    const locked = await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ city: 'Amsterdam' });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('APPLICATION_LOCKED');
    expect((await submit(s)).body.error.code).toBe('APPLICATION_LOCKED');
  });

  it('admin sends it back with per-field comments; the lecturer sees them, fixes and resubmits', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);

    const queue = await ctx.http().get('/v1/admin/applications').set(s.admin.auth);
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0]).toMatchObject({ userId: s.applicant.id, status: 'PENDING', displayName: 'Lotte J.', category: 'Design' });

    const detail = await ctx.http().get(`/v1/admin/applications/${s.applicant.id}`).set(s.admin.auth);
    expect(detail.body).toMatchObject({ status: 'PENDING', application: { kvk: '12345678', courseTitle: 'Figma for complete beginners' }, user: { email: 'lotte@test.local' } });
    expect(detail.body.files.map((f: { kind: string }) => f.kind).sort()).toEqual(['CV', 'PHOTO']);

    const send = (body: object) => ctx.http().post(`/v1/admin/applications/${s.applicant.id}/request-changes`).set(s.admin.auth).send(body);
    expect((await send({ comments: {} })).status).toBe(400);
    expect((await send({ comments: { notAField: 'x x' } })).status).toBe(400);
    const back = await send({ comments: { bio: 'Too general, tell learners what they will gain', photo: 'Face not visible' }, note: 'Nearly there' });
    expect(back.status).toBe(200);
    expect(back.body.status).toBe('CHANGES_REQUESTED');

    const mine = await ctx.http().get('/v1/me/instructor-application').set(s.me.auth);
    expect(mine.body.status).toBe('CHANGES_REQUESTED');
    expect(mine.body.comments).toMatchObject({ bio: 'Too general, tell learners what they will gain', photo: 'Face not visible', _general: 'Nearly there' });
    const n = await ctx.prisma.notification.findFirstOrThrow({ where: { userId: s.applicant.id, type: 'INSTRUCTOR_APPLICATION' } });
    expect(n.title).toMatch(/changes/i);
    expect(await ctx.prisma.auditLog.count({ where: { action: 'instructor.request_changes', targetId: s.applicant.id } })).toBe(1);

    // Editing is allowed again; resubmitting clears the comments and keeps the reference.
    expect((await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ bio: `${BIO} more` })).status).toBe(200);
    const again = await submit(s);
    expect(again.body).toMatchObject({ status: 'PENDING', reference: mine.body.reference, comments: null });
  });

  it('approve publishes only the public fields as the portfolio and opens Studio', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    const ok = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: 'APPROVED', slug: expect.stringMatching(/^lotte-j/) });

    const user = await ctx.prisma.user.findUniqueOrThrow({ where: { id: s.applicant.id } });
    expect(user.role).toBe('INSTRUCTOR');
    expect(await ctx.prisma.notification.count({ where: { userId: s.applicant.id, type: 'INSTRUCTOR_APPLICATION' } })).toBe(1);
    expect(await ctx.prisma.auditLog.count({ where: { action: 'instructor.approve', targetId: s.applicant.id } })).toBe(1);

    const pub = await ctx.http().get(`/v1/instructors/${ok.body.slug}`);
    expect(pub.status).toBe(200);
    expect(pub.body).toMatchObject({ name: 'Lotte J.', headline: 'UX designer teaching Figma', expertise: ['Figma', 'UX research'], category: { name: 'Design' }, years: 9 });
    expect(pub.body.photoUrl).toMatch(/^https:\/\/cdn\.test\//);
    const body = JSON.stringify(pub.body);
    for (const secret of ['lotte@private.test', '+31612345612', '12345678', 'NL001234567B01', 'Figma for complete beginners', 'Utrecht', 'Jansen']) {
      expect(body).not.toContain(secret);
    }
    // The catalog reads headline and bio from the profile columns.
    const profile = await ctx.prisma.instructorProfile.findUniqueOrThrow({ where: { userId: s.applicant.id } });
    expect(profile).toMatchObject({ headline: 'UX designer teaching Figma', bio: BIO });

    expect((await ctx.http().get('/v1/instructors/nobody-here')).status).toBe(404);
    expect((await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({})).body.error.code).toBe('INSTRUCTOR_APPLICATION_NOT_PENDING');
  });

  it('reject shows the reason to the lecturer, who can apply again', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    expect((await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/reject`).set(s.admin.auth).send({})).status).toBe(400);
    const no = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/reject`).set(s.admin.auth).send({ reason: 'We only accept design courses with a portfolio' });
    expect(no.body.status).toBe('REJECTED');
    const mine = await ctx.http().get('/v1/me/instructor-application').set(s.me.auth);
    expect(mine.body).toMatchObject({ status: 'REJECTED', rejectionReason: 'We only accept design courses with a portfolio' });
    expect(await ctx.prisma.notification.count({ where: { userId: s.applicant.id, type: 'INSTRUCTOR_APPLICATION' } })).toBe(1);

    expect((await ctx.http().put('/v1/me/instructor-application').set(s.me.auth).send({ city: 'Delft' })).body.status).toBe('DRAFT');
    expect((await submit(s)).body.status).toBe('PENDING');
  });

  it('at most 3 submits a day', async () => {
    const s = await setup();
    await fill(s);
    const sendBack = () => ctx.http().post(`/v1/admin/applications/${s.applicant.id}/request-changes`).set(s.admin.auth).send({ comments: { bio: 'Again please' } });
    for (let i = 0; i < 3; i++) {
      expect((await submit(s)).body.status).toBe('PENDING');
      await sendBack();
    }
    const fourth = await submit(s);
    expect(fourth.status).toBe(429);
    expect(fourth.body.error.code).toBe('APPLICATION_SUBMIT_LIMIT');
    expect((await ctx.http().get('/v1/me/instructor-application').set(s.me.auth)).body.submitsLeftToday).toBe(0);
  });

  it('only admins can review; only learners can write an application', async () => {
    const s = await setup();
    expect((await ctx.http().get('/v1/admin/applications')).status).toBe(401);
    expect((await ctx.http().get('/v1/admin/applications').set(s.me.auth)).status).toBe(403);
    expect((await ctx.http().get('/v1/admin/applications').set(s.teacher.auth)).status).toBe(403);
    expect((await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.teacher.auth).send({})).status).toBe(403);
    expect((await ctx.http().put('/v1/me/instructor-application').set(s.teacher.auth).send({ city: 'x' })).status).toBe(403);
    expect((await ctx.http().put('/v1/me/instructor-application').send({ city: 'x' })).status).toBe(401);
    const admin = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'admin@test.local' } });
    expect((await ctx.http().post(`/v1/admin/applications/${admin.id}/approve`).set(s.admin.auth).send({})).body.error.code).toBe('CANNOT_MODIFY_SELF');
  });

  it('the team edits a published portfolio on request', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    const ok = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    const edit = (body: object, auth = s.admin.auth) => ctx.http().patch(`/v1/admin/applications/${s.applicant.id}/portfolio`).set(auth).send(body);
    expect((await edit({ headline: 'New' }, s.teacher.auth)).status).toBe(403);
    expect((await edit({})).status).toBe(400);
    expect((await edit({ kvk: '87654321' })).status).toBe(400);
    expect((await edit({ headline: 'UX designer teaching Figma and user research' })).status).toBe(200);
    expect((await ctx.http().get(`/v1/instructors/${ok.body.slug}`)).body.headline).toBe('UX designer teaching Figma and user research');
    expect(await ctx.prisma.auditLog.count({ where: { action: 'instructor.portfolio_edit', targetId: s.applicant.id } })).toBe(1);
  });

  it('applications that are not approved are deleted after 4 weeks, files included', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/reject`).set(s.admin.auth).send({ reason: 'Not a fit right now' });
    const other = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'other@test.local' } });
    await ctx.http().put('/v1/me/instructor-application').set(s.other.auth).send({ city: 'Delft' });

    const cleanup = ctx.app.get(ApplicationsCleanupService);
    expect(await cleanup.run()).toBe(0);
    // The fake storage lives for the whole file; check this application's own objects.
    const keys = (await ctx.prisma.instructorFile.findMany()).map((f) => f.key);
    expect(keys).toHaveLength(2);
    expect(keys.every((k) => ctx.storage.objects.has(k) || ctx.storage.privateObjects.has(k))).toBe(true);

    const old = new Date(Date.now() - 29 * 86_400_000);
    await ctx.prisma.instructorProfile.update({ where: { userId: s.applicant.id }, data: { reviewedAt: old } });
    await ctx.prisma.$executeRaw`UPDATE "InstructorProfile" SET "updatedAt" = ${old} WHERE "userId" = ${other.id}`;
    expect(await cleanup.run()).toBe(2);
    expect(await ctx.prisma.instructorProfile.count()).toBe(0);
    expect(await ctx.prisma.instructorFile.count()).toBe(0);
    expect(keys.some((k) => ctx.storage.objects.has(k) || ctx.storage.privateObjects.has(k))).toBe(false);
  });

  it('an approved portfolio is never cleaned up', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    await ctx.prisma.$executeRaw`UPDATE "InstructorProfile" SET "updatedAt" = ${new Date(Date.now() - 90 * 86_400_000)}, "reviewedAt" = ${new Date(Date.now() - 90 * 86_400_000)}`;
    expect(await ctx.app.get(ApplicationsCleanupService).run()).toBe(0);
    expect(await ctx.prisma.instructorProfile.count({ where: { status: 'APPROVED' } })).toBe(1);
  });

  it('the photo is published only at approval, as a copy in the public bucket', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    const publicBefore = new Set(ctx.storage.objects.keys());
    await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    const added = [...ctx.storage.objects.keys()].filter((k) => !publicBefore.has(k));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatch(new RegExp(`^portfolios/${s.applicant.id}/photo-`));
  });

  it('approval needs the lecturer to have accepted the agreements', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    // An application that reached the queue without consent (e.g. older data) can't be published.
    const p = await ctx.prisma.instructorProfile.findUniqueOrThrow({ where: { userId: s.applicant.id } });
    await ctx.prisma.instructorProfile.update({ where: { userId: s.applicant.id }, data: { application: { ...(p.application as object), acceptTerms: false } } });
    const res = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'APPLICATION_INCOMPLETE', details: { missing: ['acceptTerms'] } });
    expect((await ctx.prisma.user.findUniqueOrThrow({ where: { id: s.applicant.id } })).role).toBe('LEARNER');
  });

  it('deleting the account erases the application and its files, and takes a portfolio down', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    const keys = (await ctx.prisma.instructorFile.findMany({ where: { userId: s.applicant.id } })).map((f) => f.key);
    expect((await ctx.http().delete('/v1/me').set(s.me.auth).send({ confirm: 'DELETE', password: 'Password123' })).status).toBe(204);
    expect(await ctx.prisma.instructorProfile.count({ where: { userId: s.applicant.id } })).toBe(0);
    expect(await ctx.prisma.instructorFile.count({ where: { userId: s.applicant.id } })).toBe(0);
    expect(keys.some((k) => ctx.storage.privateObjects.has(k))).toBe(false);
    expect((await ctx.http().get('/v1/admin/applications').set(s.admin.auth)).body).toEqual([]);

    // An approved lecturer who deletes their account: the public page goes, the portfolio photo copy too.
    const other = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'other@test.local' } });
    const o = { ...s, applicant: other, me: s.other };
    await fill(o);
    await submit(o);
    const ok = await ctx.http().post(`/v1/admin/applications/${other.id}/approve`).set(s.admin.auth).send({});
    const photoKey = [...ctx.storage.objects.keys()].find((k) => k.startsWith(`portfolios/${other.id}/`))!;
    await ctx.http().delete('/v1/me').set(s.other.auth).send({ confirm: 'DELETE', password: 'Password123' });
    expect((await ctx.http().get(`/v1/instructors/${ok.body.slug}`)).status).toBe(404);
    expect(ctx.storage.objects.has(photoKey)).toBe(false);
    const profile = await ctx.prisma.instructorProfile.findUniqueOrThrow({ where: { userId: other.id } });
    expect(profile).toMatchObject({ application: null, portfolio: null, slug: null });
  });

  it('a photo missing from storage gives a clear 409 on approve, not a server error', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    const photo = await ctx.prisma.instructorFile.findFirstOrThrow({ where: { userId: s.applicant.id, kind: 'PHOTO' } });
    ctx.storage.privateObjects.delete(photo.key);
    const res = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/profile photo .* missing/);
    expect((await ctx.prisma.instructorProfile.findUniqueOrThrow({ where: { userId: s.applicant.id } })).status).toBe('PENDING');
    expect((await ctx.http().get(`/v1/admin/applications/${s.applicant.id}/files/${photo.id}`).set(s.admin.auth)).status).toBe(404);
  });

  it('the lecturer gets an email for each step, with a link to the status page, and sees a timeline', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/request-changes`).set(s.admin.auth).send({ comments: { bio: 'Longer please' }, note: 'Almost' });
    await submit(s);
    await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/approve`).set(s.admin.auth).send({});

    const mails = ctx.otps.emails.filter((m) => m.to === 'lotte@test.local');
    expect(mails.map((m) => m.subject)).toEqual([
      expect.stringMatching(/^We received your EDU application \(APP-\d{6}\)$/),
      'Your EDU application needs changes',
      expect.stringMatching(/^We received your EDU application/),
      'You are approved as an EDU instructor',
    ]);
    expect(mails[1]!.text).toContain('http://localhost:3000/teach/status');
    expect(mails[3]!.text).toContain('/studio/portfolio');

    const mine = await ctx.http().get('/v1/me/instructor-application').set(s.me.auth);
    expect(mine.body.history.map((h: { action: string }) => h.action)).toEqual([
      'instructor.application_submit', 'instructor.request_changes', 'instructor.application_submit', 'instructor.approve',
    ]);
    expect(mine.body.history[1]).toMatchObject({ note: 'Almost', by: null });
  });

  it('no email without a verified address; a failing mail queue never undoes a decision', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    // Mail queue down: the decision still stands.
    const dispatcher = ctx.otps as unknown as { sendEmail: (j: unknown) => Promise<void> };
    const original = dispatcher.sendEmail;
    dispatcher.sendEmail = async () => { throw new Error('queue down'); };
    try {
      const res = await ctx.http().post(`/v1/admin/applications/${s.applicant.id}/request-changes`).set(s.admin.auth).send({ comments: { bio: 'More' } });
      expect(res.status).toBe(200);
      expect((await ctx.prisma.instructorProfile.findUniqueOrThrow({ where: { userId: s.applicant.id } })).status).toBe('CHANGES_REQUESTED');
    } finally {
      dispatcher.sendEmail = original;
    }
    // Unverified email: no mail is queued.
    await ctx.prisma.user.update({ where: { id: s.applicant.id }, data: { emailVerifiedAt: null } });
    const before = ctx.otps.emails.length;
    await submit(s);
    expect(ctx.otps.emails.length).toBe(before);
  });

  it('the review counts include waiting applications', async () => {
    const s = await setup();
    await fill(s);
    await submit(s);
    expect((await ctx.http().get('/v1/admin/overview/counts').set(s.admin.auth)).body).toMatchObject({ pendingApplications: 1 });
  });
});
