import { Global, Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { CoursePresenter, MediaUrls } from './course.presenter';

@Global()
@Module({
  controllers: [CatalogController],
  providers: [CatalogService, CoursePresenter, MediaUrls],
  exports: [CoursePresenter, MediaUrls],
})
export class CatalogModule {}
