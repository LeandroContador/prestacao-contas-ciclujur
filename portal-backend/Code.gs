/**
 * Portal do Associado CICLUJUR — backend (Google Apps Script Web App)
 * Lê a planilha-ponte privada (abas: roster, historico, auth_state) e
 * autentica cada associado. NUNCA guarda senha em texto: só salt + hash (HMAC-SHA256 iterado).
 *
 * Deploy: Implantar > Nova implantação > Tipo "App da Web"
 *   - Executar como: EU (dono)
 *   - Quem pode acessar: QUALQUER PESSOA
 * Copie a URL /exec e informe ao site (PORTAL_API).
 *
 * Fluxo:
 *  - 1º login (ou após reset): senha = PIN inicial (4 últimos dígitos do celular) -> exige troca.
 *  - Depois: senha própria (hash). Reset = apagar a linha da matrícula na aba auth_state.
 */
var SHEET_ID = '1iPrCKGAAgY4JTGIbOB691MZ_K1m-cgDAHiGieypN0bc';
var ITER = 1000;           // iterações do hash (Apps Script é lento em loop de HMAC; planilha é privada)
var MAX_FAILED = 5;        // tentativas antes de bloquear
var LOCK_MIN = 15;         // minutos de bloqueio

// Logins com papel de ADMIN (Tesouraria): autenticam como associado comum, mas
// no login recebem tambem os dados de TODOS os associados para gestao financeira.
var ADMINS = { 'leandro.couto': true, 'luzmarina.prado': true };
function _isAdmin(login) { return ADMINS[_norm(login)] === true; }

function doGet(e) {
  return _json({ ok: true, service: 'portal-ciclujur' });
}

function doPost(e) {
  // Sem trava global: a leitura e o hash (parte lenta) rodam em paralelo entre usuarios.
  // A escrita no auth_state tem sua propria trava curta (ver _setAuthState).
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.action === 'login') return _login(req);
    if (req.action === 'change_password') return _change(req);
    return _json({ ok: false, error: 'acao_invalida' });
  } catch (err) {
    return _json({ ok: false, error: 'erro', detail: String(err) });
  }
}

/* ---------- handlers ---------- */
function _login(req) {
  var login = _norm(req.login);
  var senha = String(req.senha || '');
  var r = _roster()[login];
  if (!r) return _json({ ok: false, error: 'credenciais' });
  var st = _authState(r.matricula);
  var now = Date.now();
  if (st && st.locked_until && now < st.locked_until) return _json({ ok: false, error: 'bloqueado' });

  var ok = false, mustChange = false;
  if (st && st.hash && !st.must_change) {
    ok = (_hash(senha, st.salt) === st.hash);
  } else {
    if (!r.pin) return _json({ ok: false, error: 'sem_pin' });
    ok = (senha === String(r.pin));
    mustChange = true;
  }
  if (!ok) { _fail(r.matricula, st); return _json({ ok: false, error: 'credenciais' }); }
  _clear(r.matricula, st);
  if (mustChange) return _json({ ok: true, must_change: true, nome: r.nome });
  return _json(_payload(login, r));
}

// Monta o retorno do login/troca; anexa dados de gestao se for admin.
function _payload(login, r) {
  var out = { ok: true, must_change: false, nome: r.nome, valor: r.valor, historico: _hist(r.matricula) };
  if (_isAdmin(login)) { out.admin = true; out.gestao = _adminData(); }
  return out;
}

// Resumo + historico de TODOS os associados do roster (1 leitura da aba historico).
function _adminData() {
  var roster = _roster();
  var byMat = {}, ordem = [];
  for (var k in roster) {
    var r = roster[k], m = String(r.matricula);
    byMat[m] = { matricula: m, nome: r.nome, valor: Number(r.valor || 0), aberto: 0, meses_aberto: 0 };
  }
  var v = _ss().getSheetByName('historico').getDataRange().getValues();
  var hist = {};
  for (var i = 1; i < v.length; i++) {
    var m = String(v[i][0]);
    if (!byMat[m]) continue;
    (hist[m] = hist[m] || []).push({ ano: v[i][1], mes: v[i][2], rotulo: v[i][3],
      valor: v[i][4], valor_pago: v[i][5], status: v[i][6], data: v[i][7] });
    var st = String(v[i][6] || '').toLowerCase();
    if (st.indexOf('pago') >= 0 || st.indexOf('isen') >= 0) continue;
    var falta = Number(v[i][4] || 0) - Number(v[i][5] || 0);
    if (falta > 0) { byMat[m].aberto += falta; byMat[m].meses_aberto += 1; }
  }
  var assoc = [];
  for (var mm in byMat) { var a = byMat[mm]; a.emdia = (a.meses_aberto === 0); assoc.push(a); }
  assoc.sort(function (x, y) { return x.nome < y.nome ? -1 : (x.nome > y.nome ? 1 : 0); });
  return { assoc: assoc, hist: hist };
}

