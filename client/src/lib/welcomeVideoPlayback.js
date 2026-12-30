// Autoplay may be deferred while an installed app is loading or in the background.
// Retry on readiness/foreground events, never in a timer loop or by unmuting.
export function watchWelcomeVideos(videos, onBlocked, { document: doc = document, window: win = window } = {}) {
  let active = true;
  const pending = new Set();
  const blocked = new Set();
  const listeners = [];
  const listen = (target, event, handler) => {
    target.addEventListener(event, handler);
    listeners.push(() => target.removeEventListener(event, handler));
  };
  const report = () => { if (active) onBlocked(blocked.size > 0); };
  const play = video => {
    if (!active || doc.visibilityState === 'hidden' || pending.has(video) || !video.paused) return;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    pending.add(video);
    try {
      Promise.resolve(video.play()).then(() => {
        blocked.delete(video);
        report();
      }, error => {
        if (error?.name === 'NotAllowedError') {
          blocked.add(video);
          report();
        }
      }).finally(() => pending.delete(video));
    } catch (error) {
      pending.delete(video);
      if (error?.name === 'NotAllowedError') {
        blocked.add(video);
        report();
      }
    }
  };
  const retry = () => videos.forEach(play);
  videos.forEach(video => {
    // Keep the HTML muted default in sync with the live property, including
    // when an installed app restores its media elements.
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    listen(video, 'loadeddata', () => play(video));
    listen(video, 'canplay', () => play(video));
    listen(video, 'playing', () => { blocked.delete(video); report(); });
  });
  listen(doc, 'visibilitychange', retry);
  listen(win, 'pageshow', retry);
  listen(win, 'focus', retry);
  const observer = win.IntersectionObserver ? new win.IntersectionObserver(entries => {
    entries.forEach(entry => { if (entry.isIntersecting) play(entry.target); });
  }) : null;
  videos.forEach(video => observer?.observe(video));
  retry();
  return {
    retry,
    stop() {
      active = false;
      listeners.forEach(remove => remove());
      observer?.disconnect();
      videos.forEach(video => video.pause());
    },
  };
}
