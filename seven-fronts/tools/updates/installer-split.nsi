; Per-user installer (no admin rights). Built natively on Linux/Windows/Mac: makensis installer.nsi
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!define APP "שבע חזיתות"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SevenFronts"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
Name "${APP}"
OutFile "release/split/SevenFronts-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Seven Fronts"
InstallDirRegKey HKCU "Software\SevenFronts" "Dir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "release/icon.ico"
!define MUI_UNICON "release/icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Seven Fronts.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"
Function .onInit
  IfFileExists "$EXEDIR\data\game.1" 0 no
  IfFileExists "$EXEDIR\data\game.3" yes no
  no:
    MessageBox MB_ICONEXCLAMATION|MB_RTLREADING "קובצי המשחק לא נמצאו ליד המתקין.$\r$\n$\r$\nקודם מחלצים את כל קובץ ה-ZIP: לחיצה ימנית עליו, 'חלץ הכל', ואז מפעילים את המתקין מתוך התיקייה שנוצרה."
    Abort
  yes:
FunctionEnd
Section
  SetOutPath "$INSTDIR"
  File /r /x app.asar /x dxcompiler.dll "release/win-unpacked/*"
  ; the game itself lies beside the installer in three plain parts (a file on GitHub may not pass 100 MB)
  CreateDirectory "$INSTDIR\resources"
  nsExec::Exec '"$SYSDIR\cmd.exe" /c copy /b /y "$EXEDIR\data\game.1"+"$EXEDIR\data\game.2"+"$EXEDIR\data\game.3" "$INSTDIR\resources\app.asar"'
  Pop $0
  nsExec::Exec '"$SYSDIR\cmd.exe" /c copy /b /y "$EXEDIR\data\dxcompiler.dll" "$INSTDIR\dxcompiler.dll"'
  Pop $0
  FileOpen $1 "$INSTDIR\resources\app.asar" r
  FileSeek $1 0 END $2
  FileClose $1
  StrCmp $2 ${ASAR} +4 0
    Delete "$INSTDIR\resources\app.asar"
    MessageBox MB_ICONSTOP|MB_RTLREADING "ההתקנה לא הושלמה: העתקת קובצי המשחק נכשלה. ודא שיש מקום פנוי בדיסק ונסה שוב."
    Abort
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\Seven Fronts.exe"
  CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\Seven Fronts.exe"
  WriteRegStr HKCU "Software\SevenFronts" "Dir" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\Seven Fronts.exe"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  ; only files this installer put there: the folder is ours, but never follow a path without our exe in it
  IfFileExists "$INSTDIR\Seven Fronts.exe" 0 done
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\*.dat"
  Delete "$INSTDIR\*.json"
  Delete "$INSTDIR\LICENSE*"
  Delete "$INSTDIR\Seven Fronts.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${KEY}"
  DeleteRegKey HKCU "Software\SevenFronts"
  done:
SectionEnd
