/**
 * ============================================================================
 * Семейный Бюджет KZ — Бэкенд Google Apps Script (API + WhatsApp CallMeBot)
 * ============================================================================
 * 1. База данных: Google Таблица (листы Transactions, Members, Settings)
 * 2. Авторизация (без Telegram):
 *    - Персональная ссылка-приглашение (у каждого участника свой 32-симв. токен)
 *    - Вход по номеру телефона + 4-значному PIN-коду (salted SHA-256 + защита от перебора)
 * 3. Еженедельная сводка в WhatsApp:
 *    - Автоматический триггер (по умолчанию воскресенье 20:00, UTC+5 Asia/Almaty)
 *    - Бесплатная отправка через шлюз CallMeBot прямо из Google Apps Script
 */

const TZ = 'Asia/Almaty';

const SHEET_NAMES = {
  TRANSACTIONS: 'Transactions',
  MEMBERS: 'Members',
  SETTINGS: 'Settings',
};

const TX_HEADERS = [
  'id',
  'type',
  'date',
  'category',
  'amount',
  'memberId',
  'title',
  'vendor',
  'comment',
  'receiptUrl',
  'createdBy',
  'createdAt',
];

const MEMBER_HEADERS = [
  'id',
  'name',
  'role',
  'phone',
  'pinHash',
  'accessToken',
  'color',
  'callmebotKey',
  'whatsappDigest',
  'active',
];

const SETTINGS_HEADERS = ['key', 'value', 'description'];

const EXPENSE_CATEGORY_LABELS = {
  groceries: '🛒 Продукты',
  cafe: '🍽 Кафе / Доставка',
  home: '🏠 Дом / Коммуналка',
  transport: '🚗 Транспорт / Авто',
  health: '💊 Здоровье / Аптека',
  kids: '👶 Дети / Учёба',
  clothes: '👕 Одежда / Обувь',
  loans: '💳 Кредиты / Рассрочка',
  telecom: '📱 Связь / Подписки',
  leisure: '✨ Отдых / Досуг',
  gifts: '🎁 Подарки / Помощь',
  other_exp: '📦 Прочее',
};

const INCOME_CATEGORY_LABELS = {
  salary: '💼 Зарплата',
  bonus: '🏆 Премия / Аванс',
  business: '📈 Бизнес / Подработка',
  cashback: '💰 Кэшбэк / Проценты',
  gift_inc: '🎁 Подарок / Возврат',
  other_inc: '💵 Прочий доход',
};

const VALID_DIGEST_DAYS = ['FRIDAY', 'SATURDAY', 'SUNDAY', 'MONDAY'];

function getWeekDayEnum_(dayName) {
  const map = {
    FRIDAY: ScriptApp.WeekDay.FRIDAY,
    SATURDAY: ScriptApp.WeekDay.SATURDAY,
    SUNDAY: ScriptApp.WeekDay.SUNDAY,
    MONDAY: ScriptApp.WeekDay.MONDAY,
  };
  return map[dayName] || ScriptApp.WeekDay.SUNDAY;
}

// ============================================================================
// 1. ПЕРВИЧНАЯ НАСТРОЙКА (ЗАПУСКАЕТСЯ ВРУЧНУЮ В РЕДАКТОРЕ APPS SCRIPT)
// ============================================================================

/**
 * Шаг 1 (опционально): Сохраните URL вашего GitHub Pages и этого Apps Script.
 * Эти же URL можно указать в «Настройки проекта -> Свойства скрипта».
 */
function saveConfig() {
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    WEBAPP_URL: 'https://batik97.github.io/family-budget-kz/',
    GAS_WEBAPP_URL: 'https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec',
  });
  Logger.log('Свойства скрипта сохранены. Проверьте WEBAPP_URL и GAS_WEBAPP_URL.');
}

/**
 * Шаг 2: Создаёт и оформляет 3 листа (Transactions, Members, Settings).
 * Безопасна для повторного запуска — существующие данные не перезаписывает.
 * После запуска создаются 2 участника с уникальными токенами и стартовыми PIN:
 *   Участник 1 (admin):  PIN 1111
 *   Участник 2 (member): PIN 2222
 * Сразу смените имена, номера телефонов и PIN-коды в приложении на вкладке «Семья»!
 */
function initSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1) Transactions
  const txSheet = getOrCreateSheet_(ss, SHEET_NAMES.TRANSACTIONS, TX_HEADERS);
  txSheet.getRange('C:C').setNumberFormat('@');
  txSheet.getRange('L:L').setNumberFormat('@');

  // 2) Members
  const memSheet = getOrCreateSheet_(ss, SHEET_NAMES.MEMBERS, MEMBER_HEADERS);
  memSheet.getRange('D:F').setNumberFormat('@');
  memSheet.getRange('H:H').setNumberFormat('@');

  if (memSheet.getLastRow() <= 1) {
    const token1 = generateToken_();
    const token2 = generateToken_();
    const defaultMembers = [
      ['member1', 'Муж', 'admin', '', hashPin_('1111'), token1, '#38bdf8', '', true, true],
      ['member2', 'Жена', 'member', '', hashPin_('2222'), token2, '#f472b6', '', true, true],
    ];
    memSheet.getRange(2, 1, defaultMembers.length, MEMBER_HEADERS.length).setValues(defaultMembers);
    Logger.log('Созданы 2 участника по умолчанию. Стартовые PIN: Муж = 1111, Жена = 2222.');
  }

  // 3) Settings
  const setSheet = getOrCreateSheet_(ss, SHEET_NAMES.SETTINGS, SETTINGS_HEADERS);
  setSheet.getRange('B:B').setNumberFormat('@');
  if (setSheet.getLastRow() <= 1) {
    const props = PropertiesService.getScriptProperties();
    const webAppUrl = (props.getProperty('WEBAPP_URL') || 'https://batik97.github.io/family-budget-kz/').trim();
    const defaultSettings = [
      ['familyName', 'Семейный бюджет', 'Название семьи в шапке приложения'],
      ['currency', 'KZT', 'Код валюты'],
      ['currencySymbol', '₸', 'Символ валюты'],
      ['timezone', TZ, 'Часовой пояс Казахстана (UTC+5)'],
      ['digestEnabled', 'true', 'Отправлять еженедельную сводку в WhatsApp через CallMeBot (true/false)'],
      ['digestDay', 'SUNDAY', 'День недели сводки (FRIDAY / SATURDAY / SUNDAY / MONDAY)'],
      ['digestHour', '20', 'Час отправки сводки (0..23, UTC+5)'],
      ['webAppUrl', webAppUrl, 'URL приложения на GitHub Pages (для формирования ссылок-приглашений)'],
    ];
    setSheet.getRange(2, 1, defaultSettings.length, SETTINGS_HEADERS.length).setValues(defaultSettings);
  }

  Logger.log('Таблица «Семейный Бюджет KZ» успешно инициализирована.');
  printInviteLinks();
}

/**
 * Выводит в журнал Apps Script готовые персональные ссылки для входа обоих участников.
 * Скопируйте свою ссылку в Safari/Chrome, а вторую отправьте супруге в WhatsApp.
 */
function printInviteLinks() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const settings = readSettings_(ss);
  const props = PropertiesService.getScriptProperties();
  const webUrl = (settings.webAppUrl || props.getProperty('WEBAPP_URL') || '').trim();
  const gasUrl = (props.getProperty('GAS_WEBAPP_URL') || '').trim();
  const members = readMembersRaw_(ss);

  if (!webUrl || webUrl.indexOf('YOUR_GITHUB_USER') !== -1) {
    Logger.log('⚠️ Укажите WEBAPP_URL в Свойствах скрипта (или в листе Settings -> webAppUrl), чтобы увидеть полные ссылки.');
  }
  if (!gasUrl || gasUrl.indexOf('YOUR_DEPLOY_ID') !== -1) {
    Logger.log('⚠️ Укажите GAS_WEBAPP_URL (ссылку .../exec после развёртывания) в Свойствах скрипта.');
  }

  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    const compactLink = buildInviteUrl_(
      webUrl || 'https://batik97.github.io/family-budget-kz/',
      gasUrl || 'YOUR_GAS_EXEC_URL',
      m.accessToken
    );
    const shortLink =
      (webUrl || 'https://batik97.github.io/family-budget-kz/').replace(/\?.*$/, '') +
      '?t=' +
      encodeURIComponent(m.accessToken);
    Logger.log(
      '[' +
        m.id +
        '] ' +
        m.name +
        ' (' +
        m.role +
        '):\n' +
        'Универсальная: ' +
        compactLink +
        '\nКороткая (если задана VITE_API_URL на GitHub): ' +
        shortLink
    );
  }
}

/**
 * Шаг 3: Создаёт (или обновляет) автоматический еженедельный триггер сводки в WhatsApp.
 */
