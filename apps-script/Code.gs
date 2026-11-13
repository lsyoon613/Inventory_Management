/* Inventory storage protocol v2. Deploy separately from the old app's script.
 * Required advanced service: Google Sheets API v4 (identifier: Sheets).
 * Script properties: SPREADSHEET_ID, APP_SECRET (32+ random characters).
 * Do not publish the spreadsheet or place APP_SECRET in browser/VITE variables.
 */
var TABLES = [
  { key: 'assets', name: '자산대장', columns: ['자산코드','자산명','자산분류','취득일자','취득수량','현재수량','자산금액','감가상각충당금','잔존가액','자산상태','자산위치','운영부서','용도','최근재물조사일','최근재물조사결과'], fields: ['자산코드','자산명','자산분류','취득일자','취득수량','현재수량','자산금액','감가상각충당금','잔존가액','자산상태','자산위치','운영부서','용도','최근재물조사일','최근재물조사결과'] },
  { key: 'auditRecords', name: '재물조사결과표', columns: ['기록ID','회차명','자산명','자산코드','조사일자','조사결과','전산등록위치','실제확인위치','조사메모','조사완료여부','수정이력','회차ID'], fields: ['id','sessionName','assetName','assetCode','auditDate','result','registeredLocation','actualLocation','memo','isCompleted','editHistory','sessionId'] },
  { key: 'assetHistories', name: '자산수정이력', columns: ['기록ID','자산코드','자산명','구분','수정일시','수정자','사유','변경내용'], fields: ['id','assetCode','assetName','changeType','editedAt','editor','reason','changes'] },
  { key: 'auditSessions', name: '조사회차', columns: ['회차ID','회차명'], fields: ['id','name'] },
  { key: 'moveRecords', name: '이동기록', columns: ['기록ID','자산코드','이동전위치','이동후위치','이동후부서'], fields: ['id','assetCode','fromLocation','toLocation','toDepartment'] },
  { key: 'disposalRecords', name: '폐기기록', columns: ['기록ID','자산코드','구분'], fields: ['id','assetCode','type'] },
  { key: 'categories', name: '분류설정', columns: ['ID','종류','이름'], fields: ['id','type','name'] },
  { key: 'masterCodes', name: '관리코드', columns: ['코드','이름'], fields: ['code','name'] },
  { key: 'mutations', name: '저장확인', map: true, columns: ['요청ID'], fields: [] },
  { key: 'sessions', name: '관리자세션', map: true, columns: ['세션ID'], fields: [] },
  { key: '_meta', name: '설정', map: true, columns: ['설정명'], fields: [] }
];
var CONTROL = '저장상태';

function output_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function config_() {
  var p = PropertiesService.getScriptProperties();
  var config = { id: p.getProperty('SPREADSHEET_ID'), secret: p.getProperty('APP_SECRET') };
  if (!config.id || !config.secret || config.secret.length < 32) throw new Error('스크립트 속성 SPREADSHEET_ID와 APP_SECRET(32자 이상)을 먼저 설정하세요.');
  return config;
}
function doGet() { return output_({ status: 'error', code: 'AUTH_REQUIRED', message: '앱 서버를 통해 접근하세요.' }); }
function doPost(e) {
  var lock;
  try {
    var config = config_();
    var data = JSON.parse(e.postData.contents);
    if (data.secret !== config.secret || data.protocol !== 2) return output_({ status: 'error', code: 'AUTH_REQUIRED', message: '저장소 인증에 실패했습니다.' });
    if (data.action !== 'readState' && data.action !== 'commitState') throw new Error('지원하지 않는 요청입니다.');
    lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) throw new Error('다른 저장 작업이 진행 중입니다. 잠시 후 재전송하세요.');
    var control = Sheets.Spreadsheets.Values.get(config.id, "'" + CONTROL + "'!A2:B2").values || [];
    var revision = control.length ? Number(control[0][0]) : 0;
    var initialized = control.length && control[0][1] === 'ready';
    if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('저장 버전 정보가 손상됐습니다. 자동 초기화하지 않습니다.');
    if (data.action === 'readState') {
      if (data.revision === revision) return output_({ status: 'success', revision: revision, notModified: true });
      return output_({ status: 'success', revision: revision, state: initialized ? readState_(config.id).state : null });
    }
    if (data.expectedRevision !== revision) return output_({ status: 'error', code: 'CONFLICT', message: '다른 기기의 저장이 먼저 완료됐습니다. 최신 자료를 읽고 다시 전송합니다.' });
    validate_(data.state);
    var previous = readState_(config.id);
    var requests = [];
    var properties = Sheets.Spreadsheets.get(config.id, { fields: 'sheets.properties' }).sheets;
    var byName = {};
    properties.forEach(function(s) { byName[s.properties.title] = s.properties; });
    TABLES.forEach(function(table, i) {
      var oldRows = previous.rows[i];
      var newRows = rows_(table, data.state);
      var prop = byName[table.name];
      if (!prop) throw new Error('필수 시트가 없습니다: ' + table.name);
      var height = Math.max(newRows.length, oldRows.length) + 1;
      var width = Math.max(table.columns.length + 1, previous.headers[i].length);
      if (height > prop.gridProperties.rowCount) requests.push({ appendDimension: { sheetId: prop.sheetId, dimension: 'ROWS', length: height - prop.gridProperties.rowCount } });
      if (width > prop.gridProperties.columnCount) requests.push({ appendDimension: { sheetId: prop.sheetId, dimension: 'COLUMNS', length: width - prop.gridProperties.columnCount } });
      var nextHeader = table.columns.concat(['시스템데이터_JSON']);
      while (nextHeader.length < width) nextHeader.push('');
      requests.push(update_(prop.sheetId, 0, [nextHeader], width));
      // Compare complete rows. Changed ranges are committed with the revision in ONE atomic API call.
      var start = -1, changed = [];
      function flush() {
        if (start < 0) return;
        requests.push(update_(prop.sheetId, start + 1, changed, width));
        start = -1; changed = [];
      }
      for (var r = 0; r < height - 1; r++) {
        var next = newRows[r] || [];
        while (next.length < width) next.push('');
        var old = oldRows[r] || [];
        while (old.length < width) old.push('');
        if (JSON.stringify(next) !== JSON.stringify(old)) {
          if (start < 0) start = r;
          changed.push(next);
        } else flush();
      }
      flush();
    });
    requests.push(update_(byName[CONTROL].sheetId, 1, [[revision + 1, 'ready']], 2));
    Sheets.Spreadsheets.batchUpdate({ requests: requests }, config.id);
    return output_({ status: 'success', revision: revision + 1 });
  } catch (error) {
    return output_({ status: 'error', message: String(error.message || error) });
  } finally { if (lock && lock.hasLock()) lock.releaseLock(); }
}

