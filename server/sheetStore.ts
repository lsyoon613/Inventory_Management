import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

export class SheetStore {
  revision = -1;
  state: any = null;
  lastReadAt = 0;
  constructor(private url: string, private secret: string) {
    if (!url || secret.length < 32) throw new Error('GOOGLE_SHEET_URL과 32자 이상의 GOOGLE_SHEET_SECRET을 설정하세요.');
    const parsed = new URL(url);
    if (parsed.hostname !== 'script.google.com' && !(process.env.NODE_ENV === 'test' && parsed.hostname === '127.0.0.1'))
      throw new Error('Apps Script 웹 앱 주소만 사용할 수 있습니다.');
  }
  async call(body: any) {
    const response = await fetch(this.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, secret: this.secret, protocol: 2 }),
      signal: AbortSignal.timeout(45000)
    });
    const data = await response.json();
    if (!response.ok || data.status !== 'success') {
      const error: any = new Error(data.message || '구글 시트 저장소 응답을 확인하지 못했습니다.');
      error.statusCode = data.code === 'CONFLICT' ? 409 : 503;
      throw error;
    }
    return data;
  }
  async read(maxAgeMs = 0) {
    if (this.state && Date.now() - this.lastReadAt < maxAgeMs) return structuredClone(this.state);
    const result = await this.call({ action: 'readState', revision: this.revision });
    if (!result.notModified) {
      this.state = result.state;
      this.revision = result.revision;
    }
    this.lastReadAt = Date.now();
    return structuredClone(this.state);
  }
  async commit(state: any) {
    const result = await this.call({ action: 'commitState', expectedRevision: this.revision, state });
    this.revision = result.revision;
    this.state = structuredClone(state);
  }
  invalidate() { this.revision = -1; this.state = null; }
}

/** Serializes this instance; the remote revision + script lock coordinate other instances.
 * Responses and SSE events are withheld until the entire mutation is durably committed.
 */
export function sheetTransactions(store: SheetStore, access: {
  get(): any; set(state: any): void; initial(): any;
  begin(): void; finish(committed: boolean): void;
}): RequestHandler {
  let tail = Promise.resolve();
  return (req, res, next) => {
    if (req.path === '/events') return next();
    const ready = tail;
    let unlock!: () => void;
    tail = new Promise<void>(resolve => { unlock = resolve; });
    void ready.then(async () => {
      const send = res.send.bind(res);
      let baseline: any;
      let completed = false;
      const finish = (ok: boolean) => {
        if (completed) return;
        completed = true;
        access.finish(ok);
        unlock();
      };
      const fail = (error: any) => {
        if (baseline) access.set(structuredClone(baseline));
        store.invalidate();
        res.send = send;
        res.removeHeader('Content-Length');
        res.status(error.statusCode || 503);
        res.type('application/json');
        send(JSON.stringify({ success: false, message: error.message || '시트 저장이 확인되지 않았습니다. 기기에서 재전송을 기다립니다.' }));
        finish(false);
      };
      try {
        const needsFresh = ['/inventory-state', '/assets', '/audit-records', '/audit-sessions'].includes(req.path);
        let state = await store.read(req.method === 'GET' && !needsFresh ? 3000 : 0);
        if (!state) {
          state = access.initial();
          await store.commit(state);
        }
        access.set(state);
        baseline = structuredClone(state);
        access.begin();
        const id = req.header('X-Mutation-Id');
        const isWrite = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
        const signature = crypto.createHash('sha256').update(req.method + req.path + JSON.stringify(req.body)).digest('hex');
        if (isWrite && id && !/^[a-zA-Z0-9-]{1,100}$/.test(id)) {
          res.status(400).json({ success: false, message: '잘못된 저장 요청 ID입니다.' });
          finish(false); return;
        }
        const previous = isWrite && id ? state.mutations?.[id] : null;
        if (previous) {
          if (previous.signature !== signature) res.status(409).json({ success: false, message: '같은 요청 ID의 내용이 다릅니다.' });
          else res.json(previous.response);
          finish(false); return;
        }
        res.send = ((body: any) => {
          res.send = send;
          void (async () => {
            try {
              let parsed: any;
              if (typeof body === 'string' && String(res.getHeader('Content-Type')).includes('application/json')) parsed = JSON.parse(body);
              if (res.statusCode >= 400 || parsed?.success === false) {
                access.set(baseline);
                send(body); finish(false); return;
              }
              if (isWrite && parsed?.success === true) {
                parsed.storage = 'google-sheets';
                parsed.googleSheetSync = { success: true, message: '구글 시트에 저장이 확인됐습니다.' };
                if (id) {
                  access.get().mutations ||= {};
                  access.get().mutations[id] = { signature, response: parsed };
                }
                body = JSON.stringify(parsed);
              }
              if (JSON.stringify(access.get()) !== JSON.stringify(baseline)) await store.commit(access.get());
              send(body);
              finish(true);
            } catch (error) { fail(error); }
          })();
          return res;
        }) as typeof res.send;
        next();
      } catch (error) { fail(error); }
    });
  };
}
