import React, { useState, useEffect } from 'react';
import Login from './components/Login';
import VoucherVerification from './components/VoucherVerification';
import VotingWizard from './components/VotingWizard';
import Confirmation from './components/Confirmation';
import AdminLogin from './components/AdminLogin';
import AdminDashboard from './components/AdminDashboard';
import { clearBallotSession, hasSupabaseConfig } from './services/supabase';
import { getAdminSession, logoutAdmin } from './services/adminAuth';

const SESSION_KEY = 'faculty-voting-session';
const BALLOT_KEY_PREFIX = 'faculty-voting-ballot:';
const STUDENT_VOTING_END_AT = process.env.REACT_APP_VOTING_END_AT || '2026-04-28T17:40:00+03:00';
const studentVotingEndAtMs = Date.parse(STUDENT_VOTING_END_AT);
const studentVotingClosedMessage =
  'Student voting closed at 5:40 PM EAT on April 28, 2026. The student voting portal is no longer available. The admin portal remains open for monitoring and results.';
const EMPTY_SESSION = {
  step: 'login',
  email: '',
  regNumber: '',
  voucherNotice: '',
  voucherCode: '',
};

const getStoredSession = () => {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    if (!saved) {
      return EMPTY_SESSION;
    }

    const parsed = JSON.parse(saved);
    const hydratedSession = {
      ...EMPTY_SESSION,
      ...parsed,
      voucherCode: '',
    };

    if (hydratedSession.step !== 'login' && (!hydratedSession.email || !hydratedSession.regNumber)) {
      return EMPTY_SESSION;
    }

    return hydratedSession;
  } catch {
    return EMPTY_SESSION;
  }
};

const clearVotingStorage = (email) => {
  sessionStorage.removeItem(SESSION_KEY);
  if (email) {
    sessionStorage.removeItem(`${BALLOT_KEY_PREFIX}${email}`);
    return;
  }
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(BALLOT_KEY_PREFIX))
    .forEach((key) => sessionStorage.removeItem(key));
};

function App() {
  const [session, setSession] = useState(getStoredSession);
  const [recentSubmission, setRecentSubmission] = useState(null);
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(isAdminRoute);
  const [currentTimeMs, setCurrentTimeMs] = useState(() => Date.now());
  const activeStep = hasSupabaseConfig && session.step !== 'complete' ? session.step : 'login';
  const isStudentVotingClosed =
    !isAdminRoute && Number.isFinite(studentVotingEndAtMs) && currentTimeMs >= studentVotingEndAtMs;

  useEffect(() => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        ...session,
        voucherCode: '',
      })
    );
  }, [session]);

  useEffect(() => {
    if (session.step !== 'login' && (!session.email || !session.regNumber)) {
      setSession(EMPTY_SESSION);
    }
  }, [session]);

  useEffect(() => {
    const handleLocationChange = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };

    window.addEventListener('popstate', handleLocationChange);

    return () => {
      window.removeEventListener('popstate', handleLocationChange);
    };
  }, []);

  useEffect(() => {
    if (isAdminRoute || !Number.isFinite(studentVotingEndAtMs)) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      setCurrentTimeMs(Date.now());
    }, 15000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isAdminRoute]);

  useEffect(() => {
    let cancelled = false;

    if (!isAdminRoute) {
      setAdminChecking(false);
      setIsAdmin(false);
      return () => {
        cancelled = true;
      };
    }

    setAdminChecking(true);

    getAdminSession()
      .then((payload) => {
        if (cancelled) {
          return;
        }

        setIsAdmin(Boolean(payload?.authenticated));
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setIsAdmin(false);
      })
      .finally(() => {
        if (!cancelled) {
          setAdminChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAdminRoute]);

  const handleLoginSuccess = ({ email, regNumber, voucherNotice, voucherCode }) => {
    setRecentSubmission(null);
    setSession({
      step: 'verify',
      email,
      regNumber,
      voucherNotice,
      voucherCode: voucherCode || '',
    });
  };

  const handleVerifySuccess = () => {
    setSession((current) => ({
      ...current,
      step: 'voting',
      voucherNotice: '',
      voucherCode: '',
    }));
  };

  const handleVotingComplete = (meta) => {
    const submittedEmail = session.email;
    clearVotingStorage(submittedEmail);
    setRecentSubmission({
      email: submittedEmail,
      submissionMeta: meta,
    });
    setSession(EMPTY_SESSION);
  };

  const handleRestart = () => {
    clearBallotSession();
    clearVotingStorage(recentSubmission?.email || session.email);
    setRecentSubmission(null);
    setSession(EMPTY_SESSION);
  };

  const handleAdminLogin = () => {
    setIsAdmin(true);
  };

  const handleAdminLogout = async () => {
    try {
      await logoutAdmin();
    } catch {
      // Always clear the local route state, even if the network request fails.
    }

    setIsAdmin(false);
    window.history.replaceState({}, '', '/');
    setIsAdminRoute(false);
  };

  const handleBackToUser = () => {
    window.history.replaceState({}, '', '/');
    setIsAdminRoute(false);
    setIsAdmin(false);
  };

  if (isAdminRoute) {
    if (adminChecking) {
      return (
        <div className="app-shell">
          <div className="widget-loading">
            <div className="widget-spinner"></div>
            <p>Checking admin access...</p>
          </div>
        </div>
      );
    }

    if (isAdmin) {
      return <AdminDashboard onLogout={handleAdminLogout} />;
    }

    return <AdminLogin onLoginSuccess={handleAdminLogin} onBackToUser={handleBackToUser} />;
  }

  if (recentSubmission) {
    return (
      <div className="app-shell">
        <Confirmation
          email={recentSubmission.email}
          submissionMeta={recentSubmission.submissionMeta}
          onRestart={handleRestart}
        />
      </div>
    );
  }

  if (isStudentVotingClosed) {
    return (
      <div className="login-wrapper login-wrapper--mak">
        <div className="login-card-centered login-card-centered--compact auth-card-elevated">
          <div className="logo-section logo-section--auth">
            <div className="logos-container">
              <img src="/images/mak-logo.png" alt="Makerere University" className="login-logo" />
              <img src="/images/mesa.png" alt="MESA" className="login-logo" />
            </div>
            <div className="auth-chip-row auth-chip-row--center">
              <span className="auth-chip">Student Access Closed</span>
              <span className="auth-chip auth-chip--soft">Admin remains open</span>
            </div>
            <div className="title-section">
              <h1>MESA Voting Portal</h1>
              <p>Makerere Education Students Association 2026</p>
            </div>
          </div>

          <div className="error-message-card">
            <span>Notice</span> {studentVotingClosedMessage}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {activeStep === 'login' && (
        <Login onLoginSuccess={handleLoginSuccess} />
      )}

      {activeStep === 'verify' && (
        <VoucherVerification
          email={session.email}
          regNumber={session.regNumber}
          deliveryNotice={session.voucherNotice}
          onVerifySuccess={handleVerifySuccess}
          onRestart={handleRestart}
        />
      )}

      {activeStep === 'voting' && (
        <VotingWizard
          email={session.email}
          regNumber={session.regNumber}
          storageKey={`${BALLOT_KEY_PREFIX}${session.email}`}
          onComplete={handleVotingComplete}
        />
      )}
    </div>
  );
}

export default App;
