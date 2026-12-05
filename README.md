# Chetan Sharma — Portfolio / Resume Website

Open `index.html` in any modern browser. No build step, no libraries.

## Install and view offline

Serve the folder over HTTPS for phone installation. From the site, tap **Install app** for the browser prompt or the iPhone Home Screen instructions. For local testing, run `python -m http.server 8000 --bind 127.0.0.1` in this folder and open `http://localhost:8000/` on the same computer.

After adding the app to your Home Screen, open it once while online. Wait for **Résumé and downloads ready for offline viewing** before going offline. The app saves the site and its linked local images and documents. External links still need a connection.

## Structure
```
index.html          All content (static HTML — readable without JavaScript)
css/style.css       All styles. Colours/fonts/spacing are CSS variables at the top (:root)
js/script.js        All interactions. Score formula = SCORE_MODEL at the top
js/pwa.js           Install button and offline status
manifest.webmanifest App name, icons and home-screen launch settings
service-worker.js   Offline cache for the résumé and local assets
assets/
  profile/          Display Picture.png
  company-logos/    metso_logo.jpg, Suzuki-motorcycle.jpg
  certification-logos/ Issuer logos for certification and knowledge-sharing cards
  Files/Certification pdfs/ Uploaded certificate PDFs linked from the cards
  automobile-interest/ Dealership visit and test-drive record
  Thumbnails/        Selected Work and automotive-section thumbnails
  project-images/   project-1.jpg ...
  icons/            tool logos (tool-1.svg ...)
  documents/        KRA / responsibilities documents
  resume.pdf        Current downloadable resume
```

## Updating content
1. Edit the resume text directly in `index.html`; preserve the existing section and card markup to keep the visual design and interactions.
2. The profile image is `assets/profile/Display Picture.png`; the downloadable resume is `assets/resume.pdf`.
3. Dashboard numbers use `data-target` values and visible fallback text. The Professional Effectiveness Score updates automatically from these values.
4. The LinkedIn URL is used in the profile links. Add a verified portfolio URL when available; missing URLs are intentionally not invented.
5. On wider screens, the Compact and Detailed options control all cards in Certifications and Career Journey. In narrower windows, each card has a details button. Certifications also has category filters. Link only to certificate files present in `assets/Files/Certification pdfs/`.
6. The automotive interest section links to the dealership and test-drive record in `assets/automobile-interest/`.
7. Update both the `mailto:` link and the `data-copy` value when changing the contact email.
8. Page metadata and structured profile data are in the `<head>` of `index.html`.

## Score formula
points = min(value / benchmark, 1) × weight, summed and normalised to 0–100.
Default weights: Experience 30, Certifications 25, Skills 20, Projects + Achievements 25.