function setupWeeklyDigest() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const settings = readSettings_(ss);
  syncWeeklyDigestTrigger_(settings);
  Logger.log(
    'Триггер еженедельной сводки настроен: enabled=' +
      settings.digestEnabled +
      ', day=' +
      settings.digestDay +
      ', hour=' +
      settings.digestHour +
      ':00 (' +
      TZ +
      ')'
  );
}

// ============================================================================
// 2. HTTP-ОБРАБОТЧИКИ (PWA REST-LIKE API)
// ============================================================================

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'FamilyBudgetKZ',
    timezone: TZ,
    timestamp: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = String(payload.action || '');
    const data = payload.data || {};

    // A) Авторизация по номеру телефона + PIN-коду (без токена)
    if (action === 'loginWithPin') {
      const loginResult = handleLoginWithPin_(data.phone, data.pin);
      if (!loginResult.ok) {
        return jsonResponse_({ ok: false, error: loginResult.error, code: 403 });
      }
      return jsonResponse_({ ok: true, data: loginResult.data });
    }

    // B) Все остальные действия требуют персональный accessToken участника
    const auth = verifyMemberToken_(payload.token || '');
    if (!auth.ok) {
      return jsonResponse_({ ok: false, error: auth.error, code: 403 });
    }

    const isWriteAction = action !== 'getState';
    const lock = isWriteAction ? LockService.getScriptLock() : null;
    if (lock) {
      lock.waitLock(15000);
    }

    let result;
    try {
      switch (action) {
        case 'getState':
          result = getFullState_(auth.member);
          break;
        case 'addTransaction':
          result = addTransaction_(data, auth.member);
          break;
        case 'updateTransaction':
          result = updateTransaction_(data, auth.member);
          break;
        case 'deleteTransaction':
          result = deleteTransaction_(data.id, auth.member);
          break;
        case 'updateMember':
          result = updateMember_(data, auth.member);
          break;
        case 'rotateMemberToken':
          result = rotateMemberToken_(data.memberId, auth.member);
          break;
        case 'saveSettings':
          result = saveSettings_(data, auth.member);
          break;
        case 'testWhatsAppDigest':
          result = sendWeeklyWhatsAppDigest(true);
          break;
        default:
          return jsonResponse_({ ok: false, error: 'Неизвестное действие: ' + action, code: 400 });
      }
    } finally {
      if (lock) lock.releaseLock();
    }

    return jsonResponse_({ ok: true, data: result });
  } catch (err) {
    Logger.log('doPost error: ' + err + '\n' + (err && err.stack ? err.stack : ''));
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
      code: 500,
    });
  }
}

// ============================================================================
// 3. АВТОРИЗАЦИЯ: ТОКЕН ПРИГЛАШЕНИЯ + ВХОД ПО ТЕЛЕФОНУ И PIN
// ============================================================================

function verifyMemberToken_(providedToken) {
  const token = String(providedToken || '').trim();
  if (token.length < 16) {
    return { ok: false, error: 'Сессия не найдена. Войдите по ссылке из WhatsApp или по телефону и PIN.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const members = readMembersRaw_(ss);

  for (let i = 0; i < members.length; i++) {
    const m = members[i];
    if (!m.active || !m.accessToken) continue;
    if (constantTimeEqual_(m.accessToken, token)) {
      return { ok: true, member: m };
    }
  }

  return { ok: false, error: 'Недействительная или устаревшая ссылка доступа. Попросите новую ссылку или войдите по PIN.' };
}

function handleLoginWithPin_(rawPhone, rawPin) {
  const phone = normalizePhone_(rawPhone);
  const pin = String(rawPin || '').trim();

  if (!phone || phone.length < 10) {
    return { ok: false, error: 'Введите корректный номер телефона (например, +7 700 123 45 67)' };
  }
  if (!/^\d{4,6}$/.test(pin)) {
    return { ok: false, error: 'PIN-код должен состоять из 4–6 цифр' };
  }

  // Защита от перебора: не более 5 неудачных попыток за 15 минут
  const cache = CacheService.getScriptCache();
  const rateKey = 'pin_fail_' + phone;
  const failCount = Number(cache.get(rateKey) || '0');
  if (failCount >= 5) {
    return { ok: false, error: 'Слишком много неверных попыток. Повторите через 15 минут или войдите по ссылке.' };
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const members = readMembersRaw_(ss);

  let matched = null;
  for (let i = 0; i < members.length; i++) {
    if (members[i].active && normalizePhone_(members[i].phone) === phone) {
      matched = members[i];
      break;
    }
  }

  if (!matched || !matched.pinHash || !verifyPinHash_(pin, matched.pinHash)) {
    cache.put(rateKey, String(failCount + 1), 900); // 15 минут
    return { ok: false, error: 'Неверный номер телефона или PIN-код' };
  }

  cache.remove(rateKey);
  return {
    ok: true,
    data: {
      token: matched.accessToken,
      state: getFullState_(matched),
    },
  };
}

function generateToken_() {
  return (Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '')).slice(0, 32);
}

function hashPin_(pin) {
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + String(pin));
  return salt + ':' + bytesToHex_(digest);
}

function verifyPinHash_(pin, storedHash) {
  const raw = String(storedHash || '').trim();
  const sep = raw.indexOf(':');
  if (sep === -1) return false;
  const salt = raw.slice(0, sep);
  const expectedHex = raw.slice(sep + 1);
  if (!salt || !expectedHex) return false;
  const calcHex = bytesToHex_(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + String(pin))
  );
  return constantTimeEqual_(expectedHex, calcHex);
}