function _change(req) {
  var login = _norm(req.login);
  var atual = String(req.senha_atual || '');
  var nova = String(req.nova_senha || '');
  var r = _roster()[login];
  if (!r) return _json({ ok: false, error: 'credenciais' });
  var st = _authState(r.matricula);
  var now = Date.now();
  if (st && st.locked_until && now < st.locked_until) return _json({ ok: false, error: 'bloqueado' });

  var ok;
  if (st && st.hash && !st.must_change) ok = (_hash(atual, st.salt) === st.hash);
  else ok = (r.pin && atual === String(r.pin));
  if (!ok) { _fail(r.matricula, st); return _json({ ok: false, error: 'credenciais' }); }

  if (nova.length < 6) return _json({ ok: false, error: 'senha_curta' });
  if (r.pin && nova === String(r.pin)) return _json({ ok: false, error: 'senha_igual_pin' });

  var salt = Utilities.getUuid();
  _setAuthState(r.matricula, { salt: salt, hash: _hash(nova, salt), must_change: false, failed: 0, locked_until: '' });
  return _json(_payload(login, r));
}

/* ---------- dados ---------- */
function _ss() { return SpreadsheetApp.openById(SHEET_ID); }

function _roster() {
  if (this._r) return this._r;
  var v = _ss().getSheetByName('roster').getDataRange().getValues();
  var m = {};
  for (var i = 1; i < v.length; i++) {
    var login = _norm(v[i][0]);
    if (!login) continue;
    m[login] = { login: login, matricula: String(v[i][1]), nome: v[i][2],
                 pin: String(v[i][3] || '').trim(), valor: v[i][4] };
  }
  this._r = m; return m;
}

function _hist(matricula) {
  var v = _ss().getSheetByName('historico').getDataRange().getValues();
  var out = [];
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]) !== String(matricula)) continue;
    out.push({ ano: v[i][1], mes: v[i][2], rotulo: v[i][3], valor: v[i][4],
               valor_pago: v[i][5], status: v[i][6], data: v[i][7] });
  }
  return out;
}

function _authState(matricula) {
  var sh = _ss().getSheetByName('auth_state');
  var v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    if (String(v[i][0]) === String(matricula)) {
      return { row: i + 1, salt: v[i][1], hash: v[i][2],
               must_change: String(v[i][3]).toUpperCase() === 'TRUE',
               failed: Number(v[i][4] || 0),
               locked_until: v[i][5] ? Number(v[i][5]) : 0 };
    }
  }
  return null;
}

function _setAuthState(matricula, d) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (x) {}
  try {
    var sh = _ss().getSheetByName('auth_state');
    var st = _authState(matricula);
    var row = [String(matricula), d.salt || '', d.hash || '',
               d.must_change ? 'TRUE' : 'FALSE', d.failed || 0,
               d.locked_until || '', new Date().toISOString()];
    if (st) sh.getRange(st.row, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
}

function _fail(matricula, st) {
  var failed = (st ? st.failed : 0) + 1;
  var lock = failed >= MAX_FAILED ? (Date.now() + LOCK_MIN * 60000) : '';
  _setAuthState(matricula, {
    salt: st ? st.salt : '', hash: st ? st.hash : '',
    must_change: st ? st.must_change : true,
    failed: lock ? 0 : failed, locked_until: lock
  });
}

function _clear(matricula, st) {
  if (st && (st.failed || st.locked_until)) {
    _setAuthState(matricula, { salt: st.salt, hash: st.hash, must_change: st.must_change, failed: 0, locked_until: '' });
  }
}

/* ---------- utils ---------- */
function _hash(pw, salt) {
  var key = Utilities.newBlob(String(salt)).getBytes();
  var v = Utilities.newBlob(String(pw)).getBytes();
  for (var i = 0; i < ITER; i++) v = Utilities.computeHmacSha256Signature(v, key);
  return Utilities.base64Encode(v);
}

function _norm(s) {
  s = String(s || '').toLowerCase().trim();
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');   // tira acentos
  return s.replace(/\s+/g, ' ');
}

function _json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
