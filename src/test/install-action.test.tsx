import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { InstallButton } from '@/components/AppHelpers';

beforeEach(() => {
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  (window as Window & { __gayatriInstallPrompt?: unknown }).__gayatriInstallPrompt = null;
});
afterEach(cleanup);

function installOffer() {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = new Event('beforeinstallprompt');
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  return { event, prompt };
}

it('opens the native install prompt on the first touch, with no instructions dialog', async () => {
  render(<InstallButton />);
  const { event, prompt } = installOffer();
  fireEvent(window, event);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ఫోన్‌లో పెట్టుకోండి' })); });
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('uses an install offer the browser made before the button existed', async () => {
  const { event, prompt } = installOffer();
  (window as Window & { __gayatriInstallPrompt?: unknown }).__gayatriInstallPrompt = event;
  render(<InstallButton />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ఫోన్‌లో పెట్టుకోండి' })); });
  expect(prompt).toHaveBeenCalledTimes(1);
});

it('never shows the long three-dots instructions when no prompt is available', async () => {
  render(<InstallButton />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'ఫోన్‌లో పెట్టుకోండి' })); });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.body.textContent ?? '').not.toContain('మూడు చుక్కల');
});
