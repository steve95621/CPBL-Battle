const state = {
  meta: null,
  currentPlayer: null,
  comparePlayer: null,
  compareMode: false,
  selectedRole: 'batter',
  selectedYear: 2024,
  lbRole: 'batter',
  lbYear: 2024,
  lbTeam: '',
  lbMin: 100,
  lbSort: 'wRC_PLUS',
  lbOrder: 'desc',
  // Battle state
  battleSize: 'season120',
  battleRule: 'best9',
  loreeRule: true,
  nagataRule: true,
  pickingFor: 'A',
  firstPicker: 'A',
  draftSeq: [1, 2, 2, 2, 2, 2],
  snakeMode: true,
  onlyUnpicked: true,
  draftRemaining: 1,
  draftRound: 1,
  room: null, // { code, pin, side, es }
  rosterA: [],
  rosterB: [],
  seasonA: { batters: [], sp: [], rp: [] },
  seasonB: { batters: [], sp: [], rp: [] },
  poolPlayers: [],
};

const QUICK_NAMES = ['陳傑憲', '林安可', '吉力吉撈．鞏冠', '江坤宇', '魔鷹', '古林睿煬', '徐若熙', '吳俊偉'];

function teamClass(teamName) {
  if (!teamName) return 'team-default';
  for (const t of ['中信', '統一', '樂天', '富邦', '味全', '台鋼']) {
    if (teamName.includes(t)) return `team-${t}`;
  }
  return 'team-default';
}

function prColor(pr) {
  if (pr >= 80) return '#e11d48';
  if (pr >= 65) return '#fb7185';
  if (pr >= 45) return '#64748b';
  if (pr >= 25) return '#38bdf8';
  return '#2563eb';
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function switchView(viewName) {
  document.querySelectorAll('.nav-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${viewName}`);
  });
  if (viewName === 'leaderboard') loadLeaderboard();
}

async function init() {
  state.meta = await fetchJSON('/api/meta');

  // Populate filters
  const teamSelects = [
    document.getElementById('teamFilter'),
    document.getElementById('lbTeam'),
    document.getElementById('poolTeamFilter'),
  ];
  for (const sel of teamSelects) {
    state.meta.teams.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      sel.appendChild(opt);
    });
  }

  const sixTeams = ['中信', '統一', '樂天', '富邦', '味全', '台鋼'];
  for (const sel of [document.getElementById('quickTeamA'), document.getElementById('quickTeamB')]) {
    sixTeams.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = `${t} 整隊`;
      sel.appendChild(opt);
    });
  }

  const lbYear = document.getElementById('lbYear');
  [...state.meta.years].reverse().forEach((y) => {
    const opt = document.createElement('option');
    opt.value = y;
    opt.textContent = `${y} 球季`;
    lbYear.appendChild(opt);
  });
  lbYear.value = state.lbYear;
  updateMinSampleOptions();

  // Quick pills
  const quickRes = await Promise.all(
    QUICK_NAMES.map((n) => fetchJSON(`/api/players?q=${encodeURIComponent(n)}`))
  );
  const quickPills = document.getElementById('quickPills');
  quickRes.forEach((r) => {
    const p = r.players[0];
    if (!p) return;
    const btn = document.createElement('button');
    btn.className = 'quick-pill';
    btn.innerHTML = `<span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam.split(' / ')[0]}</span><span>${p.name}</span>`;
    btn.onclick = () => {
      switchView('profile');
      loadPlayer(p.id);
    };
    quickPills.appendChild(btn);
  });

  // Load default star player (陳傑憲) or first available
  const firstPlayer = quickRes[0]?.players[0];
  if (firstPlayer) {
    await loadPlayer(firstPlayer.id);
  }

  bindEvents();
  bindBattleEvents();
  renderRosters();
  await loadBattlePool();
}

function updateMinSampleOptions() {
  const sel = document.getElementById('lbMinSample');
  sel.innerHTML = '';
  const opts =
    state.lbRole === 'batter'
      ? [
          { v: 300, label: 'PA ≥ 300 (主力)' },
          { v: 100, label: 'PA ≥ 100' },
          { v: 30, label: 'PA ≥ 30' },
          { v: 1, label: '全部打者' },
        ]
      : [
          { v: 80, label: 'IP ≥ 80 (先發主力)' },
          { v: 30, label: 'IP ≥ 30' },
          { v: 10, label: 'IP ≥ 10' },
          { v: 1, label: '全部投手' },
        ];
  opts.forEach((o) => {
    const el = document.createElement('option');
    el.value = o.v;
    el.textContent = o.label;
    sel.appendChild(el);
  });
  state.lbMin = state.lbRole === 'batter' ? 100 : 30;
  sel.value = state.lbMin;
}

function bindEvents() {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('brandHome').addEventListener('click', () => switchView('profile'));

  // Search
  const input = document.getElementById('playerSearchInput');
  const teamFilter = document.getElementById('teamFilter');
  const roleFilter = document.getElementById('roleFilter');
  const dropdown = document.getElementById('searchDropdown');

  let timer = null;
  const triggerSearch = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      const team = teamFilter.value;
      const role = roleFilter.value;
      if (!q && !team && !role) {
        dropdown.classList.add('hidden');
        return;
      }
      const data = await fetchJSON(
        `/api/players?q=${encodeURIComponent(q)}&team=${encodeURIComponent(team)}&role=${encodeURIComponent(role)}`
      );
      renderDropdown(dropdown, data.players, (p) => {
        dropdown.classList.add('hidden');
        input.value = p.name;
        switchView('profile');
        loadPlayer(p.id);
      });
    }, 150);
  };

  input.addEventListener('input', triggerSearch);
  input.addEventListener('focus', triggerSearch);
  teamFilter.addEventListener('change', triggerSearch);
  roleFilter.addEventListener('change', triggerSearch);

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-wrap')) dropdown.classList.add('hidden');
    if (!e.target.closest('.compare-banner-actions')) {
      document.getElementById('compareDropdown').classList.add('hidden');
    }
  });

  // Compare search
  const cmpInput = document.getElementById('compareSearchInput');
  const cmpDropdown = document.getElementById('compareDropdown');
  cmpInput.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = cmpInput.value.trim();
      if (!q) {
        cmpDropdown.classList.add('hidden');
        return;
      }
      const data = await fetchJSON(
        `/api/players?q=${encodeURIComponent(q)}&role=${encodeURIComponent(state.selectedRole)}`
      );
      renderDropdown(cmpDropdown, data.players, async (p) => {
        cmpDropdown.classList.add('hidden');
        cmpInput.value = p.name;
        state.comparePlayer = await fetchJSON(`/api/player/${encodeURIComponent(p.id)}`);
        renderPlayer();
      });
    }, 150);
  });

  document.getElementById('clearCompareBtn').addEventListener('click', () => {
    state.compareMode = false;
    state.comparePlayer = null;
    document.getElementById('compareBanner').classList.add('hidden');
    renderPlayer();
  });

  // Leaderboard filters
  document.querySelectorAll('#lbRoleGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#lbRoleGroup .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.lbRole = btn.dataset.role;
      state.lbSort = state.lbRole === 'batter' ? 'wRC_PLUS' : 'ERA_PLUS';
      state.lbOrder = 'desc';
      updateMinSampleOptions();
      loadLeaderboard();
    });
  });

  document.getElementById('lbYear').addEventListener('change', (e) => {
    state.lbYear = Number(e.target.value);
    loadLeaderboard();
  });
  document.getElementById('lbTeam').addEventListener('change', (e) => {
    state.lbTeam = e.target.value;
    loadLeaderboard();
  });
  document.getElementById('lbMinSample').addEventListener('change', (e) => {
    state.lbMin = Number(e.target.value);
    loadLeaderboard();
  });
}

function renderDropdown(el, players, onPick) {
  el.innerHTML = '';
  if (!players.length) {
    el.innerHTML = '<div class="dropdown-item"><span class="muted">找不到符合的球員</span></div>';
    el.classList.remove('hidden');
    return;
  }
  players.forEach((p) => {
    const item = document.createElement('div');
    item.className = 'dropdown-item';
    item.innerHTML = `
      <div class="dropdown-name">
        <span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam.split(' / ')[0] || 'CPBL'}</span>
        <span>${p.name}</span>
        <span class="muted">${p.primaryRole === 'batter' ? '打者' : '投手'}</span>
      </div>
      <div class="dropdown-stat">${p.quickStat}</div>
    `;
    item.addEventListener('click', () => onPick(p));
    el.appendChild(item);
  });
  el.classList.remove('hidden');
}

async function loadPlayer(id) {
  const player = await fetchJSON(`/api/player/${encodeURIComponent(id)}`);
  state.currentPlayer = player;
  state.selectedRole = player.primaryRole;
  const list = state.selectedRole === 'batter' ? player.batting : player.pitching;
  state.selectedYear = list[0]?.year || '生涯';
  renderPlayer();
}

