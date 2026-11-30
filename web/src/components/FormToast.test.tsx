import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormField } from './FormField';
import { ToastProvider } from './ToastProvider';
import { useToast } from './useToast';

describe('FormField', () => {
  it('associates label, hint and error and marks required', () => {
    render(
      <FormField label="Quantity" required hint="Whole number" error="Must be at least 1">
        {(p) => <input {...p} />}
      </FormField>,
    );
    const input = screen.getByRole('textbox', { name: /Quantity/ });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Whole number Must be at least 1');
    expect(screen.getByText('(required)')).toBeInTheDocument();
  });
});

function Trigger({ tone }: { tone?: 'error' | 'success' }) {
  const { notify } = useToast();
  return <button type="button" onClick={() => notify({ tone, title: 'Saved' })}>Go</button>;
}

describe('Toast', () => {
  afterEach(() => vi.useRealTimers());

  it('announces a status toast and auto-dismisses after 5 s', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ToastProvider><Trigger tone="success" /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    act(() => { vi.advanceTimersByTime(5100); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('error toasts use role=alert and persist until dismissed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ToastProvider><Trigger tone="error" /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Go' }));
    act(() => { vi.advanceTimersByTime(10000); });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
