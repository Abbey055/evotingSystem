import React, { useEffect } from 'react';

const AUTO_SIGN_OUT_DELAY_MS = 4000;

const Confirmation = ({ email, submissionMeta, onRestart }) => {
  const alreadyVoted = submissionMeta?.status === 'already-voted';

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      onRestart();
    }, AUTO_SIGN_OUT_DELAY_MS);

    return () => window.clearTimeout(timeoutId);
  }, [onRestart]);

  return (
    <div className="confirmation-wrapper">
      <div className="confirmation-card">
        {/* Header with MESA Branding */}
        <div className="confirmation-header">
          <div className="confirmation-logo">
            <img src="/images/mesa.png" alt="MESA" className="confirmation-logo-img" />
          </div>
          <div className="confirmation-title">
            <h2>Makerere Education Students Association</h2>
            <h1>Faculty Voting System</h1>
          </div>
        </div>

        {/* Content */}
        <div className="confirmation-body">
          <div className="confirmation-step">
            <span className="step-indicator">Step 4 of 4</span>
          </div>

          <h3 className="confirmation-status">
            {alreadyVoted ? 'You have already voted' : 'Your vote has been recorded'}
          </h3>

          <p className="confirmation-message">
            {alreadyVoted ? (
              <>
                <strong>{email}</strong>, you have already voted.
              </>
            ) : (
              <>
                Thank you for participating. The ballot tied to <strong>{email}</strong> has
                been recorded, and you have been signed out because each student can submit
                only one ballot.
              </>
            )}
          </p>

          <div className="confirmation-badge">
            {alreadyVoted ? 'Already voted' : 'Recorded successfully'}
          </div>

          {submissionMeta?.warning ? (
            <p className="confirmation-warning">{submissionMeta.warning}</p>
          ) : (
            <p className="confirmation-info">
              {alreadyVoted
                ? 'This account cannot submit another ballot.'
                : 'Candidate selections have been securely recorded in the voting database. Your student record has been updated to prevent multiple submissions.'}
            </p>
          )}

          <p className="confirmation-auto-redirect">
            Returning to sign-in automatically in a few seconds.
          </p>

          <button className="confirmation-button" onClick={onRestart}>
            Return to sign-in now
          </button>
        </div>

        {/* Footer */}
        <div className="confirmation-footer">
          <p>MESA Election Commission | 2026</p>
        </div>
      </div>
    </div>
  );
};

export default Confirmation;