function renderPlayer() {
  const p = state.currentPlayer;
  if (!p) return;

  const hasBat = p.batting.length > 0;
  const hasPit = p.pitching.length > 0;
  if (state.selectedRole === 'batter' && !hasBat && hasPit) state.selectedRole = 'pitcher';
  if (state.selectedRole === 'pitcher' && !hasPit && hasBat) state.selectedRole = 'batter';

  const seasons = state.selectedRole === 'batter' ? p.batting : p.pitching;
  const career = state.selectedRole === 'batter' ? p.careerBatting : p.careerPitching;
  const activeRow =
    state.selectedYear === '生涯'
      ? career
      : seasons.find((s) => s.year === state.selectedYear) || seasons[0];

  const container = document.getElementById('playerContent');
  container.innerHTML = `
    <div class="player-hero">
      <div class="hero-left">
        <div class="hero-title-row">
          <span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam || 'CPBL'}</span>
          <span class="hero-name">${p.name}</span>
        </div>
        <div class="hero-meta">
          <span>投打習慣：${p.handedness || '未知'}</span>
          ${p.birthday ? `<span>生日：${p.birthday}</span>` : ''}
          ${p.country ? `<span>國籍：${p.country}</span>` : ''}
          <span>CPBL ID：${p.id}</span>
        </div>
      </div>
      <div class="hero-actions">
        <a class="btn btn-rebas" href="${p.references.rebasUrl}" target="_blank" rel="noopener">野球革命 Rebas ↗</a>
        <a class="btn" href="${p.references.cpblUrl}" target="_blank" rel="noopener">中職官網 ↗</a>
        <button class="btn btn-primary" id="toggleCompareBtn">PK 球員對比</button>
      </div>
    </div>

    <div class="controls-bar">
      <div class="seg-group" id="yearTabs">
        ${seasons.map((s) => `<button class="seg-btn ${activeRow?.year === s.year ? 'active' : ''}" data-year="${s.year}">${s.year}</button>`).join('')}
        ${career ? `<button class="seg-btn ${state.selectedYear === '生涯' ? 'active' : ''}" data-year="生涯">生涯合計</button>` : ''}
      </div>
      ${
        hasBat && hasPit
          ? `<div class="seg-group" id="roleTabs">
              <button class="seg-btn ${state.selectedRole === 'batter' ? 'active' : ''}" data-role="batter">打擊數據</button>
              <button class="seg-btn ${state.selectedRole === 'pitcher' ? 'active' : ''}" data-role="pitcher">投球數據</button>
            </div>`
          : ''
      }
    </div>

    ${renderKPICards(activeRow, state.selectedRole)}

    <div class="analytics-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3>聯盟 PR 百分位數（${activeRow?.year} 球季）</h3>
            <p class="muted">${activeRow?.PR ? '以該季達門檻球員為基準（0–99）' : '樣本數未達 PR 門檻或為生涯合計'}</p>
          </div>
        </div>
        ${renderPRBars(activeRow, state.selectedRole)}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3>進階能力雷達圖</h3>
            <p class="muted">五維度綜合評估${state.comparePlayer ? ` · 對比 ${state.comparePlayer.name}` : ''}</p>
          </div>
        </div>
        <div class="chart-box">
          ${renderRadarSVG(p, activeRow, state.comparePlayer, state.selectedRole)}
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3>歷年進階數據走勢</h3>
          <p class="muted">虛線 100 為該年度聯盟平均水準</p>
        </div>
      </div>
      <div class="chart-box">
        ${renderTrendSVG(seasons, state.selectedRole)}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3>逐年完整數據明細（${state.selectedRole === 'batter' ? '打擊' : '投球'}）</h3>
      </div>
      <div class="table-wrap">
        ${renderPlayerTable(seasons, career, state.selectedRole)}
      </div>
    </div>
  `;

  // Bind dynamic events
  document.querySelectorAll('#yearTabs .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedYear = btn.dataset.year === '生涯' ? '生涯' : Number(btn.dataset.year);
      renderPlayer();
    });
  });

  document.querySelectorAll('#roleTabs .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedRole = btn.dataset.role;
      const list = state.selectedRole === 'batter' ? p.batting : p.pitching;
      state.selectedYear = list[0]?.year || '生涯';
      renderPlayer();
    });
  });

  document.getElementById('toggleCompareBtn').addEventListener('click', () => {
    state.compareMode = true;
    document.getElementById('compareBanner').classList.remove('hidden');
    document.getElementById('compareTargetName').textContent = p.name;
    document.getElementById('compareSearchInput').focus();
  });
}

function renderKPICards(row, role) {
  if (!row) return '';
  if (role === 'batter') {
    const wrcClass = row.wRC_PLUS >= 130 ? 'badge-elite' : row.wRC_PLUS >= 105 ? 'badge-good' : 'badge-avg';
    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>wRC+ (加權得分創造)</span><span class="${wrcClass}">聯盟=100</span></div>
          <div class="kpi-value ${wrcClass}">${row.wRC_PLUS}</div>
          <div class="kpi-sub">OPS+ ${row.OPS_PLUS} · PA ${row.PA}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>wOBA (加權上壘率)</span><span>RC ${row.RC}</span></div>
          <div class="kpi-value">${row.wOBA.toFixed(3)}</div>
          <div class="kpi-sub">ISO ${row.ISO.toFixed(3)} · BABIP ${row.BABIP.toFixed(3)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>打擊三圍 (AVG/OBP/SLG)</span><span>OPS ${row.OPS.toFixed(3)}</span></div>
          <div class="kpi-value" style="font-size:22px">${row.AVG.toFixed(3)} / ${row.OBP.toFixed(3)} / ${row.SLG.toFixed(3)}</div>
          <div class="kpi-sub">H ${row.H} · HR ${row.HR} · RBI ${row.RBI} · SB ${row.SB}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>選球與擊球紀律</span><span>BB/K ${row.BB_K.toFixed(2)}</span></div>
          <div class="kpi-value" style="font-size:22px">BB ${row.BB_PCT}% · K ${row.K_PCT}%</div>
          <div class="kpi-sub">GO/AO ${row.GO_AO.toFixed(2)} · SecA ${row.SecA.toFixed(3)}</div>
        </div>
      </div>
    `;
  }
  const eraClass = row.ERA_PLUS >= 130 ? 'badge-elite' : row.ERA_PLUS >= 105 ? 'badge-good' : 'badge-avg';
  return `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>ERA+ (防禦率指數)</span><span class="${eraClass}">聯盟=100</span></div>
        <div class="kpi-value ${eraClass}">${row.ERA_PLUS}</div>
        <div class="kpi-sub">ERA ${row.ERA.toFixed(2)} · IP ${row.IP_DISPLAY}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>FIP (獨立防禦率)</span><span>FIP- ${row.FIP_MINUS}</span></div>
        <div class="kpi-value">${row.FIP.toFixed(2)}</div>
        <div class="kpi-sub">WHIP ${row.WHIP.toFixed(2)} · BABIP ${row.BABIP.toFixed(3)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>三振 / 保送控制</span><span>K-BB% ${row.K_MINUS_BB}%</span></div>
        <div class="kpi-value" style="font-size:22px">K/9 ${row.K9.toFixed(2)} · BB/9 ${row.BB9.toFixed(2)}</div>
        <div class="kpi-sub">K% ${row.K_PCT}% · BB% ${row.BB_PCT}% · HR/9 ${row.HR9.toFixed(2)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>投球內容與殘壘率</span><span>W-L ${row.W}-${row.L}</span></div>
        <div class="kpi-value" style="font-size:22px">LOB% ${row.LOB_PCT}%</div>
        <div class="kpi-sub">SV ${row.SV} · HLD ${row.HLD} · GO/AO ${row.GO_AO.toFixed(2)}</div>
      </div>
    </div>
  `;
}

function renderPRBars(row, role) {
  if (!row || !row.PR) {
    return '<div class="muted" style="padding:24px 0;">此年份樣本數不足或為生涯統計，暫無單季 PR 百分位數。請選擇單一球季（如 2024）檢視。</div>';
  }
  const items =
    role === 'batter'
      ? [
          { key: 'wRC_PLUS', label: 'wRC+', fmt: (v) => v },
          { key: 'OPS_PLUS', label: 'OPS+', fmt: (v) => v },
          { key: 'wOBA', label: 'wOBA', fmt: (v) => v.toFixed(3) },
          { key: 'AVG', label: '打擊率 AVG', fmt: (v) => v.toFixed(3) },
          { key: 'OBP', label: '上壘率 OBP', fmt: (v) => v.toFixed(3) },
          { key: 'ISO', label: '純長打率 ISO', fmt: (v) => v.toFixed(3) },
          { key: 'BB_PCT', label: '保送率 BB%', fmt: (v) => `${v}%` },
          { key: 'K_PCT', label: '低三振率', fmt: (v) => `${v}%` },
        ]
      : [
          { key: 'ERA_PLUS', label: 'ERA+', fmt: (v) => v },
          { key: 'FIP', label: 'FIP 壓制力', fmt: (v) => v.toFixed(2) },
          { key: 'WHIP', label: 'WHIP', fmt: (v) => v.toFixed(2) },
          { key: 'K9', label: 'K/9 奪三振', fmt: (v) => v.toFixed(2) },
          { key: 'BB9', label: '控球 (低BB/9)', fmt: (v) => v.toFixed(2) },
          { key: 'K_MINUS_BB', label: 'K-BB%', fmt: (v) => `${v}%` },
          { key: 'HR9', label: '被全壘打控制', fmt: (v) => v.toFixed(2) },
          { key: 'LOB_PCT', label: '殘壘率 LOB%', fmt: (v) => `${v}%` },
        ];

  return `<div class="pr-list">${items
    .map((it) => {
      const pr = row.PR[it.key] ?? 50;
      const col = prColor(pr);
      return `
        <div class="pr-row">
          <span class="pr-name">${it.label}</span>
          <span class="pr-val">${it.fmt(row[it.key])}</span>
          <div class="pr-track">
            <div class="pr-fill" style="width:${Math.max(4, pr)}%;background:${col};"></div>
          </div>
          <span class="pr-pill" style="background:${col};">${pr}</span>
        </div>
      `;
    })
    .join('')}</div>`;
}

function getRadarScores(row, role) {
  if (!row) return [50, 50, 50, 50, 50];
  const clamp = (v) => Math.max(8, Math.min(100, v));
  if (role === 'batter') {
    return [
      clamp((row.AVG / 0.34) * 100),
      clamp((row.OBP / 0.42) * 100),
      clamp((row.ISO / 0.24) * 100),
      clamp((row.BB_PCT / 14) * 100),
      clamp(((30 - row.K_PCT) / 22) * 100),
    ];
  }
  return [
    clamp((row.ERA_PLUS / 170) * 100),
    clamp(((5.2 - row.FIP) / 3.0) * 100),
    clamp((row.K9 / 10.5) * 100),
    clamp(((4.5 - row.BB9) / 3.5) * 100),
    clamp(((1.6 - row.WHIP) / 0.8) * 100),
  ];
}

function renderRadarSVG(p1, row1, p2, role) {
  const labels =
    role === 'batter'
      ? ['打擊率', '上壘能力', '長打爆發', '選球保送', '擊球穩定']
      : ['ERA+ 壓制', 'FIP 獨立', '奪三振力', '控球能力', 'WHIP 控制'];
  const cx = 160;
  const cy = 145;
  const R = 100;
  const n = 5;

  const pt = (i, ratio) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [cx + Math.cos(angle) * R * ratio, cy + Math.sin(angle) * R * ratio];
  };

  const gridPolys = [0.25, 0.5, 0.75, 1]
    .map((lvl) => {
      const pts = Array.from({ length: n }, (_, i) => pt(i, lvl).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="1"/>`;
    })
    .join('');

  const axes = Array.from({ length: n }, (_, i) => {
    const [x, y] = pt(i, 1);
    const [lx, ly] = pt(i, 1.2);
    return `
      <line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="rgba(148,163,184,0.18)" stroke-width="1"/>
      <text x="${lx}" y="${ly}" fill="#cbd5e1" font-size="12" text-anchor="middle" dominant-baseline="middle">${labels[i]}</text>
    `;
  }).join('');

  const s1 = getRadarScores(row1, role);
  const poly1 = s1.map((v, i) => pt(i, v / 100).join(',')).join(' ');

  let poly2Html = '';
  let legendHtml = `<span><i class="legend-dot" style="background:#38bdf8"></i>${p1.name} (${row1?.year})</span>`;
  if (p2) {
    const list2 = role === 'batter' ? p2.batting : p2.pitching;
    const row2 = list2.find((x) => x.year === row1?.year) || list2[0];
    if (row2) {
      const s2 = getRadarScores(row2, role);
      const poly2 = s2.map((v, i) => pt(i, v / 100).join(',')).join(' ');
      poly2Html = `<polygon points="${poly2}" fill="rgba(244,63,94,0.22)" stroke="#f43f5e" stroke-width="2.5"/>`;
      legendHtml += `<span><i class="legend-dot" style="background:#f43f5e"></i>${p2.name} (${row2.year})</span>`;
    }
  }

  return `
    <svg width="320" height="285" viewBox="0 0 320 285">
      ${gridPolys}
      ${axes}
      <polygon points="${poly1}" fill="rgba(56,189,248,0.25)" stroke="#38bdf8" stroke-width="2.5"/>
      ${poly2Html}
    </svg>
    <div class="radar-legend">${legendHtml}</div>
  `;
}

function renderTrendSVG(seasons, role) {
  if (!seasons || seasons.length === 0) return '<div class="muted">無歷年數據</div>';
  const ordered = [...seasons].sort((a, b) => a.year - b.year);
  const W = 760;
  const H = 200;
  const padL = 48;
  const padR = 24;
  const padT = 22;
  const padB = 34;

  const key = role === 'batter' ? 'wRC_PLUS' : 'ERA_PLUS';
  const label = role === 'batter' ? 'wRC+' : 'ERA+';
  const vals = ordered.map((s) => s[key]);
  const minV = Math.min(60, ...vals) - 10;
  const maxV = Math.max(140, ...vals) + 15;

  const xPos = (i) =>
    ordered.length === 1
      ? W / 2
      : padL + (i / (ordered.length - 1)) * (W - padL - padR);
  const yPos = (v) => padT + (1 - (v - minV) / (maxV - minV)) * (H - padT - padB);

  const y100 = yPos(100);
  const pathD = ordered.map((s, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i)} ${yPos(s[key])}`).join(' ');

  const points = ordered
    .map((s, i) => {
      const x = xPos(i);
      const y = yPos(s[key]);
      return `
        <circle cx="${x}" cy="${y}" r="5" fill="#38bdf8" stroke="#0b1120" stroke-width="2"/>
        <text x="${x}" y="${y - 11}" fill="#f1f5f9" font-size="11" font-family="JetBrains Mono" text-anchor="middle">${s[key]}</text>
        <text x="${x}" y="${H - 10}" fill="#94a3b8" font-size="12" text-anchor="middle">${s.year}</text>
      `;
    })
    .join('');

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:860px;height:auto;">
      <line x1="${padL}" y1="${y100}" x2="${W - padR}" y2="${y100}" stroke="rgba(251,146,60,0.65)" stroke-dasharray="5,5" stroke-width="1.5"/>
      <text x="${padL - 8}" y="${y100 + 4}" fill="#fb923c" font-size="11" text-anchor="end">100</text>
      <path d="${pathD}" fill="none" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      ${points}
      <text x="${padL}" y="14" fill="#94a3b8" font-size="11">${label} 歷年曲線</text>
    </svg>
  `;
}

function renderPlayerTable(seasons, career, role) {
  const rows = career ? [...seasons, career] : seasons;
  if (role === 'batter') {
    return `
      <table class="data-table">
        <thead>
          <tr>
            <th>年度</th><th>球隊</th><th>G</th><th>PA</th><th>AB</th><th>H</th><th>HR</th><th>RBI</th><th>SB</th>
            <th>BB%</th><th>K%</th><th>AVG</th><th>OBP</th><th>SLG</th><th>OPS</th><th>ISO</th><th>BABIP</th><th>wOBA</th><th>OPS+</th><th>wRC+</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td class="text-col"><strong>${r.year}</strong></td>
              <td class="text-col">${r.teamName || '-'}</td>
              <td>${r.G}</td><td>${r.PA}</td><td>${r.AB}</td><td>${r.H}</td><td>${r.HR}</td><td>${r.RBI}</td><td>${r.SB}</td>
              <td>${r.BB_PCT}%</td><td>${r.K_PCT}%</td>
              <td>${r.AVG.toFixed(3)}</td><td>${r.OBP.toFixed(3)}</td><td>${r.SLG.toFixed(3)}</td><td>${r.OPS.toFixed(3)}</td>
              <td>${r.ISO.toFixed(3)}</td><td>${r.BABIP.toFixed(3)}</td><td>${r.wOBA.toFixed(3)}</td>
              <td><strong>${r.OPS_PLUS}</strong></td><td><strong style="color:#38bdf8">${r.wRC_PLUS}</strong></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    `;
  }
  return `
    <table class="data-table">
      <thead>
        <tr>
          <th>年度</th><th>球隊</th><th>G</th><th>GS</th><th>IP</th><th>W-L</th><th>SV</th><th>HLD</th>
          <th>ERA</th><th>ERA+</th><th>FIP</th><th>FIP-</th><th>WHIP</th><th>K/9</th><th>BB/9</th><th>K-BB%</th><th>LOB%</th><th>GO/AO</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r) => `
          <tr>
            <td class="text-col"><strong>${r.year}</strong></td>
            <td class="text-col">${r.teamName || '-'}</td>
            <td>${r.G}</td><td>${r.GS}</td><td>${r.IP_DISPLAY}</td><td>${r.W}-${r.L}</td><td>${r.SV}</td><td>${r.HLD}</td>
            <td>${r.ERA.toFixed(2)}</td><td><strong style="color:#38bdf8">${r.ERA_PLUS}</strong></td>
            <td>${r.FIP.toFixed(2)}</td><td>${r.FIP_MINUS}</td><td>${r.WHIP.toFixed(2)}</td>
            <td>${r.K9.toFixed(2)}</td><td>${r.BB9.toFixed(2)}</td><td>${r.K_MINUS_BB}%</td>
            <td>${r.LOB_PCT}%</td><td>${r.GO_AO.toFixed(2)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;
}

async function loadLeaderboard() {
  const data = await fetchJSON(
    `/api/leaderboard?year=${state.lbYear}&role=${state.lbRole}&team=${encodeURIComponent(state.lbTeam)}&min=${state.lbMin}&sort=${state.lbSort}&order=${state.lbOrder}`
  );
  const head = document.getElementById('leaderboardHead');
  const body = document.getElementById('leaderboardBody');

  const cols =
    state.lbRole === 'batter'
      ? [
          { k: 'name', label: '球員', text: true },
          { k: 'teamName', label: '球隊', text: true },
          { k: 'PA', label: 'PA' },
          { k: 'HR', label: 'HR' },
          { k: 'AVG', label: 'AVG', fmt: (v) => v.toFixed(3) },
          { k: 'OBP', label: 'OBP', fmt: (v) => v.toFixed(3) },
          { k: 'SLG', label: 'SLG', fmt: (v) => v.toFixed(3) },
          { k: 'OPS', label: 'OPS', fmt: (v) => v.toFixed(3) },
          { k: 'ISO', label: 'ISO', fmt: (v) => v.toFixed(3) },
          { k: 'BB_PCT', label: 'BB%', fmt: (v) => `${v}%` },
          { k: 'K_PCT', label: 'K%', fmt: (v) => `${v}%` },
          { k: 'wOBA', label: 'wOBA', fmt: (v) => v.toFixed(3) },
          { k: 'OPS_PLUS', label: 'OPS+' },
          { k: 'wRC_PLUS', label: 'wRC+' },
        ]
      : [
          { k: 'name', label: '球員', text: true },
          { k: 'teamName', label: '球隊', text: true },
          { k: 'IP_NUM', label: 'IP', fmt: (_, r) => r.IP_DISPLAY },
          { k: 'W', label: 'W' },
          { k: 'ERA', label: 'ERA', fmt: (v) => v.toFixed(2) },
          { k: 'ERA_PLUS', label: 'ERA+' },
          { k: 'FIP', label: 'FIP', fmt: (v) => v.toFixed(2) },
          { k: 'FIP_MINUS', label: 'FIP-' },
          { k: 'WHIP', label: 'WHIP', fmt: (v) => v.toFixed(2) },
          { k: 'K9', label: 'K/9', fmt: (v) => v.toFixed(2) },
          { k: 'BB9', label: 'BB/9', fmt: (v) => v.toFixed(2) },
          { k: 'K_MINUS_BB', label: 'K-BB%', fmt: (v) => `${v}%` },
          { k: 'LOB_PCT', label: 'LOB%', fmt: (v) => `${v}%` },
        ];

  head.innerHTML = `<tr><th>#</th>${cols
    .map(
      (c) =>
        `<th class="${c.text ? '' : 'sortable'}" data-sort="${c.k}">${c.label}${state.lbSort === c.k ? (state.lbOrder === 'asc' ? ' ↑' : ' ↓') : ''}</th>`
    )
    .join('')}</tr>`;

  head.querySelectorAll('th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (state.lbSort === k) {
        state.lbOrder = state.lbOrder === 'desc' ? 'asc' : 'desc';
      } else {
        state.lbSort = k;
        state.lbOrder = ['ERA', 'FIP', 'WHIP', 'BB9', 'FIP_MINUS', 'K_PCT'].includes(k) ? 'asc' : 'desc';
      }
      loadLeaderboard();
    });
  });

  body.innerHTML = data.rows
    .map(
      (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        ${cols
          .map((c) => {
            if (c.k === 'name') {
              return `<td class="text-col"><span class="player-link" data-id="${r.id}">${r.name}</span></td>`;
            }
            if (c.k === 'teamName') {
              return `<td class="text-col"><span class="team-badge ${teamClass(r.teamName)}">${r.teamName}</span></td>`;
            }
            const val = c.fmt ? c.fmt(r[c.k], r) : r[c.k];
            return `<td>${val}</td>`;
          })
          .join('')}
      </tr>`
    )
    .join('');

  body.querySelectorAll('.player-link').forEach((el) => {
    el.addEventListener('click', () => {
      switchView('profile');
      loadPlayer(el.dataset.id);
    });
  });
}

init().catch((err) => {
  console.error(err);
  document.getElementById('playerContent').innerHTML = `<div class="loading-state">載入失敗：${err.message}</div>`;
});

// ======================== BATTLE ARENA ========================
function bindBattleEvents() {
  document.querySelectorAll('#battleSizeGroup .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#battleSizeGroup .seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const sz = btn.dataset.size;
      state.battleSize = sz === 'season120' ? 'season120' : Number(sz);
      if (state.battleSize !== 'season120') {
        state.rosterA = state.rosterA.slice(0, state.battleSize);
        state.rosterB = state.rosterB.slice(0, state.battleSize);
      }
      document.getElementById('startBattleBtn').textContent =
        state.battleSize === 'season120' ? '🏆 跑 120 場賽季' : '⚔️ 開始對戰';
      renderRosters();
    });
  });

  document.getElementById('battleRuleSelect').addEventListener('change', async (e) => {
    state.battleRule = e.target.value;
    state.rosterA = [];
    state.rosterB = [];
    state.seasonA = { batters: [], sp: [], rp: [] };
    state.seasonB = { batters: [], sp: [], rp: [] };
    document.getElementById('battleResultBox').classList.add('hidden');
    renderRosters();
    await loadBattlePool();
  });

  document.getElementById('pickForABtn').addEventListener('click', () => setPickingFor('A'));
  document.getElementById('pickForBBtn').addEventListener('click', () => setPickingFor('B'));
  document.getElementById('snakeModeChk').addEventListener('change', (e) => {
    state.snakeMode = e.target.checked;
    updateSnakeBanner();
  });
  document.getElementById('onlyUnpickedChk').addEventListener('change', (e) => {
    state.onlyUnpicked = e.target.checked;
    renderBattlePool();
  });
  document.getElementById('resetDraftBtn').addEventListener('click', () => {
    state.draftRound = 1;
    state.draftRemaining = state.draftSeq[0] || 1;
    setPickingFor(state.firstPicker);
    updateSnakeBanner();
    syncRoomState();
  });
  document.getElementById('applyDraftOrderBtn').addEventListener('click', () => {
    const raw = document.getElementById('draftSeqInput').value;
    const nums = raw
      .split(/[,，\-\s]+/)
      .map((x) => parseInt(x.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 17);
    if (nums.length === 0) return alert('請輸入有效的選角數字序列（例如：1,2,2,2）');
    state.draftSeq = nums;
    state.firstPicker = document.getElementById('draftFirstSelect').value === 'B' ? 'B' : 'A';
    state.draftRound = 1;
    state.draftRemaining = state.draftSeq[0];
    setPickingFor(state.firstPicker);
    updateSnakeBanner();
    syncRoomState();
  });
  document.getElementById('quickTeamA').addEventListener('change', (e) => {
    if (e.target.value) fillTeamRoster('A', e.target.value);
    e.target.value = '';
  });
  document.getElementById('quickTeamB').addEventListener('change', (e) => {
    if (e.target.value) fillTeamRoster('B', e.target.value);
    e.target.value = '';
  });
  document.getElementById('clearABtn').addEventListener('click', () => {
    state.rosterA = [];
    state.seasonA = { batters: [], sp: [], rp: [] };
    renderRosters();
    renderBattlePool();
  });
  document.getElementById('clearBBtn').addEventListener('click', () => {
    state.rosterB = [];
    state.seasonB = { batters: [], sp: [], rp: [] };
    renderRosters();
    renderBattlePool();
  });

  let poolTimer = null;
  const triggerPool = () => {
    clearTimeout(poolTimer);
    poolTimer = setTimeout(loadBattlePool, 150);
  };
  document.getElementById('poolSearchInput').addEventListener('input', triggerPool);
  document.getElementById('poolTeamFilter').addEventListener('change', loadBattlePool);
  document.getElementById('poolOriginFilter').addEventListener('change', loadBattlePool);
  document.getElementById('poolRoleFilter').addEventListener('change', loadBattlePool);

  const onRuleToggle = async () => {
    state.loreeRule = document.getElementById('loreeRuleChk').checked;
    state.nagataRule = document.getElementById('nagataRuleChk').checked;
    await loadBattlePool();
    // Refresh existing rosters' countsAsForeign tags from latest pool/API
    const allPool = await fetchJSON(`/api/battle/pool?rule=${state.battleRule}&loree=${state.loreeRule ? 1 : 0}&nagata=${state.nagataRule ? 1 : 0}`);
    const syncList = (arr) =>
      arr.map((item) => {
        const fresh = allPool.players.find((x) => x.id === item.id);
        return fresh ? { ...fresh, assignedPos: item.assignedPos } : item;
      });
    state.rosterA = syncList(state.rosterA);
    state.rosterB = syncList(state.rosterB);
    state.seasonA.batters = syncList(state.seasonA.batters);
    state.seasonA.sp = syncList(state.seasonA.sp);
    state.seasonA.rp = syncList(state.seasonA.rp);
    state.seasonB.batters = syncList(state.seasonB.batters);
    state.seasonB.sp = syncList(state.seasonB.sp);
    state.seasonB.rp = syncList(state.seasonB.rp);
    renderRosters();
  };
  document.getElementById('loreeRuleChk').addEventListener('change', onRuleToggle);
  document.getElementById('nagataRuleChk').addEventListener('change', onRuleToggle);

  document.getElementById('aiFillBtn').addEventListener('click', aiFillOpponent);
  document.getElementById('startBattleBtn').addEventListener('click', startBattle);

  document.getElementById('roomToggleBtn').addEventListener('click', () => {
    document.getElementById('roomPanel').classList.toggle('hidden');
  });

  document.getElementById('createRoomBtn').addEventListener('click', async () => {
    try {
      const pin = document.getElementById('createPinInput').value.trim();
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin,
          battleSize: state.battleSize,
          ruleMode: state.battleRule,
          loreeRule: state.loreeRule,
          nagataRule: state.nagataRule,
          draftSeq: state.draftSeq,
          firstPicker: state.firstPicker,
          teamAName: document.getElementById('teamAName').value,
          teamBName: document.getElementById('teamBName').value,
          rosterA: state.rosterA,
          rosterB: state.rosterB,
          seasonA: state.seasonA,
          seasonB: state.seasonB,
        }),
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || '建立房間失敗');
      connectRoom(data.code, data.pin, 'A', data.state);
    } catch (e) {
      alert('建立房間失敗：' + e.message);
    }
  });

  document.getElementById('joinRoomBtn').addEventListener('click', async () => {
    try {
      const code = document.getElementById('joinCodeInput').value.trim().toUpperCase();
      const pin = document.getElementById('joinPinInput').value.trim();
      if (!code || !pin) return alert('請輸入房號與驗證碼！');
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, pin }),
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error || '加入房間失敗');
      connectRoom(data.code, pin, 'B', data.state);
    } catch (e) {
      alert('加入房間失敗：' + e.message);
    }
  });

  document.getElementById('copyRoomInviteBtn').addEventListener('click', async () => {
    if (!state.room) return;
    const text = `房號：${state.room.code}｜驗證碼：${state.room.pin}`;
    try {
      await navigator.clipboard.writeText(text);
      alert(`已複製邀請資訊（${text}），傳給朋友輸入即可加入！`);
    } catch {
      alert(text);
    }
  });

  document.getElementById('leaveRoomBtn').addEventListener('click', () => {
    if (state.room?.es) state.room.es.close();
    state.room = null;
    document.getElementById('roomLobbyRow').classList.remove('hidden');
    document.getElementById('roomActiveRow').classList.add('hidden');
  });
}

function connectRoom(code, pin, side, initialState) {
  if (state.room?.es) state.room.es.close();
  const es = new EventSource(`/api/rooms/${encodeURIComponent(code)}/events?pin=${encodeURIComponent(pin)}`);
  state.room = { code, pin, side, es };
  document.getElementById('roomPanel').classList.remove('hidden');
  document.getElementById('roomLobbyRow').classList.add('hidden');
  document.getElementById('roomActiveRow').classList.remove('hidden');
  document.getElementById('roomStatusBadge').textContent = `🏠 房號：${code}｜驗證碼：${pin}｜你是：玩家 ${side}`;

  es.onmessage = (ev) => {
    const rm = JSON.parse(ev.data);
    applyRoomState(rm);
  };
  applyRoomState(initialState);
}

function applyRoomState(rm) {
  if (!rm) return;
  document.getElementById('roomConnCount').textContent = `目前在線連線數：${rm.connectedCount || 1}`;
  state.battleSize = rm.battleSize;
  state.battleRule = rm.ruleMode;
  state.loreeRule = rm.loreeRule;
  state.nagataRule = rm.nagataRule;
  state.draftSeq = rm.draftSeq || [1, 2];
  state.firstPicker = rm.firstPicker || 'A';
  state.pickingFor = rm.pickingFor || 'A';
  state.draftRound = rm.draftRound || 1;
  state.draftRemaining = rm.draftRemaining || 1;
  state.rosterA = rm.rosterA || [];
  state.rosterB = rm.rosterB || [];
  state.seasonA = rm.seasonA || { batters: [], sp: [], rp: [] };
  state.seasonB = rm.seasonB || { batters: [], sp: [], rp: [] };

  document.getElementById('teamAName').value = rm.teamAName || '玩家 A 夢幻隊';
  document.getElementById('teamBName').value = rm.teamBName || '玩家 B 挑戰隊';
  document.getElementById('battleRuleSelect').value = state.battleRule;
  document.getElementById('loreeRuleChk').checked = state.loreeRule;
  document.getElementById('nagataRuleChk').checked = state.nagataRule;
  document.getElementById('draftFirstSelect').value = state.firstPicker;
  document.getElementById('draftSeqInput').value = state.draftSeq.join(',');
  document.querySelectorAll('#battleSizeGroup .seg-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.size === String(state.battleSize));
  });

  setPickingFor(state.pickingFor);
  renderRosters();
  renderBattlePool();
  if (rm.result) {
    if (rm.result.type === 'season120') renderSeason120Result(rm.result.data);
    else if (rm.result.type === 'matchup') renderBattleResult(rm.result.data);
  }
}

async function syncRoomState(extraResult = undefined) {
  if (!state.room) return;
  const body = {
    pin: state.room.pin,
    battleSize: state.battleSize,
    ruleMode: state.battleRule,
    loreeRule: state.loreeRule,
    nagataRule: state.nagataRule,
    draftSeq: state.draftSeq,
    firstPicker: state.firstPicker,
    pickingFor: state.pickingFor,
    draftRound: state.draftRound,
    draftRemaining: state.draftRemaining,
    teamAName: document.getElementById('teamAName').value,
    teamBName: document.getElementById('teamBName').value,
    rosterA: state.rosterA,
    rosterB: state.rosterB,
    seasonA: state.seasonA,
    seasonB: state.seasonB,
  };
  if (extraResult !== undefined) body.result = extraResult;
  await fetch(`/api/rooms/${encodeURIComponent(state.room.code)}/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function isPlayerPicked(id) {
  if (state.battleSize === 'season120') {
    return (
      state.seasonA.batters.some((x) => x.id === id) ||
      state.seasonA.sp.some((x) => x.id === id) ||
      state.seasonA.rp.some((x) => x.id === id) ||
      state.seasonB.batters.some((x) => x.id === id) ||
      state.seasonB.sp.some((x) => x.id === id) ||
      state.seasonB.rp.some((x) => x.id === id)
    );
  }
  return state.rosterA.some((x) => x.id === id) || state.rosterB.some((x) => x.id === id);
}

function updateSnakeBanner() {
  const el = document.getElementById('snakeStatusText');
  if (!el) return;
  const seqLabel = `${state.firstPicker}先(${state.draftSeq.join('-')}...)`;
  if (!state.snakeMode) {
    el.innerHTML = `自由選秀模式｜目前輪到：<strong>玩家 ${state.pickingFor}</strong>`;
    return;
  }
  el.innerHTML = `🐍 依序選角 [${seqLabel}]｜第 ${state.draftRound} 輪：輪到 <strong style="color:${state.pickingFor === 'A' ? '#38bdf8' : '#fda4af'}">玩家 ${state.pickingFor}</strong>（本輪剩 ${state.draftRemaining} 人）`;
}

function isSideFull(side) {
  if (state.battleSize === 'season120') {
    const s = side === 'A' ? state.seasonA : state.seasonB;
    return s.batters.length >= 9 && s.sp.length >= 5 && s.rp.length >= 3;
  }
  const r = side === 'A' ? state.rosterA : state.rosterB;
  return r.length >= state.battleSize;
}

function advanceDraftTurn() {
  if (state.snakeMode) {
    state.draftRemaining -= 1;
    if (state.draftRemaining <= 0) {
      state.draftRound += 1;
      const roundLimit = state.draftSeq[Math.min(state.draftRound - 1, state.draftSeq.length - 1)] || 2;
      state.draftRemaining = roundLimit;
      const nextSide = state.pickingFor === 'A' ? 'B' : 'A';
      setPickingFor(isSideFull(nextSide) && !isSideFull(state.pickingFor) ? state.pickingFor : nextSide);
    } else if (isSideFull(state.pickingFor)) {
      const other = state.pickingFor === 'A' ? 'B' : 'A';
      if (!isSideFull(other)) {
        state.draftRemaining = state.draftSeq[Math.min(state.draftRound - 1, state.draftSeq.length - 1)] || 2;
        setPickingFor(other);
      }
    }
    updateSnakeBanner();
    return;
  }
  if (state.battleSize !== 'season120') {
    const other = state.pickingFor === 'A' ? state.rosterB : state.rosterA;
    if (other.length < state.battleSize) {
      setPickingFor(state.pickingFor === 'A' ? 'B' : 'A');
    }
  }
  updateSnakeBanner();
}

function setPickingFor(side) {
  state.pickingFor = side;
  document.getElementById('pickForABtn').classList.toggle('active-pick', side === 'A');
  document.getElementById('pickForBBtn').classList.toggle('active-pick', side === 'B');
  updateSnakeBanner();
}

async function loadBattlePool() {
  const q = document.getElementById('poolSearchInput').value.trim();
  const team = document.getElementById('poolTeamFilter').value;
  const role = document.getElementById('poolRoleFilter').value;
  const origin = document.getElementById('poolOriginFilter').value;
  const data = await fetchJSON(
    `/api/battle/pool?rule=${state.battleRule}&loree=${state.loreeRule ? 1 : 0}&nagata=${state.nagataRule ? 1 : 0}&q=${encodeURIComponent(q)}&team=${encodeURIComponent(team)}&role=${encodeURIComponent(role)}&origin=${encodeURIComponent(origin)}`
  );
  state.poolPlayers = data.players;
  const eligibleCnt = data.players.filter((p) => p.isEligible).length;
  document.getElementById('poolCountHint').textContent = `顯示 ${data.players.length} 位球員（其中 ${eligibleCnt} 位符合資格，場次不足者已自動標記擋掉）`;
  renderBattlePool();
}

function renderBattlePool() {
  const grid = document.getElementById('battlePoolGrid');
  grid.innerHTML = '';
  const visible = state.onlyUnpicked
    ? state.poolPlayers.filter((p) => !isPlayerPicked(p.id))
    : state.poolPlayers;
  visible.forEach((p) => {
    const picked = isPlayerPicked(p.id);
    const card = document.createElement('div');
    card.className = `pool-card ${p.isEligible ? '' : 'ineligible'}`;
    const rejectedNote = p.rejectedSeasons.length
      ? `已擋掉不滿場次年份：${p.rejectedSeasons.map((r) => r.year).join(', ')}`
      : '';

    card.innerHTML = `
      <div>
        <div class="pool-card-top">
          <div class="pool-name">
            <span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam.split(' / ')[0] || 'CPBL'}</span>
            <span>${p.name}</span>
            <span class="muted" style="font-size:11px">${p.role === 'batter' ? '打者' : p.pitcherRole === 'SP' ? '先發 SP' : '中繼 RP'}</span>
            <span class="origin-tag ${p.countsAsForeign ? 'foreign' : p.isForeign ? 'special' : ''}">${p.originTag || '本土'}</span>
          </div>
          ${p.isEligible ? `<span class="peak-pill">🔥 ${p.peak.year} 最強年</span>` : `<span class="pool-reject">🚫 資格不符</span>`}
        </div>
        ${
          p.isEligible
            ? `<div class="pool-stat" style="margin-top:6px">${p.peak.summary}</div>
               <div class="pool-badge" style="margin-top:3px">✔ ${p.peak.badge}</div>
               ${rejectedNote ? `<div class="slot-reject" style="margin-top:2px">⛔ ${rejectedNote}</div>` : ''}`
            : `<div class="pool-reject" style="margin-top:6px">⛔ ${p.rejectedSeasons[0]?.reason || '歷年場次皆不足，自動擋掉'}</div>`
        }
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px;">
        <button class="btn btn-sm btn-ghost" data-inspect="${p.id}">查看數據</button>
        ${
          picked
            ? `<button class="btn btn-sm" disabled style="opacity:0.45;cursor:not-allowed;">✔ 已被選走</button>`
            : p.isEligible
              ? `<button class="btn btn-sm btn-primary" data-pick="${p.id}">+ 選入玩家 ${state.pickingFor}</button>`
              : `<button class="btn btn-sm" disabled style="opacity:0.45;cursor:not-allowed;">場次不滿已擋掉</button>`
        }
      </div>
    `;

    card.querySelector('[data-inspect]').addEventListener('click', () => {
      switchView('profile');
      loadPlayer(p.id);
    });
    const pickBtn = card.querySelector('[data-pick]');
    if (pickBtn) {
      pickBtn.addEventListener('click', () => pickPlayerForBattle(p));
    }
    grid.appendChild(card);
  });
}

function getForeignCount(side) {
  if (state.battleSize === 'season120') {
    const s = side === 'A' ? state.seasonA : state.seasonB;
    return [...s.batters, ...s.sp, ...s.rp].filter((x) => x.countsAsForeign).length;
  }
  const list = side === 'A' ? state.rosterA : state.rosterB;
  return list.filter((x) => x.countsAsForeign).length;
}

function pickPlayerForBattle(p) {
  if (state.room && state.pickingFor !== state.room.side) {
    alert(`現在輪到玩家 ${state.pickingFor} 選角，你是玩家 ${state.room.side}，請等待對方選擇！`);
    return;
  }
  if (isPlayerPicked(p.id)) {
    alert(`${p.name} 已被選走，請選擇尚未被選取的球員！`);
    return;
  }
  if (p.countsAsForeign && getForeignCount(state.pickingFor) >= 3) {
    alert(`玩家 ${state.pickingFor} 洋將名額已達上限（3/3）！若要選入更多外籍選手，可開啟「羅力條款」或「永田條款」（符合條件者視同本土）。`);
    return;
  }

  if (state.battleSize === 'season120') {
    const s = state.pickingFor === 'A' ? state.seasonA : state.seasonB;
    if (p.role === 'batter') {
      if (s.batters.length >= 9) return alert(`玩家 ${state.pickingFor} 打線已滿 9 人！`);
      const defaultPos = p.peak.pos === 'OF' ? 'CF' : p.peak.pos || 'DH';
      s.batters.push({ ...p, assignedPos: defaultPos });
    } else if (p.pitcherRole === 'SP') {
      if (s.sp.length >= 5) return alert(`玩家 ${state.pickingFor} 先發輪值已滿 5 人！`);
      s.sp.push(p);
    } else {
      if (s.rp.length >= 3) return alert(`玩家 ${state.pickingFor} 中繼投手已滿 3 人！`);
      s.rp.push(p);
    }
    advanceDraftTurn();
    renderRosters();
    renderBattlePool();
    syncRoomState();
    return;
  }

  const target = state.pickingFor === 'A' ? state.rosterA : state.rosterB;
  if (target.length >= state.battleSize) {
    alert(`玩家 ${state.pickingFor} 已選滿 ${state.battleSize} 人！`);
    return;
  }
  target.push(p);
  advanceDraftTurn();
  renderRosters();
  renderBattlePool();
  syncRoomState();
}

function updateForeignBadges() {
  const fA = getForeignCount('A');
  const fB = getForeignCount('B');
  const bA = document.getElementById('foreignBadgeA');
  const bB = document.getElementById('foreignBadgeB');
  if (bA) {
    bA.textContent = `洋將 ${fA}/3`;
    bA.style.color = fA > 3 ? '#f43f5e' : '#fb923c';
  }
  if (bB) {
    bB.textContent = `洋將 ${fB}/3`;
    bB.style.color = fB > 3 ? '#f43f5e' : '#fb923c';
  }
}

function renderYearSelectHtml(p) {
  const seasons = Array.isArray(p.eligibleSeasons) && p.eligibleSeasons.length ? p.eligibleSeasons : [p.peak];
  return `<select class="year-select" title="選擇出賽年份（最強年預設在最上方）">${seasons
    .map(
      (s, idx) =>
        `<option value="${s.year}" ${s.year === p.peak.year ? 'selected' : ''}>${s.year}${idx === 0 ? ' ★最強' : ''}</option>`
    )
    .join('')}</select>`;
}

function bindYearSelect(slot, p) {
  const sel = slot.querySelector('.year-select');
  if (!sel) return;
  sel.addEventListener('change', (e) => {
    const yr = Number(e.target.value);
    const chosen = (p.eligibleSeasons || []).find((s) => s.year === yr);
    if (chosen) {
      p.peak = chosen;
      renderRosters();
      syncRoomState();
    }
  });
}

function renderRosters() {
  updateForeignBadges();
  document.getElementById('startBattleBtn').textContent =
    state.battleSize === 'season120' ? '🏆 跑 120 場賽季' : '⚔️ 開始對戰';

  if (state.battleSize === 'season120') {
    const renderSeasonSide = (s, elId) => {
      const el = document.getElementById(elId);
      el.innerHTML = '';
      const ALL_POS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
      const addSection = (title, list, max, emptyLabel, isBatter = false, allowReorder = false) => {
        const hdr = document.createElement('div');
        hdr.className = 'roster-section-title';
        let extraStatus = '';
        if (isBatter && list.length > 0) {
          const used = list.map((b) => b.assignedPos || (b.peak.pos === 'OF' ? 'CF' : b.peak.pos) || 'DH');
          const counts = {};
          used.forEach((u) => (counts[u] = (counts[u] || 0) + 1));
          const dups = Object.entries(counts).filter(([, c]) => c > 1).map(([k]) => k);
          extraStatus = dups.length ? ` · <span class="req-warn">重複:${dups.join(',')}</span>` : list.length === 9 ? ' · <span class="req-ok">守位齊全</span>' : '';
        }
        hdr.innerHTML = `<span>${title}${extraStatus}</span><span class="${list.length === max ? 'req-ok' : 'req-warn'}">${list.length}/${max}</span>`;
        el.appendChild(hdr);
        for (let i = 0; i < max; i++) {
          const p = list[i];
          if (!p) {
            if (i < 2 || list.length === i || max <= 5) {
              const empty = document.createElement('div');
              empty.className = 'roster-slot empty';
              empty.style.padding = '7px';
              empty.style.fontSize = '12px';
              empty.textContent = `${emptyLabel} ${i + 1}`;
              el.appendChild(empty);
            }
          } else {
            const slot = document.createElement('div');
            slot.className = 'roster-slot';
            slot.style.padding = '6px 10px';
            const curPos = p.assignedPos || (p.peak.pos === 'OF' ? 'CF' : p.peak.pos) || 'DH';
            slot.innerHTML = `
              <div class="slot-info">
                <div class="slot-title">
                  ${isBatter || allowReorder ? `<span class="order-badge">${i + 1}</span>` : ''}
                  <span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam.split(' / ')[0]}</span>
                  <span>${p.name}</span>
                  ${
                    isBatter
                      ? `<select class="pos-select" title="守備位置">${ALL_POS.map((pos) => `<option value="${pos}" ${curPos === pos ? 'selected' : ''}>${pos}</option>`).join('')}</select>`
                      : ''
                  }
                  ${renderYearSelectHtml(p)}
                </div>
                <div class="slot-sub">${p.peak.summary}</div>
              </div>
              <div class="slot-controls">
                ${
                  isBatter || allowReorder
                    ? `<button class="btn btn-xs btn-ghost move-up" ${i === 0 ? 'disabled style="opacity:0.3"' : ''} title="順序往前">↑</button>
                       <button class="btn btn-xs btn-ghost move-dn" ${i === list.length - 1 ? 'disabled style="opacity:0.3"' : ''} title="順序往後">↓</button>`
                    : ''
                }
                <button class="btn btn-xs btn-ghost remove-btn" title="移除">✕</button>
              </div>
            `;
            bindYearSelect(slot, p);
            if (isBatter) {
              slot.querySelector('.pos-select').addEventListener('change', (e) => {
                p.assignedPos = e.target.value;
                renderRosters();
                syncRoomState();
              });
            }
            if (isBatter || allowReorder) {
              slot.querySelector('.move-up').addEventListener('click', () => {
                if (i > 0) {
                  [list[i - 1], list[i]] = [list[i], list[i - 1]];
                  renderRosters();
                  syncRoomState();
                }
              });
              slot.querySelector('.move-dn').addEventListener('click', () => {
                if (i < list.length - 1) {
                  [list[i], list[i + 1]] = [list[i + 1], list[i]];
                  renderRosters();
                  syncRoomState();
                }
              });
            }
            slot.querySelector('.remove-btn').addEventListener('click', () => {
              list.splice(i, 1);
              renderRosters();
              renderBattlePool();
              syncRoomState();
            });
            el.appendChild(slot);
          }
        }
      };
      addSection('🔥 先發輪值（可排 1~5 號先發）', s.sp, 5, '先發', false, true);
      addSection('🛡️ 中繼投手（可排順序）', s.rp, 3, '中繼', false, true);
      addSection('⚾ 先發打線（可排 1~9 棒與守位）', s.batters, 9, '棒次', true, true);
    };

    renderSeasonSide(state.seasonA, 'rosterListA');
    renderSeasonSide(state.seasonB, 'rosterListB');

    const readyA = state.seasonA.sp.length === 5 && state.seasonA.rp.length === 3 && state.seasonA.batters.length >= 1;
    const readyB = state.seasonB.sp.length === 5 && state.seasonB.rp.length === 3 && state.seasonB.batters.length >= 1;
    document.getElementById('battleReadyHint').textContent =
      readyA && readyB
        ? '雙方 5 先發 + 3 中繼皆已就緒，可跑 120 場賽季！'
        : '需雙方皆完成 5 先發 + 3 中繼 + 至少 1 打者';
    document.querySelectorAll('[data-pick]').forEach((btn) => {
      btn.textContent = `+ 選入玩家 ${state.pickingFor}`;
    });
    return;
  }

  const renderSide = (list, elId, side) => {
    const el = document.getElementById(elId);
    el.innerHTML = '';
    for (let i = 0; i < state.battleSize; i++) {
      const p = list[i];
      if (!p) {
        const empty = document.createElement('div');
        empty.className = 'roster-slot empty';
        empty.textContent = `空位 ${i + 1}（請從下方球員池點選）`;
        el.appendChild(empty);
      } else {
        const slot = document.createElement('div');
        slot.className = 'roster-slot';
        slot.innerHTML = `
          <div class="slot-info">
            <div class="slot-title">
              <span class="team-badge ${teamClass(p.latestTeam)}">${p.latestTeam.split(' / ')[0]}</span>
              <span>${p.name}</span>
              ${renderYearSelectHtml(p)}
            </div>
            <div class="slot-sub">${p.peak.summary}</div>
            ${p.rejectedSeasons.length ? `<div class="slot-reject">已自動擋掉：${p.rejectedSeasons.map((r) => r.year).join(', ')}</div>` : ''}
          </div>
          <button class="btn btn-sm btn-ghost remove-btn" title="移除">✕</button>
        `;
        bindYearSelect(slot, p);
        slot.querySelector('.remove-btn').addEventListener('click', () => {
          list.splice(i, 1);
          renderRosters();
          renderBattlePool();
          syncRoomState();
        });
        el.appendChild(slot);
      }
    }
    const hint = document.getElementById('battleReadyHint');
    hint.textContent =
      state.rosterA.length > 0 && state.rosterB.length > 0
        ? `A 隊 ${state.rosterA.length}/${state.battleSize} · B 隊 ${state.rosterB.length}/${state.battleSize} 可開戰`
        : '雙方至少各選 1 人即可開戰';
  };

  renderSide(state.rosterA, 'rosterListA', 'A');
  renderSide(state.rosterB, 'rosterListB', 'B');
  // Refresh pick button labels
  document.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.textContent = `+ 選入玩家 ${state.pickingFor}`;
  });
}

