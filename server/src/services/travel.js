const crypto = require('crypto');
const { pool, tx, HttpError } = require('../db');
const { fyOf, fyLabel, todayStr, parseD } = require('../rules');
const ledger = require('./ledger');
const { notify, audit } = require('./notify');
const { getSignerCredentials, recordDigitalSignature } = require('./signer');

const TRAVEL_STEPS = [
  { key: 'HOD', role: 'HOD', label: 'HoD Recommendation' },
  { key: 'ACCOUNTS_AR', role: 'ACCOUNTS_AR', label: 'Accounts (AR) Verification & Sanction' },
  { key: 'DEAN_FAA', role: 'DEAN_FAA', label: 'Dean (FAA) Approval' },
  { key: 'DIRECTOR', role: 'DIRECTOR', label: 'Director Final Approval' },
];

function validateTravelPayload(p) {
  const errs = [];
  if (!p.event_name || !String(p.event_name).trim()) errs.push('Conference / Workshop / Event name is required');
  if (!['National', 'International'].includes(p.event_type)) errs.push('Choose National or International event type');
  const numGte0 = (v, name) => {
    if (v !== undefined && v !== null && v !== '') {
      if (isNaN(Number(v)) || Number(v) < 0) errs.push(`${name} must be a valid non-negative amount`);
    }
  };
  numGte0(p.est_registration, 'Registration fee');
  numGte0(p.est_airfare, 'Airfare');
  numGte0(p.est_hotel, 'Hotel');
  numGte0(p.est_daily_allowance, 'Daily allowance');
  numGte0(p.est_misc, 'Miscellaneous expenses');
  numGte0(p.advance_amount_required, 'Advance amount required');
  return errs;
}

const n = (v) => Number(v || 0);

async function createOrUpdate(user, payload, id = null) {
  const errs = validateTravelPayload(payload);
  if (errs.length) throw new HttpError(400, 'Please fix form errors', errs);

  return tx(async (c) => {
    const account = await ledger.getActiveAccount(user.id, c);
    if (!account) throw new HttpError(400, 'You have no CPDA account in the active block. Contact Accounts.');

    const fy = fyOf(todayStr());
    const reg = n(payload.est_registration);
    const air = n(payload.est_airfare);
    const hot = n(payload.est_hotel);
    const da = n(payload.est_daily_allowance);
    const misc = n(payload.est_misc);
    const totalEst = Math.round((reg + air + hot + da + misc) * 100) / 100;
    const advReq = n(payload.advance_amount_required);
    const advEnt = Math.round(totalEst * 0.8 * 100) / 100;

    let travelId = id;
    if (!id) {
      const formNo = (await c.query("SELECT 'PDA/TRAVEL/' || $1::text || '/' || LPAD(nextval('travel_seq')::text, 4, '0') AS n", [fyLabel(fy)])).rows[0].n;
      const { rows } = await c.query(
        `INSERT INTO travel_forms(
           form_no, user_id, account_id, fy, block_label, event_name, event_type,
           event_start, event_end, venue, country, purpose_type, purpose_other,
           leave_from, leave_to, leave_days, prefix_from, prefix_to, prefix_days,
           suffix_from, suffix_to, suffix_days, semester_working_days, teaching_arrangements,
           leave_type, detailed_schedule, est_registration, est_registration_details,
           est_airfare, est_airfare_details, est_hotel, est_hotel_details,
           est_daily_allowance, est_daily_allowance_details, est_misc, est_misc_details,
           total_estimated_amount, advance_amount_required, advance_entitled_amount,
           prior_conferences, cert_not_superannuating, cert_true_info, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,'DRAFT') RETURNING id`,
        [
          formNo, user.id, account.id, fy, account.block_label, payload.event_name.trim(), payload.event_type,
          payload.event_start || null, payload.event_end || null, payload.venue || null, payload.country || 'India',
          payload.purpose_type || 'Presenting paper/Poster', payload.purpose_other || null,
          payload.leave_from || null, payload.leave_to || null, n(payload.leave_days),
          payload.prefix_from || null, payload.prefix_to || null, n(payload.prefix_days),
          payload.suffix_from || null, payload.suffix_to || null, n(payload.suffix_days),
          n(payload.semester_working_days), payload.teaching_arrangements || null,
          payload.leave_type || 'Special Casual Leave', payload.detailed_schedule || null,
          reg, payload.est_registration_details || null,
          air, payload.est_airfare_details || null,
          hot, payload.est_hotel_details || null,
          da, payload.est_daily_allowance_details || null,
          misc, payload.est_misc_details || null,
          totalEst, advReq, advEnt,
          payload.prior_conferences || null, !!payload.cert_not_superannuating, payload.cert_true_info !== false,
        ]
      );
      travelId = rows[0].id;
    } else {
      const { rows } = await c.query('SELECT * FROM travel_forms WHERE id=$1 FOR UPDATE', [id]);
      const tf = rows[0];
      if (!tf) throw new HttpError(404, 'Travel form not found');
      if (tf.user_id !== user.id) throw new HttpError(403, 'Not your travel form');
      if (!['DRAFT', 'RETURNED'].includes(tf.status)) throw new HttpError(400, 'Only draft or returned forms can be edited');

      await c.query(
        `UPDATE travel_forms SET
           event_name=$1, event_type=$2, event_start=$3, event_end=$4, venue=$5, country=$6,
           purpose_type=$7, purpose_other=$8, leave_from=$9, leave_to=$10, leave_days=$11,
           prefix_from=$12, prefix_to=$13, prefix_days=$14, suffix_from=$15, suffix_to=$16, suffix_days=$17,
           semester_working_days=$18, teaching_arrangements=$19, leave_type=$20, detailed_schedule=$21,
           est_registration=$22, est_registration_details=$23, est_airfare=$24, est_airfare_details=$25,
           est_hotel=$26, est_hotel_details=$27, est_daily_allowance=$28, est_daily_allowance_details=$29,
           est_misc=$30, est_misc_details=$31, total_estimated_amount=$32, advance_amount_required=$33,
           advance_entitled_amount=$34, prior_conferences=$35, cert_not_superannuating=$36, cert_true_info=$37,
           updated_at=now() WHERE id=$38`,
        [
          payload.event_name.trim(), payload.event_type, payload.event_start || null, payload.event_end || null,
          payload.venue || null, payload.country || 'India', payload.purpose_type || 'Presenting paper/Poster', payload.purpose_other || null,
          payload.leave_from || null, payload.leave_to || null, n(payload.leave_days),
          payload.prefix_from || null, payload.prefix_to || null, n(payload.prefix_days),
          payload.suffix_from || null, payload.suffix_to || null, n(payload.suffix_days),
          n(payload.semester_working_days), payload.teaching_arrangements || null,
          payload.leave_type || 'Special Casual Leave', payload.detailed_schedule || null,
          reg, payload.est_registration_details || null,
          air, payload.est_airfare_details || null,
          hot, payload.est_hotel_details || null,
          da, payload.est_daily_allowance_details || null,
          misc, payload.est_misc_details || null,
          totalEst, advReq, advEnt,
          payload.prior_conferences || null, !!payload.cert_not_superannuating, payload.cert_true_info !== false,
          id,
        ]
      );
    }

    await audit(c, user, id ? 'travel_form.update' : 'travel_form.create', 'travel_form', travelId, { total: totalEst });
    return travelId;
  });
}

