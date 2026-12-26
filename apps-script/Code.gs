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
      if (initialized) {
        var dirtyToken = getDirtyToken_();
        if (dirtyToken) {
          var reconciled = reconcile_(config.id, revision, dirtyToken);
          revision = reconciled.revision;
          if (reconciled.changed) return output_({ status: 'success', revision: revision, state: reconciled.state });
        }
      }
      if (data.revision === revision) return output_({ status: 'success', revision: revision, notModified: true });
      return output_({ status: 'success', revision: revision, state: initialized ? readState_(config.id).state : null });
    }
    if (data.expectedRevision !== revision) return output_({ status: 'error', code: 'CONFLICT', message: '다른 기기의 저장이 먼저 완료됐습니다. 최신 자료를 읽고 다시 전송합니다.' });
    if (initialized) {
      var commitDirtyToken = getDirtyToken_();
      if (commitDirtyToken) {
        var pending = reconcile_(config.id, revision, commitDirtyToken);
        revision = pending.revision;
        if (pending.changed) return output_({ status: 'error', code: 'CONFLICT', message: '구글 시트에서 직접 수정된 내용을 먼저 반영했습니다. 최신 자료를 읽고 다시 전송합니다.' });
      }
    }
    validate_(data.state);
    var previous = readState_(config.id);
    var nextRevision = writeTables_(config.id, data.state, revision, previous);
    return output_({ status: 'success', revision: nextRevision });
  } catch (error) {
    return output_({ status: 'error', message: String(error.message || error) });
  } finally { if (lock && lock.hasLock()) lock.releaseLock(); }
}

/** Rewrites all tables from state and bumps the control revision in ONE atomic Sheets API batch. */
function writeTables_(id, state, revision, previous) {
  var requests = [];
  var properties = Sheets.Spreadsheets.get(id, { fields: 'sheets.properties' }).sheets;
  var byName = {};
  properties.forEach(function(s) { byName[s.properties.title] = s.properties; });
  TABLES.forEach(function(table, i) {
    var oldRows = previous.rows[i] || [];
    var newRows = rows_(table, state);
    var prop = byName[table.name];
    if (!prop) throw new Error('필수 시트가 없습니다: ' + table.name);
    var height = Math.max(newRows.length, oldRows.length) + 1;
    var width = Math.max(table.columns.length + 1, (previous.headers[i] || []).length);
    if (height > prop.gridProperties.rowCount) requests.push({ appendDimension: { sheetId: prop.sheetId, dimension: 'ROWS', length: height - prop.gridProperties.rowCount } });
    if (width > prop.gridProperties.columnCount) requests.push({ appendDimension: { sheetId: prop.sheetId, dimension: 'COLUMNS', length: width - prop.gridProperties.columnCount } });
    var nextHeader = table.columns.concat(['시스템데이터_JSON']);
    while (nextHeader.length < width) nextHeader.push('');
    requests.push(update_(prop.sheetId, 0, [nextHeader], width));
    // Compare complete rows. Changed ranges are committed with the revision in ONE atomic API call.
    var start = -1, changedRows = [];
    function flush() {
      if (start < 0) return;
      requests.push(update_(prop.sheetId, start + 1, changedRows, width));
      start = -1; changedRows = [];
    }
    for (var r = 0; r < height - 1; r++) {
      var next = newRows[r] || [];
      while (next.length < width) next.push('');
      var old = oldRows[r] || [];
      while (old.length < width) old.push('');
      if (JSON.stringify(next) !== JSON.stringify(old)) {
        if (start < 0) start = r;
        changedRows.push(next);
      } else flush();
    }
    flush();
  });
  requests.push(update_(byName[CONTROL].sheetId, 1, [[revision + 1, 'ready']], 2));
  Sheets.Spreadsheets.batchUpdate({ requests: requests }, id);
  setCounts_(state);
  return revision + 1;
}

var DIRTY_TOKEN_KEY = 'SHEET_DIRTY_TOKEN';
var COUNTS_KEY = 'STATE_COUNTS';
var DATE_FIELDS = { assets: { '취득일자': true, '최근재물조사일': true }, auditRecords: { '조사일자': true } };
var NUMBER_FIELDS = { assets: { '취득수량': true, '현재수량': true, '자산금액': true, '감가상각충당금': true, '잔존가액': true } };
var BOOL_FIELDS = { auditRecords: { 'isCompleted': true } };
var JSON_FIELDS = { auditRecords: { 'editHistory': true }, assetHistories: { 'changes': true } };

/* ---------- Sheet -> App reconciliation (edits made directly in Google Sheets) ---------- */

