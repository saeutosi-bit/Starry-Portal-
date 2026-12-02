const codeForm = document.querySelector('#code-form');
const codeInput = document.querySelector('#portal-code');
const codeFeedback = document.querySelector('#code-feedback');
const portalMessage = document.querySelector('#portal-message');
const portalVideo = document.querySelector('#portal-video');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const VIDEO_SRC = 'shard-of-epicentre.mp4';
let videoRevealAt = 0;
let videoRevealTimer;
let portalCloseTimer;

function showVideo() {
  if (!portalVideo.getAttribute('src')) {
    portalVideo.setAttribute('src', VIDEO_SRC);
    portalVideo.load();
  }
  if (portalVideo.hidden || portalVideo.ended) portalVideo.currentTime = 0;
  portalVideo.hidden = false;
  portalVideo.play().catch(() => {
    if (portalVideo.hidden) return;
    codeForm.dataset.state = 'error';
    codeFeedback.textContent = 'Playback did not start. Activate the code again.';
  });
}

function closePortal() {
  window.clearTimeout(videoRevealTimer);
  window.clearTimeout(portalCloseTimer);
  document.body.classList.remove('portal-unlocked');
  portalMessage.hidden = true;
  portalVideo.pause();
  portalVideo.removeAttribute('src');
  portalVideo.load();
  portalVideo.hidden = true;
  delete codeForm.dataset.state;
  codeInput.removeAttribute('aria-invalid');
  codeFeedback.textContent = '';
}

function rejectCode(message) {
  codeForm.dataset.state = 'error';
  codeInput.setAttribute('aria-invalid', 'true');
  codeFeedback.textContent = message;
  codeInput.focus();
}

codeForm.noValidate = true;
codeForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const code = codeInput.value.trim().toLowerCase();

  if (!code) {
    rejectCode('Enter an access code.');
    return;
  }

  const showsVideo = code === 'shic03';
  if (!showsVideo && code !== 'decamber') {
    rejectCode('Code not recognized.');
    return;
  }

  const motionEnabled = !reducedMotion.matches && document.documentElement.dataset.effects !== 'reduced';
  if (!document.body.classList.contains('portal-unlocked') && motionEnabled) {
    videoRevealAt = performance.now() + 830;
  }
  document.body.classList.add('portal-unlocked');
  window.clearTimeout(portalCloseTimer);
  portalCloseTimer = window.setTimeout(closePortal, 8000);
  portalMessage.hidden = showsVideo;
  window.clearTimeout(videoRevealTimer);
  if (showsVideo) {
    const remaining = videoRevealAt - performance.now();
    if (motionEnabled && remaining > 0) videoRevealTimer = window.setTimeout(showVideo, remaining);
    else showVideo();
  } else {
    if (!portalVideo.hidden) portalVideo.pause();
    portalVideo.hidden = true;
  }
  codeForm.dataset.state = 'success';
  codeInput.removeAttribute('aria-invalid');
  codeFeedback.textContent = showsVideo ? 'Code accepted. Shard of Epicentre is available.' : 'Code accepted. The rift is open.';
});

codeInput.addEventListener('input', () => {
  delete codeForm.dataset.state;
  codeInput.removeAttribute('aria-invalid');
  codeFeedback.textContent = '';
});
