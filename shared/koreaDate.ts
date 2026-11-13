/** Business dates use Seoul regardless of the device/server timezone.
 * ISO timestamps remain UTC elsewhere for ordering and audit trails.
 */
export function koreaDate(value: Date | string | number = Date.now()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('유효하지 않은 날짜입니다.');
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