function readState_(id) {
  var result = Sheets.Spreadsheets.Values.batchGet(id, { ranges: TABLES.map(function(t) { return "'" + t.name + "'!A:" + String.fromCharCode(66 + t.columns.length); }), valueRenderOption: 'UNFORMATTED_VALUE' });
  var state = {}, allRows = [], headers = [];
  TABLES.forEach(function(t, i) {
    var values = result.valueRanges[i].values || [];
    while (values[0] && values[0].length && values[0][values[0].length - 1] === '') values[0].pop();
    headers.push(values[0] || []);
    var header = t.columns.concat(['시스템데이터_JSON']);
    var legacyHeader = t.columns.filter(function(c) { return c !== '회차ID목록' && c !== '회차ID'; }).concat(['시스템데이터_JSON']);
    if (JSON.stringify(values[0]) !== JSON.stringify(header) &&
        !((t.key === 'assets' || t.key === 'auditRecords') && JSON.stringify(values[0]) === JSON.stringify(legacyHeader)) &&
        !(t.key === 'assets' && JSON.stringify(values[0]) === JSON.stringify(t.columns.concat(['회차ID목록','시스템데이터_JSON'])))) {
      throw new Error(t.name + '의 열 이름이나 순서가 변경됐습니다. 자동 저장을 중단합니다.');
    }
    var rows = values.slice(1);
    allRows.push(rows);
    var items = t.map ? {} : [];
    rows.forEach(function(row) {
      if (!row.some(function(v) { return v !== ''; })) return;
      var raw = row[values[0].length - 1];
      if (!raw) throw new Error(t.name + '의 시스템 데이터가 누락됐습니다.');
      var item = JSON.parse(raw);
      if (t.key === 'assets') { delete item.auditSessionIds; delete item.excludedAuditSessionIds; }
      if (t.map) items[row[0]] = item;
      else items.push(item);
    });
    if (t.key === '_meta') Object.keys(items).forEach(function(k) { state[k] = items[k]; });
    else state[t.key] = items;
  });
  return { state: state, rows: allRows, headers: headers };
}
function value_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}
function rows_(t, state) {
  var source = state[t.key];
  if (t.key === '_meta') {
    source = {};
    Object.keys(state).forEach(function(k) { if (!TABLES.some(function(x) { return x.key === k; })) source[k] = state[k]; });
  }
  if (t.map) return Object.keys(source || {}).sort().map(function(k) { return [k, JSON.stringify(source[k])]; });
  return (source || []).map(function(item) {
    if (t.key === 'assets') { item = Object.assign({}, item); delete item.auditSessionIds; delete item.excludedAuditSessionIds; }
    return t.fields.map(function(k) {

      if (k === 'isCompleted') return item[k] === false ? '미완료' : '완료';
      if (k === 'assetName' && !item[k]) {
        var asset = state.assets.find(function(a) { return a.자산코드 === item.assetCode; });
        return asset ? asset.자산명 || '' : '';
      }
      return value_(item[k]);
    }).concat([JSON.stringify(item)]);
  });
}
function validate_(state) {
  if (!state || !state.admin) throw new Error('저장 데이터 형식이 올바르지 않습니다.');
  TABLES.forEach(function(t) {
    if (!t.map && !Array.isArray(state[t.key])) throw new Error('필수 목록 누락: ' + t.key);
    var seen = {};
    (t.map ? [] : state[t.key]).forEach(function(item) {
      var key = t.key === 'assets' ? item.자산코드 : t.key === 'masterCodes' ? item.code : item.id;
      if (!key || Object.prototype.hasOwnProperty.call(seen, key)) throw new Error(t.name + '에 비어 있거나 중복된 ID가 있습니다: ' + String(key));
      seen[key] = true;
    });
    rows_(t, state).forEach(function(row) { row.forEach(function(v) {
      if (typeof v === 'string' && v.length > 45000) throw new Error('한 기록이 너무 큽니다. 메모·수정이력 크기를 확인하세요.');
    }); });
  });
}
function update_(sheetId, rowIndex, rows, width) {
  return { updateCells: {
    range: { sheetId: sheetId, startRowIndex: rowIndex, endRowIndex: rowIndex + rows.length, startColumnIndex: 0, endColumnIndex: width },
    rows: rows.map(function(row) { return { values: row.map(function(v) {
      // Explicit stringValue prevents spreadsheet formula injection from names or memos.
      return { userEnteredValue: typeof v === 'number' ? { numberValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: String(v) } };
    }) }; }), fields: 'userEnteredValue'
  } };
}

