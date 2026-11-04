import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../App.jsx';
import { ClaimTable, ErrorBox, Loading, PageHead, STATUS_LABEL, StatusBadge, fmtDate, money, useLoad } from '../ui.jsx';

function StatusFilter({ value, onChange }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Filter by status" style={{ padding: 8, borderRadius: 6, border: '1px solid var(--line)' }}>
      <option value="">All statuses</option>
      {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      <option value="PENDING_AR">Pending AR Sanction</option>
      <option value="AR_APPROVED">AR Approved</option>
      <option value="AR_REJECTED">AR Rejected</option>
    </select>
  );
}

export function MyClaims() {
  const [tab, setTab] = useState('claims');
  const [status, setStatus] = useState('');
  const claims = useLoad(() => api(`/claims?scope=mine${status ? '&status=' + status : ''}`), [status]);
  const travel = useLoad(() => api('/travel-forms?scope=mine'), [tab]);

  return (
    <>
      <PageHead title="My Claims & Travel Requests" sub="Everything you have submitted or saved as a draft.">
        <StatusFilter value={status} onChange={setStatus} />{' '}
        <Link className="btn" to="/travel-forms/new" style={{ borderColor: 'var(--blue)' }}>New Travel Form (PDA)</Link>{' '}
        <Link className="btn primary" to="/claims/new">New Claim</Link>
      </PageHead>

      <div style={{ display: 'flex', gap: 10, marginBottom: 15, borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
        <button className={`btn ${tab === 'claims' ? 'primary' : ''}`} onClick={() => setTab('claims')}>
          Reimbursement Claims ({claims.data ? claims.data.length : 0})
        </button>
        <button className={`btn ${tab === 'travel' ? 'primary' : ''}`} onClick={() => setTab('travel')}>
          Travel & Leave Forms ({travel.data ? travel.data.length : 0})
        </button>
      </div>

      <ErrorBox error={claims.error || travel.error} />

      {tab === 'claims' && (
        claims.loading ? <Loading /> : <ClaimTable rows={claims.data} empty="You have no reimbursement claims yet." />
      )}

      {tab === 'travel' && (
        travel.loading ? (
          <Loading />
        ) : (
          <div className="tablewrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Form No</th>
                  <th>Conference / Event</th>
                  <th>Dates</th>
                  <th>Venue</th>
                  <th className="num">Estimated (Rs)</th>
                  <th className="num">Sanctioned (Rs)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(travel.data || []).length === 0 && (
                  <tr><td colSpan="8" className="muted">No travel forms found. Start by submitting a New Travel Form.</td></tr>
                )}
                {(travel.data || []).map((tf) => (
                  <tr key={tf.id}>
                    <td><Link to={`/travel-forms/${tf.id}`}><b>{tf.form_no || `Draft #${tf.id}`}</b></Link></td>
                    <td>{tf.event_name} <span className="small muted">({tf.event_type})</span></td>
                    <td className="small">{fmtDate(tf.event_start)} to {fmtDate(tf.event_end)}</td>
                    <td className="small">{tf.venue || '-'}, {tf.country || 'India'}</td>
                    <td className="num">{money(tf.total_estimated_amount)}</td>
                    <td className="num" style={{ color: tf.sanctioned_amount ? 'var(--green)' : 'inherit' }}>
                      {tf.sanctioned_amount ? money(tf.sanctioned_amount) : '-'}
                    </td>
                    <td><StatusBadge status={tf.status} /></td>
                    <td>
                      <Link className="btn small" to={`/travel-forms/${tf.id}`}>Open</Link>{' '}
                      <a className="btn small" href={`/api/travel-forms/${tf.id}/pdf`} download>PDF</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </>
  );
}

export function AllClaims() {
  const { user } = useAuth();
  const [tab, setTab] = useState('claims');
  const [status, setStatus] = useState('');
  const claims = useLoad(() => api(`/claims?scope=all${status ? '&status=' + status : ''}`), [status]);
  const travel = useLoad(() => api('/travel-forms?scope=all'), [tab]);

  const title = user.role === 'HOD' ? 'Department Claims & Travel' : user.role === 'ACCOUNTS_JUNIOR' ? 'Claims Assigned to Me' : 'All Claims & Travel Forms';

  return (
    <>
      <PageHead title={title} sub="Review claims, sanction decisions, sign-off trail, and ledger impact.">
        <StatusFilter value={status} onChange={setStatus} />
      </PageHead>

      <div style={{ display: 'flex', gap: 10, marginBottom: 15, borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
        <button className={`btn ${tab === 'claims' ? 'primary' : ''}`} onClick={() => setTab('claims')}>
          Reimbursement Claims ({claims.data ? claims.data.length : 0})
        </button>
        <button className={`btn ${tab === 'travel' ? 'primary' : ''}`} onClick={() => setTab('travel')}>
          Travel & Leave Forms ({travel.data ? travel.data.length : 0})
        </button>
      </div>

      <ErrorBox error={claims.error || travel.error} />

      {tab === 'claims' && (
        claims.loading ? <Loading /> : <ClaimTable rows={claims.data} showFaculty empty="No claims found." />
      )}

      {tab === 'travel' && (
        travel.loading ? (
          <Loading />
        ) : (
          <div className="tablewrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Form No</th>
                  <th>Faculty</th>
                  <th>Event Name</th>
                  <th>Dates</th>
                  <th className="num">Estimated (Rs)</th>
                  <th className="num">Sanctioned (Rs)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(travel.data || []).length === 0 && (
                  <tr><td colSpan="8" className="muted">No travel forms found.</td></tr>
                )}
                {(travel.data || []).map((tf) => (
                  <tr key={tf.id}>
                    <td><Link to={`/travel-forms/${tf.id}`}><b>{tf.form_no}</b></Link></td>
                    <td>{tf.faculty_name} ({tf.dept_code})</td>
                    <td>{tf.event_name} <span className="small muted">({tf.event_type})</span></td>
                    <td className="small">{fmtDate(tf.event_start)} to {fmtDate(tf.event_end)}</td>
                    <td className="num">{money(tf.total_estimated_amount)}</td>
                    <td className="num" style={{ color: tf.sanctioned_amount ? 'var(--green)' : 'inherit' }}>
                      {tf.sanctioned_amount ? money(tf.sanctioned_amount) : '-'}
                    </td>
                    <td><StatusBadge status={tf.status} /></td>
                    <td>
                      <Link className="btn small" to={`/travel-forms/${tf.id}`}>Open</Link>{' '}
                      <a className="btn small" href={`/api/travel-forms/${tf.id}/pdf`} download>PDF</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </>
  );
}