function constantTimeEqual_(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function bytesToHex_(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]).toString(16);
    out += b.length === 1 ? '0' + b : b;
  }
  return out;
}

function normalizePhone_(raw) {
  let digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  // Казахстан / РФ: 87001234567 -> 77001234567, 7001234567 -> 77001234567
  if (digits.length === 11 && digits.charAt(0) === '8') {
    digits = '7' + digits.slice(1);
  } else if (digits.length === 10 && digits.charAt(0) === '7') {
    digits = '7' + digits;
  }
  return digits;
}

// ============================================================================
// 4. CRUD-ОПЕРАЦИИ С GOOGLE ТАБЛИЦЕЙ
// ============================================================================

function getFullState_(authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);

  const rawMembers = readMembersRaw_(ss);
  const isAdmin = authMember.role === 'admin';
  const safeMembers = rawMembers.map(function (m) {
    const includeToken = isAdmin || m.id === authMember.id;
    return {
      id: m.id,
      name: m.name,
      role: m.role,
      phone: m.phone,
      color: m.color,
      hasPin: Boolean(m.pinHash),
      accessToken: includeToken ? m.accessToken : undefined,
      callmebotKey: includeToken ? m.callmebotKey : '',
      whatsappDigest: m.whatsappDigest,
      active: m.active,
    };
  });

  return {
    currentMemberId: authMember.id,
    members: safeMembers,
    transactions: readTransactions_(ss),
    settings: readSettings_(ss),
    serverTime: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ss'+05:00'"),
  };
}

function readTransactions_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const list = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0]) continue;
    const type = String(r[1]) === 'income' ? 'income' : 'expense';
    const memberId = String(r[5]) === 'member2' ? 'member2' : 'member1';
    const createdBy = String(r[10]) === 'member2' ? 'member2' : 'member1';
    list.push({
      id: String(r[0]),
      type: type,
      date: normalizeDateCell_(r[2]),
      category: String(r[3] || (type === 'income' ? 'other_inc' : 'other_exp')),
      amount: toNum_(r[4]),
      memberId: memberId,
      title: String(r[6] || ''),
      vendor: String(r[7] || ''),
      comment: String(r[8] || ''),
      receiptUrl: String(r[9] || ''),
      createdBy: createdBy,
      createdAt: String(r[11] || ''),
    });
  }

  // Новые сверху
  list.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  return list;
}

function addTransaction_(item, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);

  const amount = toNum_(item.amount);
  if (amount <= 0) {
    throw new Error('Сумма операции должна быть больше 0 ₸');
  }

  const type = String(item.type) === 'income' ? 'income' : 'expense';
  const id = item.id ? String(item.id) : 'tx_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  const dateStr = normalizeDateCell_(item.date) || formatDateISO_(new Date());
  const category = String(item.category || (type === 'income' ? 'salary' : 'groceries'));
  const memberId = String(item.memberId) === 'member2' ? 'member2' : String(item.memberId) === 'member1' ? 'member1' : authMember.id;
  const createdAt = new Date().toISOString();

  const row = [
    id,
    type,
    dateStr,
    category,
    round2_(amount),
    memberId,
    String(item.title || '').trim(),
    String(item.vendor || '').trim(),
    String(item.comment || '').trim(),
    String(item.receiptUrl || '').trim(),
    authMember.id,
    createdAt,
  ];

  sheet.appendRow(row);
  const lastRow = sheet.getLastRow();
  sheet.getRange(lastRow, 3).setNumberFormat('@');
  sheet.getRange(lastRow, 12).setNumberFormat('@');

  return getFullState_(authMember);
}

