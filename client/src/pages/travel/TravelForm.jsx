import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useAuth } from '../../App.jsx';
import { ErrorBox, Field, Loading, PageHead, money, useLoad } from '../../ui.jsx';

export default function TravelForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const fileRef = useRef();

  const [f, setF] = useState({
    event_name: '',
    event_type: 'National',
    event_start: '',
    event_end: '',
    venue: '',
    country: 'India',
    purpose_type: 'Presenting paper/Poster',
    purpose_other: '',
    leave_from: '',
    leave_to: '',
    leave_days: 0,
    prefix_from: '',
    prefix_to: '',
    prefix_days: 0,
    suffix_from: '',
    suffix_to: '',
    suffix_days: 0,
    semester_working_days: 0,
    teaching_arrangements: '',
    leave_type: 'Special Casual Leave',
    detailed_schedule: '',
    est_registration: 0,
    est_registration_details: '',
    est_airfare: 0,
    est_airfare_details: '',
    est_hotel: 0,
    est_hotel_details: '',
    est_daily_allowance: 0,
    est_daily_allowance_details: '',
    est_misc: 0,
    est_misc_details: '',
    advance_amount_required: 0,
    prior_conferences: '',
    cert_not_superannuating: false,
    cert_true_info: true,
  });

  const [savedId, setSavedId] = useState(id ? Number(id) : null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [existingAttachments, setExistingAttachments] = useState([]);

  // Load existing if edit
  useEffect(() => {
    if (!id) return;
    api(`/travel-forms/${id}`).then((d) => {
      const form = d.form;
      setF({
        event_name: form.event_name || '',
        event_type: form.event_type || 'National',
        event_start: form.event_start ? form.event_start.slice(0, 10) : '',
        event_end: form.event_end ? form.event_end.slice(0, 10) : '',
        venue: form.venue || '',
        country: form.country || 'India',
        purpose_type: form.purpose_type || 'Presenting paper/Poster',
        purpose_other: form.purpose_other || '',
        leave_from: form.leave_from ? form.leave_from.slice(0, 10) : '',
        leave_to: form.leave_to ? form.leave_to.slice(0, 10) : '',
        leave_days: form.leave_days || 0,
        prefix_from: form.prefix_from ? form.prefix_from.slice(0, 10) : '',
        prefix_to: form.prefix_to ? form.prefix_to.slice(0, 10) : '',
        prefix_days: form.prefix_days || 0,
        suffix_from: form.suffix_from ? form.suffix_from.slice(0, 10) : '',
        suffix_to: form.suffix_to ? form.suffix_to.slice(0, 10) : '',
        suffix_days: form.suffix_days || 0,
        semester_working_days: form.semester_working_days || 0,
        teaching_arrangements: form.teaching_arrangements || '',
        leave_type: form.leave_type || 'Special Casual Leave',
        detailed_schedule: form.detailed_schedule || '',
        est_registration: Number(form.est_registration || 0),
        est_registration_details: form.est_registration_details || '',
        est_airfare: Number(form.est_airfare || 0),
        est_airfare_details: form.est_airfare_details || '',
        est_hotel: Number(form.est_hotel || 0),
        est_hotel_details: form.est_hotel_details || '',
        est_daily_allowance: Number(form.est_daily_allowance || 0),
        est_daily_allowance_details: form.est_daily_allowance_details || '',
        est_misc: Number(form.est_misc || 0),
        est_misc_details: form.est_misc_details || '',
        advance_amount_required: Number(form.advance_amount_required || 0),
        prior_conferences: form.prior_conferences || '',
        cert_not_superannuating: !!form.cert_not_superannuating,
        cert_true_info: form.cert_true_info !== false,
      });
      setExistingAttachments(d.attachments || []);
    }).catch(setError);
  }, [id]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  // Calculate total estimate & entitled advance
  const totalEst = Math.round(
    (Number(f.est_registration || 0) +
     Number(f.est_airfare || 0) +
     Number(f.est_hotel || 0) +
     Number(f.est_daily_allowance || 0) +
     Number(f.est_misc || 0)) * 100
  ) / 100;
  const advanceEntitled = Math.round(totalEst * 0.8 * 100) / 100;

  const save = async (andSubmit = false) => {
    setBusy(true);
    setError(null);
    try {
      let targetId = savedId;
      if (!targetId) {
        const r = await api('/travel-forms', { method: 'POST', body: f });
        targetId = r.id;
        setSavedId(r.id);
      } else {
        await api(`/travel-forms/${targetId}`, { method: 'PUT', body: f });
      }

      if (file) {
        const fd = new FormData();
        fd.append('file', file);
        await api(`/travel-forms/${targetId}/attachments`, { method: 'POST', body: fd });
        setFile(null);
      }

      if (andSubmit) {
        await api(`/travel-forms/${targetId}/submit`, { method: 'POST' });
        nav(`/travel-forms/${targetId}`);
        return;
      }
      nav(`/travel-forms/${targetId}`);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHead
        title="Combined Travel & Leave Sanction Form"
        sub="National & International Travel (CPDA) — Based on official IIT Ropar format"
      >
        <Link className="btn" to="/claims">Back to Claims</Link>
      </PageHead>

      <ErrorBox error={error} />

      <div className="panel" style={{ marginBottom: 20 }}>
        <h3>1. Applicant & Proposed Visit Details</h3>
        <p className="small muted">Pre-filled with your faculty profile details.</p>
        <div className="grid2">
          <Field label="Applicant Name"><input disabled value={user.name} /></Field>
          <Field label="Employee Code"><input disabled value={user.emp_code} /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Conference / Symposium / Workshop Name">
            <input value={f.event_name} onChange={set('event_name')} placeholder="e.g. IEEE ICSE 2026" />
          </Field>
          <Field label="Event Type">
            <select value={f.event_type} onChange={set('event_type')}>
              <option value="National">National</option>
              <option value="International">International</option>
            </select>
          </Field>
        </div>

        <div className="grid3" style={{ marginTop: 10 }}>
          <Field label="Event Start Date"><input type="date" value={f.event_start} onChange={set('event_start')} /></Field>
          <Field label="Event End Date"><input type="date" value={f.event_end} onChange={set('event_end')} /></Field>
          <Field label="Venue & Country">
            <input value={f.venue} onChange={set('venue')} placeholder="City / Venue" />
          </Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Country"><input value={f.country} onChange={set('country')} placeholder="e.g. India or USA" /></Field>
          <Field label="Purpose of Visit">
            <select value={f.purpose_type} onChange={set('purpose_type')}>
              <option value="Presenting paper/Poster">Presenting paper/Poster</option>
              <option value="Chairing session(s)">Chairing session(s)</option>
              <option value="Other">Other (specify below)</option>
            </select>
          </Field>
        </div>
        {f.purpose_type === 'Other' && (
          <Field label="Specify Other Purpose"><input value={f.purpose_other} onChange={set('purpose_other')} /></Field>
        )}

        <div style={{ marginTop: 14 }}>
          <Field label="Attach Invitation / Acceptance Letter (PDF/JPG/PNG)">
            <input type="file" ref={fileRef} onChange={(e) => setFile(e.target.files[0])} accept=".pdf,.jpg,.jpeg,.png" />
          </Field>
          {existingAttachments.length > 0 && (
            <div className="small muted">Existing attachments: {existingAttachments.map((a) => a.file_name).join(', ')}</div>
          )}
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h3>2. Leave Details</h3>
        <div className="grid3">
          <Field label="Leave From"><input type="date" value={f.leave_from} onChange={set('leave_from')} /></Field>
          <Field label="Leave To"><input type="date" value={f.leave_to} onChange={set('leave_to')} /></Field>
          <Field label="No. of Leave Days"><input type="number" value={f.leave_days} onChange={set('leave_days')} /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Type of Leave">
            <select value={f.leave_type} onChange={set('leave_type')}>
              <option value="Special Casual Leave">Special Casual Leave</option>
              <option value="Casual Leave">Casual Leave</option>
              <option value="Earned Leave">Earned Leave</option>
              <option value="Vacation">Vacation</option>
              <option value="Other">Other</option>
            </select>
          </Field>
          <Field label="Semester Working Days Involved"><input type="number" value={f.semester_working_days} onChange={set('semester_working_days')} /></Field>
        </div>

        <div className="grid3" style={{ marginTop: 10 }}>
          <Field label="Prefix Holiday Days"><input type="number" value={f.prefix_days} onChange={set('prefix_days')} /></Field>
          <Field label="Suffix Holiday Days"><input type="number" value={f.suffix_days} onChange={set('suffix_days')} /></Field>
          <Field label="Arrangement for Teaching / Academic Assignments">
            <input value={f.teaching_arrangements} onChange={set('teaching_arrangements')} placeholder="e.g. Dr. Verma taking CS301 classes" />
          </Field>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h3>3. Estimate of Expenditure (CPDA)</h3>
        <p className="small muted">Enter breakdown of estimated expenses for this visit.</p>

        <div className="grid2">
          <Field label="Registration Fee (Rs)"><input type="number" value={f.est_registration} onChange={set('est_registration')} /></Field>
          <Field label="Registration Details"><input value={f.est_registration_details} onChange={set('est_registration_details')} placeholder="e.g. Early-bird author registration" /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Airfare (Rs)"><input type="number" value={f.est_airfare} onChange={set('est_airfare')} /></Field>
          <Field label="Airfare Details"><input value={f.est_airfare_details} onChange={set('est_airfare_details')} placeholder="e.g. Return economy DEL-SFO" /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Hotel Accommodation (Rs)"><input type="number" value={f.est_hotel} onChange={set('est_hotel')} /></Field>
          <Field label="Hotel Details"><input value={f.est_hotel_details} onChange={set('est_hotel_details')} placeholder="e.g. 5 nights conference hotel" /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Daily Allowance / Food Charges (Rs)"><input type="number" value={f.est_daily_allowance} onChange={set('est_daily_allowance')} /></Field>
          <Field label="Daily Allowance Details"><input value={f.est_daily_allowance_details} onChange={set('est_daily_allowance_details')} placeholder="e.g. Per diem per institute norms" /></Field>
        </div>

        <div className="grid2" style={{ marginTop: 10 }}>
          <Field label="Misc. (visa, insurance, local travel) (Rs)"><input type="number" value={f.est_misc} onChange={set('est_misc')} /></Field>
          <Field label="Misc. Details"><input value={f.est_misc_details} onChange={set('est_misc_details')} placeholder="e.g. US B1 visa & travel insurance" /></Field>
        </div>

        <div style={{ marginTop: 16, padding: 12, background: 'var(--bg-subtle, #f5f8fa)', borderRadius: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16 }}>
            <b>Total Estimated Amount:</b>
            <b style={{ color: 'var(--green)' }}>{money(totalEst)}</b>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginTop: 4, color: 'var(--muted)' }}>
            <span>Advance Entitled (80% of estimated amount):</span>
            <span>{money(advanceEntitled)}</span>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <Field label="Advance Amount Required (Rs)" hint="Cannot exceed entitled 80% without special approval">
            <input type="number" value={f.advance_amount_required} onChange={set('advance_amount_required')} />
          </Field>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h3>4. Prior Conferences & Declarations</h3>
        <Field label="National/International conferences attended with month & year in this block period">
          <textarea value={f.prior_conferences} onChange={set('prior_conferences')} placeholder="e.g. 1. National VLSI (Dec 2025)" />
        </Field>

        <div style={{ marginTop: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.cert_not_superannuating} onChange={set('cert_not_superannuating')} />
            <span>I am not superannuating during the current 3-year block period.</span>
          </label>
        </div>

        <div style={{ marginTop: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={f.cert_true_info} onChange={set('cert_true_info')} />
            <span>I certify that the above information is true to the best of my knowledge.</span>
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn" disabled={busy} onClick={() => save(false)}>
          Save Draft
        </button>
        <button className="btn primary" disabled={busy || !f.event_name.trim()} onClick={() => save(true)}>
          Submit for HoD Recommendation
        </button>
      </div>
    </>
  );
}

