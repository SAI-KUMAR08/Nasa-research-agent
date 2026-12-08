import React, {useEffect, useRef} from 'react';

export default function AccretionDisk() {
  const ref = useRef(null);
  useEffect(() => {
    const video = ref.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    function updatePlayback() {
      if (motion.matches || document.hidden) video.pause();
      else video.play().catch(() => {});
    }
    updatePlayback();
    motion.addEventListener('change', updatePlayback);
    document.addEventListener('visibilitychange', updatePlayback);
    return () => {
      motion.removeEventListener('change', updatePlayback);
      document.removeEventListener('visibilitychange', updatePlayback);
      video.pause();
    };
  }, []);
  return <video ref={ref} className="disk-surface" muted loop playsInline preload="metadata"
    poster="/accretion-disk.jpg" src="/accretion-disk.mp4" aria-hidden="true"/>;
}
