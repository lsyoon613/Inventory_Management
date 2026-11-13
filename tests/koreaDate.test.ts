import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { koreaDate } from '../shared/koreaDate';

test('Korean business dates: midnight, year/leap boundaries and server timezone independence', () => {
  assert.equal(koreaDate('2026-11-12T14:59:59Z'), '2026-11-12');
  assert.equal(koreaDate('2026-11-12T15:00:00Z'), '2026-11-13');
  assert.equal(koreaDate('2026-11-12T16:54:00Z'), '2026-11-13');
  assert.equal(koreaDate('2026-12-31T15:00:00Z'), '2027-01-01');
  assert.equal(koreaDate('2028-02-28T15:00:00Z'), '2028-02-29');
  assert.throws(() => koreaDate('invalid'), /유효하지/);
  for (const TZ of ['UTC', 'Asia/Seoul', 'America/Los_Angeles']) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', "import { koreaDate } from './shared/koreaDate.ts'; process.stdout.write(koreaDate('2026-11-12T16:54:00Z'));"], { env: { ...process.env, TZ }, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, '2026-11-13', TZ);
  }
});
