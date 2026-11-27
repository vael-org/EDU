import { Page } from '../../../src/components/Page';
import { EmptyState } from '../../../src/components/States';
import { useI18n } from '../../../src/i18n';

/** Ontdekken: catalog and search. Built in stage 2; until then an honest placeholder. */
export default function DiscoverTab() {
  const { t } = useI18n();
  return (
    <Page title={t('app.tabs.discover')} tab scroll={false}>
      <EmptyState icon="compass" title={t('app.soon.title')} body={t('app.soon.body')} />
    </Page>
  );
}