function assignDistinctPositions(batters) {
  const needed = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
  const used = new Set();
  return batters.map((b) => {
    const raw = b.peak.pos;
    let pos = raw;
    if (raw === 'OF') {
      pos = ['CF', 'LF', 'RF'].find((p) => !used.has(p)) || 'DH';
    } else if (used.has(pos)) {
      pos = needed.find((p) => !used.has(p)) || 'DH';
    }
    used.add(pos);
    return { ...b, assignedPos: pos };
  });
}

async function fillTeamRoster(side, teamName) {
  const qParams = `rule=${state.battleRule}&loree=${state.loreeRule ? 1 : 0}&nagata=${state.nagataRule ? 1 : 0}&team=${encodeURIComponent(teamName)}`;
  const [batData, spData, rpData] = await Promise.all([
    fetchJSON(`/api/battle/pool?${qParams}&role=batter`),
    fetchJSON(`/api/battle/pool?${qParams}&role=SP`),
    fetchJSON(`/api/battle/pool?${qParams}&role=RP`),
  ]);
  const eligibleBat = batData.players.filter((p) => p.isEligible);
  const eligibleSp = spData.players.filter((p) => p.isEligible);
  const eligibleRp = rpData.players.filter((p) => p.isEligible);

  let foreignUsed = 0;
  const pickWithCap = (arr, limit) => {
    const out = [];
    for (const p of arr) {
      if (out.length >= limit) break;
      if (p.countsAsForeign) {
        if (foreignUsed >= 3) continue;
        foreignUsed++;
      }
      out.push(p);
    }
    return out;
  };

  if (state.battleSize === 'season120') {
    const pickedSp = pickWithCap(eligibleSp, 5);
    const pickedRp = pickWithCap(eligibleRp, 3);
    const pickedBat = assignDistinctPositions(pickWithCap(eligibleBat, 9));

    // If single team has < 5 eligible SP or < 3 RP, inform user clearly
    if (pickedSp.length < 5 || pickedRp.length < 3) {
      alert(
        `${teamName} 在「${state.battleRule === 'best9' ? '最佳九人' : '金手套'}」資格下僅有 ${pickedSp.length} 名合格先發、${pickedRp.length} 名合格中繼。\n已先帶入該隊合格球員，不足的 ${5 - pickedSp.length} 名先發 / ${3 - pickedRp.length} 名中繼請從下方球員池自由補強，或點「🤖 AI 自動補滿對手」！`
      );
    }

    if (side === 'A') {
      state.seasonA = { batters: pickedBat, sp: pickedSp, rp: pickedRp };
      document.getElementById('teamAName').value = `${teamName} 整隊`;
    } else {
      state.seasonB = { batters: pickedBat, sp: pickedSp, rp: pickedRp };
      document.getElementById('teamBName').value = `${teamName} 整隊`;
    }
    renderRosters();
    renderBattlePool();
    return;
  }

  const eligiblePit = [...eligibleSp, ...eligibleRp].sort((a, b) => (b.peak?.score || 0) - (a.peak?.score || 0));
  const size = state.battleSize;
  const targetPitCount = size >= 3 ? Math.max(1, Math.floor(size / 5)) : 0;
  const targetBatCount = size - targetPitCount;

  const picked = [
    ...eligibleBat.slice(0, targetBatCount),
    ...eligiblePit.slice(0, targetPitCount),
  ];
  // Fill remaining slots if one pool was short
  const remaining = [...eligibleBat, ...eligiblePit].filter((p) => !picked.some((x) => x.id === p.id));
  while (picked.length < size && remaining.length > 0) {
    picked.push(remaining.shift());
  }

  if (side === 'A') {
    state.rosterA = picked;
    document.getElementById('teamAName').value = `${teamName} 全明星隊`;
  } else {
    state.rosterB = picked;
    document.getElementById('teamBName').value = `${teamName} 全明星隊`;
  }
  renderRosters();
  renderBattlePool();
}

