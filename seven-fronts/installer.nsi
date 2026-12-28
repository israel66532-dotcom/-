; Per-user installer (no admin rights). Built natively on Linux/Windows/Mac: makensis installer.nsi
Unicode true
!include "MUI2.nsh"
!define APP "שבע חזיתות"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SevenFronts"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
Name "${APP}"
OutFile "release/SevenFronts-Setup-${VERSION}.exe"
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
Section
  SetOutPath "$INSTDIR"
  File /r "release/win-unpacked/*"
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
