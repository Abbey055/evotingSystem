import { createClient } from 'npm:@supabase/supabase-js@2.49.8'

const defaultAllowedOrigins = [
  'https://faculty-voting-system-silk.vercel.app',
  'https://mak-school-of-education-elections.vercel.app',
  'https://mak-school-of-education-elections.app',
  'http://localhost:3000',
]

const configuredAllowedOrigins = (Deno.env.get('VOUCHER_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const allowedOrigins = new Set(
  configuredAllowedOrigins.length ? configuredAllowedOrigins : defaultAllowedOrigins
)

const securityHeaders = {
  'Cache-Control': 'no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

const voucherCooldownSeconds = Math.max(
  15,
  Number.parseInt(Deno.env.get('VOUCHER_REQUEST_COOLDOWN_SECONDS') ?? '45', 10) || 45
)

const getRequestOrigin = (request: Request) => {
  const origin = request.headers.get('origin')?.trim()

  if (origin) {
    return origin
  }

  const referer = request.headers.get('referer')?.trim()

  if (!referer) {
    return ''
  }

  try {
    return new URL(referer).origin
  } catch {
    return ''
  }
}

const buildCorsHeaders = (request: Request) => {
  const origin = getRequestOrigin(request)
  const allowOrigin = allowedOrigins.has(origin) ? origin : 'null'

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const json = (request: Request, body: Record<string, unknown>, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(request),
      ...securityHeaders,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  })

const normalizeEmail = (value = '') => value.trim().toLowerCase()
const normalizeRegNumber = (value = '') => value.trim().toUpperCase()
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const regNumberPattern = /^[A-Z0-9/-]{5,32}$/

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? ''
const senderEmail = Deno.env.get('VOUCHER_FROM_EMAIL') ?? ''
const replyToEmail = Deno.env.get('VOUCHER_REPLY_TO_EMAIL') ?? ''
const appName = Deno.env.get('VOUCHER_APP_NAME') ?? 'MESA Voting Portal'
const returnVoucherCodeToClient =
  (Deno.env.get('VOUCHER_RETURN_CODE_TO_CLIENT') ?? '').trim().toLowerCase() === 'true'
const authorizedFacultyName = 'school of education'
const alreadyVotedMessage = 'You have already submitted a ballot with this student record.'
type ErrorWithMeta = Error & { status?: number; retryAfter?: number }

const isAuthorizedStudentRecord = (student: { school?: string | null; faculty?: string | null } | null) => {
  if (!student) {
    return false
  }

  const normalizedSchool = (student.school ?? '').trim().toLowerCase()
  const normalizedFaculty = (student.faculty ?? '').trim().toLowerCase()

  return normalizedSchool === authorizedFacultyName || normalizedFaculty === authorizedFacultyName
}

const getStudentSchoolLabel = (student: { school?: string | null; faculty?: string | null } | null) => {
  const schoolLabel = (student?.school ?? student?.faculty ?? '').trim()
  return schoolLabel || 'another school'
}

const getStudentAccessMessage = (
  accessStatus: string,
  email: string,
  student: { school?: string | null; faculty?: string | null } | null
) => {
  switch (accessStatus) {
    case 'not-registered':
      return `Access denied. ${email} is not recorded in the School of Education voter register.`
    case 'reg-mismatch':
      return `Access denied. The registration number does not match the voter register for ${email}. Please check your email and registration number and try again.`
    case 'wrong-school':
      return `Access denied. This portal is only for students from the School of Education. Your register record is listed under ${getStudentSchoolLabel(student)}.`
    case 'duplicate-register-records':
      return 'Access denied. We found more than one voter-register record for this email address. Please contact the election administrator.'
    default:
      return 'Access denied. Your student record could not be verified.'
  }
}

const getAccessStatusCode = (accessStatus: string) => {
  switch (accessStatus) {
    case 'wrong-school':
      return 403
    case 'duplicate-register-records':
      return 409
    case 'reg-mismatch':
    case 'not-registered':
    default:
      return 404
  }
}

const adminClient = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
})