function updateTransaction_(item, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const targetId = String(item.id || '');
  if (!targetId) throw new Error('Не указан ID операции');

  const values = sheet.getDataRange().getValues();
  let rowIndex = -1;
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      rowIndex = i + 1;
      break;
    }
  }
  if (rowIndex === -1) throw new Error('Операция не найдена');

  const amount = toNum_(item.amount);
  if (amount <= 0) throw new Error('Сумма операции должна быть больше 0 ₸');

  const existing = values[rowIndex - 1];
  const type = String(item.type) === 'income' ? 'income' : 'expense';
  const category = String(item.category || existing[3] || (type === 'income' ? 'other_inc' : 'other_exp'));
  const memberId = String(item.memberId) === 'member2' ? 'member2' : 'member1';

  const updatedRow = [
    targetId,
    type,
    normalizeDateCell_(item.date) || normalizeDateCell_(existing[2]),
    category,
    round2_(amount),
    memberId,
    String(item.title || '').trim(),
    String(item.vendor || '').trim(),
    String(item.comment || '').trim(),
    String(item.receiptUrl || '').trim(),
    String(existing[10] || authMember.id),
    String(existing[11] || new Date().toISOString()),
  ];

  sheet.getRange(rowIndex, 1, 1, TX_HEADERS.length).setValues([updatedRow]);
  sheet.getRange(rowIndex, 3).setNumberFormat('@');
  sheet.getRange(rowIndex, 12).setNumberFormat('@');

  return getFullState_(authMember);
}

function deleteTransaction_(id, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.TRANSACTIONS);
  const targetId = String(id || '');
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      sheet.deleteRow(i + 1);
      return getFullState_(authMember);
    }
  }
  throw new Error('Операция для удаления не найдена');
}

function readMembersRaw_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const list = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!r[0]) continue;
    list.push({
      rowIndex: i + 1,
      id: String(r[0]) === 'member2' ? 'member2' : 'member1',
      name: String(r[1] || (r[0] === 'member2' ? 'Участник 2' : 'Участник 1')),
      role: String(r[2]) === 'admin' ? 'admin' : 'member',
      phone: normalizePhone_(r[3]),
      pinHash: String(r[4] || ''),
      accessToken: String(r[5] || ''),
      color: String(r[6] || (r[0] === 'member2' ? '#f472b6' : '#38bdf8')),
      callmebotKey: String(r[7] || '').trim(),
      whatsappDigest: toBool_(r[8]),
      active: typeof r[9] === 'undefined' || r[9] === '' ? true : toBool_(r[9]),
    });
  }
  return list;
}

function updateMember_(payload, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  const targetId = String(payload.id || authMember.id);

  if (authMember.role !== 'admin' && targetId !== authMember.id) {
    throw new Error('Изменять профиль второго участника может только администратор семьи');
  }

  const members = readMembersRaw_(ss);
  let target = null;
  for (let i = 0; i < members.length; i++) {
    if (members[i].id === targetId) {
      target = members[i];
      break;
    }
  }
  if (!target) throw new Error('Участник не найден');

  const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 32) : target.name;
  const phone = typeof payload.phone !== 'undefined' ? normalizePhone_(payload.phone) : target.phone;
  const color = typeof payload.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(payload.color.trim())
    ? payload.color.trim()
    : target.color;
  const callmebotKey = typeof payload.callmebotKey !== 'undefined'
    ? String(payload.callmebotKey || '').trim()
    : target.callmebotKey;
  const whatsappDigest = typeof payload.whatsappDigest !== 'undefined'
    ? toBool_(payload.whatsappDigest)
    : target.whatsappDigest;

  let pinHash = target.pinHash;
  if (typeof payload.newPin === 'string' && payload.newPin.trim() !== '') {
    const cleanPin = payload.newPin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      throw new Error('PIN-код должен состоять из 4–6 цифр');
    }
    pinHash = hashPin_(cleanPin);
  }

  // Проверяем, чтобы у двух участников не совпал один и тот же номер телефона
  if (phone) {
    for (let i = 0; i < members.length; i++) {
      if (members[i].id !== target.id && members[i].phone && members[i].phone === phone) {
        throw new Error('Этот номер телефона уже привязан ко второму участнику');
      }
    }
  }

  const updatedRow = [
    target.id,
    name,
    target.role,
    phone,
    pinHash,
    target.accessToken || generateToken_(),
    color,
    callmebotKey,
    whatsappDigest,
    target.active,
  ];

  sheet.getRange(target.rowIndex, 1, 1, MEMBER_HEADERS.length).setValues([updatedRow]);
  sheet.getRange(target.rowIndex, 4, 1, 3).setNumberFormat('@');
  sheet.getRange(target.rowIndex, 8).setNumberFormat('@');

  return getFullState_(authMember);
}

