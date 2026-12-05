# ashutosh.social

Personal site of Ashutosh Kumar Tripathi. Plain HTML, CSS and JavaScript with no build step.

- `index.html`, `voyage.css`, `voyage.js`, `voyage-audio.js`: the home page, a paper-boat voyage drawn with Three.js (loaded from a CDN).
- `plain.html`, `styles.css`, `script.js`: the plain version of the same content.
- `Ashutosh_Resume.pdf`: the résumé both pages link to.

## Preview

Serve the folder with any static server, for example:

    python -m http.server 4173

then open http://localhost:4173/. Opening the files directly does not run the scripts.

## Deploy

Vercel serves this repository as it is (`vercel.json` turns the build off). Pushing to `main` publishes to https://www.ashutosh.social/.
