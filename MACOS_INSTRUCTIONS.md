# How to Use on macOS

1. **Install FFmpeg**
   Open your terminal and install FFmpeg using Homebrew:
   ```bash
   brew install ffmpeg
   ```
   If you don't have Homebrew, you can install it from [brew.sh](https://brew.sh/).

2. **Run the App**
   Navigate to the project folder in your terminal:
   ```bash
   cd "D:\Coder hub\Atul app\video-maker"
   ```
   Ensure dependencies are installed:
   ```bash
   npm install
   ```
   Launch the application:
   ```bash
   npm start
   ```

3. **Application Usage**
   - **Audio Folder**: Click the 'Select Folder' button to pick a folder containing your `.mp3` or `.wav` files.
   - **Videos**: 
     - **Intro Video**: (Optional) Click 'Select Video' to choose an intro video.
     - **Main Loop Video**: Click 'Select Video' to choose the video that will loop behind your songs.
     - **Outro Video**: (Optional) Click 'Select Video' to choose an outro video.
   - **Output Path**: Click 'Save As...' to choose where to save your final 2K video.
   - **Generate**: Click the 'Generate Video' button. The app will:
     - Automatically scale all videos to **2K resolution (2560x1440)**.
     - Loop the main video to match your audio duration.
     - Add black fade transitions (1s).
     - Merge everything into a single file.
     - Clean up temporary files automatically.

4. **Troubleshooting**
   - If the app doesn't launch, ensure Node.js is installed by running `node -v` in your terminal.
   - If you see "ffmpeg not found" errors, ensure FFmpeg is in your system PATH by running `ffmpeg -version` in the terminal.
