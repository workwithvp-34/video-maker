const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const { promisify } = require('util');
const os = require('os');

const execAsync = promisify(exec);

// Keep a global reference of the window object
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 700,
    resizable: false,
    title: 'Video Maker',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#1a1a2e',
    icon: path.join(__dirname, '../assets/icon.png')
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Open DevTools in development mode
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// ========================
// IPC Handlers
// ========================

// Select folder for audio files
ipcMain.handle('select-audio-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Audio Folder',
    properties: ['openDirectory']
  });

  if (!result.canceled && result.filePaths.length > 0) {
    const folderPath = result.filePaths[0];
    const files = fs.readdirSync(folderPath);
    const audioFiles = files.filter(file => {
      const ext = path.extname(file).toLowerCase();
      return ['.mp3', '.wav'].includes(ext);
    });

    return {
      folder: folderPath,
      files: audioFiles
    };
  }
  return null;
});

// Select video files
ipcMain.handle('select-video-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Video File',
    filters: [
      { name: 'Video Files', extensions: ['mp4', 'mov', 'avi', 'mkv'] },
      { name: 'All Files', extensions: ['*'] }
    ],
    properties: ['openFile']
  });

  if (!result.canceled && result.filePaths.length > 0) {
    return result.filePaths[0];
  }
  return null;
});

// Select output file
ipcMain.handle('select-output-file', async () => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Output Video',
    defaultPath: 'output.mp4',
    filters: [
      { name: 'MP4 Video', extensions: ['mp4'] }
    ]
  });

  if (!result.canceled) {
    return result.filePath;
  }
  return null;
});

// Process videos
ipcMain.handle('process-videos', async (event, config) => {
  try {
    const { audioFolder, audioFiles, introVideo, mainVideo, outroVideo, outputFile } = config;

    // Validate inputs
    if (!audioFolder || audioFiles.length === 0) {
      throw new Error('No audio files selected');
    }
    if (!mainVideo) {
      throw new Error('Main video is required');
    }

    // Create temp directory
    const tempDir = path.join(os.tmpdir(), `video-maker-${Date.now()}`);
    fs.mkdirSync(tempDir, { recursive: true });

    // Send progress update
    const sendProgress = (percent, message) => {
      event.sender.send('progress', { percent, message });
    };

    sendProgress(0, 'Starting...');

    // Ensure main video is 1080p
    const mainVideo1080p = await ensure1080p(mainVideo, tempDir, 'main');
    sendProgress(5, 'Prepared main video');

    // Prepare intro and outro videos
    let introVideo1080p = null;
    let outroVideo1080p = null;

    if (introVideo && fs.existsSync(introVideo)) {
      introVideo1080p = await ensure1080p(introVideo, tempDir, 'intro');
    }
    sendProgress(10, 'Prepared intro video');

    if (outroVideo && fs.existsSync(outroVideo)) {
      outroVideo1080p = await ensure1080p(outroVideo, tempDir, 'outro');
    }
    sendProgress(15, 'Prepared outro video');

    // Process each audio file with main video
    const songVideos = [];
    const totalSongs = audioFiles.length;

    for (let i = 0; i < totalSongs; i++) {
      const audioFile = audioFiles[i];
      const audioPath = path.join(audioFolder, audioFile);
      const outputName = `song_${i}`;

      sendProgress(
        15 + (i / totalSongs) * 60,
        `Processing: ${audioFile} (${i + 1}/${totalSongs})`
      );

      const songVideo = await combineAudioWithVideo(
        audioPath,
        mainVideo1080p,
        tempDir,
        outputName
      );

      songVideos.push(songVideo);
    }

    sendProgress(75, 'Merging videos...');

    // Create black fade transition clips
    const fadeDuration = '1.0'; // 1 second fade
    const fadeClips = [];

    // Number of fades needed
    let videoSegments = [];

    // Add intro if exists
    if (introVideo1080p) {
      videoSegments.push({ path: introVideo1080p, type: 'intro' });
    }

    // Add song videos with fade transitions
    songVideos.forEach((video, index) => {
      // Add fade before this song (unless it's the first segment after intro)
      if (videoSegments.length > 0 || introVideo1080p) {
        const fadePath = path.join(tempDir, `fade_${index}.mp4`);
        await createBlackFade(fadePath, fadeDuration);
        videoSegments.push({ path: fadePath, type: 'fade' });
      }
      videoSegments.push({ path: video, type: 'song' });
    });

    // Add fade before outro if outro exists
    if (outroVideo1080p) {
      const fadePath = path.join(tempDir, 'fade_outro.mp4');
      await createBlackFade(fadePath, fadeDuration);
      videoSegments.push({ path: fadePath, type: 'fade' });
      videoSegments.push({ path: outroVideo1080p, type: 'outro' });
    }

    // Merge all videos
    sendProgress(85, 'Combining all segments...');
    await mergeVideos(videoSegments.map(s => s.path), outputFile);

    sendProgress(100, 'Done! Video generated successfully.');

    // Clean up temp files
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (e) {
      console.log('Could not clean temp files:', e.message);
    }

    return { success: true, outputFile };

  } catch (error) {
    console.error('Processing error:', error);
    return { success: false, error: error.message };
  }
});