async function aiFillOpponent() {
  const qParams = `rule=${state.battleRule}&loree=${state.loreeRule ? 1 : 0}&nagata=${state.nagataRule ? 1 : 0}`;
  if (state.battleSize === 'season120') {
    const [batData, spData, rpData] = await Promise.all([
      fetchJSON(`/api/battle/pool?${qParams}&role=batter`),
      fetchJSON(`/api/battle/pool?${qParams}&role=SP`),
      fetchJSON(`/api/battle/pool?${qParams}&role=RP`),
    ]);
    let fCount = getForeignCount('B');
    const pickRandom = (arr, existing, need) => {
      const pool = arr.filter((p) => p.isEligible && !isPlayerPicked(p.id) && !existing.some((x) => x.id === p.id));
      const out = [...existing];
      while (out.length < need && pool.length > 0) {
        const idx = Math.floor(Math.random() * Math.min(25, pool.length));
        const cand = pool.splice(idx, 1)[0];
        if (cand.countsAsForeign) {
          if (fCount >= 3) continue;
          fCount++;
        }
        out.push(cand);
      }
      return out;
    };
    state.seasonB.sp = pickRandom(spData.players, state.seasonB.sp, 5);
    state.seasonB.rp = pickRandom(rpData.players, state.seasonB.rp, 3);
    state.seasonB.batters = assignDistinctPositions(pickRandom(batData.players, state.seasonB.batters, 9));
    // Also top off Team A if user only had partial SP/RP
    if (state.seasonA.sp.length < 5 || state.seasonA.rp.length < 3 || state.seasonA.batters.length < 9) {
      if (state.seasonA.batters.length === 0) state.seasonA.batters = assignDistinctPositions(pickRandom(batData.players, state.seasonA.batters, 9));
    }
    document.getElementById('teamBName').value = 'AI 120場明星隊';
    renderRosters();
    renderBattlePool();
    return;
  }
  const eligible = state.poolPlayers.filter(
    (p) => p.isEligible && !state.rosterA.some((a) => a.id === p.id) && !state.rosterB.some((b) => b.id === p.id)
  );
  // Mix batters and pitchers if size >= 3
  const batters = eligible.filter((p) => p.role === 'batter');
  const pitchers = eligible.filter((p) => p.role === 'pitcher');
  while (state.rosterB.length < state.battleSize && eligible.length > 0) {
    const needPitcher = state.battleSize >= 3 && !state.rosterB.some((x) => x.role === 'pitcher') && pitchers.length > 0;
    const pool = needPitcher ? pitchers : batters.length ? batters : eligible;
    const idx = Math.floor(Math.random() * Math.min(18, pool.length));
    const chosen = pool.splice(idx, 1)[0];
    if (chosen && !state.rosterB.some((x) => x.id === chosen.id)) {
      state.rosterB.push(chosen);
    }
  }
  document.getElementById('teamBName').value = 'AI 進階明星隊';
  renderRosters();
}