function rotateMemberToken_(targetIdRaw, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.MEMBERS);
  const targetId = String(targetIdRaw || authMember.id);

  if (authMember.role !== 'admin' && targetId !== authMember.id) {
    throw new Error('Обновлять ссылку второго участника может только администратор семьи');
  }

  const members = readMembersRaw_(ss);
  let target = null;
  for (let i = 0; i < members.length; i++) {
    if (members[i].id === targetId) {
      target = members[i];
      break;
    }
  }
  if (!target) throw new Error('Участник не найден');

  const newToken = generateToken_();
  sheet.getRange(target.rowIndex, 6).setNumberFormat('@').setValue(newToken);

  const refreshedAuth = target.id === authMember.id
    ? Object.assign({}, authMember, { accessToken: newToken })
    : authMember;

  return {
    rotatedMemberId: target.id,
    newToken: newToken,
    state: getFullState_(refreshedAuth),
  };
}

function readSettings_(ss) {
  const sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  const values = sheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0] || '').trim();
    if (key) map[key] = String(values[i][1] !== undefined ? values[i][1] : '');
  }

  const props = PropertiesService.getScriptProperties();
  const fallbackWebUrl = (props.getProperty('WEBAPP_URL') || '').trim();
  const rawDay = String(map.digestDay || 'SUNDAY').toUpperCase();
  const digestDay = VALID_DIGEST_DAYS.indexOf(rawDay) !== -1 ? rawDay : 'SUNDAY';
  const rawHour = Math.round(toNum_(map.digestHour));
  const digestHour = rawHour >= 0 && rawHour <= 23 ? rawHour : 20;

  return {
    familyName: map.familyName || 'Семейный бюджет',
    currency: map.currency || 'KZT',
    currencySymbol: map.currencySymbol || '₸',
    timezone: map.timezone || TZ,
    digestEnabled: map.digestEnabled ? toBool_(map.digestEnabled) : true,
    digestDay: digestDay,
    digestHour: digestHour,
    webAppUrl: (map.webAppUrl || fallbackWebUrl || '').trim(),
  };
}

function saveSettings_(patch, authMember) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const sheet = ss.getSheetByName(SHEET_NAMES.SETTINGS);
  const values = sheet.getDataRange().getValues();

  const rowMap = {};
  for (let i = 1; i < values.length; i++) {
    const k = String(values[i][0] || '').trim();
    if (k) rowMap[k] = i + 1;
  }

  const allowedKeys = ['familyName', 'digestEnabled', 'digestDay', 'digestHour', 'webAppUrl'];
  let scheduleChanged = false;

  for (let i = 0; i < allowedKeys.length; i++) {
    const key = allowedKeys[i];
    if (typeof patch[key] === 'undefined') continue;

    let val = String(patch[key]).trim();
    if (key === 'digestDay') {
      val = val.toUpperCase();
      if (VALID_DIGEST_DAYS.indexOf(val) === -1) val = 'SUNDAY';
      scheduleChanged = true;
    } else if (key === 'digestHour') {
      const h = Math.max(0, Math.min(23, Math.round(toNum_(patch[key]))));
      val = String(h);
      scheduleChanged = true;
    } else if (key === 'digestEnabled') {
      val = toBool_(patch[key]) ? 'true' : 'false';
      scheduleChanged = true;
    } else if (key === 'familyName') {
      val = val.slice(0, 40) || 'Семейный бюджет';
    }

    if (rowMap[key]) {
      sheet.getRange(rowMap[key], 2).setNumberFormat('@').setValue(val);
    } else {
      sheet.appendRow([key, val, '']);
      sheet.getRange(sheet.getLastRow(), 2).setNumberFormat('@');
    }
  }

  const nextSettings = readSettings_(ss);
  if (scheduleChanged) {
    try {
      syncWeeklyDigestTrigger_(nextSettings);
    } catch (err) {
      Logger.log('Не удалось автоматически обновить триггер из doPost: ' + err);
    }
  }

  return getFullState_(authMember);
}

// ============================================================================
// 5. ЕЖЕНЕДЕЛЬНАЯ СВОДКА В WHATSAPP (CALLMEBOT)
// ============================================================================

