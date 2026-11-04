const router = require('express').Router();
const multer = require('multer');
const { pool, HttpError } = require('../db');
const { auth, ah, requireRole } = require('../middleware/auth');
const travel = require('../services/travel');
const { travelPdfStream, renderTravelPdf } = require('../services/travelPdf');
const { signPdfBuffer } = require('../services/signer');
const { audit } = require('../services/notify');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const FACULTY_ROLES = ['FACULTY', 'HOD'];
const PRIV = ['ACCOUNTS_AR', 'ACCOUNTS_JUNIOR', 'REGISTRAR', 'DEAN_FAA', 'DIRECTOR', 'ADMIN', 'A_SECTION'];

router.use(auth);

/**
 * List travel forms with filtering
 */
router.get('/', ah(async (req, res) => {
  const u = req.user;
  const scope = req.query.scope || 'mine';
  let where = '';
  const params = [];

  if (scope === 'mine') {
    where = 'WHERE tf.user_id = $1';
    params.push(u.id);
  } else if (scope === 'inbox') {
    if (u.role === 'HOD') {
      where = 'WHERE tf.status = $1 AND u.department_id = $2 AND tf.user_id <> $3';
      params.push('PENDING_HOD', u.department_id, u.id);
    } else if (['ACCOUNTS_AR', 'A_SECTION'].includes(u.role)) {
      where = 'WHERE tf.status = $1';
      params.push('PENDING_AR');
    } else {
      return res.json([]);
    }
  } else {
    // All travel forms
    if (PRIV.includes(u.role)) {
      where = "WHERE tf.status <> 'DRAFT'";
    } else if (u.role === 'HOD') {
      where = "WHERE tf.status <> 'DRAFT' AND u.department_id = $1";
      params.push(u.department_id);
    } else {
      throw new HttpError(403, 'Not allowed');
    }

    if (req.query.faculty_id) {
      params.push(Number(req.query.faculty_id));
      where += ` AND tf.user_id = $${params.length}`;
    }
    if (req.query.status) {
      params.push(req.query.status);
      where += ` AND tf.status = $${params.length}`;
    }
  }

  const { rows } = await pool.query(
    `SELECT tf.*, u.name AS faculty_name, u.emp_code, d.code AS dept_code
     FROM travel_forms tf JOIN users u ON u.id = tf.user_id
     LEFT JOIN departments d ON d.id = u.department_id
     ${where} ORDER BY tf.updated_at DESC LIMIT 200`,
    params
  );
  res.json(rows);
}));

/**
 * Get travel form details
 */
router.get('/:id', ah(async (req, res) => {
  res.json(await travel.loadFull(Number(req.params.id), req.user));
}));

/**
 * Create new travel form draft
 */
router.post('/', requireRole(...FACULTY_ROLES), ah(async (req, res) => {
  const id = await travel.createOrUpdate(req.user, req.body);
  res.status(201).json({ id });
}));

/**
 * Update existing travel form draft
 */
router.put('/:id', requireRole(...FACULTY_ROLES), ah(async (req, res) => {
  const id = await travel.createOrUpdate(req.user, req.body, Number(req.params.id));
  res.json({ id });
}));

/**
 * Submit travel form to workflow
 */
router.post('/:id/submit', requireRole(...FACULTY_ROLES), ah(async (req, res) => {
  res.json(await travel.submit(req.user, Number(req.params.id)));
}));

/**
 * Approver action (HOD recommend / AR sanction / Dean/Director approval)
 */
router.post('/:id/action', ah(async (req, res) => {
  res.json(await travel.act(req.user, Number(req.params.id), req.body || {}));
}));

/**
 * Upload invitation/acceptance letter
 */
router.post('/:id/attachments', requireRole(...FACULTY_ROLES), upload.single('file'), ah(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file received');
  res.status(201).json(await travel.addAttachment(req.user, Number(req.params.id), req.file));
}));

/**
 * Download Combined Travel & Leave Sanction Form PDF (matches PDA Form.pdf)
 */
router.get('/:id/pdf', ah(async (req, res) => {
  const d = await travel.loadFull(Number(req.params.id), req.user);
  if (!d.can.download) throw new HttpError(403, 'Not authorized to download this form');

  await audit(pool, req.user, 'travel_form.download_pdf', 'travel_form', d.form.id);

  res.setHeader('Content-Type', 'application/pdf');
  const safeNo = (d.form.form_no || 'travel-' + d.form.id).replace(/[^a-zA-Z0-9_-]/g, '-');
  res.setHeader('Content-Disposition', `${req.query.inline ? 'inline' : 'attachment'}; filename="IITRopar-Travel-Form-${safeNo}.pdf"`);

  if (req.query.signed === '1' || d.form.status !== 'DRAFT') {
    const rawBuf = await renderTravelPdf(d);
    const latestApprover = [...d.approvals].reverse().find((a) => a.decision === 'APPROVED') || {
      id: d.form.user_id,
      name: d.faculty.name,
      role: 'FACULTY',
      emp_code: d.faculty.emp_code,
    };
    const signed = await signPdfBuffer(rawBuf, latestApprover, {
      reason: `IIT Ropar Travel & Leave Sanction ${d.form.form_no || d.form.id}`,
      location: 'IIT Ropar',
    });
    res.setHeader('X-Signed-By', latestApprover.name || 'IIT Ropar Signer');
    res.setHeader('X-Signature-SHA256', signed.sha256);
    return res.end(signed.signedPdf);
  }

  travelPdfStream(res, d);
}));

module.exports = router;

