@echo off
REM Build, test the security rules, and deploy EZTAP to Firebase (Windows).
REM Mac / Linux: run "npm run deploy" instead.
cd /d %~dp0
echo === 1/4 Installing packages ===
call npm install || goto :fail
echo === 2/4 Checking and building the site ===
call npm run lint || goto :fail
call npm run build || goto :fail
echo === 3/4 Logging in to Firebase (a browser window will open) ===
call npx firebase login || goto :fail
echo === 4/4 Deploying site + security rules + indexes ===
call npx firebase deploy || goto :fail
echo.
echo DONE. Your live link:  https://eztap-8a876.web.app
pause
exit /b 0
:fail
echo.
echo Something failed. Scroll up, check the error text above.
pause
exit /b 1
