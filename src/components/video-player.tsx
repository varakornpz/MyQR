'use client';
import { useEffect, useRef, useState } from 'react';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';

export default function VideoPlayer({ src, type }: { src: string; type: string }) {
  const [failed, setFailed] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ time: 0, playing: false });
  useEffect(() => {
    setFailed(false);
    let stopped = false;
    let player: Player | undefined;
    const container = host.current;
    import('video.js').then(({ default: videojs }) => {
      if (stopped || !container) return;
      const element = document.createElement('video-js');
      element.classList.add('vjs-big-play-centered');
      container.appendChild(element);
      // QuickTime/H.264 may use the native MP4 handler when the browser does
      // not advertise video/quicktime. This never converts unsupported codecs.
      const sourceType = type === 'video/quicktime' && !document.createElement('video').canPlayType(type) ? 'video/mp4' : type;
      player = videojs(element, { controls: true, experimentalSvgIcons: true, playbackRates: [0.5, 1, 1.5, 2], responsive: true, fluid: true, preload: 'metadata', playsinline: true, sources: [{ src, type: sourceType }], html5: { vhs: { overrideNative: false } } });
      player.on('error', () => { if (!stopped) setFailed(true); });
      player.one('loadedmetadata', () => {
        if (state.current.time) player?.currentTime(state.current.time);
        if (state.current.playing) void player?.play()?.catch(() => {});
      });
    });
    return () => {
      stopped = true;
      if (player && !player.isDisposed()) {
        state.current = { time: player.currentTime() ?? 0, playing: !player.paused() };
        player.dispose();
      }
    };
  }, [src, type]);
  return <div className="video-container"><div data-vjs-player><div ref={host}/></div>{failed ? <div className="video-fallback" role="alert"><p>This browser could not play the video. Try opening the original file or use an MP4 encoded with H.264/AAC.</p><a className="button secondary" href={src} target="_blank" rel="noreferrer">Open original video</a></div> : null}</div>;
}
