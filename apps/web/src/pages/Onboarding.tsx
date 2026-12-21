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
}

export function OnboardingWizard({ onCancel }: { onCancel: () => void }) {
  const { signUp, bump, syncStatus } = useStore()
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<OnboardingProfile>(EMPTY_PROFILE)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [accepted, setAccepted] = useState<string[]>([])
  const set = (patch: Partial<OnboardingProfile>) => setProfile((p) => ({ ...p, ...patch }))

  const stepTitles = ['About you', 'Identity verification', 'Financial profile', 'Agreements', 'Review & submit']

  function next() {
    setError('')
    if (step === 0) {
      if (!profile.name.trim() || !/^\S+@\S+\.\S+$/.test(profile.email.trim())) {
        setError('Please complete every field before continuing.')
        return
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
    }
    if (step === 2 && profile.annualIncomeMinor <= 0) {
      setError('Enter your estimated annual income.')
      return
    }
    setStep((s) => Math.min(s + 1, 4))
  }

  function submit() {
    setError('')
    if (syncStatus !== 'connected') {
      setError('The shared signup service is offline. Restart both dev servers before submitting so Apex Control receives the application.')
      return
    }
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
      {syncStatus !== 'connected' && <div className="banner-warn">Signup is paused until the shared customer service reconnects. Apex Control cannot receive an application while it is offline.</div>}

      {step === 0 && (
        <div className="card">
          <h3>About you</h3>
          <div className="privacy-callout">This is a local prototype. Use fictional details and a throwaway password; do not enter real identity, address or financial information or reuse a real password.</div>
          <div className="grid-2">
            <Field label="Full legal name">
              <input value={profile.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Email (this becomes your sign-in)">
              <input type="email" value={profile.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field label="Password (8+ characters)">
              <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Confirm password">
              <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </Field>
          </div>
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
            This step is a placeholder for a future identity provider. No government ID number or document image is collected here.
            Verification is not performed by this prototype.
          </p>
          <div className="grid-2">
            <Field label="Document type">
              <select value={profile.documentType} onChange={(e) => set({ documentType: e.target.value })}>
                <option value="drivers-license">Driver's license</option>
                <option value="passport">Passport</option>
                <option value="state-id">State ID</option>
              </select>
            </Field>
          </div>
          <div className="banner-warn">No identity documents are captured or verified. Use fictional details for this demo.</div>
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
              <tr><td>Identity check</td><td>Not performed in prototype</td></tr>
              <tr><td>Employment</td><td>{profile.employmentStatus}</td></tr>
              <tr><td>Annual income</td><td>${(profile.annualIncomeMinor / 100).toLocaleString('en-US')}</td></tr>
              <tr><td>Experience / tolerance</td><td>{profile.investmentExperience} · {profile.riskTolerance}</td></tr>
              <tr><td>Agreements accepted</td><td>{accepted.length} of {AGREEMENTS.length}</td></tr>
            </tbody>
          </table>
          <p className="muted small">
            This saves a simulated application in this browser only. No application is sent to a review team, and no account is opened.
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
        {step === 4 && <Button variant="gold" onClick={submit} disabled={syncStatus !== 'connected'}>Submit application</Button>}
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

export default function Onboarding() {
  const { engine, customerId, status, signOut } = useStore()
  const application = customerId ? engine.application(customerId) : undefined

  if (status === 'pending-review' && application) {
    return (
      <div className="page onboarding">
        <div className="card">
          <h1>Application saved</h1>
          <div className="banner-warn">
            This application is stored locally for the prototype. Identity verification, account review and approval are not connected.
          </div>
          <table className="tbl kv-table">
            <tbody>
              <tr><td>Applicant</td><td><b>{application.customer.name}</b></td></tr>
              <tr><td>Email</td><td>{application.customer.email}</td></tr>
              <tr><td>Agreements on file</td><td>{application.agreements.length}</td></tr>
              <tr><td>Status</td><td>Demo only</td></tr>
            </tbody>
          </table>
          <p className="muted small">
            Use fictional information. The web and operations apps do not share a production customer database.
          </p>
          <div className="btn-row">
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
