import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { TERMS_SECTIONS, TERMS_VERSION } from '../legal/termsContent';
import { PRIVACY_SECTIONS } from '../legal/privacyContent';
import { MANAGER_TERMS_DRAFT, MANAGER_PRIVACY_DRAFT } from '../legal/managerDrafts';

export function TermsPage() {
  const nav = useNavigate();
  return <main className="screen smu-legal-page">
    <header className="smu-legal-header">
      <button type="button" aria-label="Back" onClick={() => nav(-1)}><ArrowLeft size={22} /></button>
      <h1>Terms &amp; Conditions</h1>
    </header>
    <div className="smu-legal-scroll">
      <div className="smu-legal-intro"><FileText size={24} /><h2>SENDME Terms &amp; Conditions</h2>
        <p>AIYYAAR GLOBAL SOLUTIONS LLP</p>
        <p>Last updated: 23 November 2026 • Document version: {TERMS_VERSION}</p>
        <p>Contact: support@aiyyaarglobalsolutions.com</p>
      </div>
      <div className="smu-legal-warning" role="note">This supplied document contains unfinished legal placeholders, including its effective date and eligibility requirements. It must be finalized and reviewed before production use.</div>
      {TERMS_SECTIONS.map(section => <section key={section.title} className="smu-legal-section">
        <h3>{section.title}</h3>
        {section.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
      </section>)}
      {import.meta.env.DEV && <details className="smu-legal-section smu-manager-draft">
        <summary><b>Manager's Terms of Service working draft (v0.1) — for review only</b></summary>
        <p><strong>Effective date: [TO BE CONFIRMED].</strong> Legal and technical review required. This is not the accepted policy version and must not replace the current Terms without approval.</p>
        {MANAGER_TERMS_DRAFT.map(s => <section key={s.title}><h3>{s.title}</h3><p>{s.text}</p></section>)}
        <p>Required completion: [OWNER] · [POLICY URL] · [EFFECTIVE DATE] · [FEATURE STATUS] · [LEGAL REVIEW APPROVAL].</p>
      </details>}
      <p className="smu-legal-end"><ShieldCheck size={17}/> You may return to login without accepting.</p>
      <Link to="/login" className="smu-legal-back">Return to login</Link>
    </div>
  </main>;
}

export function PrivacyPolicyPage() {
  const nav = useNavigate();
  return <main className="screen smu-legal-page">
    <header className="smu-legal-header"><button aria-label="Back" type="button" onClick={() => nav(-1)}><ArrowLeft size={22}/></button><h1>Privacy Policy</h1></header>
    <div className="smu-legal-scroll">
      <div className="smu-legal-intro"><ShieldCheck size={24}/><h2>SENDME Privacy Policy</h2>
        <p>AIYYAAR GLOBAL SOLUTIONS LLP</p><p>Last updated: 23 November 2026</p>
      </div>
      <div className="smu-legal-warning" role="note">This policy also contains unfinished legal placeholders. Its statements require verification against your released app before production publication.</div>
      {PRIVACY_SECTIONS.map(section => <section key={section.title} className="smu-legal-section">
        <h3>{section.title}</h3>{section.paragraphs.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
      </section>)}
      {import.meta.env.DEV && <details className="smu-legal-section smu-manager-draft">
        <summary><b>Manager's Privacy Policy working draft (v0.1) — for review only</b></summary>
        <p><strong>Effective date: [TO BE CONFIRMED].</strong> Legal and technical review required. The listed data categories and processing practices must be verified before publication.</p>
        {MANAGER_PRIVACY_DRAFT.map(s => <section key={s.title}><h3>{s.title}</h3><p>{s.text}</p></section>)}
        <p>Required completion: [OWNER] · [POLICY URL] · [EFFECTIVE DATE] · [FEATURE STATUS] · [LEGAL REVIEW APPROVAL].</p>
      </details>}
      <Link to="/login" className="smu-legal-back">Return to login</Link>
    </div>
  </main>;
}
