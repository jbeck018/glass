; Custom NSIS installer script for MindStream Glass
; This script adds custom installation behavior and branding

!include "MUI2.nsh"
!include "FileFunc.nsh"

; Custom pages and functionality
!define MUI_CUSTOMFUNCTION_GUIINIT onGUIInit
!define MUI_PAGE_CUSTOMFUNCTION_PRE WelcomePagePre

; Installer branding
!define MUI_ICON "${NSISDIR}\Contrib\Graphics\Icons\modern-install.ico"
!define MUI_UNICON "${NSISDIR}\Contrib\Graphics\Icons\modern-uninstall.ico"

; Welcome page customization
!define MUI_WELCOMEPAGE_TITLE "Welcome to MindStream Glass Setup"
!define MUI_WELCOMEPAGE_TEXT "This wizard will guide you through the installation of MindStream Glass.$\r$\n$\r$\nMindStream Glass is an AI-powered contextual assistant that provides intelligent support during meetings, calls, and conversations.$\r$\n$\r$\nClick Next to continue."

; License page (if you have a license file)
; !define MUI_LICENSEPAGE_TEXT_TOP "Please review the license terms before installing MindStream Glass."

; Components page customization
!define MUI_COMPONENTSPAGE_TEXT_TOP "Select the components you want to install:"

; Directory page customization
!define MUI_DIRECTORYPAGE_TEXT_TOP "Setup will install MindStream Glass in the following folder. To install in a different folder, click Browse and select another folder."

; Start menu page customization
!define MUI_STARTMENUPAGE_TEXT_TOP "Setup will create program shortcuts in the following Start Menu folder."

; Installation page customization
!define MUI_INSTFILESPAGE_COLORS "FFFFFF 000000"

; Finish page customization
!define MUI_FINISHPAGE_TITLE "Completing MindStream Glass Setup"
!define MUI_FINISHPAGE_TEXT "MindStream Glass has been installed on your computer.$\r$\n$\r$\nClick Finish to close this wizard."
!define MUI_FINISHPAGE_RUN "$INSTDIR\MindStream Glass.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch MindStream Glass"
!define MUI_FINISHPAGE_LINK "Visit the MindStream website"
!define MUI_FINISHPAGE_LINK_LOCATION "https://mindstream.ai"

; Functions
Function onGUIInit
  ; Custom initialization code
  ${If} ${FileExists} "$INSTDIR\MindStream Glass.exe"
    MessageBox MB_YESNO|MB_ICONQUESTION "MindStream Glass is already installed. Do you want to update it?" IDYES +2
    Abort
  ${EndIf}
FunctionEnd

Function WelcomePagePre
  ; Pre-welcome page code
FunctionEnd

; Custom section for additional setup
Section "Additional Setup" SEC_ADDITIONAL
  ; Create desktop shortcut with custom icon
  CreateShortCut "$DESKTOP\MindStream Glass.lnk" "$INSTDIR\MindStream Glass.exe" "" "$INSTDIR\MindStream Glass.exe" 0
  
  ; Set file associations (if needed)
  WriteRegStr HKCR ".mindstream" "" "MindStreamFile"
  WriteRegStr HKCR "MindStreamFile" "" "MindStream Glass File"
  WriteRegStr HKCR "MindStreamFile\DefaultIcon" "" "$INSTDIR\MindStream Glass.exe,0"
  WriteRegStr HKCR "MindStreamFile\shell\open\command" "" '"$INSTDIR\MindStream Glass.exe" "%1"'
  
  ; Register protocol handler
  WriteRegStr HKCR "mindstream" "" "URL:MindStream Protocol"
  WriteRegStr HKCR "mindstream" "URL Protocol" ""
  WriteRegStr HKCR "mindstream\DefaultIcon" "" "$INSTDIR\MindStream Glass.exe,0"
  WriteRegStr HKCR "mindstream\shell\open\command" "" '"$INSTDIR\MindStream Glass.exe" "%1"'
  
  ; Set up auto-start (optional)
  ; WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MindStreamGlass" "$INSTDIR\MindStream Glass.exe --hidden"
SectionEnd

; Uninstaller section
Section "Uninstall"
  ; Remove file associations
  DeleteRegKey HKCR ".mindstream"
  DeleteRegKey HKCR "MindStreamFile"
  DeleteRegKey HKCR "mindstream"
  
  ; Remove auto-start entry
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "MindStreamGlass"
  
  ; Remove desktop shortcut
  Delete "$DESKTOP\MindStream Glass.lnk"
SectionEnd

; Component descriptions
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_ADDITIONAL} "Additional setup including file associations and shortcuts"
!insertmacro MUI_FUNCTION_DESCRIPTION_END