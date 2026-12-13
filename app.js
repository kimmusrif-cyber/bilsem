(() => {
  'use strict';

  const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];
  const HISTORY_KEY = 'gunes_bilsem_history_v1';

  const screens = {
    home: document.getElementById('screen-home'),
    stats: document.getElementById('screen-stats'),
    exam: document.getElementById('screen-exam'),
    result: document.getElementById('screen-result')
  };

  const els = {
    setsList: document.getElementById('sets-list'),
    examSetTitle: document.getElementById('exam-set-title'),
    questionCounter: document.getElementById('question-counter'),
    questionCategory: document.getElementById('question-category'),
    btnPause: document.getElementById('btn-pause'),
    pauseIcon: document.getElementById('pause-icon'),
    pauseLabel: document.getElementById('pause-label'),
    btnQuit: document.getElementById('btn-quit'),
    timerBarFill: document.getElementById('timer-bar-fill'),
    timerBadge: document.getElementById('timer-badge'),
    timerSeconds: document.getElementById('timer-seconds'),
    questionMedia: document.getElementById('question-media'),
    questionText: document.getElementById('question-text'),
    optionsList: document.getElementById('options-list'),
    pauseOverlay: document.getElementById('pause-overlay'),
    btnResume: document.getElementById('btn-resume'),
    selectionHint: document.getElementById('selection-hint'),
    btnNext: document.getElementById('btn-next'),
    resultTitle: document.getElementById('result-title'),
    resultSubtitle: document.getElementById('result-subtitle'),
    statCorrect: document.getElementById('stat-correct'),
    statWrong: document.getElementById('stat-wrong'),
    statBlank: document.getElementById('stat-blank'),
    statPercent: document.getElementById('stat-percent'),
    statDuration: document.getElementById('stat-duration'),
    statAvgTime: document.getElementById('stat-avg-time'),
    btnOpenStats: document.getElementById('btn-open-stats'),
    statsBadgeCount: document.getElementById('stats-badge-count'),
    btnStatsBack: document.getElementById('btn-stats-back'),
    statsEmpty: document.getElementById('stats-empty'),
    statsContent: document.getElementById('stats-content'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    overviewCount: document.getElementById('overview-count'),
    overviewAvg: document.getElementById('overview-avg'),
    overviewBest: document.getElementById('overview-best'),
    overviewTime: document.getElementById('overview-time'),
    statsChart: document.getElementById('stats-chart'),
    historyTableBody: document.getElementById('history-table-body'),
    categoryStatsCard: document.getElementById('category-stats-card'),
    categoryStatsList: document.getElementById('category-stats-list'),
    btnHome: document.getElementById('btn-home'),
    btnRetry: document.getElementById('btn-retry'),
    filterAll: document.getElementById('filter-all'),
    filterMistakes: document.getElementById('filter-mistakes'),
    reviewList: document.getElementById('review-list'),
    confettiCanvas: document.getElementById('confetti-canvas')
  };

  const state = {
    sets: [],
    currentSet: null,
    currentIndex: 0,
    selectedOption: null,
    answers: [], // array of number | null
    timePerQuestion: 60,
    timeLeft: 60,
    elapsedSeconds: 0,
    timerId: null,
    isPaused: false,
    reviewFilter: 'all' // 'all' | 'mistakes'
  };

  // --- Navigation ---
  function showScreen(name) {
    Object.entries(screens).forEach(([key, node]) => {
      node.classList.toggle('active', key === name);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // --- Data Loading ---
  async function loadSets() {
    try {
      const res = await fetch('./data/index.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('index.json okunamadı');
      const indexData = await res.json();
      const entries = Array.isArray(indexData) ? indexData : (indexData.sets || []);

      const loadedSets = await Promise.all(
        entries.map(async (entry) => {
          const filePath = typeof entry === 'string' ? entry : entry.file;
          const setRes = await fetch(`./${filePath}`, { cache: 'no-cache' });
          if (!setRes.ok) throw new Error(`${filePath} okunamadı`);
          return setRes.json();
        })
      );

      state.sets = loadedSets;
      renderSetsList();
      renderStats();
    } catch (err) {
      els.setsList.innerHTML = `
        <div class="error-state">
          <p><strong>Deneme setleri yüklenemedi.</strong></p>
          <p>${escapeHtml(err.message)}</p>
        </div>
      `;
    }
  }

  function renderSetsList() {
    if (!state.sets.length) {
      els.setsList.innerHTML = '<div class="loading-state">Henüz deneme seti eklenmemiş.</div>';
      return;
    }

    const history = loadHistory();
    els.setsList.innerHTML = '';
    state.sets.forEach((set) => {
      const qCount = Array.isArray(set.questions) ? set.questions.length : 0;
      const timeSec = Number(set.timePerQuestion) || 60;
      const lastAttempt = history.find((item) => item.setId === set.id);

      const card = document.createElement('article');
      card.className = 'set-card';
      card.innerHTML = `
        <div class="set-info">
          <h3>${escapeHtml(set.title || set.id)}</h3>
          <div class="set-meta">
            <span class="meta-pill">📝 ${qCount} Soru</span>
            <span class="meta-pill">⏱️ Soru Başı ${timeSec} sn</span>
            ${lastAttempt ? `<span class="meta-pill meta-done">✅ Son: ${lastAttempt.correct}/${lastAttempt.total} (%${lastAttempt.percent}) • ${formatDuration(lastAttempt.durationSeconds)}</span>` : ''}
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-lg">Denemeye Başla</button>
      `;

      card.querySelector('button').addEventListener('click', () => startExam(set));
      els.setsList.appendChild(card);
    });
  }

  // --- Exam Flow ---
  function startExam(set) {
    if (!set.questions || !set.questions.length) return;
    stopTimer();

    state.currentSet = set;
    state.currentIndex = 0;
    state.selectedOption = null;
    state.answers = [];
    state.timePerQuestion = Number(set.timePerQuestion) || 60;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    updatePauseUI();

    els.examSetTitle.textContent = set.title || set.id;
    showScreen('exam');
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.currentSet.questions[state.currentIndex];
    const total = state.currentSet.questions.length;

    state.selectedOption = null;
    els.questionCounter.textContent = `Soru ${state.currentIndex + 1} / ${total}`;
    els.questionCategory.textContent = q.category || 'Genel';
    els.questionText.textContent = q.question || '';

    renderMedia(els.questionMedia, q.image);

    els.optionsList.innerHTML = '';
    (q.options || []).forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-btn';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.innerHTML = `
        <span class="option-letter">${OPTION_LETTERS[idx] || idx + 1}</span>
        <span class="option-text">${escapeHtml(String(optText))}</span>
      `;
      btn.addEventListener('click', () => selectOption(idx));
      els.optionsList.appendChild(btn);
    });

    const isLast = state.currentIndex === total - 1;
    els.btnNext.textContent = isLast ? 'Denemeyi Bitir ✓' : 'Sonraki Soru →';
    els.btnNext.disabled = true;
    els.selectionHint.textContent = 'Bir şık seçtikten sonra aşağıdaki butona bas.';

    startTimer();
  }

  function selectOption(idx) {
    if (state.isPaused) return;
    state.selectedOption = idx;

    const buttons = els.optionsList.querySelectorAll('.option-btn');
    buttons.forEach((btn, i) => {
      const isSelected = i === idx;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });

    els.btnNext.disabled = false;
    els.selectionHint.textContent = 'Seçimin hazır! Devam etmek için butona basabilirsin.';
  }

  function commitAnswer(answerIdx) {
    stopTimer();
    state.answers.push(answerIdx);

    if (state.currentIndex + 1 < state.currentSet.questions.length) {
      state.currentIndex += 1;
      renderQuestion();
    } else {
      finishExam();
    }
  }

  // --- Timer ---
  function startTimer() {
    stopTimer();
    state.timeLeft = state.timePerQuestion;
    updateTimerUI();

    state.timerId = window.setInterval(() => {
      if (state.isPaused) return;
      state.timeLeft -= 1;
      state.elapsedSeconds += 1;
      updateTimerUI();

      if (state.timeLeft <= 0) {
        commitAnswer(null); // Süre doldu -> Boş
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId !== null) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateTimerUI() {
    const t = Math.max(0, state.timeLeft);
    const ratio = state.timePerQuestion > 0 ? (t / state.timePerQuestion) * 100 : 0;

    let colorClass = 'state-green';
    if (t <= 10) {
      colorClass = 'state-red';
    } else if (t <= 30) {
      colorClass = 'state-yellow';
    }

    els.timerSeconds.textContent = String(t);
    els.timerBarFill.style.width = `${ratio}%`;
    els.timerBarFill.className = `timer-bar-fill ${colorClass}`;
    els.timerBadge.className = `timer-badge ${colorClass}`;
  }

  function togglePause(forceState) {
    state.isPaused = typeof forceState === 'boolean' ? forceState : !state.isPaused;
    updatePauseUI();
  }

  function updatePauseUI() {
    els.btnPause.setAttribute('aria-pressed', String(state.isPaused));
    els.pauseIcon.textContent = state.isPaused ? '▶' : '⏸';
    els.pauseLabel.textContent = state.isPaused ? 'Devam Et' : 'Duraklat';
    els.pauseOverlay.classList.toggle('hidden', !state.isPaused);
  }

  // --- Results & Review ---
  function finishExam() {
    stopTimer();
    const questions = state.currentSet.questions;
    let correct = 0;
    let wrong = 0;
    let blank = 0;
    const categoryStats = {};

    questions.forEach((q, idx) => {
      const cat = q.category || 'Genel';
      if (!categoryStats[cat]) categoryStats[cat] = { correct: 0, total: 0 };
      categoryStats[cat].total += 1;

      const ans = state.answers[idx];
      if (ans === null || ans === undefined) {
        blank += 1;
      } else if (ans === q.answerIndex) {
        correct += 1;
        categoryStats[cat].correct += 1;
      } else {
        wrong += 1;
      }
    });

    const total = questions.length;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
    const duration = state.elapsedSeconds;
    const avgPerQ = total > 0 ? Math.round(duration / total) : 0;

    els.statCorrect.textContent = String(correct);
    els.statWrong.textContent = String(wrong);
    els.statBlank.textContent = String(blank);
    els.statPercent.textContent = `%${percent}`;
    els.statDuration.textContent = formatDuration(duration);
    els.statAvgTime.textContent = `${avgPerQ} sn`;
    els.resultSubtitle.textContent = `${state.currentSet.title} tamamlandı (${total} soru).`;

    saveHistoryEntry({
      setId: state.currentSet.id,
      setTitle: state.currentSet.title || state.currentSet.id,
      date: new Date().toISOString(),
      total,
      correct,
      wrong,
      blank,
      percent,
      durationSeconds: duration,
      categoryStats
    });

    renderSetsList();
    renderStats();

    state.reviewFilter = 'all';
    updateFilterUI();
    renderReviewList();

    showScreen('result');
    launchConfetti();
  }

  function updateFilterUI() {
    const isAll = state.reviewFilter === 'all';
    els.filterAll.classList.toggle('active', isAll);
    els.filterAll.setAttribute('aria-selected', String(isAll));
    els.filterMistakes.classList.toggle('active', !isAll);
    els.filterMistakes.setAttribute('aria-selected', String(!isAll));
  }

  function renderReviewList() {
    const questions = state.currentSet.questions;
    els.reviewList.innerHTML = '';

    const items = questions
      .map((q, idx) => ({ q, idx, userAns: state.answers[idx] }))
      .filter(({ q, userAns }) => {
        if (state.reviewFilter === 'all') return true;
        return userAns !== q.answerIndex;
      });

    if (!items.length) {
      els.reviewList.innerHTML = `
        <div class="loading-state">
          🎉 Tebrikler! Yanlış veya boş bıraktığın hiç soru yok.
        </div>
      `;
      return;
    }

    items.forEach(({ q, idx, userAns }) => {
      const isBlank = userAns === null || userAns === undefined;
      const isCorrect = !isBlank && userAns === q.answerIndex;

      const statusClass = isCorrect ? 'correct' : (isBlank ? 'blank' : 'wrong');
      const statusText = isCorrect ? 'Doğru' : (isBlank ? 'Boş' : 'Yanlış');

      const userLabel = isBlank
        ? 'Boş bırakıldı'
        : `${OPTION_LETTERS[userAns]}) ${q.options[userAns]}`;
      const correctLabel = `${OPTION_LETTERS[q.answerIndex]}) ${q.options[q.answerIndex]}`;

      const card = document.createElement('article');
      card.className = `review-card status-${statusClass}`;

      const mediaContainer = document.createElement('div');
      mediaContainer.className = 'review-media hidden';
      renderMedia(mediaContainer, q.image);

      card.innerHTML = `
        <div class="review-top">
          <span class="badge badge-category">Soru ${idx + 1} • ${escapeHtml(q.category || 'Genel')}</span>
          <span class="status-tag ${statusClass}">${statusText}</span>
        </div>
        <p class="review-question">${escapeHtml(q.question || '')}</p>
        <div class="review-answers">
          <span class="answer-chip ${isCorrect ? 'user-correct' : (isBlank ? 'user-blank' : 'user-wrong')}">
            Senin Cevabın: ${escapeHtml(userLabel)}
          </span>
          ${!isCorrect ? `<span class="answer-chip correct-ans">Doğru Cevap: ${escapeHtml(correctLabel)}</span>` : ''}
        </div>
        ${q.explanation ? `<p class="review-explanation">💡 ${escapeHtml(q.explanation)}</p>` : ''}
      `;

      if (!mediaContainer.classList.contains('hidden')) {
        const qNode = card.querySelector('.review-question');
        card.insertBefore(mediaContainer, qNode);
      }

      els.reviewList.appendChild(card);
    });
  }

  // --- Helpers ---
  function renderMedia(container, imageVal) {
    container.innerHTML = '';
    if (!imageVal) {
      container.classList.add('hidden');
      return;
    }

    const trimmed = String(imageVal).trim();
    if (trimmed.startsWith('<svg')) {
      container.innerHTML = trimmed;
    } else {
      const img = document.createElement('img');
      img.src = trimmed;
      img.alt = 'Soru görseli';
      container.appendChild(img);
    }
    container.classList.remove('hidden');
  }

  function escapeHtml(str) {
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatDuration(totalSec) {
    const sec = Math.max(0, Math.round(Number(totalSec) || 0));
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    if (mins === 0) return `${rem} sn`;
    if (rem === 0) return `${mins} dk`;
    return `${mins} dk ${rem} sn`;
  }

  function formatDateShort(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('tr-TR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  }

  // --- History / Stats ---
  function loadHistory() {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistoryEntry(entry) {
    try {
      const history = loadHistory();
      history.unshift(entry);
      window.localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
    } catch {
      // ignore storage errors
    }
  }

  function renderStats() {
    const history = loadHistory();
    if (els.statsBadgeCount) {
      els.statsBadgeCount.textContent = String(history.length);
    }

    if (!history.length) {
      els.statsEmpty.classList.remove('hidden');
      els.statsContent.classList.add('hidden');
      return;
    }

    els.statsEmpty.classList.add('hidden');
    els.statsContent.classList.remove('hidden');

    const count = history.length;
    const avgPercent = Math.round(history.reduce((sum, h) => sum + (Number(h.percent) || 0), 0) / count);
    const bestPercent = Math.max(...history.map((h) => Number(h.percent) || 0));
    const avgDuration = Math.round(history.reduce((sum, h) => sum + (Number(h.durationSeconds) || 0), 0) / count);

    els.overviewCount.textContent = String(count);
    els.overviewAvg.textContent = `%${avgPercent}`;
    els.overviewBest.textContent = `%${bestPercent}`;
    els.overviewTime.textContent = formatDuration(avgDuration);

    // Chronological order (oldest -> newest) for trend chart
    const chronological = [...history].reverse();
    renderProgressChart(chronological);

    // Table (newest -> oldest)
    els.historyTableBody.innerHTML = '';
    history.forEach((item, idx) => {
      const avgSec = item.total > 0 ? Math.round((Number(item.durationSeconds) || 0) / item.total) : 0;
      const pct = Number(item.percent) || 0;
      const badgeClass = pct >= 80 ? 'good' : (pct >= 55 ? 'mid' : 'low');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${history.length - idx}</td>
        <td>${escapeHtml(formatDateShort(item.date))}</td>
        <td><strong>${escapeHtml(item.setTitle || item.setId)}</strong></td>
        <td>${item.correct}</td>
        <td>${item.wrong}</td>
        <td>${item.blank}</td>
        <td><span class="tbl-badge ${badgeClass}">%${pct}</span></td>
        <td>${formatDuration(item.durationSeconds)}</td>
        <td>${avgSec} sn</td>
      `;
      els.historyTableBody.appendChild(tr);
    });

    renderCategoryStats(history);
  }

  function renderProgressChart(items) {
    const recent = items.slice(-12);
    const w = Math.max(420, recent.length * 64);
    const h = 190;
    const padL = 36;
    const padB = 34;
    const padT = 24;
    const plotH = h - padT - padB;
    const step = (w - padL - 20) / Math.max(1, recent.length);

    let gridLines = '';
    [0, 50, 100].forEach((val) => {
      const y = padT + plotH - (val / 100) * plotH;
      gridLines += `<line x1='${padL}' y1='${y}' x2='${w - 10}' y2='${y}' stroke='#E2E8F0' stroke-dasharray='4 4'/>`;
      gridLines += `<text x='${padL - 6}' y='${y + 4}' text-anchor='end' font-size='11' fill='#64748B'>${val}</text>`;
    });

    const points = recent.map((item, i) => {
      const x = padL + i * step + step / 2;
      const pct = Math.max(0, Math.min(100, Number(item.percent) || 0));
      const y = padT + plotH - (pct / 100) * plotH;
      return { x, y, pct, label: `#${items.length - recent.length + i + 1}` };
    });

    const polyPoints = points.map((p) => `${p.x},${p.y}`).join(' ');
    const dots = points.map((p) => `
      <circle cx='${p.x}' cy='${p.y}' r='6' fill='#F59E0B' stroke='#FFFFFF' stroke-width='2.5'/>
      <text x='${p.x}' y='${p.y - 10}' text-anchor='middle' font-size='12' font-weight='bold' fill='#92400E'>%${p.pct}</text>
      <text x='${p.x}' y='${h - 10}' text-anchor='middle' font-size='11' font-weight='bold' fill='#64748B'>${p.label}</text>
    `).join('');

    els.statsChart.innerHTML = `
      <svg viewBox='0 0 ${w} ${h}' xmlns='http://www.w3.org/2000/svg'>
        ${gridLines}
        ${points.length > 1 ? `<polyline fill='none' stroke='#F59E0B' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round' points='${polyPoints}'/>` : ''}
        ${dots}
      </svg>
    `;
  }

  function renderCategoryStats(history) {
    const totals = {};
    history.forEach((item) => {
      if (!item.categoryStats) return;
      Object.entries(item.categoryStats).forEach(([cat, st]) => {
        if (!totals[cat]) totals[cat] = { correct: 0, total: 0 };
        totals[cat].correct += Number(st.correct) || 0;
        totals[cat].total += Number(st.total) || 0;
      });
    });

    const entries = Object.entries(totals)
      .filter(([, st]) => st.total > 0)
      .map(([cat, st]) => ({
        cat,
        correct: st.correct,
        total: st.total,
        pct: Math.round((st.correct / st.total) * 100)
      }))
      .sort((a, b) => a.pct - b.pct);

    if (!entries.length) {
      els.categoryStatsCard.classList.add('hidden');
      return;
    }

    els.categoryStatsCard.classList.remove('hidden');
    els.categoryStatsList.innerHTML = entries.map((e) => `
      <div class="cat-row">
        <div class="cat-row-head">
          <span>${escapeHtml(e.cat)}</span>
          <span>${e.correct}/${e.total} (%${e.pct})</span>
        </div>
        <div class="cat-bar-track">
          <div class="cat-bar-fill" style="width: ${e.pct}%"></div>
        </div>
      </div>
    `).join('');
  }

  // --- Confetti ---
  function launchConfetti() {
    const canvas = els.confettiCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#F59E0B', '#10B981', '#3B82F6', '#EC4899', '#8B5CF6'];
    const pieces = Array.from({ length: 110 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height * 0.5,
      w: 8 + Math.random() * 8,
      h: 5 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 2.5 + Math.random() * 4,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.15,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    const startTime = performance.now();
    const duration = 3400;

    function tick(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (elapsed > duration) {
        return;
      }

      const alpha = elapsed > duration - 800 ? Math.max(0, (duration - elapsed) / 800) : 1;
      ctx.globalAlpha = alpha;

      pieces.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });

      ctx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  // --- Event Listeners ---
  els.btnNext.addEventListener('click', () => {
    if (state.selectedOption === null) return;
    commitAnswer(state.selectedOption);
  });

  els.btnPause.addEventListener('click', () => togglePause());
  els.btnResume.addEventListener('click', () => togglePause(false));

  els.btnQuit.addEventListener('click', () => {
    stopTimer();
    showScreen('home');
  });

  els.btnHome.addEventListener('click', () => showScreen('home'));
  els.btnRetry.addEventListener('click', () => {
    if (state.currentSet) startExam(state.currentSet);
  });

  els.filterAll.addEventListener('click', () => {
    state.reviewFilter = 'all';
    updateFilterUI();
    renderReviewList();
  });

  els.filterMistakes.addEventListener('click', () => {
    state.reviewFilter = 'mistakes';
    updateFilterUI();
    renderReviewList();
  });

  if (els.btnOpenStats) {
    els.btnOpenStats.addEventListener('click', () => {
      renderStats();
      showScreen('stats');
    });
  }

  if (els.btnStatsBack) {
    els.btnStatsBack.addEventListener('click', () => showScreen('home'));
  }

  if (els.btnClearHistory) {
    els.btnClearHistory.addEventListener('click', () => {
      if (!window.confirm('Güneş\'in kayıtlı deneme istatistiklerini temizlemek istiyor musunuz?')) return;
      try {
        window.localStorage.removeItem(HISTORY_KEY);
      } catch {
        // ignore
      }
      renderSetsList();
      renderStats();
    });
  }

  // --- Service Worker ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Init
  loadSets();
})();