const markStudentAsVoted = async (email: string, regNumber = '') => {
  let query = adminClient.from('students').update({ has_voted: true }).eq('email', email)

  if (regNumber) {
    query = query.eq('reg_number', regNumber)
  }

  const { error } = await query
  if (error) {
    throw error
  }
}

const closeOpenVouchers = async (email: string) => {
  const { error } = await adminClient
    .from('vouchers')
    .update({ is_used: true })
    .eq('email', email)
    .eq('is_used', false)

  if (error) {
    throw error
  }
}

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

const getStudentVoteState = async (email: string, regNumber = '') => {
  const [studentResponse, votesResponse] = await Promise.all([
    adminClient
      .from('students')
      .select('email, reg_number, has_voted, school, faculty')
      .eq('email', email)
      .limit(2),
    adminClient.from('votes').select('id', { count: 'exact', head: true }).eq('student_email', email),
  ])

  if (studentResponse.error) {
    throw studentResponse.error
  }

  if (votesResponse.error) {
    throw votesResponse.error
  }

  const registerRecords = studentResponse.data ?? []
  const studentRecord = registerRecords[0] ?? null
  const normalizedStoredRegNumber = normalizeRegNumber(studentRecord?.reg_number ?? '')
  const registrationMatches =
    Boolean(studentRecord) && (!regNumber || normalizedStoredRegNumber === regNumber)

  let accessStatus = 'authorized'

  if (registerRecords.length > 1) {
    accessStatus = 'duplicate-register-records'
  } else if (!studentRecord) {
    accessStatus = 'not-registered'
  } else if (!registrationMatches) {
    accessStatus = 'reg-mismatch'
  } else if (!isAuthorizedStudentRecord(studentRecord)) {
    accessStatus = 'wrong-school'
  }

  const authorizedStudent = accessStatus === 'authorized' ? studentRecord : null

  return {
    student: authorizedStudent,
    studentRecord,
    accessStatus,
    accessMessage: getStudentAccessMessage(accessStatus, email, studentRecord),
    hasVoted: Boolean(studentRecord?.has_voted),
    voteCount: votesResponse.count || 0,
  }
}

