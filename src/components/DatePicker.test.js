import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DatePicker from './DatePicker';

let mockLang = 'en';
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: mockLang } }) }));

function Harness(props) {
  const [v, setV] = useState(props.initial || '');
  return (
    <>
      <DatePicker id="d" value={v} onChange={setV} {...props} />
      <output data-testid="out">{v}</output>
    </>
  );
}

beforeEach(() => { mockLang = 'en'; });

test('shows the date like "Dec 2, 2027" and picks a day', () => {
  render(<Harness initial="2027-12-02" />);
  const trigger = screen.getByRole('button', { name: 'Dec 2, 2027' });
  fireEvent.click(trigger);
  expect(screen.getByText('December')).toBeInTheDocument();
  expect(screen.getByText('2027')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '15' }));
  expect(screen.getByTestId('out').textContent).toBe('2027-12-15');
  expect(screen.queryByText('December')).not.toBeInTheDocument();
});

test('days outside min/max are disabled', () => {
  render(<Harness initial="2026-12-10" min="2026-12-05" max="2026-12-20" />);
  fireEvent.click(screen.getByRole('button', { name: 'Dec 10, 2026' }));
  expect(screen.getByRole('button', { name: '4' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '21' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '5' })).not.toBeDisabled();
});

test('optional fields can be cleared; required ones cannot', () => {
  const { unmount } = render(<Harness initial="2026-12-10" />);
  fireEvent.click(screen.getByRole('button', { name: 'Dec 10, 2026' }));
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.getByTestId('out').textContent).toBe('');
  unmount();
  render(<Harness initial="2026-12-10" required />);
  fireEvent.click(screen.getByRole('button', { name: 'Dec 10, 2026' }));
  expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
});

test('French labels', () => {
  mockLang = 'fr';
  render(<Harness initial="2027-12-02" />);
  fireEvent.click(screen.getByRole('button', { name: '2 déc. 2027' }));
  expect(screen.getByText('Décembre')).toBeInTheDocument();
  expect(screen.getByText('Di')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Effacer' })).toBeInTheDocument();
});

test('month mode picks a whole month', () => {
  render(<Harness initial="2026-11" mode="month" clearable={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'November 2026' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mar' }));
  expect(screen.getByTestId('out').textContent).toBe('2026-03');
});
