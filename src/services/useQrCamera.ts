import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CameraSession, cameraErrorMessage, type CameraStatus } from './cameraSession';

export function useQrCamera(elementId: string, enabled: boolean, onDecoded: (text: string) => void) {
  const [state, setState] = useState<CameraStatus>({ phase: 'idle' });
  const [waiting, setWaiting] = useState(false);
  const mounted = useRef(false);
  const callback = useRef(onDecoded);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  callback.current = onDecoded;
  const session = useRef<CameraSession | null>(null);
  if (!session.current) session.current = new CameraSession(() => {
    const region = document.getElementById(elementId);
    if (!region) throw new Error('카메라 화면이 준비되지 않았습니다');
    if (!window.isSecureContext) throw new Error('HTTPS secure context required');
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('카메라 사용을 지원하지 않는 브라우저입니다');
    const scanner = new Html5Qrcode(elementId);
    return {
      start: (fallback) => scanner.start(
        fallback ? { facingMode: 'user' } : { facingMode: 'environment' },
        { fps: 10, qrbox: (width, height) => {
          const size = Math.max(50, Math.floor(Math.min(width, height) * 0.7));
          return { width: size, height: size };
        } },
        (text) => { if (mounted.current && enabledRef.current) callback.current(text); }, () => {}
      ),
      stop: () => scanner.stop(),
      clear: () => scanner.clear(),
      release: () => {
        // Release only this instance's video tracks, even if the library's stop fails.
        region.querySelectorAll('video').forEach(video => {
          const stream = video.srcObject as MediaStream | null;
          stream?.getTracks?.().forEach(track => track.stop());
          video.srcObject = null;
        });
      }
    };
  }, next => { if (mounted.current) setState(next); });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; void session.current!.stop(); };
  }, []);
  useEffect(() => {
    if (enabled) void session.current!.start();
    else void session.current!.stop();
    return () => { void session.current!.stop(); };
  }, [enabled]);
  useEffect(() => {
    setWaiting(false);
    if (state.phase !== 'starting') return;
    const timer = window.setTimeout(() => setWaiting(true), 12000);
    return () => window.clearTimeout(timer);
  }, [state.phase]);

  return {
    scannerStarted: state.phase === 'running',
    cameraStarting: state.phase === 'starting',
    cameraError: state.phase === 'error' ? cameraErrorMessage(state.error) : null,
    cameraProgress: waiting ? '카메라 응답을 기다리고 있습니다. 브라우저나 AI Studio에 권한 요청이 떠 있으면 허용 또는 거부를 선택해 주세요.' : '카메라 연결 중… 권한 요청이 나타나면 허용해 주세요.',
    startCamera: () => { if (enabled && state.phase !== 'starting') void session.current!.start(); },
    stopCamera: () => { void session.current!.stop(); }
  };
}