const sendVoucherEmail = async (recipientEmail: string, voucherCode: string) => {
  const safeAppName = escapeHtml(appName)
  const emailPayload: Record<string, unknown> = {
    from: senderEmail,
    to: [recipientEmail],
    subject: `${appName} voting voucher`,
    text: [
      `Your ${appName} voucher code is ${voucherCode}.`,
      '',
      'Copy and paste this code into the voucher field to continue to the ballot.',
      'This voucher can be used only once, and only the latest email sent to you remains valid.',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
        <h2 style="margin-bottom: 12px;">${safeAppName}</h2>
        <p>Your voting voucher code is:</p>
        <div style="margin: 24px 0; padding: 16px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 0.25em; background: #eff6ff; border-radius: 14px; color: #1d4ed8;">
          ${voucherCode}
        </div>
        <p>Copy and paste this code into the voucher field to continue to the ballot.</p>
        <p>This voucher can be used only once, and only the latest email sent to you remains valid.</p>
      </div>
    `,
  }

  if (replyToEmail) {
    emailPayload.reply_to = replyToEmail
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(emailPayload),
  })

  if (response.ok) {
    return
  }

  const payload = await response.json().catch(() => null)
  const errorMessage =
    payload?.message ||
    payload?.error?.message ||
    'Could not send the voucher email right now.'

  throw new Error(errorMessage)
}

const assertAllowedOrigin = (request: Request) => {
  const origin = getRequestOrigin(request)

  if (!origin || !allowedOrigins.has(origin)) {
    return false
  }

  return true
}

const assertVoucherCooldown = async (email: string) => {
  const { data, error } = await adminClient
    .from('vouchers')
    .select('created_at')
    .eq('email', email)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data?.created_at) {
    return
  }

  const lastVoucherIssuedAt = new Date(data.created_at).getTime()

  if (!Number.isFinite(lastVoucherIssuedAt)) {
    return
  }

  const elapsedMs = Date.now() - lastVoucherIssuedAt
  const cooldownMs = voucherCooldownSeconds * 1000

  if (elapsedMs >= cooldownMs) {
    return
  }

  const retryAfter = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000))
  const errorWithMeta = new Error(
    `Please wait ${retryAfter} second${retryAfter === 1 ? '' : 's'} before requesting another voucher.`
  ) as ErrorWithMeta

  errorWithMeta.status = 429
  errorWithMeta.retryAfter = retryAfter
  throw errorWithMeta
}

Deno.serve(async (request) => {
  if (!assertAllowedOrigin(request)) {
    return json(request, { error: 'Origin not allowed.' }, 403)
  }

  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        ...buildCorsHeaders(request),
        ...securityHeaders,
      },
    })
  }

  if (request.method !== 'POST') {
    return json(request, { error: 'Method not allowed.' }, 405)
  }

  const contentType = request.headers.get('content-type') ?? ''

  if (!contentType.toLowerCase().includes('application/json')) {
    return json(request, { error: 'Content-Type must be application/json.' }, 415)
  }

  if (!supabaseUrl || !serviceRoleKey || !resendApiKey || !senderEmail) {
    return json(
      request,
      {
        error: 'Voucher email delivery is temporarily unavailable. Please contact the election administrator.',
      },
      500
    )
  }

  try {
    const payload = await request.json().catch(() => null)
    const email = normalizeEmail(payload?.email)
    const regNumber = normalizeRegNumber(payload?.regNumber)

    if (!email || !regNumber) {
      return json(request, { error: 'Email and registration number are required.' }, 400)
    }

    if (!emailPattern.test(email) || !regNumberPattern.test(regNumber)) {
      return json(request, { error: 'Enter a valid email and registration number.' }, 400)
    }

    const voteState = await getStudentVoteState(email, regNumber)

    if (!voteState.student) {
      return json(request, { error: voteState.accessMessage }, getAccessStatusCode(voteState.accessStatus))
    }

    if (voteState.hasVoted || voteState.voteCount > 0) {
      await Promise.allSettled([markStudentAsVoted(email, regNumber), closeOpenVouchers(email)])
      return json(request, { error: alreadyVotedMessage }, 409)
    }

    await assertVoucherCooldown(email)

    const { data: voucherCode, error: voucherError } = await adminClient.rpc('generate_voucher', {
      student_email: email,
    })

    if (voucherError) {
      const details = [voucherError.message, voucherError.details, voucherError.hint]
        .filter(Boolean)
        .join(' ')

      if (details.includes('ALREADY_VOTED')) {
        await Promise.allSettled([markStudentAsVoted(email, regNumber), closeOpenVouchers(email)])
        return json(request, { error: alreadyVotedMessage }, 409)
      }

      if (details.includes('INVALID_STUDENT')) {
        return json(
          request,
          { error: `Access denied. ${email} is not recorded in the School of Education voter register.` },
          404
        )
      }

      throw voucherError
    }

    await sendVoucherEmail(email, voucherCode)

    const responseBody: Record<string, unknown> = {
      success: true,
      message: `We sent a 6-character voucher code to ${email}. Copy it from your inbox and paste it below to continue to the ballot.`,
    }

    if (returnVoucherCodeToClient) {
      responseBody.voucherCode = voucherCode
      responseBody.message = `We sent a 6-character voucher code to ${email}, and it has been filled in automatically so the student can continue immediately.`
    }

    return json(request, responseBody)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unexpected server error.'
    const status = (error as ErrorWithMeta)?.status || 500
    const retryAfter = (error as ErrorWithMeta)?.retryAfter

    return json(
      request,
      { error: message },
      status,
      retryAfter ? { 'Retry-After': String(retryAfter) } : {}
    )
  }
})