// ========================
// FFmpeg Helper Functions
// ========================

async function getVideoInfo(filePath) {
  const cmd = `ffprobe -v quiet -print_format json -show_format -show_streams "${filePath}"`;
  const { stdout } = await execAsync(cmd);
  return JSON.parse(stdout);
}

async function getDuration(filePath) {
  const info = await getVideoInfo(filePath);
  return parseFloat(info.format.duration);
}

async function ensure1080p(inputPath, tempDir, prefix) {
  const info = await getVideoInfo(inputPath);
  const videoStream = info.streams.find(s => s.codec_type === 'video');

  const width = parseInt(videoStream.width);
  const height = parseInt(videoStream.height);

  // Check if already 2K
  if (width === 2560 && height === 1440) {
    return inputPath;
  }

  const outputPath = path.join(tempDir, `${prefix}_2k.mp4`);
  const cmd = `ffmpeg -i "${inputPath}" -vf "scale=2560:1440:force_original_aspect_ratio=decrease,pad=2560:1440:(ow-iw)/2:(oh-ih)/2:black" -c:v libx264 -preset fast -crf 18 -c:a aac -y "${outputPath}"`;

  await execAsync(cmd);
  return outputPath;
}

async function combineAudioWithVideo(audioPath, videoPath, tempDir, outputName) {
  // Get audio duration
  const audioDuration = await getDuration(audioPath);

  // Get video duration
  const videoDuration = await getDuration(videoPath);

  // Calculate how many times to loop the video
  const loops = Math.ceil(audioDuration / videoDuration);

  const outputPath = path.join(tempDir, `${outputName}.mp4`);
  const loopedVideoPath = path.join(tempDir, `${outputName}_looped.mp4`);

  // Loop the video to match audio duration
  const loopCmd = `ffmpeg -stream_loop ${loops} -i "${videoPath}" -t ${audioDuration} -c:v libx264 -preset fast -crf 18 -an -y "${loopedVideoPath}"`;
  await execAsync(loopCmd);

  // Combine audio with looped video
  const combineCmd = `ffmpeg -i "${loopedVideoPath}" -i "${audioPath}" -c:v copy -c:a aac -b:a 192k -shortest -y "${outputPath}"`;
  await execAsync(combineCmd);

  // Clean up looped video
  try {
    fs.unlinkSync(loopedVideoPath);
  } catch (e) {
    // ignore
  }

  return outputPath;
}

async function createBlackFade(outputPath, duration) {
  const cmd = `ffmpeg -f lavfi -i color=c=black:s=2560x1440:r=30:d=${duration} -c:v libx264 -preset fast -crf 18 -c:a aac -f lavfi -i anullsource=r=48000:cl=stereo -t ${duration} -y "${outputPath}"`;
  await execAsync(cmd);
}

async function mergeVideos(inputFiles, outputPath) {
  // Create concat list file
  const concatPath = `${outputPath}.concat.txt`;
  const concatContent = inputFiles
    .map(file => `file '${file}'`)
    .join('\n');

  fs.writeFileSync(concatPath, concatContent);

  const cmd = `ffmpeg -f concat -safe 0 -i "${concatPath}" -c:v libx264 -preset fast -crf 18 -c:a aac -b:a 192k -y "${outputPath}"`;
  await execAsync(cmd);

  // Clean up concat file
  try {
    fs.unlinkSync(concatPath);
  } catch (e) {
    // ignore
  }
}
