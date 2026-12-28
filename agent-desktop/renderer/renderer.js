const $ = (id) => document.getElementById(id);
const pairView = $('pairView');
const statusView = $('statusView');
const connDot = $('connDot');
const serverInput = $('serverInput');
const codeInput = $('codeInput');
const pairBtn = $('pairBtn');
const pairError = $('pairError');

let currentSummary = null;
let selfDeviceId = null;

function showError(message) {
  const box = pairView.hidden ? $('statusError') : pairError;
  box.textContent = message || '';
  box.hidden = !message;
}

function renderState(state) {
  if (!state) return;
  if (state.server && document.activeElement !== serverInput) serverInput.value = state.server;
  const paired = Boolean(state.paired);
  pairView.hidden = paired;
  statusView.hidden = !paired;
  connDot.classList.toggle('online', paired);
  $('dryRunBadge').hidden = !state.dryRun;
  if (!paired) return;

  $('serverLine').textContent = `সার্ভার: ${state.server}`;
  const summary = state.summary || currentSummary;
  if (summary) {
    currentSummary = summary;
    $('statTotal').textContent = summary.totalDevices ?? '–';
    $('statOnline').textContent = summary.onlineDevices ?? '–';
    $('statPrinters').textContent = summary.enabledPrinters ?? '–';

    const self = (summary.devices || []).find((d) => d.isSelf);
    selfDeviceId = self?.id || selfDeviceId;

    const deviceList = $('deviceList');
    deviceList.innerHTML = '';
    for (const d of summary.devices || []) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = `dot ${d.online ? 'on' : ''}`;
      const name = document.createElement('span');
      name.textContent = d.name + (d.isSelf ? ' (এই কম্পিউটার)' : '');
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = d.online ? 'অনলাইন' : 'অফলাইন';
      li.append(dot, name, meta);
      deviceList.appendChild(li);
    }
    if (!(summary.devices || []).length) {
      deviceList.innerHTML = '<li class="empty-note">কোনো ডিভাইস নেই</li>';
    }

    const printerList = $('printerList');
    printerList.innerHTML = '';
    const myPrinters = self?.printers || [];
    for (const pr of myPrinters) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = `dot ${pr.enabled && !pr.offline ? 'on' : ''}`;
      const name = document.createElement('span');
      name.textContent = pr.name;
      const badge = document.createElement('span');
      badge.className = pr.enabled ? 'badge-on' : 'badge-off';
      badge.textContent = pr.enabled ? 'ON' : 'OFF';
      li.append(dot, name);
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.appendChild(badge);
      li.appendChild(meta);
      printerList.appendChild(li);
    }
    if (!myPrinters.length) {
      printerList.innerHTML = '<li class="empty-note">এই কম্পিউটারে কোনো প্রিন্টার পাওয়া যাচ্ছে না</li>';
    }
  }
}

async function refresh() {
  try {
    const state = await window.agentApi.getState();
    renderState(state);
  } catch (e) {
    showError(e.message || 'স্ট্যাটাস আনা যায়নি।');
  }
}

pairBtn.addEventListener('click', async () => {
  const code = codeInput.value.trim();
  showError('');
  if (code.length < 4) {
    showError('পেয়ারিং কোড দিন। Dashboard এর ডিভাইস পেজ থেকে কোড নিন (১৫ মিনিট মেয়াদ)।');
    return;
  }
  pairBtn.disabled = true;
  pairBtn.textContent = 'যুক্ত হচ্ছে...';
  try {
    const result = await window.agentApi.pair({ code, server: serverInput.value.trim() });
    renderState({ paired: true, server: serverInput.value.trim(), summary: result.summary });
  } catch (e) {
    showError(e.message || 'যুক্ত করা যায়নি। কোডটি ঠিক আছে কিনা দেখুন।');
  } finally {
    pairBtn.disabled = false;
    pairBtn.textContent = 'যুক্ত করুন';
  }
});

codeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') pairBtn.click();
});

$('dashboardBtn').addEventListener('click', () => window.agentApi.openDashboard());
$('dashboardBtn2').addEventListener('click', () => window.agentApi.openDashboard());
$('disconnectBtn').addEventListener('click', async () => {
  await window.agentApi.disconnect();
  codeInput.value = '';
  $('jobCard').hidden = true;
  renderState({ paired: false });
});

window.agentApi.onState((state) => renderState(state));
window.agentApi.onJob(({ job, qrDataUrl }) => {
  $('jobCard').hidden = false;
  $('jobMeta').textContent = `#${job.token} · ${job.fileName} · ${job.printerName || ''} · ${job.pages} পেজ × ${job.copies} কপি`;
  $('jobQr').src = qrDataUrl || '';
});
window.agentApi.onJobDone(({ token }) => {
  setTimeout(() => {
    const meta = $('jobMeta').textContent;
    if (meta.includes(`#${token}`)) $('jobCard').hidden = true;
  }, 4000);
  refresh();
});
window.agentApi.onError((message) => showError(message));

refresh();
