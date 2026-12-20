(() => {
  'use strict';

  const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];
  const HISTORY_KEY = 'gunes_bilsem_history_v1';
  const PARENT_CODE = 'turuncupatates';
  const TOTAL_EXAM_SECONDS = 40 * 60;

  const screens = {
    home: document.getElementById('screen-home'),
    stats: document.getElementById('screen-stats'),
    exam: document.getElementById('screen-exam'),
    result: document.getElementById('screen-result')
  };

  const els = {
    tabBilsem: document.getElementById('tab-bilsem'),
    tabBooks: document.getElementById('tab-books'),
    setsList: document.getElementById('sets-list'),
    booksList: document.getElementById('books-list'),
    examSetTitle: document.getElementById('exam-set-title'),
    questionCounter: document.getElementById('question-counter'),
    questionCategory: document.getElementById('question-category'),
    btnPause: document.getElementById('btn-pause'),
    pauseIcon: document.getElementById('pause-icon'),
    pauseLabel: document.getElementById('pause-label'),
    btnQuit: document.getElementById('btn-quit'),
    timerWrapper: document.querySelector('.timer-wrapper'),
    timerBarFill: document.getElementById('timer-bar-fill'),
    timerBadge: document.getElementById('timer-badge'),
    timerSeconds: document.getElementById('timer-seconds'),
    questionDots: document.getElementById('question-dots'),
    studyBanner: document.getElementById('study-banner'),
    btnStudyResume: document.getElementById('btn-study-resume'),
    questionCard: document.getElementById('question-card'),
    questionMedia: document.getElementById('question-media'),
    questionText: document.getElementById('question-text'),
    optionsList: document.getElementById('options-list'),
    fillBox: document.getElementById('fill-box'),
    fillInput: document.getElementById('fill-input'),
    parentModal: document.getElementById('parent-modal'),
    parentForm: document.getElementById('parent-form'),
    parentCodeInput: document.getElementById('parent-code-input'),
    parentCodeError: document.getElementById('parent-code-error'),
    btnParentCancel: document.getElementById('btn-parent-cancel'),
    quitModal: document.getElementById('quit-modal'),
    btnQuitCancel: document.getElementById('btn-quit-cancel'),
    btnQuitConfirm: document.getElementById('btn-quit-confirm'),
    pauseOverlay: document.getElementById('pause-overlay'),
    btnShowQuestionPaused: document.getElementById('btn-show-question-paused'),
    btnResume: document.getElementById('btn-resume'),
    btnPrev: document.getElementById('btn-prev'),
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
    statsTabBilsem: document.getElementById('stats-tab-bilsem'),
    statsTabBooks: document.getElementById('stats-tab-books'),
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
    books: [],
    activeModule: 'bilsem',
    statsModule: 'bilsem',
    currentSet: null,
    currentIndex: 0,
    selectedOption: null,
    fillValue: '',
    answers: [], // array of number | string | null
    visited: [], // array of boolean
    totalTimeSeconds: TOTAL_EXAM_SECONDS,
    timeLeft: TOTAL_EXAM_SECONDS,
    elapsedSeconds: 0,
    timerId: null,
    isPaused: false,
    studyModeInPause: false,
    wasPausedBeforeQuit: false,
    reviewFilter: 'all', // 'all' | 'mistakes'
    pendingUnlockAction: null
  };

  // --- Navigation ---
  function showScreen(name) {
    Object.entries(screens).forEach(([key, node]) => {
      node.classList.toggle('active', key === name);
    });
    document.body.classList.toggle('exam-active', name === 'exam');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // --- Data Loading ---
  async function fetchSetCollection(indexUrl) {
    const res = await fetch(indexUrl, { cache: 'no-cache' });
    if (!res.ok) return [];
    const indexData = await res.json();
    const entries = Array.isArray(indexData) ? indexData : (indexData.sets || []);

    return Promise.all(
      entries.map(async (entry) => {
        const filePath = typeof entry === 'string' ? entry : entry.file;
        const setRes = await fetch(`./${filePath}`, { cache: 'no-cache' });
        if (!setRes.ok) throw new Error(`${filePath} okunamadı`);
        return setRes.json();
      })
    );
  }

  async function loadSets() {
    try {
      const [bilsemSets, bookSets] = await Promise.all([
        fetchSetCollection('./data/index.json'),
        fetchSetCollection('./data/books/index.json').catch(() => [])
      ]);

      state.sets = bilsemSets;
      state.books = bookSets;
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
    renderSetCards(
      els.setsList,
      state.sets,
      'Henüz deneme seti eklenmemiş.',
      'Denemeye Başla'
    );
    renderSetCards(
      els.booksList,
      state.books,
      'Henüz kitap testi eklenmemiş. İlk kitap tarandığında burada görünecek!',
      'Testi Başlat'
    );
  }

  function renderSetCards(container, list, emptyMsg, startLabel) {
    if (!list.length) {
      container.innerHTML = `<div class="loading-state">${escapeHtml(emptyMsg)}</div>`;
      return;
    }

    const history = loadHistory();
    const completedIds = new Set(history.map((item) => item.setId));
    const orderedList = [
      ...list.filter((set) => !completedIds.has(set.id)),
      ...list.filter((set) => completedIds.has(set.id))
    ];
    container.innerHTML = '';
    orderedList.forEach((set) => {
      const qCount = Array.isArray(set.questions) ? set.questions.length : 0;
      const hasLimit = set.timePerQuestion !== 0;
      const lastAttempt = history.find((item) => item.setId === set.id);
      const isCompleted = Boolean(lastAttempt);

      const card = document.createElement('article');
      card.className = 'set-card';
      card.innerHTML = `
        <div class="set-info">
          <h3>${escapeHtml(set.title || set.id)}</h3>
          <div class="set-meta">
            <span class="meta-pill">📝 ${qCount} Soru</span>
            <span class="meta-pill">${hasLimit ? '⏱️ Toplam 40 dk' : '📖 Süresiz'}</span>
            ${lastAttempt ? `<span class="meta-pill meta-done">✅ Son: ${lastAttempt.correct}/${lastAttempt.total} (%${lastAttempt.percent}) • ${formatDuration(lastAttempt.durationSeconds)}</span>` : ''}
          </div>
        </div>
        <div class="set-card-actions">
          ${isCompleted
            ? `<button type="button" class="btn btn-primary btn-lg btn-view-result">📊 Sonucu İncele</button>
               <button type="button" class="btn btn-outline btn-sm btn-retry-locked">🔒 Tekrar Çöz</button>`
            : `<button type="button" class="btn btn-primary btn-lg btn-start-set">${startLabel}</button>`
          }
        </div>
      `;

      if (isCompleted) {
        card.querySelector('.btn-view-result').addEventListener('click', () => openSavedResult(set, lastAttempt));
        card.querySelector('.btn-retry-locked').addEventListener('click', () => tryStartSet(set));
      } else {
        card.querySelector('.btn-start-set').addEventListener('click', () => tryStartSet(set));
      }
      container.appendChild(card);
    });
  }

  function tryStartSet(set) {
    if (!set) return;
    const history = loadHistory();
    const alreadyDone = history.some((item) => item.setId === set.id);
    if (alreadyDone) {
      openParentModal(() => startExam(set));
    } else {
      startExam(set);
    }
  }

  function openParentModal(onUnlock) {
    state.pendingUnlockAction = onUnlock;
    els.parentCodeInput.value = '';
    els.parentCodeError.classList.add('hidden');
    els.parentModal.classList.remove('hidden');
    window.setTimeout(() => els.parentCodeInput.focus(), 50);
  }

  function closeParentModal() {
    state.pendingUnlockAction = null;
    els.parentModal.classList.add('hidden');
  }

  // --- Exam Flow ---
  function startExam(set) {
    if (!set.questions || !set.questions.length) return;
    stopTimer();

    const total = set.questions.length;
    state.currentSet = set;
    state.currentIndex = 0;
    state.selectedOption = null;
    state.fillValue = '';
    state.answers = new Array(total).fill(null);
    state.visited = new Array(total).fill(false);
    state.totalTimeSeconds = set.timePerQuestion === 0 ? 0 : TOTAL_EXAM_SECONDS;
    state.timeLeft = state.totalTimeSeconds;
    state.elapsedSeconds = 0;
    state.isPaused = false;
    state.studyModeInPause = false;
    updatePauseUI();

    if (els.timerWrapper) {
      els.timerWrapper.classList.toggle('hidden', state.totalTimeSeconds === 0);
    }

    els.examSetTitle.textContent = set.title || set.id;
    showScreen('exam');
    startTimer();
    renderQuestion();
  }

  function getQuestionOptions(q) {
    if (q.type === 'tf' && (!q.options || !q.options.length)) {
      return ['Doğru', 'Yanlış'];
    }
    return q.options || [];
  }

  function renderQuestionDots() {
    if (!els.questionDots || !state.currentSet) return;
    const questions = state.currentSet.questions;
    els.questionDots.innerHTML = '';

    questions.forEach((q, idx) => {
      const ans = state.answers[idx];
      const isBlank = isAnswerBlank(q, ans);
      let statusClass = 'dot-unvisited';
      if (!isBlank) {
        statusClass = 'dot-answered';
      } else if (state.visited[idx]) {
        statusClass = 'dot-blank';
      }

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `q-dot ${statusClass}${idx === state.currentIndex ? ' dot-current' : ''}`;
      dot.textContent = String(idx + 1);
      dot.title = `Soru ${idx + 1}`;
      dot.addEventListener('click', () => goToQuestion(idx));
      els.questionDots.appendChild(dot);
    });
  }

  function goToQuestion(idx) {
    if (!state.currentSet) return;
    if (idx < 0 || idx >= state.currentSet.questions.length) return;
    state.currentIndex = idx;
    renderQuestion();
  }

  function renderQuestion() {
    const q = state.currentSet.questions[state.currentIndex];
    const total = state.currentSet.questions.length;
    const isTextFill = q.type === 'fill' && (!q.options || !q.options.length);

    state.visited[state.currentIndex] = true;
    const savedAns = state.answers[state.currentIndex];
    state.selectedOption = !isTextFill && typeof savedAns === 'number' ? savedAns : null;
    state.fillValue = isTextFill && typeof savedAns === 'string' ? savedAns : '';

    els.questionCounter.textContent = `Soru ${state.currentIndex + 1} / ${total}`;
    els.questionCategory.textContent = q.category || 'Genel';
    els.questionText.textContent = q.question || '';

    renderMedia(els.questionMedia, q.image);

    els.optionsList.innerHTML = '';
    if (isTextFill) {
      els.optionsList.classList.add('hidden');
      els.fillBox.classList.remove('hidden');
      els.fillInput.value = state.fillValue;
      els.selectionHint.textContent = 'İstersen boş bırakıp sonraki soruya geçebilirsin.';
      if (!state.isPaused) window.setTimeout(() => els.fillInput.focus(), 50);
    } else {
      els.fillBox.classList.add('hidden');
      els.optionsList.classList.remove('hidden');
      const opts = getQuestionOptions(q);
      opts.forEach((optText, idx) => {
        const isSelected = state.selectedOption === idx;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `option-btn${isSelected ? ' selected' : ''}`;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(isSelected));
        btn.innerHTML = `
          <span class="option-letter">${OPTION_LETTERS[idx] || idx + 1}</span>
          <span class="option-text">${escapeHtml(String(optText))}</span>
        `;
        btn.addEventListener('click', () => selectOption(idx));
        els.optionsList.appendChild(btn);
      });
      els.selectionHint.textContent = state.selectedOption !== null
        ? 'Seçimin kaydedildi. İstersen başka soruya geçebilirsin.'
        : 'İstersen boş bırakıp sonraki soruya geçebilirsin.';
    }

    if (els.btnPrev) {
      els.btnPrev.disabled = state.currentIndex === 0;
    }

    const isLast = state.currentIndex === total - 1;
    els.btnNext.textContent = isLast ? 'Denemeyi Bitir ✓' : 'Sonraki Soru →';
    els.btnNext.disabled = false;

    renderQuestionDots();
  }

  function selectOption(idx) {
    if (state.isPaused) return;
    // Clicking the already selected option clears it (marks as blank)
    const nextVal = state.selectedOption === idx ? null : idx;
    state.selectedOption = nextVal;
    state.answers[state.currentIndex] = nextVal;

    const buttons = els.optionsList.querySelectorAll('.option-btn');
    buttons.forEach((btn, i) => {
      const isSelected = i === nextVal;
      btn.classList.toggle('selected', isSelected);
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });

    els.selectionHint.textContent = nextVal !== null
      ? 'Seçimin kaydedildi. İstersen sonraki soruya geçebilirsin.'
      : 'Soru boş bırakıldı. İstersen sonraki soruya geçebilirsin.';
    renderQuestionDots();
  }

  // --- Timer ---
  function startTimer() {
    stopTimer();
    if (state.totalTimeSeconds === 0) {
      state.timerId = window.setInterval(() => {
        if (!state.isPaused) state.elapsedSeconds += 1;
      }, 1000);
      return;
    }

    updateTimerUI();

    state.timerId = window.setInterval(() => {
      if (state.isPaused) return;
      state.timeLeft -= 1;
      state.elapsedSeconds += 1;
      updateTimerUI();

      if (state.timeLeft <= 0) {
        finishExam();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerId !== null) {
      window.clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function formatClock(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function updateTimerUI() {
    const t = Math.max(0, state.timeLeft);
    const ratio = state.totalTimeSeconds > 0 ? (t / state.totalTimeSeconds) * 100 : 0;

    let colorClass = 'state-green';
    if (t <= 420) {
      colorClass = 'state-red';
    } else if (t <= 1200) {
      colorClass = 'state-yellow';
    }

    els.timerSeconds.textContent = formatClock(t);
    els.timerBarFill.style.width = `${ratio}%`;
    els.timerBarFill.className = `timer-bar-fill ${colorClass}`;
    els.timerBadge.className = `timer-badge ${colorClass}`;
  }

  function togglePause(forceState) {
    const nextPaused = typeof forceState === 'boolean' ? forceState : !state.isPaused;
    state.isPaused = nextPaused;
    if (!nextPaused) {
      state.studyModeInPause = false;
    }
    updatePauseUI();
  }

  function updatePauseUI() {
    els.btnPause.setAttribute('aria-pressed', String(state.isPaused));
    els.pauseIcon.textContent = state.isPaused ? '▶' : '⏸';
    els.pauseLabel.textContent = state.isPaused ? 'Devam Et' : 'Duraklat';
    els.pauseOverlay.classList.toggle('hidden', !(state.isPaused && !state.studyModeInPause));
    if (els.studyBanner) {
      els.studyBanner.classList.toggle('hidden', !(state.isPaused && state.studyModeInPause));
    }
    if (els.questionCard) {
      els.questionCard.classList.toggle('is-locked', state.isPaused && state.studyModeInPause);
    }
  }

  function normalizeText(val) {
    return String(val || '').trim().toLocaleLowerCase('tr-TR');
  }

  function isAnswerBlank(q, ans) {
    if (ans === null || ans === undefined) return true;
    if (typeof ans === 'string') return ans.trim() === '';
    return false;
  }

  function isQuestionCorrect(q, ans) {
    if (isAnswerBlank(q, ans)) return false;
    if (q.type === 'fill' && (!q.options || !q.options.length)) {
      const userNorm = normalizeText(ans);
      if (Array.isArray(q.acceptedAnswers)) {
        return q.acceptedAnswers.some((a) => normalizeText(a) === userNorm);
      }
      return userNorm === normalizeText(q.answerText);
    }
    return ans === q.answerIndex;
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
      if (isAnswerBlank(q, ans)) {
        blank += 1;
      } else if (isQuestionCorrect(q, ans)) {
        correct += 1;
        categoryStats[cat].correct += 1;
      } else {
        wrong += 1;
      }
    });

    const total = questions.length;
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
    const duration = state.elapsedSeconds;

    const entry = {
      setId: state.currentSet.id,
      setTitle: state.currentSet.title || state.currentSet.id,
      module: getSetModule(state.currentSet),
      date: new Date().toISOString(),
      total,
      correct,
      wrong,
      blank,
      percent,
      durationSeconds: duration,
      categoryStats,
      answers: [...state.answers]
    };

    saveHistoryEntry(entry);
    renderSetsList();
    renderStats();
    displayResult(state.currentSet, entry, true);
  }

  function openSavedResult(set, entry) {
    if (!set || !entry) return;
    state.currentSet = set;
    state.answers = Array.isArray(entry.answers) ? [...entry.answers] : [];
    displayResult(set, entry, false);
  }

  function displayResult(set, entry, withConfetti) {
    const total = Number(entry.total) || set.questions.length;
    const duration = Number(entry.durationSeconds) || 0;
    const avgPerQ = total > 0 ? Math.round(duration / total) : 0;

    els.statCorrect.textContent = String(entry.correct);
    els.statWrong.textContent = String(entry.wrong);
    els.statBlank.textContent = String(entry.blank);
    els.statPercent.textContent = `%${entry.percent}`;
    els.statDuration.textContent = formatDuration(duration);
    els.statAvgTime.textContent = `${avgPerQ} sn`;
    els.resultSubtitle.textContent = `${set.title || set.id} • ${formatDateShort(entry.date)} (${total} soru).`;

    state.reviewFilter = 'all';
    updateFilterUI();

    if (Array.isArray(entry.answers) && entry.answers.length) {
      renderReviewList();
    } else {
      els.reviewList.innerHTML = `
        <div class="loading-state">
          Bu deneme önceki sürümde tamamlandığı için soru bazlı cevap kaydı saklanmamış. Yeni çözeceğin tüm denemelerde her sorunun cevabı burada görünecek!
        </div>
      `;
    }

    showScreen('result');
    if (withConfetti) launchConfetti();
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
        return !isQuestionCorrect(q, userAns);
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
      const isBlank = isAnswerBlank(q, userAns);
      const isCorrect = !isBlank && isQuestionCorrect(q, userAns);
      const isTextFill = q.type === 'fill' && (!q.options || !q.options.length);
      const opts = getQuestionOptions(q);

      const statusClass = isCorrect ? 'correct' : (isBlank ? 'blank' : 'wrong');
      const statusText = isCorrect ? 'Doğru' : (isBlank ? 'Boş' : 'Yanlış');

      const userLabel = isBlank
        ? 'Boş bırakıldı'
        : (isTextFill ? String(userAns) : `${OPTION_LETTERS[userAns]}) ${opts[userAns]}`);
      const correctLabel = isTextFill
        ? String(q.answerText || '')
        : `${OPTION_LETTERS[q.answerIndex]}) ${opts[q.answerIndex]}`;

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

  function getSetModule(set) {
    if (set && state.books.some((b) => b.id === set.id)) return 'books';
    return 'bilsem';
  }

  function getEntryModule(item) {
    if (item && (item.module === 'books' || item.module === 'bilsem')) return item.module;
    if (item && String(item.setId || '').startsWith('book-')) return 'books';
    return 'bilsem';
  }

  function renderStats() {
    const allHistory = loadHistory();
    if (els.statsBadgeCount) {
      els.statsBadgeCount.textContent = String(allHistory.length);
    }

    const history = allHistory.filter((item) => getEntryModule(item) === state.statsModule);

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
  function switchModule(mod) {
    state.activeModule = mod;
    const isBilsem = mod === 'bilsem';
    els.tabBilsem.classList.toggle('active', isBilsem);
    els.tabBilsem.setAttribute('aria-selected', String(isBilsem));
    els.tabBooks.classList.toggle('active', !isBilsem);
    els.tabBooks.setAttribute('aria-selected', String(!isBilsem));
    els.setsList.classList.toggle('hidden', !isBilsem);
    els.booksList.classList.toggle('hidden', isBilsem);
  }

  if (els.tabBilsem) els.tabBilsem.addEventListener('click', () => switchModule('bilsem'));
  if (els.tabBooks) els.tabBooks.addEventListener('click', () => switchModule('books'));

  if (els.fillInput) {
    els.fillInput.addEventListener('input', () => {
      state.fillValue = els.fillInput.value;
      const trimmed = state.fillValue.trim();
      state.answers[state.currentIndex] = trimmed ? trimmed : null;
      els.selectionHint.textContent = trimmed
        ? 'Cevabın kaydedildi. İstersen sonraki soruya geçebilirsin.'
        : 'İstersen boş bırakıp sonraki soruya geçebilirsin.';
      renderQuestionDots();
    });
  }

  if (els.parentForm) {
    els.parentForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (els.parentCodeInput.value.trim() === PARENT_CODE) {
        const action = state.pendingUnlockAction;
        closeParentModal();
        if (typeof action === 'function') action();
      } else {
        els.parentCodeError.classList.remove('hidden');
        els.parentCodeInput.select();
      }
    });
  }

  if (els.btnParentCancel) {
    els.btnParentCancel.addEventListener('click', closeParentModal);
  }

  if (els.btnPrev) {
    els.btnPrev.addEventListener('click', () => {
      if (state.currentIndex > 0) {
        goToQuestion(state.currentIndex - 1);
      }
    });
  }

  els.btnNext.addEventListener('click', () => {
    if (!state.currentSet) return;
    if (state.currentIndex + 1 < state.currentSet.questions.length) {
      goToQuestion(state.currentIndex + 1);
    } else {
      finishExam();
    }
  });

  els.btnPause.addEventListener('click', () => togglePause());
  els.btnResume.addEventListener('click', () => togglePause(false));

  if (els.btnShowQuestionPaused) {
    els.btnShowQuestionPaused.addEventListener('click', () => {
      state.studyModeInPause = true;
      updatePauseUI();
    });
  }

  if (els.btnStudyResume) {
    els.btnStudyResume.addEventListener('click', () => togglePause(false));
  }

  els.btnQuit.addEventListener('click', () => {
    state.wasPausedBeforeQuit = state.isPaused;
    if (!state.isPaused) {
      state.isPaused = true;
      updatePauseUI();
    }
    els.quitModal.classList.remove('hidden');
  });

  if (els.btnQuitCancel) {
    els.btnQuitCancel.addEventListener('click', () => {
      els.quitModal.classList.add('hidden');
      if (!state.wasPausedBeforeQuit) {
        state.isPaused = false;
        updatePauseUI();
      }
    });
  }

  if (els.btnQuitConfirm) {
    els.btnQuitConfirm.addEventListener('click', () => {
      els.quitModal.classList.add('hidden');
      stopTimer();
      showScreen('home');
    });
  }

  els.btnHome.addEventListener('click', () => showScreen('home'));
  els.btnRetry.addEventListener('click', () => {
    if (state.currentSet) tryStartSet(state.currentSet);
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
      switchStatsModule(state.activeModule);
      showScreen('stats');
    });
  }

  function switchStatsModule(mod) {
    state.statsModule = mod;
    const isBilsem = mod === 'bilsem';
    if (els.statsTabBilsem) {
      els.statsTabBilsem.classList.toggle('active', isBilsem);
      els.statsTabBilsem.setAttribute('aria-selected', String(isBilsem));
    }
    if (els.statsTabBooks) {
      els.statsTabBooks.classList.toggle('active', !isBilsem);
      els.statsTabBooks.setAttribute('aria-selected', String(!isBilsem));
    }
    renderStats();
  }

  if (els.statsTabBilsem) els.statsTabBilsem.addEventListener('click', () => switchStatsModule('bilsem'));
  if (els.statsTabBooks) els.statsTabBooks.addEventListener('click', () => switchStatsModule('books'));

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

  // --- Prevent accidental pull-to-refresh / reload during active exam ---
  let touchStartY = 0;
  document.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!screens.exam.classList.contains('active')) return;
    if (window.scrollY <= 0 && e.touches && e.touches.length === 1) {
      const currentY = e.touches[0].clientY;
      if (currentY > touchStartY + 8) {
        e.preventDefault();
      }
    }
  }, { passive: false });

  window.addEventListener('beforeunload', (e) => {
    if (screens.exam.classList.contains('active')) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // --- Service Worker ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
    });
  }

  // Init
  loadSets();
})();
