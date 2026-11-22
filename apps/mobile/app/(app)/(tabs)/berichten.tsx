import { Page } from '../../../src/components/Page';
import { EmptyState } from '../../../src/components/States';
import { useI18n } from '../../../src/i18n';

/** Berichten: chats and notifications. Built in stage 4; until then an honest placeholder. */
export default function MessagesTab() {
  const { t } = useI18n();
  return (
    <Page title={t('app.tabs.messages')} tab scroll={false}>
      <EmptyState icon="message" title={t('app.soon.title')} body={t('app.soon.body')} />
    </Page>
  );
}
