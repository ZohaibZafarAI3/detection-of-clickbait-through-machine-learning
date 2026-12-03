document.addEventListener('DOMContentLoaded', () => {

  // --- Navigation Tabs ---
  const tabBtns = document.querySelectorAll('.tab-btn[data-tab]');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');

      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));

      btn.classList.add('active');
      document.getElementById(`tab-${targetTab}`)?.classList.add('active');
    });
  });

  // --- Password Eye Toggle Listener ---
  document.querySelectorAll('.toggle-password-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-target');
      const input = document.getElementById(targetId);
      const icon = btn.querySelector('i');
      if (!input || !icon) return;

      if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fa-solid fa-eye';
      } else {
        input.type = 'password';
        icon.className = 'fa-solid fa-eye-slash';
      }
    });
  });

  // --- Auth State & Landing Screen ---
  const authScreen = document.getElementById('auth-screen');
  const mainApp = document.getElementById('main-app');
  const appNavTabs = document.getElementById('app-nav-tabs');
  const userNav = document.getElementById('user-nav');

  const tabAuthLogin = document.getElementById('tab-auth-login');
  const tabAuthRegister = document.getElementById('tab-auth-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const authAlert = document.getElementById('auth-alert');

  checkCurrentUser();

  tabAuthLogin?.addEventListener('click', () => {
    tabAuthLogin.classList.add('active');
    tabAuthRegister.classList.remove('active');
    loginForm.style.display = 'block';
    registerForm.style.display = 'none';
    hideAuthAlert();
  });

  tabAuthRegister?.addEventListener('click', () => {
    tabAuthRegister.classList.add('active');
    tabAuthLogin.classList.remove('active');
    registerForm.style.display = 'block';
    loginForm.style.display = 'none';
    hideAuthAlert();
  });

  function showAuthAlert(msg, isError = true) {
    authAlert.textContent = msg;
    authAlert.className = `alert-message ${isError ? 'error' : 'success'}`;
  }

  function hideAuthAlert() {
    authAlert.className = 'alert-message';
    authAlert.textContent = '';
  }

  async function checkCurrentUser() {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      if (data.authenticated) {
        renderLoggedInUser(data.user);
      } else {
        renderLoggedOutState();
      }
    } catch (e) {
      renderLoggedOutState();
    }
  }

  function renderLoggedInUser(user) {
    authScreen.style.display = 'none';
    mainApp.style.display = 'block';
    appNavTabs.style.display = 'flex';

    const initial = (user.name || 'U').charAt(0).toUpperCase();

    userNav.innerHTML = `
      <div style="position: relative;">
        <button class="user-avatar-btn" id="user-avatar-btn" title="View Profile (${user.name})">
          <span>${initial}</span>
        </button>

        <div class="profile-dropdown-card" id="profile-dropdown-card">
          <div style="text-align: center;">
            <div class="profile-avatar-large">
              <span>${initial}</span>
            </div>
            <div style="font-weight: 700; font-size: 1.05rem; color: var(--text-primary); margin-bottom: 0.2rem;">${user.name}</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.75rem;">${user.email}</div>
            <div style="font-size: 0.75rem; color: var(--accent-cyan); font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 1rem;">
              <i class="fa-solid fa-circle-check"></i> Active Member
            </div>
            <button class="btn-secondary" id="logout-btn" style="width: 100%; justify-content: center; padding: 0.5rem; font-size: 0.85rem;">
              <i class="fa-solid fa-right-from-bracket"></i> Sign Out
            </button>
          </div>
        </div>
      </div>
    `;

    const avatarBtn = document.getElementById('user-avatar-btn');
    const dropdownCard = document.getElementById('profile-dropdown-card');

    avatarBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdownCard?.classList.toggle('active');
    });

    document.addEventListener('click', (e) => {
      if (!dropdownCard?.contains(e.target) && !avatarBtn?.contains(e.target)) {
        dropdownCard?.classList.remove('active');
      }
    });

    document.getElementById('logout-btn')?.addEventListener('click', handleLogout);
  }

  function renderLoggedOutState() {
    authScreen.style.display = 'flex';
    mainApp.style.display = 'none';
    appNavTabs.style.display = 'none';
    userNav.innerHTML = '';
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    renderLoggedOutState();
  }

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (data.success) {
        showAuthAlert('Login successful! Redirecting...', false);
        setTimeout(() => {
          hideAuthAlert();
          renderLoggedInUser(data.user);
        }, 400);
      } else {
        showAuthAlert(data.message, true);
      }
    } catch (err) {
      showAuthAlert('Network error. Please try again.', true);
    }
  });

  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const email = document.getElementById('reg-email').value.trim();
    const password = document.getElementById('reg-password').value;
    const confirm_password = document.getElementById('reg-confirm-password').value;

    if (!/^[A-Za-z\s]+$/.test(name)) {
      showAuthAlert("Name can only contain alphabetic letters and spaces.", true);
      return;
    }

    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
      showAuthAlert("Please enter a valid email address (e.g. user@example.com).", true);
      return;
    }

    if (password.length < 6 || !/[A-Za-z]/.test(password) || !/[0-9!@#$%^&*]/.test(password)) {
      showAuthAlert("Password must be at least 6 characters long and contain both letters and numbers/symbols.", true);
      return;
    }

    if (password !== confirm_password) {
      showAuthAlert("Passwords do not match.", true);
      return;
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, confirm_password })
      });
      const data = await res.json();
      if (data.success) {
        showAuthAlert('Account created successfully! Redirecting...', false);
        setTimeout(() => {
          hideAuthAlert();
          renderLoggedInUser(data.user);
        }, 400);
      } else {
        showAuthAlert(data.message, true);
      }
    } catch (err) {
      showAuthAlert('Network error. Please try again.', true);
    }
  });

  // --- Headline Detector & Phase 2 URL Mode Switcher ---
  const modeTextBtn = document.getElementById('mode-text-btn');
  const modeUrlBtn = document.getElementById('mode-url-btn');
  const textInputBox = document.getElementById('text-input-box');
  const urlInputBox = document.getElementById('url-input-box');

  modeTextBtn?.addEventListener('click', () => {
    modeTextBtn.classList.add('active');
    modeUrlBtn.classList.remove('active');
    textInputBox.style.display = 'block';
    urlInputBox.style.display = 'none';
  });

  modeUrlBtn?.addEventListener('click', () => {
    modeUrlBtn.classList.add('active');
    modeTextBtn.classList.remove('active');
    urlInputBox.style.display = 'block';
    textInputBox.style.display = 'none';
  });

  const headlineInput = document.getElementById('headline-input');
  const analyzeBtn = document.getElementById('analyze-btn');
  const charCount = document.getElementById('char-count');
  const resultContainer = document.getElementById('result-container');
  const resultPlaceholder = document.getElementById('result-placeholder');
  const sampleChips = document.querySelectorAll('.sample-chip');

  headlineInput?.addEventListener('input', () => {
    charCount.textContent = `${headlineInput.value.length} characters`;
  });

  sampleChips.forEach(chip => {
    chip.addEventListener('click', () => {
      headlineInput.value = chip.textContent;
      charCount.textContent = `${chip.textContent.length} characters`;
    });
  });

  // --- Theme Switcher (Dark / Light Theme) ---
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const themeBtnIcon = document.getElementById('theme-btn-icon');

  function applyTheme(theme) {
    if (theme === 'light') {
      document.body.classList.add('light-theme');
      if (themeBtnIcon) themeBtnIcon.className = 'fa-solid fa-sun';
    } else {
      document.body.classList.remove('light-theme');
      if (themeBtnIcon) themeBtnIcon.className = 'fa-solid fa-moon';
    }
  }

  const savedTheme = localStorage.getItem('app-theme') || 'dark';
  applyTheme(savedTheme);

  themeToggleBtn?.addEventListener('click', () => {
    const isLight = document.body.classList.contains('light-theme');
    const newTheme = isLight ? 'dark' : 'light';
    applyTheme(newTheme);
    localStorage.setItem('app-theme', newTheme);
  });

  // --- Headline Analysis Request ---
  analyzeBtn?.addEventListener('click', async () => {
    const text = headlineInput.value.trim();

    if (!text) {
      alert('Please enter headline text before analyzing.');
      return;
    }

    if (/^(http:\/\/|https:\/\/|www\.)/i.test(text)) {
      alert('Phase 1 only accepts headline text. URL analysis is scheduled for Phase 2.');
      return;
    }

    analyzeBtn.disabled = true;
    analyzeBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...`;

    try {
      const res = await fetch('/api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headline: text })
      });
      const data = await res.json();
      if (data.success) {
        renderPredictionResult(data.result);
      } else {
        alert(data.message);
      }
    } catch (err) {
      alert('Failed to process prediction. Please try again.');
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.innerHTML = `<i class="fa-solid fa-magnifying-glass-chart"></i> Analyze Headline`;
    }
  });

  function renderPredictionResult(res) {
    resultPlaceholder.style.display = 'none';
    resultContainer.style.display = 'block';

    const isClickbait = res.prediction === 'Clickbait';
    document.getElementById('res-headline-preview').textContent = `"${res.headline || ''}"`;

    const badge = document.getElementById('res-badge');
    badge.textContent = res.prediction;
    badge.className = `badge ${isClickbait ? 'clickbait' : 'non-clickbait'}`;

    let rawCb = res.prob_clickbait !== undefined ? res.prob_clickbait : (isClickbait ? res.confidence : (100 - res.confidence));
    if (rawCb <= 1.0 && rawCb >= 0) {
      rawCb = rawCb * 100;
    }
    const cbVal = Math.min(100, Math.max(0, parseFloat(rawCb) || 0));
    const nonCbVal = Math.min(100, Math.max(0, 100 - cbVal));

    const probCb = cbVal.toFixed(2);
    const probNonCb = nonCbVal.toFixed(2);

    document.getElementById('res-prob-cb-text').textContent = `${probCb}%`;
    document.getElementById('res-prob-non-cb-text').textContent = `${probNonCb}%`;

    const probCbBar = document.getElementById('res-prob-cb-bar');
    const probNonCbBar = document.getElementById('res-prob-non-cb-bar');

    setTimeout(() => {
      probCbBar.style.width = `${probCb}%`;
      probNonCbBar.style.width = `${probNonCb}%`;
    }, 50);

    // Reasons List
    const reasonsContainer = document.getElementById('res-reasons-container');
    const reasonsList = document.getElementById('res-reasons-list');
    reasonsList.innerHTML = '';

    const reasons = res.reasons || [];
    if (reasons.length > 0 && reasonsContainer) {
      reasonsContainer.style.display = 'block';
      reasons.forEach(r => {
        const li = document.createElement('li');
        li.innerHTML = `<i class="fa-solid fa-angle-right" style="color: var(--accent-cyan); margin-top: 0.15rem;"></i> <span>${r}</span>`;
        reasonsList.appendChild(li);
      });
    } else if (reasonsContainer) {
      reasonsContainer.style.display = 'none';
    }

    // XAI Words (Top 6)
    const xaiBox = document.getElementById('res-xai-words');
    xaiBox.innerHTML = '';
    const wordsToDisplay = (res.top_words || []).slice(0, 6);

    if (wordsToDisplay.length > 0) {
      wordsToDisplay.forEach(w => {
        const span = document.createElement('span');
        const isCb = w.impact === 'Clickbait';
        span.className = `xai-chip ${isCb ? 'clickbait' : 'non-clickbait'}`;
        span.innerHTML = `${w.word} <small style="opacity:0.8;">(${isCb ? '+' : '-'}${w.weight})</small>`;
        xaiBox.appendChild(span);
      });
    } else {
      xaiBox.innerHTML = `<span style="font-size: 0.85rem; color: var(--text-muted);">No distinct high-weight words found.</span>`;
    }

    // Linguistic Signals
    const lingBox = document.getElementById('linguistic-box');
    const lf = res.linguistic_features || {};
    lingBox.innerHTML = `
      <div style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; margin-bottom: 0.4rem;">Linguistic Signals:</div>
      <div style="display: flex; gap: 0.5rem; flex-wrap: wrap; font-size: 0.8rem;">
        ${lf.sensational_words?.length ? `<span style="color: #ff9500;"><i class="fa-solid fa-bolt"></i> Sensational Terms: ${lf.sensational_words.join(', ')}</span>` : ''}
        ${lf.hyperbolic_expressions?.length ? `<span style="color: #ff3b30;"><i class="fa-solid fa-fire"></i> Hyperbolic Expression</span>` : ''}
        ${lf.has_exclamation ? `<span style="color: var(--accent-cyan);"><i class="fa-solid fa-exclamation"></i> Exclamation Signal</span>` : ''}
        ${!lf.sensational_words?.length && !lf.hyperbolic_expressions?.length && !lf.has_exclamation ? `<span style="color: var(--text-muted);">Standard news headline syntax</span>` : ''}
      </div>
    `;
  }

});