async function startBattle() {
  if (state.battleSize === 'season120') {
    if (state.seasonA.sp.length !== 5 || state.seasonA.rp.length !== 3 || state.seasonA.batters.length < 1) {
      return alert(`玩家 A 必須完成 5 名先發（目前 ${state.seasonA.sp.length}/5）、3 名中繼（目前 ${state.seasonA.rp.length}/3）與至少 1 名打者！`);
    }
    if (state.seasonB.sp.length !== 5 || state.seasonB.rp.length !== 3 || state.seasonB.batters.length < 1) {
      return alert(`玩家 B 必須完成 5 名先發（目前 ${state.seasonB.sp.length}/5）、3 名中繼（目前 ${state.seasonB.rp.length}/3）與至少 1 名打者！`);
    }
    const res = await fetch('/api/battle/simulate-season', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ruleMode: state.battleRule,
        loreeRule: state.loreeRule,
        nagataRule: state.nagataRule,
        games: 120,
        teamA: {
          name: document.getElementById('teamAName').value || '玩家 A 夢幻隊',
          batters: state.seasonA.batters.map((p) => ({ id: p.id, pos: p.assignedPos || p.peak.pos, year: p.peak.year })),
          sp: state.seasonA.sp.map((p) => ({ id: p.id, year: p.peak.year })),
          rp: state.seasonA.rp.map((p) => ({ id: p.id, year: p.peak.year })),
        },
        teamB: {
          name: document.getElementById('teamBName').value || '玩家 B 挑戰隊',
          batters: state.seasonB.batters.map((p) => ({ id: p.id, pos: p.assignedPos || p.peak.pos, year: p.peak.year })),
          sp: state.seasonB.sp.map((p) => ({ id: p.id, year: p.peak.year })),
          rp: state.seasonB.rp.map((p) => ({ id: p.id, year: p.peak.year })),
        },
      }),
    });
    const data = await res.json();
    if (!res.ok) return alert(data.error || '120 場賽季模擬失敗');
    renderSeason120Result(data);
    syncRoomState({ type: 'season120', data });
    return;
  }

  if (state.rosterA.length === 0 || state.rosterB.length === 0) {
    alert('雙方至少需各選 1 位符合資格的球員才能開戰！（可點「🤖 AI 自動補滿對手」）');
    return;
  }
  const res = await fetch('/api/battle/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ruleMode: state.battleRule,
      loreeRule: state.loreeRule,
      nagataRule: state.nagataRule,
      teamAName: document.getElementById('teamAName').value || '玩家 A 夢幻隊',
      teamBName: document.getElementById('teamBName').value || '玩家 B 挑戰隊',
      teamA: state.rosterA.map((p) => ({ id: p.id, year: p.peak.year })),
      teamB: state.rosterB.map((p) => ({ id: p.id, year: p.peak.year })),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || '對戰模擬失敗');
    return;
  }
  renderBattleResult(data);
  syncRoomState({ type: 'matchup', data });
}

