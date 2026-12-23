# HOPE - Kerala Lottery App

## Phone-la setup
1. GitHub-la **PUBLIC** repo create pannunga, peru: `hope` (username anandh2008 illana App.js-la BASE maathunga)
2. Root-la upload: App.js, brain.js, parser.js, collect.js, package.json, app.json, icon.png
3. "Add file > Create new file" -> `.github/workflows/collect.yml` (content paste), same maathiri `.github/workflows/build-apk.yml`
4. Settings > Actions > General > Workflow permissions > "Read and write"
5. Actions > "Collect results" > Run workflow. Green aana `data/results.json` varum. Log-la "total draws: N" paarunga
6. Actions > "Build APK" > Run workflow > Artifacts-la Hope-apk download > zip open > install

## Brain epdi velai seiyudhu
- 4 strategy: hot, trend, cold, random (random = compare panna control)
- Pazhaya 30 draws-la self-test panni, adhigam hit aana strategy-ku adhiga numbers
- Draw-ku munnadiye 10 numbers save aagum, apram maaraadhu
- "My Numbers" tab: win / close / random expected

## Limits
- Lottery draw random. Accuracy adhigam aagadhu, guarantee illa
- 100 months: sources-la irukkura pazhaya results mattum kedaikkum; dhinam serndhukitte irukkum
- Source website design maarina parser.js update pannanum
- GitHub schedule sila neram late aagum
