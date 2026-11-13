export interface CameraHandle {
  start: (fallback: boolean) => Promise<unknown>;
  stop: () => Promise<unknown>;
  clear: () => void;
  release: () => void;
}
export type CameraStatus = { phase: 'idle' | 'starting' | 'running' | 'error'; error?: unknown };

// Serialize releases and starts across desktop/mobile scanners, including view switches.
let cameraQueue: Promise<unknown> = Promise.resolve();
export class CameraSession {
  private generation = 0;
  private current: CameraHandle | null = null;
  constructor(private create: () => CameraHandle, private changed: (state: CameraStatus) => void) {}
  private enqueue(work: () => Promise<void>) {
    const task = cameraQueue.then(work, work);
    cameraQueue = task.catch(() => {});
    return task;
  }
  private async cleanup() {
    const camera = this.current;
    this.current = null;
    if (!camera) return;
    try { await camera.stop(); } catch { /* It may never have reached running. */ }
    try { camera.release(); } finally { try { camera.clear(); } catch {} }
  }
  start() {
    const generation = ++this.generation;
    this.changed({ phase: 'starting' });
    return this.enqueue(async () => {
      if (generation !== this.generation) return;
      await this.cleanup();
      for (const fallback of [false, true]) {
        try {
          if (generation !== this.generation) return;
          this.current = this.create();
          await this.current.start(fallback);
          if (generation !== this.generation) { await this.cleanup(); return; }
          this.changed({ phase: 'running' });
          return;
        } catch (error) {
          await this.cleanup();
          if (generation !== this.generation) return;
          const detail = `${(error as any)?.name || ''} ${(error as any)?.message || error}`;
          if (!fallback && /Overconstrained|ConstraintNotSatisfied|NotFound|DevicesNotFound/i.test(detail)) continue;
          this.changed({ phase: 'error', error });
          return;
        }
      }
    });
  }
  stop() {
    ++this.generation;
    this.changed({ phase: 'idle' });
    return this.enqueue(() => this.cleanup());
  }
}

export function cameraErrorMessage(error: unknown): string {
  const detail = `${(error as any)?.name || ''} ${(error as any)?.message || error}`;
  if (/NotAllowed|PermissionDenied|Permission denied|permission|SecurityError/i.test(detail))
    return '카메라 권한이 차단됐습니다. 주소창의 사이트 설정에서 카메라를 허용한 뒤 다시 시도하세요. AI Studio 미리보기 자체의 카메라 허용도 확인해 주세요. 미리보기 제한이 계속되면 배포된 앱 주소에서 확인해야 합니다.';
  if (/NotReadable|TrackStart|Could not start|in use|busy/i.test(detail))
    return '다른 앱이나 탭에서 카메라를 사용 중이거나 장치를 시작하지 못했습니다. 해당 앱의 카메라를 종료한 뒤 다시 시도하세요.';
  if (/NotFound|DevicesNotFound|Overconstrained|ConstraintNotSatisfied/i.test(detail))
    return '사용 가능한 카메라를 찾지 못했습니다. 장치 연결과 운영체제의 카메라 사용 허용을 확인한 뒤 다시 시도하세요.';
  if (/secure|HTTPS/i.test(detail)) return '카메라는 HTTPS 주소 또는 localhost에서 사용할 수 있습니다. 배포된 앱의 HTTPS 주소로 접속해 주세요.';
  return `카메라 시작 실패: ${detail.trim().slice(0, 180)}. 연결 상태를 확인한 뒤 다시 시도하세요.`;
}