function renderSeason120Result(d) {
  const box = document.getElementById('battleResultBox');
  box.classList.remove('hidden');
  const A = d.standings.A;
  const B = d.standings.B;
  const winTitle = d.winner === 'A' ? `${A.name} 奪下年度總冠軍！` : d.winner === 'B' ? `${B.name} 奪下年度總冠軍！` : '120 場例行賽戰成平手！';

  // SVG 120-game win-diff race chart
  const W = 760;
  const H = 170;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 28;
  const diffs = d.trend.map((t) => t.diff);
  const maxAbs = Math.max(8, ...diffs.map(Math.abs)) + 2;
  const xPos = (i) => padL + (i / Math.max(1, d.trend.length - 1)) * (W - padL - padR);
  const yPos = (v) => padT + ((maxAbs - v) / (2 * maxAbs)) * (H - padT - padB);
  const yZero = yPos(0);
  const pathD = d.trend.map((t, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i)} ${yPos(t.diff)}`).join(' ');

  const renderPitcherRows = (sps, rps) => `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr><th>角色</th><th>投手</th><th>年</th><th>ERA+</th><th>G/GS</th><th>W-L</th><th>SV</th><th>IP</th><th>模擬ERA</th></tr>
        </thead>
        <tbody>
          ${sps
            .map(
              (p) => `<tr>
                <td class="text-col"><span class="peak-pill">先發</span></td>
                <td class="text-col"><strong>${p.name}</strong></td>
                <td>${p.year}</td><td>${p.eraPlus}</td><td>${p.gs}</td><td>${p.w}-${p.l}</td><td>-</td><td>${p.ip}</td><td>${p.era.toFixed(2)}</td>
              </tr>`
            )
            .join('')}
          ${rps
            .map(
              (p) => `<tr>
                <td class="text-col"><span class="team-badge team-default">牛棚</span></td>
                <td class="text-col"><strong>${p.name}</strong></td>
                <td>${p.year}</td><td>${p.eraPlus}</td><td>${p.g}</td><td>${p.w}-${p.l}</td><td>${p.sv}</td><td>${p.ip}</td><td>${p.era.toFixed(2)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  box.innerHTML = `
    <div class="card result-banner">
      <div class="card-header">
        <div>
          <h2>🏆 120 場例行賽結果：${winTitle}</h2>
          <p class="muted">採用 ${d.ruleMode === 'best9' ? '最佳九人暨DH資格' : '金手套守備資格'} · 逐打席 Log5 機率模型（含跑壘盜壘與守備失誤/雙殺）· 總比賽數確認：<strong>${d.totalGamesCheck} 場</strong></p>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>球隊</th><th>總場數</th><th>勝 (W)</th><th>負 (L)</th><th>勝率</th><th>總得分</th><th>總失分</th><th>得失分差</th><th>盜壘(成功/刺)</th><th>守備失誤/雙殺</th></tr>
          </thead>
          <tbody>
            <tr>
              <td class="text-col"><strong style="color:#38bdf8">${A.name}</strong></td>
              <td>${A.w + A.l}</td><td><strong>${A.w}</strong></td><td>${A.l}</td>
              <td><strong>${A.pct.toFixed(1)}%</strong></td><td>${A.r}</td><td>${A.ra}</td><td>${A.diff >= 0 ? '+' + A.diff : A.diff}</td>
              <td>${A.sb} / ${A.cs}</td><td>${A.e} / ${A.dp}</td>
            </tr>
            <tr>
              <td class="text-col"><strong style="color:#f43f5e">${B.name}</strong></td>
              <td>${B.w + B.l}</td><td><strong>${B.w}</strong></td><td>${B.l}</td>
              <td><strong>${B.pct.toFixed(1)}%</strong></td><td>${B.r}</td><td>${B.ra}</td><td>${B.diff >= 0 ? '+' + B.diff : B.diff}</td>
              <td>${B.sb} / ${B.cs}</td><td>${B.e} / ${B.dp}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="chart-box" style="margin-top:16px;">
        <svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:860px;height:auto;">
          <line x1="${padL}" y1="${yZero}" x2="${W - padR}" y2="${yZero}" stroke="rgba(148,163,184,0.4)" stroke-dasharray="4,4"/>
          <text x="${padL - 6}" y="${yZero + 4}" fill="#94a3b8" font-size="11" text-anchor="end">0</text>
          <text x="${padL}" y="12" fill="#38bdf8" font-size="11">▲ ${A.name} 領先場次（累積勝差走勢 1→120 場）</text>
          <text x="${padL}" y="${H - 6}" fill="#f43f5e" font-size="11">▼ ${B.name} 領先場次</text>
          <path d="${pathD}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round"/>
        </svg>
      </div>

      ${
        d.analysis
          ? `<div class="battle-logs" style="margin-top:16px;">
              <strong style="color:var(--accent);font-size:14px;">📊 120 場模擬深度分析（依真實 CPBL 數據歸因）</strong>
              <div><strong>1. 整體戰力：</strong>${d.analysis.overall}</div>
              <div><strong>2. 打擊能力：</strong>${d.analysis.batting}</div>
              <div><strong>3. 跑壘能力：</strong>${d.analysis.baserunning}</div>
              <div><strong>4. 守備能力：</strong>${d.analysis.fielding}</div>
              <div><strong>5. 關鍵影響球員：</strong>${d.analysis.keyPlayers.join(' ｜ ')}</div>
              <div><strong>6. 兩隊優劣勢：</strong>${d.analysis.strengthsWeaknesses.join(' ｜ ')}</div>
              <div><strong>7. 勝差主要原因：</strong>${d.analysis.winDiffReason}</div>
            </div>`
          : ''
      }

      <div class="season-pitchers-grid">
        <div class="card" style="margin-bottom:0">
          <h3 style="margin-bottom:10px;color:#38bdf8">${A.name} · 1~9 棒 120 場模擬打擊明細</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>棒</th><th>守位</th><th>打者</th><th>年</th><th>AVG</th><th>OPS</th><th>HR</th><th>RBI</th><th>SB</th></tr></thead>
              <tbody>
                ${d.lineupA.map((b) => `<tr><td>${b.order}</td><td><span class="peak-pill">${b.pos}</span></td><td class="text-col"><strong>${b.name}</strong></td><td>${b.year}</td><td>${b.avg.toFixed(3)}</td><td>${b.ops.toFixed(3)}</td><td>${b.hr}</td><td>${b.rbi}</td><td>${b.sb}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card" style="margin-bottom:0">
          <h3 style="margin-bottom:10px;color:#f43f5e">${B.name} · 1~9 棒 120 場模擬打擊明細</h3>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>棒</th><th>守位</th><th>打者</th><th>年</th><th>AVG</th><th>OPS</th><th>HR</th><th>RBI</th><th>SB</th></tr></thead>
              <tbody>
                ${d.lineupB.map((b) => `<tr><td>${b.order}</td><td><span class="peak-pill">${b.pos}</span></td><td class="text-col"><strong>${b.name}</strong></td><td>${b.year}</td><td>${b.avg.toFixed(3)}</td><td>${b.ops.toFixed(3)}</td><td>${b.hr}</td><td>${b.rbi}</td><td>${b.sb}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="season-pitchers-grid">
        <div class="card" style="margin-bottom:0">
          <h3 style="margin-bottom:10px;color:#38bdf8">${A.name} · 5 先發 + 3 中繼模擬成績</h3>
          ${renderPitcherRows(d.spStatsA, d.rpStatsA)}
        </div>
        <div class="card" style="margin-bottom:0">
          <h3 style="margin-bottom:10px;color:#f43f5e">${B.name} · 5 先發 + 3 中繼模擬成績</h3>
          ${renderPitcherRows(d.spStatsB, d.rpStatsB)}
        </div>
      </div>
    </div>
  `;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function renderBattleResult(d) {
  const box = document.getElementById('battleResultBox');
  box.classList.remove('hidden');
  const winName = d.winner === 'A' ? d.teamAName : d.teamBName;
  box.innerHTML = `
    <div class="card result-banner">
      <div class="card-header">
        <div>
          <h2>🏆 對戰結果：${winName} 獲勝！</h2>
          <p class="muted">採用 ${d.ruleMode === 'best9' ? '最佳九人暨DH資格' : '金手套守備資格'} · 依各選手最強合格年份進階數據模擬</p>
        </div>
        ${d.mvp ? `<span class="peak-pill" style="font-size:13px;padding:5px 10px;">MVP：${d.mvp.name} (${d.mvp.year}) · ${d.mvp.statLine}</span>` : ''}
      </div>

      <div class="score-hero">
        <div class="score-team">
          <div style="font-weight:700;font-size:16px;">${d.teamAName}</div>
          <div class="score-num ${d.winner === 'A' ? 'score-winner' : ''}">${d.scoreA}</div>
          <div class="muted">進階戰力總評 ${d.ratingsA.totalPower} (攻 ${d.ratingsA.offenseScore} / 投 ${d.ratingsA.pitchingScore})</div>
        </div>
        <div class="vs-badge">FINAL</div>
        <div class="score-team">
          <div style="font-weight:700;font-size:16px;">${d.teamBName}</div>
          <div class="score-num ${d.winner === 'B' ? 'score-winner' : ''}">${d.scoreB}</div>
          <div class="muted">進階戰力總評 ${d.ratingsB.totalPower} (攻 ${d.ratingsB.offenseScore} / 投 ${d.ratingsB.pitchingScore})</div>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table boxscore-table">
          <thead>
            <tr>
              <th style="text-align:left">球隊</th>
              ${d.innings.map((x) => `<th>${x.inning}</th>`).join('')}
              <th>R</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="text-col" style="text-align:left"><strong>${d.teamAName}</strong></td>
              ${d.innings.map((x) => `<td>${x.a}</td>`).join('')}
              <td><strong style="color:#38bdf8">${d.scoreA}</strong></td>
            </tr>
            <tr>
              <td class="text-col" style="text-align:left"><strong>${d.teamBName}</strong></td>
              ${d.innings.map((x) => `<td>${x.b}</td>`).join('')}
              <td><strong style="color:#f43f5e">${d.scoreB}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      ${
        d.logs.length
          ? `<div class="battle-logs">
              <strong style="color:var(--accent)">關鍵戰報摘要</strong>
              ${d.logs.map((l) => `<div>• ${l}</div>`).join('')}
            </div>`
          : ''
      }
    </div>
  `;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

