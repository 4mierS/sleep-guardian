; Autostart-Eintrag beim Deinstallieren entfernen, bei Updates aber behalten.
; Der Name entspricht der appId (siehe APP_ID in src/main.ts).
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
  ${endIf}
!macroend
