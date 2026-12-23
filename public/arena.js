// DAYVOLT Arena — lazy-loaded social leaderboard, friends, squads, challenges & privacy UI.
// Never uses fake leaderboard users or fabricated statistics.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CATEGORIES = [
  ['consistent', 'Most Consistent'],
  ['study', 'Study Champions'],
  ['fitness', 'Fitness Consistency'],
  ['skills', 'Skill Builders'],
  ['comeback', 'Comeback Champions'],
];

const PERIODS = [
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['all_time', 'All-time'],
];

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

let state = {
  tab: 'leaderboard',
  scope: 'public',
  period: 'weekly',
  category: 'consistent',
  squadId: '',
  page: 1,
  loading: false,
  error: '',
  board: null,
  friendsData: null,
  searchQuery: '',
  searchResults: null,
  squads: [],
  challenges: [],
  privacy: null,
  privacyMsg: '',
  privacyErr: '',
  busyAction: false,
  pendingInvite: '',
};

let ctx = null;

async function apiJson(path, opts = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
  });
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    const err = new Error('Arena backend database is not connected on this deployment.');
    err.code = 'NO_API';
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed.');
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

function skeletonRows(count = 4) {
  return `<div class="skeleton-list" aria-busy="true" aria-label="Loading">
    ${Array.from({ length: count }, () => `<div class="skeleton-row"><div class="skel skel-circle"></div><div class="skel-stack"><div class="skel skel-line"></div><div class="skel skel-line short"></div></div><div class="skel skel-pill"></div></div>`).join('')}
  </div>`;
}

function scoreInfoModal() {
  ctx.modal('How VOLT Score works', `
    <p class="subtitle">A normalized 0–100 consistency score — never ranked solely by task count or raw XP.</p>
    <div class="score-rules">
      <div class="score-rule"><strong>40%</strong><div><b>Daily planned completion</b><p>Average share of scheduled quests completed each day (capped at 100%/day).</p></div></div>
      <div class="score-rule"><strong>30%</strong><div><b>Consistent active days</b><p>Days with at least one meaningful win. Scheduled rest days (up to 2/week) are never penalized.</p></div></div>
      <div class="score-rule"><strong>20%</strong><div><b>Meaningful goal progress</b><p>Time and milestone progress from real tasks/goals. Trivial repeats and spam are capped (max 6 scored/day).</p></div></div>
      <div class="score-rule"><strong>10%</strong><div><b>Streak maintenance</b><p>Best streak inside the window, ignoring your scheduled rest days.</p></div></div>
    </div>
    <p class="small-text"><b>Anti-gaming & fairness:</b> Duplicate titles on the same day do not stack XP. New users ramp fairly over their first days. Historical closed-week scores are locked so retroactive edits cannot rewrite past rankings. Ties break deterministically by Score → XP → Active Days → Join Date.</p>
    <p class="small-text"><b>Transparency:</b> Activity records are self-reported unless independently verified. Body weight, appearance, or sensitive health data are never used.</p>
    <div class="modal-actions"><button class="btn primary" data-act="close-modal">Got it</button></div>
  `);
}

function reportModal(userId, username) {
  ctx.modal('Report user', `
    <p class="subtitle">Report <b>@${esc(username)}</b> for review. All reports are confidential.</p>
    <form id="arenaReportForm" class="auth-form">
      <input type="hidden" name="targetUserId" value="${esc(userId)}">
      <div><label>Reason</label>
        <select name="reason" class="field">
          <option value="inappropriate_name">Inappropriate username or bio</option>
          <option value="harassment">Harassment</option>
          <option value="impersonation">Impersonation</option>
          <option value="spam">Spam</option>
          <option value="cheating">Suspicious score manipulation</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div><label>Details (optional)</label><textarea name="details" class="field" maxlength="500" style="min-height:80px" placeholder="Brief context..."></textarea></div>
      <div class="modal-actions">
        <button type="button" class="btn outline" data-act="close-modal">Cancel</button>
        <button type="submit" class="btn danger">Submit report</button>
      </div>
    </form>
  `);
}

