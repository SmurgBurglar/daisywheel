# Install Daisywheel 0.11.2 over the old files. It stays switched off (and TabMaster too); switch it on from Decky's settings.
P=/home/deck/homebrew/plugins/daisywheel
rm -rf ~/daisywheel-stage && mkdir -p ~/daisywheel-stage && cd ~/daisywheel-stage && unzip -oq ~/daisywheel-decky.zip || { echo "unzip failed"; exit 1; }
for f in main.py package.json README.md; do cp -f "daisywheel/$f" "$P/$f" || echo "could not update $f"; done
cp -f daisywheel/dist/index.js "$P/dist/index.js" || echo "could not update dist/index.js"
sync
grep '"version"' "$P/package.json"
echo "switched off:"; python3 -c "import json;print(json.load(open('/home/deck/homebrew/settings/loader.json'))['disabled_plugins'])"
echo "--- wheel log (input messages etc.):"
f=$(ls -t /home/deck/homebrew/logs/daisywheel/*.log 2>/dev/null | head -1); [ -n "$f" ] && grep -E "input message|analog|diag|ERROR" "$f" | tail -90 | cut -c1-200