async function submit(user, id) {
  return tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM travel_forms WHERE id=$1 FOR UPDATE', [id]);
    const tf = rows[0];
    if (!tf) throw new HttpError(404, 'Travel form not found');
    if (tf.user_id !== user.id) throw new HttpError(403, 'Not your travel form');
    if (!['DRAFT', 'RETURNED'].includes(tf.status)) throw new HttpError(400, 'Form has already been submitted');

    const nextStatus = user.role === 'HOD' ? 'PENDING_AR' : 'PENDING_HOD';
    const nextStep = user.role === 'HOD' ? 1 : 0;

    await c.query(
      'UPDATE travel_forms SET status=$1, current_step=$2, submitted_at=now(), updated_at=now() WHERE id=$3',
      [nextStatus, nextStep, id]
    );

    const { rows: apprRows } = await c.query(
      `INSERT INTO travel_form_approvals(travel_form_id, step_key, step_label, actor_id, actor_name, actor_role, decision, comment)
       VALUES ($1, 'SUBMIT', 'Submitted by Faculty', $2, $3, $4, 'SUBMITTED', 'Travel & Leave sanction requested') RETURNING id`,
      [id, user.id, user.name, user.role]
    );

    try {
      const creds = getSignerCredentials(user);
      await recordDigitalSignature(c, {
        travel_form_id: id,
        approval_id: apprRows[0].id,
        user,
        certInfo: creds,
        signedPdfBuffer: Buffer.from(`TRAVEL|${id}|${tf.form_no}|${tf.total_estimated_amount}|${user.id}|${Date.now()}`),
      });
    } catch (_) {}

    // Notify HOD or AR
    if (nextStep === 0) {
      const { rows: hods } = await c.query("SELECT id FROM users WHERE role='HOD' AND active AND department_id=$1", [user.department_id]);
      await notify(c, hods.map((h) => h.id), `${tf.form_no}: New travel & leave form from ${user.name} awaiting HoD recommendation`, id);
    } else {
      const { rows: ars } = await c.query("SELECT id FROM users WHERE role='ACCOUNTS_AR' AND active");
      await notify(c, ars.map((a) => a.id), `${tf.form_no}: Travel form from ${user.name} awaiting Accounts AR sanction`, id);
    }

    await audit(c, user, 'travel_form.submit', 'travel_form', id, { form_no: tf.form_no, total: tf.total_estimated_amount });
    return { ok: true, id, form_no: tf.form_no };
  });
}