async function loadTabData() {
  if (!ctx.serverApiAvailable) {
    state.loading = false;
    state.error = '';
    paint();
    return;
  }
  state.loading = true;
  state.error = '';
  paint();
  try {
    if (state.tab === 'leaderboard') {
      if (ctx.isCloud() && !state.squads.length) {
        try { const sq = await apiJson('/api/arena/squads'); state.squads = sq.squads || []; } catch {}
      }
      const qs = new URLSearchParams({
        period: state.period,
        category: state.category,
        scope: state.scope,
        page: String(state.page),
        limit: '20',
      });
      if (state.scope === 'squad' && state.squadId) qs.set('squadId', state.squadId);
      state.board = await apiJson('/api/arena/leaderboard?' + qs.toString());
    } else if (state.tab === 'friends') {
      if (ctx.isCloud()) state.friendsData = await apiJson('/api/arena/friends');
    } else if (state.tab === 'squads') {
      if (ctx.isCloud()) {
        const res = await apiJson('/api/arena/squads');
        state.squads = res.squads || [];
      }
    } else if (state.tab === 'challenges') {
      const res = await apiJson('/api/arena/challenges');
      state.challenges = res.challenges || [];
      if (ctx.isCloud()) {
        try { const sq = await apiJson('/api/arena/squads'); state.squads = sq.squads || []; } catch {}
      }
    } else if (state.tab === 'privacy') {
      if (ctx.isCloud()) {
        const res = await apiJson('/api/arena/privacy');
        state.privacy = res.profile;
      }
    }
  } catch (err) {
    state.error = err.message || 'Could not load VOLT Arena.';
  } finally {
    state.loading = false;
    paint();
  }
}

function movementBadge(delta) {
  if (!delta) return '<span class="rank-move flat">—</span>';
  if (delta > 0) return `<span class="rank-move up" title="Moved up ${delta}">▲ ${delta}</span>`;
  return `<span class="rank-move down" title="Moved down ${Math.abs(delta)}">▼ ${Math.abs(delta)}</span>`;
}

