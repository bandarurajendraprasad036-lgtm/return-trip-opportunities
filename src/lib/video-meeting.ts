/**
 * Free Jitsi server that opens the room for both people at once with no login. meet.jit.si made the first person
 * sign in as the host before anyone could join, so 📹 calls never actually started.
 */
export const MEETING_HOST = 'https://meet.ffmuc.net';
export const meetingUrl = (room: string) => `${MEETING_HOST}/${room}`;

/** Older invites (meet.jit.si) still become a join button. */
const OUR_ROOM = /https:\/\/meet\.(?:ffmuc\.net|jit\.si)\/GayatriOne-[0-9a-f]{16}(?![\w-])/;

/** Only our own private rooms become a join button; any other link in a message stays plain text. */
export const meetingLinkIn = (message: string) => OUR_ROOM.exec(message)?.[0] ?? null;
