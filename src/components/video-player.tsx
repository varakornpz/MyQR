'use client';
import { useEffect, useRef } from 'react';
import type Player from 'video.js/dist/types/player';
import 'video.js/dist/video-js.css';

export default function VideoPlayer({ src, type }: { src: string; type: string }) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef({ time: 0, playing: false });
  useEffect(() => {
    let stopped = false;
    let player: Player | undefined;
    const container = host.current;
    import('video.js').then(({ default: videojs }) => {
      if (stopped || !container) return;
      const element = document.createElement('video-js');
      element.classList.add('vjs-big-play-centered');
      container.appendChild(element);
      player = videojs(element, { controls: true, responsive: true, fluid: true, preload: 'metadata', playsinline: true, sources: [{ src, type }], html5: { vhs: { overrideNative: false } } });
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
  return <div data-vjs-player><div ref={host}/></div>;
}
