import React from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { AmountCards, BalanceBar, ClaimTable, ErrorBox, Loading, PageHead, StatusBadge, fmtDate, money, useLoad } from '../../ui.jsx';

export default function FacultyDashboard({ hod = false }) {
  const { user } = useAuth();
  const acc = useLoad(() => api('/accounts/me'));
  const claims = useLoad(() => api('/claims?scope=mine'));
  const travel = useLoad(() => api('/travel-forms?scope=mine'));
  if (acc.loading) return <Loading />;
  const s = acc.data && acc.data.summary;
  const returned = (claims.data || []).filter((c) => c.status === 'RETURNED');
  return (
    <>
      <PageHead title={`Welcome, ${user.name}`} sub={acc.data && acc.data.account ? `Your CPDA account for block ${acc.data.account.block_label}` : 'CPDA account'}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link className="btn" to="/travel-forms/new" style={{ borderColor: 'var(--blue)' }}>New Travel Form (PDA)</Link>
          <Link className="btn primary" to="/claims/new">New Claim</Link>
        </div>
      </PageHead>
      <ErrorBox error={acc.error || claims.error || travel.error} />
      {!s && <div className="alert warn">You do not have a CPDA account in the active block yet. Please contact the Accounts Section.</div>}
      {s && <AmountCards summary={s} capPct={acc.data?.settings?.travel_cap_pct ?? 70} />}
      {s && (
        <div className="hero">
          <div className="cap">Available balance</div>
          <div className="big">{money(s.balance)}</div>
          <BalanceBar summary={s} />
          <div className="ledgerline">
            <div><small>Allocated this block</small><b>{money(s.allocated)}</b></div>
            <div><small>Carried from last block</small><b>{money(s.carry_in)}</b></div>
            <div style={{ gridColumn: 'span 2' }}>
              <small>Conference / TA cap ({acc.data?.settings?.travel_cap_pct ?? 70}% of grant): used {money(s.conf_used)} of {money(s.conf_cap)}</small>
              <div className={'meter' + (s.conf_cap && s.conf_used / s.conf_cap > 0.85 ? ' hot' : '')}><i style={{ width: Math.min(100, s.conf_cap ? (s.conf_used / s.conf_cap) * 100 : 0) + '%' }} /></div>
            </div>
          </div>
        </div>
      )}
      {returned.length > 0 && (
        <div className="alert warn"><b>{returned.length} claim(s) returned for correction.</b> Open them, fix the point mentioned and resubmit.</div>
      )}

      {travel.data && travel.data.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="section-title">
            <h3>Recent Travel & Leave Sanction Requests (PDA)</h3>
            <Link to="/travel-forms/new">New Travel Form</Link>
          </div>
          <div className="tablewrap">
            <table className="t">
              <thead>
                <tr>
                  <th>Form No</th>
                  <th>Event Name</th>
                  <th>Dates</th>
                  <th className="num">Estimated (Rs)</th>
                  <th className="num">Sanctioned (Rs)</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {travel.data.slice(0, 4).map((tf) => (
                  <tr key={tf.id}>
                    <td><Link to={`/travel-forms/${tf.id}`}><b>{tf.form_no || `Draft #${tf.id}`}</b></Link></td>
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
        </div>
      )}

      <div className="section-title"><h2>Recent claims</h2><Link to="/claims">View all</Link></div>
      {claims.loading ? <Loading /> : <ClaimTable rows={(claims.data || []).slice(0, 6)} empty="You have no claims yet. Start with New claim." />}
      <div className="section-title"><h2>Rules at a glance</h2></div>
      <div className="panel small">
        Claim within one month of the event or expense. Conference / TA spending can use up to {acc.data?.settings?.travel_cap_pct ?? 70}% of the grant;
        membership and contingent expenses can use the rest. Bills are reimbursed after approval, not paid in advance. For national & international conferences, submit the Combined Travel & Leave Sanction Form before proceeding.
      </div>
    </>
  );
}
