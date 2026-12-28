/** Guests join without an account; only the person who opens the room signs in once (Google) to start it. */
export const MEETING_HOST = 'https://meet.jit.si';
export const meetingUrl = (room: string) => `${MEETING_HOST}/${room}`;

const OUR_ROOM = /https:\/\/meet\.jit\.si\/GayatriOne-[0-9a-f]{16}(?![\w-])/;

/** Only our own private rooms become a join button; any other link in a message stays plain text. */
export const meetingLinkIn = (message: string) => OUR_ROOM.exec(message)?.[0] ?? null;
