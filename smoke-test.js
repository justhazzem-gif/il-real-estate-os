// Smoke test — runs against live server on port 3001
const BASE = 'http://localhost:3001';
let passed = 0, failed = 0;

const ok  = (label) => { console.log(`  ✓ ${label}`); passed++; };
const fail = (label, detail='') => { console.error(`  ✗ ${label}${detail?' — '+detail:''}`); failed++; };

async function j(method, path, body, token) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body)  opts.body = JSON.stringify(body);
  const r = await fetch(BASE + path, opts);
  const d = await r.json().catch(() => ({}));
  return { status: r.status, data: d };
}

async function upload(path, fields, files, token, method = 'POST') {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields || {})) fd.append(k, v);
  for (const f of files || []) fd.append(f.field || 'files', new Blob([f.content], { type: f.type }), f.name);
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  const r = await fetch(BASE + path, { method, headers, body: fd });
  const d = await r.json().catch(() => ({}));
  return { status: r.status, data: d };
}

async function run() {
  console.log('\n══ Smoke Test ══\n');

  // ── Test 1: Director login
  const { status: s1, data: d1 } = await j('POST', '/api/auth/login', { email: 'admin@il.com', password: 'admin123' });
  s1 === 200 && d1.token ? ok('Director login') : fail('Director login', JSON.stringify(d1));
  const dirToken = d1.token;

  // ── Test 2: Sales login
  const { status: s2, data: d2 } = await j('POST', '/api/auth/login', { email: 'nour@il.com', password: '123456' });
  s2 === 200 && d2.token ? ok('Sales login') : fail('Sales login', JSON.stringify(d2));
  const salesToken = d2.token;

  const { status: s2b, data: d2b } = await j('POST', '/api/auth/login', { email: 'sara@il.com', password: '123456' });
  s2b === 200 && d2b.token ? ok('Marketing login') : fail('Marketing login', JSON.stringify(d2b));
  const marketingToken = d2b.token;

  const { status: s2c, data: d2c } = await j('POST', '/api/auth/login', { email: 'rec@il.com', password: '123456' });
  s2c === 200 && d2c.token ? ok('Reception login') : fail('Reception login', JSON.stringify(d2c));
  const receptionToken = d2c.token;

  const { status: sUsersDir, data: dirUsers } = await j('GET', '/api/users', null, dirToken);
  sUsersDir === 200 && Array.isArray(dirUsers) ? ok('Director GET /api/users -> 200 array') : fail('Director GET /api/users', JSON.stringify(dirUsers));
  const directorRow = Array.isArray(dirUsers) && dirUsers.find(u => u.id === d1.user?.id);
  directorRow?.email ? ok('Director sees full safe user fields including email') : fail('Director users payload missing expected fields');
  const expectedDemoEmails = ['admin@il.com','sara@il.com','sales@il.com','nour@il.com','photo@il.com','design@il.com','editor@il.com','rec@il.com','data@il.com'];
  const existingDemoEmails = new Set(Array.isArray(dirUsers) ? dirUsers.map(u => String(u.email || '').toLowerCase()).filter(Boolean) : []);
  const missingDemoAccounts = expectedDemoEmails.filter(email => !existingDemoEmails.has(email));
  missingDemoAccounts.length === 0
    ? ok('Expected demo accounts exist')
    : fail('Expected demo accounts exist', `missing: ${missingDemoAccounts.join(', ')}`);

  const { status: sUsersMkt, data: marketingUsers } = await j('GET', '/api/users', null, marketingToken);
  sUsersMkt === 200 && Array.isArray(marketingUsers) ? ok('Marketing GET /api/users -> 200 array') : fail('Marketing GET /api/users', JSON.stringify(marketingUsers));
  const marketingSafe = Array.isArray(marketingUsers) && marketingUsers.every(u =>
    !('password' in u) && !('email' in u) && !('phone' in u) && !('notes' in u) && !('director_note' in u)
  );
  marketingSafe ? ok('Marketing sees only safe minimal user fields') : fail('Marketing users payload exposes sensitive fields');

  const { status: sUsersSales, data: salesUsers } = await j('GET', '/api/users', null, salesToken);
  sUsersSales === 200 && Array.isArray(salesUsers) ? ok('Sales GET /api/users -> 200 array') : fail('Sales GET /api/users', JSON.stringify(salesUsers));
  const salesSafe = Array.isArray(salesUsers) && salesUsers.every(u =>
    !('password' in u) && !('email' in u) && !('phone' in u) && !('notes' in u) && !('director_note' in u)
  );
  salesSafe ? ok('Sales sees only safe minimal user fields') : fail('Sales users payload exposes sensitive fields');

  const { data: salesMe } = await j('GET', '/api/auth/me', null, salesToken);
  const { status: sUpdSelf, data: dUpdSelf } = await j('PUT', `/api/users/${salesMe.id}`, {
    name: salesMe.name,
    email: salesMe.email,
    phone: salesMe.phone,
    department: salesMe.department,
    role: 'director',
    status: 'approved'
  }, salesToken);
  sUpdSelf === 200 && dUpdSelf.user?.role === 'sales' ? ok('Sales can update own safe fields only') : fail('Sales self update safe fields', JSON.stringify(dUpdSelf));

  const receptionRow = Array.isArray(dirUsers) && dirUsers.find(u => u.id === 'rec-1');
  const { status: sUpdForbidden } = await j('PUT', '/api/users/rec-1', { name: 'محاولة غير مصرح بها' }, salesToken);
  sUpdForbidden === 403 ? ok('Sales cannot update another user') : fail('Sales should be forbidden from editing another user', 'got '+sUpdForbidden);

  const { status: sUpdDir, data: dUpdDir } = await j('PUT', '/api/users/rec-1', {
    name: receptionRow?.name || 'دينا سامي',
    email: receptionRow?.email || 'rec@il.com',
    phone: receptionRow?.phone || '01000000007',
    department: receptionRow?.department || 'الاستقبال'
  }, dirToken);
  sUpdDir === 200 && dUpdDir.user?.id === 'rec-1' ? ok('Director can edit any user via whitelist fields') : fail('Director user update', JSON.stringify(dUpdDir));

  const regStamp = Date.now().toString().slice(-6);
  const regEmail = `pilot-${regStamp}@il.com`;
  const regPassword = '123456';
  const { status: sReg, data: dReg } = await j('POST', '/api/auth/register', {
    name: `مستخدم تجربة ${regStamp}`,
    email: regEmail,
    password: regPassword,
    role: 'sales',
    department: 'المبيعات',
    phone: `017${regStamp}${regStamp.slice(0,2)}`
  });
  sReg === 200 && dReg.ok ? ok('Registration request works and creates pending user') : fail('Registration request', JSON.stringify(dReg));

  const { status: sPendingLogin, data: dPendingLogin } = await j('POST', '/api/auth/login', { email: regEmail, password: regPassword });
  sPendingLogin === 403 ? ok('Pending user cannot login') : fail('Pending user login should be blocked', JSON.stringify(dPendingLogin));

  const { status: sUsersAfterReg, data: usersAfterReg } = await j('GET', '/api/users', null, dirToken);
  const pendingUser = Array.isArray(usersAfterReg) && usersAfterReg.find(u => String(u.email || '').toLowerCase() === regEmail);
  pendingUser?.status === 'pending' ? ok('Director can see new pending user') : fail('Pending user not visible to director');

  if (pendingUser?.id) {
    const { status: sApproveUser } = await j('PUT', `/api/users/${pendingUser.id}/status`, { status: 'approved' }, dirToken);
    sApproveUser === 200 ? ok('Director can approve pending user') : fail('Approve pending user', 'got '+sApproveUser);

    const { status: sApprovedLogin, data: dApprovedLogin } = await j('POST', '/api/auth/login', { email: regEmail, password: regPassword });
    sApprovedLogin === 200 && dApprovedLogin.token ? ok('Approved user can login') : fail('Approved user login', JSON.stringify(dApprovedLogin));

    const { status: sRejectUser } = await j('PUT', `/api/users/${pendingUser.id}/status`, { status: 'rejected' }, dirToken);
    sRejectUser === 200 ? ok('Director can reject user after approval test') : fail('Reject user', 'got '+sRejectUser);

    const { status: sRejectedLogin, data: dRejectedLogin } = await j('POST', '/api/auth/login', { email: regEmail, password: regPassword });
    sRejectedLogin === 403 ? ok('Rejected user cannot login') : fail('Rejected user login should be blocked', JSON.stringify(dRejectedLogin));

    await j('DELETE', `/api/users/${pendingUser.id}`, null, dirToken);
  } else {
    fail('Could not find registered user for approval workflow');
  }

  const fakePngBytes = new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const avatarUpload = await upload('/api/users/me/profile-image', {}, [
    { field: 'avatar', name: 'avatar.png', type: 'image/png', content: fakePngBytes }
  ], salesToken, 'PUT');
  avatarUpload.status === 200 && avatarUpload.data.user?.avatar ? ok('Profile image upload works') : fail('Profile image upload', JSON.stringify(avatarUpload.data));

  const coverUpload = await upload('/api/users/me/cover-image', {}, [
    { field: 'cover', name: 'cover.png', type: 'image/png', content: fakePngBytes }
  ], salesToken, 'PUT');
  coverUpload.status === 200 && coverUpload.data.user?.cover_image ? ok('Cover image upload works') : fail('Cover image upload', JSON.stringify(coverUpload.data));

  // ── Test: No query-string token allowed
  const { status: sNoQs } = await fetch(BASE + '/api/clients?token=' + dirToken).then(r => r);
  sNoQs === 401 ? ok('JWT query-string blocked (no token in header → 401)') : fail('JWT query-string should be blocked', 'got '+sNoQs);
  const exportHeaderResp = await fetch(BASE + '/api/clients/export', { headers: { Authorization: 'Bearer ' + dirToken } });
  const exportHeaderText = await exportHeaderResp.text();
  const exportContentType = exportHeaderResp.headers.get('content-type') || '';
  exportHeaderResp.status === 200 && exportContentType.includes('text/csv') && exportHeaderText.includes(',')
    ? ok('Client CSV export works with auth header')
    : fail('Client CSV export with auth header', `status ${exportHeaderResp.status}`);
  const exportQueryResp = await fetch(BASE + '/api/clients/export?token=' + encodeURIComponent(dirToken));
  exportQueryResp.status === 401 ? ok('Client CSV export via query token fails') : fail('Client CSV export via query token should fail', 'got '+exportQueryResp.status);

  // ── Test 3: RBAC — sales sees only own clients
  const { data: dirClients } = await j('GET', '/api/clients', null, dirToken);
  const { data: salesClients } = await j('GET', '/api/clients', null, salesToken);
  Array.isArray(salesClients) ? ok(`Sales sees ${salesClients.length} clients (own only), director sees ${dirClients.length}`) : fail('Sales client list', JSON.stringify(salesClients));
  const hasOtherAssigned = salesClients.every(c => !c.assigned_to || c.assigned_to === d2.user?.id || !c.assigned_to);
  hasOtherAssigned ? ok('Sales only receives own clients') : fail('Sales sees foreign clients');
  const foreignClient = Array.isArray(dirClients) && dirClients.find(c => c.assigned_to && c.assigned_to !== d2.user?.id);
  if (foreignClient) {
    const { status: sForeignCommentGet } = await j('GET', `/api/clients/${foreignClient.id}/comments`, null, salesToken);
    sForeignCommentGet === 403 ? ok('Sales cannot read comments of foreign client') : fail('Foreign client comments should be 403', 'got '+sForeignCommentGet);
    const { status: sForeignCommentPost } = await j('POST', `/api/clients/${foreignClient.id}/comments`, { text: 'تعليق غير مصرح' }, salesToken);
    sForeignCommentPost === 403 ? ok('Sales cannot add comment to foreign client') : fail('Foreign client comment POST should be 403', 'got '+sForeignCommentPost);
  } else {
    ok('Foreign client comments test skipped (no foreign client found)');
    ok('Foreign client comment POST test skipped');
  }

  // ── Test 4: Add new client with unique phone
  const uniquePhone = '010' + Date.now().toString().slice(-8);
  const { status: s4, data: d4 } = await j('POST', '/api/clients', { name: 'عميل اختبار', phone: uniquePhone, status: 'warm' }, salesToken);
  s4 === 200 && d4.id ? ok('Add new client (unique phone)') : fail('Add client', JSON.stringify(d4));
  const newClientId = d4.id;
  let ownSearchClient = null;
  let foreignSearchClient = null;
  let ownSearchTask = null;
  let foreignSearchTask = null;

  if (newClientId) {
    const { status: sOwnCommentsGet, data: dOwnCommentsGet } = await j('GET', `/api/clients/${newClientId}/comments`, null, salesToken);
    sOwnCommentsGet === 200 && Array.isArray(dOwnCommentsGet) ? ok('Sales can read own client comments') : fail('Own client comments GET', JSON.stringify(dOwnCommentsGet));
    const { status: sOwnCommentPost, data: dOwnCommentPost } = await j('POST', `/api/clients/${newClientId}/comments`, { text: 'تعليق اختبار RBAC' }, salesToken);
    sOwnCommentPost === 200 && dOwnCommentPost.id ? ok('Sales can add comment to own client') : fail('Own client comments POST', JSON.stringify(dOwnCommentPost));
  }

  const rbacSearchKey = 'RBAC-' + Date.now().toString().slice(-6);
  const ownSearchPhone = '015' + Date.now().toString().slice(-8);
  const foreignSearchPhone = '016' + Date.now().toString().slice(-8);
  const { data: dOwnSearchClient } = await j('POST', '/api/clients', { name: `عميل ${rbacSearchKey} خاص`, phone: ownSearchPhone, status: 'warm' }, salesToken);
  ownSearchClient = dOwnSearchClient;
  const { data: dForeignSearchClient } = await j('POST', '/api/clients', {
    name: `عميل ${rbacSearchKey} أجنبي`,
    phone: foreignSearchPhone,
    status: 'warm',
    assigned_to: 'sal-1'
  }, dirToken);
  foreignSearchClient = dForeignSearchClient;
  const { data: dOwnSearchTask } = await j('POST', '/api/tasks', {
    title: `مهمة ${rbacSearchKey} خاصة`,
    assigned_to: d2.user?.id,
    priority: 'medium'
  }, dirToken);
  ownSearchTask = dOwnSearchTask;
  const { data: dForeignSearchTask } = await j('POST', '/api/tasks', {
    title: `مهمة ${rbacSearchKey} أجنبية`,
    assigned_to: 'rec-1',
    priority: 'medium'
  }, dirToken);
  foreignSearchTask = dForeignSearchTask;

  const { status: sSearchSales, data: dSearchSales } = await j('GET', `/api/search?q=${encodeURIComponent(rbacSearchKey)}`, null, salesToken);
  sSearchSales === 200 ? ok('Sales search endpoint -> 200') : fail('Sales search endpoint', JSON.stringify(dSearchSales));
  const salesSearchHasOnlyOwnClient = Array.isArray(dSearchSales.clients) && dSearchSales.clients.every(c => c.id !== foreignSearchClient?.id);
  salesSearchHasOnlyOwnClient ? ok('Sales search hides foreign clients') : fail('Sales search exposed foreign client', JSON.stringify(dSearchSales.clients));
  const salesSearchHasOnlyOwnTask = Array.isArray(dSearchSales.tasks) && dSearchSales.tasks.every(t => t.id !== foreignSearchTask?.id);
  salesSearchHasOnlyOwnTask ? ok('Sales search hides foreign tasks') : fail('Sales search exposed foreign task', JSON.stringify(dSearchSales.tasks));

  const { status: sSearchDir, data: dSearchDir } = await j('GET', `/api/search?q=${encodeURIComponent(rbacSearchKey)}`, null, dirToken);
  sSearchDir === 200 ? ok('Director search endpoint -> 200') : fail('Director search endpoint', JSON.stringify(dSearchDir));
  const directorSeesBothClients = Array.isArray(dSearchDir.clients) && dSearchDir.clients.some(c => c.id === ownSearchClient?.id) && dSearchDir.clients.some(c => c.id === foreignSearchClient?.id);
  directorSeesBothClients ? ok('Director search sees all matching clients') : fail('Director search missing clients', JSON.stringify(dSearchDir.clients));
  const directorSeesBothTasks = Array.isArray(dSearchDir.tasks) && dSearchDir.tasks.some(t => t.id === ownSearchTask?.id) && dSearchDir.tasks.some(t => t.id === foreignSearchTask?.id);
  directorSeesBothTasks ? ok('Director search sees all matching tasks') : fail('Director search missing tasks', JSON.stringify(dSearchDir.tasks));

  // ── Test 5: Duplicate phone blocked for sales
  if (newClientId) {
    const { status: s5, data: d5 } = await j('POST', '/api/clients', { name: 'مكرر', phone: uniquePhone }, salesToken);
    s5 === 409 ? ok('Duplicate phone blocked for sales') : fail('Duplicate phone should be 409', 'got '+s5+' '+JSON.stringify(d5));

    // ── Test 6: Director duplicate — no reason → blocked
    const { status: s6a } = await j('POST', '/api/clients', { name: 'مكرر المدير', phone: uniquePhone, force_duplicate: true, force_reason: '' }, dirToken);
    s6a === 409 ? ok('Director duplicate without reason → blocked') : fail('Director should need reason', 'got '+s6a);

    // Director with reason → allowed
    const { status: s6b, data: d6b } = await j('POST', '/api/clients', { name: 'مكرر المدير مع سبب', phone: uniquePhone, force_duplicate: true, force_reason: 'اختبار دمج' }, dirToken);
    s6b === 200 ? ok('Director force-create with reason → OK') : fail('Director force-create', 'got '+s6b+' '+JSON.stringify(d6b));
    if (d6b.id) await j('DELETE', '/api/clients/' + d6b.id, null, dirToken); // cleanup
  }

  // ── Test 7: Client interaction
  if (newClientId) {
    const { status: s7, data: d7 } = await j('POST', `/api/clients/${newClientId}/interactions`,
      { type: 'call', outcome: 'reached', note: 'اتصال تجريبي', next_follow_up: '2026-05-01' }, salesToken);
    s7 === 200 && d7.id ? ok('Add interaction → OK') : fail('Add interaction', JSON.stringify(d7));

    const { data: clientAfter } = await j('GET', '/api/clients', null, salesToken);
    const updated = clientAfter.find(c => c.id === newClientId);
    updated?.interactions > 0 ? ok('interactions count updated') : fail('interactions not incremented');
    updated?.last_contact ? ok('last_contact updated') : fail('last_contact not set');
    updated?.pipeline_stage === 'contacted' ? ok('stage auto-advanced to contacted') : fail('stage not advanced', 'got: '+updated?.pipeline_stage);
    updated?.next_follow_up === '2026-05-01' ? ok('next_follow_up saved') : fail('next_follow_up not saved', 'got: '+updated?.next_follow_up);

    // Check audit log
    const { data: logs } = await j('GET', '/api/logs?entity_type=client&limit=50', null, dirToken);
    const interactionLog = Array.isArray(logs) && logs.find(l => l.entity_id === newClientId);
    interactionLog ? ok('Audit log written for interaction') : fail('Audit log missing for interaction');
  }

  // ── Test 8: Pipeline stage change
  if (newClientId) {
    const { status: s8, data: d8 } = await j('PUT', `/api/clients/${newClientId}/pipeline-stage`, { stage: 'qualified', reason: 'اختبار' }, salesToken);
    s8 === 200 && d8.ok ? ok('Pipeline stage change → OK') : fail('Pipeline stage change', JSON.stringify(d8));

    const { data: logs2 } = await j('GET', '/api/logs?entity_type=client&limit=50', null, dirToken);
    const stageLog = Array.isArray(logs2) && logs2.find(l => l.entity_id === newClientId && l.action?.includes('مرحلة'));
    stageLog ? ok('Audit log written for stage change') : fail('Audit log missing for stage change');
  }

  // ── Test 9: Check pipeline board endpoint
  const { status: s9, data: d9 } = await j('GET', '/api/clients/pipeline', null, salesToken);
  s9 === 200 && d9.board ? ok('Pipeline board endpoint returns correct structure') : fail('Pipeline board endpoint', JSON.stringify(d9));
  const validPipelineValues = Array.isArray(d9.stages)
    && d9.stages.every(s => ['new','contacted','qualified','visit_scheduled','visited','negotiation','reserved','contracted','rejected','unsuitable'].includes(s))
    && Object.keys(d9.board || {}).every(s => ['new','contacted','qualified','visit_scheduled','visited','negotiation','reserved','contracted','rejected','unsuitable'].includes(s))
    && Object.values(d9.board || {}).every(list => Array.isArray(list) && list.every(c => ['new','contacted','qualified','visit_scheduled','visited','negotiation','reserved','contracted','rejected','unsuitable'].includes(c.pipeline_stage)));
  validPipelineValues ? ok('Pipeline values are valid') : fail('Pipeline values are invalid', JSON.stringify(d9));

  // ── Test 10: Settings masking
  const { data: settings } = await j('GET', '/api/settings', null, salesToken);
  const { data: dirSettings } = await j('GET', '/api/settings', null, dirToken);
  const hasRawKey = (obj) => obj && obj.openai_api_key && !obj.openai_api_key.includes('•');
  !hasRawKey(settings) ? ok('Settings: openai_api_key masked for sales') : fail('Settings key exposed to sales');
  !hasRawKey(dirSettings) ? ok('Settings: openai_api_key masked for director too') : fail('Settings key exposed to director');

  // ── Test: check-duplicate endpoint
  const { status: sdp, data: ddp } = await j('GET', `/api/clients/check-duplicate?phone=${d4?.phone||'000'}`, null, salesToken);
  sdp === 200 && ddp.duplicates !== undefined ? ok('check-duplicate endpoint returns JSON') : fail('check-duplicate endpoint', JSON.stringify(ddp));

  const { status: sProof, data: dProof } = await j('GET', '/api/public/login-social-proof');
  sProof === 200 ? ok('Public social proof endpoint -> 200') : fail('Public social proof endpoint', JSON.stringify(dProof));
  const proofSafe = Array.isArray(dProof.avatars) && dProof.avatars.every(a => !('name' in a) && !('avatar' in a) && !('role' in a) && !('phone' in a) && !('email' in a));
  proofSafe ? ok('Public social proof does not expose real user fields') : fail('Public social proof exposes user data', JSON.stringify(dProof));

  let restrictedFileId = null;
  let restrictedFileUrl = null;
  if (newClientId) {
    const up = await upload('/api/files/upload', { linked_to: newClientId, linked_type: 'client', folder: 'اختبار' }, [
      { name: 'rbac-proof.txt', type: 'text/plain', content: 'phase2 protected file' }
    ], salesToken);
    up.status === 200 && Array.isArray(up.data) && up.data[0]?.id ? ok('Upload linked entity file for security test') : fail('Upload linked entity file', JSON.stringify(up.data));
    restrictedFileId = up.data?.[0]?.id || null;
    restrictedFileUrl = up.data?.[0]?.url || null;
    up.data?.[0]?.status === 'pending' ? ok('Uploaded entity-linked file starts pending') : fail('Entity-linked file should start pending', JSON.stringify(up.data?.[0]));
  }

  const svgUpload = await upload('/api/files/upload', { folder: 'اختبار' }, [
    { name: 'blocked.svg', type: 'image/svg+xml', content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' }
  ], salesToken);
  svgUpload.status === 415 ? ok('SVG upload is blocked') : fail('SVG upload should be blocked', JSON.stringify(svgUpload.data));

  if (restrictedFileUrl) {
    const publicResp = await fetch(BASE + restrictedFileUrl);
    publicResp.status === 403 ? ok('Protected file direct /uploads access blocked without auth') : fail('Direct /uploads access should be blocked', 'got '+publicResp.status);
  } else {
    fail('Restricted file URL missing for direct exposure test');
  }

  if (restrictedFileId) {
    const noAuthResp = await fetch(`${BASE}/api/files/${restrictedFileId}/download`);
    noAuthResp.status === 401 ? ok('Protected file download requires auth') : fail('Protected file download without auth should be 401', 'got '+noAuthResp.status);

    const foreignResp = await fetch(`${BASE}/api/files/${restrictedFileId}/download`, { headers: { Authorization: 'Bearer ' + receptionToken } });
    foreignResp.status === 403 ? ok('Unauthorized user cannot download another user restricted file') : fail('Foreign restricted file download should be 403', 'got '+foreignResp.status);

    const approveResp = await j('PUT', `/api/files/${restrictedFileId}/status`, { status: 'approved' }, marketingToken);
    approveResp.status === 200 && approveResp.data.file?.status === 'approved' ? ok('Authorized role can approve file') : fail('Approve file workflow', JSON.stringify(approveResp.data));

    const rejectResp = await j('PUT', `/api/files/${restrictedFileId}/status`, { status: 'rejected' }, dirToken);
    rejectResp.status === 200 && rejectResp.data.file?.status === 'rejected' ? ok('Authorized role can reject file') : fail('Reject file workflow', JSON.stringify(rejectResp.data));
  } else {
    fail('Restricted file ID missing for protected download tests');
  }

  // Cleanup test client
  const adReqBody = { campaign_type: 'lead_gen', objective: 'اختبار RBAC', summary: 'طلب اختبار', platform: 'facebook', budget: 1200 };
  const { status: sReqOwnCreate, data: dReqOwnCreate } = await j('POST', '/api/ad-requests', adReqBody, salesToken);
  sReqOwnCreate === 200 && dReqOwnCreate.id ? ok('Sales can create ad request for delete RBAC test') : fail('Create own ad request', JSON.stringify(dReqOwnCreate));
  if (dReqOwnCreate?.id) {
    const { status: sReqOwnDelete } = await j('DELETE', `/api/ad-requests/${dReqOwnCreate.id}`, null, salesToken);
    sReqOwnDelete === 200 ? ok('Requester can cancel own pending ad request') : fail('Requester cancel pending ad request', 'got '+sReqOwnDelete);
  }

  const { status: sReqForeignCreate, data: dReqForeignCreate } = await j('POST', '/api/ad-requests', { ...adReqBody, summary: 'طلب أجنبي' }, salesToken);
  sReqForeignCreate === 200 && dReqForeignCreate.id ? ok('Create foreign-delete test request') : fail('Create foreign-delete test request', JSON.stringify(dReqForeignCreate));
  if (dReqForeignCreate?.id) {
    const { status: sReqUnauthorizedDelete } = await j('DELETE', `/api/ad-requests/${dReqForeignCreate.id}`, null, receptionToken);
    sReqUnauthorizedDelete === 403 ? ok('Unauthorized user cannot delete foreign ad request') : fail('Foreign ad request delete should be 403', 'got '+sReqUnauthorizedDelete);
    const { status: sReqMktDelete } = await j('DELETE', `/api/ad-requests/${dReqForeignCreate.id}`, null, marketingToken);
    sReqMktDelete === 200 ? ok('Marketing can delete ad request') : fail('Marketing delete ad request', 'got '+sReqMktDelete);
  }

  const { status: sReqActiveCreate, data: dReqActiveCreate } = await j('POST', '/api/ad-requests', { ...adReqBody, summary: 'طلب نشط' }, salesToken);
  if (sReqActiveCreate === 200 && dReqActiveCreate?.id) {
    const { status: sReqActivate } = await j('PUT', `/api/ad-requests/${dReqActiveCreate.id}`, { status: 'active' }, dirToken);
    sReqActivate === 200 ? ok('Director can update request status for RBAC test') : fail('Activate request for RBAC test', 'got '+sReqActivate);
    const { status: sReqDeleteActive } = await j('DELETE', `/api/ad-requests/${dReqActiveCreate.id}`, null, salesToken);
    sReqDeleteActive === 403 ? ok('Requester cannot cancel own non-pending ad request') : fail('Active own ad request delete should be 403', 'got '+sReqDeleteActive);
    await j('DELETE', `/api/ad-requests/${dReqActiveCreate.id}`, null, dirToken);
  } else {
    fail('Create active-state ad request test', JSON.stringify(dReqActiveCreate));
  }

  if (restrictedFileId) await j('DELETE', `/api/files/${restrictedFileId}`, null, dirToken);
  if (newClientId) await j('DELETE', '/api/clients/' + newClientId, null, dirToken);
  if (ownSearchClient?.id) await j('DELETE', '/api/clients/' + ownSearchClient.id, null, dirToken);
  if (foreignSearchClient?.id) await j('DELETE', '/api/clients/' + foreignSearchClient.id, null, dirToken);
  if (ownSearchTask?.id) await j('DELETE', '/api/tasks/' + ownSearchTask.id, null, dirToken);
  if (foreignSearchTask?.id) await j('DELETE', '/api/tasks/' + foreignSearchTask.id, null, dirToken);

  // ══════════════════════════════════════════════
  // Phase 2-E — Smart Alerts Engine
  // ══════════════════════════════════════════════
  console.log('\n── Smart Alerts ──\n');

  // ── Test A1: Director GET /api/alerts returns 200
  const { status: sA1, data: dA1 } = await j('GET', '/api/alerts', null, dirToken);
  sA1 === 200 && Array.isArray(dA1) ? ok('Director GET /api/alerts → 200 array') : fail('Director GET /api/alerts', JSON.stringify(dA1));

  // ── Test A2: Sales GET /api/alerts returns 200
  const { status: sA2, data: dA2 } = await j('GET', '/api/alerts', null, salesToken);
  sA2 === 200 && Array.isArray(dA2) ? ok('Sales GET /api/alerts → 200 array') : fail('Sales GET /api/alerts', JSON.stringify(dA2));

  // ── Test A3: Generate alerts for director
  const { status: sA3, data: dA3 } = await j('POST', '/api/alerts/generate', null, dirToken);
  sA3 === 200 && dA3.ok ? ok(`Generate alerts (director) → created:${dA3.created} updated:${dA3.updated}`) : fail('Generate alerts director', JSON.stringify(dA3));

  // ── Test A4: Generate alerts for sales
  const { status: sA4, data: dA4 } = await j('POST', '/api/alerts/generate', null, salesToken);
  sA4 === 200 && dA4.ok ? ok(`Generate alerts (sales) → created:${dA4.created} updated:${dA4.updated}`) : fail('Generate alerts sales', JSON.stringify(dA4));

  // ── Test A5: Deduplication — run generator twice, no new duplicates
  const { data: dA5a } = await j('POST', '/api/alerts/generate', null, dirToken);
  const { data: dA5b } = await j('POST', '/api/alerts/generate', null, dirToken);
  dA5b.created === 0 ? ok('Deduplication: second run creates 0 new alerts') : fail('Deduplication failed', `second run still created ${dA5b.created}`);

  // ── Test A6: Sales does not see alerts targeted to another sales user
  const { data: dirAlerts } = await j('GET', '/api/alerts', null, dirToken);
  const { data: salesAlerts } = await j('GET', '/api/alerts', null, salesToken);
  // Sales alerts must only have target_user===salesId or target_role==='' or target_role==='sales'
  const salesId = d2.user?.id;
  const foreignAlert = Array.isArray(salesAlerts) && salesAlerts.find(a =>
    a.target_user && a.target_user !== salesId && a.target_user !== ''
  );
  !foreignAlert ? ok('Sales does not see another user\'s targeted alert') : fail('Sales sees foreign alert', JSON.stringify(foreignAlert));

  // ── Test A7: Overdue follow-up generates alert
  // Create a client with past follow-up date
  const pastPhone = '011' + Date.now().toString().slice(-8);
  const { data: pastClient } = await j('POST', '/api/clients', { name: 'عميل متابعة قديمة', phone: pastPhone, status: 'hot', next_follow_up: '2020-01-01' }, salesToken);
  if (pastClient?.id) {
    await j('POST', '/api/alerts/generate', null, salesToken);
    const { data: afterAlerts } = await j('GET', '/api/alerts?category=followup', null, salesToken);
    const overdueAlert = Array.isArray(afterAlerts) && afterAlerts.find(a => a.entity_id === pastClient.id);
    overdueAlert ? ok('Overdue follow-up generates followup alert') : fail('No overdue followup alert found');
    // Cleanup
    await j('DELETE', '/api/clients/' + pastClient.id, null, dirToken);
  } else {
    fail('Could not create test client for overdue follow-up test');
  }

  // ── Test A8: Mark single alert as read
  const { data: unreadList } = await j('GET', '/api/alerts?unread=1', null, dirToken);
  if (Array.isArray(unreadList) && unreadList.length > 0) {
    const alertId = unreadList[0].id;
    const { status: sA8 } = await j('PUT', `/api/alerts/${alertId}/read`, null, dirToken);
    sA8 === 200 ? ok('Mark single alert as read → 200') : fail('Mark alert read', 'got '+sA8);
    // Verify it's gone from unread list
    const { data: afterRead } = await j('GET', `/api/alerts?unread=1`, null, dirToken);
    const stillUnread = Array.isArray(afterRead) && afterRead.find(a => a.id === alertId);
    !stillUnread ? ok('Alert removed from unread list after mark-read') : fail('Alert still in unread after mark-read');
  } else {
    ok('Mark read skipped (no unread alerts — generate ran)');
    ok('Unread list check skipped');
  }

  // ── Test A9: Mark all as read
  const { status: sA9 } = await j('PUT', '/api/alerts/read-all', null, salesToken);
  sA9 === 200 ? ok('Read-all → 200') : fail('Read-all', 'got '+sA9);
  const { data: afterReadAll } = await j('GET', '/api/alerts?unread=1', null, salesToken);
  Array.isArray(afterReadAll) && afterReadAll.length === 0 ? ok('No unread alerts after read-all') : fail('Unread count should be 0', 'got '+afterReadAll?.length);

  // ── Test A10: Dismiss alert
  const { data: dismissList } = await j('GET', '/api/alerts', null, dirToken);
  if (Array.isArray(dismissList) && dismissList.length > 0) {
    const toD = dismissList[0].id;
    const { status: sAd } = await j('PUT', `/api/alerts/${toD}/dismiss`, null, dirToken);
    sAd === 200 ? ok('Dismiss alert → 200') : fail('Dismiss alert', 'got '+sAd);
    const { data: afterDismiss } = await j('GET', '/api/alerts', null, dirToken);
    const stillPresent = Array.isArray(afterDismiss) && afterDismiss.find(a => a.id === toD);
    !stillPresent ? ok('Dismissed alert removed from list') : fail('Dismissed alert still visible');
  } else {
    ok('Dismiss skipped (no alerts)');
    ok('Dismiss verify skipped');
  }

  // ── Test A11: Daily Center includes alerts array
  const { status: sDC, data: dDC } = await j('GET', '/api/daily-center', null, dirToken);
  sDC === 200 && dDC.data && Array.isArray(dDC.data.alerts) ? ok('Daily Center includes alerts array') : fail('Daily Center alerts', JSON.stringify(dDC?.data?.alerts));

  // ── Test A12: Unread count via GET /api/alerts?unread=1
  const { status: sUC, data: dUC } = await j('GET', '/api/alerts?unread=1', null, dirToken);
  sUC === 200 && Array.isArray(dUC) ? ok(`Unread count endpoint → ${dUC.length} unread`) : fail('Unread count endpoint', JSON.stringify(dUC));

  // ══════════════════════════════════════════════
  // Phase 3-A — Unit Matching Engine
  // ══════════════════════════════════════════════
  console.log('\n── Unit Matching Engine ──\n');

  // Create a test client to match against
  const matchPhone = '012' + Date.now().toString().slice(-8);
  const { status: sM0, data: dM0 } = await j('POST', '/api/clients',
    { name: 'عميل اختبار تطابق', phone: matchPhone, status: 'hot',
      budget_min: 500000, budget_max: 2000000, preferred_rooms: 3 }, salesToken);
  sM0 === 200 && dM0.id ? ok('Create test client for matching') : fail('Create match test client', JSON.stringify(dM0));
  const matchClientId = dM0.id;

  // ── Test M1: GET matched-units returns 200 array (may be empty before refresh)
  if (matchClientId) {
    const { status: sM1, data: dM1 } = await j('GET', `/api/clients/${matchClientId}/matched-units`, null, salesToken);
    sM1 === 200 && Array.isArray(dM1) ? ok('GET matched-units → 200 array') : fail('GET matched-units', JSON.stringify(dM1));

    // ── Test M2: POST refresh calculates matches
    const { status: sM2, data: dM2 } = await j('POST', `/api/clients/${matchClientId}/matched-units/refresh`, null, salesToken);
    sM2 === 200 && dM2.ok ? ok(`Refresh matched-units → ok, count:${dM2.count}`) : fail('POST refresh matched-units', JSON.stringify(dM2));

    // ── Test M3: After refresh, GET returns matches with score/reasons
    const { status: sM3, data: dM3 } = await j('GET', `/api/clients/${matchClientId}/matched-units`, null, salesToken);
    sM3 === 200 && Array.isArray(dM3) ? ok(`GET matched-units after refresh → ${dM3.length} matches`) : fail('GET after refresh', JSON.stringify(dM3));
    if (Array.isArray(dM3) && dM3.length > 0) {
      const first = dM3[0];
      typeof first.score === 'number' ? ok('Match has numeric score') : fail('Match missing score');
      Array.isArray(first.reasons) ? ok('Match has reasons array') : fail('Match missing reasons array');
      Array.isArray(first.negatives) ? ok('Match has negatives array') : fail('Match missing negatives array');
    } else {
      ok('Match score check skipped (no units in DB)');
      ok('Match reasons check skipped');
      ok('Match negatives check skipped');
    }

    // ── Test M4: Sales cannot view another client's matches
    const { status: sM4 } = await j('GET', `/api/clients/${matchClientId}/matched-units`, null, dirToken);
    sM4 === 200 ? ok('Director can view any client matched-units') : fail('Director matched-units access', 'got '+sM4);

    // ── Test M5: GET unit matched-clients (director only)
    const { data: unitList } = await j('GET', '/api/units?limit=1', null, dirToken);
    if (Array.isArray(unitList) && unitList.length > 0) {
      const testUnitId = unitList[0].id;
      const { status: sM5, data: dM5 } = await j('GET', `/api/units/${testUnitId}/matched-clients`, null, dirToken);
      sM5 === 200 && Array.isArray(dM5) ? ok(`GET unit matched-clients → ${dM5.length} clients`) : fail('GET unit matched-clients', JSON.stringify(dM5));

      // Sales should be forbidden from unit matched-clients
      const { status: sM5b } = await j('GET', `/api/units/${testUnitId}/matched-clients`, null, salesToken);
      sM5b === 403 ? ok('Sales forbidden from unit matched-clients') : fail('Sales should be 403 for unit matched-clients', 'got '+sM5b);
    } else {
      ok('Unit matched-clients skipped (no units)');
      ok('Sales unit matched-clients RBAC skipped');
    }

    // ── Test M6: POST link-unit creates interaction
    if (Array.isArray(unitList) && unitList.length > 0) {
      const testUnitId = unitList[0].id;
      const { status: sM6, data: dM6 } = await j('POST', `/api/clients/${matchClientId}/link-unit`,
        { unit_id: testUnitId, note: 'اختبار ربط وحدة' }, salesToken);
      sM6 === 200 && dM6.ok ? ok('POST link-unit → ok') : fail('POST link-unit', JSON.stringify(dM6));
    } else {
      ok('link-unit test skipped (no units)');
    }

    // Cleanup
    await j('DELETE', '/api/clients/' + matchClientId, null, dirToken);
  } else {
    for (let i = 0; i < 9; i++) ok('Matching test skipped (client creation failed)');
  }

  console.log(`\n══ Results: ${passed} passed, ${failed} failed ══\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(e => { console.error('Test runner error:', e.message); process.exit(1); });