function syncWeeklyDigestTrigger_(settings) {
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sendWeeklyWhatsAppDigest') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }

  if (!settings.digestEnabled) {
    return;
  }

  const weekDay = getWeekDayEnum_(settings.digestDay);
  const hour = Math.max(0, Math.min(23, Number(settings.digestHour) || 20));

  ScriptApp.newTrigger('sendWeeklyWhatsAppDigest')
    .timeBased()
    .onWeekDay(weekDay)
    .atHour(hour)
    .inTimezone(TZ)
    .create();
}

/**
 * Вызывается по расписанию (триггер) или вручную кнопкой «Отправить сводку сейчас».
 */
function sendWeeklyWhatsAppDigest(forceSend) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ensureInitialized_(ss);
  const settings = readSettings_(ss);
  const isForced = forceSend === true;

  if (!isForced && !settings.digestEnabled) {
    return { sent: 0, skipped: 'Рассылка отключена в настройках', results: [] };
  }

  const members = readMembersRaw_(ss);
  const transactions = readTransactions_(ss);
  const messageText = buildWeeklyDigestText_(transactions, members, settings);

  const recipients = members.filter(function (m) {
    return m.active && m.whatsappDigest && m.phone && m.callmebotKey;
  });

  if (recipients.length === 0) {
    if (isForced) {
      throw new Error('Не указан номер телефона и CallMeBot API Key ни у одного участника (вкладка «Семья»).');
    }
    Logger.log('Нет получателей с настроенным CallMeBot API Key.');
    return { sent: 0, results: [] };
  }

  const results = [];
  let sentCount = 0;

  for (let i = 0; i < recipients.length; i++) {
    const r = recipients[i];
    const res = sendCallMeBotMessage_(r.phone, r.callmebotKey, messageText);
    results.push({ memberId: r.id, name: r.name, ok: res.ok, detail: res.detail });
    if (res.ok) sentCount++;
  }

  if (isForced && sentCount === 0) {
    throw new Error('CallMeBot не доставил сообщение: ' + (results[0] ? results[0].detail : 'ошибка шлюза'));
  }

  return { sent: sentCount, total: recipients.length, results: results };
}

