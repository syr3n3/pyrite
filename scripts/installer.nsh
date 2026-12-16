; After an update the installer takes its own file type for an older one and puts it back when
; uninstalling, and the last downloaded update stays behind. An update also uninstalls first, and
; has to leave both alone.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegKey SHCTX "Software\Classes\.pyrite"
    DeleteRegKey SHCTX "Software\Classes\Pyrite project"
    RMDir /r "$LOCALAPPDATA\pyrite-updater"
  ${endIf}
!macroend
