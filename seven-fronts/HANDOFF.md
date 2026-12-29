# שבע חזיתות: מעבר לעבודה על המחשב שלך

## מה צריך להתקין (פעם אחת)
1. **Claude Desktop**: https://claude.com/download . נכנסים עם אותו חשבון, ופותחים את הלשונית Code.
2. **Git**: https://git-scm.com/download/win . לוחצים Next עד הסוף.
3. **Node.js, גרסת LTS**: https://nodejs.org . לוחצים Next עד הסוף.
4. מפעילים מחדש את המחשב.

## להוריד את הפרויקט
1. פותחים את התוכנה PowerShell מתפריט התחל.
2. מדביקים את השורות, ואחרי כל אחת Enter:

```
cd $HOME\Documents
git clone -b claude/happy-lamport-lf7d7r https://github.com/israel66532-dotcom/-.git seven-fronts-repo
cd seven-fronts-repo\seven-fronts
npm install
npm start
```

בפעם הראשונה ייפתח חלון כניסה ל-GitHub. אחרי `npm start` המשחק נפתח במסך מלא. F11 יוצא ממסך מלא.

## להמשיך לעבוד עם Claude
1. ב-Claude Desktop, בלשונית Code, בוחרים את התיקייה `Documents\seven-fronts-repo`.
2. כותבים: "קרא את seven-fronts/HANDOFF.md ואת seven-fronts/CONTRACT.md והמשך משם".

---

# Notes for the assistant that continues
- Reply to the user in Hebrew, short and plain. Architecture and all binding user decisions: `CONTRACT.md`.
- `npm run build` builds to `dist`; `node test/sim.mjs [levels] [seed] [missions]` plays headless; `node test/econ.mjs` and `node test/econ.mjs real` test the economy; `node test/governor.mjs` the adaptive resolution; `node test/smoke.cjs dist isr` opens a theatre in a browser (needs Playwright, not in package.json).
- `npm run dist:win` packs the Windows installer (needs makensis on the path: https://nsis.sourceforge.io).
- `tools/` holds the work logs (`PROGRESS.md` per area) and the asset conversion scripts. Their paths point to the cloud machine and must be adapted. The raw downloads are not in the repository; every source is in `public/CREDITS.txt`.
- Assets: only CC0, public domain or CC BY, credited, and none declared as AI-made by its author. No real people, logos, blood, recreated landmarks or real base layouts; civilians are never targets; the alert is our own design, not the official one.
- First thing to do on a machine with a graphics card: measure frame rate on isr at each quality level (settings, show FPS), by day and by night, and tune.
