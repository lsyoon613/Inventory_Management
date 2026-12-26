import vm from 'node:vm';
import fs from 'node:fs';

export function gasHarness() {
  let sheets: any[] = [];
  let failNext = false;
  let batchCount = 0;
  const secret = 'local-test-secret-0123456789-abcdef';
  const props: Record<string, string> = {};
  function rangeValues(range: string) {
    const name = range.split("'")[1];
    const sheet = sheets.find(s => s.properties.title === name);
    if (!sheet) throw new Error('Missing sheet: ' + name);
    let values = structuredClone(sheet.rows);
    if (range.endsWith('A2:B2')) values = values.slice(1, 2).map((row: any[]) => row.slice(0, 2));
    if (/!A1:[A-Z]+1$/.test(range)) values = values.slice(0, 1);
    while (values.length && values[values.length - 1].every((v: any) => v === '')) values.pop();
    return { values };
  }
  const context = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (key: string) => key === 'APP_SECRET' ? secret : key === 'SPREADSHEET_ID' ? 'test-sheet' : (Object.prototype.hasOwnProperty.call(props, key) ? props[key] : null),
      setProperty: (key: string, value: string) => { props[key] = String(value); },
      deleteProperty: (key: string) => { delete props[key]; }
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, hasLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: (text: string) => ({ setMimeType: () => text }) },
    Sheets: { Spreadsheets: {
      get: () => ({ sheets: structuredClone(sheets) }),
      Values: { get: (_id: string, range: string) => rangeValues(range), batchGet: (_id: string, args: any) => ({ valueRanges: args.ranges.map(rangeValues) }) },
      batchUpdate: ({ requests }: any) => {
        if (failNext) { failNext = false; throw new Error('Simulated atomic Sheets API failure'); }
        const next = structuredClone(sheets);
        for (const request of requests) {
          if (request.deleteSheet) { next.splice(next.findIndex(s => s.properties.sheetId === request.deleteSheet.sheetId), 1); continue; }
          if (request.updateSheetProperties) {
            const p = request.updateSheetProperties.properties;
            next.find(s => s.properties.sheetId === p.sheetId).properties.title = p.title;
            continue;
          }
          if (request.addSheet) { next.push({ properties: request.addSheet.properties, rows: [] }); continue; }
          if (request.appendDimension) {
            const a = request.appendDimension;
            next.find(s => s.properties.sheetId === a.sheetId).properties.gridProperties[a.dimension === 'ROWS' ? 'rowCount' : 'columnCount'] += a.length;
            continue;
          }
          const { range, rows } = request.updateCells;
          const sheet = next.find(s => s.properties.sheetId === range.sheetId);
          for (let i = 0; i < rows.length; i++) {
            const index = range.startRowIndex + i;
            sheet.rows[index] ||= [];
            rows[i].values.forEach((cell: any, j: number) => {
              const v = cell.userEnteredValue;
              sheet.rows[index][range.startColumnIndex + j] = v.stringValue ?? v.numberValue ?? v.boolValue ?? '';
            });
          }
        }
        sheets = next; batchCount++;
      }
    } }
  });
  vm.runInContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), context);
  vm.runInContext('setupStorage()', context);
  return {
    secret,
    post(data: any) {
      context.input = { postData: { contents: JSON.stringify(data) } };
      return JSON.parse(vm.runInContext('doPost(input)', context));
    },
    call(data: any) { return this.post({ protocol: 2, secret, ...data }); },
    fail() { failNext = true; },
    rows(name: string) { return structuredClone(sheets.find(s => s.properties.title === name)?.rows); },
    property(key: string) { return Object.prototype.hasOwnProperty.call(props, key) ? props[key] : null; },
    markDirty(sheetName = '자산대장') {
      (context as any).__editSheetName = sheetName;
      vm.runInContext("markSheetDirty({ range: { getSheet: function() { return { getName: function() { return __editSheetName; } }; } } })", context);
    },
    setCell(name: string, rowIndex: number, colIndex: number, value: any) {
      const sheet = sheets.find(s => s.properties.title === name);
      if (!sheet) throw new Error('Missing sheet: ' + name);
      sheet.rows[rowIndex] ||= [];
      sheet.rows[rowIndex][colIndex] = value;
    },
    appendRow(name: string, values: any[]) {
      const sheet = sheets.find(s => s.properties.title === name);
      if (!sheet) throw new Error('Missing sheet: ' + name);
      let index = sheet.rows.length;
      while (index > 0 && !sheet.rows[index - 1]?.length) index--;
      sheet.rows[index] = values.slice();
    },
    deleteRow(name: string, rowIndex: number) {
      const sheet = sheets.find(s => s.properties.title === name);
      if (!sheet) throw new Error('Missing sheet: ' + name);
      sheet.rows.splice(rowIndex, 1);
    },
    prepareMembershipColumns() {
      const sheet = sheets.find(s => s.properties.title === '자산대장');
      const index = sheet.rows[0].indexOf('시스템데이터_JSON');
      sheet.rows[0].splice(index, 0, '회차ID목록');
      for (const row of sheet.rows.slice(1)) {
        const item = JSON.parse(row[index]);
        item.auditSessionIds = ['A']; item.excludedAuditSessionIds = ['B'];
        row[index] = JSON.stringify(item); row.splice(index, 0, '["A"]');
      }
    },
    prepareOldRoundColumns() {
      for (const sheet of sheets) {
        const column = sheet.properties.title === '자산대장' ? '회차ID목록' : sheet.properties.title === '재물조사결과표' ? '회차ID' : '';
        const index = sheet.rows[0]?.indexOf(column);
        if (index >= 0) sheet.rows.forEach((row: any[]) => row.splice(index, 1));
      }
    },
    get batches() { return batchCount; }
    ,prepareLegacyLayout() {
      sheets.forEach(s => { s.properties.title = '앱_' + s.properties.title; });
      ['자산대장','자산수정이력','재물조사결과표'].forEach((title, i) => sheets.push({ properties: { title, sheetId: 10000+i, gridProperties: { rowCount: 100, columnCount: 20 } }, rows: [['legacy'], ['old-data']] }));
    },
    finalize() { return vm.runInContext('finalizeSheetNames()', context); }
  };
}
