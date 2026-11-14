import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CourseStatusSchema, PaginationSchema, ReasonSchema, RevenueQuerySchema } from '@edu/shared';
import { z } from 'zod';
import { AuthUser, CurrentUser, ReqContext, RequestContext, Roles } from '../../common/decorators/auth';
import { ZBody, ZQuery } from '../../common/decorators/zod';
import { AdminCommerceService } from './admin-commerce.service';

const CourseListQuery = z.object({ status: CourseStatusSchema.default('PENDING_REVIEW') });
const TransactionsQuery = PaginationSchema.extend({
  status: z.enum(['PENDING', 'AWAITING_APPROVAL', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED']).optional(),
});
const NoteSchema = z.object({ note: z.string().trim().max(500).optional() });

@ApiTags('admin: commerce & moderation')
@Controller('admin')
@Roles('ADMIN')
export class AdminCommerceController {
  constructor(private readonly svc: AdminCommerceService) {}

  @Get('overview/counts')
  counts() {
    return this.svc.counts();
  }

  @Get('courses')
  @ApiOperation({ summary: 'getPendingCourses (or any status)' })
  courses(@ZQuery(CourseListQuery) q: z.output<typeof CourseListQuery>) {
    return this.svc.courses(q.status);
  }

  @Post('courses/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@CurrentUser() a: AuthUser, @Param('id') id: string, @ReqContext() ctx: RequestContext) {
    return this.svc.approveCourse(a, id, ctx);
  }

  @Post('courses/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ReasonSchema) b: z.output<typeof ReasonSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.rejectCourse(a, id, b.reason, ctx);
  }

  @Post('courses/:id/unpublish')
  @HttpCode(HttpStatus.OK)
  unpublish(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(ReasonSchema) b: z.output<typeof ReasonSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.unpublishCourse(a, id, b.reason, ctx);
  }

  @Get('payments/pending')
  @ApiOperation({ summary: 'Bank-transfer receipts waiting for approval' })
  pending() {
    return this.svc.pendingProofs();
  }

  @Post('payment-proofs/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'manualPaymentApproval → enrollment' })
  approveProof(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(NoteSchema) b: z.output<typeof NoteSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.reviewProof(a, id, true, b.note, ctx);
  }

  @Post('payment-proofs/:id/reject')
  @HttpCode(HttpStatus.OK)
  rejectProof(@CurrentUser() a: AuthUser, @Param('id') id: string, @ZBody(NoteSchema) b: z.output<typeof NoteSchema>, @ReqContext() ctx: RequestContext) {
    return this.svc.reviewProof(a, id, false, b.note, ctx);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'listTransactions' })
  transactions(@ZQuery(TransactionsQuery) q: z.output<typeof TransactionsQuery>) {
    return this.svc.transactions(q);
  }

  @Get('revenue')
  @ApiOperation({ summary: 'getRevenueDashboard: totals, daily series, sales by course and instructor' })
  revenue(@ZQuery(RevenueQuerySchema) q: z.output<typeof RevenueQuerySchema>) {
    return this.svc.revenue(q.days);
  }
}
