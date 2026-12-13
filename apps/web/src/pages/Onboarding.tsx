import React, { useState } from 'react'
import type { OnboardingProfile } from '@apex/financial-core'
import { useStore } from '../store.js'
import { Button, Field, ErrorText } from '../ui.js'

const AGREEMENTS = [
  { id: 'account-agreement', label: 'Customer Account Agreement' },
  { id: 'fee-schedule', label: 'Apex One Fee Schedule (AUM fees, membership, sweep rate)' },
  { id: 'form-crs', label: 'Form CRS — Relationship Summary' },
  { id: 'risk-disclosures', label: 'Investment Risk Disclosures (markets, FX leverage, fund liquidity)' },
]

const EMPTY_PROFILE: OnboardingProfile = {
  name: '',
  email: '',
  dateOfBirth: '',
  address: '',
  citizenship: 'US',
  employmentStatus: 'employed',
  annualIncomeMinor: 0,
  investmentExperience: 'limited',
  riskTolerance: 'moderate',
  objectives: '',
  documentType: 'drivers-license',
  ssnLast4: '',
}

export function OnboardingWizard({ onCancel }: { onCancel: () => void }) {
  const { signUp, bump } = useStore()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<OnboardingProfile>(EMPTY_PROFILE)
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState<string[]>([])
  const set = (patch: Partial<OnboardingProfile>) => setProfile((p) => ({ ...p, ...patch }))

  const stepTitles = ['About you', 'Identity verification', 'Financial profile', 'Agreements', 'Review & submit']

  function next() {
    setError('')
    if (step === 0) {
      if (!profile.name.trim() || !profile.email.trim() || !profile.dateOfBirth || !profile.address.trim()) {
        setError('Please complete every field before continuing.')
        return
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.')
        return
      }
    }
    if (step === 1 && !/^\d{4}$/.test(profile.ssnLast4)) {
      setError('Enter the last 4 digits of your Social Security Number.')
      return
    }
    if (step === 2 && profile.annualIncomeMinor <= 0) {
      setError('Enter your estimated annual income.')
      return
    }
    setStep((s) => Math.min(s + 1, 4))
  }

  function submit() {
    setError('')
    try {
      signUp(profile, password, accepted)
      bump()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="page onboarding">
      <div className="onboard-head">
        <h1>Open your Apex One account</h1>
        <div className="steps-track">
          {stepTitles.map((t, i) => (
            <span key={t} className={i <= step ? 'step-pill done' : 'step-pill'}>{i + 1}. {t}</span>
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="card">
          <h3>About you</h3>
          <div className="grid-2">
            <Field label="Full legal name">
              <input value={profile.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Email (this becomes your sign-in)">
              <input type="email" value={profile.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field label="Date of birth">
              <input type="date" value={profile.dateOfBirth} onChange={(e) => set({ dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Password (8+ characters)">
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </div>
          <Field label="Residential address">
            <input value={profile.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
          <Field label="Citizenship">
            <select value={profile.citizenship} onChange={(e) => set({ citizenship: e.target.value })}>
              <option value="US">United States</option>
              <option value="other">Other (US resident)</option>
            </select>
          </Field>
        </div>
      )}

      {step === 1 && (
        <div className="card">
          <h3>Identity verification</h3>
          <p className="muted small">
            In production this step runs a KYC provider check against your government ID. In the prototype the
            check is simulated and your application is routed to the Apex onboarding team for review.
          </p>
          <div className="grid-2">
            <Field label="Document type">
              <select value={profile.documentType} onChange={(e) => set({ documentType: e.target.value })}>
                <option value="drivers-license">Driver's license</option>
                <option value="passport">Passport</option>
                <option value="state-id">State ID</option>
              </select>
            </Field>
            <Field label="SSN — last 4 digits">
              <input value={profile.ssnLast4} maxLength={4} onChange={(e) => set({ ssnLast4: e.target.value.replace(/\D/g, '') })} />
            </Field>
          </div>
          <div className="banner-ok">Document details captured — verification will be completed during account review.</div>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h3>Financial profile</h3>
          <div className="grid-2">
            <Field label="Employment status">
              <select value={profile.employmentStatus} onChange={(e) => set({ employmentStatus: e.target.value })}>
                <option value="employed">Employed</option>
                <option value="self-employed">Self-employed</option>
                <option value="retired">Retired</option>
                <option value="student">Student</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Estimated annual income (USD)">
              <input
                type="number"
                min="0"
                value={profile.annualIncomeMinor / 100}
                onChange={(e) => set({ annualIncomeMinor: Math.round(Number(e.target.value) * 100) })}
              />
            </Field>
            <Field label="Investment experience">
              <select value={profile.investmentExperience} onChange={(e) => set({ investmentExperience: e.target.value as OnboardingProfile['investmentExperience'] })}>
                <option value="none">None</option>
                <option value="limited">Limited</option>
                <option value="extensive">Extensive</option>
              </select>
            </Field>
            <Field label="Risk tolerance">
              <select value={profile.riskTolerance} onChange={(e) => set({ riskTolerance: e.target.value as OnboardingProfile['riskTolerance'] })}>
                <option value="conservative">Conservative</option>
                <option value="moderate">Moderate</option>
                <option value="aggressive">Aggressive</option>
              </select>
            </Field>
          </div>
          <Field label="What are you investing towards?">
            <textarea value={profile.objectives} rows={3} onChange={(e) => set({ objectives: e.target.value })} />
          </Field>
        </div>
      )}

      {step === 3 && (
        <div className="card">
          <h3>Agreements</h3>
          <p className="muted small">Acceptance timestamps are recorded with your application.</p>
          {AGREEMENTS.map((a) => (
            <label key={a.id} className="agree-row">
              <input
                type="checkbox"
                checked={accepted.includes(a.id)}
                onChange={(e) =>
                  setAccepted((prev) => (e.target.checked ? [...prev, a.id] : prev.filter((x) => x !== a.id)))
                }
              />
              {a.label}
            </label>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="card">
          <h3>Review & submit</h3>
          <table className="tbl kv-table">
            <tbody>
              <tr><td>Name</td><td><b>{profile.name}</b></td></tr>
              <tr><td>Email</td><td>{profile.email}</td></tr>
              <tr><td>Date of birth</td><td>{profile.dateOfBirth}</td></tr>
              <tr><td>Address</td><td>{profile.address}</td></tr>
              <tr><td>Document</td><td>{profile.documentType} · ····{profile.ssnLast4}</td></tr>
              <tr><td>Employment</td><td>{profile.employmentStatus}</td></tr>
              <tr><td>Annual income</td><td>${(profile.annualIncomeMinor / 100).toLocaleString('en-US')}</td></tr>
              <tr><td>Experience / tolerance</td><td>{profile.investmentExperience} · {profile.riskTolerance}</td></tr>
              <tr><td>Agreements accepted</td><td>{accepted.length} of {AGREEMENTS.length}</td></tr>
            </tbody>
          </table>
          <p className="muted small">
            Submitting routes your application to the Apex onboarding team for review. Open Apex Control (the
            operations console) to approve it, then press "Check status".
          </p>
        </div>
      )}

      <ErrorText>{error}</ErrorText>
      <div className="btn-row">
        {step > 0 && <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>Back</Button>}
        {step > 0 && step < 4 && (
          <Button
            variant="primary"
            onClick={next}
            disabled={step === 3 && accepted.length < AGREEMENTS.length}
          >
            Continue
          </Button>
        )}
        {step === 0 && <Button variant="primary" onClick={next}>Continue</Button>}
        {step === 3 && accepted.length >= AGREEMENTS.length && <Button variant="primary" onClick={next}>Review</Button>}
        {step === 4 && <Button variant="gold" onClick={submit}>Submit application</Button>}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

export default function Onboarding() {
  const { engine, customerId, status, checkApplication, signOut } = useStore()
  const application = customerId ? engine.application(customerId) : undefined

  if (status === 'pending-review' && application) {
    return (
      <div className="page onboarding">
        <div className="card">
          <h1>Application under review</h1>
          <div className="banner-warn">
            Your application is with the Apex onboarding team. You will be notified when review completes.
          </div>
          <table className="tbl kv-table">
            <tbody>
              <tr><td>Applicant</td><td><b>{application.customer.name}</b></td></tr>
              <tr><td>Email</td><td>{application.customer.email}</td></tr>
              <tr><td>Agreements on file</td><td>{application.agreements.length}</td></tr>
              <tr><td>Status</td><td>Pending review</td></tr>
            </tbody>
          </table>
          <p className="muted small">
            Prototype note: applications live in the shared simulated platform state. Approve this
            application in Apex Control, then check status here.
          </p>
          <div className="btn-row">
            <Button variant="primary" onClick={checkApplication}>Check status</Button>
            <Button variant="ghost" onClick={signOut}>Back to home</Button>
          </div>
        </div>
      </div>
    )
  }

  if (status === 'rejected') {
    return (
      <div className="page onboarding">
        <div className="card">
          <h1>Application declined</h1>
          <div className="banner-bad">
            {application?.customer.rejectionReason ?? 'Your application was not approved at this time.'}
          </div>
          <div className="btn-row">
            <Button variant="ghost" onClick={signOut}>Back to home</Button>
          </div>
        </div>
      </div>
    )
  }

  return <OnboardingWizard onCancel={signOut} />
}
