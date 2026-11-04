import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { ErrorBox, Field, Loading, PageHead, StatusBadge, fmtDT, fmtDate, money, useLoad } from '../../ui.jsx';

export default function TravelDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const { data: d, loading, error, reload } = useLoad(() => api(`/travel-forms/${id}`), [id]);
  const sigs = useLoad(() => api(`/signatures/travel/${id}`).catch(() => []), [id]);

  const [comment, setComment] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [sancAmount, setSancAmount] = useState('');
  const [sancRemarks, setSancRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState(null);

  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;

  const { form: tf, faculty, account, approvals, attachments, summary, can } = d;

  const isHod = user.role === 'HOD' && tf.status === 'PENDING_HOD';
  const isAr = (user.role === 'ACCOUNTS_AR' || user.role === 'A_SECTION') && tf.status === 'PENDING_AR';
  const isDir = ['DEAN_FAA', 'DIRECTOR', 'ADMIN'].includes(user.role);

  const goAction = async (action) => {
    setBusy(true);
    setActError(null);
    try {
      await api(`/travel-forms/${tf.id}/action`, {
        method: 'POST',
        body: {
          action,
          comment,
          hod_recommended_amount: isHod && recAmount ? Number(recAmount) : undefined,
          sanctioned_amount: isAr && sancAmount ? Number(sancAmount) : undefined,
          sanction_remarks: isAr ? (sancRemarks || comment) : undefined,
        },
      });
      setComment('');
      reload();
    } catch (e) {
      setActError(e);
    } finally {
      setBusy(false);
    }
  };

  const advanceEntitled = Math.round(Number(tf.total_estimated_amount || 0) * 0.8);

  return (
    <>
      <PageHead
        title={tf.event_name}
        sub={`${tf.form_no || 'Draft'} - ${tf.event_type} Travel - ${faculty.name} (${faculty.dept_code})`}
      >
        <StatusBadge status={tf.status} />{' '}
        {can.edit && <Link className="btn" to={`/travel-forms/${tf.id}/edit`}>Edit Form</Link>}{' '}
        <a className="btn" href={`/api/travel-forms/${tf.id}/pdf?inline=1`} target="_blank" rel="noreferrer">View PDF</a>{' '}
        <a className="btn" href={`/api/travel-forms/${tf.id}/pdf`} download>Download PDF</a>{' '}
        <a className="btn primary" href={`/api/travel-forms/${tf.id}/pdf?signed=1`} download title="Download cryptographically signed PDF">
          Download Signed PDF (Verifiable)
        </a>{' '}
        <button className="btn" onClick={() => nav(-1)}>Back</button>
      </PageHead>

      <div className="cols">
        <div>
          {can.act && (
            <div className="panel" style={{ borderColor: 'var(--blue)', marginBottom: 20 }}>
              <h3>
                {isHod && 'HoD Action: Recommend Travel Request'}
                {isAr && 'Accounts AR Action: Review & Determine Sanction'}
                {isDir && 'Administrative Sanction / Approval'}
              </h3>
              <ErrorBox error={actError} />

              {isHod && (
                <Field label="Recommended Amount (Rs)" hint={`Estimated Total: ${money(tf.total_estimated_amount)}`}>
                  <input
                    type="number"
                    value={recAmount || tf.total_estimated_amount}
                    onChange={(e) => setRecAmount(e.target.value)}
                  />
                </Field>
              )}

              {isAr && (
                <>
                  <div className="alert ok" style={{ marginBottom: 12 }}>
                    <b>Accounts Verification:</b> CPDA Balance: {money(summary?.balance)} | Block Grant: {money(summary?.total_grant)} | Utilized: {money(summary?.expenditure)}
                  </div>
                  <div className="grid2">
                    <Field label="Sanctioned Amount (Rs)" hint={`Recommended: ${money(tf.hod_recommended_amount || tf.total_estimated_amount)}`}>
                      <input
                        type="number"
                        value={sancAmount || tf.hod_recommended_amount || tf.total_estimated_amount}
                        onChange={(e) => setSancAmount(e.target.value)}
                      />
                    </Field>
                    <Field label="Sanction Remarks / Justification for Reduction">
                      <input
                        value={sancRemarks}
                        onChange={(e) => setSancRemarks(e.target.value)}
                        placeholder="e.g. Sanctioned subject to economy airfare ceiling"
                      />
                    </Field>
                  </div>
                </>
              )}

              <Field label="Comments / Remarks (required to reject or return)">
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Enter decision remarks..." />
              </Field>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn primary" disabled={busy} onClick={() => goAction('approve')}>
                  {isHod ? 'Recommend & Forward to Accounts' : isAr ? 'Sanction & Digitally Sign' : 'Approve'}
                </button>
                <button className="btn warn" disabled={busy} onClick={() => goAction('return')}>Return for Correction</button>
                <button className="btn danger" disabled={busy} onClick={() => goAction('reject')}>Reject</button>
              </div>
            </div>
          )}

          <div className="panel" style={{ marginBottom: 20 }}>
            <h3>Visit & Leave Summary</h3>
            <dl className="kv">
              <dt>Event</dt><dd><b>{tf.event_name}</b> ({tf.event_type})</dd>
              <dt>Event Dates</dt><dd>{fmtDate(tf.event_start)} to {fmtDate(tf.event_end)}</dd>
              <dt>Venue</dt><dd>{tf.venue || '-'}, {tf.country || 'India'}</dd>
              <dt>Purpose</dt><dd>{tf.purpose_type}{tf.purpose_other ? ' - ' + tf.purpose_other : ''}</dd>
              <dt>Leave Period</dt><dd>{fmtDate(tf.leave_from)} to {fmtDate(tf.leave_to)} ({tf.leave_days || 0} days, {tf.leave_type})</dd>
              <dt>Prefix / Suffix</dt><dd>Prefix: {tf.prefix_days || 0} days | Suffix: {tf.suffix_days || 0} days</dd>
              <dt>Semester Working Days</dt><dd>{tf.semester_working_days || 0} days</dd>
              <dt>Teaching Arrangements</dt><dd>{tf.teaching_arrangements || 'None specified'}</dd>
            </dl>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <h3>Estimated CPDA Expenditure Breakdown</h3>
            <div className="tablewrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Details</th>
                    <th className="num">Amount (Rs)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td>Registration Fee</td><td className="small muted">{tf.est_registration_details || '-'}</td><td className="num">{money(tf.est_registration)}</td></tr>
                  <tr><td>Airfare</td><td className="small muted">{tf.est_airfare_details || '-'}</td><td className="num">{money(tf.est_airfare)}</td></tr>
                  <tr><td>Hotel Accommodation</td><td className="small muted">{tf.est_hotel_details || '-'}</td><td className="num">{money(tf.est_hotel)}</td></tr>
                  <tr><td>Daily Allowance / Food Charges</td><td className="small muted">{tf.est_daily_allowance_details || '-'}</td><td className="num">{money(tf.est_daily_allowance)}</td></tr>
                  <tr><td>Miscellaneous (visa, insurance, local travel)</td><td className="small muted">{tf.est_misc_details || '-'}</td><td className="num">{money(tf.est_misc)}</td></tr>
                </tbody>
                <tfoot>
                  <tr><td colSpan="2"><b>Total Estimated Amount</b></td><td className="num"><b>{money(tf.total_estimated_amount)}</b></td></tr>
                  <tr><td colSpan="2" className="small muted">Advance Entitled (80%)</td><td className="num small muted">{money(advanceEntitled)}</td></tr>
                  <tr><td colSpan="2">Advance Amount Requested</td><td className="num" style={{ color: 'var(--blue)' }}><b>{money(tf.advance_amount_required)}</b></td></tr>
                  {tf.sanctioned_amount && (
                    <tr><td colSpan="2"><b>Sanctioned Amount (Accounts AR)</b></td><td className="num" style={{ color: 'var(--green)' }}><b>{money(tf.sanctioned_amount)}</b></td></tr>
                  )}
                </tfoot>
              </table>
            </div>
            {tf.sanction_remarks && (
              <div className="alert ok" style={{ marginTop: 12 }}>
                <b>Sanction Remarks:</b> {tf.sanction_remarks}
              </div>
            )}
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <h3>Supporting Attachments ({attachments.length})</h3>
            {attachments.length === 0 ? (
              <p className="muted">No invitation/acceptance letter attached.</p>
            ) : (
              <table className="t">
                <tbody>
                  {attachments.map((a) => (
                    <tr key={a.id}>
                      <td><b>{a.file_name}</b></td>
                      <td className="small muted">{Math.ceil(a.size_bytes / 1024)} KB</td>
                      <td className="small muted">sha256 {a.sha256.slice(0, 12)}...</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div>
          <div className="panel" style={{ marginBottom: 20 }}>
            <h3>Accounts Section Verification (IIT Ropar)</h3>
            <dl className="kv">
              <dt>Funds Allocated this Block</dt><dd className="num">{money(summary?.total_grant)}</dd>
              <dt>Funds Already Utilized</dt><dd className="num">{money(summary?.expenditure)}</dd>
              <dt>Funds Available as on Date</dt><dd className="num" style={{ color: 'var(--green)' }}><b>{money(summary?.balance)}</b></dd>
              <dt>Advance Entitled (80%)</dt><dd className="num">{money(advanceEntitled)}</dd>
            </dl>
          </div>

          <div className="panel" style={{ marginBottom: 20 }}>
            <h3>Sign-off & Approval Trail</h3>
            {approvals.length === 0 && <p className="muted">No actions recorded yet.</p>}
            {approvals.map((a) => (
              <div key={a.id} style={{ marginBottom: 12 }}>
                <b>{a.decision}</b> — {a.step_label}
                <div className="small muted">{a.actor_name} ({a.actor_role}), {fmtDT(a.created_at)}</div>
                {a.comment && <div className="small" style={{ marginTop: 2 }}>{a.comment}</div>}
              </div>
            ))}
          </div>

          {sigs.data && sigs.data.length > 0 && (
            <div className="panel" style={{ borderColor: 'var(--green)' }}>
              <h3>Cryptographic Digital Signatures ({sigs.data.length})</h3>
              <p className="small muted" style={{ marginTop: -4 }}>Compliant with ISO 32000-1 / Adobe PKCS#7 standard.</p>
              {sigs.data.map((s) => (
                <div key={s.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <b>{s.signer_name}</b>
                    <span style={{ color: 'var(--green)', fontWeight: 600 }}>{s.verification_status}</span>
                  </div>
                  <div className="small muted">Role: {s.signer_role} | {fmtDT(s.signing_time)}</div>
                  <div className="small muted">Fingerprint: {s.certificate_fingerprint ? s.certificate_fingerprint.slice(0, 24) + '...' : '-'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

