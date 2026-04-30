import React, { useEffect, useState } from 'react';
import { getBallot, submitVotes } from '../services/supabase';
import { sanitizeStudentErrorMessage } from '../services/errors';
import UiIcon from './UiIcon';

const CandidateAvatar = ({ name, imageUrl }) => {
  const [hasImage, setHasImage] = useState(Boolean(imageUrl));
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  if (!hasImage) {
    return <div className="voting-avatar">{initials}</div>;
  }

  return (
    <img
      alt={name}
      className="voting-avatar-img"
      onError={() => setHasImage(false)}
      src={imageUrl}
    />
  );
};

const VotingWizard = ({ email, regNumber, storageKey, onComplete }) => {
  const [positions, setPositions] = useState([]);
  const [candidatesByPosition, setCandidatesByPosition] = useState({});
  const [votes, setVotes] = useState({}); // Start with empty object
  const [currentStep, setCurrentStep] = useState(0); // Start at step 0
  const [isReviewing, setIsReviewing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadBallot = async () => {
      setLoading(true);
      setError('');
      try {
        const ballot = await getBallot();
        setPositions(ballot.positions);
        setCandidatesByPosition(ballot.candidatesByPosition);
        
        // Ensure no votes are pre-selected - start with empty votes object
        setVotes({});
        setCurrentStep(0);
        setIsReviewing(false);
        
        // Clear any stored ballot data to prevent pre-selected votes
        sessionStorage.removeItem(storageKey);
      } catch (err) {
        setError(
          sanitizeStudentErrorMessage(
            err?.message,
            'We could not load the ballot right now. Please try again in a moment.'
          )
        );
      } finally {
        setLoading(false);
      }
    };
    loadBallot();
  }, [storageKey]);

  // Only save to session storage if there are actual votes
  useEffect(() => {
    if (Object.keys(votes).length > 0 || currentStep > 0 || isReviewing) {
      sessionStorage.setItem(storageKey, JSON.stringify({ votes, currentStep, isReviewing }));
    }
  }, [currentStep, isReviewing, storageKey, votes]);

  const totalSteps = positions.length ? positions.length + 1 : 0;
  const activeStepIndex = isReviewing ? positions.length : currentStep;
  const currentPosition = isReviewing ? null : positions[currentStep];
  const currentCandidates = currentPosition ? candidatesByPosition[currentPosition.id] || [] : [];
  const selectedCandidateId = currentPosition ? votes[currentPosition.id] : null;
  const progressPercent = totalSteps ? Math.round(((activeStepIndex + 1) / totalSteps) * 100) : 0;
  const ballotSelections = positions.map((position) => {
    const candidateId = votes[position.id];
    const candidate = (candidatesByPosition[position.id] || []).find(({ id }) => id === candidateId);

    return {
      position,
      candidate,
      isSelected: Boolean(candidate),
    };
  });
  const completedVotes = ballotSelections.filter(({ isSelected }) => isSelected).length;
  const skippedPositions = positions.length - completedVotes;

  const selectCandidate = (positionId, candidateId) => {
    // Only update if not already selected (toggle not allowed - must select one)
    if (votes[positionId] !== candidateId) {
      setError('');
      setVotes((prev) => ({ ...prev, [positionId]: candidateId }));
    }
  };

  const clearPositionVote = (positionId) => {
    if (!positionId) {
      return;
    }

    setError('');
    setVotes((prev) => {
      const nextVotes = { ...prev };
      delete nextVotes[positionId];
      return nextVotes;
    });
  };

  const movePrevious = () => {
    setError('');
    if (isReviewing) {
      setIsReviewing(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setCurrentStep((step) => Math.max(step - 1, 0));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitBallot = async () => {
    if (!email || !regNumber) {
      setError('Session expired. Please login again.');
      return;
    }

    if (!Object.keys(votes).length) {
      setError('Please select at least one candidate before submitting your ballot.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const submissionMeta = await submitVotes(email, regNumber, votes);
      sessionStorage.removeItem(storageKey);
      onComplete(submissionMeta);
    } catch (err) {
      setError(
        sanitizeStudentErrorMessage(
          err?.message,
          'We could not submit your ballot right now. Please try again in a moment.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const moveNext = async () => {
    if (isReviewing) {
      await submitBallot();
      return;
    }

    if (!currentPosition) return;

    if (currentStep < positions.length - 1) {
      setError('');
      setCurrentStep((step) => step + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setError('');
    setIsReviewing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const skipCurrentPosition = () => {
    if (!currentPosition || isReviewing || submitting) {
      return;
    }

    clearPositionVote(currentPosition.id);

    if (currentStep < positions.length - 1) {
      setCurrentStep((step) => step + 1);
    } else {
      setIsReviewing(true);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="voting-wrapper voting-wrapper--mak">
        <div className="voting-top-bar">
          <div className="logo-left">
            <img src="/images/mak-logo.png" alt="Makerere University" className="uni-logo" />
            <span className="university-name">Makerere University</span>
          </div>
          <div className="logo-right">
            <img src="/images/mesa.png" alt="MESA" className="mesa-logo" />
            <div className="mesa-info">
              <span className="association-name">MESA</span>
              <span className="association-full">Makerere Education Students Association</span>
            </div>
          </div>
        </div>
        <div className="voting-loading">Loading candidates...</div>
      </div>
    );
  }

  return (
    <div className="voting-wrapper voting-wrapper--mak">
      {/* Top Bar */}
      <div className="voting-top-bar">
        <div className="logo-left">
          <img src="/images/mak-logo.png" alt="Makerere University" className="uni-logo" />
          <span className="university-name">Makerere University</span>
        </div>
        <div className="logo-right">
          <img src="/images/mesa.png" alt="MESA" className="mesa-logo" />
          <div className="mesa-info">
            <span className="association-name">MESA</span>
            <span className="association-full">Makerere Education Students Association</span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="voting-content">
        {/* Official Ballot Header with Logos */}
        <div className="ballot-header">
          <div className="ballot-header-top">
            <div className="ballot-logos">
              <img src="/images/mak-logo.png" alt="Makerere University" className="ballot-mak-logo" />
              <img src="/images/mesa.png" alt="MESA" className="ballot-mesa-logo" />
            </div>
            <div className="ballot-header-text">
              <div className="ballot-university">
                <h2>MAKERERE UNIVERSITY</h2>
                <h1>Official School Ballot</h1>
              </div>
              <div className="ballot-selection-desk">
                <span>SELECTION DESK</span>
                <strong>MESA 2026</strong>
                <span>{positions.length} offices on this ballot</span>
              </div>
            </div>
          </div>
          <div className="ballot-title-section">
            <h3>Makerere Education Students Association (MESA) Election 2026</h3>
            <p>Ballot issued for <strong>{email}</strong>. Vote for the offices you want, skip any you prefer not to vote in, and review your choices before final submission.</p>
            <div className="ballot-meta-row">
              <span className="ballot-meta-chip">
                <UiIcon name="ballot" />
                Official ballot
              </span>
              <span className="ballot-meta-chip">
                <UiIcon name="shield" />
                Verified student access
              </span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="voting-progress">
          <div className="voting-progress-header">
            <h3 className="voting-heading-with-icon">
              <UiIcon name={isReviewing ? 'summary' : 'office'} />
              <span>{isReviewing ? 'Review your ballot' : currentPosition?.name}</span>
            </h3>
            <span className="voting-step-label">
              <UiIcon name="step" />
              <span>Step {Math.min(activeStepIndex + 1, totalSteps)} of {totalSteps}</span>
            </span>
          </div>
          <div className="voting-progress-bar">
            <div className="voting-progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
          <div className="voting-progress-percent">{progressPercent}% Complete</div>
        </div>

        {isReviewing ? (
          <div className="voting-summary voting-summary--review">
            <div className="voting-summary-header">
              <h4 className="voting-heading-with-icon">
                <UiIcon name="summary" />
                <span>Your Ballot Summary</span>
              </h4>
              <span className="voting-summary-badge">
                {completedVotes} selected, {skippedPositions} skipped
              </span>
            </div>
            <p className="voting-summary-intro">
              Review each position below, then submit your ballot. Skipped positions will be left blank. After submission, your choices cannot be changed.
            </p>
            <div className="voting-summary-items voting-summary-items--review" role="list">
              {ballotSelections.map(({ position, candidate, isSelected }, index) => (
                <div
                  key={position.id}
                  className={`voting-summary-item voting-summary-item--review ${isSelected ? 'is-complete' : 'is-skipped'}`}
                  role="listitem"
                >
                  <div className="summary-row-head">
                    <div className="summary-row-office">
                      <span className="summary-order">{String(index + 1).padStart(2, '0')}</span>
                      <span className="summary-position">{position.name}</span>
                    </div>
                    <span className={`summary-status ${isSelected ? 'is-complete' : 'is-skipped'}`}>
                      {isSelected ? 'Selected' : 'Skipped'}
                    </span>
                  </div>
                  <span className="summary-candidate">
                    {candidate ? candidate.name : 'No candidate selected for this office'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="ballot-office-banner">
              <div className="ballot-office-label">Current Position</div>
              <h2>{currentPosition?.name}</h2>
              <p>Select one candidate below for this office, or skip it if you prefer to abstain.</p>
            </div>

            {/* Voting Table */}
            <div className="voting-table-container">
              <div className="voting-table">
                {/* Table Header */}
                <div className="voting-table-header">
                  <div className="col-photo table-label-with-icon"><UiIcon name="photo" /> <span>Photo</span></div>
                  <div className="col-name table-label-with-icon"><UiIcon name="user" /> <span>Candidate</span></div>
                  <div className="col-bio table-label-with-icon"><UiIcon name="bio" /> <span>Biography / Platform</span></div>
                  <div className="col-vote table-label-with-icon"><UiIcon name="select" /> <span>Select</span></div>
                </div>

                {/* Table Body */}
                <div className="voting-table-body">
                  {currentCandidates.map((candidate) => {
                    const isSelected = selectedCandidateId === candidate.id;
                    return (
                      <div
                        key={candidate.id}
                        className={`voting-table-row ${isSelected ? 'selected' : ''}`}
                        onClick={() => selectCandidate(currentPosition.id, candidate.id)}
                      >
                        <div className="col-photo">
                          <CandidateAvatar name={candidate.name} imageUrl={candidate.image_url} />
                        </div>
                        <div className="col-name">
                          <div className="candidate-name">{candidate.name}</div>
                        </div>
                        <div className="col-bio">
                          <div className="candidate-bio">
                            {candidate.bio ? candidate.bio.substring(0, 100) : 'No biography provided'}
                            {candidate.bio?.length > 100 && '...'}
                          </div>
                        </div>
                        <div className="col-vote">
                          <label className="checkbox-label">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => selectCandidate(currentPosition.id, candidate.id)}
                            />
                            <span className="checkbox-custom"></span>
                            <span className="checkbox-text">{isSelected ? 'Selected' : 'Vote'}</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        {error && <div className="voting-error">{error}</div>}

        {/* Navigation Buttons */}
        <div className="voting-nav">
          <button 
            className="voting-nav-btn secondary" 
            disabled={(!isReviewing && currentStep === 0) || submitting} 
            onClick={movePrevious}
          >
            <span className="button-label-with-icon">
              <UiIcon name="prev" />
              <span>{isReviewing ? 'Edit selections' : 'Previous Position'}</span>
            </span>
          </button>
          {!isReviewing && (
            <button
              className="voting-nav-btn secondary"
              disabled={submitting}
              onClick={skipCurrentPosition}
            >
              <span className="button-label-with-icon">
                <UiIcon name="next" />
                <span>{currentStep === positions.length - 1 ? 'Skip and review' : 'Skip this position'}</span>
              </span>
            </button>
          )}
          <button 
            className="voting-nav-btn primary" 
            disabled={submitting || (!isReviewing && !selectedCandidateId)} 
            onClick={moveNext}
          >
            <span className="button-label-with-icon">
              <UiIcon name={isReviewing ? 'check' : currentStep === positions.length - 1 ? 'summary' : 'next'} />
              <span>
                {submitting
                  ? 'Submitting...'
                  : isReviewing
                    ? 'Submit ballot'
                    : currentStep === positions.length - 1
                      ? 'Review ballot'
                      : 'Next Position'}
              </span>
            </span>
          </button>
        </div>

        {/* Footer */}
        <div className="voting-footer">
          <p className="voting-footer-note">
            <UiIcon name="shield" />
            <span>Your vote is confidential and cannot be changed after submission</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default VotingWizard;
