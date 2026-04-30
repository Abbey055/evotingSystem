import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '../services/supabase'
import { lookupAdminVoucher } from '../services/adminAuth'

const VOTERS_FETCH_BATCH_SIZE = 1000
const VOTERS_PAGE_SIZE = 100

const DashboardCandidateAvatar = ({ name, imageUrl }) => {
  const [hasImage, setHasImage] = useState(Boolean(imageUrl))
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <div className="candidate-full-avatar">
      {hasImage ? (
        <img
          src={imageUrl}
          alt={name}
          className="candidate-full-img"
          loading="lazy"
          onError={() => setHasImage(false)}
        />
      ) : (
        <div className="candidate-full-placeholder">{initials}</div>
      )}
    </div>
  )
}

const getCandidateStatusMeta = (candidates, candidateId) => {
  if (!candidates?.length) {
    return null
  }

  const topVoteCount = Math.max(...candidates.map((candidate) => candidate.vote_count || 0))

  if (topVoteCount <= 0) {
    return null
  }

  const leaders = candidates.filter((candidate) => (candidate.vote_count || 0) === topVoteCount)
  const isLeader = leaders.some((candidate) => candidate.candidate_id === candidateId)

  if (leaders.length > 1) {
    return isLeader
      ? { label: 'Tied', tone: 'tie' }
      : { label: 'Loser', tone: 'loser' }
  }

  return isLeader
    ? { label: 'Winner', tone: 'winner' }
    : { label: 'Loser', tone: 'loser' }
}

