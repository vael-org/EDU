/**
 * Demo chat threads and reports. Idempotent; runs at the end of seed.ts and can be
 * run alone on an already-seeded database: `pnpm --filter @edu/api db:seed-extras`.
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

export async function seedChatAndReports(prisma: PrismaClient) {
  const learner = await prisma.user.findUnique({ where: { email: 'learner1@edu.local' } });
  const john = await prisma.user.findUnique({ where: { email: 'instructor2@edu.local' } });
  if (!learner || !john) return console.log('Base demo data missing; run the main seed first.');
  if (await prisma.conversation.findUnique({ where: { learnerId_instructorId: { learnerId: learner.id, instructorId: john.id } } })) {
    return console.log('Chat and report demo data already present.');
  }

  const minutes = (m: number) => new Date(Date.now() - m * 60_000);
  const convo = await prisma.conversation.create({ data: { learnerId: learner.id, instructorId: john.id, lastMessageAt: minutes(42) } });
  const thread: [string, string, number][] = [
    [learner.id, 'Hi John! I finished the Core language section. Should I learn TypeScript next or finish async first?', 180],
    [john.id, 'Great progress! Finish the async section first — promises come up everywhere in TypeScript too.', 150],
    [learner.id, 'Thanks. The event loop video was a bit fast for me, any extra reading?', 60],
    [john.id, 'Rewatch it at 0.75× with subtitles on, then try the article lesson that follows. Ask here if anything is unclear.', 42],
  ];
  for (const [senderId, body, ago] of thread) {
    await prisma.message.create({ data: { conversationId: convo.id, senderId, body, createdAt: minutes(ago), readAt: senderId === john.id && ago === 42 ? null : minutes(ago - 1) } });
  }

  // Open reports for the admin queue.
  const reporter = await prisma.user.findFirst({ where: { role: 'LEARNER', email: { endsWith: '@example.com' } }, orderBy: { createdAt: 'asc' } });
  const lesson = await prisma.lesson.findFirst({ where: { type: 'VIDEO', section: { course: { slug: 'digital-marketing-essentials' } } }, include: { section: { include: { course: true } } } });
  const review = await prisma.review.findFirst({ where: { body: { not: null }, user: { email: { not: 'learner1@edu.local' } } } });
  if (reporter && lesson) {
    await prisma.report.create({
      data: { reporterId: reporter.id, targetType: 'LESSON', targetId: lesson.id, reason: 'COPYRIGHT', details: 'This video looks copied from a YouTube channel; the original logo is visible at 2:10.', reportedUserId: lesson.section.course.instructorId, courseId: lesson.section.courseId, createdAt: minutes(300) },
    });
  }
  if (review) {
    await prisma.report.create({
      data: { reporterId: john.id, targetType: 'REVIEW', targetId: review.id, reason: 'SPAM', details: 'Same text posted on several courses.', reportedUserId: review.userId, courseId: review.courseId, createdAt: minutes(90) },
    });
  }
  if (reporter) {
    await prisma.report.create({
      data: { reporterId: john.id, targetType: 'USER', targetId: reporter.id, reason: 'HARASSMENT', details: 'Sent rude messages after I could not give a refund.', reportedUserId: reporter.id, createdAt: minutes(30) },
    });
  }
  await prisma.notification.create({ data: { userId: learner.id, type: 'CHAT_MESSAGE', title: 'New message from John Carter', body: 'Rewatch it at 0.75× with subtitles on…', data: { conversationId: convo.id }, createdAt: minutes(42) } });
  console.log('Seeded 1 chat thread and 3 open reports.');
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedChatAndReports(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(() => prisma.$disconnect());
}
