// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ report: vi.fn(async () => ({ ok: true })), send: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: { ok: true }, error: null })), auth: { verifyOtp: vi.fn() } } }));
vi.mock('@/lib/firebase-push', () => ({ firebaseWebConfig: () => ({}) }));
vi.mock('@/lib/phone-auth.functions', () => ({ reportOtpFailure: state.report, phoneLogin: vi.fn(), verifyMyPhone: vi.fn() }));
vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  RecaptchaVerifier: class { constructor(_a: unknown, public container: string) {} clear() {} },
  signInWithPhoneNumber: state.send,
}));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { PhoneOtp } from '@/components/PhoneOtp';
import { phoneErrorCode, phoneErrorMessage } from '@/lib/firebase-phone';
afterEach(() => { cleanup(); state.report.mockClear(); state.send.mockReset(); });

describe('SMS OTP failures are explained and reported', () => {
  it('shows the exact Firebase code under the message and rings the admin bell with it', async () => {
    state.send.mockRejectedValue(Object.assign(new Error('Firebase: Error'), { code: 'auth/billing-not-enabled' }));
    render(<PhoneOtp mode="login" purpose="register" />);
    fireEvent.change(screen.getByLabelText(/మొబైల్ నంబర్/), { target: { value: '9030952010' } });
    fireEvent.click(screen.getByRole('button', { name: /Send code/ }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Firebase బిల్లింగ్');
    expect(alert.querySelector('code')?.textContent).toBe('auth/billing-not-enabled');
    await waitFor(() => expect(state.report).toHaveBeenCalledWith({ data: { code: 'auth/billing-not-enabled', host: 'localhost' } }));
  });
  it('binds invisible reCAPTCHA to its own hidden holder, not the submit button', async () => {
    state.send.mockRejectedValue(Object.assign(new Error('x'), { code: 'auth/captcha-check-failed' }));
    const { container } = render(<PhoneOtp mode="login" purpose="register" />);
    fireEvent.change(screen.getByLabelText(/మొబైల్ నంబర్/), { target: { value: '7036036036' } });
    fireEvent.click(screen.getByRole('button', { name: /Send code/ }));
    await screen.findByRole('alert');
    const holderId = (state.send.mock.calls[0]![2] as { container: string }).container;
    expect(container.querySelector(`#${holderId}`)?.tagName).toBe('DIV');
    expect(state.report).toHaveBeenCalledWith({ data: { code: 'auth/captcha-check-failed', host: 'localhost' } });
  });
  it('does not alert the admin for a mistyped number and hides the code for it', async () => {
    render(<PhoneOtp mode="login" purpose="register" />);
    fireEvent.change(screen.getByLabelText(/మొబైల్ నంబర్/), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Send code/ }));
    const alert = await screen.findByRole('alert');
    expect(alert.querySelector('code')).toBeNull();
    expect(state.report).not.toHaveBeenCalled();
  });
  it('never falls back to a bare generic message without a reason', () => {
    expect(phoneErrorMessage(new Error('auth/unauthorized-domain'))).toContain('అనుమతి లేదు');
    expect(phoneErrorCode(new Error('auth/some-new-error'))).toBe('auth/some-new-error');
    expect(phoneErrorMessage(new Error('auth/some-new-error'))).toContain('నిర్వాహకులకు');
  });
});
