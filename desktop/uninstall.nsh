# What the Windows uninstaller removes besides the program: the updater's downloads, a folder in %LOCALAPPDATA% with a
# copy of the last installer (updates.mjs, downloadsFolder). electron-builder puts this file into its NSIS script
# (nsis.include in package.mjs), and its uninstaller runs the macro customUnInstall before it removes the program.
#
# Only the files the installer and electron-updater put there go, by their names, and a folder only when it is empty
# then. The app does not move the data folder in here (move-data.mjs), but a person can put it here by hand, and it stays.

# electron-builder names the installer's copy <the updater's folder>\installer.exe.
!searchreplace UPDATER_FOLDER "${APP_INSTALLER_STORE_FILE}" "\installer.exe" ""

!macro customUnInstall
  # An installer runs the old version's uninstaller first, with --updated. An update's installer runs from this folder.
  ${ifNot} ${isUpdated}
    Delete "$LOCALAPPDATA\${UPDATER_FOLDER}\installer.exe"
    Delete "$LOCALAPPDATA\${UPDATER_FOLDER}\current.blockmap"
    # A download that was not installed yet: <name>.exe, or temp-<name>.exe while it was still coming.
    Delete "$LOCALAPPDATA\${UPDATER_FOLDER}\pending\*Marinara-Engine-*.exe"
    Delete "$LOCALAPPDATA\${UPDATER_FOLDER}\pending\current.blockmap"
    Delete "$LOCALAPPDATA\${UPDATER_FOLDER}\pending\update-info.json"
    # Without /r, so a folder that still holds something stays.
    RMDir "$LOCALAPPDATA\${UPDATER_FOLDER}\pending"
    RMDir "$LOCALAPPDATA\${UPDATER_FOLDER}"
  ${endIf}
!macroend
