# What the Windows uninstaller removes besides the program: the updater's downloads, a folder in %LOCALAPPDATA% with a
# copy of the last installer (updates.mjs, downloadsFolder). electron-builder puts this file into its NSIS script
# (nsis.include in package.mjs), and its uninstaller runs the macro customUnInstall before it removes the program.
#
# Only the files the installer and electron-updater put there go, by their names, and a folder only when it is empty
# then. A person can choose any folder as the data folder (move-data.mjs), a new one in here too, and that one stays.

# electron-builder names the installer's copy <the updater's folder>\installer.exe.
!searchreplace UPDATER_FOLDER "${APP_INSTALLER_STORE_FILE}" "\installer.exe" ""

!macro customUnInstall
  # An installer runs the old version's uninstaller first, with --updated. An update's installer runs from this folder.
  ${ifNot} ${isUpdated}
    Delete "$APPDATA\Marinara Engine\data\install-smoke.txt"
    Delete "$APPDATA\Marinara Engine\desktop-settings.json"
    RMDir /r "$LOCALAPPDATA\${UPDATER_FOLDER}\Marinara Engine Data"
  ${endIf}
!macroend
