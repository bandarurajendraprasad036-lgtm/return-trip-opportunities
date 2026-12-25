import { Mic } from 'lucide-react';
import { useCustomAvatar } from '@/lib/custom-avatar';
import { AVATAR_NAME, AVATAR_PHOTO, avatarFor, type MemberGender } from '@/lib/family-voice';
import { useMe } from '@/lib/session';
import { useVoiceChoice } from '@/lib/voice-choice';

/**
 * Always-visible preview of the voice assistant while its full card is closed: the avatar photo, a quiet wave
 * and one tap to open it and start listening. The assistant never disappears from the home.
 */
export function AssistantMiniBar({ onOpen }: { onOpen: () => void }) {
  const { data: me } = useMe();
  const custom = useCustomAvatar();
  const voiceChoice = useVoiceChoice();
  const avatar = voiceChoice ?? custom?.voice ?? avatarFor((me?.profile?.gender ?? null) as MemberGender);
  const name = custom ? (custom.name || 'నా ఆత్మీయులు') : AVATAR_NAME[avatar];
  return <button type="button" onClick={onOpen}
    className="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-gold bg-royal p-2 pr-4 text-left text-on-royal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold">
    <span className="avatar-waves shrink-0" data-state="idle">
      <img src={custom?.photo ?? AVATAR_PHOTO[avatar]} alt="" width={48} height={48} className="size-12 rounded-full object-cover" />
    </span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-extrabold text-gold">{name}</span>
      <span className="flex items-center gap-2 text-sm">
        <span className="avatar-bars" data-on="false" aria-hidden="true"><span /><span /><span /><span /></span>
        మైక్ నొక్కి మాట్లాడండి · AI సహాయకులు
      </span>
    </span>
    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-royal" aria-hidden="true"><Mic className="size-5" /></span>
  </button>;
}
