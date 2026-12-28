import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const me = vi.hoisted(() => ({ current: { id: 'me', isAdmin: true } as { id: string; isAdmin: boolean } }));
const tier = vi.hoisted(() => ({ current: 'free' }));
vi.mock('@/lib/session', () => ({ useMe: () => ({ data: me.current }) }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));
vi.mock('@/lib/video-meeting.functions', () => ({ inviteVideoMeeting: vi.fn(async () => ({ url: 'https://meet.jit.si/GayatriOne-0123456789abcdef' })) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: tier.current, error: null })) } }));

import { ContactActions } from '@/components/ContactActions';

const show = () => render(<QueryClientProvider client={new QueryClient()}>
  <ContactActions peer="ringer" phone="+91 98480 12345" name="Ravi" onChat={() => {}} />
</QueryClientProvider>);

describe('Chat · Video Call · WhatsApp · Call row', () => {
  beforeEach(() => { me.current = { id: 'me', isAdmin: true }; tier.current = 'free'; });

  it('admin always sees all four, side by side', () => {
    show();
    const labels = screen.getAllByRole('button').concat(screen.getAllByRole('link')).map(el => el.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Chat', 'Video Call', 'WhatsApp', 'Call']));
    expect(screen.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:+919848012345');
    expect(screen.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toBe('https://wa.me/919848012345');
  });

  it('₹749 member sees Video Call; a free member does not', async () => {
    me.current = { id: 'me', isAdmin: false };
    tier.current = 'p749';
    show();
    expect(await screen.findByRole('button', { name: 'Video Call' })).toBeTruthy();
  });

  it('anonymous vehicle row: Video Call finds the ringer on tap and opens a real meeting room for both', async () => {
    const { inviteVideoMeeting } = await import('@/lib/video-meeting.functions');
    const room = { closed: false, location: { href: '' } };
    const open = vi.spyOn(window, 'open').mockReturnValue(room as unknown as Window);
    const resolvePeer = vi.fn(async () => 'hidden-ringer');
    render(<QueryClientProvider client={new QueryClient()}>
      <ContactActions phone={null} name="గంట కొట్టిన వారు" onChat={() => {}} resolvePeer={resolvePeer} />
    </QueryClientProvider>);
    const video = screen.getByRole('button', { name: 'Video Call' }) as HTMLButtonElement;
    expect(video.disabled).toBe(false);
    video.click();
    // The tab opens inside the tap (so browsers allow it), then goes to the room the ringer was invited to.
    expect(open).toHaveBeenCalledWith('', '_blank');
    await vi.waitFor(() => expect(inviteVideoMeeting).toHaveBeenCalledWith({ data: { peer: 'hidden-ringer' } }));
    await vi.waitFor(() => expect(room.location.href).toBe('https://meet.jit.si/GayatriOne-0123456789abcdef'));
    expect(resolvePeer).toHaveBeenCalledOnce();
    open.mockRestore();
  });

  it('free member gets Chat, WhatsApp and Call only', async () => {
    me.current = { id: 'me', isAdmin: false };
    show();
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(screen.queryByRole('button', { name: 'Video Call' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Chat' })).toBeTruthy();
  });
});
