(() => {
  const STORAGE_KEY = 'simple_memo_draft_v1';
  const MAILTO_WARN_LENGTH = 1800;

  const titleInput = document.getElementById('memo-title');
  const bodyInput = document.getElementById('memo-body');
  const mailToInput = document.getElementById('mail-to');
  const mailError = document.getElementById('mail-error');
  const mailWarning = document.getElementById('mail-warning');
  const saveStatus = document.getElementById('save-status');
  const charCount = document.getElementById('char-count');
  const lineCount = document.getElementById('line-count');
  const btnSave = document.getElementById('btn-save');
  const btnMail = document.getElementById('btn-mail');
  const btnGmail = document.getElementById('btn-gmail');
  const btnCopy = document.getElementById('btn-copy');
  const btnClear = document.getElementById('btn-clear');
  const clearConfirm = document.getElementById('clear-confirm');
  const btnClearYes = document.getElementById('btn-clear-yes');
  const btnClearNo = document.getElementById('btn-clear-no');
  const toastEl = document.getElementById('toast');

  let saveTimer = null;
  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  function formatTime(date) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  function formatTimestampForFile(date) {
    const y = date.getFullYear();
    const mo = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const mi = String(date.getMinutes()).padStart(2, '0');
    return `${y}${mo}${d}-${h}${mi}`;
  }

  function updateStats() {
    const text = bodyInput.value;
    const chars = Array.from(text).length;
    const lines = text.length === 0 ? 0 : text.split(/\r\n|\r|\n/).length;
    charCount.textContent = `${chars.toLocaleString('ja-JP')} 文字`;
    lineCount.textContent = `${lines.toLocaleString('ja-JP')} 行`;
  }

  function persistDraft() {
    try {
      const payload = {
        title: titleInput.value,
        body: bodyInput.value,
        mailTo: mailToInput.value,
        updatedAt: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      saveStatus.textContent = `自動保存 ${formatTime(new Date())}`;
    } catch {
      saveStatus.textContent = '自動保存オフ';
    }
  }

  function schedulePersist() {
    saveStatus.textContent = '入力中…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistDraft, 450);
  }

  function loadDraft() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        saveStatus.textContent = '自動保存オン';
        return;
      }
      const data = JSON.parse(raw);
      if (typeof data.title === 'string') titleInput.value = data.title;
      if (typeof data.body === 'string') bodyInput.value = data.body;
      if (typeof data.mailTo === 'string') mailToInput.value = data.mailTo;
      if (data.updatedAt) {
        saveStatus.textContent = `自動保存 ${formatTime(new Date(data.updatedAt))}`;
      } else {
        saveStatus.textContent = '自動保存オン';
      }
    } catch {
      saveStatus.textContent = '自動保存オフ';
    }
  }

  function sanitizeFilename(name) {
    return name
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
  }

  function getComposedText() {
    const title = titleInput.value.trim();
    const body = bodyInput.value;
    if (title && body) {
      return `${title}\n\n${body}`;
    }
    return title || body;
  }

  function saveAsTxt() {
    const title = titleInput.value.trim();
    const body = bodyInput.value;

    if (!title && !body) {
      showToast('保存するメモを入力してください');
      bodyInput.focus();
      return;
    }

    const baseName = title ? sanitizeFilename(title) : `memo-${formatTimestampForFile(new Date())}`;
    const filename = `${baseName || 'memo'}.txt`;
    const content = getComposedText().replace(/\r\n|\r|\n/g, '\r\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`「${filename}」を保存しました`);
  }

  function isValidEmailList(value) {
    if (!value) return true;
    const parts = value.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return false;
    const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    return parts.every((addr) => pattern.test(addr));
  }

  function clearMailFeedback() {
    mailError.hidden = true;
    mailError.textContent = '';
    mailToInput.classList.remove('is-invalid');
  }

  function prepareEmailDraft() {
    clearMailFeedback();
    mailWarning.hidden = true;
    mailWarning.textContent = '';

    const recipientRaw = mailToInput.value.trim();
    const title = titleInput.value.trim();
    const body = bodyInput.value;

    if (!title && !body) {
      showToast('送信するメモを入力してください');
      bodyInput.focus();
      return null;
    }

    if (!isValidEmailList(recipientRaw)) {
      mailError.textContent = 'メールアドレスの形式を確認してください（例: example@email.com）。';
      mailError.hidden = false;
      mailToInput.classList.add('is-invalid');
      mailToInput.focus();
      return null;
    }

    const recipients = recipientRaw
      ? recipientRaw
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map(encodeURIComponent)
          .join(',')
      : '';

    const subject = title || 'メモ';
    const normalizedBody = body.replace(/\r\n|\r|\n/g, '\r\n');

    return { recipients, subject, normalizedBody };
  }

  function showLongUrlWarning(targetName) {
    mailWarning.textContent =
      `本文が長いため、${targetName}のURL文字数制限により途中で切れたり開けなかったりすることがあります。全文を送る場合は「.txt で保存」して添付するか、「コピー」をご利用ください。`;
    mailWarning.hidden = false;
  }

  function sendByEmail() {
    const draft = prepareEmailDraft();
    if (!draft) return;

    const mailtoUrl = `mailto:${draft.recipients}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.normalizedBody)}`;

    if (mailtoUrl.length > MAILTO_WARN_LENGTH) {
      showLongUrlWarning('メールアプリ');
    }

    const link = document.createElement('a');
    link.href = mailtoUrl;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();

    showToast('メールアプリを起動しています');
  }

  function openInGmail() {
    const draft = prepareEmailDraft();
    if (!draft) return;

    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${draft.recipients}&su=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.normalizedBody)}`;

    if (gmailUrl.length > MAILTO_WARN_LENGTH) {
      showLongUrlWarning('Gmail');
    }

    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
    showToast('新しいタブでGmailを開いています');
  }

  async function copyMemo() {
    const content = getComposedText();
    if (!content) {
      showToast('コピーするメモがありません');
      bodyInput.focus();
      return;
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(content);
      } else {
        const temp = document.createElement('textarea');
        temp.value = content;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      showToast('クリップボードにコピーしました');
    } catch {
      showToast('コピーできませんでした');
    }
  }

  function requestClear() {
    if (!titleInput.value && !bodyInput.value) {
      showToast('消去するメモがありません');
      return;
    }
    clearConfirm.hidden = false;
  }

  function performClear() {
    titleInput.value = '';
    bodyInput.value = '';
    clearConfirm.hidden = true;
    mailWarning.hidden = true;
    mailWarning.textContent = '';
    updateStats();
    persistDraft();
    bodyInput.focus();
    showToast('メモをクリアしました');
  }

  titleInput.addEventListener('input', () => {
    clearConfirm.hidden = true;
    schedulePersist();
  });

  bodyInput.addEventListener('input', () => {
    clearConfirm.hidden = true;
    updateStats();
    schedulePersist();
  });

  mailToInput.addEventListener('input', () => {
    clearMailFeedback();
    schedulePersist();
  });

  btnSave.addEventListener('click', saveAsTxt);
  btnMail.addEventListener('click', sendByEmail);
  btnGmail.addEventListener('click', openInGmail);
  btnCopy.addEventListener('click', copyMemo);
  btnClear.addEventListener('click', requestClear);
  btnClearYes.addEventListener('click', performClear);
  btnClearNo.addEventListener('click', () => {
    clearConfirm.hidden = true;
  });

  window.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveAsTxt();
    }
  });

  loadDraft();
  updateStats();
})();
