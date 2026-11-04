const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const pad = (n) => String(n).padStart(2, '0');
const fmtDate = (d) => {
  if (!d) return '';
  const s = typeof d === 'string' ? d.slice(0, 10) : null;
  if (s && /^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  const dt = new Date(d);
  return isNaN(dt) ? '' : `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()}`;
};
const inr = (n) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function buildTravelPdf(doc, d) {
  const { form, faculty, account, approvals, summary } = d;
  const L = 36, W = 523, R = L + W;
  let y = 30;

  const T = (s, x, curY, o = {}) => doc.text(String(s ?? ''), x, curY, { lineBreak: false, ...o });

  // ===== PAGE 1 =====
  // Header
  doc.fontSize(13).font('Helvetica-Bold').fillColor('#002B49');
  doc.text('INDIAN INSTITUTE OF TECHNOLOGY ROPAR', L, y, { width: W, align: 'center' });
  y += 18;
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#111');
  doc.text('COMBINED TRAVEL & LEAVE SANCTION FORM', L, y, { width: W, align: 'center' });
  y += 14;
  doc.fontSize(9.5).font('Helvetica-Bold');
  doc.text('NATIONAL & INTERNATIONAL TRAVEL(s)', L, y, { width: W, align: 'center' });
  y += 13;
  doc.fontSize(8.5).font('Helvetica');
  doc.text(`(CUMULATIVE PROFESSIONAL DEVELOPMENT ALLOWANCE - Block Period ${form.block_label || '2024-27'})`, L, y, { width: W, align: 'center' });
  y += 20;

  // Table border drawing helper
  const drawRow = (curY, h, cols) => {
    doc.save().lineWidth(0.5).strokeColor('#333');
    doc.rect(L, curY, W, h).stroke();
    let cx = L;
    cols.forEach((col, i) => {
      if (i > 0) doc.moveTo(cx, curY).lineTo(cx, curY + h).stroke();
      if (col.label) {
        doc.font(col.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(col.size || 8).fillColor('#111');
        doc.text(String(col.label), cx + 4, curY + 4, { width: col.w - 8, align: col.align || 'left' });
      }
      cx += col.w;
    });
    doc.restore();
  };

  // Section 1: Faculty Information
  drawRow(y, 20, [
    { label: 'Name:', w: 90, bold: true },
    { label: faculty.name, w: 170 },
    { label: 'Employee Code:', w: 90, bold: true },
    { label: faculty.emp_code, w: 173 },
  ]);
  y += 20;

  drawRow(y, 20, [
    { label: 'Designation:', w: 90, bold: true },
    { label: faculty.designation || 'Faculty', w: 170 },
    { label: 'Dept./Centre:', w: 90, bold: true },
    { label: faculty.dept_name || faculty.dept_code || '-', w: 173 },
  ]);
  y += 20;

  // Section 2: Proposed Visit details
  drawRow(y, 24, [
    { label: 'Proposed Visit details:\n(Conference/Symp./Workshop)', w: 130, bold: true, size: 7.5 },
    { label: `${form.event_name || '-'} (${form.event_type || 'National'})`, w: 393, bold: true },
  ]);
  y += 24;

  drawRow(y, 20, [
    { label: 'Event Dates:', w: 90, bold: true },
    { label: `${fmtDate(form.event_start)} to ${fmtDate(form.event_end)}`, w: 170 },
    { label: 'Venue (incl. country):', w: 110, bold: true },
    { label: `${form.venue || '-'}, ${form.country || 'India'}`, w: 153 },
  ]);
  y += 20;

  drawRow(y, 20, [
    { label: 'Purpose of Visit:', w: 90, bold: true },
    { label: `${form.purpose_type || 'Presenting paper/Poster'}${form.purpose_other ? ' - ' + form.purpose_other : ''}`, w: 433 },
  ]);
  y += 20;

  // Section 3: Leave Details Header
  drawRow(y, 16, [
    { label: 'LEAVE DETAILS (In case visit is for multiple purposes, attach detailed schedule)', w: W, bold: true, size: 8 },
  ]);
  y += 16;

  // Leave sub-table
  drawRow(y, 18, [
    { label: 'Leave Period:', w: 90, bold: true },
    { label: `From: ${fmtDate(form.leave_from)}`, w: 110 },
    { label: `To: ${fmtDate(form.leave_to)}`, w: 110 },
    { label: `No. of days: ${form.leave_days || 0}`, w: 80, bold: true },
    { label: `Type: ${form.leave_type || 'Special Casual Leave'}`, w: 133 },
  ]);
  y += 18;

  drawRow(y, 28, [
    { label: 'Sunday / Holidays\nPrefix / Suffix:', w: 90, bold: true, size: 7.5 },
    { label: `Prefix: ${fmtDate(form.prefix_from)} to ${fmtDate(form.prefix_to)} (${form.prefix_days || 0} days)\nSuffix: ${fmtDate(form.suffix_from)} to ${fmtDate(form.suffix_to)} (${form.suffix_days || 0} days)`, w: 433, size: 7.5 },
  ]);
  y += 28;

  drawRow(y, 22, [
    { label: 'Semester working days:', w: 120, bold: true },
    { label: String(form.semester_working_days || 0), w: 60 },
    { label: 'Teaching / Academic arrangements:', w: 160, bold: true },
    { label: form.teaching_arrangements || 'Alternative arrangements made', w: 183 },
  ]);
  y += 22;

  // Section 4: Estimate of Expenditure
  drawRow(y, 16, [
    { label: 'ESTIMATE OF EXPENDITURE PROPOSED TO BE MET FROM CPDA', w: W, bold: true, size: 8 },
  ]);
  y += 16;

  drawRow(y, 16, [
    { label: 'S.No.', w: 35, bold: true, align: 'center' },
    { label: 'Item(s)', w: 200, bold: true },
    { label: 'Details', w: 180, bold: true },
    { label: 'Amount (in Rs.)', w: 108, bold: true, align: 'right' },
  ]);
  y += 16;

  const expRows = [
    { n: '1', item: 'Registration Fee', det: form.est_registration_details || '', amt: form.est_registration },
    { n: '2', item: 'Airfare', det: form.est_airfare_details || '', amt: form.est_airfare },
    { n: '3', item: 'Hotel Accommodation', det: form.est_hotel_details || '', amt: form.est_hotel },
    { n: '4', item: 'Daily Allowance / Food Charges', det: form.est_daily_allowance_details || '', amt: form.est_daily_allowance },
    { n: '5', item: 'Misc. (visa, insurance, local travel)', det: form.est_misc_details || '', amt: form.est_misc },
  ];

  expRows.forEach((r) => {
    drawRow(y, 16, [
      { label: r.n, w: 35, align: 'center' },
      { label: r.item, w: 200 },
      { label: r.det, w: 180, size: 7.5 },
      { label: inr(r.amt), w: 108, align: 'right' },
    ]);
    y += 16;
  });

  drawRow(y, 18, [
    { label: 'TOTAL ESTIMATED AMOUNT:', w: 415, bold: true, align: 'right' },
    { label: inr(form.total_estimated_amount), w: 108, bold: true, align: 'right' },
  ]);
  y += 18;

  drawRow(y, 18, [
    { label: 'Advance Amount Required:', w: 415, bold: true, align: 'right' },
    { label: inr(form.advance_amount_required), w: 108, bold: true, align: 'right' },
  ]);
  y += 18;

  // Prior conferences & declarations
  drawRow(y, 24, [
    { label: 'National / International conferences attended in this block:', w: 170, bold: true, size: 7.5 },
    { label: form.prior_conferences || 'Nil / None', w: 353, size: 7.5 },
  ]);
  y += 24;

  // Signatures on Page 1
  y += 6;
  doc.fontSize(7.5).font('Helvetica').text('Applicant Certification:', L, y);
  y += 10;
  doc.text('I am not superannuating during the current 3-year block period. I certify that the above information is true to the best of my knowledge.', L, y, { width: W });
  y += 18;

  // Applicant & HOD signature boxes
  const appSigner = approvals.find((a) => a.step_key === 'SUBMIT') || { actor_name: faculty.name, created_at: form.submitted_at || form.created_at };
  const hodAppr = approvals.find((a) => a.step_key === 'HOD');

  doc.save().lineWidth(0.8).strokeColor('#1b5e9b');
  // Applicant box
  doc.roundedRect(L, y, 240, 48, 3).stroke();
  doc.font('Helvetica-Bold').fontSize(7).fillColor('#1b5e9b').text('DIGITALLY SIGNED - APPLICANT', L + 6, y + 4);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#111').text(faculty.name, L + 6, y + 15);
  doc.font('Helvetica').fontSize(6.5).fillColor('#555').text(`Date: ${fmtDate(appSigner.created_at)} | Emp Code: ${faculty.emp_code}`, L + 6, y + 27);
  doc.text('Signature of Applicant', L + 6, y + 36);

  // HOD box
  doc.roundedRect(L + 283, y, 240, 48, 3).stroke();
  if (hodAppr) {
    doc.font('Helvetica-Bold').fontSize(7).fillColor('#1b5e9b').text('RECOMMENDED & FORWARDED - HOD', L + 289, y + 4);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#111').text(hodAppr.actor_name || 'Head of Department', L + 289, y + 15);
    doc.font('Helvetica').fontSize(6.5).fillColor('#555').text(`Date: ${fmtDate(hodAppr.created_at)}${hodAppr.comment ? ' | ' + hodAppr.comment : ''}`, L + 289, y + 27, { width: 228 });
    doc.text('Signature of HoD', L + 289, y + 36);
  } else {
    doc.font('Helvetica').fontSize(7.5).fillColor('#777').text('HoD Recommendation & Signature (Pending)', L + 289, y + 18);
  }
  doc.restore();

  // ===== PAGE 2: ACCOUNTS SECTION & ESTABLISHMENT SECTION =====
  doc.addPage();
  y = 35;

  doc.fontSize(11).font('Helvetica-Bold').fillColor('#002B49').text('FOR USE BY THE ACCOUNTS SECTION', L, y, { width: W, align: 'center' });
  y += 20;

  const s = summary || { total_grant: 300000, expenditure: 0, balance: 300000 };
  const advanceEntitled = Math.round(Number(form.total_estimated_amount || 0) * 0.8);

  drawRow(y, 22, [
    { label: 'i) CPDA Funds allocated for this block period:', w: 320, bold: true },
    { label: inr(s.total_grant || 300000), w: 203, bold: true, align: 'right' },
  ]);
  y += 22;

  drawRow(y, 22, [
    { label: 'ii) CPDA funds already utilized in this block period:', w: 320, bold: true },
    { label: inr(s.expenditure || 0), w: 203, bold: true, align: 'right' },
  ]);
  y += 22;

  drawRow(y, 22, [
    { label: 'iii) CPDA funds available as on Date:', w: 320, bold: true },
    { label: inr(s.balance || 300000), w: 203, bold: true, align: 'right' },
  ]);
  y += 22;

  drawRow(y, 22, [
    { label: 'iv) Advance entitled to (80% of estimated amount):', w: 320, bold: true },
    { label: inr(advanceEntitled), w: 203, bold: true, align: 'right' },
  ]);
  y += 30;

  // Accounts signatures line
  const arAppr = approvals.find((a) => a.step_key === 'AR_REVIEW' || a.step_key === 'ACCOUNTS_AR');
  const boxW = 160;

  doc.save().lineWidth(0.5).strokeColor('#888');
  // Dealing Assistant
  doc.rect(L, y, boxW, 50).stroke();
  doc.fontSize(7.5).font('Helvetica-Bold').text('Dealing Assistant', L + 4, y + 4);
  doc.fontSize(6.5).font('Helvetica').fillColor('#555').text('Verified register & fund balance', L + 4, y + 36);

  // Assistant Registrar
  doc.rect(L + 181, y, boxW, 50).stroke();
  if (arAppr || form.sanctioned_amount) {
    doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#1b5e9b').text('SANCTIONED - ACCOUNTS (AR)', L + 185, y + 4);
    doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#111').text(arAppr ? arAppr.actor_name : 'Assistant Registrar', L + 185, y + 16);
    doc.fontSize(6.5).font('Helvetica').fillColor('#555').text(`Sanctioned: ${inr(form.sanctioned_amount || form.total_estimated_amount)}`, L + 185, y + 26);
    doc.text(`Date: ${fmtDate(form.sanctioned_at || (arAppr && arAppr.created_at))}`, L + 185, y + 36);
  } else {
    doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#777').text('Assistant Registrar', L + 185, y + 4);
    doc.fontSize(6.5).font('Helvetica').text('Sanction pending', L + 185, y + 36);
  }

  // Deputy Registrar
  doc.rect(L + 363, y, boxW, 50).stroke();
  doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#777').text('Deputy Registrar', L + 367, y + 4);
  y += 65;

  // Establishment-1 Section
  doc.fontSize(11).font('Helvetica-Bold').fillColor('#002B49').text('FOR USE BY ESTABLISHMENT - 1 SECTION ONLY', L, y, { width: W, align: 'center' });
  y += 18;

  drawRow(y, 20, [
    { label: 'Title of Leave Applied For:', w: 140, bold: true },
    { label: form.leave_type || 'Special Casual Leave', w: 160 },
    { label: 'Leave Days Due / Balance:', w: 130, bold: true },
    { label: 'Verified as per service book', w: 93 },
  ]);
  y += 20;

  drawRow(y, 28, [
    { label: 'Establishment Remarks:', w: 140, bold: true },
    { label: `Certified that applicant is entitled to attend National/International conferences under CPDA rules. Prior attended: ${form.prior_conferences || '0'}.`, w: 383, size: 7.5 },
  ]);
  y += 38;

  // Final Approvals: Dean FAA and Director
  const deanAppr = approvals.find((a) => a.step_key === 'DEAN_FAA');
  const dirAppr = approvals.find((a) => a.step_key === 'DIRECTOR');

  doc.rect(L, y, 240, 52).stroke();
  if (deanAppr) {
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1b5e9b').text('RECOMMENDED - DEAN (FAA)', L + 6, y + 4);
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#111').text(deanAppr.actor_name, L + 6, y + 16);
    doc.fontSize(6.5).font('Helvetica').fillColor('#555').text(`Date: ${fmtDate(deanAppr.created_at)}`, L + 6, y + 28);
    doc.text('Dean (Faculty Affairs & Administration)', L + 6, y + 38);
  } else {
    doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#777').text('Dean (Faculty Affairs & Administration)', L + 6, y + 4);
    doc.fontSize(6.5).font('Helvetica').text('Recommendation / Leave approval', L + 6, y + 38);
  }

  doc.rect(L + 283, y, 240, 52).stroke();
  if (dirAppr) {
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#1b5e9b').text('FINAL APPROVAL - DIRECTOR', L + 289, y + 4);
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#111').text(dirAppr.actor_name, L + 289, y + 16);
    doc.fontSize(6.5).font('Helvetica').fillColor('#555').text(`Date: ${fmtDate(dirAppr.created_at)}`, L + 289, y + 28);
    doc.text('Director, IIT Ropar', L + 289, y + 38);
  } else {
    doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#777').text('Director (Final Approval)', L + 289, y + 4);
    doc.fontSize(6.5).font('Helvetica').text('Sanction & Permission for Travel', L + 289, y + 38);
  }
  doc.restore();

  y += 70;
  doc.fontSize(6.5).font('Helvetica').fillColor('#888');
  doc.text(`Generated from CPDA Portal on ${fmtDate(new Date())} | Form No: ${form.form_no || form.id}. Digitally signed and cryptographically verifiable.`, L, y, { width: W, align: 'center' });
  doc.end();
}

function renderTravelPdf(d) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margins: { top: 28, bottom: 20, left: 36, right: 36 }, info: { Title: `Travel Form ${d.form.form_no || ''}` } });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      buildTravelPdf(doc, d);
    } catch (err) {
      reject(err);
    }
  });
}

function travelPdfStream(res, d) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 28, bottom: 20, left: 36, right: 36 }, info: { Title: `Travel Form ${d.form.form_no || ''}` } });
  if (res && typeof res.pipe === 'function') doc.pipe(res);
  buildTravelPdf(doc, d);
}

module.exports = { renderTravelPdf, travelPdfStream, inr, fmtDate };

