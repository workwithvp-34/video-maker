let state = {
  audioFolder: null,
  audioFiles: [],
  introVideo: null,
  mainVideo: null,
  outroVideo: null,
  outputFile: null
};

// Elements
const btnAudio = document.getElementById('btn-audio');
const btnIntro = document.getElementById('btn-intro');
const btnMain = document.getElementById('btn-main');
const btnOutro = document.getElementById('btn-outro');
const btnOutput = document.getElementById('btn-output');
const btnGenerate = document.getElementById('btn-generate');
const btnCloseOverlay = document.getElementById('btn-close-overlay');

const labelAudio = document.getElementById('label-audio');
const labelIntro = document.getElementById('label-intro');
const labelMain = document.getElementById('label-main');
const labelOutro = document.getElementById('label-outro');
const labelOutput = document.getElementById('label-output');

const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressMessage = document.getElementById('progress-message');
const overlay = document.getElementById('status-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMessage = document.getElementById('overlay-message');

function checkReady() {
  btnGenerate.disabled = !(state.audioFolder && state.mainVideo && state.outputFile);
}

btnAudio.addEventListener('click', async () => {
  const result = await window.electronAPI.selectAudioFolder();
  if (result) {
    state.audioFolder = result.folder;
    state.audioFiles = result.files;
    labelAudio.textContent = `${result.folder} (${result.files.length} songs)`;
    checkReady();
  }
});

btnIntro.addEventListener('click', async () => {
  const file = await window.electronAPI.selectVideoFile();
  if (file) {
    state.introVideo = file;
    labelIntro.textContent = file.split(/[\\/]/).pop();
  }
});

btnMain.addEventListener('click', async () => {
  const file = await window.electronAPI.selectVideoFile();
  if (file) {
    state.mainVideo = file;
    labelMain.textContent = file.split(/[\\/]/).pop();
    checkReady();
  }
});

btnOutro.addEventListener('click', async () => {
  const file = await window.electronAPI.selectVideoFile();
  if (file) {
    state.outroVideo = file;
    labelOutro.textContent = file.split(/[\\/]/).pop();
  }
});

btnOutput.addEventListener('click', async () => {
  const file = await window.electronAPI.selectOutputFile();
  if (file) {
    state.outputFile = file;
    labelOutput.textContent = file;
    checkReady();
  }
});

btnGenerate.addEventListener('click', async () => {
  progressContainer.style.display = 'block';
  btnGenerate.disabled = true;

  window.electronAPI.onProgress((data) => {
    progressBar.style.width = `${data.percent}%`;
    progressMessage.textContent = data.message;
  });

  const result = await window.electronAPI.processVideos(state);

  progressContainer.style.display = 'none';
  btnGenerate.disabled = false;

  overlay.style.display = 'flex';
  if (result.success) {
    overlayTitle.textContent = 'Success!';
    overlayMessage.textContent = `Video generated at: ${result.outputFile}`;
  } else {
    overlayTitle.textContent = 'Error';
    overlayMessage.textContent = result.error;
  }
  btnCloseOverlay.style.display = 'block';
});

btnCloseOverlay.addEventListener('click', () => {
  overlay.style.display = 'none';
  btnCloseOverlay.style.display = 'none';
});