const kampalaDateFormatter = new Intl.DateTimeFormat('en-UG', {
  timeZone: 'Africa/Kampala',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

const supabaseUtcTimestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/

const toSupabaseUtcDate = (value) => {
  if (value instanceof Date) {
    return value
  }

  const rawValue = String(value || '').trim()

  if (!rawValue) {
    return new Date(Number.NaN)
  }

  const normalizedValue = supabaseUtcTimestampPattern.test(rawValue)
    ? `${rawValue}Z`
    : rawValue

  return new Date(normalizedValue)
}

const formatKampalaDateTime = (value) => {
  if (!value) {
    return 'Time unavailable'
  }

  const date = toSupabaseUtcDate(value)

  if (Number.isNaN(date.getTime())) {
    return 'Time unavailable'
  }

  return `${kampalaDateFormatter.format(date)} EAT`
}

const AdminDashboard = ({ onLogout }) => {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [stats, setStats] = useState({
    totalVoters: 0,
    votesCast: 0,
    turnout: 0,
    positionsCount: 0,
    candidatesCount: 0
  })
  const [activeTab, setActiveTab] = useState('overview')
  const [expandedOverviewPositions, setExpandedOverviewPositions] = useState({})
  const [votersList, setVotersList] = useState([])
  const [voterFilter, setVoterFilter] = useState('all')
  const [voterPage, setVoterPage] = useState(1)
  const [recentActivity, setRecentActivity] = useState([])
  const [supportEmail, setSupportEmail] = useState('')
  const [supportRegNumber, setSupportRegNumber] = useState('')
  const [supportLookupLoading, setSupportLookupLoading] = useState(false)
  const [supportLookupError, setSupportLookupError] = useState('')
  const [supportLookupResult, setSupportLookupResult] = useState(null)
  const [supportCopyNotice, setSupportCopyNotice] = useState('')

  const loadAllData = useCallback(async () => {
    setLoading(true)
    await Promise.all([
      loadResults(),
      loadStats(),
      loadVotersList(),
      loadRecentActivity()
    ])
    setLoading(false)
  }, [])

  useEffect(() => {
    loadAllData()
  }, [loadAllData])

  const refreshData = async () => {
    setRefreshing(true)
    await Promise.all([
      loadResults(),
      loadStats(),
      loadVotersList(),
      loadRecentActivity()
    ])
    setRefreshing(false)
  }

  const loadResults = async () => {
    try {
      const { data: positions } = await supabase
        .from('positions')
        .select('*')
        .order('display_order')
      
      const { data: candidates } = await supabase
        .from('candidates')
        .select(`
          *,
          positions (name, display_order),
          votes (id)
        `)
      
      const resultsData = []
      for (const position of positions || []) {
        const positionCandidates = candidates?.filter(c => c.position_id === position.id) || []
        const positionResults = positionCandidates.map(candidate => ({
          candidate_id: candidate.id,
          candidate_name: candidate.name,
          candidate_bio: candidate.bio,
          candidate_image: candidate.image_url,
          position_name: position.name,
          position_id: position.id,
          vote_count: candidate.votes?.length || 0
        }))
        
        positionResults.sort((a, b) => b.vote_count - a.vote_count)
        resultsData.push(...positionResults)
      }
      
      setResults(resultsData)
    } catch (err) {
      console.error('Error loading results:', err)
    }
  }

  const loadStats = async () => {
    try {
      const { count: totalStudents } = await supabase
        .from('students')
        .select('*', { count: 'exact', head: true })
      
      const { count: votedCount } = await supabase
        .from('students')
        .select('*', { count: 'exact', head: true })
        .eq('has_voted', true)
      
      const { count: positionsCount } = await supabase
        .from('positions')
        .select('*', { count: 'exact', head: true })
      
      const { count: candidatesCount } = await supabase
        .from('candidates')
        .select('*', { count: 'exact', head: true })
      
      const { count: totalVotes } = await supabase
        .from('votes')
        .select('*', { count: 'exact', head: true })
      
      const turnout = totalStudents ? Math.round((votedCount / totalStudents) * 100) : 0
      
      setStats({
        totalVoters: totalStudents || 0,
        votesCast: votedCount || 0,
        totalVotes: totalVotes || 0,
        turnout: turnout,
        positionsCount: positionsCount || 0,
        candidatesCount: candidatesCount || 0
      })
    } catch (err) {
      console.error('Error loading stats:', err)
    }
  }

  const loadVotersList = async () => {
    try {
      const allStudents = []
      let from = 0
      let hasMore = true

      while (hasMore) {
        const { data, error } = await supabase
          .from('students')
          .select('id, email, reg_number, student_number, full_name, school, faculty, course, has_voted')
          .order('reg_number', { ascending: true })
          .range(from, from + VOTERS_FETCH_BATCH_SIZE - 1)

        if (error) {
          throw error
        }

        const batch = data || []
        allStudents.push(...batch)

        if (batch.length < VOTERS_FETCH_BATCH_SIZE) {
          hasMore = false
        } else {
          from += VOTERS_FETCH_BATCH_SIZE
        }
      }

      setVotersList(allStudents)
      setVoterPage(1)
    } catch (err) {
      console.error('Error loading voters:', err)
    }
  }

  const loadRecentActivity = async () => {
    try {
      const { data } = await supabase
        .from('votes')
        .select(`
          *,
          students (*),
          candidates (name, positions (name))
        `)
        .order('voted_at', { ascending: false })
        .limit(10)
      
      setRecentActivity(data || [])
    } catch (err) {
      console.error('Error loading activity:', err)
    }
  }

  const handleSupportLookup = async (event) => {
    event.preventDefault()
    setSupportLookupLoading(true)
    setSupportLookupError('')
    setSupportCopyNotice('')

    try {
      const payload = await lookupAdminVoucher({
        email: supportEmail,
        regNumber: supportRegNumber
      })
      setSupportLookupResult(payload)
    } catch (err) {
      setSupportLookupResult(null)
      setSupportLookupError(err.message || 'Could not load the current voucher right now.')
    } finally {
      setSupportLookupLoading(false)
    }
  }

  const handleSupportCopy = async () => {
    const voucherCode = supportLookupResult?.voucher?.code

    if (!voucherCode) {
      return
    }

    try {
      await navigator.clipboard.writeText(voucherCode)
      setSupportCopyNotice('Voucher code copied.')
    } catch {
      setSupportCopyNotice('Copy failed on this browser. Read the code directly from the screen.')
    }
  }

  const resultsByPosition = results.reduce((acc, result) => {
    if (!acc[result.position_name]) {
      acc[result.position_name] = []
    }
    acc[result.position_name].push(result)
    return acc
  }, {})

  Object.keys(resultsByPosition).forEach(position => {
    resultsByPosition[position].sort((a, b) => b.vote_count - a.vote_count)
  })

  const exportResults = () => {
    const rows = []
    rows.push(['MAKERERE EDUCATION STUDENTS ASSOCIATION (MESA) - ELECTION RESULTS'])
    rows.push([`Generated: ${formatKampalaDateTime(new Date())}`])
    rows.push([`Total Voters: ${stats.totalVoters} | Votes Cast: ${stats.votesCast} | Turnout: ${stats.turnout}%`])
    rows.push([])
    
    for (const [position, candidates] of Object.entries(resultsByPosition)) {
      const totalVotes = candidates.reduce((sum, c) => sum + c.vote_count, 0)
      rows.push([`${position.toUpperCase()}`])
      rows.push([`Total Votes: ${totalVotes}`])
      rows.push([])
      rows.push(['Rank', 'Candidate', 'Votes', 'Percentage', 'Status'])
      
      candidates.forEach((candidate, index) => {
        const percentage = totalVotes ? ((candidate.vote_count / totalVotes) * 100).toFixed(1) : 0
        const statusMeta = getCandidateStatusMeta(candidates, candidate.candidate_id)
        const status = statusMeta ? statusMeta.label.toUpperCase() : ''
        rows.push([index + 1, candidate.candidate_name, candidate.vote_count, `${percentage}%`, status])
      })
      rows.push([])
    }
    
    const csvContent = rows.map(row => row.join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mesa-election-results-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const getTotalVotesForPosition = (positionName) => {
    return resultsByPosition[positionName]?.reduce((sum, c) => sum + c.vote_count, 0) || 0
  }

  const toggleOverviewPosition = (positionName) => {
    setExpandedOverviewPositions((current) => ({
      ...current,
      [positionName]: !current[positionName]
    }))
  }

  const totalVotedVoters = votersList.filter((voter) => voter.has_voted).length
  const totalPendingVoters = Math.max(votersList.length - totalVotedVoters, 0)

  const filteredVotersList = votersList.filter((voter) => {
    if (voterFilter === 'voted') {
      return Boolean(voter.has_voted)
    }

    if (voterFilter === 'pending') {
      return !voter.has_voted
    }

    return true
  })

  const totalVoterPages = Math.max(Math.ceil(filteredVotersList.length / VOTERS_PAGE_SIZE), 1)
  const currentVoterPage = Math.min(voterPage, totalVoterPages)
  const voterPageStartIndex = filteredVotersList.length ? (currentVoterPage - 1) * VOTERS_PAGE_SIZE : 0
  const voterPageEndIndex = Math.min(voterPageStartIndex + VOTERS_PAGE_SIZE, filteredVotersList.length)
  const visibleVoters = filteredVotersList.slice(voterPageStartIndex, voterPageEndIndex)

  if (loading) {
    return (
      <div className="widget-loading">
        <div className="widget-spinner"></div>
        <p>Loading election data...</p>
      </div>
    )
  }

  return (
    <div className="widget-dashboard">
      {/* Header */}
      <div className="widget-header">
        <div className="widget-header-left">
          <img src="/images/mesa.png" alt="MESA" className="widget-logo" />
          <div>
            <h1>Election Dashboard</h1>
            <p>MESA 2026 | Results</p>
          </div>
        </div>
        <div className="widget-header-right">
          <button onClick={refreshData} className="widget-refresh" disabled={refreshing}>
            {refreshing ? 'Syncing...' : 'Refresh'}
          </button>
          <button onClick={onLogout} className="widget-logout">
            Logout
          </button>
        </div>
      </div>

      {/* Stats Widgets - No Icons */}
      <div className="widget-stats-grid">
        <div className="stat-widget">
          <div className="stat-widget-info">
            <h3>Total Voters</h3>
            <p className="stat-widget-value">{stats.totalVoters}</p>
          </div>
        </div>
        <div className="stat-widget">
          <div className="stat-widget-info">
            <h3>Votes Cast</h3>
            <p className="stat-widget-value">{stats.votesCast}</p>
          </div>
        </div>
        <div className="stat-widget">
          <div className="stat-widget-info">
            <h3>Turnout</h3>
            <p className="stat-widget-value">{stats.turnout}%</p>
            <div className="stat-progress">
              <div className="stat-progress-fill" style={{ width: `${stats.turnout}%` }} />
            </div>
          </div>
        </div>
        <div className="stat-widget">
          <div className="stat-widget-info">
            <h3>Positions</h3>
            <p className="stat-widget-value">{stats.positionsCount}</p>
          </div>
        </div>
        <div className="stat-widget">
          <div className="stat-widget-info">
            <h3>Candidates</h3>
            <p className="stat-widget-value">{stats.candidatesCount}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="widget-tabs">
        <button className={`widget-tab ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
          Overview
        </button>
        <button className={`widget-tab ${activeTab === 'positions' ? 'active' : ''}`} onClick={() => setActiveTab('positions')}>
          Positions
        </button>
        <button className={`widget-tab ${activeTab === 'voters' ? 'active' : ''}`} onClick={() => setActiveTab('voters')}>
          Voters
        </button>
        <button className={`widget-tab ${activeTab === 'support' ? 'active' : ''}`} onClick={() => setActiveTab('support')}>
          Support
        </button>
        <button className={`widget-tab ${activeTab === 'activity' ? 'active' : ''}`} onClick={() => setActiveTab('activity')}>
          Activity
        </button>
        <button onClick={exportResults} className="widget-export">
          Export CSV
        </button>
      </div>

      {/* Overview Tab - Position Cards */}
      {activeTab === 'overview' && (
        <div className="widget-positions">
          {Object.keys(resultsByPosition).length === 0 ? (
            <div className="widget-empty">
              <p>No votes recorded yet</p>
              <span>Results will appear once voting begins</span>
            </div>
          ) : (
            Object.entries(resultsByPosition).map(([position, candidates]) => {
              const totalVotes = getTotalVotesForPosition(position)
              const showOutcomeBadges = totalVotes > 0
              const isExpanded = Boolean(expandedOverviewPositions[position])
              const visibleCandidates = isExpanded ? candidates : candidates.slice(0, 3)
              const hiddenCount = Math.max(candidates.length - 3, 0)
              const leaders = candidates.filter(
                (candidate) => candidate.vote_count === (candidates[0]?.vote_count || 0)
              )
              const hasTie = leaders.length > 1
              return (
                <div key={position} className="position-widget">
                  <div className="position-widget-header">
                    <div className="position-widget-title">
                      <h3>{position}</h3>
                    </div>
                    <div className="position-widget-stats">
                      <span className="total-votes">{totalVotes} votes</span>
                      {showOutcomeBadges && (
                        <span className={`result-summary-badge ${hasTie ? 'tie' : 'winner'}`}>
                          {hasTie ? `Tied: ${leaders.length} candidates` : `Winner: ${leaders[0]?.candidate_name}`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="position-widget-list">
                    {visibleCandidates.map((candidate, index) => {
                      const percentage = totalVotes ? ((candidate.vote_count / totalVotes) * 100).toFixed(1) : 0
                      const statusMeta = getCandidateStatusMeta(candidates, candidate.candidate_id)
                      return (
                        <div key={candidate.candidate_id} className="candidate-widget-item">
                          <div className="candidate-widget-rank">{index + 1}</div>
                          <div className="candidate-widget-info">
                            <div className="candidate-widget-name">{candidate.candidate_name}</div>
                            <div className="candidate-widget-bar">
                              <div className="candidate-widget-progress" style={{ width: `${percentage}%` }} />
                            </div>
                            <div className="candidate-widget-stats">
                              <span>{candidate.vote_count} votes</span>
                              <span>{percentage}%</span>
                              {statusMeta && (
                                <span className={`result-status-badge ${statusMeta.tone}`}>{statusMeta.label}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                    {hiddenCount > 0 && (
                      <button
                        type="button"
                        className="candidate-widget-more"
                        onClick={() => toggleOverviewPosition(position)}
                      >
                        {isExpanded ? 'Show fewer candidates' : `+${hiddenCount} more candidates`}
                      </button>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Positions Tab */}
      {activeTab === 'positions' && (
        <div className="widget-positions-full">
          <div className="widget-positions-grid">
            {Object.entries(resultsByPosition).map(([position, candidates]) => {
              const totalVotes = getTotalVotesForPosition(position)
              const showOutcomeBadges = totalVotes > 0
              const leaders = candidates.filter(
                (candidate) => candidate.vote_count === (candidates[0]?.vote_count || 0)
              )
              const hasTie = leaders.length > 1
              return (
                <div key={position} className="position-full-card">
                  <div className="position-full-header">
                    <h3>{position}</h3>
                    {showOutcomeBadges && (
                      <span className={`result-summary-badge ${hasTie ? 'tie' : 'winner'}`}>
                        {hasTie ? `Tied: ${leaders.length} candidates` : `Winner: ${leaders[0]?.candidate_name}`}
                      </span>
                    )}
                    <p>{candidates.length} candidates | {totalVotes} votes</p>
                  </div>
                  <div className="position-full-list">
                    {candidates.map((candidate, idx) => {
                      const statusMeta = getCandidateStatusMeta(candidates, candidate.candidate_id)
                      return (
                      <div key={candidate.candidate_id} className="candidate-full-item">
                        <div className={`candidate-full-rank ${statusMeta?.tone || ''}`}>{idx + 1}</div>
                        <DashboardCandidateAvatar
                          name={candidate.candidate_name}
                          imageUrl={candidate.candidate_image}
                        />
                        <div className="candidate-full-info">
                          <div className="candidate-full-name">{candidate.candidate_name}</div>
                          <div className="candidate-full-bio">
                            {candidate.candidate_bio ? candidate.candidate_bio.substring(0, 60) : 'No bio available'}
                            {candidate.candidate_bio?.length > 60 && '...'}
                          </div>
                        </div>
                        <div className="candidate-full-meta-right">
                          <div className="candidate-full-votes">{candidate.vote_count} votes</div>
                          {statusMeta && (
                            <span className={`result-status-badge ${statusMeta.tone}`}>{statusMeta.label}</span>
                          )}
                        </div>
                      </div>
                    )})}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Voters Tab */}
      {activeTab === 'voters' && (
        <div className="widget-voters">
          <div className="widget-voters-header">
            <h3>Voter Register</h3>
            <p>{votersList.length} students loaded from the imported register for management and tracking</p>
            <div className="widget-voters-toolbar">
              <div className="widget-voters-filters">
                <button
                  type="button"
                  className={`widget-filter-chip ${voterFilter === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setVoterFilter('all')
                    setVoterPage(1)
                  }}
                >
                  All ({votersList.length})
                </button>
                <button
                  type="button"
                  className={`widget-filter-chip ${voterFilter === 'pending' ? 'active' : ''}`}
                  onClick={() => {
                    setVoterFilter('pending')
                    setVoterPage(1)
                  }}
                >
                  Pending ({totalPendingVoters})
                </button>
                <button
                  type="button"
                  className={`widget-filter-chip ${voterFilter === 'voted' ? 'active' : ''}`}
                  onClick={() => {
                    setVoterFilter('voted')
                    setVoterPage(1)
                  }}
                >
                  Voted ({totalVotedVoters})
                </button>
              </div>
            </div>
            <div className="widget-voters-summary">
              <span>
                Showing {filteredVotersList.length ? voterPageStartIndex + 1 : 0}-{voterPageEndIndex} of {filteredVotersList.length} filtered students
              </span>
              <span>Page {currentVoterPage} of {totalVoterPages}</span>
            </div>
          </div>
          <div className="widget-voters-list">
            {visibleVoters.length === 0 && (
              <div className="widget-empty-small">
                <p>No students match the current voter search or filter.</p>
              </div>
            )}
            {visibleVoters.map((voter, idx) => {
              const voterMeta = [voter.reg_number, voter.course, voter.school || voter.faculty]
                .filter(Boolean)
                .join(' | ')
              const voterTrackingMeta = [voter.student_number]
                .filter(Boolean)
                .join(' | ')

              return (
                <div key={voter.id || `${voter.reg_number}-${idx}`} className="voter-widget-item">
                  <div className="voter-widget-info">
                    <span className="voter-row-number">#{voterPageStartIndex + idx + 1}</span>
                    <span className="voter-name">{voter.full_name || 'Student record'}</span>
                    <span className="voter-email">{voter.email || 'No email recorded'}</span>
                    <span className="voter-reg">{voterMeta}</span>
                    {voterTrackingMeta && <span className="voter-tracking">{voterTrackingMeta}</span>}
                  </div>
                  <div className="voter-widget-status">
                    <span className={`status-badge ${voter.has_voted ? 'voted' : 'pending'}`}>
                      {voter.has_voted ? 'Voted' : 'Pending'}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="widget-voters-footer">
            <button
              type="button"
              className="widget-pagination-btn"
              onClick={() => setVoterPage((page) => Math.max(page - 1, 1))}
              disabled={currentVoterPage <= 1}
            >
              Previous
            </button>
            <span className="widget-pagination-label">
              Page {currentVoterPage} of {totalVoterPages}
            </span>
            <button
              type="button"
              className="widget-pagination-btn"
              onClick={() => setVoterPage((page) => Math.min(page + 1, totalVoterPages))}
              disabled={currentVoterPage >= totalVoterPages}
            >
              Next
            </button>
          </div>
        </div>
      )}

      {activeTab === 'support' && (
        <div className="widget-support">
          <div className="widget-support-card">
            <div className="widget-support-header">
              <h3>Voucher Support</h3>
              <p>Use this only when a student has already requested a voucher but the email has not reached their inbox yet.</p>
            </div>

            <form onSubmit={handleSupportLookup} className="widget-support-form">
              <div className="widget-support-grid">
                <label className="widget-support-field">
                  <span>Email Address</span>
                  <input
                    type="email"
                    value={supportEmail}
                    onChange={(event) => setSupportEmail(event.target.value)}
                    placeholder="student@example.com"
                    className="widget-support-input"
                    autoComplete="off"
                    required
                  />
                </label>

                <label className="widget-support-field">
                  <span>Registration Number</span>
                  <input
                    type="text"
                    value={supportRegNumber}
                    onChange={(event) => setSupportRegNumber(event.target.value)}
                    placeholder="10/U/1234/PS"
                    className="widget-support-input"
                    autoComplete="off"
                    required
                  />
                </label>
              </div>

              <div className="widget-support-actions">
                <button type="submit" className="widget-refresh" disabled={supportLookupLoading}>
                  {supportLookupLoading ? 'Loading voucher...' : 'Lookup current voucher'}
                </button>
              </div>
            </form>

            {supportLookupError && (
              <div className="widget-support-alert widget-support-alert--error">
                {supportLookupError}
              </div>
            )}

            {supportLookupResult && (
              <div className="widget-support-result">
                <div className="widget-support-result-head">
                  <div>
                    <h4>{supportLookupResult.student?.fullName || 'Student record'}</h4>
                    <p>
                      {supportLookupResult.student?.email} | {supportLookupResult.student?.regNumber}
                    </p>
                  </div>
                  <span className={`status-badge ${supportLookupResult.hasVoted ? 'voted' : 'pending'}`}>
                    {supportLookupResult.hasVoted ? 'Already voted' : 'Pending voter'}
                  </span>
                </div>

                <p className="widget-support-note">{supportLookupResult.message}</p>

                {supportLookupResult.voucher?.code ? (
                  <div className="widget-support-code-card">
                    <div className="widget-support-code-head">
                      <span>Current valid voucher code</span>
                      <button
                        type="button"
                        className="widget-pagination-btn widget-support-copy"
                        onClick={handleSupportCopy}
                      >
                        Copy code
                      </button>
                    </div>
                    <div className="widget-support-code">{supportLookupResult.voucher.code}</div>
                    <p className="widget-support-meta">
                      Created {formatKampalaDateTime(supportLookupResult.voucher.createdAt)}
                    </p>
                    <p className="widget-support-note">
                      Confirm the student’s identity before sharing this code. Do not use this panel for students who already voted.
                    </p>
                  </div>
                ) : (
                  <div className="widget-empty-small">
                    <p>No active voucher is available to share for this student right now.</p>
                  </div>
                )}

                {supportCopyNotice && (
                  <div className="widget-support-alert">
                    {supportCopyNotice}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Activity Tab */}
      {activeTab === 'activity' && (
        <div className="widget-activity">
          <div className="widget-activity-header">
            <h3>Recent Voting Activity</h3>
            <p>Real-time voting logs</p>
          </div>
          <div className="widget-activity-timeline">
            {recentActivity.map((activity, idx) => (
              <div key={idx} className="activity-widget-item">
                <div className="activity-widget-dot"></div>
                <div className="activity-widget-content">
                  <div className="activity-widget-title">
                    Vote cast for <strong>{activity.candidates?.name}</strong>
                  </div>
                  <div className="activity-widget-meta">
                    <span>{activity.candidates?.positions?.name}</span>
                    <span>{formatKampalaDateTime(activity.voted_at)}</span>
                  </div>
                  <div className="activity-widget-voter">
                    Voter: {activity.students?.full_name || activity.students?.email}
                  </div>
                </div>
              </div>
            ))}
            {recentActivity.length === 0 && (
              <div className="widget-empty-small">
                <p>No voting activity recorded yet</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminDashboard

