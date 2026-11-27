import { render, screen } from '@testing-library/react-native';
import { Icon, iconNames } from './Icon';

describe('Icon', () => {
  it('has all 29 icons from the design', () => {
    expect(iconNames).toHaveLength(29);
  });

  it('is hidden from screen readers unless it has a label', async () => {
    await render(<Icon name="bell" />);
    expect(screen.queryByRole('image')).toBeNull();
  });

  it('is announced with its label when it stands alone', async () => {
    await render(<Icon name="wifi-off" label="Geen verbinding" />);
    expect(screen.getByLabelText('Geen verbinding')).toBeTruthy();
  });
});