function sendCallMeBotMessage_(phone, apiKey, text) {
  const cleanPhone = normalizePhone_(phone);
  const cleanKey = String(apiKey || '').trim();
  const url =
    'https://api.callmebot.com/whatsapp.php?phone=' +
    encodeURIComponent('+' + cleanPhone) +
    '&text=' +
    encodeURIComponent(text) +
    '&apikey=' +
    encodeURIComponent(cleanKey);

  try {
    const resp = UrlFetchApp.fetch(url, {
      method: 'get',
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    const body = String(resp.getContentText() || '').slice(0, 220);
    const ok = code >= 200 && code < 300 && body.toLowerCase().indexOf('error') === -1;
    Logger.log('CallMeBot [' + cleanPhone + '] HTTP ' + code + ': ' + body);
    return { ok: ok, detail: 'HTTP ' + code + (body ? ': ' + body.replace(/<[^>]+>/g, ' ').trim() : '') };
  } catch (err) {
    return { ok: false, detail: err && err.message ? err.message : String(err) };
  }
}

function buildWeeklyDigestText_(transactions, members, settings) {
  const now = new Date();
  const todayISO = formatDateISO_(now);
  const weekAgo = new Date(now.getTime() - 6 * 86400000);
  const weekAgoISO = formatDateISO_(weekAgo);
  const monthPrefix = todayISO.slice(0, 7);

  let weekIncome = 0;
  let weekExpense = 0;
  let monthIncome = 0;
  let monthExpense = 0;

  const memberWeekExp = {};
  const memberWeekInc = {};
  const catWeekExp = {};

  for (let i = 0; i < members.length; i++) {
    memberWeekExp[members[i].id] = 0;
    memberWeekInc[members[i].id] = 0;
  }

  for (let i = 0; i < transactions.length; i++) {
    const t = transactions[i];
    if (!t.date) continue;

    if (t.date >= weekAgoISO && t.date <= todayISO) {
      if (t.type === 'income') {
        weekIncome += t.amount;
        memberWeekInc[t.memberId] = (memberWeekInc[t.memberId] || 0) + t.amount;
      } else {
        weekExpense += t.amount;
        memberWeekExp[t.memberId] = (memberWeekExp[t.memberId] || 0) + t.amount;
        catWeekExp[t.category] = (catWeekExp[t.category] || 0) + t.amount;
      }
    }

    if (t.date.indexOf(monthPrefix) === 0) {
      if (t.type === 'income') monthIncome += t.amount;
      else monthExpense += t.amount;
    }
  }

  const weekBalance = weekIncome - weekExpense;
  const monthBalance = monthIncome - monthExpense;
  const savingsPct = monthIncome > 0 ? Math.round((monthBalance / monthIncome) * 100) : null;

  const topCats = Object.keys(catWeekExp)
    .map(function (k) {
      return { id: k, amount: catWeekExp[k] };
    })
    .sort(function (a, b) {
      return b.amount - a.amount;
    })
    .slice(0, 3);

  const lines = [
    '📊 *' + settings.familyName + ' — сводка за неделю*',
    'Период: ' + formatDateShortRu_(weekAgoISO) + ' – ' + formatDateShortRu_(todayISO),
    '',
    '💰 Доходы: *+' + formatKzt_(weekIncome) + '*',
    '💸 Расходы: *−' + formatKzt_(weekExpense) + '*',
    '⚖️ Баланс недели: *' + (weekBalance >= 0 ? '+' : '−') + formatKzt_(Math.abs(weekBalance)) + '*',
  ];

  if (members.length > 0) {
    lines.push('');
    lines.push('👥 *По участникам (неделя):*');
    for (let i = 0; i < members.length; i++) {
      const m = members[i];
      lines.push(
        '• ' +
          m.name +
          ': расход ' +
          formatKzt_(memberWeekExp[m.id] || 0) +
          (memberWeekInc[m.id] > 0 ? ', доход +' + formatKzt_(memberWeekInc[m.id]) : '')
      );
    }
  }

  if (topCats.length > 0) {
    lines.push('');
    lines.push('🔥 *Топ трат за неделю:*');
    for (let i = 0; i < topCats.length; i++) {
      const label = EXPENSE_CATEGORY_LABELS[topCats[i].id] || topCats[i].id;
      lines.push((i + 1) + '. ' + label + ' — ' + formatKzt_(topCats[i].amount));
    }
  }

  lines.push('');
  lines.push('📅 *С начала месяца:*');
  lines.push(
    'Доход +' +
      formatKzt_(monthIncome) +
      ' | Расход −' +
      formatKzt_(monthExpense) +
      '\nИтого: *' +
      (monthBalance >= 0 ? '+' : '−') +
      formatKzt_(Math.abs(monthBalance)) +
      '*' +
      (savingsPct !== null ? ' (' + (savingsPct >= 0 ? 'отложено ' + savingsPct : 'дефицит ' + Math.abs(savingsPct)) + '%)' : '')
  );

  return lines.join('\n');
}

// ============================================================================
// 6. ВСПОМОГАТЕЛЬНЫЕ УТИЛИТЫ
// ============================================================================

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1f2937')
      .setFontColor('#f8fafc');
  }
  return sheet;
}

function ensureInitialized_(ss) {
  if (
    !ss.getSheetByName(SHEET_NAMES.TRANSACTIONS) ||
    !ss.getSheetByName(SHEET_NAMES.MEMBERS) ||
    !ss.getSheetByName(SHEET_NAMES.SETTINGS)
  ) {
    initSpreadsheet();
  }
}

function buildInviteUrl_(webAppUrl, gasUrl, token) {
  const base = String(webAppUrl || '').trim().replace(/\?.*$/, '');
  const m = String(gasUrl || '')
    .trim()
    .match(/^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{20,})\/exec/i);
  if (m) {
    return base + '?s=' + encodeURIComponent(m[1]) + '&t=' + encodeURIComponent(token);
  }
  return base + '?api=' + encodeURIComponent(gasUrl) + '&t=' + encodeURIComponent(token);
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function formatDateISO_(dateObj) {
  return Utilities.formatDate(dateObj, TZ, 'yyyy-MM-dd');
}

function formatDateShortRu_(iso) {
  const p = String(iso || '').split('-');
  if (p.length !== 3) return iso;
  return p[2] + '.' + p[1];
}

function normalizeDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return formatDateISO_(val);
  }
  const s = String(val).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : s;
}

function toNum_(val) {
  if (typeof val === 'number') return isFinite(val) ? val : 0;
  const n = parseFloat(String(val || '').replace(/\s+/g, '').replace(',', '.'));
  return isFinite(n) ? n : 0;
}

function toBool_(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'да' || s === 'yes';
}

function round2_(n) {
  return Math.round(n * 100) / 100;
}

function formatKzt_(amount) {
  const rounded = Math.round(amount || 0);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₸';
}
