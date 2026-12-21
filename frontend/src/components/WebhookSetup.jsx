import { useState } from 'react';

const PUBLIC_API = (import.meta.env.VITE_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');

function CopyField({ label, value, secret = false }) {
  const [shown, setShown] = useState(!secret);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: user can still select the text */
    }
  };

  return (
    <div className="copy-field">
      <label>{label}</label>
      <div className="copy-row">
        <input readOnly value={shown ? value : '*'.repeat(24)} aria-label={label} />
        {secret && (
          <button className="btn btn-small" onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}
          </button>
        )}
        <button className="btn btn-small" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

// Shows what the user must enter in GitHub: Settings -> Webhooks -> Add webhook.
export default function WebhookSetup({ project }) {
  return (
    <div className="setup">
      <CopyField label="Payload URL" value={`${PUBLIC_API}/api/webhooks/github/${project._id}`} />
      <CopyField label="Secret" value={project.webhookSecret} secret />
      <ol className="setup-steps">
        <li>
          In GitHub open <b>{project.repoFullName}</b> &rarr; Settings &rarr; Webhooks &rarr; Add webhook.
        </li>
        <li>
          Paste the Payload URL (use a public tunnel URL such as ngrok when developing locally). Set
          content type to <code>application/json</code>.
        </li>
        <li>Paste the Secret.</li>
        <li>
          Choose &ldquo;Let me select individual events&rdquo; and tick <b>Workflow runs</b> only.
        </li>
      </ol>
    </div>
  );
}
