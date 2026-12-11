@echo off
rem Runs deck-cmd.sh on the Steam Deck over SSH (key auth, no prompts).
rem Output goes to deck-out.txt next to this file.
cd /d "%~dp0"
echo ==== %date% %time% ==== > deck-out.txt
if exist "..\decky\daisywheel-decky.zip" scp -o BatchMode=yes -o ConnectTimeout=10 "..\decky\daisywheel-decky.zip" deck@192.168.1.6:daisywheel-decky.zip >> deck-out.txt 2>&1
ssh -o BatchMode=yes -o ConnectTimeout=10 deck@192.168.1.6 "bash -s" < deck-cmd.sh >> deck-out.txt 2>&1
echo ==== exit %errorlevel% ==== >> deck-out.txt
