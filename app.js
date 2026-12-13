(() => {
  'use strict';

  const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];
  const HISTORY_KEY = 'gunes_bilsem_history_v1';

  const screens = {
    home: document.getElementById('screen-home'),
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
    statsSection: document.getElementById('stats-section'),
    btnClearHistory: document.getElementById('btn-clear-history'),
    overviewCount: document.getElementById('overview-count'),
    overviewAvg: document.getElementById('overview-avg'),
    overviewTime: document.getElementById('overview-time'),
    historyList: document.getElementById('history-list'),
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

    questions.forEach((q, idx) => {
      const ans = state.answers[idx];
      if (ans === null || ans === undefined) {
        blank += 1;
      } else if (ans === q.answerIndex) {
        correct += 1;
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
      durationSeconds: duration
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
    if (!history.length) {
      els.statsSection.classList.add('hidden');
      return;
    }

    els.statsSection.classList.remove('hidden');
    const count = history.length;
    const avgPercent = Math.round(history.reduce((sum, h) => sum + (Number(h.percent) || 0), 0) / count);
    const avgDuration = Math.round(history.reduce((sum, h) => sum + (Number(h.durationSeconds) || 0), 0) / count);

    els.overviewCount.textContent = String(count);
    els.overviewAvg.textContent = `%${avgPercent}`;
    els.overviewTime.textContent = formatDuration(avgDuration);

    els.historyList.innerHTML = '';
    history.slice(0, 15).forEach((item) => {
      const row = document.createElement('article');
      row.className = 'history-item';
      row.innerHTML = `
        <div class="history-main">
          <h4>${escapeHtml(item.setTitle || item.setId)}</h4>
          <span class="history-date">${escapeHtml(formatDateShort(item.date))}</span>
        </div>
        <div class="history-badges">
          <span class="history-chip detail">${item.correct}D / ${item.wrong}Y / ${item.blank}B</span>
          <span class="history-chip score">%${item.percent}</span>
          <span class="history-chip time">⏱️ ${formatDuration(item.durationSeconds)}</span>
        </div>
      `;
      els.historyList.appendChild(row);
    });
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
