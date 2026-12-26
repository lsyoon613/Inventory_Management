import test from 'node:test';
import assert from 'node:assert/strict';
import { acquisitionYearOf } from '../shared/acquisitionYear';

test('acquisitionYearOf extracts year from sheet and app date formats', () => {
  assert.equal(acquisitionYearOf('2024-03-01'), '2024');
  assert.equal(acquisitionYearOf('2024. 3. 1.'), '2024');
  assert.equal(acquisitionYearOf('2024/3/1'), '2024');
  assert.equal(acquisitionYearOf('2024년 3월 1일'), '2024');
  assert.equal(acquisitionYearOf('20240301'), '2024');
  assert.equal(acquisitionYearOf('2024'), '2024');
  assert.equal(acquisitionYearOf(2026), '2026');
  assert.equal(acquisitionYearOf(45658), '2025'); // Google Sheets serial date
  assert.equal(acquisitionYearOf('45658'), '2025');
  assert.equal(acquisitionYearOf(''), null);
  assert.equal(acquisitionYearOf('   '), null);
  assert.equal(acquisitionYearOf(null), null);
  assert.equal(acquisitionYearOf(undefined), null);
  assert.equal(acquisitionYearOf('미입력'), null);
  assert.equal(acquisitionYearOf('2024-03-01 수정'), '2024');
});