function getDirtyToken_() {
  return PropertiesService.getScriptProperties().getProperty(DIRTY_TOKEN_KEY) || '';
}
function clearDirty_(token) {
  var props = PropertiesService.getScriptProperties();
  if (!token || props.getProperty(DIRTY_TOKEN_KEY) === token) props.deleteProperty(DIRTY_TOKEN_KEY);
}
function countsOf_(state) {
  var result = {};
  TABLES.forEach(function(t) { if (!t.map) result[t.key] = (state[t.key] || []).length; });
  return result;
}
function setCounts_(state) {
  try { PropertiesService.getScriptProperties().setProperty(COUNTS_KEY, JSON.stringify(countsOf_(state))); } catch (err) {}
}

/** Installable onEdit handler: marks the storage dirty when a user edits one of the data sheets. */
function markSheetDirty(e) {
  try {
    var sheet = e && e.range ? e.range.getSheet() : null;
    if (!sheet) return;
    var name = sheet.getName();
    if (!TABLES.some(function(t) { return t.name === name; })) return;
    PropertiesService.getScriptProperties().setProperty(DIRTY_TOKEN_KEY, String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8));
  } catch (err) {
    // Never surface trigger errors to the person editing the spreadsheet.
  }
}

/** Run ONCE in the Apps Script editor after deploying this version. */
function installEditTrigger() {
  var config = config_();
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === 'markSheetDirty') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('markSheetDirty').forSpreadsheet(config.id).onEdit().create();
}

function isBlank_(v) { return v === '' || v === null || v === undefined; }
function pad2_(n) { return (n < 10 ? '0' : '') + n; }

