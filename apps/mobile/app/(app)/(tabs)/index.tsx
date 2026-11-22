import { Page } from '../../../src/components/Page';
import { EmptyState } from '../../../src/components/States';
import { useI18n } from '../../../src/i18n';

/** Leren: my courses and "continue". Built in stage 3; until then an honest placeholder. */
export default function LearnTab() {
  const { t } = useI18n();
  return (
    <Page title={t('app.tabs.learn')} tab scroll={false}>
      <EmptyState icon="book" title={t('app.soon.title')} body={t('app.soon.body')} />
    </Page>
  );
}