async function act(user, id, body) {
  const { action, comment } = body;
  return tx(async (c) => {
    const { rows } = await c.query('SELECT * FROM travel_forms WHERE id=$1 FOR UPDATE', [id]);
    const tf = rows[0];
    if (!tf) throw new HttpError(404, 'Travel form not found');
    if (!['PENDING_HOD', 'PENDING_AR'].includes(tf.status)) throw new HttpError(400, 'Travel form is not awaiting any action');

    const faculty = (await c.query('SELECT * FROM users WHERE id=$1', [tf.user_id])).rows[0];
    const isHod = user.role === 'HOD' && tf.status === 'PENDING_HOD';
    const isAr = (user.role === 'ACCOUNTS_AR' || user.role === 'A_SECTION') && tf.status === 'PENDING_AR';
    const isDeanDir = ['DEAN_FAA', 'DIRECTOR', 'ADMIN'].includes(user.role);

    if (!isHod && !isAr && !isDeanDir) throw new HttpError(403, 'You are not authorized to act at this stage');
    if (!['approve', 'reject', 'return'].includes(action)) throw new HttpError(400, 'Unknown action');
    if (action !== 'approve' && !(comment && String(comment).trim())) throw new HttpError(400, 'Comment required to reject or return');

    let decisionNote = comment ? String(comment).trim() : null;

    if (action === 'reject') {
      await c.query("UPDATE travel_forms SET status='REJECTED', updated_at=now() WHERE id=$1", [id]);
      await notify(c, [tf.user_id], `${tf.form_no}: Travel form was rejected by ${user.role}: ${decisionNote}`, id);
    } else if (action === 'return') {
      await c.query("UPDATE travel_forms SET status='RETURNED', updated_at=now() WHERE id=$1", [id]);
      await notify(c, [tf.user_id], `${tf.form_no}: Travel form was returned for correction: ${decisionNote}`, id);
    } else if (isHod) {
      // HOD Recommends -> forwards to Accounts (AR)
      const rec = body.hod_recommended_amount !== undefined && body.hod_recommended_amount !== ''
        ? Number(body.hod_recommended_amount)
        : Number(tf.total_estimated_amount);
      await c.query(
        "UPDATE travel_forms SET status='PENDING_AR', current_step=1, hod_recommended_amount=$1, hod_remarks=$2, updated_at=now() WHERE id=$3",
        [rec, comment || null, id]
      );
      decisionNote = `Recommended Rs. ${rec.toLocaleString('en-IN')}` + (decisionNote ? ` - ${decisionNote}` : '');
      const { rows: ars } = await c.query("SELECT id FROM users WHERE role='ACCOUNTS_AR' AND active");
      await notify(c, ars.map((a) => a.id), `${tf.form_no}: Travel form recommended by HoD, awaiting Accounts sanction`, id);
      await notify(c, [tf.user_id], `${tf.form_no}: Cleared HoD recommendation, forwarded to Accounts AR`, id);
    } else if (isAr) {
      // Accounts AR Sanction
      const sanc = body.sanctioned_amount !== undefined && body.sanctioned_amount !== ''
        ? Number(body.sanctioned_amount)
        : Number(tf.hod_recommended_amount || tf.total_estimated_amount);
      if (!(sanc > 0)) throw new HttpError(400, 'Sanctioned amount must be greater than zero');
      const rem = body.sanction_remarks || comment || null;
      await c.query(
        "UPDATE travel_forms SET status='AR_APPROVED', current_step=2, sanctioned_amount=$1, sanction_remarks=$2, sanctioned_by=$3, sanctioned_at=now(), updated_at=now() WHERE id=$4",
        [sanc, rem, user.id, id]
      );
      decisionNote = `Sanctioned Rs. ${sanc.toLocaleString('en-IN')}` + (rem ? ` - ${rem}` : '');
      await notify(c, [tf.user_id], `${tf.form_no}: Sanctioned by Accounts AR for Rs. ${sanc.toLocaleString('en-IN')}`, id);
    }

    const { rows: apprRows } = await c.query(
      `INSERT INTO travel_form_approvals(travel_form_id, step_key, step_label, actor_id, actor_name, actor_role, decision, comment, amount_recommended, amount_sanctioned)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        id,
        isHod ? 'HOD' : isAr ? 'ACCOUNTS_AR' : 'DIRECTOR',
        isHod ? 'HoD Recommendation' : isAr ? 'Accounts AR Sanction' : 'Director Sanction',
        user.id,
        user.name,
        user.role,
        action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'RETURNED',
        decisionNote,
        isHod ? Number(body.hod_recommended_amount || tf.total_estimated_amount) : null,
        isAr ? Number(body.sanctioned_amount || tf.total_estimated_amount) : null,
      ]
    );

    try {
      const creds = getSignerCredentials(user);
      await recordDigitalSignature(c, {
        travel_form_id: id,
        approval_id: apprRows[0].id,
        user,
        certInfo: creds,
        signedPdfBuffer: Buffer.from(`TRAVEL_ACT|${id}|${tf.form_no}|${action}|${user.id}|${Date.now()}`),
      });
    } catch (_) {}

    await audit(c, user, `travel_form.${action}`, 'travel_form', id, { note: decisionNote });
    return { ok: true };
  });
}

async function addAttachment(user, travelFormId, file) {
  const { rows } = await pool.query('SELECT user_id, status FROM travel_forms WHERE id=$1', [travelFormId]);
  if (!rows[0]) throw new HttpError(404, 'Travel form not found');
  if (rows[0].user_id !== user.id) throw new HttpError(403, 'Not your travel form');
  if (!['DRAFT', 'RETURNED'].includes(rows[0].status)) throw new HttpError(400, 'Cannot add attachments after submission');

  const okTypes = { 'application/pdf': [0x25, 0x50, 0x44, 0x46], 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] };
  const sig = okTypes[file.mimetype];
  if (!sig || !sig.every((b, i) => file.buffer[i] === b)) throw new HttpError(400, 'Only genuine PDF, JPG or PNG files are allowed');

  const sha = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const { rows: a } = await pool.query(
    `INSERT INTO travel_form_attachments(travel_form_id, file_name, mime_type, size_bytes, sha256, content, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, file_name, size_bytes, sha256`,
    [travelFormId, file.originalname, file.mimetype, file.size, sha, file.buffer, user.id]
  );
  await audit(pool, user, 'travel_attachment.add', 'travel_form', travelFormId, { file: file.originalname, sha256: sha });
  return a[0];
}

async function loadFull(id, user) {
  const { rows } = await pool.query('SELECT * FROM travel_forms WHERE id=$1', [id]);
  const form = rows[0];
  if (!form) throw new HttpError(404, 'Travel form not found');

  const { rows: f } = await pool.query(
    `SELECT u.id, u.name, u.emp_code, u.designation, u.email, u.department_id, d.code AS dept_code, d.name AS dept_name
     FROM users u LEFT JOIN departments d ON d.id=u.department_id WHERE u.id=$1`,
    [form.user_id]
  );
  const faculty = f[0];

  const PRIV = ['ACCOUNTS_AR', 'ACCOUNTS_JUNIOR', 'REGISTRAR', 'DEAN_FAA', 'DIRECTOR', 'ADMIN', 'A_SECTION'];
  const canView = form.user_id === user.id || PRIV.includes(user.role) || (user.role === 'HOD' && user.department_id === faculty.department_id);
  if (!canView) throw new HttpError(403, 'You cannot view this travel form');

  const [att, appr, acc] = await Promise.all([
    pool.query('SELECT id, file_name, mime_type, size_bytes, sha256, uploaded_at FROM travel_form_attachments WHERE travel_form_id=$1 ORDER BY id', [id]),
    pool.query('SELECT * FROM travel_form_approvals WHERE travel_form_id=$1 ORDER BY id', [id]),
    pool.query('SELECT a.*, b.label AS block_label FROM cpda_accounts a JOIN cpda_blocks b ON b.id=a.block_id WHERE a.id=$1', [form.account_id]),
  ]);

  const summary = await ledger.summary(form.account_id);
  const mine = form.user_id === user.id;

  const can = {
    edit: mine && ['DRAFT', 'RETURNED'].includes(form.status),
    submit: mine && ['DRAFT', 'RETURNED'].includes(form.status),
    act: !mine && (
      (user.role === 'HOD' && user.department_id === faculty.department_id && form.status === 'PENDING_HOD') ||
      (['ACCOUNTS_AR', 'A_SECTION'].includes(user.role) && form.status === 'PENDING_AR') ||
      (['DEAN_FAA', 'DIRECTOR', 'ADMIN'].includes(user.role) && ['PENDING_HOD', 'PENDING_AR'].includes(form.status))
    ),
    download: true,
  };

  return {
    form,
    faculty,
    account: acc.rows[0],
    attachments: att.rows,
    approvals: appr.rows,
    summary,
    steps: TRAVEL_STEPS,
    can,
  };
}

module.exports = {
  createOrUpdate,
  submit,
  act,
  addAttachment,
  loadFull,
  validateTravelPayload,
  TRAVEL_STEPS,
};