function renderLeaderboard() {
  const isCloud = ctx.isCloud();
  const scopeBtns = `
    <div class="filters" style="margin-bottom:10px">
      <button class="chip ${state.scope === 'public' ? 'active' : ''}" data-arena-scope="public">Public</button>
      <button class="chip ${state.scope === 'friends' ? 'active' : ''}" data-arena-scope="friends" ${!isCloud ? 'disabled title="Sign in for friends rankings"' : ''}>Friends</button>
      <button class="chip ${state.scope === 'squad' ? 'active' : ''}" data-arena-scope="squad" ${!isCloud ? 'disabled title="Sign in for squad rankings"' : ''}>Squad</button>
      ${state.scope === 'squad' && state.squads.length ? `
        <select class="field" data-arena-squad-select style="width:auto;padding:5px 10px;font-size:12px">
          ${state.squads.map((s) => `<option value="${esc(s.id)}" ${state.squadId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
        </select>
      ` : ''}
    </div>`;

  const controls = `
    <div class="arena-controls">
      <div class="filters" style="margin:0">
        ${PERIODS.map(([id, label]) => `<button class="chip ${state.period === id ? 'active' : ''}" data-arena-period="${id}">${label}</button>`).join('')}
      </div>
      <div class="filters" style="margin:0">
        ${CATEGORIES.map(([id, label]) => `<button class="chip ${state.category === id ? 'active' : ''}" data-arena-cat="${id}">${label}</button>`).join('')}
      </div>
    </div>`;

  if (!ctx.serverApiAvailable) {
    return `${scopeBtns}${controls}<div class="panel empty"><b>Shared backend database required</b>Public leaderboards, friends, and squads require a connected persistent backend database. On static device-only deployments, your local personal progress stays private on this device.</div>`;
  }
  if (state.scope === 'squad' && !state.squads.length && isCloud) {
    return `${scopeBtns}${controls}<div class="panel empty"><b>No squad yet</b>Create or join a VOLT Squad first to compare consistency with your group.<div style="margin-top:12px"><button class="btn primary small" data-arena-tab="squads">Open Squads</button></div></div>`;
  }
  if (state.loading) return `${scopeBtns}${controls}<div class="panel">${skeletonRows(5)}</div>`;
  if (state.error) return `${scopeBtns}${controls}<div class="panel empty"><b>Could not load rankings</b>${esc(state.error)}<div style="margin-top:12px"><button class="btn outline small" data-arena-retry>Try again</button></div></div>`;

  const b = state.board;
  const optInBanner = isCloud && state.scope === 'public' && b && !b.optedIn
    ? `<div class="arena-optin-banner"><div><b>Your profile is private by default.</b><p>Opt in with explicit consent to appear on public rankings using only your chosen public username and VOLT Score.</p></div><button class="btn primary small" data-arena-tab="privacy">Privacy & opt in</button></div>`
    : !isCloud && state.scope === 'public'
      ? `<div class="arena-optin-banner"><div><b>Browsing as guest.</b><p>Create a free account to track your official VOLT Score, join Squads, and opt in to public rankings.</p></div><button class="btn primary small" data-act="open-auth">Sign in / Create account</button></div>`
      : '';

  const myRankCard = b?.myRank ? `
    <div class="my-rank-bar">
      <div class="rank-num">#${b.myRank.rank}</div>
      <div class="avatar" style="--avatar-bg:${esc(b.myRank.avatarColor)}">${esc(b.myRank.displayName[0]?.toUpperCase() || 'D')}</div>
      <div class="task-main"><b>Your rank · ${esc(b.myRank.displayName)}</b><div class="task-detail">@${esc(b.myRank.username)} · ${b.myRank.activeDays} active days · ${b.myRank.earnedXp} XP</div></div>
      <div class="volt-score-pill"><strong>${b.myRank.voltScore}</strong><small>/100</small></div>
    </div>` : '';

  const podium = b?.topThree?.length ? `
    <div class="podium-grid">
      ${b.topThree.map((p) => `
        <div class="podium-card rank-${p.rank}">
          <span class="podium-medal">#${p.rank}</span>
          <div class="podium-avatar" style="--avatar-bg:${esc(p.avatarColor)}">${esc(p.displayName[0]?.toUpperCase() || 'V')}</div>
          <b>${esc(p.displayName)}</b>
          <small>@${esc(p.username)}</small>
          <div class="podium-score">${p.voltScore}<span>/100</span></div>
          <div class="podium-meta">${p.earnedXp} XP · ${p.activeDays}d active</div>
        </div>
      `).join('')}
    </div>` : '';

  const rows = b?.entries?.length ? `
    <div class="panel" style="padding:8px 18px">
      ${b.entries.map((e) => `
        <div class="lb-row ${e.isMe ? 'is-me' : ''}">
          <div class="lb-rank"><b>#${e.rank}</b>${movementBadge(e.rankDelta)}</div>
          <div class="avatar" style="--avatar-bg:${esc(e.avatarColor)};width:36px;height:36px;font-size:14px;flex:none">${esc(e.displayName[0]?.toUpperCase() || 'V')}</div>
          <div class="task-main">
            <div class="task-title">${esc(e.displayName)} ${e.isMe ? '<span class="pill" style="padding:1px 7px;font-size:10px">You</span>' : ''} ${e.confidence === 'newcomer' ? '<span class="pill" style="padding:1px 7px;font-size:10px">New</span>' : ''}</div>
            <div class="task-detail">@${esc(e.username)} · ${e.activeDays}d active · ${e.earnedXp} XP</div>
          </div>
          <div class="lb-score"><strong>${e.voltScore}</strong><small>VOLT</small></div>
          ${!e.isMe && isCloud ? `<button class="icon-btn" style="width:30px;height:30px" data-arena-report="${esc(e.userId)}" data-arena-username="${esc(e.username)}" title="Report or moderate">···</button>` : ''}
        </div>
      `).join('')}
      ${b.total > b.limit ? `
        <div class="modal-actions" style="justify-content:space-between;padding:10px 0 6px;margin:0">
          <button class="btn small outline" data-arena-page="${b.page - 1}" ${b.page <= 1 ? 'disabled' : ''}>Previous</button>
          <span class="small-text">Page ${b.page} · ${b.total} participants</span>
          <button class="btn small outline" data-arena-page="${b.page + 1}" ${!b.hasMore ? 'disabled' : ''}>Next</button>
        </div>` : ''}
    </div>` : `<div class="panel empty"><b>No ranked participants yet</b>${state.scope === 'public' ? 'Opt in from Privacy to be the first verified participant on this board. No fake users are ever shown.' : 'Invite friends or add squad members to see rankings here.'}</div>`;

  return `${optInBanner}${scopeBtns}${controls}${myRankCard}${podium}${rows}
    <p class="small-text" style="margin-top:12px">Activity records are self-reported unless independently verified. <button type="button" class="plain-button" data-arena-score-info>How VOLT Score works →</button></p>`;
}

function renderFriends() {
  if (!ctx.isCloud()) return `<div class="panel empty"><b>Sign in to connect with friends</b>Create a free account to search users by public username, send friend requests, and view friends-only rankings.<div style="margin-top:14px"><button class="btn primary small" data-act="open-auth">Sign in / Create account</button></div></div>`;
  if (!ctx.serverApiAvailable) return `<div class="panel empty"><b>Shared backend database required</b>Connect a persistent backend database to enable friend requests.</div>`;
  if (state.loading) return `<div class="panel">${skeletonRows(4)}</div>`;

  const fd = state.friendsData || { friends: [], incoming: [], outgoing: [], blocked: [] };
  const searchHtml = state.searchResults !== null ? (
    state.searchResults.length
      ? state.searchResults.map((u) => `
          <div class="lb-row">
            <div class="avatar" style="--avatar-bg:${esc(u.avatarColor)};width:34px;height:34px;flex:none">${esc(u.displayName[0]?.toUpperCase() || 'V')}</div>
            <div class="task-main"><div class="task-title">${esc(u.displayName)}</div><div class="task-detail">@${esc(u.username)}</div></div>
            <button class="btn small primary" data-arena-add-friend="${esc(u.username)}">Add friend</button>
          </div>`).join('')
      : '<p class="small-text">No public users matched that search.</p>'
  ) : '';

  return `<div class="two-col">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><div><h2>Find friends</h2><p>Search opted-in users by public username.</p></div></div>
        <form id="arenaSearchForm" class="search-inline">
          <input class="field" name="q" placeholder="Search @username..." value="${esc(state.searchQuery)}" minlength="2" maxlength="32">
          <button class="btn primary small" type="submit">Search</button>
        </form>
        <div style="margin-top:10px">${searchHtml}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><h2>Your friends</h2><p>${fd.friends.length} connected</p></div></div>
        ${fd.friends.length ? fd.friends.map((f) => `
          <div class="lb-row">
            <div class="avatar" style="--avatar-bg:${esc(f.avatar_color)};width:34px;height:34px;flex:none">${esc(f.display_name[0]?.toUpperCase() || 'V')}</div>
            <div class="task-main"><div class="task-title">${esc(f.display_name)}</div><div class="task-detail">@${esc(f.username)}</div></div>
            <button class="btn small outline" data-arena-unfriend="${esc(f.user_id)}">Remove</button>
            <button class="btn small danger" data-arena-block="${esc(f.user_id)}" title="Block user">Block</button>
          </div>`).join('') : '<div class="empty">No friends yet. Search a public @username above to connect.</div>'}
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><div><h2>Incoming requests</h2><p>${fd.incoming.length} pending</p></div></div>
        ${fd.incoming.length ? fd.incoming.map((r) => `
          <div class="lb-row">
            <div class="task-main"><div class="task-title">${esc(r.display_name)}</div><div class="task-detail">@${esc(r.username)}</div></div>
            <button class="btn small primary" data-arena-fr="${esc(r.id)}" data-fr-act="accept">Accept</button>
            <button class="btn small outline" data-arena-fr="${esc(r.id)}" data-fr-act="decline">Decline</button>
          </div>`).join('') : '<p class="small-text">No incoming requests.</p>'}
      </div>
      <div class="panel">
        <div class="panel-head"><div><h2>Sent requests</h2><p>${fd.outgoing.length} pending</p></div></div>
        ${fd.outgoing.length ? fd.outgoing.map((r) => `
          <div class="lb-row">
            <div class="task-main"><div class="task-title">${esc(r.display_name)}</div><div class="task-detail">@${esc(r.username)}</div></div>
            <button class="btn small outline" data-arena-fr="${esc(r.id)}" data-fr-act="cancel">Cancel</button>
          </div>`).join('') : '<p class="small-text">No outgoing requests.</p>'}
      </div>
      ${fd.blocked.length ? `<div class="panel"><div class="panel-head"><h2>Blocked users</h2></div>${fd.blocked.map((b) => `<div class="lb-row"><div class="task-main"><div class="task-title">@${esc(b.username)}</div></div><button class="btn small outline" data-arena-unblock="${esc(b.user_id)}">Unblock</button></div>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

function renderSquads() {
  if (!ctx.isCloud()) return `<div class="panel empty"><b>Sign in to create or join VOLT Squads</b>Private invite-only groups require a signed-in account.<div style="margin-top:14px"><button class="btn primary small" data-act="open-auth">Sign in / Create account</button></div></div>`;
  if (!ctx.serverApiAvailable) return `<div class="panel empty"><b>Shared backend database required</b>Connect a persistent backend database to use VOLT Squads.</div>`;
  if (state.loading) return `<div class="panel">${skeletonRows(3)}</div>`;

  return `<div class="two-col">
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><div><h2>Your VOLT Squads</h2><p>${state.squads.length} private group${state.squads.length === 1 ? '' : 's'}</p></div></div>
        ${state.squads.length ? state.squads.map((s) => `
          <div class="squad-card">
            <div class="panel-head" style="margin-bottom:8px">
              <div><h3>${esc(s.name)}</h3><p>${s.member_count} member${s.member_count === 1 ? '' : 's'} · ${esc(s.role)}</p></div>
              <button class="btn small primary" data-arena-open-squad-lb="${esc(s.id)}">Leaderboard</button>
            </div>
            ${s.description ? `<p class="small-text">${esc(s.description)}</p>` : ''}
            <div class="invite-row">
              <span>Invite code: <code>${esc(s.invite_code)}</code></span>
              <button class="btn small outline" data-arena-copy-invite="${esc(s.invite_code)}">Copy link</button>
              ${s.role === 'owner' ? `<button class="btn small outline" data-arena-rotate-invite="${esc(s.id)}">Reset code</button>` : ''}
              <button class="btn small danger" data-arena-leave-squad="${esc(s.id)}">Leave</button>
            </div>
          </div>`).join('') : '<div class="empty">No squads yet. Create one or join with an invite code.</div>'}
      </div>
    </div>
    <div class="stack">
      <div class="panel">
        <div class="panel-head"><div><h2>Join with invite code</h2><p>Have a link or code from a friend?</p></div></div>
        <form id="arenaJoinSquadForm" class="search-inline">
          <input class="field" name="inviteCode" required maxlength="16" placeholder="e.g. A7K9P2QX" value="${esc(state.pendingInvite)}">
          <button class="btn primary small" type="submit">Join</button>
        </form>
      </div>
      <div class="panel">
        <div class="panel-head"><div><h2>Create a squad</h2><p>Private accountability group.</p></div></div>
        <form id="arenaCreateSquadForm" class="auth-form">
          <div><label>Squad name</label><input class="field" name="name" required minlength="2" maxlength="60" placeholder="e.g. 5 AM Builders"></div>
          <div><label>Description (optional)</label><input class="field" name="description" maxlength="200" placeholder="Daily study & workout crew"></div>
          <button class="btn primary" type="submit">Create private squad</button>
        </form>
      </div>
    </div>
  </div>`;
}

function renderChallenges() {
  if (!ctx.serverApiAvailable) return `<div class="panel empty"><b>Shared backend database required</b>Connect a persistent backend database to track shared challenges and badges.</div>`;
  if (state.loading) return `<div class="panel">${skeletonRows(3)}</div>`;

  const isCloud = ctx.isCloud();
  const list = state.challenges.length ? `<div class="goal-grid">${state.challenges.map((c) => {
    const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.targetValue)) * 100));
    return `<div class="goal-card">
      <div class="panel-head" style="margin-bottom:8px">
        <span class="pill">${c.isSystem ? 'Community' : esc(c.squadName || 'Squad')}</span>
        ${c.completedAt ? `<span class="badge-earned">Badge: ${esc(c.badgeName)}</span>` : `<span class="small-text" style="margin:0">${c.participantCount} joined</span>`}
      </div>
      <h3>${esc(c.title)}</h3>
      <p style="margin-top:6px">${esc(c.description)}</p>
      <div class="bar" style="--c:var(--lime)"><div style="width:${pct}%"></div></div>
      <div class="goal-meta"><b>${c.progress} / ${c.targetValue}</b><span>${c.durationDays}d window</span></div>
      <div class="goal-actions">
        ${isCloud
          ? (c.joined
            ? `<button class="btn small outline" data-arena-ch-leave="${esc(c.id)}">Leave</button>`
            : `<button class="btn small primary" data-arena-ch-join="${esc(c.id)}">Join challenge</button>`)
          : `<button class="btn small primary" data-act="open-auth">Sign in to join</button>`}
      </div>
    </div>`;
  }).join('')}</div>` : '<div class="panel empty">No challenges available yet.</div>';

  const createSquadChallenge = isCloud && state.squads.length ? `
    <div class="panel section-gap">
      <div class="panel-head"><div><h2>Create private squad challenge</h2><p>Launch a custom goal just for your squad.</p></div></div>
      <form id="arenaCreateChallengeForm" class="auth-form">
        <div class="form-row">
          <div><label>Title</label><input class="field" name="title" required minlength="3" maxlength="80" placeholder="e.g. 10 Study Sessions"></div>
          <div><label>Squad</label><select class="field" name="squadId">${state.squads.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></div>
        </div>
        <div class="form-row">
          <div><label>Goal metric</label><select class="field" name="kind"><option value="active_days">Active days</option><option value="category_wins">Completed wins</option><option value="category_minutes">Logged minutes</option></select></div>
          <div><label>Category</label><select class="field" name="category"><option value="all">All</option><option value="study">Study</option><option value="fitness">Fitness</option><option value="career">Skills / Career</option></select></div>
        </div>
        <div class="form-row">
          <div><label>Target value</label><input class="field" name="targetValue" type="number" min="1" max="10000" value="7"></div>
          <div><label>Duration (days)</label><input class="field" name="durationDays" type="number" min="1" max="90" value="7"></div>
        </div>
        <button class="btn primary" type="submit">Create challenge</button>
      </form>
    </div>` : '';

  return `${list}${createSquadChallenge}`;
}

function renderPrivacy() {
  if (!ctx.isCloud()) return `<div class="panel empty"><b>Your guest workspace is already private</b>Guest progress never leaves this device. Create an account to manage public Arena privacy settings.<div style="margin-top:14px"><button class="btn primary small" data-act="open-auth">Sign in / Create account</button></div></div>`;
  if (!ctx.serverApiAvailable) return `<div class="panel empty"><b>Shared backend database required</b>Connect a persistent backend database to manage public Arena profiles.</div>`;
  if (state.loading || !state.privacy) return `<div class="panel">${skeletonRows(4)}</div>`;

  const p = state.privacy;
  const tzGuess = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
  const commonTzs = [...new Set([p.timezone, tzGuess, 'UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Asia/Tokyo'])];

  return `<div class="panel" style="max-width:680px">
    <div class="panel-head"><div><h2>Arena privacy & fairness settings</h2><p>Private by default. Your email, notes, and personal details are never exposed.</p></div></div>
    <form id="arenaPrivacyForm" class="auth-form">
      <div class="form-row">
        <div><label for="arUsername">Public username</label><input id="arUsername" name="username" class="field" required pattern="[a-z0-9_]{3,24}" maxlength="24" value="${esc(p.username)}"><span class="auth-field-hint">3–24 lowercase letters, numbers, underscores.</span></div>
        <div><label for="arDisplay">Public display name</label><input id="arDisplay" name="displayName" class="field" required maxlength="80" value="${esc(p.displayName)}"></div>
      </div>
      <div><label for="arBio">Public short bio (optional · no emails)</label><input id="arBio" name="bioPublic" class="field" maxlength="140" value="${esc(p.bioPublic)}" placeholder="e.g. Learning Python & staying consistent"></div>
      <div class="form-row">
        <div><label for="arTz">Time zone (for fair daily/streak cutoffs)</label><select id="arTz" name="timezone" class="field">${commonTzs.map((t) => `<option value="${esc(t)}" ${t === p.timezone ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
        <div><label>Scheduled rest days (max 2/week)</label><div class="rest-day-picker">${DAY_LABELS.map((dl, idx) => `<label class="rest-chip"><input type="checkbox" name="restDays" value="${idx}" ${(p.restDays || []).includes(idx) ? 'checked' : ''}><span>${dl}</span></label>`).join('')}</div></div>
      </div>
      <div class="setting-line" style="padding:14px 0 6px">
        <label class="switch-row"><input type="checkbox" name="leaderboardOptIn" ${p.leaderboardOptIn ? 'checked' : ''}> <b>Show my profile on the public VOLT Arena leaderboard</b></label>
        <p class="small-text">Only your username, display name, avatar color, VOLT Score, active days, and XP are shown. You can opt out instantly anytime.</p>
        <label class="switch-row" style="margin-top:8px"><input type="checkbox" name="consentAccepted" ${p.leaderboardOptIn ? 'checked' : ''}> I explicitly consent to share my public consistency stats on VOLT Arena (self-reported).</label>
      </div>
      ${state.privacyErr ? `<p class="auth-error" role="alert">${esc(state.privacyErr)}</p>` : ''}
      ${state.privacyMsg ? `<p class="inline-success" role="status">${esc(state.privacyMsg)}</p>` : ''}
      <div class="modal-actions" style="margin-top:6px"><button class="btn primary" type="submit">Save privacy settings</button></div>
    </form>
  </div>`;
}

function paint() {
  const host = document.getElementById('arenaRoot');
  if (!host) return;
  const tabHtml = `
    <div class="arena-tabs" role="tablist">
      ${[['leaderboard', 'Leaderboard'], ['friends', 'Friends'], ['squads', 'Squads'], ['challenges', 'Challenges'], ['privacy', 'Privacy']]
        .map(([id, label]) => `<button type="button" role="tab" aria-selected="${state.tab === id}" class="auth-tab ${state.tab === id ? 'active' : ''}" data-arena-tab="${id}">${label}</button>`).join('')}
    </div>`;
  const body = state.tab === 'leaderboard' ? renderLeaderboard()
    : state.tab === 'friends' ? renderFriends()
    : state.tab === 'squads' ? renderSquads()
    : state.tab === 'challenges' ? renderChallenges()
    : renderPrivacy();
  host.innerHTML = tabHtml + body;
}

export function renderArenaPage(context) {
  ctx = context;
  // Support invite deep links: #arena?invite=CODE
  const hashMatch = (location.hash || '').match(/invite=([A-Za-z0-9]+)/);
  if (hashMatch && hashMatch[1] !== state.pendingInvite) {
    state.pendingInvite = hashMatch[1].toUpperCase();
    state.tab = 'squads';
  }
  setTimeout(() => loadTabData(), 0);
  return `
    ${ctx.heading('VOLT Arena', 'Fair consistency rankings, squads, and challenges. Private by default.', '<button class="btn outline small" data-arena-score-info>How score works</button>')}
    <div class="arena-hero">
      <div>
        <span class="pill">SELF-REPORTED · FAIR 0–100 SCORE</span>
        <h2>Consistency beats volume.</h2>
        <p>Every score blends daily completion (40%), active days (30%), meaningful progress (20%), and streak maintenance (10%). Scheduled rest days are never penalized.</p>
      </div>
    </div>
    <div id="arenaRoot">${skeletonRows(4)}</div>
  `;
}

export function handleArenaClick(e) {
  if (!ctx) return false;
  const b = e.target.closest('button');
  if (!b) return false;
  const d = b.dataset;

  if (d.arenaScoreInfo !== undefined) { scoreInfoModal(); return true; }
  if (d.arenaTab) { state.tab = d.arenaTab; state.privacyMsg = ''; state.privacyErr = ''; loadTabData(); return true; }
  if (d.arenaScope) { state.scope = d.arenaScope; state.page = 1; if (d.arenaScope === 'squad' && !state.squadId && state.squads.length) state.squadId = state.squads[0].id; loadTabData(); return true; }
  if (d.arenaPeriod) { state.period = d.arenaPeriod; state.page = 1; loadTabData(); return true; }
  if (d.arenaCat) { state.category = d.arenaCat; state.page = 1; loadTabData(); return true; }
  if (d.arenaPage) { state.page = Math.max(1, Number(d.arenaPage) || 1); loadTabData(); return true; }
  if (d.arenaRetry !== undefined) { loadTabData(); return true; }
  if (d.arenaOpenSquadLb) { state.scope = 'squad'; state.squadId = d.arenaOpenSquadLb; state.tab = 'leaderboard'; state.page = 1; loadTabData(); return true; }
  if (d.arenaReport) { reportModal(d.arenaReport, d.arenaUsername || 'user'); return true; }

  if (d.arenaAddFriend) {
    (async () => {
      try {
        await apiJson('/api/arena/friends/request', { method: 'POST', body: JSON.stringify({ username: d.arenaAddFriend }) });
        ctx.toast('Friend request sent!');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaFr) {
    (async () => {
      try {
        await apiJson('/api/arena/friends/respond', { method: 'POST', body: JSON.stringify({ requestId: d.arenaFr, action: d.frAct }) });
        ctx.toast(d.frAct === 'accept' ? 'Friend added!' : 'Request updated.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaUnfriend) {
    (async () => {
      try {
        await apiJson('/api/arena/friends/' + encodeURIComponent(d.arenaUnfriend), { method: 'DELETE' });
        ctx.toast('Friend removed.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaBlock) {
    if (!confirm('Block this user? This removes any friendship or pending requests between you.')) return true;
    (async () => {
      try {
        await apiJson('/api/arena/block', { method: 'POST', body: JSON.stringify({ targetUserId: d.arenaBlock }) });
        ctx.toast('User blocked.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaUnblock) {
    (async () => {
      try {
        await apiJson('/api/arena/block/' + encodeURIComponent(d.arenaUnblock), { method: 'DELETE' });
        ctx.toast('User unblocked.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaCopyInvite) {
    const link = `${location.origin}${location.pathname}#arena?invite=${d.arenaCopyInvite}`;
    (async () => {
      try { await navigator.clipboard.writeText(link); ctx.toast('Invite link copied!'); }
      catch { ctx.toast('Invite code: ' + d.arenaCopyInvite); }
    })();
    return true;
  }
  if (d.arenaRotateInvite) {
    (async () => {
      try {
        await apiJson(`/api/arena/squads/${encodeURIComponent(d.arenaRotateInvite)}/rotate-invite`, { method: 'POST' });
        ctx.toast('New invite code generated.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaLeaveSquad) {
    if (!confirm('Leave this squad?')) return true;
    (async () => {
      try {
        await apiJson(`/api/arena/squads/${encodeURIComponent(d.arenaLeaveSquad)}/leave`, { method: 'POST' });
        ctx.toast('Left squad.');
        if (state.squadId === d.arenaLeaveSquad) state.squadId = '';
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaChJoin) {
    (async () => {
      try {
        await apiJson(`/api/arena/challenges/${encodeURIComponent(d.arenaChJoin)}/join`, { method: 'POST' });
        ctx.toast('Challenge joined!');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  if (d.arenaChLeave) {
    (async () => {
      try {
        await apiJson(`/api/arena/challenges/${encodeURIComponent(d.arenaChLeave)}/leave`, { method: 'POST' });
        ctx.toast('Left challenge.');
        loadTabData();
      } catch (err) { ctx.toast(err.message); }
    })();
    return true;
  }
  return false;
}

export function handleArenaChange(e) {
  if (e.target.matches('[data-arena-squad-select]')) {
    state.squadId = e.target.value;
    state.page = 1;
    loadTabData();
    return true;
  }
  return false;
}

export async function handleArenaSubmit(form) {
  if (!ctx) return false;
  const v = Object.fromEntries(new FormData(form));

  if (form.id === 'arenaSearchForm') {
    state.searchQuery = (v.q || '').trim();
    if (state.searchQuery.length < 2) { ctx.toast('Enter at least 2 characters.'); return true; }
    try {
      const res = await apiJson('/api/arena/users/search?q=' + encodeURIComponent(state.searchQuery));
      state.searchResults = res.users || [];
      paint();
    } catch (err) { ctx.toast(err.message); }
    return true;
  }
  if (form.id === 'arenaCreateSquadForm') {
    try {
      await apiJson('/api/arena/squads', { method: 'POST', body: JSON.stringify({ name: v.name, description: v.description || '' }) });
      ctx.toast('Squad created!');
      loadTabData();
    } catch (err) { ctx.toast(err.message); }
    return true;
  }
  if (form.id === 'arenaJoinSquadForm') {
    try {
      await apiJson('/api/arena/squads/join', { method: 'POST', body: JSON.stringify({ inviteCode: v.inviteCode }) });
      state.pendingInvite = '';
      ctx.toast('Joined squad!');
      loadTabData();
    } catch (err) { ctx.toast(err.message); }
    return true;
  }
  if (form.id === 'arenaCreateChallengeForm') {
    try {
      await apiJson('/api/arena/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title: v.title,
          squadId: v.squadId,
          kind: v.kind,
          category: v.category,
          targetValue: Number(v.targetValue) || 7,
          durationDays: Number(v.durationDays) || 7,
        }),
      });
      ctx.toast('Squad challenge created!');
      loadTabData();
    } catch (err) { ctx.toast(err.message); }
    return true;
  }
  if (form.id === 'arenaPrivacyForm') {
    state.privacyErr = '';
    state.privacyMsg = '';
    const fd = new FormData(form);
    const restDays = fd.getAll('restDays').map(Number);
    if (restDays.length > 2) {
      state.privacyErr = 'You can select up to 2 scheduled rest days per week.';
      paint();
      return true;
    }
    try {
      const res = await apiJson('/api/arena/privacy', {
        method: 'PUT',
        body: JSON.stringify({
          username: v.username,
          displayName: v.displayName,
          bioPublic: v.bioPublic || '',
          timezone: v.timezone,
          restDays,
          leaderboardOptIn: fd.has('leaderboardOptIn'),
          consentAccepted: fd.has('consentAccepted'),
        }),
      });
      state.privacy = res.profile;
      state.privacyMsg = res.profile.leaderboardOptIn
        ? 'Privacy settings saved. You are opted in to public rankings.'
        : 'Privacy settings saved. Your profile is private.';
      ctx.toast('Privacy settings updated.');
      paint();
    } catch (err) {
      state.privacyErr = err.message;
      paint();
    }
    return true;
  }
  if (form.id === 'arenaReportForm') {
    try {
      await apiJson('/api/arena/report', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: v.targetUserId, reason: v.reason, details: v.details || '' }),
      });
      ctx.closeModal();
      ctx.toast('Report submitted for review.');
    } catch (err) { ctx.toast(err.message); }
    return true;
  }
  return false;
}
