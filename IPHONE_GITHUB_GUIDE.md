# MoodGlow — iPhone + GitHub step-by-step

## What you need
- GitHub app installed and signed in
- Safari on the same iPhone
- `moodglow_pwa.zip` downloaded from ChatGPT

GitHub Mobile now supports creating repositories. For uploading all website files and changing GitHub Pages settings, use GitHub.com in Safari on the same iPhone.

## 1. Download and unzip
1. Download `moodglow_pwa.zip` from ChatGPT.
2. Open the iPhone **Files** app.
3. Go to **Downloads**.
4. Tap `moodglow_pwa.zip` once.
5. iOS creates a folder named `moodglow_pwa`.
6. Open it. You should see `index.html`, `styles.css`, `app.js`, `sw.js`, `manifest.webmanifest`, two icon PNGs, README, the guide, and `.nojekyll`.

## 2. Create the repository in the GitHub app
1. Open **GitHub**.
2. Go to **Home** or **Profile**.
3. Tap **+**.
4. Tap **Create repository**.
5. Name it `moodglow`.
6. Choose **Public** for the simplest GitHub Pages setup on GitHub Free.
7. Turn **Add a README** on.
8. Tap **Create repository**.

## 3. Upload the files on the same iPhone
1. Open **Safari** and go to `github.com`.
2. Sign in and open your `moodglow` repository.
3. If controls are hidden, use Safari's page menu and choose **Request Desktop Website**.
4. Tap **Add file** → **Upload files**.
5. Tap **choose your files**.
6. In the Files picker, open the unzipped `moodglow_pwa` folder.
7. Select all the project files and tap **Open**.
8. Wait until GitHub lists the uploads.
9. Commit message: `Add MoodGlow PWA`.
10. Commit directly to `main` and tap **Commit changes**.

If GitHub asks about replacing the starter README, that is fine.

## 4. Enable GitHub Pages
1. In the repository on GitHub.com, open **Settings**.
2. Find **Pages** under **Code and automation**.
3. Under **Build and deployment**, set:
   - Source: **Deploy from a branch**
   - Branch: **main**
   - Folder: **/(root)**
4. Tap **Save**.
5. Your URL will normally be:
   `https://YOUR-USERNAME.github.io/moodglow/`

## 5. Install MoodGlow on iPhone
1. Open the GitHub Pages URL in **Safari**.
2. Test it once: **Choose music** → pick a song → **Start MoodGlow**.
3. Tap Safari's **Share** button.
4. Tap **Add to Home Screen**.
5. Keep the name MoodGlow or rename it.
6. Tap **Add**.

## 6. Use it
1. Open MoodGlow from your Home Screen.
2. Tap **Choose music**.
3. Pick an audio file from Files or iCloud Drive.
4. Choose Lava, Romantic, Velvet, Aurora, Candle, Dream, or Deep.
5. Set Brightness to 100% and adjust Colour speed, Reaction and Smoothness.
6. Turn up your iPhone's own screen brightness in Control Centre.
7. Tap **Start MoodGlow**. The controls hide automatically for full-screen room light.
8. Tap **Show controls** whenever you want to change the colours or speed.
9. Aim the phone at a pale wall or ceiling for softer reflected light.

## Update an existing MoodGlow installation
1. Download the new `moodglow_pwa.zip` and unzip it in Files.
2. Open your existing `moodglow` repository on `github.com` in Safari.
3. Choose **Add file** → **Upload files** and select the updated project files.
4. Commit the changes to `main` and wait for GitHub Pages to refresh.
5. Close MoodGlow completely, then reopen it once or twice to load the new offline cache.

## Troubleshooting
### GitHub Pages gives 404
- Make sure Pages uses `main` and `/(root)`.
- Make sure `index.html` is at the top level of the repository.

### Music does not start
- Try MP3, AAC/M4A, or WAV.
- Tap Play on the audio control once, then tap Start MoodGlow again.

### Screen turns off
- Keep **Keep screen awake** enabled.
- Wake Lock support depends on iOS/Safari. If unavailable, temporarily increase Auto-Lock in iPhone Settings.

### New version does not appear
MoodGlow caches itself for offline use. Close it fully and reopen it. If needed, remove the Home Screen app, clear that site's Safari website data, and install it again.
