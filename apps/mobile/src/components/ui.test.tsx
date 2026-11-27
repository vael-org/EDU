import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button } from './ui';

describe('Button', () => {
  it('calls onPress once per tap when enabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Opslaan" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Opslaan' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('cannot be pressed while loading (no double submit)', async () => {
    const onPress = jest.fn();
    await render(<Button title="Opslaan" loading onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('tells screen readers it is busy while loading, and keeps its name', async () => {
    await render(<Button title="Opslaan" loading onPress={() => {}} />);
    const button = screen.getByRole('button', { name: 'Opslaan' });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
  });

  it('cannot be pressed when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button title="Opslaan" disabled onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Opslaan' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
