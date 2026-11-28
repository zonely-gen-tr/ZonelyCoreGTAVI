export function createSimulator() {
  let announcements = 0;
  let lastAnnouncement = null;
  return {
    status() {
      return {
        platform: 'gtavi',
        connectedToGame: false,
        announcements,
        lastAnnouncement,
      };
    },
    announce(message) {
      announcements++;
      lastAnnouncement = message;
      return { message, sequence: announcements };
    },
  };
}
