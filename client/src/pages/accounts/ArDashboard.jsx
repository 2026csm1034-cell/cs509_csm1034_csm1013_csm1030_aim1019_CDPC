import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import Inbox, { StatStrip, useClaimStats } from '../../components/Inbox.jsx';
import { ClaimTable, ErrorBox, Field, Loading, PageHead, StatusBadge, fmtDate, money, useLoad } from '../../ui.jsx';

export default function ArDashboard() {
  const [tab, setTab] = useState('inbox');
  const st = useClaimStats();
  const approved = useLoad(() => api('/claims?scope=all&status=APPROVED'));
  const accounts = useLoad(() => api('/accounts'));
  const travelInbox = useLoad(() => api('/travel-forms?scope=inbox'));
  const allTravel = useLoad(() => api('/travel-forms?scope=all'));
  const depts = useLoad(() => api('/report/options'));

  // Filters for "All Claims" tab
  const [filters, setFilters] = useState({
    faculty_id: '',
    department_id: '',
    status: '',
    date_from: '',
    date_to: '',
  });
  const [claimsData, setClaimsData] = useState([]);
  const [claimsLoading, setClaimsLoading] = useState(false);

  const fetchFilteredClaims = () => {
    setClaimsLoading(true);
    const qs = Object.entries(filters)
      .filter(([, v]) => v !== '')
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join('&');
    api(`/claims?scope=all${qs ? '&' + qs : ''}`)
      .then(setClaimsData)
      .catch(() => setClaimsData([]))
      .finally(() => setClaimsLoading(false));
  };

  useEffect(() => {
    if (tab === 'all_claims') {
      fetchFilteredClaims();
    }
  }, [tab, filters]);

  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <>
      <PageHead
        title="Accounts - Assistant Registrar (A/R)"
        sub="Full CPDA administration: view faculty directory, allocations & utilization, review claims, determine sanctioned amounts, and pass approved claims for payment."
      >
        <Link className="btn" to="/analytics">CPDA Reports & Excel</Link>
        <Link className="btn" to="/admin">Administration & Audit</Link>
      </PageHead>

      <StatStrip
        items={[
          ['Claims in Chain', st.inReview],
          ['Approved, to be Paid', st.approved],
          ['Paid Claims', st.paid],
          ['Travel Forms Awaiting', travelInbox.data ? travelInbox.data.length : 0],
        ]}
      />

      <div style={{ display: 'flex', gap: 10, margin: '20px 0', borderBottom: '1px solid var(--line)', paddingBottom: 10 }}>
        <button className={`btn ${tab === 'inbox' ? 'primary' : ''}`} onClick={() => setTab('inbox')}>
          Inbox & Approvals
        </button>
        <button className={`btn ${tab === 'faculty' ? 'primary' : ''}`} onClick={() => setTab('faculty')}>
          Faculty Directory & Balances
        </button>
        <button className={`btn ${tab === 'all_claims' ? 'primary' : ''}`} onClick={() => setTab('all_claims')}>
          All Claims & Sanctions
        </button>
        <button className={`btn ${tab === 'travel' ? 'primary' : ''}`} onClick={() => setTab('travel')}>
          Travel Forms ({allTravel.data ? allTravel.data.length : 0})
        </button>
      </div>

      {tab === 'inbox' && (
        <>
          <Inbox title="Claims Waiting for AR (Receive & Assign, or Review & Sanction)" />

          {travelInbox.data && travelInbox.data.length > 0 && (
            <div className="panel" style={{ marginTop: 20, borderColor: 'var(--blue)' }}>
              <h3>Travel & Leave Forms Waiting for Accounts AR Sanction ({travelInbox.data.length})</h3>
              <div className="tablewrap">
                <table className="t">
                  <thead>
                    <tr>
                      <th>Form No</th>
                      <th>Faculty</th>
                      <th>Event</th>
                      <th>Dates</th>
                      <th className="num">Estimated (Rs)</th>
                      <th className="num">Advance (Rs)</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {travelInbox.data.map((tf) => (
                      <tr key={tf.id}>
                        <td><b>{tf.form_no}</b></td>
                        <td>{tf.faculty_name} ({tf.dept_code})</td>
                        <td>{tf.event_name}</td>
                        <td className="small">{fmtDate(tf.event_start)} to {fmtDate(tf.event_end)}</td>
                        <td className="num">{money(tf.total_estimated_amount)}</td>
                        <td className="num">{money(tf.advance_amount_required)}</td>
                        <td><StatusBadge status={tf.status} /></td>
                        <td><Link className="btn small primary" to={`/travel-forms/${tf.id}`}>Review & Sanction</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="section-title"><h2>Approved Claims — Pass for Payment ({approved.data ? approved.data.length : 0})</h2></div>
          {approved.loading ? <Loading /> : <ClaimTable rows={approved.data} showFaculty empty="No approved claims waiting for payment." />}
        </>
      )}

      {tab === 'faculty' && (
        <div className="panel">
          <div className="section-title">
            <h3>Faculty CPDA Directory — Block Allocation, Spending & Balances</h3>
          </div>
          {accounts.loading ? (
            <Loading />
          ) : (
            <div className="tablewrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Faculty Name</th>
                    <th>Emp ID</th>
                    <th>Dept</th>
                    <th>Designation</th>
                    <th className="num">Block Grant</th>
                    <th className="num">Spent</th>
                    <th className="num">In Process</th>
                    <th className="num">Available Balance</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(accounts.data || []).map((a) => {
                    const s = a.summary || {};
                    return (
                      <tr key={a.id}>
                        <td><b>{a.name}</b></td>
                        <td className="small">{a.emp_code}</td>
                        <td>{a.dept_code}</td>
                        <td className="small muted">{a.designation || '-'}</td>
                        <td className="num">{money(s.total_grant)}</td>
                        <td className="num">{money(s.expenditure)}</td>
                        <td className="num">{money(s.commitment)}</td>
                        <td className="num" style={{ color: 'var(--green)', fontWeight: 600 }}>{money(s.balance)}</td>
                        <td>
                          <Link className="btn small" to={`/ledger/${a.id}`}>View Ledger</Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'all_claims' && (
        <div className="panel">
          <div className="section-title">
            <h3>Filter & Review All Claims — Requested, Sanctioned & Paid Amounts</h3>
          </div>
          <div className="reportbar" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 15 }}>
            <Field label="Department">
              <select value={filters.department_id} onChange={setF('department_id')}>
                <option value="">All Departments</option>
                {(depts.data?.departments || []).map((d) => (
                  <option key={d.id} value={d.id}>{d.code} - {d.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select value={filters.status} onChange={setF('status')}>
                <option value="">All Statuses</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="PENDING_AR">Pending AR Sanction</option>
                <option value="APPROVED">Approved</option>
                <option value="PAID">Paid</option>
                <option value="REJECTED">Rejected</option>
                <option value="AR_REJECTED">AR Rejected</option>
                <option value="RETURNED">Returned</option>
              </select>
            </Field>
            <Field label="From Date">
              <input type="date" value={filters.date_from} onChange={setF('date_from')} />
            </Field>
            <Field label="To Date">
              <input type="date" value={filters.date_to} onChange={setF('date_to')} />
            </Field>
            <Field label=" ">
              <button className="btn" onClick={() => setFilters({ faculty_id: '', department_id: '', status: '', date_from: '', date_to: '' })}>
                Reset Filters
              </button>
            </Field>
          </div>

          {claimsLoading ? (
            <Loading />
          ) : (
            <div className="tablewrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Claim No</th>
                    <th>Faculty</th>
                    <th>Title & Type</th>
                    <th>Status</th>
                    <th className="num">Requested (Rs)</th>
                    <th className="num">Recommended (Rs)</th>
                    <th className="num">Sanctioned (Rs)</th>
                    <th className="num">Paid (Rs)</th>
                    <th>Sanction Remarks</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {claimsData.length === 0 && (
                    <tr><td colSpan="10" className="muted">No claims match the selected filters.</td></tr>
                  )}
                  {claimsData.map((c) => (
                    <tr key={c.id}>
                      <td><Link to={`/claims/${c.id}`}><b>{c.claim_no || `Draft #${c.id}`}</b></Link></td>
                      <td>{c.faculty_name} <span className="small muted">({c.dept_code})</span></td>
                      <td>{c.title} <div className="small muted">{c.kind}</div></td>
                      <td><StatusBadge status={c.status} /></td>
                      <td className="num"><b>{money(c.requested_amount || c.total)}</b></td>
                      <td className="num">{c.recommended_amount ? money(c.recommended_amount) : '-'}</td>
                      <td className="num" style={{ color: c.sanctioned_amount ? 'var(--green)' : 'inherit' }}>
                        {c.sanctioned_amount ? money(c.sanctioned_amount) : '-'}
                      </td>
                      <td className="num">{c.paid_amount ? money(c.paid_amount) : '-'}</td>
                      <td className="small muted" style={{ maxWidth: 180 }}>{c.sanction_remarks || '-'}</td>
                      <td>
                        <Link className="btn small" to={`/claims/${c.id}`}>Open</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'travel' && (
        <div className="panel">
          <div className="section-title">
            <h3>Combined Travel & Leave Sanction Forms (National & International Travel)</h3>
          </div>
          {allTravel.loading ? (
            <Loading />
          ) : (
            <div className="tablewrap">
              <table className="t">
                <thead>
                  <tr>
                    <th>Form No</th>
                    <th>Faculty</th>
                    <th>Event & Venue</th>
                    <th>Travel Dates</th>
                    <th>Leave Dates</th>
                    <th className="num">Estimated (Rs)</th>
                    <th className="num">Sanctioned (Rs)</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(allTravel.data || []).length === 0 && (
                    <tr><td colSpan="9" className="muted">No travel forms submitted yet.</td></tr>
                  )}
                  {(allTravel.data || []).map((tf) => (
                    <tr key={tf.id}>
                      <td><Link to={`/travel-forms/${tf.id}`}><b>{tf.form_no}</b></Link></td>
                      <td>{tf.faculty_name} ({tf.dept_code})</td>
                      <td>{tf.event_name} <div className="small muted">{tf.venue || '-'}, {tf.country || 'India'}</div></td>
                      <td className="small">{fmtDate(tf.event_start)} to {fmtDate(tf.event_end)}</td>
                      <td className="small">{fmtDate(tf.leave_from)} to {fmtDate(tf.leave_to)} ({tf.leave_days || 0}d)</td>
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
          )}
        </div>
      )}
    </>
  );
}
