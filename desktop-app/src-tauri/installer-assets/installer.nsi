; Cotton Desktop - Кастомный NSIS установщик
; Современный дизайн с градиентами и анимациями

!include "MUI2.nsh"
!include "FileFunc.nsh"

; Основные настройки
!define PRODUCT_NAME "Cotton Desktop"
!define PRODUCT_VERSION "0.1.0"
!define PRODUCT_PUBLISHER "Cotton Team"
!define PRODUCT_WEB_SITE "https://cotton.app"
!define PRODUCT_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCT_NAME}"

Name "${PRODUCT_NAME}"
OutFile "Cotton-Desktop-Setup.exe"
InstallDir "$LOCALAPPDATA\${PRODUCT_NAME}"
InstallDirRegKey HKCU "Software\${PRODUCT_NAME}" ""
RequestExecutionLevel user

; Современный UI
!define MUI_ABORTWARNING
!define MUI_ICON "icons\icon.ico"
!define MUI_UNICON "icons\icon.ico"

; Кастомные страницы с градиентом
!define MUI_WELCOMEFINISHPAGE_BITMAP "installer-assets\welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "installer-assets\welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "installer-assets\header.bmp"
!define MUI_HEADERIMAGE_RIGHT

; Цвета и стиль
!define MUI_BGCOLOR "FFFFFF"
!define MUI_TEXTCOLOR "333333"

; Welcome страница
!define MUI_WELCOMEPAGE_TITLE "Добро пожаловать в установщик ${PRODUCT_NAME}"
!define MUI_WELCOMEPAGE_TEXT "Современный мессенджер с голосовыми и видео звонками.$\r$\n$\r$\nЭта программа установит ${PRODUCT_NAME} на ваш компьютер.$\r$\n$\r$\nРекомендуется закрыть все другие приложения перед продолжением."

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

; Finish страница с опцией запуска
!define MUI_FINISHPAGE_RUN "$INSTDIR\Cotton Desktop.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Запустить ${PRODUCT_NAME}"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!define MUI_FINISHPAGE_TITLE "Установка завершена"
!define MUI_FINISHPAGE_TEXT "${PRODUCT_NAME} успешно установлен на ваш компьютер.$\r$\n$\r$\nНажмите 'Завершить' для выхода из установщика."

!insertmacro MUI_PAGE_FINISH

; Uninstaller страницы
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; Языки
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Russian"

; Секция установки
Section "MainSection" SEC01
  SetOutPath "$INSTDIR"
  SetOverwrite on
  
  ; Копируем все файлы из bundle
  File /r "${BUNDLE_DIR}\*.*"
  
  ; Создаем ярлыки
  CreateDirectory "$SMPROGRAMS\${PRODUCT_NAME}"
  CreateShortCut "$SMPROGRAMS\${PRODUCT_NAME}\${PRODUCT_NAME}.lnk" "$INSTDIR\Cotton Desktop.exe"
  CreateShortCut "$SMPROGRAMS\${PRODUCT_NAME}\Удалить ${PRODUCT_NAME}.lnk" "$INSTDIR\uninstall.exe"
  CreateShortCut "$DESKTOP\${PRODUCT_NAME}.lnk" "$INSTDIR\Cotton Desktop.exe"
  
  ; Регистрация в системе
  WriteRegStr HKCU "Software\${PRODUCT_NAME}" "" "$INSTDIR"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "UninstallString" "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayIcon" "$INSTDIR\Cotton Desktop.exe"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "DisplayVersion" "${PRODUCT_VERSION}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKCU "${PRODUCT_UNINST_KEY}" "URLInfoAbout" "${PRODUCT_WEB_SITE}"
  
  ; Размер установки
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${PRODUCT_UNINST_KEY}" "EstimatedSize" "$0"
  
  ; Создаем деинсталлятор
  WriteUninstaller "$INSTDIR\uninstall.exe"
SectionEnd

; Секция деинсталляции
Section Uninstall
  ; Удаляем ярлыки
  Delete "$DESKTOP\${PRODUCT_NAME}.lnk"
  Delete "$SMPROGRAMS\${PRODUCT_NAME}\*.*"
  RMDir "$SMPROGRAMS\${PRODUCT_NAME}"
  
  ; Удаляем файлы
  RMDir /r "$INSTDIR"
  
  ; Удаляем регистрацию
  DeleteRegKey HKCU "${PRODUCT_UNINST_KEY}"
  DeleteRegKey HKCU "Software\${PRODUCT_NAME}"
  
  SetAutoClose true
SectionEnd

; Функции инициализации
Function .onInit
  ; Проверка на уже запущенный установщик
  System::Call 'kernel32::CreateMutex(i 0, i 0, t "CottonDesktopInstaller") i .r1 ?e'
  Pop $R0
  StrCmp $R0 0 +3
    MessageBox MB_OK|MB_ICONEXCLAMATION "Установщик уже запущен."
    Abort
    
  ; Выбор языка
  !insertmacro MUI_LANGDLL_DISPLAY
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd
