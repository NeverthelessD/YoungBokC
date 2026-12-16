/**
 * 영복교회 결석보고서 — Google Apps Script 웹앱
 *
 * 구성
 *  - 이 스크립트가 붙어 있는 구글 시트의 "기록" 탭: 제출 기록(주일, 부서, 파일 이름, 제출 시각 …)
 *  - 구글 드라이브 폴더: 실제 한글 파일 ("결석보고서" > "2026" > "1213" > "영아부 20261213.hwp")
 *
 * 관리자 비밀번호: 시트 메뉴 [결석보고서] > [관리자 비밀번호 설정] (저장소에는 적지 않아요)
 */

// ===== 설정 =====
var APP_TITLE = '영복교회 결석보고서';
var DEPTS = ['영아부', '유치부', '유초등부', '청소년부', '청년1부', '청년2부'];
var TZ = 'Asia/Seoul';
var SHEET_NAME = '기록';
var ROOT_FOLDER_NAME = '결석보고서';
var OLD_ROOT_FOLDER_NAME = '영복교회 결석보고서'; // 예전 이름(자동으로 새 이름으로 바꿈)
var MAX_FILE_MB = 20;
var ADMIN_SESSION_SECONDS = 6 * 60 * 60; // 관리자 모드 유지 시간: 6시간
// 기본 관리자 비밀번호를 암호화한 값. 시트 메뉴에서 새 비밀번호를 정하면 그것이 우선합니다.
var DEFAULT_ADMIN_HASH = ''; // 실제 값은 저장소에 적지 않아요 (Apps Script 에 붙여 넣은 파일에만 있음)

// 기록 시트의 열 순서
var COL = { YMD: 0, DEPT: 1, SAVED: 2, ORIG: 3, AT: 4, AT_TEXT: 5, FILE_ID: 6 };
var HEADER = ['주일', '부서', '저장된 파일 이름', '올린 원래 이름', '제출 시각', '제출 시각(표시용)', '파일 ID'];

// ===== 웹앱 =====
function doGet() {
  var t = HtmlService.createTemplateFromFile('Index');
  var boot = bootData_();
  t.boot = JSON.stringify(boot).replace(/</g, '\\u003c');
  return t.evaluate()
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function bootData_() {
  var now = currentWeek_();
  var years = yearsWithData_();
  if (years.indexOf(now.year) < 0) years.push(now.year);
  years.sort();
  return {
    depts: DEPTS,
    today: now,
    years: years,
    records: recordsForYear_(now.year),
    maxFileMb: MAX_FILE_MB,
    appUrl: ScriptApp.getService().getUrl() || ''
  };
}

/** 한 해의 제출 기록 */
function getYear(year) {
  year = Number(year);
  if (!(year >= 2000 && year <= 2100)) throw new Error('연도가 올바르지 않습니다.');
  return { year: year, records: recordsForYear_(year) };
}

/** 파일 올리기: payload = { ymd, dept, name, data(base64) } */
function upload(payload) {
  var ymd = String(payload && payload.ymd || '');
  var dept = String(payload && payload.dept || '');
  var origName = String(payload && payload.name || '').slice(0, 200);
  if (DEPTS.indexOf(dept) < 0) throw new Error('부서를 다시 선택해 주세요.');
  checkSunday_(ymd);
  var ext = (origName.match(/\.([A-Za-z0-9]+)$/) || [])[1];
  ext = ext ? ext.toLowerCase() : '';
  if (ext !== 'hwp' && ext !== 'hwpx') throw new Error('한글 파일(.hwp, .hwpx)만 올릴 수 있습니다.');
  var bytes = Utilities.base64Decode(String(payload.data || ''));
  if (!bytes.length) throw new Error('빈 파일입니다.');
  if (bytes.length > MAX_FILE_MB * 1024 * 1024) throw new Error(MAX_FILE_MB + 'MB보다 큰 파일은 올릴 수 없습니다.');

  var savedName = dept + ' ' + ymd + '.' + ext; // 예: 영아부 20261213.hwp
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var sheet = sheet_();
    var rowIndex = findRow_(sheet, ymd, dept);
    var folder = weekFolder_(ymd);

    // 같은 부서가 다시 올리면 이전 파일은 휴지통으로
    if (rowIndex > 0) {
      var oldId = String(sheet.getRange(rowIndex, COL.FILE_ID + 1).getValue() || '');
      if (oldId) {
        try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e) { /* 이미 지워진 경우 */ }
      }
    }
    var mime = ext === 'hwpx' ? 'application/hwp+zip' : 'application/x-hwp';
    var file = folder.createFile(Utilities.newBlob(bytes, mime, savedName));
    file.setDescription('올린 원래 이름: ' + origName);

    var at = new Date();
    var atText = timeText_(at);
    var row = [ymd, dept, savedName, origName, at, atText, file.getId()];
    if (rowIndex > 0) {
      sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
    } else {
      sheet.appendRow(row);
    }
    return toRecord_(row);
  } finally {
    lock.releaseLock();
  }
}

/** 미리보기용 파일 내용 (누구나 — 화면에서만 보여 줌) */
function getPreview(ymd, dept) {
  var rec = findRecord_(String(ymd), String(dept));
  if (!rec) throw new Error('파일을 찾을 수 없습니다.');
  var file = DriveApp.getFileById(rec.fileId);
  return { name: rec.saved, data: Utilities.base64Encode(file.getBlob().getBytes()) };
}

// ===== 관리자 =====
function adminLogin(password) {
  var props = PropertiesService.getScriptProperties();
  var saved = props.getProperty('ADMIN_PASSWORD_HASH') || DEFAULT_ADMIN_HASH;
  if (hash_(String(password || '')) !== saved) {
    Utilities.sleep(800);
    throw new Error('비밀번호가 맞지 않습니다.');
  }
  var token = Utilities.getUuid();
  CacheService.getScriptCache().put('admin:' + token, '1', ADMIN_SESSION_SECONDS);
  return token;
}

function adminLogout(token) {
  CacheService.getScriptCache().remove('admin:' + String(token || ''));
  return true;
}

function adminCheck(token) {
  return CacheService.getScriptCache().get('admin:' + String(token || '')) === '1';
}

/** 부서 파일 하나 내려받기 */
function adminDownload(token, ymd, dept) {
  requireAdmin_(token);
  var rec = findRecord_(String(ymd), String(dept));
  if (!rec) throw new Error('파일을 찾을 수 없습니다.');
  var blob = DriveApp.getFileById(rec.fileId).getBlob();
  return { name: rec.saved, data: Utilities.base64Encode(blob.getBytes()) };
}

/** 한 주의 파일 전부 (화면에서 ZIP으로 묶음) */
function adminWeekFiles(token, ymd) {
  requireAdmin_(token);
  ymd = String(ymd);
  var out = [];
  recordsForYear_(Number(ymd.slice(0, 4))).forEach(function (rec) {
    if (rec.ymd !== ymd) return;
    try {
      var blob = DriveApp.getFileById(rec.fileId).getBlob();
      out.push({ name: rec.saved, data: Utilities.base64Encode(blob.getBytes()) });
    } catch (e) { /* 지워진 파일은 건너뜀 */ }
  });
  return out;
}

/** 드라이브 폴더 주소 */
function adminFolderUrl(token, ymd) {
  requireAdmin_(token);
  return ymd ? weekFolder_(String(ymd)).getUrl() : rootFolder_().getUrl();
}

function requireAdmin_(token) {
  if (!adminCheck(token)) throw new Error('관리자 모드가 끝났습니다. 다시 들어가 주세요.');
}

// ===== 구글 시트 메뉴 =====
function onOpen() {
  SpreadsheetApp.getUi().createMenu('결석보고서')
    .addItem('관리자 비밀번호 설정', 'menuSetPassword')
    .addItem('저장 폴더 열기', 'menuOpenFolder')
    .addItem('저장 폴더 바꾸기 (폴더 주소 붙여넣기)', 'menuSetFolder')
    .addItem('폴더 이름 정리하기 (20261213 → 1213)', 'menuTidyFolders')
    .addToUi();
}

function menuSetPassword() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('관리자 비밀번호 설정', '관리자 모드에 들어갈 때 쓸 비밀번호를 입력하세요 (4자 이상).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var pw = r.getResponseText();
  if (!pw || pw.length < 4) { ui.alert('4자 이상으로 정해 주세요.'); return; }
  PropertiesService.getScriptProperties().setProperty('ADMIN_PASSWORD_HASH', hash_(pw));
  sheet_();
  rootFolder_();
  ui.alert('관리자 비밀번호를 저장했습니다.');
}

function menuOpenFolder() {
  var url = rootFolder_().getUrl();
  var html = HtmlService.createHtmlOutput('<p style="font-family:sans-serif">저장 폴더: <a href="' + url + '" target="_blank">열기</a></p>').setWidth(320).setHeight(80);
  SpreadsheetApp.getUi().showModalDialog(html, '저장 폴더');
}

/** 예전 방식 폴더(20261213)를 새 방식(1213)으로 한 번에 정리 */
function menuTidyFolders() {
  var root = rootFolder_();
  var changed = 0;
  var years = root.getFolders();
  while (years.hasNext()) {
    var year = years.next();
    if (!/^\d{4}$/.test(year.getName())) continue;
    var weeks = year.getFolders();
    while (weeks.hasNext()) {
      var wk = weeks.next();
      var name = wk.getName();
      if (/^\d{8}$/.test(name) && name.slice(0, 4) === year.getName()) {
        mergeInto_(year, wk, name.slice(4));
        changed++;
      }
    }
  }
  SpreadsheetApp.getUi().alert('"' + root.getName() + '" 폴더를 정리했습니다. 바꾼 주일 폴더: ' + changed + '개');
}

/** 예전 주일 폴더를 새 이름으로: 새 이름 폴더가 이미 있으면 파일을 옮기고 예전 폴더는 휴지통으로 */
function mergeInto_(year, oldFolder, newName) {
  var it = year.getFoldersByName(newName);
  if (!it.hasNext()) { oldFolder.setName(newName); return oldFolder; }
  var target = it.next();
  var files = oldFolder.getFiles();
  while (files.hasNext()) files.next().moveTo(target);
  oldFolder.setTrashed(true);
  return target;
}

function menuSetFolder() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('저장 폴더 바꾸기', '이미 쓰고 계신 구글 드라이브 공유폴더의 주소를 붙여 넣으세요.\n(앞으로 올라오는 파일이 이 폴더 안에 연도별·주일별로 저장됩니다.)', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var m = r.getResponseText().match(/[-\w]{25,}/);
  if (!m) { ui.alert('폴더 주소를 확인해 주세요.'); return; }
  try {
    var f = DriveApp.getFolderById(m[0]);
    PropertiesService.getScriptProperties().setProperty('ROOT_FOLDER_ID', f.getId());
    ui.alert('"' + f.getName() + '" 폴더로 바꿨습니다.');
  } catch (e) {
    ui.alert('이 폴더를 열 수 없습니다. 주소와 권한을 확인해 주세요.');
  }
}

// ===== 내부 도우미 =====
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADER.length).setValues([HEADER]).setFontWeight('bold');
    sh.getRange('A:A').setNumberFormat('@');
    sh.setFrozenRows(1);
  }
  return sh;
}

function allRows_() {
  var sh = sheet_();
  var n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, HEADER.length).getValues();
}

function toRecord_(r) {
  return {
    ymd: String(r[COL.YMD]),
    dept: String(r[COL.DEPT]),
    saved: String(r[COL.SAVED]),
    orig: String(r[COL.ORIG]),
    at: String(r[COL.AT_TEXT]),
    fileId: String(r[COL.FILE_ID])
  };
}

function recordsForYear_(year) {
  var y = String(year);
  return allRows_().filter(function (r) {
    return String(r[COL.YMD]).slice(0, 4) === y && r[COL.FILE_ID];
  }).map(toRecord_);
}

function yearsWithData_() {
  var seen = {};
  allRows_().forEach(function (r) { var y = Number(String(r[COL.YMD]).slice(0, 4)); if (y) seen[y] = true; });
  return Object.keys(seen).map(Number);
}

function findRow_(sheet, ymd, dept) {
  var n = sheet.getLastRow();
  if (n < 2) return -1;
  var vals = sheet.getRange(2, 1, n - 1, 2).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]) === ymd && String(vals[i][1]) === dept) return i + 2;
  }
  return -1;
}

function findRecord_(ymd, dept) {
  var rows = allRows_();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][COL.YMD]) === ymd && String(rows[i][COL.DEPT]) === dept && rows[i][COL.FILE_ID]) return toRecord_(rows[i]);
  }
  return null;
}

function rootFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('ROOT_FOLDER_ID');
  if (id) {
    try {
      var root = DriveApp.getFolderById(id);
      if (!root.isTrashed()) {
        if (root.getName() === OLD_ROOT_FOLDER_NAME) root.setName(ROOT_FOLDER_NAME);
        return root;
      }
    } catch (e) { /* 폴더가 지워졌으면 새로 만듦 */ }
  }
  var f = DriveApp.createFolder(ROOT_FOLDER_NAME);
  props.setProperty('ROOT_FOLDER_ID', f.getId());
  return f;
}

function childFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/** 주일 폴더: 결석보고서 > 2026 > 1213 */
function weekFolder_(ymd) {
  var year = childFolder_(rootFolder_(), ymd.slice(0, 4));
  var name = ymd.slice(4);
  var old = year.getFoldersByName(ymd); // 예전 방식(20261213) 폴더가 있으면 새 이름으로 정리
  if (old.hasNext()) return mergeInto_(year, old.next(), name);
  return childFolder_(year, name);
}

/** 오늘(한국 시간) 기준 가장 최근 주일 */
function currentWeek_() {
  var now = new Date();
  var p = Utilities.formatDate(now, TZ, 'yyyy-M-d').split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  var y = d.getUTCFullYear();
  var start = Date.UTC(y, 0, firstSunday_(y));
  var week = Math.round((d.getTime() - start) / 86400000 / 7) + 1;
  return { year: y, week: week, ymd: ymdOf_(d) };
}

function firstSunday_(y) {
  var dow = new Date(Date.UTC(y, 0, 1)).getUTCDay();
  return 1 + ((7 - dow) % 7);
}

function ymdOf_(d) {
  var m = d.getUTCMonth() + 1, day = d.getUTCDate();
  return d.getUTCFullYear() + (m < 10 ? '0' : '') + m + (day < 10 ? '0' : '') + day;
}

function checkSunday_(ymd) {
  if (!/^\d{8}$/.test(ymd)) throw new Error('날짜가 올바르지 않습니다.');
  var d = new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8))));
  if (ymdOf_(d) !== ymd || d.getUTCDay() !== 0) throw new Error('주일 날짜가 아닙니다.');
  if (ymd > currentWeek_().ymd) throw new Error('아직 오지 않은 주일에는 올릴 수 없습니다.');
}

function timeText_(at) {
  var days = ['주일', '월', '화', '수', '목', '금', '토'];
  var u = Number(Utilities.formatDate(at, TZ, 'u')) % 7; // 1=월 … 7=일 → 0=일
  return Utilities.formatDate(at, TZ, 'M/d') + '(' + days[u] + ') ' + Utilities.formatDate(at, TZ, 'HH:mm') + ' 제출';
}

function hash_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'yeongbok:' + s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