/** Run ONCE in the editor after setting properties and enabling Sheets service.
 * Adds operational tabs only; existing tabs are neither read as live data nor erased.
 */
function setupStorage() {
  var config = config_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheets = Sheets.Spreadsheets.get(config.id, { fields: 'sheets.properties' }).sheets;
    var names = sheets.map(function(s) { return s.properties.title; });
    if (names.indexOf(CONTROL) >= 0) throw new Error('이미 저장소가 있습니다. 초기화를 다시 실행하지 마세요.');
    var targets = TABLES.map(function(t) { return { name: t.name, headers: t.columns.concat(['시스템데이터_JSON']) }; }).concat([{ name: CONTROL, headers: ['버전','상태'] }]);
    if (targets.some(function(t) { return names.indexOf(t.name) >= 0; })) throw new Error('같은 이름의  시트가 있습니다. 내용을 확인하세요.');
    var ids = sheets.map(function(s) { return s.properties.sheetId; });
    var id = Math.max.apply(null, ids.concat([0])) + 1;
    var requests = [];
    targets.forEach(function(t) {
      var current = id++;
      requests.push({ addSheet: { properties: { sheetId: current, title: t.name, gridProperties: { rowCount: 100, columnCount: Math.max(2,t.headers.length), frozenRowCount: 1 } } } });
      requests.push(update_(current, 0, [t.headers], t.headers.length));
      if (t.name === CONTROL) requests.push(update_(current, 1, [[0,'empty']], 2));
    });
    Sheets.Spreadsheets.batchUpdate({ requests: requests }, config.id);
  } finally { lock.releaseLock(); }
}

/** One-time transition explicitly requested by the owner: delete the three legacy
 * tabs and rename the previously initialized v2 tabs. Never deletes v2 data.
 * All validation precedes one atomic batch. Safe to rerun after success.
 */
function finalizeSheetNames() {
  var config = config_();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheets = Sheets.Spreadsheets.get(config.id, { fields: 'sheets.properties' }).sheets;
    var byName = {};
    sheets.forEach(function(s) { byName[s.properties.title] = s.properties; });
    var targets = TABLES.map(function(t) { return { name: t.name, headers: t.columns.concat(['시스템데이터_JSON']) }; }).concat([{ name: CONTROL, headers: ['버전','상태'] }]);
    var prefixed = targets.filter(function(t) { return byName['앱_' + t.name]; });
    if (!prefixed.length) {
      if (!targets.every(function(t) { return byName[t.name]; })) throw new Error('운영 시트가 누락됐습니다. 이름을 확인하세요.');
      readState_(config.id); // Verify existing final tables before reporting completion.
      return;
    }
    if (prefixed.length !== targets.length) throw new Error('새 탭 일부가 없거나 이미 이름이 바뀌었습니다. 수동 변경 없이 상태를 확인하세요.');
    var headers = Sheets.Spreadsheets.Values.batchGet(config.id, { ranges: targets.map(function(t) { return "'앱_" + t.name + "'!A1:" + String.fromCharCode(64 + t.headers.length) + '1'; }) }).valueRanges;
    targets.forEach(function(t, i) {
      if (JSON.stringify((headers[i].values || [])[0]) !== JSON.stringify(t.headers)) throw new Error('새 시트 구조 불일치: 앱_' + t.name);
    });
    var legacy = ['자산대장', '자산수정이력', '재물조사결과표'];
    var requests = [];
    targets.forEach(function(t) {
      if (byName[t.name]) {
        if (legacy.indexOf(t.name) < 0) throw new Error('이름이 겹치는 시트가 있습니다: ' + t.name);
        requests.push({ deleteSheet: { sheetId: byName[t.name].sheetId } });
      }
    });
    targets.forEach(function(t) {
      requests.push({ updateSheetProperties: { properties: { sheetId: byName['앱_' + t.name].sheetId, title: t.name }, fields: 'title' } });
    });
    Sheets.Spreadsheets.batchUpdate({ requests: requests }, config.id);
  } finally { lock.releaseLock(); }
}