function normalizeSheetDate_(value) {
  if (isBlank_(value)) return '';
  if (typeof value === 'number' && isFinite(value)) {
    var date = new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86400000);
    return date.getUTCFullYear() + '-' + pad2_(date.getUTCMonth() + 1) + '-' + pad2_(date.getUTCDate());
  }
  var text = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(text)) return normalizeSheetDate_(Number(text));
  var match = text.match(/^(\d{4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\.?$/);
  if (!match) match = text.match(/^(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?$/);
  if (!match) match = text.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (match) return match[1] + '-' + pad2_(Number(match[2])) + '-' + pad2_(Number(match[3]));
  return text;
}

function normalizeSheetNumber_(value, fallback) {
  if (isBlank_(value)) return fallback;
  if (typeof value === 'number' && isFinite(value)) return value;
  var number = Number(String(value).replace(/,/g, '').trim());
  return isFinite(number) ? number : fallback;
}

function coerceSheetValue_(tableKey, field, raw, existing) {
  if (DATE_FIELDS[tableKey] && DATE_FIELDS[tableKey][field]) return normalizeSheetDate_(raw);
  if (NUMBER_FIELDS[tableKey] && NUMBER_FIELDS[tableKey][field]) {
    var fallback = typeof existing === 'number' && isFinite(existing) ? existing : 0;
    return normalizeSheetNumber_(raw, fallback);
  }
  if (BOOL_FIELDS[tableKey] && BOOL_FIELDS[tableKey][field]) {
    if (raw === false) return false;
    if (raw === true) return true;
    var flag = String(raw === null || raw === undefined ? '' : raw).trim().toLowerCase();
    return !(flag === '미완료' || flag === 'false' || flag === '0' || flag === 'n' || flag === 'no');
  }
  if (JSON_FIELDS[tableKey] && JSON_FIELDS[tableKey][field]) {
    if (isBlank_(raw)) return [];
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch (err) { throw new Error(field + ' 값이 올바른 JSON 형식이 아닙니다.'); }
  }
  if (isBlank_(raw)) return '';
  return typeof raw === 'string' ? raw : String(raw);
}

function sameSheetValue_(existing, next) {
  if (Array.isArray(next) || (next && typeof next === 'object')) {
    var base = existing === null || existing === undefined ? [] : existing;
    return JSON.stringify(base) === JSON.stringify(next);
  }
  if (typeof next === 'boolean') {
    var previous;
    if (existing === false || existing === 'false' || existing === '미완료') previous = false;
    else if (existing === true || existing === 'true' || existing === '완료') previous = true;
    else if (existing === null || existing === undefined) previous = true;
    else previous = Boolean(existing);
    return previous === next;
  }
  if (typeof next === 'number') {
    if (isBlank_(existing)) return next === 0;
    var number = Number(String(existing).replace(/,/g, ''));
    return isFinite(number) && number === next;
  }
  return String(existing === null || existing === undefined ? '' : existing) === String(next);
}

function readRawTables_(id) {
  var ranges = TABLES.map(function(t) {
    return "'" + t.name + "'!A:" + String.fromCharCode(66 + t.columns.length);
  });
  var result = Sheets.Spreadsheets.Values.batchGet(id, { ranges: ranges, valueRenderOption: 'UNFORMATTED_VALUE' });
  var rows = [], headers = [];
  TABLES.forEach(function(t, i) {
    var values = (result.valueRanges[i] && result.valueRanges[i].values) || [];
    var header = (values[0] || []).slice();
    while (header.length && header[header.length - 1] === '') header.pop();
    headers.push(header);
    rows.push(values.slice(1));
  });
  return { rows: rows, headers: headers };
}

function resolveColumns_(table, header) {
  var standard = table.columns.concat(['시스템데이터_JSON']);
  var legacyHeader = table.columns.filter(function(c) { return c !== '회차ID목록' && c !== '회차ID'; }).concat(['시스템데이터_JSON']);
  var legacyExtra = table.columns.concat(['회차ID목록', '시스템데이터_JSON']);
  if (JSON.stringify(header) !== JSON.stringify(standard) &&
      !((table.key === 'assets' || table.key === 'auditRecords') && JSON.stringify(header) === JSON.stringify(legacyHeader)) &&
      !(table.key === 'assets' && JSON.stringify(header) === JSON.stringify(legacyExtra))) {
    throw new Error(table.name + '의 열 이름이나 순서가 변경됐습니다. 자동 저장을 중단합니다.');
  }
  var columns = {};
  header.forEach(function(label, index) {
    if (label && label !== '시스템데이터_JSON' && !Object.prototype.hasOwnProperty.call(columns, label)) columns[label] = index;
  });
  return { jsonIndex: header.indexOf('시스템데이터_JSON'), columns: columns };
}

function mergeVisible_(table, item, row, colInfo) {
  var changed = false;
  table.columns.forEach(function(label, index) {
    var field = table.fields[index];
    if (!field || !Object.prototype.hasOwnProperty.call(colInfo.columns, label)) return;
    var col = colInfo.columns[label];
    if (col === colInfo.jsonIndex) return;
    var next = coerceSheetValue_(table.key, field, row[col], item[field]);
    if (sameSheetValue_(item[field], next)) return;
    item[field] = next;
    if (table.key === 'assets' && label === '자산위치') item.위치 = next;
    changed = true;
  });
  return changed;
}

function cellText_(row, col) {
  if (col === undefined) return '';
  var value = row[col];
  return value === null || value === undefined ? '' : String(value).trim();
}

function createAssetFromRow_(table, row, colInfo, rowNum, now) {
  var code = cellText_(row, colInfo.columns['자산코드']);
  if (!code) throw new Error('자산대장 ' + rowNum + '행: 새 비품을 등록하려면 자산코드를 입력하세요.');
  var item = {
    자산분류: '', 자산코드: code, 자산명: '', 취득일자: '', 취득수량: 1, 현재수량: 1,
    자산금액: 0, 감가상각충당금: 0, 잔존가액: 0, 자산상태: '사용중(정상)',
    자산위치: '', 운영부서: '', 용도: '', 최근재물조사일: null, 최근재물조사결과: null,
    createdAt: now, updatedAt: now
  };
  table.columns.forEach(function(label, index) {
    var field = table.fields[index];
    if (!field || !Object.prototype.hasOwnProperty.call(colInfo.columns, label)) return;
    var col = colInfo.columns[label];
    if (col === colInfo.jsonIndex) return;
    var raw = row[col];
    if (isBlank_(raw)) return;
    var next = coerceSheetValue_(table.key, field, raw, item[field]);
    item[field] = next;
    if (label === '자산위치') item.위치 = next;
  });
  item.자산코드 = String(item.자산코드).trim();
  item.자산명 = item.자산명 || '';
  return item;
}

function createAuditFromRow_(table, row, colInfo, rowNum, state, now) {
  var readField = function(field) {
    var index = table.fields.indexOf(field);
    if (index < 0) return undefined;
    var label = table.columns[index];
    if (!Object.prototype.hasOwnProperty.call(colInfo.columns, label)) return undefined;
    return row[colInfo.columns[label]];
  };
  var id = cellText_(row, colInfo.columns['기록ID']);
  if (!id) throw new Error('재물조사결과표 ' + rowNum + '행: 새 조사를 등록하려면 기록ID를 입력하세요.');
  var assetCode = cellText_(row, colInfo.columns['자산코드']);
  if (!assetCode) throw new Error('재물조사결과표 ' + rowNum + '행: 자산코드를 입력하세요.');
  var sessionId = cellText_(row, colInfo.columns['회차ID']);
  if (!sessionId) throw new Error('재물조사결과표 ' + rowNum + '행: 회차ID를 입력하세요.');
  var auditDate = normalizeSheetDate_(readField('auditDate'));
  if (!auditDate) throw new Error('재물조사결과표 ' + rowNum + '행: 조사일자를 입력하세요.');
  var result = cellText_(row, colInfo.columns['조사결과']);
  if (!result) throw new Error('재물조사결과표 ' + rowNum + '행: 조사결과를 입력하세요.');
  var asset = null;
  (state.assets || []).forEach(function(a) { if (a.자산코드 === assetCode) asset = a; });
  var registeredLocation = cellText_(row, colInfo.columns['전산등록위치']) || (asset ? asset.자산위치 || '' : '');
  var memoRaw = readField('memo');
  return {
    id: id,
    assetCode: assetCode,
    assetName: cellText_(row, colInfo.columns['자산명']) || (asset ? asset.자산명 || '' : ''),
    sessionId: sessionId,
    sessionName: cellText_(row, colInfo.columns['회차명']),
    auditDate: auditDate,
    auditTimestamp: now,
    result: result,
    registeredLocation: registeredLocation,
    actualLocation: cellText_(row, colInfo.columns['실제확인위치']) || registeredLocation,
    memo: isBlank_(memoRaw) ? '' : String(memoRaw),
    isCompleted: coerceSheetValue_('auditRecords', 'isCompleted', readField('isCompleted'), true),
    editHistory: coerceSheetValue_('auditRecords', 'editHistory', readField('editHistory'), [])
  };
}

/**
 * Merges user edits made in the visible sheet columns (and newly added asset/audit rows)
 * back into the JSON-backed state, then atomically rewrites the sheet and bumps the revision.
 */
function reconcile_(id, revision, token) {
  var raw = readRawTables_(id);
  var now = new Date().toISOString();
  var state = {};
  var changed = false;

  TABLES.forEach(function(table, ti) {
    var header = raw.headers[ti] || [];
    var colInfo = resolveColumns_(table, header);
    if (colInfo.jsonIndex < 0) throw new Error(table.name + '에 시스템데이터_JSON 열이 없습니다.');
    var rows = raw.rows[ti] || [];
    var items = table.map ? {} : [];
    var seen = {};

    rows.forEach(function(row, ri) {
      var rowNum = ri + 2;
      var hasContent = row && row.some(function(v) { return v !== '' && v !== null && v !== undefined; });
      if (!hasContent) return;
      var rawJson = row[colInfo.jsonIndex];
      var hasJson = rawJson !== '' && rawJson !== null && rawJson !== undefined;
      var item;

      if (table.map) {
        if (!hasJson) throw new Error(table.name + ' ' + rowNum + '행의 시스템 데이터가 누락됐습니다.');
        try { item = JSON.parse(rawJson); } catch (err) { throw new Error(table.name + ' ' + rowNum + '행의 시스템데이터_JSON을 읽을 수 없습니다.'); }
        items[row[0]] = item;
        return;
      }

      if (!hasJson) {
        if (table.key === 'assets') {
          item = createAssetFromRow_(table, row, colInfo, rowNum, now);
          changed = true;
        } else if (table.key === 'auditRecords') {
          item = createAuditFromRow_(table, row, colInfo, rowNum, state, now);
          changed = true;
        } else {
          throw new Error(table.name + ' ' + rowNum + '행에 시스템데이터_JSON이 없습니다. 새 항목은 앱에서 등록하거나 시스템데이터_JSON을 복원하세요.');
        }
      } else {
        try { item = JSON.parse(rawJson); } catch (err) { throw new Error(table.name + ' ' + rowNum + '행의 시스템데이터_JSON을 읽을 수 없습니다.'); }
        if (table.key === 'assets') { delete item.auditSessionIds; delete item.excludedAuditSessionIds; }
        if (mergeVisible_(table, item, row, colInfo)) changed = true;
      }

      var key = table.key === 'assets' ? item.자산코드 : table.key === 'masterCodes' ? item.code : item.id;
      if (!key) throw new Error(table.name + ' ' + rowNum + '행의 필수 키가 비어 있습니다.');
      if (Object.prototype.hasOwnProperty.call(seen, key)) throw new Error(table.name + '에 중복된 항목이 있습니다: ' + String(key));
      seen[key] = true;
      items.push(item);
    });

    if (table.key === '_meta') {
      Object.keys(items).forEach(function(k) { state[k] = items[k]; });
    } else {
      state[table.key] = items;
    }
  });

  // Detect deleted rows (and initialize the counts baseline once) so deletions also bump the revision.
  var previousCounts = null;
  try { previousCounts = JSON.parse(PropertiesService.getScriptProperties().getProperty(COUNTS_KEY) || 'null'); } catch (err) { previousCounts = null; }
  if (!previousCounts || JSON.stringify(previousCounts) !== JSON.stringify(countsOf_(state))) changed = true;

  if (changed) {
    revision = writeTables_(id, state, revision, { rows: raw.rows, headers: raw.headers });
  }
  clearDirty_(token);
  return { state: state, revision: revision, changed: changed };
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
