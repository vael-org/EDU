import { fireEvent, render, screen } from '@testing-library/react-native';
import { EmptyState, ErrorState } from './States';
import { IconButton } from './IconButton';
import { OfflineBanner } from './OfflineBanner';
import { Progress } from './Progress';
import { SettingsRow } from './SettingsRow';
import { Toast } from './Toast';

describe('IconButton', () => {
  it('is a button named by its label, with a 44 pt touch target', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="bell" label="Meldingen" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Meldingen' });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(button).toHaveStyle({ minWidth: 44, minHeight: 44 });
  });

  it('announces an unread badge in its label, in the language it is given', async () => {
    const { rerender } = await render(<IconButton icon="bell" label="Meldingen" badge="nieuw" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Meldingen, nieuw' })).toBeTruthy();
    await rerender(<IconButton icon="bell" label="Notifications" badge="new" onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Notifications, new' })).toBeTruthy();
  });
});

describe('SettingsRow', () => {
  it('reads label and value together and opens on press', async () => {
    const onPress = jest.fn();
    await render(<SettingsRow icon="globe" label="Taal" value="Nederlands" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Taal, Nederlands' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Progress', () => {
  it('exposes its value to screen readers and clamps to 0–100', async () => {
    await render(<Progress value={142} label="Voortgang" />);
    expect(screen.getByRole('progressbar')).toHaveAccessibilityValue({ min: 0, max: 100, now: 100 });
  });
});

describe('OfflineBanner', () => {
  it('shows an alert only while offline', async () => {
    const { rerender } = await render(<OfflineBanner offline={false} message="Geen verbinding." />);
    expect(screen.queryByRole('alert')).toBeNull();
    await rerender(<OfflineBanner offline message="Geen verbinding." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Geen verbinding.');
  });
});

describe('Toast', () => {
  it('shows the message and runs its action', async () => {
    const onAction = jest.fn();
    await render(<Toast message="Toegevoegd aan winkelwagen" actionLabel="Bekijk" onAction={onAction} />);
    expect(screen.getByText('Toegevoegd aan winkelwagen')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Bekijk' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('Empty and error states', () => {
  it('empty state offers one action', async () => {
    const onAction = jest.fn();
    await render(<EmptyState icon="book" title="Nog geen cursussen" body="Cursussen die je koopt, staan hier." actionLabel="Ontdek cursussen" onAction={onAction} />);
    expect(screen.getByRole('header', { name: 'Nog geen cursussen' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ontdek cursussen' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('error state is announced and retries', async () => {
    const onRetry = jest.fn();
    await render(<ErrorState title="Er ging iets mis" body="We konden de cursussen niet laden." retryLabel="Opnieuw proberen" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
